/* game/challenges: graded caliper challenges (Phase 1: Caliper Precision).
   The true value is what the app's own measurement code reads from the
   noise-free strip (global intervals across all 12 leads, median of the
   beats), so a resident is graded against the tracing on the screen, not
   against the model's settings. Full marks within the first tolerance,
   none beyond the second, a straight line between. CLINICIAN REVIEW: the
   tolerances are teaching choices (one small box is 40 ms and 0.1 mV). */
Vector.define('game/challenges', ['curriculum/presets'], function (PRE) {
  'use strict';
  const TYPES = [
    { id: 'pr', label: 'PR interval', mode: 'time', unit: 'ms', tol: [20, 60], ask: 'Measure the PR interval: from the start of the P wave to the start of the QRS.',
      truth: function (m) { return m.pr; }, where: function (m, b) { return b.pOn != null ? [b.pOn, b.on] : null; } },
    { id: 'qrs', label: 'QRS duration', mode: 'time', unit: 'ms', tol: [15, 50], ask: 'Measure the QRS duration: from the first deflection of the QRS to the J point.',
      truth: function (m) { return m.qrs; }, where: function (m, b) { return [b.on, b.off]; } },
    { id: 'qt', label: 'QT interval', mode: 'time', unit: 'ms', tol: [25, 80], ask: 'Measure the QT interval: from the start of the QRS to the end of the T wave (tangent method).',
      truth: function (m) { return m.qt; }, where: function (m, b) { return b.tEnd != null ? [b.on, b.tEnd] : null; } },
    { id: 'rr', label: 'R-R interval', mode: 'time', unit: 'ms', tol: [20, 80], ask: 'Measure one R-R interval, then read the rate it implies.',
      truth: function (m) { return m.rrMedian; }, where: function (m, b, next) { return next ? [b.on, next.on] : null; },
      valid: function (m) { return m.rhythm.rrCV < 0.05; } },
    { id: 'rv5', label: 'R wave in V5', mode: 'amp', unit: 'mV', lead: 'V5', tol: [0.1, 0.4], ask: 'Measure the height of the R wave in V5, from the baseline to its peak.',
      truth: function (m) { return m.leads.V5 && m.leads.V5.r; } },
    { id: 'sv1', label: 'S wave in V1', mode: 'amp', unit: 'mV', lead: 'V1', tol: [0.1, 0.4], ask: 'Measure the depth of the S wave in V1, from the baseline to its lowest point.',
      truth: function (m) { return m.leads.V1 && m.leads.V1.s; } }
  ];
  const POOL = ['normal', 'sinus-brady', 'sinus-tachy', 'avb1', 'rbbb', 'lbbb', 'lafb', 'lvh', 'lae', 'hypoca', 'hyperca', 'long-qt', 'hyperk-peaked', 'stemi-inferior', 'rvh', 'junctional', 'vt', 'paced'];

  function score(err, tol) {
    if (err <= tol[0]) return 100;
    if (err >= tol[1]) return 0;
    return Math.round(100 * (tol[1] - err) / (tol[1] - tol[0]));
  }

  function typeValid(t, m) {
    const v = t.truth(m);
    if (v == null || !(v > 0)) return false;
    if (t.mode === 'amp' && v < 0.2) return false;
    return t.valid ? t.valid(m) : true;
  }

  // Pick a preset and a question this strip can answer. rand: () -> [0, 1).
  function pick(rand, measureFor) {
    for (let tries = 0; tries < 40; tries++) {
      const preset = PRE.BY_ID[POOL[Math.floor(rand() * POOL.length)]];
      const seed = 1 + Math.floor(rand() * 9999);
      const m = measureFor(preset, seed);
      const ok = TYPES.filter(function (t) { return typeValid(t, m); });
      if (!ok.length) continue;
      const t = ok[Math.floor(rand() * ok.length)];
      return { preset: preset.id, seed: seed, type: t.id };
    }
    return null;
  }

  function grade(typeId, m, value) {
    const t = TYPES.filter(function (x) { return x.id === typeId; })[0];
    const truth = t.truth(m);
    const err = Math.abs(value - truth);
    return { truth: truth, value: value, error: err, score: score(err, t.tol), unit: t.unit, tol: t.tol };
  }

  return { TYPES: TYPES, POOL: POOL, score: score, pick: pick, grade: grade, typeValid: typeValid };
});
