/* ui/progress: the "Your progress" card, and the one place progress is
   recorded. Level and XP, the daily streak, cards due for review, three
   practice modes (daily review, a 60-second sprint, mixed practice), badges
   and a mastery map of every topic. Everything is kept through the store
   (key "progress"), so it is saved to and loaded from the progress file with
   the rest. */
Vector.define('ui/progress', ['game/progress', 'game/quiz', 'curriculum/topics', 'model/rhythm', 'ui/runner', 'ui/modes'],
function (PG, QZ, TOP, RH, RN, UM) {
  'use strict';

  const REVIEW_MAX = 10, MIXED_N = 10, SPRINT_S = 60;
  const TRACKS = {
    im: { name: 'Internal medicine', topics: ['stemi', 'potassium', 'af'] },
    medpeds: { name: 'Med/Peds', topics: ['peds-ages', 'peds-variants', 'potassium'] },
    em: { name: 'Emergency medicine', topics: ['mimics', 'arrest', 'tca'] }
  };
  const AVATAR_COLOURS = ['#0b7a4b', '#1463ff', '#b4442a', '#7a3db8', '#a86b00', '#0f7d8c'];

  /* api: { el, store, theme(), go(presetId, seed, focus), reducedMotion, openTopic(id) } */
  function create(api) {
    const el = api.el, store = api.store;
    const rand = RH.rng((Date.now() & 0xffffff) + 31);
    const runner = RN.create({ el: el, theme: api.theme, go: api.go, reducedMotion: api.reducedMotion });
    let active = null;

    function today() { return PG.dayKey(new Date()); }
    function state() { return PG.normalise(store.get('progress', null)); }
    function save(s) { store.set('progress', s); }
    function ctx() { return { topicBest: store.get('topicBest', {}) }; }
    function change(fn) { const s = state(); const r = fn(s); save(s); refresh(); return r; }

    // ---------- recording (used by the lessons, the modes and the calipers) ----------
    function answer(q, correct, mode, ms) {
      return change(function (s) { return PG.answer(s, { topic: q.topic, card: q.card || null, correct: correct, mode: mode, ms: ms }, ctx(), today()); });
    }
    function axisGuess(err) { return change(function (s) { return PG.axisGuess(s, err, ctx(), today()); }); }
    function built(score) { return change(function (s) { return PG.built(s, score, ctx(), today()); }); }
    function finishSet(set) { return change(function (s) { return PG.finishSet(s, set, ctx(), today()); }); }
    function caliper(score) { return change(function (s) { return PG.caliper(s, score, ctx(), today()); }); }
    function seeWhy() { change(function (s) { return PG.seeWhy(s, ctx(), today()); }); }

    // ---------- the card ----------
    const lvlNum = el('span', { class: 'lvl-num' });
    const lvlTitle = el('span', { class: 'lvl-title' });
    const xpFill = el('span', { class: 'xp-fill' });
    const xpBar = el('span', { class: 'xp-bar', role: 'progressbar', 'aria-label': 'XP toward the next level', 'aria-valuemin': '0' }, [xpFill]);
    const xpText = el('span', { class: 'small xp-text' });
    const streakNum = el('span', { class: 'stat-num' });
    const streakText = el('span', { class: 'stat-label' });
    const dueNum = el('span', { class: 'stat-num' });
    const dueText = el('span', { class: 'stat-label' });

    // ---------- profile ----------
    function profile() { const p = store.get('profile', null); return p && typeof p === 'object' ? p : {}; }
    const avatar = el('span', { class: 'avatar', 'aria-hidden': 'true' });
    const who = el('span', { class: 'who' });
    const recs = el('p', { class: 'small recs' });
    const pf = { name: null, track: null, pgy: null, colour: null };
    pf.name = el('input', { type: 'text', id: 'pf-name', maxlength: 40, autocomplete: 'nickname', oninput: saveProfile });
    pf.track = el('select', { id: 'pf-track', onchange: saveProfile }, [el('option', { value: '', text: 'Choose…' })].concat(Object.keys(TRACKS).map(function (k) { return el('option', { value: k, text: TRACKS[k].name }); })));
    pf.pgy = el('select', { id: 'pf-pgy', onchange: saveProfile }, [el('option', { value: '', text: '—' })].concat([1, 2, 3, 4, 5].map(function (n) { return el('option', { value: String(n), text: 'PGY-' + n }); })).concat([el('option', { value: 'other', text: 'Other' })]));
    const colourRow = el('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Avatar colour' }, AVATAR_COLOURS.map(function (c, n) {
      return el('button', { class: 'swatch', type: 'button', role: 'radio', 'aria-label': 'Colour ' + (n + 1), 'data-colour': c, style: 'background:' + c, onclick: function () { const p = profile(); p.colour = c; store.set('profile', p); showProfile(); } });
    }));
    const profileForm = el('details', { class: 'profile-edit' }, [
      el('summary', { text: 'Edit profile' }),
      el('div', { class: 'profile-grid' }, [
        el('div', { class: 'field' }, [el('label', { for: 'pf-name', text: 'Name or nickname' }), pf.name]),
        el('div', { class: 'field' }, [el('label', { for: 'pf-track', text: 'Track' }), pf.track]),
        el('div', { class: 'field' }, [el('label', { for: 'pf-pgy', text: 'Year' }), pf.pgy]),
        el('div', { class: 'field' }, [el('span', { class: 'label', text: 'Avatar colour' }), colourRow])
      ]),
      el('p', { class: 'small', text: 'Kept in this browser only, never sent anywhere. Your track picks three topics to start with.' })
    ]);
    function saveProfile() {
      const p = profile();
      p.name = pf.name.value.trim().slice(0, 40); p.track = pf.track.value; p.pgy = pf.pgy.value;
      store.set('profile', p); showProfile(true);
    }
    function showProfile(fromForm) {
      const p = profile();
      const colour = AVATAR_COLOURS.indexOf(p.colour) >= 0 ? p.colour : AVATAR_COLOURS[0];
      avatar.textContent = (p.name || '?').trim().charAt(0).toUpperCase() || '?';
      avatar.style.background = colour;
      who.textContent = (p.name || 'Your profile') + (p.track && TRACKS[p.track] ? ' · ' + TRACKS[p.track].name : '') + (p.pgy ? ' · ' + (p.pgy === 'other' ? 'other' : 'PGY-' + p.pgy) : '');
      Array.prototype.forEach.call(colourRow.children, function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-colour') === colour)); });
      if (!fromForm) { pf.name.value = p.name || ''; pf.track.value = p.track || ''; pf.pgy.value = p.pgy || ''; }
      recs.textContent = '';
      const tr = TRACKS[p.track];
      if (tr) {
        recs.appendChild(document.createTextNode('Suggested for ' + tr.name + ': '));
        tr.topics.forEach(function (id, n) {
          const t = TOP.BY_ID[id]; if (!t) return;
          if (n) recs.appendChild(document.createTextNode(', '));
          recs.appendChild(el('button', { class: 'link-btn', type: 'button', text: t.title, onclick: function () { api.openTopic(id); } }));
        });
      } else recs.textContent = 'Choose your track under Edit profile for three topics to start with.';
    }

    const modeBtns = {};
    function modeTile(id, title, text, fn) {
      const sub = el('span', { class: 'mode-sub', text: text });
      modeBtns[id] = { btn: el('button', { class: 'mode-tile', type: 'button', onclick: fn }, [el('span', { class: 'mode-title', text: title }), sub]), sub: sub };
      return modeBtns[id].btn;
    }
    const modes = el('div', { class: 'mode-grid' }, [
      modeTile('review', 'Daily review', '', startReview),
      modeTile('sprint', 'Diagnosis sprint', SPRINT_S + ' seconds: name the finding on as many strips as you can.', startSprint),
      modeTile('mixed', 'Mixed practice', MIXED_N + ' questions from every tier; weaker topics come up more often.', startMixed)
    ]);
    const box = el('div', { class: 'quiz practice', 'aria-live': 'polite', hidden: true });
    const gameModes = UM.create({
      el: el, runner: runner, box: box, theme: api.theme, rand: rand, reducedMotion: api.reducedMotion,
      begin: function (l, f) { begin(l, f); }, closeBox: function () { closeBox(); }, stop: function () { if (active) active.stop(); active = null; },
      answer: answer, finishSet: finishSet, axisGuess: axisGuess, built: built, state: state, today: today,
      presetFor: function (q) { return presetFor(q); }
    });
    gameModes.tiles.forEach(function (t) { modes.appendChild(modeTile(t.id, t.title, t.text, t.start)); });
    const badgeGrid = el('ul', { class: 'badge-grid' });
    const badgeSum = el('summary');
    const mapWrap = el('div', { class: 'mastery' });

    const card = el('section', { class: 'card progress-card', 'aria-labelledby': 'progress-title' }, [
      el('div', { class: 'learn-head' }, [
        el('h2', { id: 'progress-title', text: 'Your progress' }),
        el('p', { class: 'small', text: 'XP, a daily streak and spaced review: cards you miss come back tomorrow, cards you know come back later. Kept in this browser only; save it to a file at the foot of the page.' })
      ]),
      el('div', { class: 'profile' }, [avatar, el('div', { class: 'profile-meta' }, [who, recs])]),
      profileForm,
      el('div', { class: 'stats' }, [
        el('div', { class: 'stat level' }, [lvlNum, el('span', { class: 'lvl-meta' }, [lvlTitle, xpBar, xpText])]),
        el('div', { class: 'stat' }, [streakNum, streakText]),
        el('div', { class: 'stat' }, [dueNum, dueText])
      ]),
      el('h3', { class: 'sub-head', text: 'Practice' }),
      modes, box,
      el('h3', { class: 'sub-head', text: 'Mastery map' }),
      el('p', { class: 'small', text: 'Each topic from your last ten answers and how well its review cards are spaced. Choose one to open its lesson.' }),
      mapWrap,
      el('p', { class: 'm-legend', 'aria-hidden': 'true' }, ['Not started', 'Learning', 'Practising', 'Strong', 'Mastered'].map(function (t, n) { return el('span', { class: 'm' + n, text: t }); })),
      el('details', { class: 'badges' }, [badgeSum, badgeGrid])
    ]);

    function refresh() {
      const s = state(), t = today(), L = PG.levelFor(s.xp);
      lvlNum.textContent = String(L.level);
      lvlNum.setAttribute('aria-label', 'Level ' + L.level);
      lvlTitle.textContent = 'Level ' + L.level + ' · ' + L.title;
      xpFill.style.width = Math.round(100 * L.into / L.need) + '%';
      xpBar.setAttribute('aria-valuemax', String(L.need));
      xpBar.setAttribute('aria-valuenow', String(L.into));
      xpText.textContent = s.xp + ' XP · ' + (L.next - s.xp) + ' to level ' + (L.level + 1);
      const st = PG.currentStreak(s, t);
      streakNum.textContent = String(st);
      streakText.textContent = (st === 1 ? 'day' : 'days') + ' in a row' + (s.days.last === t ? ' (today done)' : st ? ' (practise today to keep it)' : '') + (s.days.best > st ? ' · best ' + s.days.best : '') + (st ? (PG.freezeAvailable(s, t) ? ' · freeze ready' : ' · freeze used') : '');
      streakText.title = 'One streak freeze a week: a single missed day does not break the streak.';
      const due = PG.dueCards(s, t).length;
      dueNum.textContent = String(due);
      dueText.textContent = (due === 1 ? 'card' : 'cards') + ' due for review';
      if (modeBtns.daily) modeBtns.daily.sub.textContent = gameModes.dailySub();
      modeBtns.review.sub.textContent = due ? 'Up to ' + REVIEW_MAX + ' of your ' + due + ' due cards, oldest first.' : Object.keys(s.cards).length ? 'Nothing due today. Cards come back when they are due.' : 'Cards join your review once you answer them anywhere.';

      // Badges
      const got = PG.BADGES.filter(function (b) { return s.badges[b.id]; }).length;
      badgeSum.textContent = 'Badges · ' + got + ' of ' + PG.BADGES.length;
      badgeGrid.textContent = '';
      PG.BADGES.forEach(function (b) {
        const on = s.badges[b.id];
        badgeGrid.appendChild(el('li', { class: 'badge' + (on ? ' on' : '') }, [
          el('span', { class: 'badge-icon', 'aria-hidden': 'true', text: on ? '★' : '☆' }),
          el('span', { class: 'badge-title', text: b.title }),
          el('span', { class: 'badge-text', text: b.text + (on ? ' Earned ' + on + '.' : '') })
        ]));
      });

      // Mastery map
      mapWrap.textContent = '';
      TOP.TIERS.forEach(function (tier) {
        const cells = TOP.LIST.filter(function (x) { return x.tier === tier.n; }).map(function (x) {
          const v = PG.mastery(s, x.id, QZ.cardsFor(x.id));
          const tried = !!(s.topics[x.id] && s.topics[x.id].hist.length);
          const band = PG.masteryBand(v, tried);
          return el('button', { class: 'm-cell m' + band.n, type: 'button', title: band.label, 'aria-label': x.title + ': ' + band.label + (tried ? ', ' + v + ' of 100' : '') + '. Open the lesson.',
            onclick: function () { api.openTopic(x.id); } }, [
            el('span', { class: 'm-name', text: x.title }),
            el('span', { class: 'm-val', text: tried ? v + '%' : '—' })
          ]);
        });
        mapWrap.appendChild(el('div', { class: 'm-tier' }, [el('p', { class: 'm-tier-name', text: 'Tier ' + tier.n + ' · ' + tier.title }), el('div', { class: 'm-grid' }, cells)]));
      });
    }

    // ---------- modes ----------
    function begin(label, fn) {
      if (active) active.stop();
      box.hidden = false;
      box.textContent = '';
      box.appendChild(el('p', { class: 'small', text: 'Building strips…' }));
      box.scrollIntoView({ behavior: api.reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
      setTimeout(function () { active = fn(); }, 20);
    }
    function closeBox() { if (active) active.stop(); active = null; box.hidden = true; box.textContent = ''; modes.querySelector('button').focus({ preventScroll: true }); }
    function again(fn) { return { text: 'Go again', go: true, onclick: fn }; }
    const closeAct = { text: 'Close', onclick: closeBox };
    function presetFor(q) { const t = TOP.BY_ID[q.topic]; return t ? t.presets[0] : 'normal'; }

    function startReview() {
      const ids = PG.dueCards(state(), today(), REVIEW_MAX);
      if (!ids.length) {
        box.hidden = false; box.textContent = '';
        box.appendChild(el('p', { text: Object.keys(state().cards).length ? 'Nothing is due today. Try a sprint or mixed practice, or come back tomorrow.' : 'No cards yet. Every question you answer, in a lesson, a sprint or mixed practice, becomes a review card.' }));
        box.appendChild(el('div', { class: 'row' }, [el('button', { class: 'btn go', type: 'button', onclick: startMixed, text: 'Mixed practice' }), el('button', { class: 'btn', type: 'button', onclick: closeBox, text: 'Close' })]));
        box.querySelector('.btn.go').focus({ preventScroll: true });
        return;
      }
      begin('Daily review', function () {
        const qs = [];
        ids.forEach(function (id) { const q = QZ.question(id, rand); if (q) qs.push(q); });
        return runner.run(box, {
          label: 'Daily review', total: qs.length, focusFirst: true, presetFor: presetFor,
          next: function (i) { return qs[i] || null; },
          onAnswer: function (q, ok, ms) { return answer(q, ok, 'review', ms); },
          onFinish: function (res) {
            const left = PG.dueCards(state(), today()).length;
            return { note: 'Right answers come back in a few days, then weeks; misses come back tomorrow. ' + (left ? left + ' still due.' : 'Nothing else due today.') };
          },
          actions: [again(startReview), closeAct]
        });
      });
    }
    function startSprint() {
      begin('Sprint', function () {
        const qs = [];
        return runner.run(box, {
          label: 'Sprint', total: null, timeLimit: SPRINT_S, focusFirst: true, reviewAll: true, presetFor: presetFor,
          next: function (i) { if (!qs[i]) qs[i] = QZ.sprintQuestion(rand); return qs[i]; },
          onAnswer: function (q, ok, ms) { return answer(q, ok, 'sprint', ms); },
          onFinish: function (res) {
            const right = res.filter(function (r) { return r.correct; }).length;
            const before = state().counts.sprintBest;
            const reward = finishSet({ mode: 'sprint', score: right, of: res.length });
            return { reward: reward, note: right > before ? 'A new best sprint.' : 'Your best sprint: ' + before + ' right.' };
          },
          actions: [again(startSprint), closeAct]
        });
      });
    }
    function startMixed() {
      begin('Mixed practice', function () {
        const s = state();
        const weight = function (id) { return 1 + (100 - PG.mastery(s, id, QZ.cardsFor(id))) / 25; };
        const qs = [];
        return runner.run(box, {
          label: 'Mixed practice', total: MIXED_N, focusFirst: true, presetFor: presetFor,
          next: function (i) { if (!qs[i]) qs[i] = QZ.mixedQuestion(rand, weight); return qs[i]; },
          onAnswer: function (q, ok, ms) { return answer(q, ok, 'mixed', ms); },
          actions: [again(startMixed), closeAct]
        });
      });
    }

    showProfile();
    refresh();
    return {
      card: card, refresh: function () { showProfile(); refresh(); }, redraw: function () { runner.redraw(); gameModes.redraw(); },
      answer: answer, finishSet: finishSet, caliper: caliper, seeWhy: seeWhy, rewardView: runner.rewardView
    };
  }

  return { create: create };
});
