/* game/progress: XP, levels, daily streaks, spaced repetition, badges and
   mastery. Pure functions on a plain state object, so they can be tested and
   saved through storage/store (key "progress") and exported with everything
   else. Dates are the person's local calendar days as "YYYY-MM-DD".

   Spaced repetition is SM-2 (Wozniak 1990, the SuperMemo 2 algorithm): each
   card keeps an ease factor (at least 1.3), a repetition count and an
   interval in days; a right answer is graded 4, a wrong one 2, so a miss
   sends the card back to tomorrow. */
Vector.define('game/progress', ['curriculum/topics'], function (TOP) {
  'use strict';

  const XP = { right: 10, tried: 2, perfect: 25, streakDay: 10, caliperPer: 10 };
  const Q_RIGHT = 4, Q_WRONG = 2;

  function blank() {
    return { v: 1, xp: 0, days: { last: null, streak: 0, best: 0 }, cards: {}, topics: {}, badges: {},
      counts: { answers: 0, right: 0, seeWhy: 0, reviews: 0, perfect: 0, sprintBest: 0, caliperBest: 0 } };
  }
  function normalise(s) {
    const b = blank();
    if (!s || typeof s !== 'object' || s.v !== 1) return b;
    ['days', 'counts'].forEach(function (k) { s[k] = Object.assign({}, b[k], s[k] || {}); });
    ['cards', 'topics', 'badges'].forEach(function (k) { if (!s[k] || typeof s[k] !== 'object') s[k] = {}; });
    if (!(s.xp >= 0)) s.xp = 0;
    return s;
  }

  // ---------- dates ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function dayNum(key) { const p = key.split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5); }
  function addDays(key, n) { const d = new Date((dayNum(key) + n) * 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function daysBetween(a, b) { return dayNum(b) - dayNum(a); }

  // ---------- levels ----------
  // Reaching level L+1 takes 50·L·(L+1) XP in all: 100, 300, 600, 1000 ...
  function xpForLevel(level) { return 50 * (level - 1) * level; }
  const TITLES = [[1, 'Student'], [3, 'Intern'], [5, 'Resident'], [8, 'Senior resident'], [12, 'Fellow'], [16, 'Attending'], [20, 'Electrophysiologist']];
  function levelFor(xp) {
    let L = 1;
    while (xpForLevel(L + 1) <= xp) L++;
    const floor = xpForLevel(L), next = xpForLevel(L + 1);
    let title = TITLES[0][1];
    TITLES.forEach(function (t) { if (L >= t[0]) title = t[1]; });
    return { level: L, title: title, floor: floor, next: next, into: xp - floor, need: next - floor };
  }

  // ---------- streak ----------
  function touchDay(s, today) {
    const d = s.days;
    if (d.last === today) return { streak: d.streak, extended: false };
    d.streak = d.last && daysBetween(d.last, today) === 1 ? d.streak + 1 : 1;
    d.last = today;
    d.best = Math.max(d.best, d.streak);
    return { streak: d.streak, extended: true };
  }
  // The streak shown today: it only breaks once a whole day has been missed.
  function currentStreak(s, today) {
    const d = s.days;
    if (!d.last) return 0;
    const gap = daysBetween(d.last, today);
    return gap <= 1 ? d.streak : 0;
  }

  // ---------- SM-2 ----------
  function sm2(card, q, today) {
    const c = Object.assign({ ef: 2.5, n: 0, iv: 0, due: today, lapses: 0, seen: 0, right: 0 }, card || {});
    c.seen++;
    if (q >= 3) {
      c.right++;
      c.iv = c.n === 0 ? 1 : c.n === 1 ? 6 : Math.round(c.iv * c.ef);
      c.n++;
    } else {
      if (c.n > 0) c.lapses++;
      c.n = 0; c.iv = 1;
    }
    c.ef = Math.max(1.3, c.ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
    c.ef = Math.round(c.ef * 1000) / 1000;
    c.due = addDays(today, c.iv);
    c.last = today;
    return c;
  }
  function dueCards(s, today, limit) {
    return Object.keys(s.cards).filter(function (id) { return s.cards[id].due <= today; })
      .sort(function (a, b) { const x = s.cards[a], y = s.cards[b]; return x.due < y.due ? -1 : x.due > y.due ? 1 : x.ef - y.ef; })
      .slice(0, limit || 1e9);
  }
  function topicOfCard(id) { return id.split(':')[1]; }

  // ---------- mastery ----------
  /* 0-100 per topic: 70 from the last ten answers (you need at least five
     for full credit) and 30 from how well its cards are spaced (an interval
     of three weeks or more counts as known). */
  function mastery(s, topicId, cardIds) {
    const h = (s.topics[topicId] && s.topics[topicId].hist) || [];
    const recent = h.slice(-10);
    const right = recent.reduce(function (a, x) { return a + x; }, 0);
    const acc = recent.length ? right / Math.max(5, recent.length) : 0;
    const ids = cardIds && cardIds.length ? cardIds : Object.keys(s.cards).filter(function (id) { return topicOfCard(id) === topicId; });
    const known = ids.length ? ids.reduce(function (a, id) { const c = s.cards[id]; return a + (c ? Math.min(1, c.iv / 21) * (c.n > 0 ? 1 : 0) : 0); }, 0) / ids.length : 0;
    return Math.round(70 * acc + 30 * known);
  }
  function masteryBand(v, tried) {
    if (!tried) return { n: 0, label: 'Not started' };
    if (v >= 90) return { n: 4, label: 'Mastered' };
    if (v >= 70) return { n: 3, label: 'Strong' };
    if (v >= 40) return { n: 2, label: 'Practising' };
    return { n: 1, label: 'Learning' };
  }

  // ---------- badges ----------
  function tierDone(n, ctx) {
    const best = ctx.topicBest || {};
    return TOP.LIST.filter(function (t) { return t.tier === n; }).every(function (t) { const b = best[t.id]; return b && b.score >= 4; });
  }
  const BADGES = [
    { id: 'first', title: 'First beat', text: 'Answer your first question.', test: function (s) { return s.counts.answers >= 1; } },
    { id: 'perfect', title: 'Clean sweep', text: 'Score full marks in a topic challenge.', test: function (s) { return s.counts.perfect >= 1; } },
    { id: 'streak3', title: 'Three in a row', text: 'Practise on three days running.', test: function (s) { return s.days.best >= 3; } },
    { id: 'streak7', title: 'A week of rhythm', text: 'Practise seven days running.', test: function (s) { return s.days.best >= 7; } },
    { id: 'streak30', title: 'Sinus rhythm', text: 'Practise thirty days running.', test: function (s) { return s.days.best >= 30; } },
    { id: 'tier1', title: 'Foundations', text: 'Score at least 4 of 5 on every Tier 1 topic.', test: function (s, c) { return tierDone(1, c); } },
    { id: 'tier2', title: 'Rhythm reader', text: 'Score at least 4 of 5 on every Tier 2 topic.', test: function (s, c) { return tierDone(2, c); } },
    { id: 'tier3', title: 'Conduction expert', text: 'Score at least 4 of 5 on every Tier 3 topic.', test: function (s, c) { return tierDone(3, c); } },
    { id: 'tier4', title: 'Occlusion hunter', text: 'Score at least 4 of 5 on every Tier 4 topic.', test: function (s, c) { return tierDone(4, c); } },
    { id: 'tier5', title: 'Wide differential', text: 'Score at least 4 of 5 on every Tier 5 topic.', test: function (s, c) { return tierDone(5, c); } },
    { id: 'sprint10', title: 'Quick read', text: 'Get 10 right in one 60-second sprint.', test: function (s) { return s.counts.sprintBest >= 10; } },
    { id: 'caliper90', title: 'Steady hands', text: 'Score 90 or more in a caliper challenge.', test: function (s) { return s.counts.caliperBest >= 90; } },
    { id: 'curious', title: 'Asks why', text: 'Open "See why in the vector view" 10 times.', test: function (s) { return s.counts.seeWhy >= 10; } },
    { id: 'reviewer', title: 'Spaced out', text: 'Answer 20 review cards.', test: function (s) { return s.counts.reviews >= 20; } },
    { id: 'code', title: 'Code ready', text: 'Full marks on the cardiac arrest rhythms topic.', test: function (s, c) { const b = (c.topicBest || {}).arrest; return !!b && b.score === b.of; } }
  ];
  function checkBadges(s, ctx, today) {
    const got = [];
    BADGES.forEach(function (b) {
      if (!s.badges[b.id] && b.test(s, ctx || {})) { s.badges[b.id] = today; got.push(b); }
    });
    return got;
  }

  // ---------- events ----------
  function gain(s, xp, ctx, today, before) {
    s.xp += xp;
    const L0 = levelFor(before).level, L1 = levelFor(s.xp).level;
    return { xp: xp, total: s.xp, levelUp: L1 > L0 ? levelFor(s.xp) : null, badges: checkBadges(s, ctx, today) };
  }

  /* One answer. ev: { topic, card (or null), correct, mode: 'lesson'|'review'|'sprint'|'mixed' } */
  function answer(s, ev, ctx, today) {
    const before = s.xp;
    let xp = ev.correct ? XP.right : XP.tried;
    const day = touchDay(s, today);
    if (day.extended && day.streak >= 2) xp += XP.streakDay;
    s.counts.answers++;
    if (ev.correct) s.counts.right++;
    if (ev.mode === 'review') s.counts.reviews++;
    if (ev.topic) {
      const t = s.topics[ev.topic] || (s.topics[ev.topic] = { hist: [] });
      t.hist.push(ev.correct ? 1 : 0);
      if (t.hist.length > 20) t.hist = t.hist.slice(-20);
    }
    if (ev.card) s.cards[ev.card] = sm2(s.cards[ev.card], ev.correct ? Q_RIGHT : Q_WRONG, today);
    const r = gain(s, xp, ctx, today, before);
    r.streak = day.extended && day.streak >= 2 ? day.streak : 0;
    return r;
  }
  /* A finished set. set: { mode, score, of } */
  function finishSet(s, set, ctx, today) {
    const before = s.xp;
    let xp = 0;
    if (set.mode === 'lesson' && set.of >= 5 && set.score === set.of) { s.counts.perfect++; xp += XP.perfect; }
    if (set.mode === 'sprint') s.counts.sprintBest = Math.max(s.counts.sprintBest, set.score);
    return gain(s, xp, ctx, today, before);
  }
  function caliper(s, score, ctx, today) {
    const before = s.xp;
    touchDay(s, today);
    s.counts.caliperBest = Math.max(s.counts.caliperBest, score);
    return gain(s, Math.round(score / XP.caliperPer), ctx, today, before);
  }
  function seeWhy(s, ctx, today) {
    s.counts.seeWhy++;
    return gain(s, 0, ctx, today, s.xp);
  }

  return {
    XP: XP, BADGES: BADGES, blank: blank, normalise: normalise,
    dayKey: dayKey, addDays: addDays, daysBetween: daysBetween,
    levelFor: levelFor, xpForLevel: xpForLevel, touchDay: touchDay, currentStreak: currentStreak,
    sm2: sm2, dueCards: dueCards, topicOfCard: topicOfCard, mastery: mastery, masteryBand: masteryBand,
    checkBadges: checkBadges, answer: answer, finishSet: finishSet, caliper: caliper, seeWhy: seeWhy
  };
});
