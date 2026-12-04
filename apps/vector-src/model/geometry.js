/* model/geometry: how the heart's dipole H(t) becomes 12 leads.

   Coordinates (body axes, the patient facing you):
     x = left, y = inferior (toward the feet), z = anterior (toward the chest wall).

   LIMB LEADS: the hexaxial frontal plane. Lead I points to 0 deg, II to +60,
   III to +120 (angles measured from +x toward +y, i.e. clockwise as drawn on
   the hexaxial diagram). I, II and III are projections of H onto unit vectors.
   The augmented leads follow from Goldberger's equations
     aVR = -(I + II)/2,  aVL = (I - III)/2,  aVF = (II + III)/2,
   so they point to -150, -30 and +90 deg with length sqrt(3)/2. Einthoven's law
   (II = I + III) and aVR + aVL + aVF = 0 therefore hold exactly.

   PRECORDIAL LEADS: the Dower transform (Dower GE, Machado HB, Osborne JA.
   On deriving the electrocardiogram from vectorcardiographic leads. Clin
   Cardiol 1980;3:87-95), which synthesises V1-V6 from orthogonal Frank X, Y, Z
   leads. Its pseudo-inverse is the "inverse Dower" matrix (Edenbrandt L,
   Pahlm O. Vectorcardiogram synthesized from a 12-lead ECG: superiority of the
   inverse Dower matrix. J Electrocardiol 1988;21:361-7). The forward values
   below were checked on 2026-12-03 by taking the pseudo-inverse of the
   published inverse-Dower table (as reprinted in PMC6678609, Table 2); they
   agree to +/-0.003. Frank's Z is positive POSTERIORLY, so our anterior z
   enters with the opposite sign.
   The model's dipole is treated as if it were the Frank X, Y, Z leads: an
   idealised, orthogonal teaching model, not a torso simulation.

   ELECTRODES: leads are built from electrode potentials (RA, LA, LL, V1-V6,
   with Wilson's central terminal at 0), so noise lands on electrodes and a
   swapped limb electrode changes exactly the leads it would on a real cart. */
Vector.define('model/geometry', [], function () {
  'use strict';
  const DEG = Math.PI / 180;
  const R32 = Math.sqrt(3) / 2;
  const LEADS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
  const LIMB_ANGLES = { I: 0, II: 60, III: 120, aVR: -150, aVL: -30, aVF: 90 };

  // Dower 1980, columns Frank X, Y, Z (Z posterior-positive).
  const DOWER = {
    V1: [-0.515, 0.157, -0.917],
    V2: [0.044, 0.164, -1.387],
    V3: [0.882, 0.098, -1.277],
    V4: [1.213, 0.127, -0.601],
    V5: [1.125, 0.127, -0.086],
    V6: [0.831, 0.076, 0.230]
  };
  const PRECORDIAL = ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'];

  // Lead vectors in model coordinates: lead = dot(LEAD_VECTORS[name], H).
  const LEAD_VECTORS = {
    I: [1, 0, 0],
    II: [0.5, R32, 0],
    III: [-0.5, R32, 0],
    aVR: [-0.75, -R32 / 2, 0],
    aVL: [0.75, -R32 / 2, 0],
    aVF: [0, R32, 0]
  };
  PRECORDIAL.forEach(function (k) {
    const d = DOWER[k];
    LEAD_VECTORS[k] = [d[0], d[1], -d[2]];
  });

  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norm(a) { return Math.sqrt(dot(a, a)); }
  function unit(a) { const n = norm(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; }
  function scale(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }

  // Frontal-plane rotation (about the anterior axis): +deg turns left toward inferior.
  function rotFrontal(v, deg) {
    const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG);
    return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
  }
  // Horizontal-plane rotation (about the vertical axis): +deg turns left toward anterior.
  function rotHorizontal(v, deg) {
    const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG);
    return [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c];
  }
  function frontalAngle(v) { return Math.atan2(v[1], v[0]) / DEG; }
  function wrapDeg(a) { let x = ((a + 180) % 360 + 360) % 360 - 180; if (x === -180) x = 180; return x; }

  /* Extra leads for Tier 4. Right-sided V3R-V6R sit at the mirror images of V3-V6
     across the midline, so their lead vectors are V3-V6 with x reversed. Posterior
     V7-V9 (posterior axillary line, tip of the scapula, beside the spine, at the
     level of V6) continue V6's direction round the back, with less voltage because
     they are further from the heart. Both are teaching approximations: the Dower
     transform does not cover them. CLINICIAN REVIEW */
  const EXTRA = ['V3R', 'V4R', 'V5R', 'V6R', 'V7', 'V8', 'V9'];
  const EXTRA_VECTORS = {};
  ['V3', 'V4', 'V5', 'V6'].forEach(function (k) { const v = LEAD_VECTORS[k]; EXTRA_VECTORS[k + 'R'] = [-v[0], v[1], v[2]]; });
  (function () {
    const v6 = LEAD_VECTORS.V6, m = Math.hypot(v6[0], v6[2]);
    [['V7', -45, 0.9], ['V8', -70, 0.85], ['V9', -95, 0.8]].forEach(function (a) {
      const r = a[1] * DEG;
      EXTRA_VECTORS[a[0]] = [m * a[2] * Math.cos(r), v6[1], m * a[2] * Math.sin(r)];
    });
  })();

  // Electrode potentials for one sample (Wilson's central terminal = 0).
  // I = LA - RA = x, II = LL - RA = x/2 + y*sqrt(3)/2.
  function electrodesAt(x, y, z, out) {
    const I = x, II = 0.5 * x + R32 * y;
    out.RA = -(I + II) / 3;
    out.LA = (2 * I - II) / 3;
    out.LL = (2 * II - I) / 3;
    for (let i = 0; i < 6; i++) {
      const d = DOWER[PRECORDIAL[i]];
      out[PRECORDIAL[i]] = d[0] * x + d[1] * y - d[2] * z;
    }
    return out;
  }

  // Which physical electrode each cable is really attached to.
  const REVERSALS = {
    none: { label: 'Correct placement' },
    'LA-RA': { label: 'Left and right arm electrodes swapped', swap: ['LA', 'RA'] },
    'RA-LL': { label: 'Right arm and left leg electrodes swapped', swap: ['RA', 'LL'] },
    'LA-LL': { label: 'Left arm and left leg electrodes swapped', swap: ['LA', 'LL'] }
  };

  // Electrode arrays -> 12 lead arrays (applies a reversal by swapping cables).
  function leadsFromElectrodes(e, reversal) {
    let RA = e.RA, LA = e.LA, LL = e.LL;
    const rev = REVERSALS[reversal] || REVERSALS.none;
    if (rev.swap) {
      const m = { RA: RA, LA: LA, LL: LL };
      const a = rev.swap[0], b = rev.swap[1];
      const t = m[a]; m[a] = m[b]; m[b] = t;
      RA = m.RA; LA = m.LA; LL = m.LL;
    }
    const n = RA.length;
    const out = {};
    LEADS.forEach(function (k) { out[k] = new Float32Array(n); });
    // Wilson's terminal of the (possibly swapped) limb electrodes is unchanged by a swap.
    for (let i = 0; i < n; i++) {
      const ra = RA[i], la = LA[i], ll = LL[i];
      const wct = (ra + la + ll) / 3;
      out.I[i] = la - ra;
      out.II[i] = ll - ra;
      out.III[i] = ll - la;
      out.aVR[i] = ra - (la + ll) / 2;
      out.aVL[i] = la - (ra + ll) / 2;
      out.aVF[i] = ll - (ra + la) / 2;
      for (let j = 0; j < 6; j++) out[PRECORDIAL[j]][i] = e[PRECORDIAL[j]][i] - wct;
    }
    return out;
  }

  return {
    DEG: DEG, R32: R32, LEADS: LEADS, LIMB_ANGLES: LIMB_ANGLES, DOWER: DOWER,
    PRECORDIAL: PRECORDIAL, LEAD_VECTORS: LEAD_VECTORS, EXTRA: EXTRA, EXTRA_VECTORS: EXTRA_VECTORS, REVERSALS: REVERSALS,
    dot: dot, norm: norm, unit: unit, scale: scale, add: add,
    rotFrontal: rotFrontal, rotHorizontal: rotHorizontal, frontalAngle: frontalAngle, wrapDeg: wrapDeg,
    electrodesAt: electrodesAt, leadsFromElectrodes: leadsFromElectrodes
  };
});
