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

  /* XP: 10 for a right answer, plus 2 for each tier above the first (harder
     material is worth more) and 3 for a quick answer (under 8 seconds); 2 for
     a wrong one. Strip of the day pays a bonus, and more for a correct
     systematic read before the diagnosis. */
  const XP = { right: 10, tried: 2, perfect: 25, streakDay: 10, caliperPer: 10, perTier: 2, quick: 3, quickMs: 8000,
    daily: 20, readBonus: 15, build: 30, code: 25, axisHit: 5 };
  const Q_RIGHT = 4, Q_WRONG = 2;

  function blank() {
    return { v: 1, xp: 0, days: { last: null, streak: 0, best: 0 }, cards: {}, topics: {}, badges: {},
      counts: { answers: 0, right: 0, seeWhy: 0, reviews: 0, perfect: 0, sprintBest: 0, caliperBest: 0,
        axis15: 0, mimicRight: 0, codesClean: 0, builds: 0, dailyDone: 0, cleanReads: 0, speedBest: 0 },
      daily: { last: null } };
  }
  function normalise(s) {
    const b = blank();
    if (!s || typeof s !== 'object' || s.v !== 1) return b;
    ['days', 'counts', 'daily'].forEach(function (k) { s[k] = Object.assign({}, b[k], s[k] || {}); });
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
  const TITLES = [[1, 'Intern'], [4, 'Senior resident'], [8, 'Chief resident'], [13, 'Attending'], [20, 'Electrophysiologist']];
  function levelFor(xp) {
    let L = 1;
    while (xpForLevel(L + 1) <= xp) L++;
    const floor = xpForLevel(L), next = xpForLevel(L + 1);
    let title = TITLES[0][1];
    TITLES.forEach(function (t) { if (L >= t[0]) title = t[1]; });
    return { level: L, title: title, floor: floor, next: next, into: xp - floor, need: next - floor };
  }

  // ---------- streak ----------
  /* One streak freeze a week: a single missed day is forgiven if no freeze
     was used in the seven days before it. */
  function freezeReady(s, missedDay) {
    const f = s.days.freeze;
    return !f || daysBetween(f, missedDay) >= 7;
  }
  function touchDay(s, today) {
    const d = s.days;
    if (d.last === today) return { streak: d.streak, extended: false };
    const gap = d.last ? daysBetween(d.last, today) : null;
    let froze = false;
    if (gap === 1) d.streak++;
    else if (gap === 2 && d.streak > 0 && freezeReady(s, addDays(d.last, 1))) { d.streak++; d.freeze = addDays(d.last, 1); froze = true; }
    else d.streak = 1;
    d.last = today;
    d.best = Math.max(d.best, d.streak);
    return { streak: d.streak, extended: true, froze: froze };
  }
  // The streak shown today: it breaks once a whole day is missed, unless the weekly freeze covers it.
  function currentStreak(s, today) {
    const d = s.days;
    if (!d.last) return 0;
    const gap = daysBetween(d.last, today);
    if (gap <= 1) return d.streak;
    if (gap === 2 && freezeReady(s, addDays(d.last, 1))) return d.streak;
    return 0;
  }
  // Is the weekly freeze available today (for the progress card)?
  function freezeAvailable(s, today) { return freezeReady(s, today); }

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
    { id: 'code', title: 'Code ready', text: 'Full marks on the cardiac arrest rhythms topic.', test: function (s, c) { const b = (c.topicBest || {}).arrest; return !!b && b.score === b.of; } },
    { id: 'axis15', title: 'True north', text: 'Name the axis within 15 degrees ten times in the axis drill.', test: function (s) { return s.counts.axis15 >= 10; } },
    { id: 'mimic', title: 'Mimic hunter', text: 'Tell occlusion from mimic right 25 times in Mimic hunt.', test: function (s) { return s.counts.mimicRight >= 25; } },
    { id: 'codeblue', title: 'Runs a clean code', text: 'Finish a Code Blue scenario with every step right.', test: function (s) { return s.counts.codesClean >= 1; } },
    { id: 'builder', title: 'Strip builder', text: 'Match five target strips in Build-a-strip.', test: function (s) { return s.counts.builds >= 5; } },
    { id: 'systematic', title: 'Systematic', text: 'Make a correct systematic read before the diagnosis on 7 strips of the day.', test: function (s) { return s.counts.cleanReads >= 7; } },
    { id: 'monitor', title: 'Telemetry pro', text: 'Get 12 right in one 60-second speed read of monitor strips.', test: function (s) { return s.counts.speedBest >= 12; } }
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

  // XP for one answer: harder tiers and quick answers earn more.
  function answerXp(ev) {
    if (!ev.correct) return XP.tried;
    const t = ev.topic && TOP.BY_ID[ev.topic] ? TOP.BY_ID[ev.topic].tier : 1;
    return XP.right + XP.perTier * (t - 1) + (ev.ms != null && ev.ms < XP.quickMs ? XP.quick : 0);
  }
  /* One answer. ev: { topic, card (or null), correct, mode: 'lesson'|'review'|'sprint'|'mixed'|..., ms } */
  function answer(s, ev, ctx, today) {
    const before = s.xp;
    let xp = answerXp(ev);
    if (ev.mode === 'mimic' && ev.correct) s.counts.mimicRight++;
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
    if (set.mode === 'speed') s.counts.speedBest = Math.max(s.counts.speedBest, set.score);
    if (set.mode === 'code' && set.of > 0) { if (set.score === set.of) { s.counts.codesClean++; xp += XP.code; } }
    if (set.mode === 'daily' && s.daily.last !== today) {
      s.daily.last = today; s.counts.dailyDone++;
      if (set.dxRight) xp += XP.daily;
      if (set.readRight) { s.counts.cleanReads++; xp += XP.readBonus; }
    }
    return gain(s, xp, ctx, today, before);
  }
  /* The axis drill: an estimate within 15 degrees counts toward the badge. */
  function axisGuess(s, errDeg, ctx, today) {
    const before = s.xp;
    touchDay(s, today);
    const hit = Math.abs(errDeg) <= 15;
    if (hit) s.counts.axis15++;
    const r = gain(s, hit ? XP.axisHit + (Math.abs(errDeg) <= 5 ? XP.axisHit : 0) : 1, ctx, today, before);
    r.hit = hit;
    return r;
  }
  /* Build-a-strip: score 0-100 from how close each measured number came. */
  function built(s, score, ctx, today) {
    const before = s.xp;
    touchDay(s, today);
    if (score >= 80) s.counts.builds++;
    return gain(s, Math.round(XP.build * score / 100), ctx, today, before);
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
    checkBadges: checkBadges, answer: answer, answerXp: answerXp, finishSet: finishSet, caliper: caliper, seeWhy: seeWhy,
    axisGuess: axisGuess, built: built, freezeAvailable: freezeAvailable, TITLES: TITLES
  };
});
