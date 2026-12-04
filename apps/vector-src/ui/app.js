/* ui/app: the screen. One model drives everything: pick a preset, move a
   parameter or drag the mean QRS arrow, and the strip is re-synthesised,
   re-measured, redrawn and checked against its criteria. The vector view and
   the paper share one playhead. */
Vector.define('ui/app', ['model/physiology', 'model/synth', 'model/measure', 'model/geometry', 'criteria', 'curriculum/presets',
  'ecgpaper/paper', 'ecgpaper/calipers', 'game/challenges', 'storage/store', 'model/rhythm',
  'vectorview/math', 'vectorview/view3d', 'vectorview/planes', 'vectorview/trace', 'vectorview/draw',
  'heart/scene', 'heart/activation', 'ui/curriculum', 'game/quiz', 'ui/runner', 'ui/progress', 'ecgpaper/monitor', 'game/modes'],
function (PH, SY, ME, G, CR, PRE, PAPER, CAL, CH, STORE, RH, VM, V3, PL, TR, VD, HS, AC, CU, QZ, RN, UP, MON, MD) {
  'use strict';

  const $ = function (sel, root) { return (root || document).querySelector(sel); };
  function el(tag, attrs, kids) {
    const e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'class') e.className = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] === true) e.setAttribute(k, '');
      else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  const fmt = function (x, unit, d) { return x == null || isNaN(x) ? '—' : (d ? x.toFixed(d) : Math.round(x)) + (unit ? ' ' + unit : ''); };
  function getPath(o, path) { return path.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
  function setPath(o, path, v) { const ks = path.split('.'); let a = o; for (let i = 0; i < ks.length - 1; i++) { a[ks[i]] = a[ks[i]] || {}; a = a[ks[i]]; } a[ks[ks.length - 1]] = v; }
  const clone = function (o) { return JSON.parse(JSON.stringify(o)); };

  // Parameter controls. Every one maps to a model parameter.
  const CONTROLS = [
    { group: 'Rhythm', items: [
      { key: 'rhythm', label: 'Rhythm generator', type: 'select', options: [['sinus', 'Sinus node'], ['atrial', 'Ectopic atrial focus'], ['flutter', 'Flutter circuit'], ['af', 'Fibrillating atria'], ['junctional', 'Junctional'], ['ventricular', 'Ventricular focus'], ['paced', 'Paced (VVI)']] },
      { key: 'rate', label: 'Rate', unit: 'bpm', min: 25, max: 220, step: 1, hide: function (p) { return p.rhythm === 'flutter'; } },
      { key: 'flutterRate', label: 'Flutter wave rate', unit: '/min', min: 220, max: 350, step: 5, hide: function (p) { return p.rhythm !== 'flutter'; } },
      { key: 'av.mode', label: 'AV conduction', type: 'select', options: [['1:1', '1:1'], ['mobitz1', 'Mobitz I (Wenckebach)'], ['mobitz2', 'Mobitz II'], ['2:1', '2:1'], ['chb', 'Complete block']], hide: function (p) { return p.rhythm !== 'sinus' && p.rhythm !== 'atrial'; } },
      { key: 'av.ratio', label: 'P waves per group', unit: '', min: 3, max: 6, step: 1, hide: function (p) { return !/mobitz/.test(p.av.mode) || (p.rhythm !== 'sinus' && p.rhythm !== 'atrial'); } },
      { key: 'av.escapeRate', label: 'Escape rate', unit: 'bpm', min: 20, max: 60, step: 1, hide: function (p) { return p.av.mode !== 'chb'; } },
      { key: 'atrialRate', label: 'Independent atrial rate', unit: 'bpm', min: 0, max: 140, step: 1, hide: function (p) { return p.rhythm !== 'ventricular'; } }
    ] },
    { group: 'Intervals and axis', items: [
      { key: 'pr', label: 'PR', unit: 'ms', min: 80, max: 400, step: 5 },
      { key: 'qrs', label: 'QRS', unit: 'ms', min: 70, max: 200, step: 2 },
      { key: 'qtc', label: 'QTc target (Fridericia)', unit: 'ms', min: 320, max: 620, step: 5 },
      { key: 'axis', label: 'Frontal QRS axis', unit: '°', min: -180, max: 180, step: 1 },
      { key: 'transition', label: 'Precordial transition', unit: '', min: 1.5, max: 5, step: 0.1, show: function (v) { return 'V' + (+v).toFixed(1); } }
    ] },
    { group: 'Conduction', items: [
      { key: 'conduction.rbbb', label: 'Right bundle branch block', type: 'check' },
      { key: 'conduction.lbbb', label: 'Left bundle branch block', type: 'check' },
      { key: 'conduction.lafb', label: 'Left anterior fascicular block', type: 'check' },
      { key: 'conduction.lpfb', label: 'Left posterior fascicular block', type: 'check' }
    ] },
    { group: 'Chambers', items: [
      { key: 'lvh', label: 'LV hypertrophy', unit: '', min: 0, max: 1, step: 0.1 },
      { key: 'strain', label: 'LV strain pattern', unit: '', min: 0, max: 1, step: 0.1 },
      { key: 'rvh', label: 'RV hypertrophy', unit: '', min: 0, max: 1, step: 0.1 },
      { key: 'rae', label: 'Right atrial abnormality', unit: '', min: 0, max: 1, step: 0.1 },
      { key: 'lae', label: 'Left atrial abnormality', unit: '', min: 0, max: 1, step: 0.1 }
    ] },
    { group: 'Injury current (ST)', items: [
      { key: 'st.lad', label: 'LAD territory', unit: 'mV', min: -0.2, max: 0.5, step: 0.02 },
      { key: 'st.rca', label: 'RCA territory', unit: 'mV', min: -0.2, max: 0.5, step: 0.02 },
      { key: 'st.lcx', label: 'LCx territory', unit: 'mV', min: -0.2, max: 0.5, step: 0.02 },
      { key: 'st.posterior', label: 'Posterior wall', unit: 'mV', min: -0.2, max: 0.5, step: 0.02 }
    ] },
    { group: 'Electrolytes', items: [
      { key: 'k', label: 'Potassium', unit: 'mmol/L', min: 2.0, max: 9.5, step: 0.1 },
      { key: 'ca', label: 'Calcium (total)', unit: 'mg/dL', min: 5.5, max: 15, step: 0.1 }
    ] }
  ];

  function start(root) {
    const store = STORE.create();
    const S = {
      presetId: store.get('preset', 'normal'),
      params: null,
      seed: store.get('seed', 1),
      speed: store.get('speed', 25),
      gain: store.get('gain', 10),
      zoom: null,
      calMode: 'off',
      march: false,
      strip: null, m: null, lay: null,
      challenge: null,
      t: store.get('vvTime', 1.0), lead: store.get('vvLead', 'II'), vvRate: store.get('vvRate', 0.25),
      cyc: [], LV: null, targets: null, R: 1, trTable: null
    };
    if (G.LEADS.indexOf(S.lead) < 0 && G.EXTRA.indexOf(S.lead) < 0) S.lead = 'II';
    const reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (!PRE.BY_ID[S.presetId]) S.presetId = 'normal';
    let theme = STORE.getTheme();
    document.documentElement.setAttribute('data-theme', theme);

    // ---------- layout ----------
    root.textContent = '';
    const header = el('header', { class: 'top' }, [
      el('div', { class: 'wrap top-row' }, [
        el('a', { class: 'back', href: '../hub.html', text: '‹ Member Creations' }),
        el('button', { class: 'btn quiet', type: 'button', id: 'theme-btn', onclick: toggleTheme })
      ]),
      el('div', { class: 'wrap' }, [
        el('p', { class: 'eyebrow', text: 'Vector · ECG learning hub · preview' }),
        el('h1', { text: 'Twelve leads, one heart vector' }),
        el('p', { class: 'lede', text: 'Every tracing here comes from a single model of the heart’s electrical vector. Change one thing, the rate, the axis, a blocked bundle, the potassium, and all twelve leads change together, the way they do in a patient. Measure it with calipers and check yourself against the numbers.' })
      ])
    ]);
    root.appendChild(header);

    const main = el('main', { class: 'wrap' });
    root.appendChild(main);

    // Toolbar
    const presetSel = el('select', { id: 'preset', onchange: function () { loadPreset(presetSel.value); } });
    const groups = {};
    PRE.LIST.forEach(function (p) {
      if (!groups[p.group]) { groups[p.group] = el('optgroup', { label: p.group }); presetSel.appendChild(groups[p.group]); }
      groups[p.group].appendChild(el('option', { value: p.id, text: p.title }));
    });
    presetSel.appendChild(el('option', { value: 'custom', text: 'Custom (your parameters)', disabled: true }));
    const speedSel = el('select', { id: 'speed', onchange: function () { S.speed = +speedSel.value; store.set('speed', S.speed); redraw(); } }, [
      el('option', { value: '25', text: '25 mm/s' }), el('option', { value: '50', text: '50 mm/s' })]);
    const gainSel = el('select', { id: 'gain', onchange: function () { S.gain = +gainSel.value; store.set('gain', S.gain); redraw(); } }, [
      el('option', { value: '10', text: '10 mm/mV' }), el('option', { value: '5', text: '5 mm/mV (half)' })]);
    const calSel = el('select', { id: 'calmode', onchange: function () { setCalMode(calSel.value); } }, [
      el('option', { value: 'off', text: 'Calipers off' }), el('option', { value: 'time', text: 'Time calipers' }), el('option', { value: 'amp', text: 'Amplitude calipers' })]);
    const marchBox = el('input', { type: 'checkbox', id: 'march', onchange: function () { S.march = marchBox.checked; cal.setMarch(S.march); } });
    const noiseBoxes = ['wander', 'hum', 'muscle'].map(function (k) {
      return el('input', { type: 'checkbox', id: 'noise-' + k, onchange: function (e) { S.params.noise[k] = e.target.checked; regen(true); } });
    });
    const setSel = el('select', { id: 'lead-set', onchange: function () { S.params.leadSet = setSel.value; regen(); } });   // a view choice: the diagnosis stays
    Object.keys(PAPER.LEAD_SETS).forEach(function (k) { setSel.appendChild(el('option', { value: k, text: PAPER.LEAD_SETS[k].label })); });
    const revSel = el('select', { id: 'reversal', onchange: function () { S.params.reversal = revSel.value; markCustom(); regen(); } });
    Object.keys(G.REVERSALS).forEach(function (k) { revSel.appendChild(el('option', { value: k, text: k === 'none' ? 'Cables correct' : 'Swap ' + k.replace('-', ' and ') })); });

    const toolbar = el('section', { class: 'card toolbar', 'aria-label': 'Strip settings' }, [
      field('Preset', presetSel, 'wide'),
      field('Paper speed', speedSel),
      field('Gain', gainSel),
      field('Calipers', calSel),
      el('label', { class: 'check', for: 'march' }, [marchBox, ' March out']),
      el('div', { class: 'zoom', role: 'group', 'aria-label': 'Zoom' }, [
        el('button', { class: 'btn icon', type: 'button', 'aria-label': 'Zoom out', onclick: function () { zoomBy(1 / 1.25); }, text: '−' }),
        el('button', { class: 'btn icon', type: 'button', 'aria-label': 'Zoom to fit', onclick: function () { S.zoom = null; redraw(); }, text: 'Fit' }),
        el('button', { class: 'btn icon', type: 'button', 'aria-label': 'Zoom in', onclick: function () { zoomBy(1.25); }, text: '+' })
      ]),
      el('button', { class: 'btn', type: 'button', onclick: function () { S.seed = 1 + Math.floor(Math.random() * 9999); store.set('seed', S.seed); regen(); }, text: 'New strip' })
    ]);
    // ---------- progress and lessons (Tiers 1-3) ----------
    const link = RN.studyLink(el, function (presetId, seed, focus) { study(presetId, seed, focus); }, reducedMotion, function () { prog.seeWhy(); });
    const prog = UP.create({
      el: el, store: store, reducedMotion: reducedMotion, go: link.go,
      theme: function () { return theme; },
      openTopic: function (id) { learn.openTopic(id, true); }
    });
    const learn = CU.create({
      el: el, store: store, reducedMotion: reducedMotion, go: link.go, progress: prog,
      theme: function () { return theme; }
    });
    main.appendChild(prog.card);
    main.appendChild(learn.card);
    main.appendChild(toolbar);

    // ---------- the 3D heart ----------
    let heart = null, heartState = 'idle', heartPhaseText = '', c3 = -1;
    const heartStage = el('div', { class: 'heart-stage' }, [el('p', { class: 'heart-wait', text: 'The 3D heart loads when you scroll to it.' })]);
    const heartPhase = el('p', { class: 'heart-phase', 'aria-live': 'off' });
    const heartPattern = el('p', { class: 'heart-pattern small' });
    const heartViews = {};
    Object.keys(HS.VIEWS).forEach(function (k) {
      heartViews[k] = el('button', { class: 'chip', type: 'button', 'aria-pressed': k === 'angled' ? 'true' : 'false', disabled: true, onclick: function () { heartView(k); }, text: HS.VIEWS[k].label });
    });
    const labelsBox = el('input', { type: 'checkbox', id: 'heart-labels', checked: store.get('heartLabels', true), onchange: function () { store.set('heartLabels', labelsBox.checked); if (heart) heart.setLabels(labelsBox.checked); } });
    const arrowBox = el('input', { type: 'checkbox', id: 'heart-arrow', checked: store.get('heartArrow', true), onchange: function () { store.set('heartArrow', arrowBox.checked); if (heart) heart.setVector(arrowBox.checked); } });
    const hk = function (cls, text) { return el('span', { class: 'heart-key ' + cls }, [el('i', { 'aria-hidden': 'true' }), text]); };
    main.appendChild(el('section', { class: 'card heart-card', 'aria-labelledby': 'heart-title' }, [
      el('div', { class: 'vv-head' }, [
        el('h2', { id: 'heart-title', text: 'The heart' }),
        el('p', { class: 'vv-intro', text: 'The same beat, in the heart itself. Tissue lights up as it depolarises and fades as it repolarises; the conduction system glows as the signal travels through it. The arrow inside is the heart vector, the sum of every activation front at that instant, so it is the same arrow as in the vector view below. Drag to turn the heart; play, pause and scrub with the controls under the vector view.' })
      ]),
      heartStage,
      el('div', { class: 'row vv-views', role: 'group', 'aria-label': 'Heart viewpoint' }, Object.keys(heartViews).map(function (k) { return heartViews[k]; })),
      el('div', { class: 'row heart-opts' }, [
        el('label', { class: 'check', for: 'heart-labels' }, [labelsBox, ' Labels']),
        el('label', { class: 'check', for: 'heart-arrow' }, [arrowBox, ' Heart vector'])
      ]),
      heartPhase, heartPattern,
      el('p', { class: 'vv-legend' }, [hk('rest', 'Resting'), hk('active', 'Depolarised'), hk('front', 'Activation front'), hk('cond', 'Conduction system'), hk('block', 'Block'), hk('inj', 'Injury current (ST)')]),
      el('p', { class: 'small heart-note', text: 'A schematic heart, not a scan: chambers are idealised shapes and activation spreads at simplified speeds. Atrial repolarisation is shown but is hidden inside the QRS on a real tracing.' })
    ]));

    // ---------- the heart vector ----------
    const vvCanvas = el('canvas', { class: 'vv-3d', tabindex: '0', role: 'img' });
    const viewBtns = {};
    Object.keys(V3.VIEWS).forEach(function (k) {
      viewBtns[k] = el('button', { class: 'chip', type: 'button', 'aria-pressed': k === 'angled' ? 'true' : 'false', onclick: function () { setView(k); }, text: V3.VIEWS[k].label });
    });
    const frontWrap = el('div', { class: 'vv-plane-wrap' });
    const horizWrap = el('div', { class: 'vv-plane-wrap' });
    const frontNote = el('p', { class: 'vv-note' });
    const horizNote = el('p', { class: 'vv-note' });
    const playBtn = el('button', { class: 'btn go vv-play', type: 'button', onclick: function () { setPlaying(!wantPlay, true); } });
    const rateSel = el('select', { id: 'vv-rate', onchange: function () { S.vvRate = +rateSel.value; store.set('vvRate', S.vvRate); } },
      [['1', 'Real time'], ['0.5', '½ speed'], ['0.25', '¼ speed'], ['0.1', '1/10 speed']].map(function (o) { return el('option', { value: o[0], text: o[1] }); }));
    const scrub = el('input', { type: 'range', id: 'vv-scrub', min: 0, max: 10, step: 0.002, 'aria-label': 'Playhead: time in the strip', oninput: function () { S.t = +scrub.value; renderVV(); } });
    const timeOut = el('output', { class: 'vv-time', for: 'vv-scrub' });
    const chips = {};
    G.LEADS.concat(G.EXTRA).forEach(function (k) { chips[k] = el('button', { class: 'chip', type: 'button', 'aria-pressed': 'false', onclick: function () { selectLead(k); }, text: k }); });
    const readout = el('p', { class: 'vv-readout' });
    const traceCanvas = el('canvas', { class: 'vv-trace', role: 'img' });
    let vvMain = null, keyP = null, keyT = null;
    const vvLessonNote = el('p', { class: 'vv-lesson-note', hidden: true, role: 'status' });
    const gainNote = el('p', { class: 'vv-note vv-gain-note', text: 'The P and T loops are much smaller than the QRS loop, so they are drawn magnified by the factor shown, and the arrow grows by the same factor while it traces them. Voltages in the readout are true.' });
    const key = function (cls, text) { return el('span', { class: 'vv-key ' + cls }, [el('i', { 'aria-hidden': 'true' }), text]); };
    main.appendChild(el('section', { class: 'card vv-card', 'aria-labelledby': 'vv-title' }, [
      el('div', { class: 'vv-head' }, [
        el('h2', { id: 'vv-title', text: 'The heart vector' }),
        vvLessonNote,
        el('p', { class: 'vv-intro', text: 'The arrow is the heart’s electrical vector at one instant. As the heart activates, its tip traces a loop: P, then QRS, then T. Every lead records the arrow’s shadow on that lead’s own axis, so an arrow pointing toward a lead’s positive end writes an upward deflection. Drag the thick QRS-axis arrow in either plane and all twelve leads on the paper change with it.' })
      ]),
      el('div', { class: 'vv-grid' }, [
        vvMain = el('div', { class: 'vv-main' }, [
          el('div', { class: 'vv-3d-wrap' }, [vvCanvas]),
          el('div', { class: 'row vv-views', role: 'group', 'aria-label': 'Viewpoint' }, Object.keys(viewBtns).map(function (k) { return viewBtns[k]; })),
          el('p', { class: 'vv-legend' }, [keyP = key('p', 'P loop'), key('qrs', 'QRS loop'), keyT = key('t', 'T loop'), key('h', 'Vector now'), key('mean', 'Mean QRS axis'), key('st', 'ST vector')])
        ]),
        el('div', { class: 'vv-side' }, [
          el('figure', { class: 'vv-plane' }, [
            el('figcaption', {}, [el('h3', { text: 'Frontal plane' }), el('span', { class: 'small', text: 'Facing the patient: their left on the right, feet at the bottom.' })]),
            frontWrap, frontNote
          ]),
          el('figure', { class: 'vv-plane' }, [
            el('figcaption', {}, [el('h3', { text: 'Horizontal plane' }), el('span', { class: 'small', text: 'Seen from the feet: front of the chest at the top, their left on the right.' })]),
            horizWrap, horizNote
          ])
        ])
      ])
    ]));
    const vvControls = [
      el('div', { class: 'vv-transport' }, [
        playBtn,
        el('button', { class: 'btn icon', type: 'button', 'aria-label': 'Previous beat', onclick: function () { jumpBeat(-1); }, text: '⏮' }),
        el('button', { class: 'btn icon', type: 'button', 'aria-label': 'Next beat', onclick: function () { jumpBeat(1); }, text: '⏭' }),
        field('Speed', rateSel),
        el('div', { class: 'vv-scrub' }, [scrub]),
        timeOut
      ]),
      el('div', { class: 'vv-leads', role: 'group', 'aria-label': 'Lead to follow' }, [el('span', { class: 'small', text: 'Follow a lead:' })].concat(G.LEADS.concat(G.EXTRA).map(function (k) { return chips[k]; }))),
      readout,
      el('div', { class: 'vv-trace-wrap' }, [traceCanvas]),
      gainNote
    ];
    vvControls.forEach(function (n) { vvMain.appendChild(n); });

    // Paper
    const canvas = el('canvas', { role: 'img', id: 'paper' });
    const calLayer = el('div', { class: 'cal-layer' });
    const phCols = el('div', { class: 'ph-line' });
    const phRhythm = el('div', { class: 'ph-line' });
    const phHandle = el('button', { class: 'ph-handle', type: 'button', role: 'slider', 'aria-label': 'Playhead on the rhythm strip', 'aria-valuemin': '0', 'aria-valuemax': '10' });
    const leadBox = el('div', { class: 'lead-box' });
    const phLayer = el('div', { class: 'ph-layer' }, [leadBox, phCols, phRhythm, phHandle]);
    const paperInner = el('div', { class: 'paper-inner' }, [canvas, phLayer, calLayer]);
    const scroller = el('div', { class: 'paper-scroll', tabindex: '0', 'aria-label': 'ECG paper. Scroll sideways to see all of it; tap a lead to enlarge it.' }, [paperInner]);
    const calStatus = el('p', { class: 'cal-status', 'aria-live': 'polite' });
    const stripTitle = el('h2', { class: 'strip-title' });
    const stripSummary = el('p', { class: 'strip-summary' });
    main.appendChild(el('section', { class: 'card paper-card', 'aria-label': 'Twelve-lead ECG' }, [
      el('div', { class: 'paper-head' }, [el('div', {}, [stripTitle, stripSummary]), calStatus]),
      scroller,
      el('p', { class: 'small', text: 'Tap or click a lead to enlarge it (the vector view follows that lead too). The line across the paper is the playhead: drag its handle on the rhythm strip to move through the beat. With calipers on, drag the round arms, or focus one and use the arrow keys (Shift moves 1 mm).' })
    ]));
    const cal = CAL.create(calLayer, function (r) {
      calStatus.textContent = r ? (r.mode === 'time' ? 'Calipers: ' + Math.round(r.ms) + ' ms (' + Math.round(r.bpm) + ' per minute)' : 'Calipers: ' + r.mV.toFixed(2) + ' mV (' + r.mm.toFixed(1) + ' mm)') : '';
    });
    scroller.addEventListener('scroll', function () { if (S.lay) cal.setAnchor((scroller.scrollLeft + 24) / pxPerMm()); }, { passive: true });

    // Tap to enlarge
    const bigCanvas = el('canvas', { role: 'img' });
    const bigTitle = el('h2');
    const dialog = el('dialog', { class: 'lead-dialog', 'aria-labelledby': 'lead-dialog-title' }, [
      el('div', { class: 'dialog-head' }, [bigTitle, el('button', { class: 'btn', type: 'button', onclick: function () { dialog.close(); }, text: 'Close' })]),
      el('div', { class: 'paper-scroll' }, [bigCanvas])
    ]);
    bigTitle.id = 'lead-dialog-title';
    root.appendChild(dialog);
    let downAt = null;
    canvas.addEventListener('pointerdown', function (e) { downAt = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('click', function (e) {
      if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) return;
      const r = canvas.getBoundingClientRect();
      const seg = PAPER.segmentAt(S.lay, (e.clientX - r.left) / pxPerMm(), (e.clientY - r.top) / pxPerMm());
      if (seg) { selectLead(seg.lead); openLead(seg.lead); }
    });

    // ---------- monitor mode ----------
    const monCanvas = el('canvas', { class: 'monitor-canvas', role: 'img' });
    const monWrap = el('div', { class: 'monitor-wrap' }, [monCanvas]);
    const monLead = el('select', { id: 'mon-lead', onchange: function () { store.set('monLead', monLead.value); drawMonitor(); } },
      ['II', 'V1', 'V5'].map(function (k) { return el('option', { value: k, text: 'Lead ' + k }); }));
    monLead.value = store.get('monLead', 'II');
    const monAlarms = el('ul', { class: 'alarm-list', 'aria-live': 'polite' });
    const monPlay = el('button', { class: 'btn', type: 'button', onclick: function () { monRunning = !monRunning; store.set('monPaused', !monRunning); monStart(); } });
    main.appendChild(el('section', { class: 'card monitor-card', 'aria-labelledby': 'mon-title' }, [
      el('div', { class: 'vv-head' }, [
        el('h2', { id: 'mon-title', text: 'Monitor' }),
        el('p', { class: 'vv-intro', text: 'The same strip as one lead on a telemetry monitor, swept left to right, with the alarms a bedside monitor would raise for it. On the ward this is often all you see first.' })
      ]),
      monWrap,
      el('div', { class: 'row' }, [field('Lead', monLead), monPlay]),
      monAlarms,
      el('p', { class: 'small', text: 'Alarm limits here are common defaults (heart rate under ' + MD.ALARM_LIMITS.low + ' or over ' + MD.ALARM_LIMITS.high + ', a pause over ' + MD.ALARM_LIMITS.pause + ' s, QTc over ' + MD.ALARM_LIMITS.qtc + ' ms). Units set their own; the AHA practice standards (Sandau 2017) explain how. Clinician review pending.' })
    ]));
    let monRunning = !reducedMotion && !store.get('monPaused', false), monRaf = 0, monT0 = 0, monVisible = false, monAlarm = null, monHr = '---';
    function monSize() { const w = Math.max(240, monWrap.clientWidth || 600); return { w: w, h: Math.round(Math.min(240, Math.max(150, w * 0.3))) }; }
    function drawMonitor(t) {
      if (!S.strip) return;
      const z = monSize();
      MON.draw(monCanvas, S.strip, monLead.value, { width: z.w, height: z.h, dpr: Math.min(3, window.devicePixelRatio || 1), theme: theme, window: Math.min(S.strip.duration, z.w < 420 ? 5 : 8), t: t == null ? null : t, hr: monHr, alarm: monAlarm });
    }
    function updateMonitor() {
      if (!S.strip) return;
      const list = MD.alarms(S.strip, S.m);
      monHr = MD.hrText(S.m);
      monAlarm = list[0] || null;
      monAlarms.textContent = '';
      if (!list.length) monAlarms.appendChild(el('li', { class: 'alarm none', text: 'No alarm for this strip.' }));
      list.forEach(function (a) { monAlarms.appendChild(el('li', { class: 'alarm ' + a.level }, [el('strong', { text: a.text }), ' · ' + a.level + ' · ' + a.why])); });
      monCanvas.setAttribute('aria-label', 'Monitor, lead ' + monLead.value + ', heart rate ' + monHr + '. ' + (list.length ? 'Alarms: ' + list.map(function (a) { return a.text; }).join(', ') + '.' : 'No alarm.'));
      drawMonitor(monRunning && monVisible ? (performance.now() - monT0) / 1000 : null);
    }
    function monTick(now) {
      monRaf = 0;
      if (!monRunning || !monVisible || document.hidden) return;
      drawMonitor((now - monT0) / 1000);
      monRaf = requestAnimationFrame(monTick);
    }
    function monStart() {
      monPlay.textContent = monRunning ? 'Pause sweep' : 'Play sweep';
      monPlay.setAttribute('aria-pressed', String(!monRunning));
      if (monRunning && monVisible && !monRaf) { monT0 = performance.now(); monRaf = requestAnimationFrame(monTick); }
      if (!monRunning) { if (monRaf) cancelAnimationFrame(monRaf); monRaf = 0; drawMonitor(null); }
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { monVisible = es[es.length - 1].isIntersecting; monStart(); }, { threshold: 0.05 }).observe(monWrap);
    } else { monVisible = true; }
    document.addEventListener('visibilitychange', function () { if (!document.hidden) monStart(); });

    // Challenge
    const chPrompt = el('p', { class: 'challenge-prompt', text: 'Measure an interval or a wave on a fresh strip and get a score. Your answer is graded against the app’s own measurement of the tracing on screen.' });
    const chResult = el('div', { class: 'challenge-result', 'aria-live': 'polite' });
    const chCheck = el('button', { class: 'btn go', type: 'button', hidden: true, onclick: checkChallenge, text: 'Check my measurement' });
    const chShow = el('button', { class: 'btn', type: 'button', hidden: true, onclick: showAnswer, text: 'Show the answer' });
    const chNew = el('button', { class: 'btn go', type: 'button', onclick: newChallenge, text: 'New caliper challenge' });
    const chStats = el('p', { class: 'small' });
    main.appendChild(el('section', { class: 'card challenge', 'aria-labelledby': 'ch-title' }, [
      el('h2', { id: 'ch-title', text: 'Caliper precision' }), chPrompt,
      el('div', { class: 'row' }, [chNew, chCheck, chShow]), chResult, chStats
    ]));

    // Measurements, criteria, parameters
    const measTable = el('table', { class: 'meas' });
    const leadTable = el('table', { class: 'leads' });
    const critList = el('ul', { class: 'criteria' });
    const critHead = el('h2', { text: 'Criteria for this strip' });
    const noiseNote = el('p', { class: 'small', hidden: true, text: 'Noise is on. The numbers come from the same strip without noise, which is also what the challenges grade against.' });
    const localNote = el('p', { class: 'small', hidden: true, text: 'This strip has a local potential from the right ventricular outflow tract (the Brugada pattern or an epsilon wave). It shows in V1-V3 (and V3R-V4R) only: a single heart vector cannot carry it, so the vector and heart views leave it out.' });
    main.appendChild(el('div', { class: 'grid' }, [
      el('section', { class: 'card', 'aria-labelledby': 'meas-title' }, [
        el('h2', { id: 'meas-title', text: 'What the app measures' }), measTable, noiseNote, localNote,
        el('details', {}, [el('summary', { text: 'Lead by lead' }), el('div', { class: 'table-scroll' }, [leadTable])])
      ]),
      el('section', { class: 'card', 'aria-label': 'Criteria and sources' }, [critHead, critList])
    ]));

    const paramsWrap = el('div', { class: 'params' });
    const noiseFs = el('fieldset', { class: 'pgroup' }, [el('legend', { text: 'Noise and technique' })].concat(
      ['Baseline wander', '60 Hz hum', 'Muscle tremor'].map(function (lbl, i) { return el('label', { class: 'check' }, [noiseBoxes[i], ' ' + lbl]); }),
      [field('Limb cables', revSel), field('Chest leads', setSel)]));
    main.appendChild(el('section', { class: 'card', 'aria-labelledby': 'param-title' }, [
      el('div', { class: 'row between' }, [
        el('h2', { id: 'param-title', text: 'Parameters' }),
        el('button', { class: 'btn', type: 'button', onclick: function () { loadPreset(S.presetId === 'custom' ? (S.lastPreset || 'normal') : S.presetId); }, text: 'Reset to preset' })
      ]),
      el('p', { class: 'small', text: 'Each control is one physiologic parameter of the model. Moving it turns the strip into a custom one; the criteria panel then shows what the app measures without a diagnosis to check against.' }),
      paramsWrap, noiseFs
    ]));

    main.appendChild(el('section', { class: 'card about' }, [
      el('h2', { text: 'How Vector builds an ECG' }),
      el('details', {}, [el('summary', { text: 'The model, the leads and the sources' }),
        el('p', { text: 'The heart’s electrical activity is one vector H(t) in three dimensions (x to the left, y toward the feet, z toward the front of the chest). Each wave, P, QRS, T and U, is a short path of that vector, written as a sum of Gaussian bumps in the spirit of the ECGSYN model (McSharry and colleagues, IEEE Trans Biomed Eng 2003).' }),
        el('p', { text: 'The limb leads are projections onto the hexaxial frontal plane: I at 0°, II at +60°, III at +120°, aVR at −150°, aVL at −30° and aVF at +90°, with the augmented leads from Goldberger’s equations, so Einthoven’s law holds exactly. V1 to V6 come from the Dower transform (Dower and colleagues, Clin Cardiol 1980), whose pseudo-inverse is the inverse Dower matrix (Edenbrandt and Pahlm, J Electrocardiol 1988). It is an idealised teaching model, not a torso simulation.' }),
        el('p', { text: 'Intervals are measured the way the AHA/ACCF/HRS recommendations describe: across all leads together, from the earliest onset to the latest offset, with the end of the T wave by the tangent method. QTc is shown with Bazett’s and Fridericia’s formulas.' }),
        el('p', { text: 'Every number used to label a tracing is in the criteria list with its source. Thresholds marked for clinician review are teaching choices that a physician still has to confirm.' })
      ])
    ]));

    // Footer
    root.appendChild(el('footer', { class: 'foot' }, [
      el('div', { class: 'wrap' }, [
        el('p', { class: 'disclaimer', text: 'Educational only. Not medical advice. Verify against primary sources and your own clinical judgment.' }),
        el('p', { class: 'small', text: 'Every ECG on this page is synthetic, made by the model. No patient tracings or patient information.' }),
        el('p', { class: 'small', text: 'The AI Medicine Collective is an independent, volunteer-run group.' }),
        el('div', { class: 'row' }, [
          el('button', { class: 'btn quiet', type: 'button', onclick: exportData, text: 'Save my progress to a file' }),
          el('label', { class: 'btn quiet file' }, ['Load progress from a file', el('input', { type: 'file', accept: 'application/json,.json', onchange: importData })])
        ])
      ])
    ]));

    // ---------- behaviour ----------
    function field(label, control, cls) {
      const id = control.id || ('f-' + Math.random().toString(36).slice(2));
      control.id = id;
      return el('div', { class: 'field' + (cls ? ' ' + cls : '') }, [el('label', { for: id, text: label }), control]);
    }

    function buildParams() {
      paramsWrap.textContent = '';
      CONTROLS.forEach(function (g) {
        const fs = el('fieldset', { class: 'pgroup' }, [el('legend', { text: g.group })]);
        g.items.forEach(function (c) {
          if (c.hide && c.hide(S.params)) return;
          const id = 'p-' + c.key.replace(/\./g, '-');
          const v = getPath(S.params, c.key);
          if (c.type === 'select') {
            const s = el('select', { id: id, onchange: function () { setPath(S.params, c.key, s.value); afterParam(true); } });
            c.options.forEach(function (o) { s.appendChild(el('option', { value: o[0], text: o[1] })); });
            s.value = v;
            fs.appendChild(field(c.label, s));
          } else if (c.type === 'check') {
            const b = el('input', { type: 'checkbox', id: id, onchange: function () { setPath(S.params, c.key, b.checked); onConduction(c.key, b.checked); afterParam(true); } });
            b.checked = !!v;
            fs.appendChild(el('label', { class: 'check', for: id }, [b, ' ' + c.label]));
          } else {
            const out = el('output', { for: id });
            const show = function (x) { out.textContent = c.show ? c.show(x) : (x + (c.unit ? ' ' + c.unit : '')); };
            const r = el('input', { type: 'range', id: id, min: c.min, max: c.max, step: c.step, value: v, oninput: function () { setPath(S.params, c.key, +r.value); show(+r.value); afterParam(false); } });
            show(v);
            fs.appendChild(el('div', { class: 'field range' }, [el('div', { class: 'range-head' }, [el('label', { for: id, text: c.label }), out]), r]));
          }
        });
        paramsWrap.appendChild(fs);
      });
    }
    function onConduction(key, on) {
      const c = S.params.conduction;
      if (!on) { if (key === 'conduction.rbbb' || key === 'conduction.lbbb') S.params.qrs = Math.min(S.params.qrs, 96); return; }
      if (key === 'conduction.lbbb') { c.rbbb = c.lafb = c.lpfb = false; S.params.qrs = Math.max(S.params.qrs, 150); S.params.axis = -10; }
      if (key === 'conduction.rbbb') { c.lbbb = false; S.params.qrs = Math.max(S.params.qrs, 136); }
      if (key === 'conduction.lafb') { c.lpfb = false; c.lbbb = false; S.params.axis = -60; }
      if (key === 'conduction.lpfb') { c.lafb = false; c.lbbb = false; S.params.axis = 110; }
    }
    let pending = 0;
    function afterParam(rebuild) {
      markCustom();
      if (rebuild) buildParams();
      if (pending) return;
      pending = requestAnimationFrame(function () { pending = 0; regen(); });
    }
    function markCustom() { if (S.presetId !== 'custom') { S.lastPreset = S.presetId; S.presetId = 'custom'; presetSel.value = 'custom'; } }

    function loadPreset(id, seed) {
      const p = PRE.BY_ID[id];
      if (!p) return;
      S.presetId = id;
      S.params = PH.merge(PH.DEFAULTS, clone(p.params));
      S.params.noise = { wander: noiseBoxes[0].checked, hum: noiseBoxes[1].checked, muscle: noiseBoxes[2].checked };
      S.seed = seed != null ? seed : (p.params.seed || 1);
      presetSel.value = id;
      revSel.value = S.params.reversal;
      setSel.value = S.params.leadSet;
      store.set('preset', id);
      buildParams();
      regen();
    }

    function regen(keepCal) {
      const params = clone(S.params);
      params.seed = S.seed;
      S.strip = SY.synthesize(params);
      S.m = ME.measure(S.strip);
      prepVV();
      redraw();
      updateText();
      updateMonitor();
    }

    function pxPerMm() {
      if (S.zoom) return S.zoom;
      const lay = PAPER.layout(S.strip, S.speed, S.gain);
      const w = scroller.clientWidth || 900;
      return Math.max(3, Math.min(9, (w - 2) / lay.width));
    }
    function zoomBy(f) { S.zoom = Math.max(2.5, Math.min(14, pxPerMm() * f)); redraw(); }

    function redraw() {
      if (!S.strip) return;
      const ppm = pxPerMm();
      S.lay = PAPER.draw(canvas, S.strip, { pxPerMm: ppm, dpr: Math.min(3, window.devicePixelRatio || 1), theme: theme, speed: S.speed, gain: S.gain });
      cal.setGeometry(S.lay, ppm);
      cal.setAnchor((scroller.scrollLeft + 24) / ppm);
      renderVV();
    }

    function setCalMode(m) { S.calMode = m; calSel.value = m; cal.setMode(m); }

    function updateText() {
      const m = S.m, p = PRE.BY_ID[S.presetId];
      stripTitle.textContent = p ? p.title : 'Custom strip';
      stripSummary.textContent = p ? p.summary : 'Your own parameters. All twelve leads follow from the same heart vector.';
      noiseNote.hidden = !(S.params.noise.wander || S.params.noise.hum || S.params.noise.muscle);
      localNote.hidden = !S.strip.local;
      const rows = [
        ['Ventricular rate', fmt(m.rate, '/min')],
        ['Atrial rate', m.atrialRate ? fmt(m.atrialRate, '/min') : (m.atrialCycle ? fmt(60000 / m.atrialCycle, '/min (flutter waves)') : '—')],
        ['R-R', m.rhythm.rrCV < 0.05 ? 'Regular' : 'Irregular (varies ' + Math.round(m.rhythm.rrCV * 100) + '%)'],
        ['PR', m.pr != null ? fmt(m.pr, 'ms') + (m.rhythm.prSD > 10 ? ' (varies)' : '') : 'No P wave before the QRS'],
        ['QRS', fmt(m.qrs, 'ms')],
        ['QT', fmt(m.qt, 'ms')],
        ['QTc, Bazett', fmt(m.qtcB, 'ms')],
        ['QTc, Fridericia', fmt(m.qtcF, 'ms')],
        ['Frontal axis: QRS', fmt(m.axis, '°')],
        ['Frontal axis: P / T', fmt(m.pAxis, '°') + ' / ' + fmt(m.tAxis, '°')],
        ['Precordial transition', m.transition || '—']
      ];
      measTable.textContent = '';
      rows.forEach(function (r) { measTable.appendChild(el('tr', {}, [el('th', { scope: 'row', text: r[0] }), el('td', { text: r[1] })])); });
      leadTable.textContent = '';
      leadTable.appendChild(el('tr', {}, ['Lead', 'QRS', 'R mV', 'S mV', 'ST at J', 'T mV'].map(function (h) { return el('th', { scope: 'col', text: h }); })));
      G.LEADS.concat(PAPER.extrasFor(S.params.leadSet)).forEach(function (k) {
        const l = m.leads[k] || {};
        leadTable.appendChild(el('tr', {}, [k, l.pattern || '—', fmt(l.r, '', 2), fmt(l.s, '', 2), fmt(l.stJ, '', 2), fmt(l.t, '', 2)].map(function (t, i) { return el(i ? 'td' : 'th', { text: t, scope: i ? null : 'row' }); })));
      });
      canvas.setAttribute('aria-label', '12-lead ECG, ' + stripTitle.textContent + '. Rate ' + fmt(m.rate, 'per minute') + ', PR ' + fmt(m.pr, 'ms') + ', QRS ' + fmt(m.qrs, 'ms') + ', QTc ' + fmt(m.qtcB, 'ms') + ', axis ' + fmt(m.axis, 'degrees') + '. The table below lists every measurement.');
      critList.textContent = '';
      if (p) {
        critHead.textContent = 'Criteria for this strip';
        CR.evaluate(p.criteria, m, { sex: p.sex || 'M' }).forEach(function (c) {
          critList.appendChild(el('li', { class: c.pass ? 'pass' : 'fail' }, [
            el('span', { class: 'mark', 'aria-hidden': 'true', text: c.pass ? '✓' : '✗' }),
            el('div', {}, [
              el('strong', { text: c.title }), el('span', { class: 'sr', text: c.pass ? ' (met)' : ' (not met)' }),
              el('span', { class: 'val', text: ' · measured: ' + c.value }),
              el('p', { class: 'rule', text: c.rule }),
              el('p', { class: 'source', text: 'Source: ' + c.sourceText })
            ])
          ]));
        });
      } else {
        critHead.textContent = 'Custom strip';
        critList.appendChild(el('li', { class: 'none', text: 'A custom strip has no diagnosis to check. The measurements on the left still come from the app’s own measurement code.' }));
      }
    }

    function openLead(lead) {
      bigTitle.textContent = 'Lead ' + lead + ', full 10 seconds';
      PAPER.drawSingle(bigCanvas, S.strip, lead, { pxPerMm: 5, dpr: Math.min(3, window.devicePixelRatio || 1), theme: theme, speed: S.speed, gain: S.gain });
      bigCanvas.setAttribute('aria-label', 'Lead ' + lead + ' enlarged');
      if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
    }

    function toggleTheme() {
      theme = theme === 'terminal' ? 'modern' : 'terminal';
      STORE.setTheme(theme);
      document.documentElement.setAttribute('data-theme', theme);
      setThemeLabel();
      if (heart) heart.setTheme(theme);
      redraw();
      learn.redraw();
      prog.redraw();
      updateMonitor();
    }

    // A lesson asks to show a strip: load it, and if it names a lead and a phase,
    // pause on that moment in the vector view.
    function study(presetId, seed, focus) {
      loadPreset(presetId, seed);
      vvLessonNote.hidden = !focus;
      if (focus) {
        selectLead(focus.lead);
        setPlaying(false, false);
        S.t = QZ.focusTime(S.strip, focus.phase);
        renderVV();
        vvLessonNote.textContent = 'Lead ' + focus.lead + ' is highlighted and the playhead is paused on the ' + ({ p: 'P wave', qrs: 'QRS', st: 'ST segment', t: 'T wave' })[focus.phase] + '. ' + (focus.note || '') + ' Press Play or step through the beats to watch it happen.';
      }
      const target = focus ? document.querySelector('.vv-card') : document.querySelector('.paper-card');
      target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    }

    // ---------- the vector view ----------
    const view3 = V3.create(vvCanvas, { onView: function () { describe3d(); } });
    const front = PL.create(frontWrap, 'frontal', {
      handleLabel: 'Mean QRS axis, frontal plane',
      onDrag: function (deg) { setFrontal(Math.round(deg)); },
      onKey: function (d) { const k = S.targets && S.targets.frontal; if (k) setFrontal(G.wrapDeg(getPath(S.params, k.key) + d)); },
      describe: function (d) { return 'Frontal plane with the six limb-lead axes.' + (d.mean ? ' Mean QRS axis ' + VD.sign(VM.frontalDeg(d.mean)) + ' degrees.' : ' No QRS at this moment.'); }
    });
    const horiz = PL.create(horizWrap, 'horizontal', {
      handleLabel: 'Mean QRS direction, horizontal plane (precordial transition)',
      onStart: function () { S.trTable = VM.transitionTable(S.params); },
      onDrag: function (deg) { if (S.trTable) setTransition(VM.transitionForAngle(S.trTable, deg)); },
      onKey: function (d) { setTransition(S.params.transition + (Math.abs(d) > 1 ? 0.5 : 0.1) * Math.sign(d)); },
      describe: function (d) { return 'Horizontal plane with the six precordial lead directions.' + (d.mean ? ' Mean QRS points ' + VD.sign(VM.horizontalDeg(d.mean)) + ' degrees from the patient’s left toward the front.' : ' No QRS at this moment.'); }
    });

    // Strip-wide facts the view needs; called after every re-synthesis.
    function prepVV() {
      const strip = S.strip;
      S.cyc = VM.cycles(strip);
      const extras = PAPER.extrasFor(strip.params.leadSet);
      S.LV = VM.effectiveLeadVectors(strip.params.reversal, extras);
      G.EXTRA.forEach(function (k) { chips[k].hidden = extras.indexOf(k) < 0; });
      if (!S.LV[S.lead]) { S.lead = 'II'; Object.keys(chips).forEach(function (c) { chips[c].setAttribute('aria-pressed', c === 'II' ? 'true' : 'false'); }); }
      S.targets = VM.dragTargets(strip);
      let R = 0.4;
      strip.beats.forEach(function (b) {
        VM.path(strip, b.qrsOn, b.qrsOff).forEach(function (p) { R = Math.max(R, G.norm(p.v)); });
      });
      if (strip.vf) VM.path(strip, 0, strip.duration).forEach(function (p) { R = Math.max(R, G.norm(p.v)); });
      S.R = R * 1.08;
      S.gains = VM.loopGains(strip, S.R);
      keyP.lastChild.textContent = S.gains.p > 1 ? 'P loop ×' + S.gains.p : 'P loop';
      keyT.lastChild.textContent = S.gains.t > 1 ? 'T loop ×' + S.gains.t : 'T loop';
      gainNote.hidden = S.gains.p === 1 && S.gains.t === 1;
      frontNote.textContent = S.targets.frontal ? 'Drag the arrow’s round handle, or focus it and use the arrow keys, to set the axis.' : S.targets.frontalWhy;
      horizNote.textContent = S.targets.horizontal ? 'Drag the handle to move the transition earlier (toward V1) or later (toward V6).' : S.targets.horizontalWhy;
      scrub.max = strip.duration;
      if (S.t >= strip.duration) S.t = 0;
    }

    function setFrontal(deg) {
      const tg = S.targets && S.targets.frontal;
      if (!tg) return;
      deg = Math.round(G.wrapDeg(deg));
      setParam(tg.key, deg);
    }
    function setTransition(tr) {
      if (!(S.targets && S.targets.horizontal)) return;
      tr = Math.round(Math.max(1.5, Math.min(5, tr)) * 10) / 10;
      if (tr === S.params.transition) return;
      setParam('transition', tr);
    }
    // Change one parameter as if its control had been moved (so the control shows it too).
    function setParam(key, v) {
      const inp = document.getElementById('p-' + key.replace(/\./g, '-'));
      if (inp) { inp.value = v; inp.dispatchEvent(new Event('input')); }
      else { setPath(S.params, key, v); afterParam(false); }
    }

    function selectLead(k) {
      S.lead = k;
      store.set('vvLead', k);
      Object.keys(chips).forEach(function (c) { chips[c].setAttribute('aria-pressed', c === k ? 'true' : 'false'); });
      renderVV();
    }
    function setView(k) {
      view3.setView(k);
      Object.keys(viewBtns).forEach(function (c) { viewBtns[c].setAttribute('aria-pressed', c === k ? 'true' : 'false'); });
    }
    function describe3d() {
      if (!S.strip) return;
      const c = VM.cycleAt(S.cyc, S.t), l = VM.loopsFor(S.strip, c, S.t);
      const mean = l.qrs ? VM.meanOf(l.qrs.pts, S.strip.fs) : null;
      const txt = 'The heart vector in three dimensions, with its P, QRS and T loops and the lead axes. ' +
        (mean ? 'Mean QRS axis ' + VD.sign(VM.frontalDeg(mean)) + ' degrees in the frontal plane. ' : '') +
        'Drag sideways or use the arrow keys to turn it. ' + view3.describe();
      if (vvCanvas.getAttribute('aria-label') !== txt) vvCanvas.setAttribute('aria-label', txt);
    }

    let lastCycle = null;
    function renderVV() {
      const strip = S.strip;
      if (!strip || !S.LV) return;
      const t = S.t;
      const c = VM.cycleAt(S.cyc, t);
      const loops = VM.loopsFor(strip, c, t);
      const H = VM.sampleAt(strip, t);
      const mean = loops.qrs ? VM.meanOf(loops.qrs.pts, strip.fs) : null;
      // P and T loops are drawn magnified (labelled); the live arrow takes the gain of the loop it traces.
      const g = VM.gainAt(loops, S.gains, t);
      const common = { theme: theme, R: S.R, k: 1, loops: VM.magnify(loops, S.gains), H: G.scale(H, g), hGain: g, now: t, mean: mean, st: loops.st, lead: S.lead, leadVectors: S.LV };
      view3.update(common);
      const tg = S.targets;
      const fdeg = mean ? Math.round(VM.frontalDeg(mean)) : null;
      front.update(Object.assign({}, common, { enabled: !!tg.frontal, min: -180, max: 180, valueNow: fdeg, valueText: fdeg == null ? '' : 'Mean QRS axis ' + VD.sign(fdeg) + ' degrees' }));
      horiz.update(Object.assign({}, common, { enabled: !!tg.horizontal, min: 1.5, max: 5, valueNow: S.params.transition, valueText: 'Transition near V' + S.params.transition.toFixed(1) }));
      const v = TR.draw(traceCanvas, strip, S.lead, t, theme);
      readout.textContent = t.toFixed(2) + ' s  ·  ' + VM.phaseAt(strip, t) + '  ·  vector ' + G.norm(H).toFixed(2) + ' mV  ·  lead ' + S.lead + ' ' + VD.sign(v, 2) + ' mV';
      traceCanvas.setAttribute('aria-label', 'Lead ' + S.lead + ' around the playhead, with the P, QRS and T windows shaded.');
      if (document.activeElement !== scrub) scrub.value = t;
      timeOut.textContent = t.toFixed(2) + ' s';
      placePlayhead();
      renderHeart(t);
      if (c !== lastCycle) { lastCycle = c; describe3d(); }
    }

    function placePlayhead() {
      const lay = S.lay;
      if (!lay) return;
      const ppm = pxPerMm(), t = S.t, colT = S.strip.duration / 4;
      const col = Math.min(3, Math.floor(t / colT));
      const top0 = lay.segs[0].base - lay.rowH * 0.62;
      const x = (lay.x0 + col * lay.colW + (t - col * colT) * lay.speed) * ppm;
      phCols.style.transform = 'translate(' + x + 'px,' + top0 * ppm + 'px)';
      phCols.style.height = 3 * lay.rowH * ppm + 'px';
      const rTop = lay.rhythm.base - lay.rowH * 0.62;
      const xr = (lay.x0 + t * lay.speed) * ppm;
      phRhythm.style.transform = 'translate(' + xr + 'px,' + rTop * ppm + 'px)';
      phRhythm.style.height = lay.rowH * ppm + 'px';
      phHandle.style.transform = 'translate(' + xr + 'px,' + (rTop + lay.rowH) * ppm + 'px)';
      phHandle.setAttribute('aria-valuenow', t.toFixed(2));
      phHandle.setAttribute('aria-valuetext', t.toFixed(2) + ' seconds, ' + VM.phaseAt(S.strip, t));
      const seg = lay.segs.filter(function (sg) { return sg.lead === S.lead && !sg.rhythm; })[0];
      if (seg) {
        const top = seg.base - lay.rowH * 0.62;
        leadBox.style.transform = 'translate(' + seg.x * ppm + 'px,' + top * ppm + 'px)';
        leadBox.style.width = seg.w * ppm + 'px';
        leadBox.style.height = lay.rowH * ppm + 'px';
      }
    }
    // Drag the playhead along the rhythm strip.
    let phDrag = null;
    phHandle.addEventListener('pointerdown', function (e) { phDrag = e.pointerId; phHandle.setPointerCapture(e.pointerId); e.preventDefault(); });
    phHandle.addEventListener('pointermove', function (e) {
      if (phDrag !== e.pointerId || !S.lay) return;
      const r = paperInner.getBoundingClientRect();
      const mm = (e.clientX - r.left) / pxPerMm();
      S.t = Math.max(0, Math.min(S.strip.duration - 0.002, (mm - S.lay.x0) / S.lay.speed));
      renderVV();
    });
    const phStop = function () { phDrag = null; };
    phHandle.addEventListener('pointerup', phStop);
    phHandle.addEventListener('pointercancel', phStop);
    phHandle.addEventListener('keydown', function (e) {
      const step = e.shiftKey ? 0.2 : 0.04;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') S.t = Math.min(S.strip.duration - 0.002, S.t + step);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') S.t = Math.max(0, S.t - step);
      else return;
      e.preventDefault(); renderVV();
    });

    function jumpBeat(dir) {
      const starts = S.cyc.map(function (c) { return Math.max(0, c.start - 0.03); });
      let t = S.t;
      if (dir > 0) { const n = starts.filter(function (x) { return x > S.t + 0.01; })[0]; t = n != null ? n : (starts[0] || 0); }
      else { const p = starts.filter(function (x) { return x < S.t - 0.05; }); t = p.length ? p[p.length - 1] : (starts[starts.length - 1] || 0); }
      S.t = t;
      renderVV();
    }

    // Play loop: runs only while wanted and while the vector card is on screen.
    let wantPlay = false, onScreen = true, raf = 0, lastNow = 0, savedAt = 0;
    function setPlaying(on, byUser) {
      wantPlay = on;
      playBtn.textContent = on ? 'Pause' : 'Play';
      playBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (byUser) store.set('vvPaused', !on);
      run();
    }
    function run() {
      const go = wantPlay && onScreen;
      if (go && !raf) { lastNow = performance.now(); raf = requestAnimationFrame(tick); }
      if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
    }
    function tick(now) {
      raf = 0;
      if (!(wantPlay && onScreen)) return;
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;
      if (!phDrag && !(document.activeElement === scrub && scrub.matches(':active'))) {
        S.t += dt * S.vvRate;
        if (S.t >= S.strip.duration) S.t -= S.strip.duration;
      }
      renderVV();
      if (now - savedAt > 2000) { savedAt = now; store.set('vvTime', Math.round(S.t * 1000) / 1000); }
      raf = requestAnimationFrame(tick);
    }
    // The loop runs while the vector card or the heart is on screen.
    const seen = { vv: true, heart: false };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { seen.vv = es[es.length - 1].isIntersecting; onScreen = seen.vv || seen.heart; run(); }).observe(vvCanvas);
      new IntersectionObserver(function (es) { seen.heart = es[es.length - 1].isIntersecting; onScreen = seen.vv || seen.heart; run(); }).observe(heartStage);
    }

    // ---------- the 3D heart: Three.js loads only when the card nears the screen ----------
    function renderHeart(t) {
      if (!heart || !S.strip) return;
      heart.update(S.strip, t);
      const ph = AC.describe(S.strip, t);
      if (ph !== heartPhaseText) { heartPhaseText = ph; heartPhase.textContent = ph; }
      const pat = heart.pattern(S.strip, t).label;
      if (heartPattern.textContent !== pat) heartPattern.textContent = pat;
      const lab = 'Three-dimensional heart at ' + t.toFixed(2) + ' seconds. ' + ph + '. ' + pat + '.';
      if (c3 !== Math.round(t * 10)) { c3 = Math.round(t * 10); heart.canvas.setAttribute('aria-label', lab); }
    }
    function heartView(k) {
      if (!heart) return;
      heart.setView(k);
      Object.keys(heartViews).forEach(function (c) { heartViews[c].setAttribute('aria-pressed', c === k ? 'true' : 'false'); });
    }
    function heartFail(msg) {
      heartState = 'failed';
      heartStage.textContent = '';
      heartStage.appendChild(el('p', { class: 'heart-wait', text: msg }));
    }
    function loadHeart() {
      if (heartState !== 'idle') return;
      heartState = 'loading';
      heartStage.firstChild.textContent = 'Loading the 3D heart…';
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) { heartFail('This browser cannot draw 3D graphics (WebGL is off or unavailable), so the heart is not shown. Everything else on the page works.'); return; }
      import(Vector.THREE_URL).then(function (THREE) {
        heartStage.textContent = '';
        try {
          heart = HS.create(heartStage, THREE, {
            vector: function (t) {
              const H = VM.sampleAt(S.strip, t);
              const l = VM.loopsFor(S.strip, VM.cycleAt(S.cyc, t), t);
              return { H: H, mean: l.qrs ? VM.meanOf(l.qrs.pts, S.strip.fs) : null };
            }
          });
        } catch (e) { heartFail('The 3D heart could not start on this device (' + (e && e.message ? e.message : 'WebGL error') + '). Everything else on the page works.'); return; }
        heartState = 'ready';
        heart.setTheme(theme);
        heart.setLabels(labelsBox.checked);
        heart.setVector(arrowBox.checked);
        Object.keys(heartViews).forEach(function (k) { heartViews[k].disabled = false; });
        renderHeart(S.t);
      }).catch(function () { heartFail('The 3D heart’s graphics library did not load. Everything else on the page works.'); });
    }
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); loadHeart(); } }, { rootMargin: '300px' });
      io.observe(heartStage);
    } else loadHeart();
    function setThemeLabel() { $('#theme-btn').textContent = theme === 'terminal' ? 'Light mode' : 'Dark mode'; }

    // ---------- challenges ----------
    const rand = RH.rng((Date.now() & 0xffffff) + 1);
    function measureFor(preset, seed) { return ME.measure(SY.synthesize(Object.assign(clone(preset.params), { seed: seed }))); }
    function newChallenge() {
      const pick = CH.pick(rand, measureFor);
      if (!pick) return;
      const t = CH.TYPES.filter(function (x) { return x.id === pick.type; })[0];
      S.challenge = { pick: pick, type: t, done: false };
      loadPreset(pick.preset, pick.seed);
      stripTitle.textContent = 'Challenge strip';
      stripSummary.textContent = 'Diagnosis hidden until you check.';
      critList.textContent = '';
      critHead.textContent = 'Criteria hidden during the challenge';
      setCalMode(t.mode);
      cal.reset();
      chPrompt.textContent = t.ask + (t.mode === 'time' ? ' Use the lead II rhythm strip along the bottom.' : ' Use lead ' + t.lead + '.');
      chResult.textContent = '';
      chCheck.hidden = false; chShow.hidden = true;
    }
    function checkChallenge() {
      const c = S.challenge;
      if (!c) return;
      const r = cal.reading();
      if (!r || r.mode !== c.type.mode) { chResult.textContent = 'Switch to ' + (c.type.mode === 'time' ? 'time' : 'amplitude') + ' calipers first.'; return; }
      const val = c.type.mode === 'time' ? r.ms : r.mV;
      const g = CH.grade(c.type.id, S.m, val);
      const d = c.type.unit === 'mV' ? 2 : 0;
      chResult.textContent = '';
      chResult.appendChild(el('p', { class: 'score', text: 'Score ' + g.score + ' / 100' }));
      chResult.appendChild(el('p', { text: 'You measured ' + g.value.toFixed(d) + ' ' + g.unit + '. The tracing measures ' + g.truth.toFixed(d) + ' ' + g.unit + ' (off by ' + g.error.toFixed(d) + '). Full marks within ' + g.tol[0] + ' ' + g.unit + '.' }));
      if (c.type.mode === 'time') chResult.appendChild(el('p', { class: 'small', text: 'The app measures across all 12 leads at once, from the earliest onset to the latest offset, as the AHA/ACCF/HRS recommendations advise. One lead on its own can look 10 to 20 ms shorter, because part of a wave can be flat in that lead.' }));
      const p = PRE.BY_ID[c.pick.preset];
      chResult.appendChild(el('p', { class: 'small', text: 'This strip: ' + p.title + '.' }));
      const hist = store.get('caliperHistory', []);
      hist.push({ t: c.type.id, s: g.score, d: new Date().toISOString().slice(0, 10) });
      store.set('caliperHistory', hist.slice(-100));
      const rv = prog.rewardView(prog.caliper(g.score));
      if (rv) chResult.appendChild(rv);
      c.done = true;
      chCheck.hidden = true; chShow.hidden = false;
      updateText();
      showStats();
    }
    function showAnswer() {
      const c = S.challenge;
      if (!c) return;
      const m = S.m, b = m.beats[m.rep], next = m.beats[m.rep + 1];
      if (c.type.mode === 'time') {
        const w = c.type.where(m, b, next);
        if (w) cal.placeTime(w[0] / 1000, w[1] / 1000, S.lay.rhythm);
      } else {
        const seg = S.lay.segs.filter(function (s) { return s.lead === c.type.lead && !s.rhythm; })[0];
        const v = c.type.truth(m);
        cal.placeAmp(0, c.type.id === 'sv1' ? -v : v, seg);
        scroller.scrollLeft = Math.max(0, (seg.x - 5) * pxPerMm());
      }
    }
    function showStats() {
      const h = store.get('caliperHistory', []);
      if (!h.length) { chStats.textContent = ''; return; }
      const last = h.slice(-10);
      chStats.textContent = 'Your last ' + last.length + ' challenge' + (last.length > 1 ? 's' : '') + ': average ' + Math.round(last.reduce(function (a, x) { return a + x.s; }, 0) / last.length) + ' / 100. Kept in this browser only.';
    }

    function exportData() {
      const blob = new Blob([store.exportJSON()], { type: 'application/json' });
      const a = el('a', { href: URL.createObjectURL(blob), download: 'vector-progress.json' });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    }
    function importData(e) {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      f.text().then(function (t) {
        try { store.importJSON(t); showStats(); prog.refresh(); learn.refresh(); alert('Progress loaded.'); } catch (err) { alert(err.message); }
      });
      e.target.value = '';
    }

    // ---------- go ----------
    speedSel.value = String(S.speed);
    gainSel.value = String(S.gain);
    setThemeLabel();
    rateSel.value = String(S.vvRate);
    loadPreset(S.presetId, S.seed);
    selectLead(S.lead);
    showStats();
    // Plays by itself unless the person asked for reduced motion or paused it last time.
    setPlaying(!reducedMotion && !store.get('vvPaused', false), false);
    let rt = 0;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (!S.zoom) redraw(); else renderVV(); learn.redraw(); prog.redraw(); if (!monRunning) drawMonitor(null); }, 120); });
    monStart();
  }

  return { start: start };
});
