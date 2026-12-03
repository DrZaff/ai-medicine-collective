/* ui/curriculum: the Lessons card. Tier tabs, a tile per topic, the lesson
   (teaching text, criteria with their sources, an invented case, "What would
   you do next?") and its challenge. Strip questions draw their own 12-lead;
   after each answer "See why in the vector view" loads that strip into the
   main viewer with the lead and the moment that explain it, paused. */
Vector.define('ui/curriculum', ['curriculum/topics', 'curriculum/presets', 'criteria', 'game/quiz', 'model/synth', 'model/rhythm', 'ecgpaper/paper'],
function (TOP, PRE, CR, QZ, SY, RH, PAPER) {
  'use strict';

  const PHASE_WORD = { p: 'P wave', qrs: 'QRS', st: 'ST segment', t: 'T wave' };

  /* api: { el, store, theme() -> 'modern'|'terminal', study(presetId, seed, focus), reducedMotion } */
  function create(api) {
    const el = api.el, store = api.store;
    const rand = RH.rng((Date.now() & 0xffffff) + 7);
    let tier = store.get('lessonTier', 1);
    let topic = null, quiz = null, qi = 0, score = 0, answered = false, drawn = null;

    const tabs = {}, panelId = 'lesson-tiles';
    const tabRow = el('div', { class: 'tier-tabs', role: 'tablist', 'aria-label': 'Tiers' });
    TOP.TIERS.forEach(function (t) {
      tabs[t.n] = el('button', { class: 'tier-tab', type: 'button', role: 'tab', id: 'tier-tab-' + t.n, 'aria-controls': panelId,
        onclick: function () { setTier(t.n, true); }, onkeydown: tabKey }, [el('span', { class: 'tier-n', text: 'Tier ' + t.n }), el('span', { text: t.title })]);
      tabRow.appendChild(tabs[t.n]);
    });
    const blurb = el('p', { class: 'small tier-blurb' });
    const tiles = el('div', { class: 'topic-grid', id: panelId, role: 'tabpanel' });
    const lesson = el('div', { class: 'lesson', hidden: true, tabindex: '-1' });
    const back = el('button', { class: 'btn return-lesson', type: 'button', hidden: true, onclick: returnToLesson, text: '‹ Back to the lesson' });

    const card = el('section', { class: 'card learn', 'aria-labelledby': 'learn-title' }, [
      el('div', { class: 'learn-head' }, [
        el('h2', { id: 'learn-title', text: 'Lessons' }),
        el('p', { class: 'small', text: 'Tiers 1 to 3: foundations, rhythms and conduction. Each topic teaches, shows the strips, gives a short challenge, and points to what you would do next. Every tracing is synthetic and every case is invented.' })
      ]),
      tabRow, blurb, tiles, lesson
    ]);
    document.body.appendChild(back);

    function tabKey(e) {
      const n = TOP.TIERS.length;
      let k = null;
      if (e.key === 'ArrowRight') k = tier % n + 1;
      else if (e.key === 'ArrowLeft') k = (tier + n - 2) % n + 1;
      if (k) { e.preventDefault(); setTier(k, true); tabs[k].focus(); }
    }
    function best() { return store.get('topicBest', {}); }

    function setTier(n, fromUser) {
      tier = n;
      store.set('lessonTier', n);
      Object.keys(tabs).forEach(function (k) {
        const on = +k === n;
        tabs[k].setAttribute('aria-selected', on ? 'true' : 'false');
        tabs[k].tabIndex = on ? 0 : -1;
      });
      tiles.setAttribute('aria-labelledby', 'tier-tab-' + n);
      blurb.textContent = TOP.TIERS.filter(function (t) { return t.n === n; })[0].blurb;
      tiles.textContent = '';
      const b = best();
      TOP.LIST.filter(function (t) { return t.tier === n; }).forEach(function (t) {
        const sc = b[t.id];
        tiles.appendChild(el('button', { class: 'topic-tile' + (topic && topic.id === t.id ? ' current' : ''), type: 'button', onclick: function () { openTopic(t.id, true); } }, [
          el('span', { class: 'topic-title', text: t.title }),
          el('span', { class: 'topic-short', text: t.short }),
          el('span', { class: 'topic-best' + (sc != null ? (sc.score === sc.of ? ' full' : '') : ' none'), text: sc != null ? 'Best ' + sc.score + ' / ' + sc.of : 'Not tried yet' })
        ]));
      });
      if (fromUser && topic && topic.tier !== n) closeTopic();
    }

    function sourceList(keys) {
      const seen = [];
      keys.forEach(function (k) { if (seen.indexOf(k) < 0) seen.push(k); });
      return el('ol', { class: 'sources' }, seen.map(function (k) { return el('li', { text: CR.SOURCES[k] }); }));
    }

    function openTopic(id, focusIt) {
      topic = TOP.BY_ID[id];
      if (!topic) return;
      store.set('lessonTopic', id);
      if (topic.tier !== tier) setTier(topic.tier, false);
      Array.prototype.forEach.call(tiles.children, function (b, i) { b.classList.toggle('current', TOP.LIST.filter(function (t) { return t.tier === tier; })[i].id === id); });
      quiz = null;
      lesson.textContent = '';
      lesson.hidden = false;
      const crit = topic.criteria.map(function (id) { const c = CR.BY_ID[id]; return { title: c.title, rule: c.rule, sourceText: CR.SOURCES[c.source] }; });
      lesson.appendChild(el('div', { class: 'lesson-top' }, [
        el('div', {}, [
          el('p', { class: 'eyebrow-in', text: 'Tier ' + topic.tier + ' · ' + TOP.TIERS[topic.tier - 1].title }),
          el('h3', { class: 'lesson-title', text: topic.title })
        ]),
        el('button', { class: 'btn', type: 'button', onclick: closeTopic, text: 'All topics' })
      ]));
      lesson.appendChild(el('div', { class: 'lesson-body' }, topic.teach.map(function (p) { return el('p', { text: p }); })));

      // The strips, and where the vector view explains it.
      lesson.appendChild(el('div', { class: 'lesson-strips' }, [
        el('h4', { text: 'Study the strips' }),
        el('p', { class: 'small', text: 'Loads the strip onto the paper and into the heart and vector views below.' }),
        el('div', { class: 'row' }, topic.presets.map(function (pid) {
          return el('button', { class: 'btn', type: 'button', onclick: function () { go(pid, null, null); }, text: PRE.BY_ID[pid].title });
        })),
        el('div', { class: 'focus-box' }, [
          el('p', {}, [el('strong', { text: 'Look here: ' }), 'lead ' + topic.focus.lead + ', ' + PHASE_WORD[topic.focus.phase] + '. ' + topic.focus.note]),
          el('button', { class: 'btn go', type: 'button', onclick: function () { go(topic.presets[0], null, topic.focus); }, text: 'Show me in the vector view' })
        ])
      ]));

      // Criteria and their sources.
      lesson.appendChild(el('details', { class: 'lesson-criteria' }, [
        el('summary', { text: 'Criteria used here, with sources' }),
        el('ul', { class: 'criteria' }, crit.map(function (c) {
          return el('li', { class: 'none' }, [
            el('strong', { text: c.title }), el('p', { class: 'rule', text: c.rule }), el('p', { class: 'source', text: 'Source: ' + c.sourceText })
          ]);
        }))
      ]));

      lesson.appendChild(el('aside', { class: 'vignette' }, [el('p', { text: topic.vignette })]));
      lesson.appendChild(el('aside', { class: 'next-step' }, [
        el('h4', { text: 'What would you do next?' }),
        el('ul', {}, topic.next.points.map(function (p) { return el('li', { text: p }); })),
        el('p', { class: 'small review-tag', text: 'Educational pointer, not a protocol: doses and thresholds summarise the guidelines below and await clinician review. Follow your local protocols and the current guideline.' }),
        el('details', {}, [el('summary', { text: 'Sources' }), sourceList(topic.next.sources)])
      ]));

      const quizBox = el('div', { class: 'quiz', 'aria-live': 'polite' });
      lesson.appendChild(quizBox);
      if (io) { io.disconnect(); io.observe(quizBox); }
      showQuizStart(quizBox);
      if (focusIt) { lesson.focus({ preventScroll: true }); lesson.scrollIntoView({ behavior: api.reducedMotion ? 'auto' : 'smooth', block: 'start' }); }
    }
    function closeTopic() {
      topic = null; quiz = null;
      lesson.hidden = true; lesson.textContent = '';
      store.set('lessonTopic', null);
      setTier(tier, false);
      tiles.scrollIntoView({ behavior: api.reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
    }

    function showQuizStart(box) {
      box.textContent = '';
      const sc = best()[topic.id];
      box.appendChild(el('h4', { text: 'Challenge' }));
      box.appendChild(el('p', { class: 'small', text: 'Five questions: diagnoses on fresh synthetic strips, a measurement, and the ideas behind them. ' + (sc ? 'Your best: ' + sc.score + ' / ' + sc.of + ' (kept in this browser).' : '') }));
      box.appendChild(el('button', { class: 'btn go', type: 'button', onclick: function () { startQuiz(box); }, text: 'Start the challenge' }));
    }
    function startQuiz(box) {
      box.textContent = '';
      box.appendChild(el('p', { class: 'small', text: 'Building strips…' }));
      setTimeout(function () {
        quiz = QZ.build(topic.id, rand, 5); qi = 0; score = 0;
        showQuestion(box);
      }, 20);
    }

    function stripCanvas(q) {
      const p = PRE.BY_ID[q.strip.preset];
      const strip = SY.synthesize(Object.assign(JSON.parse(JSON.stringify(p.params)), { seed: q.strip.seed }));
      const canvas = el('canvas', { class: 'quiz-paper', role: 'img' });
      const wrap = el('div', { class: 'paper-scroll quiz-scroll', tabindex: '0', 'aria-label': 'Twelve-lead ECG for this question. Scroll sideways to see all of it.' }, [canvas]);
      drawn = { canvas: canvas, wrap: wrap, strip: strip };
      return wrap;
    }
    function drawPaper() {
      if (!drawn || !drawn.wrap.isConnected) return;
      const lay = PAPER.layout(drawn.strip, 25, 10);
      const w = drawn.wrap.clientWidth || 600;
      const ppm = Math.max(2.8, Math.min(5, (w - 2) / lay.width));
      PAPER.draw(drawn.canvas, drawn.strip, { pxPerMm: ppm, dpr: Math.min(3, window.devicePixelRatio || 1), theme: api.theme(), speed: 25, gain: 10 });
      drawn.canvas.setAttribute('aria-label', 'Twelve-lead ECG at 25 mm/s and 10 mm/mV, with a lead II rhythm strip. The diagnosis is hidden until you answer.');
    }

    function showQuestion(box) {
      const q = quiz[qi];
      answered = false; drawn = null;
      box.textContent = '';
      box.appendChild(el('p', { class: 'quiz-progress', text: 'Question ' + (qi + 1) + ' of ' + quiz.length + ' · score ' + score }));
      box.appendChild(el('h4', { class: 'quiz-q', text: q.prompt }));
      if (q.strip) { box.appendChild(stripCanvas(q)); drawPaper(); }
      const opts = el('div', { class: 'quiz-options', role: 'group', 'aria-label': 'Answers' });
      const fb = el('div', { class: 'quiz-feedback' });
      q.options.forEach(function (o, i) {
        opts.appendChild(el('button', { class: 'quiz-opt', type: 'button', onclick: function () { answer(box, opts, fb, i); }, text: o }));
      });
      box.appendChild(opts);
      box.appendChild(fb);
      const first = opts.querySelector('button');
      if (first && qi > 0) first.focus({ preventScroll: true });
    }

    function answer(box, opts, fb, i) {
      if (answered) return;
      answered = true;
      const q = quiz[qi], g = QZ.grade(q, i);
      if (g.correct) score++;
      Array.prototype.forEach.call(opts.children, function (b, k) {
        b.disabled = true;
        if (k === q.answer) b.classList.add('right');
        else if (k === i) b.classList.add('wrong');
        if (k === i) b.setAttribute('aria-pressed', 'true');
      });
      fb.textContent = '';
      fb.appendChild(el('p', { class: 'verdict ' + (g.correct ? 'ok' : 'no'), text: g.correct ? 'Correct.' : 'Not quite. The answer is: ' + g.answer + '.' }));
      fb.appendChild(el('p', { text: g.why }));
      const f = q.focus;
      fb.appendChild(el('p', { class: 'small', text: 'Why, in the vector: lead ' + f.lead + ', ' + PHASE_WORD[f.phase] + '. ' + (f.note || topic.focus.note) }));
      const last = qi === quiz.length - 1;
      fb.appendChild(el('div', { class: 'row' }, [
        el('button', { class: 'btn', type: 'button', onclick: function () { go(q.strip ? q.strip.preset : topic.presets[0], q.strip ? q.strip.seed : null, f); }, text: 'See why in the vector view' }),
        el('button', { class: 'btn go', type: 'button', onclick: function () { if (last) finish(box); else { qi++; showQuestion(box); } }, text: last ? 'See my score' : 'Next question' })
      ]));
      fb.querySelector('.btn.go').focus({ preventScroll: true });
    }

    function finish(box) {
      const b = best(), prev = b[topic.id];
      const isBest = !prev || score > prev.score;
      if (isBest) { b[topic.id] = { score: score, of: quiz.length }; store.set('topicBest', b); }
      box.textContent = '';
      box.appendChild(el('p', { class: 'quiz-score', text: score + ' / ' + quiz.length }));
      box.appendChild(el('p', { text: (score === quiz.length ? 'Full marks. ' : '') + (isBest ? 'Saved as your best for this topic (in this browser).' : 'Your best is ' + prev.score + ' / ' + prev.of + '.') }));
      box.appendChild(el('div', { class: 'row' }, [
        el('button', { class: 'btn go', type: 'button', onclick: function () { startQuiz(box); }, text: 'New questions' }),
        el('button', { class: 'btn', type: 'button', onclick: closeTopic, text: 'All topics' })
      ]));
      setTier(tier, false);
      box.querySelector('.btn.go').focus({ preventScroll: true });
    }

    let returnTo = null;
    function go(presetId, seed, focus) {
      returnTo = document.activeElement;
      api.study(presetId, seed, focus);
      back.hidden = false;
    }
    function returnToLesson() {
      back.hidden = true;
      const target = lesson.hidden ? tiles : lesson;
      target.scrollIntoView({ behavior: api.reducedMotion ? 'auto' : 'smooth', block: 'start' });
      if (returnTo && returnTo.isConnected) returnTo.focus({ preventScroll: true });
    }
    // Once the challenge is back on screen, the return button is not needed.
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
      if (es[es.length - 1].isIntersecting && !back.hidden) back.hidden = true;
    }, { threshold: 0.15 }) : null;

    setTier(tier, false);
    const last = store.get('lessonTopic', null);
    if (last && TOP.BY_ID[last]) openTopic(last, false);

    return {
      card: card,
      redraw: function () { drawPaper(); },
      openTopic: openTopic
    };
  }

  return { create: create };
});
