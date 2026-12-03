/* heart/anatomy: a schematic heart, its conduction system and the sites that
   start each activation pattern. Pure numbers, no drawing, so the tests can
   check them.

   Everything is built in an "upright" frame (x to the patient's left, y up
   toward the head, z toward the front of the chest, apex pointing down), then
   turned into the model's body frame (x left, y toward the feet, z front) so
   the long axis points to the apex: leftward, inferior and anterior. That puts
   the heart in the same coordinates as the heart vector H(t), so the arrow
   drawn inside it is the same arrow as in the vector view.

   The shapes are teaching idealisations (egg-shaped ventricles, spherical
   atria), not a scanned anatomy. CLINICIAN REVIEW: positions of the nodes,
   bundles and fascicles, and of the pacing, VT and escape sites. */
Vector.define('heart/anatomy', ['model/geometry'], function (G) {
  'use strict';

  // The long axis, base to apex, in body coordinates. CLINICIAN REVIEW
  const APEX = G.unit([0.62, 0.62, 0.48]);
  // Rodrigues rotation taking body "down" (0, 1, 0) onto APEX.
  const ROT = (function () {
    const a = [0, 1, 0], b = APEX;
    const v = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const s = G.norm(v), c = G.dot(a, b), k = G.unit(v);
    const K = [[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]];
    const R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const KK = [0, 1, 2].map(function (i) { return [0, 1, 2].map(function (j) { return K[i][0] * K[0][j] + K[i][1] * K[1][j] + K[i][2] * K[2][j]; }); });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i][j] += s * K[i][j] + (1 - c) * KK[i][j];
    return R;
  })();
  // Upright frame (x left, y up, z front) -> body frame (x left, y feet, z front).
  function toModel(p) {
    const b = [p[0], -p[1], p[2]];
    return [0, 1, 2].map(function (i) { return ROT[i][0] * b[0] + ROT[i][1] * b[1] + ROT[i][2] * b[2]; });
  }

  /* Chambers: ellipsoids with an optional taper toward the bottom (the apex).
     scale: which hypertrophy or enlargement parameter enlarges it. */
  const CHAMBERS = [
    { id: 'lv', name: 'Left ventricle', center: [0.55, -0.35, -0.25], radii: [1.15, 1.85, 1.15], taper: 0.55, scale: 'lvh' },
    { id: 'rv', name: 'Right ventricle', center: [-0.5, -0.1, 0.55], radii: [1.0, 1.45, 0.78], taper: 0.5, scale: 'rvh' },
    { id: 'ra', name: 'Right atrium', center: [-1.05, 1.45, 0.1], radii: [0.85, 0.78, 0.8], taper: 0, scale: 'rae' },
    { id: 'la', name: 'Left atrium', center: [0.5, 1.5, -0.8], radii: [0.88, 0.68, 0.72], taper: 0, scale: 'lae' }
  ];
  function chamber(id) { return CHAMBERS.filter(function (c) { return c.id === id; })[0]; }

  // A point on a chamber's surface from a unit-sphere direction u (upright frame).
  function surface(ch, u, params) {
    const g = 1 + (params ? ((params[ch.scale] || 0) * (ch.id === 'lv' || ch.id === 'rv' ? 0.16 : 0.22)) : 0);
    const k = u[1] < 0 ? 1 - ch.taper * u[1] * u[1] : 1;
    return [ch.center[0] + ch.radii[0] * g * u[0] * k, ch.center[1] + ch.radii[1] * g * u[1], ch.center[2] + ch.radii[2] * g * u[2] * k];
  }

  // Named sites, upright frame. CLINICIAN REVIEW
  const SITES = {
    sa: [-1.0, 2.05, 0.45],            // sinoatrial node: high right atrium, at the superior vena cava
    avn: [-0.25, 0.95, -0.05],         // atrioventricular node: low interatrial septum
    hisEnd: [-0.05, 0.5, 0.05],        // His bundle bifurcates at the top of the muscular septum
    lbStart: [0.12, 0.38, 0.0],
    leftSeptal: [0.15, -0.3, 0.1],     // first ventricular breakthrough: mid left septum
    lafEnd: [0.95, -0.35, 0.55],       // left anterior fascicle: anterosuperior LV
    lpfEnd: [0.75, -0.8, -0.75],       // left posterior fascicle: inferoposterior LV
    rvMod: [-0.85, -0.9, 0.85],        // right bundle via the moderator band: RV anterior papillary
    rightSeptal: [-0.2, -0.3, 0.3],
    rvApex: [-0.35, -1.4, 0.6],        // right-ventricular pacing lead tip
    lvApex: [0.6, -2.15, -0.15],
    vtFocus: [1.1, -1.35, -0.5],       // ventricular focus: inferolateral LV near the apex
    escapeFocus: [-0.15, -0.6, 0.3],   // ventricular escape: low septum
    rvot: [-0.05, 0.3, 0.85],          // right-ventricular outflow tract: the commonest PVC origin. CLINICIAN REVIEW
    bachmannLA: [0.2, 1.85, -0.35],    // Bachmann's bundle enters the left atrium
    ectopicA: [-0.6, 0.75, -0.35],     // low atrial focus near the coronary sinus
    tvCenter: [-0.55, 0.75, 0.45]      // tricuspid annulus: the flutter circuit turns round it
  };

  // The conduction system as polylines (upright frame), drawn as tubes.
  const PATHS = [
    { id: 'internodal-a', role: 'atrial', pts: [SITES.sa, [-0.95, 1.6, 0.6], [-0.6, 1.2, 0.35], SITES.avn] },
    { id: 'internodal-p', role: 'atrial', pts: [SITES.sa, [-1.4, 1.5, -0.1], [-0.8, 1.0, -0.3], SITES.avn] },
    { id: 'bachmann', role: 'atrial', pts: [SITES.sa, [-0.4, 2.05, 0.25], SITES.bachmannLA, [0.75, 1.8, -0.7]] },
    { id: 'his', role: 'his', pts: [SITES.avn, [-0.15, 0.75, 0.0], SITES.hisEnd] },
    { id: 'rb', role: 'rb', pts: [SITES.hisEnd, [-0.2, 0.1, 0.25], SITES.rightSeptal, [-0.45, -0.75, 0.55], SITES.rvMod] },
    { id: 'lb', role: 'lb', pts: [SITES.hisEnd, SITES.lbStart, [0.2, 0.1, 0.05]] },
    { id: 'laf', role: 'laf', pts: [[0.2, 0.1, 0.05], [0.55, -0.05, 0.35], SITES.lafEnd] },
    { id: 'lpf', role: 'lpf', pts: [[0.2, 0.1, 0.05], [0.45, -0.4, -0.4], SITES.lpfEnd] },
    { id: 'lsf', role: 'lb', pts: [[0.2, 0.1, 0.05], SITES.leftSeptal] }
  ];
  // Purkinje fibres: short branches from the bundle ends toward the apex.
  // feed: the bundle or fascicle each branch hangs from (a block there silences it).
  const FEEDS = ['laf', 'lpf', 'lsf', 'rb', 'rb', 'laf', 'lpf'];
  const PURKINJE = [
    [SITES.lafEnd, [1.05, -1.0, 0.45], [0.85, -1.7, 0.1]],
    [SITES.lpfEnd, [1.0, -1.3, -0.55], [0.75, -1.9, -0.3]],
    [SITES.leftSeptal, [0.35, -1.1, 0.0], [0.55, -1.95, -0.1]],
    [SITES.rvMod, [-0.75, -1.25, 0.7], [-0.4, -1.45, 0.65]],
    [SITES.rvMod, [-1.25, -0.5, 0.55]],
    [SITES.lafEnd, [1.45, -0.6, 0.0]],
    [SITES.lpfEnd, [1.35, -0.6, -0.65]]
  ].map(function (pts, i) { return { id: 'purkinje-' + i, role: 'purkinje', feed: FEEDS[i], pts: pts }; });

  // Great vessels, for orientation only (never coloured by activation).
  const VESSELS = [
    { id: 'aorta', r: 0.3, pts: [[0.05, 0.9, 0.05], [-0.05, 2.4, 0.15], [0.45, 3.2, -0.2], [1.15, 3.0, -0.85], [1.3, 2.0, -1.25]] },
    { id: 'pulmonary', r: 0.28, pts: [[-0.15, 0.8, 0.85], [0.15, 2.2, 0.85], [0.75, 2.7, 0.3], [1.35, 2.6, -0.2]] },
    { id: 'svc', r: 0.24, pts: [[-1.05, 2.05, 0.15], [-1.05, 3.3, 0.05]] },
    { id: 'ivc', r: 0.26, pts: [[-1.0, 0.85, -0.1], [-1.0, -0.2, -0.3]] }
  ];
  // The pacing lead: through the superior vena cava and right atrium to the RV apex.
  const LEAD = [[-1.0, 3.6, 0.1], [-1.05, 2.4, 0.15], [-1.0, 1.4, 0.3], [-0.55, 0.6, 0.5], [-0.4, -0.5, 0.65], SITES.rvApex];

  const LABELS = [
    { id: 'sa', text: 'SA node', at: SITES.sa },
    { id: 'avn', text: 'AV node', at: SITES.avn },
    { id: 'his', text: 'His bundle', at: [-0.15, 0.72, 0.0] },
    { id: 'rb', text: 'Right bundle', at: [-0.45, -0.75, 0.55] },
    { id: 'lb', text: 'Left bundle', at: SITES.lbStart },
    { id: 'laf', text: 'Anterior fascicle', at: SITES.lafEnd },
    { id: 'lpf', text: 'Posterior fascicle', at: SITES.lpfEnd },
    { id: 'ra', text: 'RA', at: [-1.7, 1.55, 0.3] },
    { id: 'la', text: 'LA', at: [1.25, 1.65, -0.9] },
    { id: 'rv', text: 'RV', at: [-1.35, -0.6, 0.9] },
    { id: 'lv', text: 'LV', at: [1.55, -0.9, -0.5] }
  ];

  return {
    APEX: APEX, toModel: toModel, CHAMBERS: CHAMBERS, chamber: chamber, surface: surface,
    SITES: SITES, PATHS: PATHS, PURKINJE: PURKINJE, VESSELS: VESSELS, LEAD: LEAD, LABELS: LABELS
  };
});
