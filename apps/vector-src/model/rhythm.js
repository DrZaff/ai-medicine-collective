/* model/rhythm: the rhythm generator and AV conduction. It decides WHEN things
   happen: atrial events (sinus, ectopic, retrograde, flutter waves, a
   fibrillating baseline) and ventricular events (conducted, escape,
   ventricular focus, paced), with their PR intervals. model/synth turns the
   schedule into the dipole. Definitions of the AV blocks follow the 2018
   ACC/AHA/HRS bradycardia guideline (Kusumoto FM, et al. Circulation
   2019;140:e382-e482). */
Vector.define('model/rhythm', [], function () {
  'use strict';

  function rng(seed) {   // mulberry32: small, seeded, repeatable
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(rand) {
    let u = 0, v = 0;
    while (u === 0) u = rand();
    while (v === 0) v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /* Returns { atrial: [{t, kind}], vent: [{t, kind, pr, atrialIndex}],
     spikes: [{t, chamber}], flutter: {t0, cycle} | null, fib: bool }.
     Times in seconds; ventricular t is QRS onset. */
  function schedule(r, t0, t1, rand) {
    const out = { atrial: [], vent: [], spikes: [], flutter: null, fib: false };
    const rhythm = r.rhythm;
    const av = r.av;
    const pr = r.prEff / 1000;

    function sinusTrain(rate, kind) {
      const base = 60 / rate;
      let t = t0 + rand() * base;
      const list = [];
      while (t < t1) {
        list.push({ t: t, kind: kind });
        const sa = r.sinusArrhythmia ? 1 + r.sinusArrhythmia * Math.sin(2 * Math.PI * t / 4) : 1;
        t += base * sa;
      }
      return list;
    }
    function escapeTrain(rate, kind) {
      const base = 60 / rate;
      let t = t0 + 0.17 + rand() * base;
      while (t < t1) { out.vent.push({ t: t, kind: kind }); t += base; }
    }

    if (r.fx.noP && (rhythm === 'sinus' || rhythm === 'atrial')) {
      // Sine-wave hyperkalaemia: no visible atrial activity; QRS at the set rate. CLINICIAN REVIEW
      escapeTrain(r.rate, 'conducted');
      return out;
    }

    if (rhythm === 'sinus' || rhythm === 'atrial') {
      const kind = rhythm === 'sinus' ? 'sinus' : 'ectopic';
      out.atrial = sinusTrain(r.rate, kind);
      const mode = av.mode;
      const n = Math.max(2, av.ratio | 0);
      if (mode === 'chb') {
        escapeTrain(av.escapeRate, av.escapeSite === 'junctional' ? 'conducted' : 'escape');
        return out;
      }
      const inc0 = (av.increment || 80) / 1000;   // Wenckebach: the largest PR increment comes first, then halves
      out.atrial.forEach(function (a, i) {
        let conducted = true, p = pr;
        const j = i % n;
        if (mode === 'mobitz1') {
          if (j === n - 1) conducted = false;
          else for (let m = 1; m <= j; m++) p += inc0 * Math.pow(0.5, m - 1);
        } else if (mode === 'mobitz2') {
          if (j === n - 1) conducted = false;
        } else if (mode === '2:1') {
          if (i % 2 === 1) conducted = false;
        }
        if (conducted) out.vent.push({ t: a.t + p, kind: 'conducted', pr: p, atrialIndex: i });
      });
      return out;
    }

    if (rhythm === 'junctional') {
      escapeTrain(r.rate, 'conducted');
      const off = { before: -0.05, hidden: 0.01, after: 0.10 }[r.retroP];
      if (off != null) out.vent.forEach(function (v) { out.atrial.push({ t: v.t + off, kind: 'retro' }); });
      return out;
    }

    if (rhythm === 'ventricular') {
      escapeTrain(r.rate, 'vent');
      if (r.atrialRate > 0) out.atrial = sinusTrain(r.atrialRate, 'sinus');   // AV dissociation
      return out;
    }

    if (rhythm === 'paced') {
      if (r.paced.mode === 'DDD') {
        out.atrial = sinusTrain(r.rate, 'sinus');
        out.atrial.forEach(function (a, i) {
          out.spikes.push({ t: a.t - 0.004, chamber: 'A' });
          out.vent.push({ t: a.t + pr, kind: 'paced', pr: pr, atrialIndex: i });
          out.spikes.push({ t: a.t + pr - 0.004, chamber: 'V' });
        });
      } else {
        escapeTrain(r.rate, 'paced');
        out.vent.forEach(function (v) { out.spikes.push({ t: v.t - 0.004, chamber: 'V' }); });
        if (r.atrialRate > 0 && r.paced.underlying === 'sinus') out.atrial = sinusTrain(r.atrialRate, 'sinus');
      }
      return out;
    }

    if (rhythm === 'flutter') {
      const cyc = 60 / r.flutterRate;
      const start = t0 + rand() * cyc;
      out.flutter = { t0: start, cycle: cyc };
      const seq = (r.flutterConduction && r.flutterConduction.length) ? r.flutterConduction : [4];
      const fr = 0.26;   // flutter wave to QRS conduction time. CLINICIAN REVIEW
      let idx = 0, s = 0;
      while (true) {
        const t = start + idx * cyc + fr;
        if (t >= t1) break;
        out.vent.push({ t: t, kind: 'conducted' });
        idx += seq[s % seq.length];
        s++;
      }
      return out;
    }

    if (rhythm === 'af') {
      out.fib = true;
      const mean = 60 / r.rate;
      // Irregularly irregular: log-normal R-R with a 300 ms floor, rescaled so
      // the strip's average rate is the rate asked for. CLINICIAN REVIEW
      const rrs = [];
      let total = 0;
      while (total < (t1 - t0) + 2 * mean) {
        const rr = Math.max(0.3, mean * Math.exp(r.afCV * gauss(rand) - r.afCV * r.afCV / 2));
        rrs.push(rr); total += rr;
      }
      const f = mean * rrs.length / total;
      let t = t0 + rand() * mean;
      rrs.forEach(function (rr) { if (t < t1) out.vent.push({ t: t, kind: 'conducted' }); t += Math.max(0.3, rr * f); });
      return out;
    }
    throw new Error('Unknown rhythm: ' + rhythm);
  }

  return { schedule: schedule, rng: rng, gauss: gauss };
});
