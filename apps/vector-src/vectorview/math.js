/* vectorview/math: the arithmetic behind the vector view, kept free of the
   DOM so the tests can check it.

   The view never invents a second model. Every arrow and loop it draws is
   read from the same dipole H(t) that made the twelve leads, and every lead
   axis is read off the lead-building code itself (effectiveLeadVectors), so
   the projection of H onto a drawn axis IS the voltage printed on the paper,
   even with a swapped cable. */
Vector.define('vectorview/math', ['model/geometry', 'model/kernels', 'model/physiology'], function (G, K, P) {
  'use strict';
  const DEG = Math.PI / 180;

  /* The lead vectors as the cart really records them. Leads are linear in H,
     so pushing the three unit vectors through the electrode and cable code
     gives each lead's direction. With cables correct this equals
     G.LEAD_VECTORS; with a reversal, lead I points the other way, and so on. */
  /* extras: right-sided or posterior leads to add (they come straight from
     H in the model, so their vectors are fixed and cable swaps leave them be). */
  function effectiveLeadVectors(reversal, extras) {
    const basis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const e = {};
    const tmp = {};
    basis.forEach(function (b, i) {
      G.electrodesAt(b[0], b[1], b[2], tmp);
      Object.keys(tmp).forEach(function (k) { (e[k] = e[k] || new Float64Array(3))[i] = tmp[k]; });
    });
    const leads = G.leadsFromElectrodes(e, reversal || 'none');
    const out = {};
    G.LEADS.forEach(function (k) { out[k] = [leads[k][0], leads[k][1], leads[k][2]]; });
    (extras || []).forEach(function (k) { if (G.EXTRA_VECTORS[k]) out[k] = G.EXTRA_VECTORS[k].slice(); });
    return out;
  }

  // H at time t (seconds from the start of the strip), linearly interpolated.
  function sampleAt(strip, t) {
    const f = Math.max(0, Math.min(strip.H.x.length - 1, t * strip.fs));
    const i = Math.floor(f), j = Math.min(strip.H.x.length - 1, i + 1), a = f - i;
    return [strip.H.x[i] * (1 - a) + strip.H.x[j] * a, strip.H.y[i] * (1 - a) + strip.H.y[j] * a, strip.H.z[i] * (1 - a) + strip.H.z[j] * a];
  }

  // H between t0 and t1 as a list of points, each with its time.
  function path(strip, t0, t1) {
    const fs = strip.fs, n = strip.H.x.length;
    const i0 = Math.max(0, Math.ceil(t0 * fs)), i1 = Math.min(n - 1, Math.floor(t1 * fs));
    const pts = [];
    for (let i = i0; i <= i1; i++) pts.push({ t: i / fs, v: [strip.H.x[i], strip.H.y[i], strip.H.z[i]] });
    return pts;
  }

  // Which beat "owns" time t: the last ventricular beat whose cycle has started.
  // A cycle starts at its P wave (if one leads into it) or just before its QRS.
  function cycles(strip) {
    return strip.beats.map(function (b, i) {
      let p = null;
      strip.atrial.forEach(function (a) {
        if (a.kind === 'retro') return;
        if (a.t < b.qrsOn && b.qrsOn - a.t < 0.45 && (!p || a.t > p.t)) p = a;
      });
      // A P wave already counted for the previous beat belongs to that beat.
      return { index: i, beat: b, p: p, start: p ? p.t : b.qrsOn - 0.08 };
    });
  }
  function cycleAt(cyc, t) {
    let c = cyc[0] || null;
    for (let i = 0; i < cyc.length; i++) if (cyc[i].start <= t) c = cyc[i];
    return c;
  }

  // The loops of one cycle: P (if there is one), QRS and T, each a path of H.
  function loopsFor(strip, cyc, t) {
    if (!cyc) return { p: null, qrs: null, t: null, st: null };
    const b = cyc.beat;
    // The P loop: a P wave under the playhead (blocked P waves too), else the cycle's own.
    let pa = null;
    strip.atrial.forEach(function (a) { if (a.t <= t && t < a.t + a.dur) pa = a; });
    if (!pa) pa = cyc.p;
    const st = sampleAt(strip, b.qrsOff + 0.5 * (b.tOn - b.qrsOff));
    return {
      p: pa ? { kind: pa.kind, t0: pa.t, t1: pa.t + pa.dur, pts: path(strip, pa.t, pa.t + pa.dur) } : null,
      qrs: { kind: b.kind, t0: b.qrsOn, t1: b.qrsOff, pts: path(strip, b.qrsOn, b.qrsOff) },
      t: { t0: b.tOn, t1: b.tOff, pts: path(strip, b.tOn, b.tOff) },
      st: st
    };
  }

  // The mean vector of a loop: the time integral of H, in mV x s.
  function meanOf(pts, fs) {
    const m = [0, 0, 0];
    pts.forEach(function (p) { m[0] += p.v[0] / fs; m[1] += p.v[1] / fs; m[2] += p.v[2] / fs; });
    return m;
  }

  // Plane angles in degrees. Frontal: from the patient's left toward the feet
  // (the hexaxial convention: lead I 0, aVF +90). Horizontal: from the
  // patient's left toward the front of the chest.
  function frontalDeg(v) { return Math.atan2(v[1], v[0]) / DEG; }
  function horizontalDeg(v) { return Math.atan2(v[2], v[0]) / DEG; }

  // What is under the playhead, in words.
  function phaseAt(strip, t) {
    let label = null;
    strip.beats.forEach(function (b) {
      if (t >= b.qrsOn && t < b.qrsOff) label = ({ paced: 'Paced QRS', vent: 'Ventricular QRS', escape: 'Escape QRS', pvc: 'Premature ventricular QRS', tdp: 'Torsades complex' })[b.kind] || 'QRS';
      else if (!label && t >= b.qrsOff && t < b.tOn) label = 'ST segment';
      else if (!label && t >= b.tOn && t < b.tEnd) label = 'T wave';
    });
    let p = null;
    strip.atrial.forEach(function (a) { if (t >= a.t && t < a.t + a.dur) p = a; });
    if (p) {
      const pl = p.kind === 'retro' ? 'Retrograde P' : p.kind === 'pac' ? 'Premature P' : (p.kind !== 'sinus' ? 'Ectopic P' : 'P wave');
      if (!label) return pl;
      if (label === 'T wave' || label === 'ST segment') return pl + ' (on the ' + (label === 'T wave' ? 'T' : 'ST') + ')';
      return label + ' (P hidden in it)';
    }
    if (label) return label;
    if (strip.flutter) return 'Flutter waves';
    if (strip.fib) return 'Fibrillatory baseline';
    if (strip.vf) return 'Ventricular fibrillation';
    return 'Baseline';
  }

  /* Which parameter a drag in each plane controls, for this strip.
     Frontal: the mean QRS axis of the beats you see. Horizontal: the
     precordial transition, which the model can steer only for normally
     conducted beats (a bundle branch or fascicular block, or RV hypertrophy,
     sets its own horizontal loop). */
  function dominantKind(strip) {
    const n = {};
    strip.beats.forEach(function (b) { n[b.kind] = (n[b.kind] || 0) + 1; });
    return Object.keys(n).sort(function (a, b) { return n[b] - n[a]; })[0] || 'conducted';
  }
  function dragTargets(strip) {
    const r = strip.params, kind = strip.beats.length ? dominantKind(strip) : 'none';
    if (kind === 'none' || kind === 'tdp') {
      const why = kind === 'tdp' ? 'In torsades the axis turns by itself from beat to beat: there is no single axis to set.'
        : strip.vf ? 'Fibrillation has no organised QRS, so there is no axis to set.' : 'There are no QRS complexes in this strip.';
      return { kind: kind, frontal: null, horizontal: null, frontalWhy: why, horizontalWhy: why };
    }
    const frontal = kind === 'conducted' ? { key: 'axis', min: -180, max: 180 }
      : kind === 'vent' ? { key: 'ventAxis', min: -180, max: 180 }
      : kind === 'paced' ? { key: 'paced.axis', min: -180, max: 180 }
      : null;
    const c = r.conduction;
    const steerable = kind === 'conducted' && !c.lbbb && !c.rbbb && !c.lafb && !c.lpfb && !(r.rvh > 0);
    // With an axis near vertical, changing the transition hardly turns the mean
    // QRS in the horizontal plane, so a drag there could not steer it. Check
    // the early, middle and late transitions turn it steadily and by > 20 deg.
    let flat = false;
    if (steerable) {
      const a = [1.5, 3.25, 5].map(function (tr) { return horizontalDeg(K.meanVector(P.conductedQRS(Object.assign({}, r, { transition: tr })).kernels)); });
      flat = !(a[0] > a[1] && a[1] > a[2] && a[0] - a[2] > 20);
    }
    const horizontal = steerable && !flat ? { key: 'transition', min: 1.5, max: 5 } : null;
    return {
      kind: kind, frontal: frontal, horizontal: horizontal,
      frontalWhy: frontal ? '' : 'The escape focus in this strip has a fixed axis.',
      horizontalWhy: horizontal ? '' : (kind !== 'conducted' ? 'These beats do not come down the normal conduction system, so the model sets their horizontal loop.'
        : flat ? 'With the axis this close to vertical, the mean QRS barely shows in this plane. Use the transition control under Parameters instead.'
        : 'With a bundle branch or fascicular block, or RV hypertrophy, the conduction pattern sets the horizontal loop.')
    };
  }

  /* The horizontal angle of the mean QRS vector for each transition the model
     can make, with everything else in params held. Used to turn a drag in the
     horizontal plane into a transition. Steps of 0.1 from V1.5 to V5. */
  function transitionTable(params) {
    const rows = [];
    for (let tr = 1.5; tr <= 5.0001; tr += 0.1) {
      const r = P.resolve(P.merge(params, { transition: Math.round(tr * 10) / 10 }));
      const mv = K.meanVector(P.conductedQRS(r).kernels);
      rows.push({ transition: Math.round(tr * 10) / 10, angle: horizontalDeg(mv) });
    }
    return rows;
  }
  // The transition whose mean QRS points closest to the angle asked for.
  function transitionForAngle(table, deg) {
    let best = table[0], bd = Infinity;
    table.forEach(function (row) {
      const d = Math.abs(G.wrapDeg(row.angle - deg));
      if (d < bd) { bd = d; best = row; }
    });
    return best.transition;
  }

  /* P and T loops are much smaller than the QRS loop (P about a tenth of it),
     so, as vectorcardiograph displays do, they are drawn magnified by a
     labelled whole-number gain chosen once per strip so their largest loop
     reaches about 60% of the QRS scale. Gains only change the drawing: every
     voltage read out stays true. */
  const GAIN_STEPS = [1, 2, 3, 4, 5, 6, 8, 10];
  function loopGains(strip, R) {
    function peak(windows) {
      let m = 0;
      windows.forEach(function (w) { path(strip, w[0], w[1]).forEach(function (p) { m = Math.max(m, G.norm(p.v)); }); });
      return m;
    }
    function pick(m) {
      if (!(m > 0)) return 1;
      let g = 1;
      GAIN_STEPS.forEach(function (k) { if (m * k <= 0.6 * R) g = k; });
      return g;
    }
    const pw = strip.fib || strip.flutter ? [] : strip.atrial.map(function (a) { return [a.t, a.t + a.dur]; });
    const tw = strip.beats.map(function (b) { return [b.tOn, b.tOff]; });
    return { p: pick(peak(pw)), t: pick(peak(tw)) };
  }
  function scaled(lp, g) {
    if (!lp || g === 1) return lp;
    return Object.assign({}, lp, { gain: g, pts: lp.pts.map(function (p) { return { t: p.t, v: G.scale(p.v, g) }; }) });
  }
  function magnify(loops, gains) {
    return Object.assign({}, loops, { p: scaled(loops.p, gains.p), t: scaled(loops.t, gains.t) });
  }
  // The gain for the live arrow at time t: that of the loop it is tracing.
  function gainAt(loops, gains, t) {
    if (loops.p && t >= loops.p.t0 && t < loops.p.t1) return gains.p;
    if (loops.t && t >= loops.t.t0 && t < loops.t.t1) return gains.t;
    return 1;
  }

  return {
    effectiveLeadVectors: effectiveLeadVectors, sampleAt: sampleAt, path: path,
    cycles: cycles, cycleAt: cycleAt, loopsFor: loopsFor, meanOf: meanOf,
    frontalDeg: frontalDeg, horizontalDeg: horizontalDeg, phaseAt: phaseAt,
    dominantKind: dominantKind, dragTargets: dragTargets,
    transitionTable: transitionTable, transitionForAngle: transitionForAngle,
    loopGains: loopGains, magnify: magnify, gainAt: gainAt
  };
});
