/* model/physiology: physiologic parameters -> the waves of one beat.

   Every wave is a set of kernels (see model/kernels). The QRS loop is built
   from a canonical loop for the conduction pattern, then turned in the
   horizontal plane to put the precordial transition where it was asked for,
   then in the frontal plane so the mean QRS vector has exactly the axis asked
   for. Repolarisation (T) is concordant with normal conduction and
   "secondary" (opposite the late, slow forces) when conduction is abnormal.
   ST deviation is an injury-current vector per myocardial territory.

   Numbers that a physician should check are marked CLINICIAN REVIEW. */
Vector.define('model/physiology', ['model/geometry', 'model/kernels', 'model/tangent'], function (G, K, Tan) {
  'use strict';

  const DEFAULTS = {
    rate: 72,              // ventricular rate for sinus/junctional/ventricular/paced rhythms (bpm)
    rhythm: 'sinus',       // sinus | atrial | flutter | af | mat | svt | junctional | ventricular | torsades | vf | asystole | paced
    pr: 160,               // ms, P onset to QRS onset
    pDur: 100,             // ms
    qrs: 90,               // ms
    qtc: 410,              // ms, Fridericia-corrected QT the model aims for (QT = QTc x RR^(1/3))
    axis: 60,              // deg, frontal mean QRS axis of conducted beats
    transition: 3.5,       // precordial transition (3.5 = midway between V3 and V4). Reachable range 1-5:
                           // turning the normal loop cannot move the transition beyond V5 in this lead model.
    conduction: { rbbb: false, lbbb: false, lafb: false, lpfb: false },
    av: { mode: '1:1', ratio: 4, increment: 80, escapeRate: 40, escapeSite: 'ventricular' },
    lvh: 0, strain: 0, rvh: 0, rae: 0, lae: 0,
    st: { lad: 0, lcx: 0, rca: 0, posterior: 0, rv: 0, apex: 0 },
    q: { lad: 0, lcx: 0, rca: 0 },   // pathological Q waves: forces lost from an infarcted territory (0 none, 1 full)
    hyperacute: 1,         // how far the T leans toward the injury current (1 acute; less for an old infarct or aneurysm)
    pericarditis: 0,       // diffuse ST elevation toward the apex, with PR-segment depression (atrial injury)
    wellens: 'none',       // none | A (biphasic T in V2-V3) | B (deep symmetric T inversion V2-V4)
    tTerminal: null,       // extra vector on the end of the T wave (a biphasic T)
    dewinter: 0,           // upsloping J-point depression across V1-V6 into tall T waves, ST elevation in aVR
    digoxin: 0,            // scooped ("sagging") ST depression, small T, short QT
    naBlock: 0,            // sodium-channel blockade (tricyclic overdose): wide QRS, late rightward forces (terminal R in aVR)
    osborn: 0,             // hypothermia: J (Osborn) wave at the end of the QRS
    brugada: 0,            // Brugada type 1: coved ST elevation in V1-V2 (a local right-ventricular-outflow potential)
    epsilon: 0,            // ARVC: epsilon wave in V1-V3 (local) and T inversion V1-V3
    septal: 1,             // septal force multiplier (hypertrophic cardiomyopathy: deep narrow septal Q waves)
    rvStrain: 0,           // acute right-ventricular strain (pulmonary embolism): S1 Q3 T3, T inversion V1-V3
    tScale: 1, tWidth: 1, tVector: null, uAmp: 0,
    k: 4.2,                // serum potassium, mmol/L
    ca: 9.5,               // total serum calcium, mg/dL
    sinusArrhythmia: 0,    // fractional RR swing with a 4 s breathing cycle
    atrialRate: 80,        // independent atrial rate (VT, complete heart block)
    flutterRate: 300, flutterConduction: [4],
    afCV: 0.2,
    retroP: 'after',       // junctional: before | hidden | after
    ventAxis: -120,        // ventricular focus (VT) frontal axis
    svt: 'avnrt',          // svt: avnrt (retrograde P hidden in the QRS) | avrt (orthodromic: retrograde P in the ST segment)
    wpw: 0,                // ventricular pre-excitation (0 none, 1 full): short PR, delta wave
    er: 0,                 // early repolarisation pattern (0 none, 1 marked): J-point notch, concave ST elevation
    juvenileT: 0,          // persistent juvenile T pattern (0 none, 1 full): T inverted in V1-V3 in a child or adolescent
    ectopy: { kind: 'none', every: 4, coupling: 0.62 },   // premature beats in sinus rhythm: none | pvc | pac
    pvcAxis: 90,           // premature ventricular beats: frontal axis (90: inferior, from the RV outflow tract)
    atrialAsystole: false, // asystole: P waves without QRS (true) or a flat line
    paced: { mode: 'VVI', axis: -70 },
    noise: { wander: false, hum: false, muscle: false },
    reversal: 'none',
    leadSet: 'standard',   // chest leads on the paper: 'standard', 'right' (V3R-V6R) or 'posterior' (V7-V9)
    seed: 1
  };

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function merge(base, over) {
    const out = {};
    Object.keys(base).forEach(function (k) {
      const b = base[k], o = over ? over[k] : undefined;
      if (b && typeof b === 'object' && !Array.isArray(b)) out[k] = merge(b, o || {});
      else out[k] = o === undefined ? b : o;
    });
    if (over) Object.keys(over).forEach(function (k) { if (!(k in base)) out[k] = over[k]; });
    return out;
  }

  /* Electrolyte effects. CLINICIAN REVIEW: the ECG correlates loosely with the
     serum level; these breakpoints are the classic teaching sequence
     (Diercks DB, Shumaik GM, Harrigan RA, Brady WJ, Chan TC. Electrocardiographic
     manifestations: electrolyte abnormalities. J Emerg Med 2004;27:153-60),
     not thresholds a patient's ECG will respect. */
  function electrolyteEffects(r) {
    const e = { pScale: 1, pDurAdd: 0, prAdd: 0, qrsMult: 1, tAmp: 1, tDur: 1, peaked: 0, uAmp: 0, stDep: 0, qtcAdd: 0, sine: 0, noP: false };
    const k = r.k;
    if (k < 3.5) {                         // hypokalaemia: T flattens, U grows, ST sags
      const s = clamp((3.5 - k) / 1.3, 0, 1);
      e.tAmp *= 1 - 0.6 * s;
      e.uAmp = 0.04 + 0.18 * s;
      e.stDep = 0.06 * s;
    }
    if (k > 5.5) {                         // peaked, narrow, symmetric T
      const p = clamp((k - 5.5) / 1.0, 0, 1);
      e.peaked = p;
      e.tAmp *= 1 + 1.7 * p;
      e.tDur *= 1 - 0.35 * p;
    }
    if (k > 6.5) {                         // P flattens, PR and QRS lengthen
      const q = clamp((k - 6.5) / 1.5, 0, 1);
      e.pScale *= 1 - 0.85 * q;
      e.pDurAdd += 40 * q;
      e.prAdd += 60 * q;
      e.qrsMult *= 1 + 0.55 * q;
    }
    if (k >= 8) {                          // sine wave
      const s = clamp((k - 8) / 1.0, 0.4, 1);
      e.sine = s;
      e.noP = true;
      e.qrsMult *= 1.25 + 0.25 * s;
    }
    const ca = r.ca;
    if (ca < 8.5) e.qtcAdd += (8.5 - ca) * 45;     // hypocalcaemia: longer ST segment
    if (ca > 10.5) e.qtcAdd -= (ca - 10.5) * 28;   // hypercalcaemia: shorter ST segment
    return e;
  }

  function resolve(params) {
    const r = merge(DEFAULTS, params || {});
    r.fx = electrolyteEffects(r);
    let qrs = r.qrs;
    if (r.conduction.rbbb || r.conduction.lbbb) qrs = Math.max(qrs, r.conduction.lbbb ? 130 : 125);
    r.qrsEff = qrs * r.fx.qrsMult;
    r.prEff = r.pr + r.fx.prAdd;
    // Pre-excitation: the accessory pathway starts ventricular activation before the AV node
    // has finished, so the PR shortens by the delta wave's length. CLINICIAN REVIEW
    r.deltaMs = r.wpw > 0 ? 30 + 30 * Math.min(1, r.wpw) : 0;
    r.prEff -= r.deltaMs;
    r.pDurEff = r.pDur + r.fx.pDurAdd + 35 * r.lae;   // left atrial abnormality lengthens the P
    r.qtcEff = r.qtc + r.fx.qtcAdd - 45 * r.digoxin;   // digoxin shortens the QT. CLINICIAN REVIEW
    r.qrsEff *= 1 + 0.4 * r.naBlock;                   // sodium-channel blockade slows conduction. CLINICIAN REVIEW
    r.prEff += 20 * r.digoxin;
    return r;
  }

  // ---------- canonical QRS loops (vectors in mV; t, w as fractions) ----------
  // CLINICIAN REVIEW: loop shapes are teaching idealisations of the normal and
  // blocked activation sequences.
  function k(t, w, v, role) { return { t: t, w: w, v: v.slice(), role: role || '' }; }
  const LOOPS = {
    normal: function () { return [
      k(0.14, 0.045, [-0.12, 0.08, 0.30], 'septal'),        // septum, left to right and forward
      k(0.28, 0.06, [0.35, 0.25, 0.30], 'sweep'),           // apex: the loop swings left and forward...
      k(0.44, 0.08, [1.20, 0.95, -0.55], 'main'),           // LV free wall: left, inferior, back
      k(0.60, 0.07, [0.45, 0.10, -0.75], 'sweep'),          // ...then back round posteriorly
      k(0.78, 0.07, [-0.25, -0.30, -0.45], 'terminal')];     // basal, posterior-superior
    },
    lafb: function () { return [
      k(0.14, 0.045, [-0.05, 0.32, 0.15], 'septal'),        // initial forces inferior and rightward
      k(0.46, 0.10, [1.00, -1.25, -0.65], 'main'),          // then leftward and superior
      k(0.80, 0.065, [0.15, -0.35, -0.30], 'terminal')];    // late in aVL
    },
    lpfb: function () { return [
      k(0.14, 0.045, [0.22, -0.25, 0.15], 'septal'),        // initial forces superior and leftward
      k(0.46, 0.10, [-0.30, 1.45, -0.65], 'main'),          // then inferior and rightward
      k(0.80, 0.065, [-0.10, 0.30, -0.25], 'terminal')];
    },
    lbbb: function () { return [
      k(0.10, 0.033, [0.25, 0.05, -0.15], 'initial'),       // septum activated right to left: no septal q
      k(0.38, 0.09, [0.80, 0.30, -0.95], 'main'),           // slow LV activation through muscle
      k(0.70, 0.095, [1.15, 0.10, -0.60], 'main')];         // second, later peak: notched, late R
    },
    rvh: function () { return [
      k(0.14, 0.045, [-0.10, 0.10, 0.30], 'septal'),
      k(0.44, 0.095, [-0.55, 1.10, 0.95], 'main'),          // right ventricle dominates: right and forward
      k(0.78, 0.07, [-0.30, -0.10, 0.10], 'terminal')];
    },
    ventricular: function () { return [                      // a left-ventricular focus: RBBB-like, northwest axis
      k(0.32, 0.105, [-0.60, -1.00, 1.05], 'main'),
      k(0.68, 0.105, [-0.45, -0.55, 0.65], 'main')];
    },
    paced: function () { return [                            // right-ventricular apical pacing: LBBB-like, superior
      k(0.18, 0.06, [0.30, -0.20, -0.20], 'initial'),
      k(0.45, 0.10, [1.00, -0.40, -1.00], 'main'),
      k(0.74, 0.085, [0.70, -0.25, -0.60], 'main')];
    }
  };
  const RV_TERMINAL = { t: 0.76, w: 0.08, v: [-0.60, -0.05, 0.80], role: 'rv' };   // late right-ventricular forces (RBBB)

  function precordialAreas(kernels) {
    const m = K.meanVector(kernels);
    return G.PRECORDIAL.map(function (name) { return G.dot(G.LEAD_VECTORS[name], m); });
  }
  // Continuous transition: 1..6, where net precordial area changes sign.
  function transitionOf(areas) {
    if (areas[0] >= 0) return 1;
    for (let j = 1; j < 6; j++) {
      if (areas[j] >= 0) return j + (-areas[j - 1]) / (areas[j] - areas[j - 1]);
    }
    return 6.5;
  }
  function rotateAll(kernels, fn, deg) { kernels.forEach(function (kk) { kk.v = fn(kk.v, deg); }); }

  function fitAxis(kernels, axis) {
    const m = K.meanVector(kernels);
    rotateAll(kernels, G.rotFrontal, G.wrapDeg(axis - G.frontalAngle(m)));
  }
  function fitTransition(kernels, target) {
    let best = 0, bestErr = Infinity;
    for (let phi = -70; phi <= 70; phi += 0.5) {
      const test = kernels.map(function (kk) { return { t: kk.t, w: kk.w, v: G.rotHorizontal(kk.v, phi) }; });
      const err = Math.abs(transitionOf(precordialAreas(test)) - target);
      if (err < bestErr - 1e-9) { bestErr = err; best = phi; }
    }
    rotateAll(kernels, G.rotHorizontal, best);
  }

  // The QRS of a conducted (supraventricular) beat.
  function conductedQRS(r) {
    const c = r.conduction;
    let ks;
    if (c.lbbb) ks = LOOPS.lbbb();
    else if (c.lafb) ks = LOOPS.lafb();
    else if (c.lpfb) ks = LOOPS.lpfb();
    else if (r.rvh > 0) ks = LOOPS.rvh();
    else ks = LOOPS.normal();
    if (r.septal !== 1) ks.forEach(function (kk) { if (kk.role === 'septal') kk.v = G.scale(kk.v, r.septal); });
    // Left ventricular hypertrophy: larger leftward-posterior forces. CLINICIAN REVIEW
    if (r.lvh > 0) ks.forEach(function (kk) {
      if (kk.role === 'main' || kk.role === 'sweep') kk.v = [kk.v[0] * (1 + 1.1 * r.lvh), kk.v[1] * (1 + 0.2 * r.lvh), kk.v[2] * (1 + 1.4 * r.lvh)];
    });
    if (r.rvh > 0 && !c.lbbb) ks.forEach(function (kk) { if (kk.role === 'main') kk.v = G.scale(kk.v, 0.6 + 0.6 * r.rvh); });
    // Right bundle branch block: the left ventricle finishes first, then slow right-ventricular forces.
    if (c.rbbb && !c.lbbb) {
      ks.forEach(function (kk) { kk.t *= 0.56; kk.w *= 0.56; });
      ks.push({ t: RV_TERMINAL.t, w: RV_TERMINAL.w, v: RV_TERMINAL.v.slice(), role: 'rv' });
    }
    const fascicular = c.lafb || c.lpfb;
    if (!c.lbbb && !c.rbbb && !(r.rvh > 0) && !fascicular) {
      // Fit the transition, then the axis, twice (each turn nudges the other slightly).
      for (let i = 0; i < 3; i++) { fitTransition(ks, r.transition); fitAxis(ks, r.axis); }
    } else {
      fitAxis(ks, r.axis);
    }
    addAcquired(r, ks);
    if (r.fx.sine > 0) ks.forEach(function (kk) { kk.w = Math.min(kk.w * 1.35, Math.min(kk.t, 1 - kk.t) / 3); });
    // Early repolarisation: a small terminal notch (J wave) in the inferolateral leads. CLINICIAN REVIEW
    if (r.er > 0) ks.push(k(0.9, 0.05, G.scale(ER_J, 0.35 * r.er), 'j'));
    let dur = r.qrsEff / 1000;
    if (r.deltaMs > 0) {
      // Delta wave: slow muscle-to-muscle activation from the pathway, then the normal
      // activation fuses with it and finishes slightly earlier than it would alone.
      const d = r.deltaMs / 1000, base = dur * 0.88, total = d + base;
      ks.forEach(function (kk) { kk.t = (d + kk.t * base) / total; kk.w = kk.w * base / total; });
      ks.unshift(k(0.75 * d / total, 0.75 * d / total / 3, G.scale(DELTA_DIR, 0.55 * Math.min(1, r.wpw)), 'delta'));
      dur = total;
    }
    return { dur: dur, kernels: ks };
  }
  /* Changes added after the axis is fitted, because they are not part of the
     person's baseline axis: infarct Q waves, the late forces of sodium-channel
     blockade, an Osborn wave, and the acute right-ventricular strain pattern.
     CLINICIAN REVIEW: sizes and directions are teaching idealisations. */
  function addAcquired(r, ks) {
    ['lad', 'lcx', 'rca'].forEach(function (t) {
      const q = r.q[t];
      if (!(q > 0)) return;
      // Necrosis removes the territory's early forces, so the initial vector points away from it.
      if (t === 'lad') ks.forEach(function (kk) { if (kk.role === 'septal' || kk.role === 'sweep') kk.v = G.scale(kk.v, 1 - 0.85 * q); });
      ks.push(k(0.16, 0.065, G.scale(INJURY_DIRS[t], -0.75 * q), 'q'));
    });
    if (r.naBlock > 0) ks.push(k(0.86, 0.075, G.scale(NA_DIR, 0.6 * r.naBlock), 'na'));
    if (r.osborn > 0) ks.push(k(0.95, 0.055, G.scale(ER_J, 0.75 * r.osborn), 'j'));
    if (r.rvStrain > 0) {
      ks.push(k(0.1, 0.04, G.scale([0.05, -0.32, 0], r.rvStrain), 'q'));          // initial forces superior: a q in III
      ks.push(k(0.82, 0.07, G.scale([-0.6, -0.14, 0.4], r.rvStrain), 'rv'));    // late rightward forces: S in I, r' in V1
    }
  }
  // Late forces under sodium-channel blockade point right and up, toward aVR. CLINICIAN REVIEW
  const NA_DIR = G.unit([-0.75, -0.5, 0.1]);

  // Direction of the delta wave for a left lateral accessory pathway: activation starts at
  // the lateral mitral annulus and runs rightward and forward, so the delta wave is
  // positive in V1 ("type A") and negative or flat in I and aVL. CLINICIAN REVIEW
  const DELTA_DIR = G.unit([-0.45, 0.45, 0.75]);
  const ER_J = G.unit([0.55, 0.65, 0.5]);

  function ventricularQRS(r, kind) {
    // A PVC from the right-ventricular outflow tract activates like pacing from the right
    // ventricle (LBBB-like) but from above, so its axis is inferior. CLINICIAN REVIEW
    const ks = kind === 'paced' || kind === 'pvc' ? LOOPS.paced() : LOOPS.ventricular();
    fitAxis(ks, kind === 'paced' ? r.paced.axis : kind === 'pvc' ? r.pvcAxis : r.ventAxis);
    if (kind === 'pvc') ks.forEach(function (kk) { kk.v = G.scale(kk.v, 1.35); });
    const dur = (kind === 'paced' ? Math.max(140, r.qrs + 60) : kind === 'pvc' ? Math.max(140, r.qrs + 55) : Math.max(150, r.qrs + 70)) * r.fx.qrsMult;
    return { dur: dur / 1000, kernels: ks };
  }
  /* Torsades de pointes: wide complexes with no separate T wave, whose axis turns
     through 180 deg every few seconds, so in any one lead they swell, shrink through
     a node and come back with the opposite polarity. phase in radians. CLINICIAN REVIEW */
  function torsadesQRS(r, phase, cycle) {
    // One biphasic, sine-like complex filling the whole cycle (no isoelectric gap, no separate T).
    const base = [0, 1.1, 0.45];
    const ks = [k(0.27, 0.12, base.slice(), 'main'), k(0.72, 0.14, G.scale(base, -0.75), 'main')];
    const ang = (phase * 180 / Math.PI) % 360;
    ks.forEach(function (kk) { kk.v = G.rotFrontal(kk.v, ang - 90); kk.v = G.scale(kk.v, 0.4 + 0.6 * Math.abs(Math.cos(phase))); });
    return { dur: Math.min(0.32, Math.max(0.2, cycle || 0.26)), kernels: ks };
  }
  function escapeQRS(r) {
    // Ventricular escape: wide, LBBB-like with a leftward axis. CLINICIAN REVIEW
    const ks = LOOPS.lbbb();
    fitAxis(ks, -20);
    return { dur: Math.max(150, r.qrsEff + 60) / 1000, kernels: ks };
  }

  // ---------- repolarisation ----------
  const NORMAL_T = [0.30, 0.27, 0.17];
  function tVectorFor(r, qrs, kind) {
    const mean = G.unit(K.meanVector(qrs.kernels));
    let tv;
    const c = r.conduction;
    if (r.tVector) tv = r.tVector.slice();
    else if (kind === 'vent' || kind === 'paced' || kind === 'escape' || kind === 'pvc' || c.lbbb) {
      tv = G.scale(mean, -0.55);                     // secondary: opposite the QRS
    } else {
      tv = G.rotFrontal(NORMAL_T, clamp(0.4 * (r.axis - 60), -40, 30));
      if (c.rbbb) {
        const rv = qrs.kernels.filter(function (kk) { return kk.role === 'rv'; })[0];
        if (rv) tv = G.add(G.scale(tv, 0.7), G.scale(G.unit(rv.v), -0.25));
      }
      if (r.strain > 0) {                            // LVH "strain": T turns away from the big leftward forces
        const main = qrs.kernels.filter(function (kk) { return kk.role === 'main'; })[0];
        tv = G.add(G.scale(tv, 1 - r.strain), G.scale(G.unit(main.v), -0.45 * r.strain));
      }
      if (r.rvh > 0) tv = G.add(tv, G.scale([-0.3, 0.1, 0.9], -0.25 * r.rvh));
      if (r.wpw > 0) tv = G.add(G.scale(tv, 1 - 0.4 * Math.min(1, r.wpw)), G.scale(DELTA_DIR, -0.18 * Math.min(1, r.wpw)));   // secondary: away from the delta wave
      if (r.er > 0) tv = G.scale(tv, 1 + 0.35 * r.er);   // early repolarisation: prominent T waves
      if (r.juvenileT > 0) tv = G.add(tv, [0.05 * r.juvenileT, 0, -0.5 * r.juvenileT]);   // T turned posterior: inverted right precordial T. CLINICIAN REVIEW
      if (r.epsilon > 0) tv = G.add(tv, [-0.1 * r.epsilon, 0, -0.75 * r.epsilon]);       // ARVC: T inverted V1-V3. CLINICIAN REVIEW
      if (r.wellens === 'B') tv = G.add(G.scale(tv, 0.6), [0.05, 0.05, -0.8]);           // Wellens B: deep T inversion V2-V4. CLINICIAN REVIEW
      if (r.rvStrain > 0) tv = G.add(tv, G.scale([0.1, -0.35, -0.55], r.rvStrain));    // RV strain: T inverted in III and V1-V3. CLINICIAN REVIEW
      if (r.digoxin > 0) tv = G.scale(tv, 1 - 0.75 * r.digoxin);
    }
    tv = G.scale(tv, r.tScale * r.fx.tAmp);
    return tv;
  }

  // Injury current points toward the injured territory. CLINICIAN REVIEW: directions are idealised.
  const INJURY_DIRS = {
    lad: G.unit([0.35, -0.15, 0.92]),        // anterior (V1-V4, I, aVL); reciprocal inferior
    lcx: G.unit([0.75, -0.22, -0.55]),       // lateral and posterior (I, aVL, V5-V6); reciprocal III, aVF, V1-V3. CLINICIAN REVIEW
    rca: G.unit([-0.30, 0.95, -0.05]),       // inferior, rightward (III > II); reciprocal aVL
    posterior: G.unit([0, 0.10, -1]),        // posterior: ST depression V1-V3, elevation V7-V9
    rv: G.unit([-0.75, 0.35, 0.55]),         // right ventricle: elevation in V4R and V1, III more than II
    apex: G.unit([0.7, 0.55, 0.3])           // apical ballooning (takotsubo): V2-V6 and inferior, aVR depressed, V1 spared
  };
  /* Diffuse injury toward the apex, as in pericarditis: elevation in I, II, aVL, aVF and
     V2-V6, depression only in aVR (and sometimes V1), II more than III. */
  const PERI_DIR = G.unit([0.6, 0.7, 0.1]);
  function injuryVector(r) {
    const D = INJURY_DIRS;
    let s = [0, 0, 0];
    Object.keys(D).forEach(function (name) { if (r.st[name]) s = G.add(s, G.scale(D[name], r.st[name])); });
    if (r.pericarditis > 0) s = G.add(s, G.scale(PERI_DIR, 0.16 * r.pericarditis));
    return s;
  }

  function tShape(peaked) {
    const p = clamp(peaked, 0, 1);
    return [
      { t: 0.45 + 0.05 * p, w: 0.15 + 0.0167 * p, a: 1 },
      { t: 0.75, w: 0.0833, a: 0.35 * (1 - p) }
    ];
  }
  // Fraction of the T wave's duration at which the tangent method puts its end.
  const tauCache = {};
  function tangentFraction(peaked) {
    const key = Math.round(peaked * 100);
    if (tauCache[key] != null) return tauCache[key];
    const n = 801;
    const ks = tShape(peaked).map(function (s) { return { t: s.t, w: s.w, v: [s.a, 0, 0] }; });
    const y = K.scalarShape(ks, [1, 0, 0], n);
    const res = Tan.tangentEnd(y, 1, n - 2, 1 / (n - 1));
    tauCache[key] = res ? res.end / (n - 1) : 0.9;
    return tauCache[key];
  }

  /* One ventricular beat's repolarisation timing. qtMs is the QT the measured
     strip should show (tangent method), so the T is placed to make it so. */
  function repolarisation(r, qrsDur, qtS, kind) {
    const peaked = r.fx.peaked;
    const qtBase = 0.41 * Math.cbrt(r._rrNominal || 0.83);
    let tDur = clamp(0.55 * qtBase, 0.15, 0.30) * r.tWidth * r.fx.tDur;
    if (kind === 'vent' || kind === 'paced' || kind === 'escape') tDur *= 1.1;
    const tau = tangentFraction(peaked);
    let tOn = qtS - tau * tDur;
    if (tOn < qrsDur + 0.01) {                      // short QT: no room for an ST segment
      tDur = Math.max(0.09, (qtS - qrsDur - 0.01) / tau);
      tOn = qtS - tau * tDur;
    }
    if (r.fx.sine > 0) { tDur = 0.24; tOn = qrsDur - 0.03; }
    return { tOn: tOn, tDur: tDur, shape: tShape(peaked) };
  }

  // ---------- atrial waves ----------
  function pWave(r, kind) {
    const dur = r.pDurEff / 1000;
    let ks;
    if (kind === 'ectopic') ks = [k(0.5, 0.1667, [0.06, -0.12, 0.03])];          // low atrial: superior P
    else if (MAT_P[kind]) ks = [k(0.5, 0.1667, MAT_P[kind].slice())];
    else if (kind === 'retro') ks = [k(0.5, 0.1667, [-0.02, -0.13, 0.04])];     // retrograde: negative in II, III, aVF
    else {
      const ra = 1 + 1.6 * r.rae, la = 1 + 0.6 * r.lae;
      ks = [
        k(0.30, 0.10, [0.03 * ra, 0.11 * ra, 0.07 * ra], 'ra'),                  // right atrium: inferior, forward
        k(0.65, 0.1167, [0.10 * la, 0.06 * la, -0.04 * la - 0.08 * r.lae], 'la') // left atrium: leftward, backward
      ];
    }
    const scale = r.fx.pScale;
    ks.forEach(function (kk) { kk.v = G.scale(kk.v, scale); });
    return { dur: kind === 'retro' ? 0.08 : (kind === 'ectopic' || MAT_P[kind] ? 0.09 : dur), kernels: ks };
  }
  /* Ectopic atrial foci, each with its own P direction: a premature atrial beat (pac)
     and the competing foci of multifocal atrial tachycardia (mat1-3). CLINICIAN REVIEW */
  const MAT_P = {
    pac: [0.11, 0.03, -0.05],      // high left atrium: upright in I, flat inferiorly
    mat1: [0.13, 0.03, 0.04],      // axis about +15 deg
    mat2: [-0.03, 0.15, 0.02],     // axis about +100 deg: negative in I
    mat3: [0.08, -0.10, 0.05]      // axis about -50 deg: negative inferiorly
  };

  function flutterWave(r) {
    // Typical (counter-clockwise) flutter: slow superior downslope, quick upstroke:
    // negative sawtooth in II, III, aVF; upright flutter waves in V1. CLINICIAN REVIEW
    const cyc = 60 / r.flutterRate;
    // The kernels run past the cycle on purpose: neighbouring waves overlap, so
    // there is no flat baseline between them.
    return { dur: cyc, kernels: [
      k(0.45, 0.175, [0.02, -0.26, 0.10]),
      k(0.90, 0.065, [0.00, 0.24, 0.02])
    ] };
  }

  return {
    DEFAULTS: DEFAULTS, resolve: resolve, merge: merge,
    conductedQRS: conductedQRS, ventricularQRS: ventricularQRS, escapeQRS: escapeQRS,
    tVectorFor: tVectorFor, ER_J: ER_J, injuryVector: injuryVector, repolarisation: repolarisation,
    pWave: pWave, flutterWave: flutterWave, torsadesQRS: torsadesQRS, MAT_P: MAT_P, tangentFraction: tangentFraction,
    transitionOf: transitionOf, precordialAreas: precordialAreas, INJURY_DIRS: INJURY_DIRS
  };
});
