/* model/synth: parameters -> a 10-second, 12-lead strip.

   1. model/rhythm decides when every atrial and ventricular event happens.
   2. Each event adds its wave's kernels into the dipole H(t) = (x, y, z).
   3. H becomes electrode potentials (model/geometry), noise is added per
      electrode, cables are (mis)connected, and the 12 leads are read off.

   The strip carries a "clean" copy (no noise, same electrode placement) that
   the measurement code and the caliper grading use as the truth. */
Vector.define('model/synth', ['model/geometry', 'model/kernels', 'model/physiology', 'model/rhythm'], function (G, K, P, R) {
  'use strict';
  const FS = 500;          // samples per second (2 ms), a common ECG sampling rate
  const DURATION = 10;     // seconds: the standard 12-lead record

  function synthesize(params, opts) {
    opts = opts || {};
    const fs = opts.fs || FS;
    const duration = opts.duration || DURATION;
    const r = P.resolve(params);
    const rand = R.rng(r.seed);
    const pre = 2.5, post = 1.5;
    const buf = K.buffer(-pre, duration + post, fs);
    const sched = R.schedule(r, -pre, duration + post, rand);
    r._rrNominal = 60 / (r.rhythm === 'flutter' ? r.flutterRate / (r.flutterConduction[0] || 4) : (r.rate || 72));

    // Atrial activity.
    const pCache = {};
    sched.atrial.forEach(function (a) {
      if (!pCache[a.kind]) pCache[a.kind] = P.pWave(r, a.kind);
      K.addWave(buf, pCache[a.kind], a.t);
    });
    if (sched.flutter) {
      const fw = P.flutterWave(r);
      for (let t = sched.flutter.t0 - sched.flutter.cycle * 20; t < duration + post; t += sched.flutter.cycle) {
        if (t + fw.dur > -pre) K.addWave(buf, fw, t);
      }
    }
    if (sched.fib) addFibrillation(buf, rand);
    if (sched.vf) addVF(buf, rand);

    // Ventricular beats.
    const loops = {
      conducted: P.conductedQRS(r),
      vent: P.ventricularQRS(r, 'vent'),
      paced: P.ventricularQRS(r, 'paced'),
      escape: P.escapeQRS(r),
      pvc: P.ventricularQRS(r, 'pvc')
    };
    const injury = P.injuryVector(r);
    const beats = [];
    let prevT = null;
    sched.vent.forEach(function (v, i) {
      const rr = prevT == null ? r._rrNominal : v.t - prevT;
      prevT = v.t;
      if (v.kind === 'tdp') {
        // Torsades: one sinusoidal complex per cycle, its axis turning about once every 2.4 s.
        const nextV = sched.vent[i + 1];
        const q = P.torsadesQRS(r, Math.PI * (v.t + 2.5) / 2.4, nextV ? nextV.t - v.t : rr);
        K.addWave(buf, q, v.t);
        beats.push({ qrsOn: v.t, qrsOff: v.t + q.dur, tOn: v.t + q.dur, tEnd: v.t + q.dur, tOff: v.t + q.dur, kind: v.kind, pr: null, rr: rr });
        return;
      }
      const qrs = loops[v.kind];
      K.addWave(buf, qrs, v.t);
      const qt = (r.qtcEff / 1000) * Math.cbrt(rr);       // Fridericia: QT = QTc x RR^(1/3)
      const rep = P.repolarisation(r, qrs.dur, qt, v.kind);
      const tv = P.tVectorFor(r, qrs, v.kind);
      // Hyperacute T: the T vector leans toward the injury vector.
      const tvec = G.add(tv, G.scale(injury, 1.1));
      const tWave = { dur: rep.tDur, kernels: rep.shape.map(function (s) { return { t: s.t, w: s.w, v: G.scale(tvec, s.a) }; }) };
      K.addWave(buf, tWave, v.t + rep.tOn);
      // ST deviation: injury current (plus hypokalaemic sag and the secondary ST shift of LBBB/strain/pacing).
      let st = injury.slice();
      if (r.fx.stDep) st = G.add(st, G.scale(G.unit(tv), -r.fx.stDep));
      if (v.kind !== 'conducted' || r.conduction.lbbb) st = G.add(st, G.scale(G.unit(K.meanVector(qrs.kernels)), -0.12));
      if (r.er > 0 && v.kind === 'conducted') st = G.add(st, G.scale(P.ER_J, 0.2 * r.er));   // early repolarisation: J-point and ST elevation. CLINICIAN REVIEW
      if (r.strain > 0 && v.kind === 'conducted') st = G.add(st, G.scale(G.unit(K.meanVector(qrs.kernels)), -0.10 * r.strain));
      if (G.norm(st) > 1e-6) addPlateau(buf, st, v.t + 0.55 * qrs.dur, v.t + qrs.dur, v.t + rep.tOn + 0.5 * rep.tDur, v.t + rep.tOn + rep.tDur);
      const uAmp = r.uAmp + r.fx.uAmp;
      if (uAmp > 0) {
        const uDir = G.unit([0.15, 0.25, 0.55]);
        K.addWave(buf, { dur: 0.16, kernels: [{ t: 0.5, w: 0.1667, v: G.scale(uDir, uAmp) }] }, v.t + rep.tOn + rep.tDur + 0.015);
      }
      beats.push({
        qrsOn: v.t, qrsOff: v.t + qrs.dur, tOn: v.t + rep.tOn, tEnd: v.t + qt, tOff: v.t + rep.tOn + rep.tDur, kind: v.kind,
        pr: v.pr != null ? v.pr : null, rr: rr
      });
    });
    // Pacing spikes: one 2 ms pulse from the lead tip toward the generator. CLINICIAN REVIEW
    sched.spikes.forEach(function (s) {
      const i = Math.round((s.t - buf.start) * fs);
      if (i < 0 || i >= buf.n) return;
      const v = s.chamber === 'A' ? [0.8, -2.2, 0.9] : [1.5, -2.6, 1.2];
      buf.x[i] += v[0]; buf.y[i] += v[1]; buf.z[i] += v[2];
    });

    // Cut the record window and build electrodes and leads.
    const i0 = Math.round(pre * fs), n = Math.round(duration * fs);
    const H = { x: buf.x.slice(i0, i0 + n), y: buf.y.slice(i0, i0 + n), z: buf.z.slice(i0, i0 + n) };
    const names = ['RA', 'LA', 'LL'].concat(G.PRECORDIAL);
    const elec = {};
    names.forEach(function (k) { elec[k] = new Float64Array(n); });
    const tmp = {};
    for (let i = 0; i < n; i++) {
      G.electrodesAt(H.x[i], H.y[i], H.z[i], tmp);
      for (let j = 0; j < names.length; j++) elec[names[j]][i] = tmp[names[j]];
    }
    const clean = G.leadsFromElectrodes(elec, r.reversal);
    let leads = clean;
    if (r.noise.wander || r.noise.hum || r.noise.muscle) {
      const noisy = {};
      const nr = R.rng((r.seed * 7919 + 17) >>> 0);
      names.forEach(function (k) { noisy[k] = addNoise(elec[k], fs, r.noise, nr, k); });
      leads = G.leadsFromElectrodes(noisy, r.reversal);
    }
    const inWindow = function (b) { return b.qrsOn >= -0.5 && b.qrsOn < duration + 0.5; };
    return {
      fs: fs, duration: duration, params: r, leads: leads, clean: clean, H: H,
      beats: beats.filter(inWindow),
      atrial: sched.atrial.filter(function (a) { return a.t >= -0.3 && a.t < duration; }).map(function (a) {
        return { t: a.t, kind: a.kind, dur: pCache[a.kind] ? pCache[a.kind].dur : 0 };
      }),
      spikes: sched.spikes.filter(function (s) { return s.t >= 0 && s.t < duration; }),
      flutter: sched.flutter, fib: sched.fib, vf: sched.vf
    };
  }

  // A flat-topped plateau: rises a..b, holds, falls c..d.
  function addPlateau(buf, v, a, b, c, d) {
    const fs = buf.fs;
    const i0 = Math.max(0, Math.floor((a - buf.start) * fs)), i1 = Math.min(buf.n - 1, Math.ceil((d - buf.start) * fs));
    for (let i = i0; i <= i1; i++) {
      const t = buf.start + i / fs;
      const g = K.smoothstep(a, b, t) * (1 - K.smoothstep(c, d, t));
      buf.x[i] += v[0] * g; buf.y[i] += v[1] * g; buf.z[i] += v[2] * g;
    }
  }

  // Fibrillatory baseline: a few drifting oscillators at 350-600 per minute. CLINICIAN REVIEW
  function addFibrillation(buf, rand) {
    const comps = [];
    for (let c = 0; c < 4; c++) {
      comps.push({
        f: (6 + rand() * 3.5), ph: rand() * 6.283, drift: 0.3 + rand() * 0.6, dph: rand() * 6.283,
        v: [(-0.2 + rand() * 0.4) * 0.05, (0.3 + rand() * 0.5) * 0.06, (0.5 + rand() * 0.5) * 0.07]
      });
    }
    for (let i = 0; i < buf.n; i++) {
      const t = buf.start + i / buf.fs;
      for (let c = 0; c < comps.length; c++) {
        const q = comps[c];
        const env = 0.6 + 0.4 * Math.sin(2 * Math.PI * 0.4 * t + q.dph);
        const s = env * Math.sin(2 * Math.PI * q.f * t + q.ph + 2 * Math.sin(2 * Math.PI * q.drift * t));
        buf.x[i] += q.v[0] * s; buf.y[i] += q.v[1] * s; buf.z[i] += q.v[2] * s;
      }
    }
  }

  /* Coarse ventricular fibrillation: several drifting oscillators at about 4.5-7 Hz
     (270-420 per minute) whose amplitudes and directions wander, so the waveform has
     no repeating shape and no flat baseline. CLINICIAN REVIEW */
  function addVF(buf, rand) {
    const comps = [];
    for (let c = 0; c < 7; c++) {
      comps.push({
        f: 4 + rand() * 3.5, ph: rand() * 6.283, drift: 0.25 + rand() * 0.6, dph: rand() * 6.283, am: 0.2 + rand() * 0.5,
        v: G.scale(G.unit([rand() - 0.3, rand() - 0.2, rand() - 0.5]), 0.14 + rand() * 0.16)
      });
    }
    for (let i = 0; i < buf.n; i++) {
      const t = buf.start + i / buf.fs;
      for (let c = 0; c < comps.length; c++) {
        const q = comps[c];
        const env = 0.55 + 0.45 * Math.sin(2 * Math.PI * q.am * t + q.dph);
        const s = env * Math.sin(2 * Math.PI * q.f * t + q.ph + 4 * Math.sin(2 * Math.PI * q.drift * t));
        buf.x[i] += q.v[0] * s; buf.y[i] += q.v[1] * s; buf.z[i] += q.v[2] * s;
      }
    }
  }

  // Noise per electrode: baseline wander (breathing, sweat), 60 Hz mains hum, muscle tremor.
  function addNoise(src, fs, noise, rand, name) {
    const n = src.length, out = new Float64Array(src);
    const limb = name === 'RA' || name === 'LA' || name === 'LL';
    if (noise.wander) {
      const a1 = 0.12 + rand() * 0.15, f1 = 0.15 + rand() * 0.2, p1 = rand() * 6.28;
      const a2 = 0.05 + rand() * 0.05, f2 = 0.3 + rand() * 0.3, p2 = rand() * 6.28;
      for (let i = 0; i < n; i++) { const t = i / fs; out[i] += a1 * Math.sin(2 * Math.PI * f1 * t + p1) + a2 * Math.sin(2 * Math.PI * f2 * t + p2); }
    }
    if (noise.hum) {
      const a = 0.02 + rand() * 0.03, p = rand() * 6.28;
      for (let i = 0; i < n; i++) out[i] += a * Math.sin(2 * Math.PI * 60 * i / fs + p);
    }
    if (noise.muscle) {
      const a = (limb ? 0.05 : 0.025) * (0.7 + rand() * 0.6);
      let prev = 0, prev2 = 0;
      for (let i = 0; i < n; i++) {
        const w = (rand() - 0.5) * 2;
        const s = (w + prev + prev2) / 3; prev2 = prev; prev = w;
        const burst = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.7 * i / fs + a * 50);
        out[i] += a * s * (0.4 + burst);
      }
    }
    return out;
  }

  return { synthesize: synthesize, FS: FS, DURATION: DURATION };
});
