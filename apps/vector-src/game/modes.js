/* game/modes: the question builders for the extra game modes. Pure, like
   game/quiz: every strip is synthetic, made on a seed whose strip meets its
   preset's criteria, and every number in an answer is the app's own
   measurement of that strip.

   - Strip of the day: one strip a day (the same for everyone on that date),
     read systematically (rate, rhythm, axis, QRS width) before the diagnosis.
   - Speed read: monitor strips (one lead, like telemetry), 60 seconds.
   - Mimic hunt: occlusion MI or a mimic?
   - Code Blue: a resuscitation in steps; the rhythm changes as it goes and
     each step asks for the next ACLS action (AHA 2020, panchal2020).
   - Axis drill: estimate the frontal QRS axis in degrees.
   - Build-a-strip: set rate, PR, QRS, QTc and axis to reproduce a target.

   CLINICIAN REVIEW: the Code Blue steps summarise ACLS from the authors'
   knowledge on 2026-12-04 and need a physician's check before release. */
Vector.define('game/modes', ['model/rhythm', 'model/synth', 'model/measure', 'model/geometry', 'curriculum/presets', 'curriculum/topics', 'game/quiz'],
function (RH, SY, ME, G, PRE, TOP, QZ) {
  'use strict';

  function shuffle(a, rand) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function withOptions(q, right, wrong, rand) {
    const opts = shuffle([right].concat(wrong), rand);
    q.options = opts; q.answer = opts.indexOf(right);
    return q;
  }
  function label(id) { return TOP.LABELS[id] || (PRE.BY_ID[id] ? PRE.BY_ID[id].title : id); }
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  // The topic a preset is taught in (the first one listing it).
  function hrText(m) { return m.chaotic || m.rate == null || !(m.rate > 0) ? '---' : String(Math.round(m.rate)); }
  function topicOf(presetId) { const t = TOP.LIST.filter(function (x) { return x.presets.indexOf(presetId) >= 0; })[0]; return t ? t.id : null; }

  // ---------------- systematic read ----------------
  const RATE_BANDS = [['Under 60 per minute (bradycardia)', 0, 60], ['60 to 100 per minute', 60, 100], ['Over 100 per minute (tachycardia)', 100, 1000]];
  function readQuestions(s, rand) {
    const m = s.m, qs = [];
    const base = { strip: { preset: s.preset, seed: s.seed }, kind: 'read' };
    if (m.rate != null && [60, 100].every(function (b) { return Math.abs(m.rate - b) >= 6; })) {
      const band = RATE_BANDS.filter(function (b) { return m.rate >= b[1] && m.rate < b[2]; })[0];
      qs.push(withOptions(Object.assign({}, base, { prompt: 'Step 1, rate: how fast are the ventricles?',
        why: 'Measured rate ' + Math.round(m.rate) + ' per minute (' + (m.rhythm && m.rhythm.qrsCount != null ? m.rhythm.qrsCount + ' QRS complexes in 10 seconds, times 6' : 'from the repeating cycle') + ').',
        focus: { lead: 'II', phase: 'qrs' } }), band[0], RATE_BANDS.filter(function (b) { return b !== band; }).map(function (b) { return b[0]; }), rand));
    }
    if (m.rhythm && m.rhythm.rrCV != null && !m.chaotic) {
      const reg = m.rhythm.rrCV < 0.05, irr = m.rhythm.rrCV > 0.1;
      if (reg || irr) qs.push(withOptions(Object.assign({}, base, { prompt: 'Step 2, rhythm: is the R-R interval regular?',
        why: 'The R-R interval varies by ' + Math.round(m.rhythm.rrCV * 100) + '% across the strip' + (reg ? ', so it is regular.' : ', so it is irregular.'),
        focus: { lead: 'II', phase: 'qrs' } }), reg ? 'Regular' : 'Irregular', [reg ? 'Irregular' : 'Regular', 'Cannot tell from a 10-second strip'], rand));
    }
    const a = m.axis;
    if (a != null && !m.chaotic && [-30, 90, -90, 180, -180].every(function (b) { return Math.abs(a - b) >= 10; })) {
      const bin = QZ.AXIS_BINS.filter(function (b) { return b.test(a); })[0];
      if (bin) qs.push(withOptions(Object.assign({}, base, { prompt: 'Step 3, axis: where is the frontal QRS axis?',
        why: 'The QRS is ' + (m.leads.I.area >= 0 ? 'positive' : 'negative') + ' in I and ' + (m.leads.aVF.area >= 0 ? 'positive' : 'negative') + ' in aVF; measured axis ' + Math.round(a) + ' degrees.',
        focus: { lead: 'I', phase: 'qrs' } }), bin.label, QZ.AXIS_BINS.filter(function (b) { return b !== bin; }).map(function (b) { return b.label; }), rand));
    }
    if (m.qrs != null && !m.chaotic && (m.qrs < 110 || m.qrs >= 125)) {
      const wide = m.qrs >= 120;
      qs.push(withOptions(Object.assign({}, base, { prompt: 'Step 4, QRS: narrow or wide?',
        why: 'Measured QRS ' + Math.round(m.qrs) + ' ms: ' + (wide ? '120 ms or more is wide.' : 'under 120 ms is narrow.'),
        focus: { lead: 'V1', phase: 'qrs' } }), wide ? 'Wide (120 ms or more)' : 'Narrow (under 120 ms)', [wide ? 'Narrow (under 120 ms)' : 'Wide (120 ms or more)'], rand));
    }
    return qs;
  }
  function dxFor(s, rand) {
    const tid = topicOf(s.preset);
    const t = TOP.BY_ID[tid];
    const right = label(s.preset), wrong = [];
    shuffle((t ? t.confusers.concat(t.presets) : []).concat(['normal', 'af', 'stemi-anterior', 'lbbb']), rand).forEach(function (id) {
      const l = label(id);
      if (wrong.length < 3 && l !== right && wrong.indexOf(l) < 0) wrong.push(l);
    });
    const why = s.results.map(function (r) { return r.title + ': ' + r.value + '.'; }).join(' ');
    return withOptions({ kind: 'dx', topic: tid, prompt: 'Now the diagnosis: what is the main finding?', strip: { preset: s.preset, seed: s.seed },
      why: PRE.BY_ID[s.preset].summary + ' Measured on this strip: ' + why, focus: t ? t.focus : { lead: 'II', phase: 'qrs' },
      card: t ? 'dx:' + t.id + ':' + s.preset : null }, right, wrong, rand);
  }

  // ---------------- strip of the day ----------------
  function dailyPool() {
    const out = [];
    TOP.LIST.forEach(function (t) { t.presets.forEach(function (p) { if (out.indexOf(p) < 0) out.push(p); }); });
    return out.sort();
  }
  /* The same strip for everyone on a date: read steps then the diagnosis. */
  function stripOfDay(dayKey) {
    const rand = RH.rng(hash('vector-daily:' + dayKey));
    const pool = dailyPool();
    for (let k = 0; k < 8; k++) {
      const s = QZ.validStrip(pool[Math.floor(rand() * pool.length)], rand, 6);
      if (!s) continue;
      const reads = readQuestions(s, rand);
      reads.forEach(function (q) { q.topic = 'systematic-read'; });
      return { preset: s.preset, seed: s.seed, reads: reads, dx: dxFor(s, rand) };
    }
    return null;
  }

  // ---------------- speed read (monitor strips) ----------------
  const MONITOR_PRESETS = ['normal', 'sinus-brady', 'sinus-tachy', 'sinus-arrhythmia', 'af', 'flutter', 'mat', 'avnrt', 'pac', 'pvc', 'junctional',
    'vt', 'torsades', 'vf', 'asystole', 'avb1', 'mobitz1', 'mobitz2', 'avb-2to1', 'chb', 'paced'];
  const MONITOR_LEAD = 'II';
  function speedQuestion(rand) {
    for (let k = 0; k < 6; k++) {
      const pid = MONITOR_PRESETS[Math.floor(rand() * MONITOR_PRESETS.length)];
      const s = QZ.validStrip(pid, rand, 6);
      if (!s) continue;
      const right = label(pid), wrong = [];
      shuffle(MONITOR_PRESETS.slice(), rand).forEach(function (id) { const l = label(id); if (wrong.length < 3 && l !== right && wrong.indexOf(l) < 0) wrong.push(l); });
      const tid = topicOf(pid), t = TOP.BY_ID[tid];
      return withOptions({ kind: 'dx', view: 'monitor', lead: MONITOR_LEAD, topic: tid, prompt: 'Telemetry, lead II: what is the rhythm?',
        strip: { preset: pid, seed: s.seed }, hr: hrText(s.m), why: PRE.BY_ID[pid].summary, focus: t ? t.focus : { lead: 'II', phase: 'qrs' },
        card: t ? 'dx:' + tid + ':' + pid : null }, right, wrong, rand);
    }
    return null;
  }

  // ---------------- mimic hunt ----------------
  const OCCLUSION = ['stemi-anterior', 'stemi-inferior', 'stemi-lateral', 'stemi-posterior', 'stemi-rv', 'dewinter', 'lbbb-concordant', 'lbbb-smith'];
  const MIMICS = ['pericarditis', 'lv-aneurysm', 'early-repol', 'lvh', 'brugada', 'hyperk-peaked', 'lbbb'];
  const OCC_TEXT = 'Occlusion MI: activate the cath lab', MIM_TEXT = 'Mimic: not an occlusion pattern';
  function mimicQuestion(rand) {
    for (let k = 0; k < 6; k++) {
      const occ = rand() < 0.5;
      const list = occ ? OCCLUSION : MIMICS;
      const pid = list[Math.floor(rand() * list.length)];
      const s = QZ.validStrip(pid, rand, 6);
      if (!s) continue;
      const tid = topicOf(pid), t = TOP.BY_ID[tid];
      const why = label(pid) + '. ' + PRE.BY_ID[pid].summary + ' Measured: ' + s.results.map(function (r) { return r.title + ': ' + r.value; }).join('; ') + '.';
      return withOptions({ kind: 'mimic', topic: tid, prompt: 'Chest pain for an hour. Occlusion MI, or a mimic?', strip: { preset: pid, seed: s.seed },
        why: why, focus: t ? t.focus : { lead: 'V2', phase: 'st' }, card: t ? 'dx:' + tid + ':' + pid : null, occlusion: occ, presetLabel: label(pid) },
      occ ? OCC_TEXT : MIM_TEXT, [occ ? MIM_TEXT : OCC_TEXT], rand);
    }
    return null;
  }

  // ---------------- Code Blue ----------------
  const POST_ROSC = 'Post-arrest care: 12-lead ECG, oxygen saturation 92-98%, systolic pressure 90 mmHg or more, temperature control';
  const SCENARIOS = [
    { id: 'vf', title: 'Ventricular fibrillation on the ward', steps: [
      { preset: 'vf', context: 'A 64-year-old collapses on the ward. No pulse, no normal breathing. CPR is under way and the pads are on.', prompt: 'The monitor shows this. What now?',
        options: ['Shock, then resume CPR at once', 'Adrenaline 1 mg before any shock', 'Check for a pulse for 30 seconds', 'Synchronised cardioversion'],
        why: 'VF: defibrillate as soon as possible, then restart compressions immediately, without a pulse check.' },
      { preset: 'vf', context: 'Two minutes of CPR later, at the rhythm check:', prompt: 'What now?',
        options: ['Shock, resume CPR, adrenaline 1 mg IV or IO', 'Amiodarone 300 mg and no shock', 'Stop CPR to intubate', 'Atropine 1 mg'],
        why: 'Still shockable: shock and resume CPR. Adrenaline 1 mg after the second shock, then every 3-5 minutes.' },
      { preset: 'vf', context: 'Two more minutes, and the rhythm check shows the same.', prompt: 'What now?',
        options: ['Shock, resume CPR, amiodarone 300 mg', 'Adrenaline again and no shock', 'Sodium bicarbonate 50 mmol', 'Stop the resuscitation'],
        why: 'Refractory VF: after the third shock give amiodarone 300 mg (or lidocaine); adrenaline every 3-5 minutes; think about reversible causes.' },
      { preset: 'normal', context: 'At the next check there is an organised rhythm and a pulse. Blood pressure 84/50.', prompt: 'Your priorities now?',
        options: [POST_ROSC, 'A fourth shock', 'Restart compressions', 'Atropine 1 mg to be safe'],
        why: 'Return of spontaneous circulation: a 12-lead (STEMI goes to the cath lab), avoid hypoxia and hypotension, control temperature, find the cause.' }
    ] },
    { id: 'asystole', title: 'Asystole that turns into VF', steps: [
      { preset: 'asystole', context: 'A 71-year-old is found unresponsive and pulseless. CPR has started; the pads show this.', prompt: 'What now?',
        options: ['CPR, and adrenaline 1 mg as soon as possible', 'Shock at maximum energy', 'Atropine 1 mg', 'Transcutaneous pacing'],
        why: 'Asystole is not shockable. Check the leads and gain quickly, continue CPR, give adrenaline as soon as possible and look for reversible causes.' },
      { preset: 'vf', context: 'At the 2-minute rhythm check the trace has changed.', prompt: 'What now?',
        options: ['Shock, then resume CPR', 'Keep to the asystole pathway: CPR only', 'A pulse check for 10 seconds first', 'Synchronised cardioversion'],
        why: 'The rhythm is now VF: switch to the shockable pathway and defibrillate.' },
      { preset: 'normal', context: 'After the shock and 2 minutes of CPR there is an organised rhythm with a pulse.', prompt: 'What now?',
        options: [POST_ROSC, 'Two more minutes of CPR regardless', 'Amiodarone 300 mg', 'Shock again'],
        why: 'With a pulse, move to post-arrest care and search for the cause (the Hs and Ts).' }
    ] },
    { id: 'brady', title: 'Unstable bradycardia', steps: [
      { preset: 'chb', context: 'A 78-year-old is dizzy and confused. Pulse present, blood pressure 76/40.', prompt: 'The monitor shows this. First step?',
        options: ['Atropine 1 mg IV and prepare to pace', 'Adenosine 6 mg', 'Defibrillate', 'Amiodarone 150 mg'],
        why: 'Unstable bradycardia: atropine 1 mg (repeat every 3-5 minutes up to 3 mg) while you prepare pacing. In complete heart block with a wide escape it often fails.' },
      { preset: 'chb', context: 'Three doses of atropine later the rate and blood pressure have not changed.', prompt: 'Next?',
        options: ['Transcutaneous pacing, or an adrenaline or dopamine infusion', 'More atropine', 'Wait for the cardiologist', 'A fluid bolus alone'],
        why: 'Atropine has failed: transcutaneous pacing or a chronotropic infusion (adrenaline 2-10 micrograms per minute, or dopamine), and expert help for transvenous pacing.' },
      { preset: 'paced', context: 'The pacer is set to 70 per minute. The monitor now shows this.', prompt: 'What confirms the pacing is working?',
        options: ['A wide QRS after each spike, and a pulse at the paced rate', 'Spikes alone', 'A narrow QRS after each spike', 'Muscle twitching'],
        why: 'Electrical capture is a QRS (wide, from the ventricle) after each spike; mechanical capture is a pulse at that rate. Twitching of the chest wall is not capture.' }
    ] },
    { id: 'svt', title: 'Regular narrow-complex tachycardia', steps: [
      { preset: 'avnrt', context: 'A 29-year-old has had palpitations for an hour. Blood pressure 118/74, alert, no chest pain.', prompt: 'First step?',
        options: ['A vagal manoeuvre (modified Valsalva)', 'Synchronised cardioversion now', 'Amiodarone 150 mg', 'Defibrillation'],
        why: 'Stable regular narrow-complex tachycardia: vagal manoeuvres first.' },
      { preset: 'avnrt', context: 'The Valsalva manoeuvre did not work.', prompt: 'Next?',
        options: ['Adenosine 6 mg rapid IV push with a flush', 'Adenosine 6 mg as a slow infusion', 'Digoxin 0.5 mg', 'Synchronised cardioversion'],
        why: 'Adenosine 6 mg as a rapid push into a large vein with a saline flush; 12 mg if needed. Warn the patient about the brief, unpleasant feeling.' },
      { preset: 'normal', context: 'After adenosine the monitor shows this.', prompt: 'Now?',
        options: ['Record a 12-lead and look for pre-excitation', 'A second dose of adenosine', 'Synchronised cardioversion', 'An amiodarone infusion'],
        why: 'Back in sinus rhythm: a 12-lead now may show a delta wave (WPW), which changes long-term care.' }
    ] },
    { id: 'vt', title: 'Wide-complex tachycardia that deteriorates', steps: [
      { preset: 'vt', context: 'A 58-year-old with a previous MI has a heart rate of 170. Blood pressure 70/40, clammy and drowsy, with a pulse.', prompt: 'What now?',
        options: ['Synchronised cardioversion', 'Adenosine 6 mg', 'Verapamil 5 mg', 'Observe while you take a history'],
        why: 'Unstable tachycardia with a pulse: synchronised cardioversion (with sedation if time allows).' },
      { preset: 'vf', context: 'While you prepare, they become unresponsive and pulseless. The monitor shows this.', prompt: 'What now?',
        options: ['Unsynchronised shock (defibrillation) and CPR', 'Synchronised cardioversion', 'Amiodarone 150 mg over 10 minutes', 'Adenosine 12 mg'],
        why: 'Pulseless VF: defibrillate unsynchronised; in VF a synchronised shock may never fire.' },
      { preset: 'torsades', context: 'After return of circulation, the QTc is 560 ms and runs of this rhythm come and go, with a pulse between them.', prompt: 'Best drug?',
        options: ['IV magnesium sulfate 2 g', 'Amiodarone 300 mg', 'Procainamide', 'Sotalol'],
        why: 'Torsades: magnesium. Amiodarone, procainamide and sotalol lengthen the QT and can make it worse.' }
    ] }
  ];
  function codeQuestions(scenarioId, rand) {
    const sc = SCENARIOS.filter(function (x) { return x.id === scenarioId; })[0];
    if (!sc) return null;
    const out = [];
    sc.steps.forEach(function (st, i) {
      const s = QZ.validStrip(st.preset, rand, 8);
      if (!s) return;
      out.push(withOptions({ kind: 'code', view: 'monitor', lead: 'II', context: st.context, prompt: st.prompt, why: st.why,
        strip: { preset: st.preset, seed: s.seed }, hr: hrText(s.m), focus: { lead: 'II', phase: 'qrs' }, step: i + 1, topic: topicOf(st.preset) },
      st.options[0], st.options.slice(1), rand));
    });
    return { title: sc.title, questions: out };
  }

  // ---------------- axis drill ----------------
  function wrap(d) { return ((d + 540) % 360) - 180; }
  function axisTarget(rand) {
    for (let k = 0; k < 10; k++) {
      const axis = Math.round(-80 + rand() * 250);
      const params = { rate: 60 + Math.round(rand() * 30), axis: axis, seed: 1 + Math.floor(rand() * 9999) };
      const strip = SY.synthesize(params);
      const m = ME.measure(strip);
      if (m.axis != null) return { params: params, axis: m.axis };
    }
    return null;
  }
  function axisError(guess, truth) { return wrap(guess - truth); }

  // ---------------- build-a-strip ----------------
  /* Each measured number scores 1 inside its tolerance, falling to 0 at the
     outer limit. */
  const BUILD = [
    { key: 'rate', label: 'Rate', unit: '/min', param: 'rate', min: 40, max: 150, step: 1, tol: 5, out: 25, get: function (m) { return m.rate; } },
    { key: 'pr', label: 'PR', unit: 'ms', param: 'pr', min: 100, max: 320, step: 5, tol: 15, out: 60, get: function (m) { return m.pr; } },
    { key: 'qrs', label: 'QRS', unit: 'ms', param: 'qrs', min: 70, max: 160, step: 2, tol: 10, out: 40, get: function (m) { return m.qrs; } },
    { key: 'qtc', label: 'QTc (Fridericia)', unit: 'ms', param: 'qtc', min: 360, max: 540, step: 5, tol: 15, out: 60, get: function (m) { return m.qtcF; } },
    { key: 'axis', label: 'Axis', unit: '°', param: 'axis', min: -90, max: 180, step: 5, tol: 10, out: 45, get: function (m) { return m.axis; }, circular: true }
  ];
  /* A target whose every number can be read off the strip: at fast rates a
     long PR buries the P in the T wave and the QT runs into the next beat, so
     those draws are skipped (the measured value must sit within tolerance). */
  function buildTarget(rand) {
    let p, seed;
    for (let k = 0; k < 40; k++) {
      p = {
        rate: 45 + Math.round(rand() * 95), pr: 120 + 5 * Math.round(rand() * 36), qrs: 80 + 2 * Math.round(rand() * 30),
        qtc: 380 + 5 * Math.round(rand() * 28), axis: -75 + 5 * Math.round(rand() * 45)
      };
      seed = 1 + Math.floor(rand() * 9999);
      const m = measureParams(p, seed);
      if (BUILD.every(function (b) { const v = b.get(m); return v != null && Math.abs(b.circular ? wrap(v - p[b.param]) : v - p[b.param]) <= b.tol; })) break;
    }
    return { params: p, seed: seed };
  }
  function measureParams(params, seed) { return ME.measure(SY.synthesize(Object.assign({}, params, { seed: seed }))); }
  function buildScore(target, mine) {
    const rows = BUILD.map(function (b) {
      const t = b.get(target), y = b.get(mine);
      if (t == null || y == null) return { key: b.key, label: b.label, unit: b.unit, target: t, mine: y, score: t == null && y == null ? 1 : 0 };
      const d = Math.abs(b.circular ? wrap(y - t) : y - t);
      const sc = d <= b.tol ? 1 : d >= b.out ? 0 : 1 - (d - b.tol) / (b.out - b.tol);
      return { key: b.key, label: b.label, unit: b.unit, target: t, mine: y, diff: d, score: sc };
    });
    return { rows: rows, score: Math.round(100 * rows.reduce(function (a, r) { return a + r.score; }, 0) / rows.length) };
  }

  // ---------------- monitor alarms ----------------
  /* What a bedside monitor would alarm for on this strip, worst first.
     Thresholds are common defaults, not a standard: units set their own
     (Sandau 2017). CLINICIAN REVIEW */
  const ALARM_LIMITS = { low: 50, high: 120, pause: 3.0, qtc: 500 };
  function alarms(strip, m) {
    const out = [];
    const beats = (strip.beats || []).filter(function (b) { return b.qrsOn >= 0 && b.qrsOn <= strip.duration; });
    const paced = m.rhythm && m.rhythm.pacedFraction > 0.5;
    if (m.chaotic) out.push({ level: 'crisis', text: 'VF / POLY VT', why: 'No organised complexes: the monitor cannot find a QRS.' });
    else if (!m.rhythm || m.rhythm.qrsCount === 0) out.push({ level: 'crisis', text: 'ASYSTOLE', why: 'No QRS for the whole strip.' });
    else {
      if (m.qrs >= 120 && m.rate >= 100 && !paced) out.push({ level: 'crisis', text: 'V-TACH', why: 'Wide QRS at ' + Math.round(m.rate) + ' per minute.' });
      let maxGap = 0;
      for (let i = 1; i < beats.length; i++) maxGap = Math.max(maxGap, beats[i].qrsOn - beats[i - 1].qrsOn);
      if (maxGap > ALARM_LIMITS.pause) out.push({ level: 'warning', text: 'PAUSE', why: 'A gap of ' + maxGap.toFixed(1) + ' s between beats.' });
      if (m.rate > ALARM_LIMITS.high && !out.length) out.push({ level: 'warning', text: 'HR HIGH', why: 'Rate ' + Math.round(m.rate) + ', over ' + ALARM_LIMITS.high + '.' });
      if (m.rate < ALARM_LIMITS.low) out.push({ level: 'warning', text: 'HR LOW', why: 'Rate ' + Math.round(m.rate) + ', under ' + ALARM_LIMITS.low + '.' });
      if (m.rhythm.rrCV > 0.12 && m.rhythm.pCount < m.rhythm.qrsCount / 2) out.push({ level: 'advisory', text: 'IRREGULAR', why: 'Irregular R-R with few P waves: possible AF.' });
      if (m.qtcB != null && m.qtcB > ALARM_LIMITS.qtc) out.push({ level: 'advisory', text: 'QTc > 500', why: 'QTc ' + Math.round(m.qtcB) + ' ms.' });
    }
    return out;
  }

  return {
    readQuestions: readQuestions, stripOfDay: stripOfDay, dailyPool: dailyPool, speedQuestion: speedQuestion, MONITOR_PRESETS: MONITOR_PRESETS,
    mimicQuestion: mimicQuestion, OCCLUSION: OCCLUSION, MIMICS: MIMICS, SCENARIOS: SCENARIOS, codeQuestions: codeQuestions,
    axisTarget: axisTarget, axisError: axisError, BUILD: BUILD, buildTarget: buildTarget, buildScore: buildScore, measureParams: measureParams,
    topicOf: topicOf, hash: hash, hrText: hrText, alarms: alarms, ALARM_LIMITS: ALARM_LIMITS
  };
});
