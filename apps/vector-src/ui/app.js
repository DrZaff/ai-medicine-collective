/* ui/app: Phase 1 screen. One model drives everything: pick a preset or move a
   parameter, and the strip is re-synthesised, re-measured, redrawn and checked
   against its criteria. */
Vector.define('ui/app', ['model/physiology', 'model/synth', 'model/measure', 'model/geometry', 'criteria', 'curriculum/presets',
  'ecgpaper/paper', 'ecgpaper/calipers', 'game/challenges', 'storage/store', 'model/rhythm'],
function (PH, SY, ME, G, CR, PRE, PAPER, CAL, CH, STORE, RH) {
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
      { key: 'transition', label: 'Precordial transition', unit: '', min: 1.5, max: 5, step: 0.5, show: function (v) { return 'V' + v; } }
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
      challenge: null
    };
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
    main.appendChild(toolbar);

    // Paper
    const canvas = el('canvas', { role: 'img', id: 'paper' });
    const calLayer = el('div', { class: 'cal-layer' });
    const paperInner = el('div', { class: 'paper-inner' }, [canvas, calLayer]);
    const scroller = el('div', { class: 'paper-scroll', tabindex: '0', 'aria-label': 'ECG paper. Scroll sideways to see all of it; tap a lead to enlarge it.' }, [paperInner]);
    const calStatus = el('p', { class: 'cal-status', 'aria-live': 'polite' });
    const stripTitle = el('h2', { class: 'strip-title' });
    const stripSummary = el('p', { class: 'strip-summary' });
    main.appendChild(el('section', { class: 'card paper-card', 'aria-label': 'Twelve-lead ECG' }, [
      el('div', { class: 'paper-head' }, [el('div', {}, [stripTitle, stripSummary]), calStatus]),
      scroller,
      el('p', { class: 'small', text: 'Tap or click a lead to enlarge it. With calipers on, drag the round arms, or focus one and use the arrow keys (Shift moves 1 mm).' })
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
      if (seg) openLead(seg.lead);
    });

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
    main.appendChild(el('div', { class: 'grid' }, [
      el('section', { class: 'card', 'aria-labelledby': 'meas-title' }, [
        el('h2', { id: 'meas-title', text: 'What the app measures' }), measTable, noiseNote,
        el('details', {}, [el('summary', { text: 'Lead by lead' }), el('div', { class: 'table-scroll' }, [leadTable])])
      ]),
      el('section', { class: 'card', 'aria-label': 'Criteria and sources' }, [critHead, critList])
    ]));

    const paramsWrap = el('div', { class: 'params' });
    const noiseFs = el('fieldset', { class: 'pgroup' }, [el('legend', { text: 'Noise and technique' })].concat(
      ['Baseline wander', '60 Hz hum', 'Muscle tremor'].map(function (lbl, i) { return el('label', { class: 'check' }, [noiseBoxes[i], ' ' + lbl]); }),
      [field('Limb cables', revSel)]));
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
      store.set('preset', id);
      buildParams();
      regen();
    }

    function regen(keepCal) {
      const params = clone(S.params);
      params.seed = S.seed;
      S.strip = SY.synthesize(params);
      S.m = ME.measure(S.strip);
      redraw();
      updateText();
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
    }

    function setCalMode(m) { S.calMode = m; calSel.value = m; cal.setMode(m); }

    function updateText() {
      const m = S.m, p = PRE.BY_ID[S.presetId];
      stripTitle.textContent = p ? p.title : 'Custom strip';
      stripSummary.textContent = p ? p.summary : 'Your own parameters. All twelve leads follow from the same heart vector.';
      noiseNote.hidden = !(S.params.noise.wander || S.params.noise.hum || S.params.noise.muscle);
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
      G.LEADS.forEach(function (k) {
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
      redraw();
    }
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
        try { store.importJSON(t); showStats(); alert('Progress loaded.'); } catch (err) { alert(err.message); }
      });
      e.target.value = '';
    }

    // ---------- go ----------
    speedSel.value = String(S.speed);
    gainSel.value = String(S.gain);
    setThemeLabel();
    loadPreset(S.presetId, S.seed);
    showStats();
    let rt = 0;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (!S.zoom) redraw(); }, 120); });
  }

  return { start: start };
});
