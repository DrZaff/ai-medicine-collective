/* game/quiz: the questions at the end of each topic.

   Pure functions: given a topic and a random source, build a short set of
   questions. Strip questions use a synthetic strip from one of the topic's
   presets, on a seed whose strip has been checked to meet that preset's
   criteria, and every number in an answer comes from the app's own
   measurement of that strip. Every answer carries the reason and where to look
   in the vector view (lead and phase), so the feedback can show why, not only
   right or wrong. */
Vector.define('game/quiz', ['model/synth', 'model/measure', 'criteria', 'curriculum/presets', 'curriculum/topics'], function (SY, ME, C, PRE, TOP) {
  'use strict';

  const AXIS_BINS = [
    { id: 'normal', label: 'Normal (-30 to +90)', test: function (a) { return a >= -30 && a <= 90; } },
    { id: 'lad', label: 'Left axis deviation (-30 to -90)', test: function (a) { return a < -30 && a >= -90; } },
    { id: 'rad', label: 'Right axis deviation (+90 to +180)', test: function (a) { return a > 90 && a <= 180; } },
    { id: 'extreme', label: 'Extreme axis (-90 to -180)', test: function (a) { return a < -90 && a >= -180; } }
  ];
  const BOUNDS = [-30, 90, -90, 180, -180];

  function shuffle(a, rand) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function withOptions(q, right, wrong, rand) {
    const opts = shuffle([right].concat(wrong), rand);
    q.options = opts;
    q.answer = opts.indexOf(right);
    return q;
  }
  function label(id) { return TOP.LABELS[id] || (PRE.BY_ID[id] ? PRE.BY_ID[id].title : id); }

  // A seed whose strip meets the preset's own criteria (or null if none of the tries does).
  function validStrip(presetId, rand, tries) {
    const p = PRE.BY_ID[presetId];
    for (let k = 0; k < (tries || 12); k++) {
      const seed = 1 + Math.floor(rand() * 9999);
      const strip = SY.synthesize(Object.assign(JSON.parse(JSON.stringify(p.params)), { seed: seed }));
      const m = ME.measure(strip);
      const r = C.evaluate(p.criteria, m, { sex: p.sex || 'M' });
      if (r.every(function (x) { return x.pass; })) return { preset: presetId, seed: seed, strip: strip, m: m, results: r };
    }
    return null;
  }

  function dxQuestion(topic, s, rand) {
    const right = label(s.preset);
    const wrong = [];
    shuffle(topic.confusers.concat(topic.presets).slice(), rand).forEach(function (id) {
      const l = label(id);
      if (wrong.length < 3 && l !== right && wrong.indexOf(l) < 0) wrong.push(l);
    });
    const why = s.results.map(function (r) { return r.title + ': ' + r.value + '.'; }).join(' ');
    return withOptions({
      kind: 'dx', prompt: 'What is the main finding on this ECG?', strip: { preset: s.preset, seed: s.seed },
      why: PRE.BY_ID[s.preset].summary + ' Measured on this strip: ' + why, focus: topic.focus,
      sources: s.results.map(function (r) { return r.source; }), card: 'dx:' + topic.id + ':' + s.preset
    }, right, wrong, rand);
  }

  function rateQuestion(topic, s, rand) {
    const m = s.m;
    if (m.rate == null || !(m.rate > 15)) return null;
    const truth = Math.round(m.rate / 5) * 5;
    const cand = [Math.round(truth / 2 / 5) * 5, Math.round(truth * 1.5 / 5) * 5, truth + 30, truth - 30, truth + 60, Math.round(truth * 2 / 5) * 5];
    const wrong = [];
    shuffle(cand, rand).forEach(function (x) {
      if (wrong.length < 3 && x >= 20 && Math.abs(x - truth) >= 20 && wrong.every(function (w) { return Math.abs(w - x) >= 15; })) wrong.push(x);
    });
    if (wrong.length < 3) return null;
    const howTo = m.chaotic
      ? 'There are no separate beats to count, so the rate comes from the repeating cycle: about ' + Math.round(m.chaos.cycleMs) + ' ms per complex, and 60000 / ' + Math.round(m.chaos.cycleMs) + ' = ' + Math.round(m.rate) + ' per minute.'
      : 'Count the QRS complexes in the 10-second rhythm strip (' + m.rhythm.qrsCount + ') and multiply by 6, or divide 300 by the large squares between two R waves. The measured mean R-R gives ' + Math.round(m.rate) + ' per minute.';
    return withOptions({
      kind: 'rate', prompt: 'About how fast is the ventricular rate?', strip: { preset: s.preset, seed: s.seed },
      why: howTo, focus: { lead: 'II', phase: 'qrs', note: 'Each QRS loop is one ventricular beat.' }
    }, truth + ' per minute', wrong.map(function (x) { return x + ' per minute'; }), rand);
  }

  function axisQuestion(topic, s, rand) {
    const a = s.m.axis;
    if (a == null || s.m.chaotic) return null;
    if (BOUNDS.some(function (b) { return Math.abs(a - b) < 10; })) return null;   // too close to a boundary to ask fairly
    const bin = AXIS_BINS.filter(function (b) { return b.test(a); })[0];
    if (!bin) return null;
    const I = s.m.leads.I.area, F = s.m.leads.aVF.area;
    const sign = function (x) { return x >= 0 ? 'positive' : 'negative'; };
    return withOptions({
      kind: 'axis', prompt: 'Where is the frontal QRS axis?', strip: { preset: s.preset, seed: s.seed },
      why: 'The QRS is ' + sign(I) + ' in lead I and ' + sign(F) + ' in aVF; the measured axis is ' + Math.round(a) + ' degrees.' +
        (bin.id === 'lad' ? ' Lead II is negative too, which puts it beyond -30.' : ''),
      focus: { lead: 'I', phase: 'qrs', note: 'Lead I says left or right, aVF says up or down.' }
    }, bin.label, AXIS_BINS.filter(function (b) { return b !== bin; }).map(function (b) { return b.label; }), rand);
  }

  function conceptQuestion(topic, c, rand) {
    const right = c.options[c.answer];
    return withOptions({ kind: 'concept', prompt: c.q, why: c.why, focus: c.focus || topic.focus, strip: null, card: 'c:' + topic.id + ':' + topic.concepts.indexOf(c) },
      right, c.options.filter(function (o, i) { return i !== c.answer; }), rand);
  }

  /* A set of n questions for a topic: diagnosis from a strip, a rate or axis
     question on a strip, and the topic's written questions, interleaved. */
  function build(topicId, rand, n) {
    const topic = TOP.BY_ID[topicId];
    if (!topic) throw new Error('Unknown topic ' + topicId);
    n = n || 5;
    const strips = [];
    shuffle(topic.presets.slice(), rand).forEach(function (id) { const s = validStrip(id, rand); if (s) strips.push(s); });
    const concepts = shuffle(topic.concepts.slice(), rand);
    const qs = [];
    let si = 0, ci = 0, k = 0;
    const plan = ['dx', 'concept', 'measure', 'dx', 'concept', 'concept'];
    while (qs.length < n && k < 20) {
      const kind = plan[k % plan.length]; k++;
      let q = null;
      if (kind === 'dx' && strips.length) q = dxQuestion(topic, strips[si++ % strips.length], rand);
      else if (kind === 'measure' && strips.length) {
        const s = strips[si % strips.length];
        q = rand() < 0.5 ? (axisQuestion(topic, s, rand) || rateQuestion(topic, s, rand)) : (rateQuestion(topic, s, rand) || axisQuestion(topic, s, rand));
      } else if (kind === 'concept' && ci < concepts.length) q = conceptQuestion(topic, concepts[ci++], rand);
      if (!q && strips.length && kind !== 'dx') q = dxQuestion(topic, strips[si++ % strips.length], rand);
      if (q) { q.topic = topicId; qs.push(q); }
    }
    return qs;
  }

  /* Spaced-repetition cards. Ids are stable: "dx:<topic>:<preset>" (name the
     finding on a fresh strip of that preset) and "c:<topic>:<n>" (the topic's
     nth written question). Rate and axis questions earn XP but are not cards,
     since their strip changes every time. */
  function cardsFor(topicId) {
    const t = TOP.BY_ID[topicId];
    if (!t) return [];
    return t.presets.map(function (p) { return 'dx:' + t.id + ':' + p; })
      .concat(t.concepts.map(function (c, i) { return 'c:' + t.id + ':' + i; }));
  }
  function allCards() { return TOP.LIST.reduce(function (a, t) { return a.concat(cardsFor(t.id)); }, []); }

  // The question for one card, or null if the card no longer exists.
  function question(cardId, rand) {
    const p = String(cardId).split(':');
    const t = TOP.BY_ID[p[1]];
    if (!t) return null;
    let q = null;
    if (p[0] === 'dx' && t.presets.indexOf(p[2]) >= 0) {
      const s = validStrip(p[2], rand);
      if (s) q = dxQuestion(t, s, rand);
    } else if (p[0] === 'c' && t.concepts[+p[2]]) q = conceptQuestion(t, t.concepts[+p[2]], rand);
    if (q) q.topic = t.id;
    return q;
  }

  /* One sprint question: name the finding on a fresh strip, from any topic
     in the chosen tiers. Built one at a time, so the sprint can start at once. */
  function sprintQuestion(rand, tiers) {
    const pool = TOP.LIST.filter(function (t) { return !tiers || tiers.indexOf(t.tier) >= 0; });
    for (let k = 0; k < 6; k++) {
      const t = pool[Math.floor(rand() * pool.length)];
      const q = question('dx:' + t.id + ':' + t.presets[Math.floor(rand() * t.presets.length)], rand);
      if (q) return q;
    }
    return null;
  }

  /* One mixed-practice question: a topic chosen with weights (weaker topics
     come up more often), then one of its cards. */
  function mixedQuestion(rand, weightOf) {
    const w = TOP.LIST.map(function (t) { return Math.max(0.05, weightOf ? weightOf(t.id) : 1); });
    const sum = w.reduce(function (a, x) { return a + x; }, 0);
    for (let k = 0; k < 6; k++) {
      let r = rand() * sum, i = 0;
      while (i < w.length - 1 && r >= w[i]) { r -= w[i]; i++; }
      const ids = cardsFor(TOP.LIST[i].id);
      const q = question(ids[Math.floor(rand() * ids.length)], rand);
      if (q) return q;
    }
    return null;
  }

  function grade(q, choice) {
    return { correct: choice === q.answer, answer: q.options[q.answer], why: q.why };
  }

  /* The moment in a strip that shows a phase best: a beat near the middle. */
  function focusTime(strip, phase) {
    const beats = strip.beats.filter(function (b) { return b.qrsOn > 0.3 && b.tOff < strip.duration - 0.2; });
    if (!beats.length) return strip.duration / 2;
    const mid = strip.duration / 2;
    const b = beats.slice().sort(function (x, y) { return Math.abs(x.qrsOn - mid) - Math.abs(y.qrsOn - mid); })[0];
    if (phase === 'p') {
      const prev = strip.beats[strip.beats.indexOf(b) - 1];
      const a = strip.atrial.filter(function (x) { return x.t < b.qrsOn - 0.04 && (!prev || x.t > prev.qrsOff); }).pop();
      return a ? a.t + a.dur * 0.5 : b.qrsOn - 0.02;
    }
    if (phase === 'st') return b.tOn - b.qrsOff > 0.03 ? (b.qrsOff + b.tOn) / 2 : b.qrsOff + 0.02;
    if (phase === 't') return b.tEnd - b.tOn > 0.02 ? b.tOn + 0.55 * (b.tEnd - b.tOn) : b.qrsOff;
    return b.qrsOn + 0.4 * (b.qrsOff - b.qrsOn);
  }

  return { build: build, grade: grade, focusTime: focusTime, validStrip: validStrip, AXIS_BINS: AXIS_BINS,
    cardsFor: cardsFor, allCards: allCards, question: question, sprintQuestion: sprintQuestion, mixedQuestion: mixedQuestion };
});
