/* ui/curriculum: the Lessons card. Tier tabs, a tile per topic, the lesson
   (teaching text, criteria with their sources, an invented case, "What would
   you do next?") and its challenge, asked by ui/runner. Answers count toward
   XP, the streak and spaced review through ui/progress. */
Vector.define('ui/curriculum', ['curriculum/topics', 'curriculum/presets', 'criteria', 'game/quiz', 'model/rhythm', 'ui/runner'],
function (TOP, PRE, CR, QZ, RH, RN) {
  'use strict';

  const PHASE_WORD = { p: 'P wave', qrs: 'QRS', st: 'ST segment', t: 'T wave' };

  /* api: { el, store, theme() -> 'modern'|'terminal', go(presetId, seed, focus, backLabel), progress, reducedMotion } */
  function create(api) {
    const el = api.el, store = api.store;
    const rand = RH.rng((Date.now() & 0xffffff) + 7);
    let tier = store.get('lessonTier', 1);
    let topic = null;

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

    const card = el('section', { class: 'card learn', 'aria-labelledby': 'learn-title' }, [
      el('div', { class: 'learn-head' }, [
        el('h2', { id: 'learn-title', text: 'Lessons' }),
        el('p', { class: 'small', text: 'Five tiers: foundations, rhythms, conduction, ischaemia, and everything else from potassium to Brugada. Each topic teaches, shows the strips, gives a short challenge, and points to what you would do next. Every tracing is synthetic and every case is invented.' })
      ]),
      tabRow, blurb, tiles, lesson
    ]);
    const runner = RN.create({ el: el, theme: api.theme, go: api.go, reducedMotion: api.reducedMotion });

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
      showQuizStart(quizBox);
      if (focusIt) { lesson.focus({ preventScroll: true }); lesson.scrollIntoView({ behavior: api.reducedMotion ? 'auto' : 'smooth', block: 'start' }); }
    }
    function closeTopic() {
      topic = null;
      lesson.hidden = true; lesson.textContent = '';
      store.set('lessonTopic', null);
      setTier(tier, false);
      tiles.scrollIntoView({ behavior: api.reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
    }

    function showQuizStart(box) {
      box.textContent = '';
      const sc = best()[topic.id];
      box.appendChild(el('h4', { text: 'Challenge' }));
      box.appendChild(el('p', { class: 'small', text: 'Five questions: diagnoses on fresh synthetic strips, a measurement, and the ideas behind them. 10 XP for each right answer, 25 more for full marks. ' + (sc ? 'Your best: ' + sc.score + ' / ' + sc.of + ' (kept in this browser).' : '') }));
      box.appendChild(el('button', { class: 'btn go', type: 'button', onclick: function () { startQuiz(box); }, text: 'Start the challenge' }));
    }
    function startQuiz(box) {
      box.textContent = '';
      box.appendChild(el('p', { class: 'small', text: 'Building strips…' }));
      setTimeout(function () {
        const t = topic, quiz = QZ.build(t.id, rand, 5);
        runner.run(box, {
          label: 'Challenge', total: quiz.length,
          next: function (i) { return quiz[i] || null; },
          presetFor: function () { return t.presets[0]; },
          onAnswer: function (q, ok, ms) { return api.progress ? api.progress.answer(q, ok, 'lesson', ms) : null; },
          onFinish: function (res) {
            const score = res.filter(function (r) { return r.correct; }).length;
            const b = best(), prev = b[t.id];
            const isBest = !prev || score > prev.score;
            if (isBest) { b[t.id] = { score: score, of: quiz.length }; store.set('topicBest', b); }
            const reward = api.progress ? api.progress.finishSet({ mode: 'lesson', score: score, of: quiz.length }) : null;
            setTier(tier, false);
            return { reward: reward, note: (score === quiz.length ? 'Full marks. ' : '') + (isBest ? 'Saved as your best for this topic (in this browser).' : 'Your best is ' + prev.score + ' / ' + prev.of + '.') };
          },
          actions: [
            { text: 'New questions', go: true, onclick: function () { startQuiz(box); } },
            { text: 'All topics', onclick: closeTopic }
          ]
        });
      }, 20);
    }

    function go(presetId, seed, focus) { api.go(presetId, seed, focus, 'Back to the lesson'); }

    setTier(tier, false);
    const last = store.get('lessonTopic', null);
    if (last && TOP.BY_ID[last]) openTopic(last, false);

    return {
      card: card,
      redraw: function () { runner.redraw(); },
      refresh: function () { setTier(tier, false); },
      openTopic: openTopic
    };
  }

  return { create: create };
});
