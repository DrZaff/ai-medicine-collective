/* heart/activation: when each part of the heart activates, for the strip on
   screen. Pure arithmetic over points, so the tests can check it.

   Ventricles: activation starts at the sites the conduction pattern allows
   (the left septum and the fascicle ends, plus the RV moderator band when the
   right bundle conducts) and spreads outward; each point's time is its
   distance to the nearest start site plus that site's delay, scaled so the
   last point activates at the end of the QRS. A blocked bundle removes its
   sites; a ventricular focus, a pacing lead or an escape focus replaces them
   all. Repolarisation runs in roughly the reverse order for normally
   conducted beats (which is why the T wave follows the QRS) and in the same
   order when activation was abnormal (secondary T-wave change).
   CLINICIAN REVIEW: the site delays and the repolarisation rule are teaching
   simplifications.

   Atria: from the SA node, the right atrium first and the left atrium through
   Bachmann's bundle; from the AV junction for retrograde P waves; from a low
   atrial focus for ectopic P waves. */
Vector.define('heart/activation', ['heart/anatomy', 'model/geometry'], function (A, G) {
  'use strict';
  const site = function (k) { return A.toModel(A.SITES[k]); };

  // Start sites with their delay, in distance units (so a delay of 0.5 is
  // "as late as a point 0.5 units away").
  function patternFor(r, kind) {
    if (kind === 'paced') return { id: 'paced', sources: [{ at: site('rvApex'), delay: 0, home: 'rv' }], reverse: false, blocked: [], label: 'Paced from the right-ventricular apex' };
    if (kind === 'vent') return { id: 'vent', sources: [{ at: site('vtFocus'), delay: 0, home: 'lv' }], reverse: false, blocked: [], label: 'Ventricular focus in the inferolateral left ventricle' };
    if (kind === 'pvc') return { id: 'pvc', sources: [{ at: site('rvot'), delay: 0, home: 'rv' }], reverse: false, blocked: [], label: 'Premature beat from the right-ventricular outflow tract' };
    if (kind === 'tdp') return { id: 'tdp', sources: [{ at: site('vtFocus'), delay: 0, home: 'lv' }], reverse: false, blocked: [], label: 'Torsades: the wavefront wanders from beat to beat' };
    if (kind === 'escape') return { id: 'escape', sources: [{ at: site('escapeFocus'), delay: 0, home: 'both' }], reverse: false, blocked: [], label: 'Ventricular escape focus in the low septum' };
    const c = r.conduction || {};
    const S = [];
    const blocked = [];
    if (c.lbbb) blocked.push('lb', 'laf', 'lpf', 'lsf');
    if (c.rbbb) blocked.push('rb');
    if (c.lafb) blocked.push('laf');
    if (c.lpfb) blocked.push('lpf');
    if (!c.lbbb) {
      S.push({ at: site('leftSeptal'), delay: 0, home: 'lv' });
      if (!c.lafb) S.push({ at: site('lafEnd'), delay: 0.3, home: 'lv' });
      if (!c.lpfb) S.push({ at: site('lpfEnd'), delay: 0.3, home: 'lv' });
    }
    if (!c.rbbb) S.push({ at: site('rvMod'), delay: c.lbbb ? 0 : 0.5, home: 'rv' });
    if (c.lbbb && !c.rbbb) S.push({ at: site('rightSeptal'), delay: 0, home: 'rv' });
    if (!S.length) S.push({ at: site('escapeFocus'), delay: 0, home: 'both' });   // both bundles blocked: escape
    const id = c.lbbb ? 'lbbb' : c.rbbb ? (c.lafb ? 'rbbb+lafb' : c.lpfb ? 'rbbb+lpfb' : 'rbbb') : c.lafb ? 'lafb' : c.lpfb ? 'lpfb' : 'normal';
    const LABEL = {
      normal: 'Normal conduction: septum left to right, then both ventricles from inside out',
      rbbb: 'Right bundle blocked: the left ventricle first, the right ventricle late, through muscle',
      lbbb: 'Left bundle blocked: the right ventricle first, the left ventricle late, through muscle',
      lafb: 'Anterior fascicle blocked: the anterosuperior left ventricle activates late',
      lpfb: 'Posterior fascicle blocked: the inferoposterior left ventricle activates late',
      'rbbb+lafb': 'Right bundle and anterior fascicle blocked (bifascicular)',
      'rbbb+lpfb': 'Right bundle and posterior fascicle blocked (bifascicular)'
    };
    return { id: id, sources: S, reverse: id === 'normal' || id === 'lafb' || id === 'lpfb', blocked: blocked, label: LABEL[id] };
  }

  /* Activation fraction (0 = first, 1 = last) for each point (body frame).
     chambers[i] ('lv' or 'rv') says which ventricle point i belongs to: a
     start site reaches its own ventricle through the fast Purkinje network,
     and the other ventricle only through muscle, about 2.5 times slower
     (cell-to-cell conduction is roughly 0.3-1 m/s against 2-4 m/s in
     Purkinje fibres). CLINICIAN REVIEW */
  const MUSCLE = 2.5;
  function fractions(points, sources, chambers) {
    const n = points.length, out = new Float32Array(n);
    let mx = 0;
    for (let i = 0; i < n; i++) {
      const p = points[i];
      let best = Infinity;
      for (let j = 0; j < sources.length; j++) {
        const s = sources[j];
        const slow = chambers && s.home && s.home !== 'both' && chambers[i] !== s.home ? MUSCLE : 1;
        const d = Math.hypot(p[0] - s.at[0], p[1] - s.at[1], p[2] - s.at[2]) * slow + s.delay;
        if (d < best) best = d;
      }
      out[i] = best;
      if (best > mx) mx = best;
    }
    const mn = out.reduce(function (a, x) { return Math.min(a, x); }, Infinity);
    for (let i = 0; i < n; i++) out[i] = mx > mn ? (out[i] - mn) / (mx - mn) : 0;
    return out;
  }

  /* Atrial fractions. chambers[i] is 'ra' or 'la'. kind: sinus, ectopic or retro. */
  function atrialFractions(points, chambers, kind) {
    const origin = kind === 'retro' ? site('avn') : kind === 'ectopic' || kind === 'mat3' ? site('ectopicA') :
      kind === 'pac' || kind === 'mat1' ? site('bachmannLA') : site('sa');
    const entry = site('bachmannLA');
    const toEntry = Math.hypot(entry[0] - origin[0], entry[1] - origin[1], entry[2] - origin[2]) * 0.6;   // Bachmann's bundle conducts fast
    const ra = [{ at: origin, delay: 0 }];
    const la = kind === 'sinus' ? [{ at: entry, delay: toEntry }] : [{ at: origin, delay: 0 }];
    const raw = new Float32Array(points.length);
    let mx = 0;
    points.forEach(function (p, i) {
      const S = chambers[i] === 'la' ? la.concat([{ at: origin, delay: 0.4 }]) : ra;
      let best = Infinity;
      S.forEach(function (s) { best = Math.min(best, Math.hypot(p[0] - s.at[0], p[1] - s.at[1], p[2] - s.at[2]) + s.delay); });
      raw[i] = best; if (best > mx) mx = best;
    });
    for (let i = 0; i < raw.length; i++) raw[i] = mx ? raw[i] / mx : 0;
    return raw;
  }

  /* Where activation is at time t, in words, for the line under the heart. */
  function describe(strip, t) {
    if (strip.vf) return 'Ventricular fibrillation: many wavelets, no coordinated contraction and no cardiac output';
    if (!strip.beats.length && strip.params.rhythm === 'asystole') return strip.atrial.length ? 'P-wave asystole: the atria still fire but nothing reaches the ventricles' : 'Asystole: no electrical activity at all';
    let b = null;
    strip.beats.forEach(function (x) { if (x.qrsOn - 0.05 <= t) b = x; });
    let a = null;
    strip.atrial.forEach(function (x) { if (x.t <= t) a = x; });
    const r = strip.params;
    if (b && t < b.qrsOn) {
      if (b.kind === 'tdp') return 'Torsades de pointes: each beat starts from a slightly different place, so the axis twists';
      return b.kind === 'conducted' ? 'His bundle and bundle branches: the signal races down the septum (still flat on the ECG)' : 'About to fire: ' + (b.kind === 'paced' ? 'pacing spike' : 'ventricular focus');
    }
    if (b && b.kind === 'tdp') return 'Torsades de pointes: each beat starts from a slightly different place, so the axis twists';
    if (b && t < b.qrsOff) return b.kind === 'pvc' ? 'A premature beat from the ventricle spreads slowly, muscle to muscle: a wide QRS' : 'Ventricles depolarising: the QRS';
    if (b && t < b.tOn) return 'Ventricles fully depolarised, in their plateau: the ST segment';
    if (b && t < b.tOff) return 'Ventricles repolarising: the T wave';
    if (a && t < a.t + a.dur) return a.kind === 'retro' ? 'Atria activated backward from the AV junction: a retrograde P wave' : a.kind !== 'sinus' ? 'Atria activated from an ectopic focus: an abnormal P wave' : 'Atria depolarising from the SA node: the P wave';
    if (a && b && a.t > b.qrsOn && r.av && r.av.mode !== '1:1' && r.av.mode !== 'chb') {
      const next = strip.beats.filter(function (x) { return x.qrsOn > a.t; })[0];
      if (!next || next.qrsOn - a.t > 0.45) return 'P wave blocked: nothing gets through to the ventricles';
    }
    if (strip.flutter) return 'Flutter: a circuit turns round the tricuspid valve about 300 times a minute';
    if (strip.fib) return 'Fibrillation: many wavelets in the atria, no organised P waves';
    if (a && t < a.t + a.dur + 0.3 && b && a.t > b.qrsOn && r.av && r.av.mode === 'chb') return 'Complete block: the atria fire, but nothing crosses to the ventricles';
    if (a && t < a.t + a.dur + 0.3 && (!b || a.t > b.qrsOn)) return 'AV node: the signal is held up for a moment (the PR segment)';
    return 'Electrical diastole: waiting for the next beat (baseline)';
  }

  return { patternFor: patternFor, fractions: fractions, atrialFractions: atrialFractions, describe: describe, site: site };
});
