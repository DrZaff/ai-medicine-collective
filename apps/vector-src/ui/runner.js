/* ui/runner: asks a run of questions in a box, one at a time. Used by the
   lesson challenges and by the practice modes (daily review, sprint, mixed).
   Strip questions draw their own 12-lead. Every answer shows the verdict,
   the reason and where to look, with "See why in the vector view", which
   loads that strip into the main viewer paused on the moment that explains
   it. Keys 1 to 4 pick an answer.

   Also here: the floating "Back to where you were" button that "See why"
   leaves behind, shared by every card that uses the runner. */
Vector.define('ui/runner', ['curriculum/presets', 'model/synth', 'ecgpaper/paper', 'ecgpaper/monitor'], function (PRE, SY, PAPER, MON) {
  'use strict';

  const PHASE_WORD = { p: 'P wave', qrs: 'QRS', st: 'ST segment', t: 'T wave' };

  /* The "See why" link and the button that brings you back. */
  function studyLink(el, study, reducedMotion, onUse) {
    const back = el('button', { class: 'btn return-lesson', type: 'button', hidden: true, text: '‹ Back to the question' });
    document.body.appendChild(back);
    let returnTo = null, home = null;
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
      if (es[es.length - 1].isIntersecting && !back.hidden) back.hidden = true;
    }, { threshold: 0.15 }) : null;
    back.addEventListener('click', function () {
      back.hidden = true;
      const target = (returnTo && returnTo.isConnected) ? (returnTo.closest('.quiz, .lesson, .card') || returnTo) : home;
      if (target && target.isConnected) target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
      if (returnTo && returnTo.isConnected) returnTo.focus({ preventScroll: true });
    });
    function go(presetId, seed, focus, label) {
      returnTo = document.activeElement;
      home = returnTo && returnTo.closest ? returnTo.closest('.quiz, .lesson, .card') : null;
      back.textContent = '‹ ' + (label || 'Back to the question');
      study(presetId, seed, focus);
      back.hidden = false;
      if (io && home) { io.disconnect(); setTimeout(function () { io.observe(home); }, 900); }
      if (onUse) onUse();
    }
    return { go: go };
  }

  /* api: { el, theme(), go(presetId, seed, focus), reducedMotion } */
  function create(api) {
    const el = api.el;
    let drawn = null;

    function drawPaper() {
      if (!drawn || !drawn.wrap.isConnected) return;
      if (drawn.monitor) {
        const w = Math.max(240, drawn.wrap.clientWidth || 600);
        MON.draw(drawn.canvas, drawn.strip, drawn.lead, { width: w, height: Math.round(Math.min(220, Math.max(150, w * 0.32))), dpr: Math.min(3, window.devicePixelRatio || 1), theme: api.theme(), t: null, hr: drawn.hr });
        drawn.canvas.setAttribute('aria-label', 'Monitor strip, lead ' + drawn.lead + ', heart rate shown as ' + drawn.hr + '. The rhythm is hidden until you answer.');
        return;
      }
      const lay = PAPER.layout(drawn.strip, 25, 10);
      const w = drawn.wrap.clientWidth || 600;
      const ppm = Math.max(2.8, Math.min(5, (w - 2) / lay.width));
      PAPER.draw(drawn.canvas, drawn.strip, { pxPerMm: ppm, dpr: Math.min(3, window.devicePixelRatio || 1), theme: api.theme(), speed: 25, gain: 10 });
      drawn.canvas.setAttribute('aria-label', 'Twelve-lead ECG at 25 mm/s and 10 mm/mV, with a lead II rhythm strip. The diagnosis is hidden until you answer.');
    }
    function stripCanvas(q) {
      const p = PRE.BY_ID[q.strip.preset];
      const strip = SY.synthesize(Object.assign(JSON.parse(JSON.stringify(p.params)), { seed: q.strip.seed }));
      const canvas = el('canvas', { class: 'quiz-paper', role: 'img' });
      if (q.view === 'monitor') {
        const mw = el('div', { class: 'monitor-wrap' }, [canvas]);
        drawn = { canvas: canvas, wrap: mw, strip: strip, monitor: true, lead: q.lead || 'II', hr: q.hr || '---' };
        return mw;
      }
      const wrap = el('div', { class: 'paper-scroll quiz-scroll', tabindex: '0', 'aria-label': 'Twelve-lead ECG for this question. Scroll sideways to see all of it.' }, [canvas]);
      drawn = { canvas: canvas, wrap: wrap, strip: strip };
      return wrap;
    }
    function seeWhy(q, fallbackPreset) {
      const pid = q.strip ? q.strip.preset : fallbackPreset;
      api.go(pid, q.strip ? q.strip.seed : null, q.focus);
    }
    function whereLine(q, fallbackNote) {
      const f = q.focus;
      return 'Why, in the vector: lead ' + f.lead + ', ' + PHASE_WORD[f.phase] + '. ' + (f.note || fallbackNote || '');
    }

    /* A reward line: "+10 XP", a new level, a streak, new badges. */
    function rewardView(r) {
      if (!r) return null;
      const bits = [];
      if (r.xp) bits.push(el('span', { class: 'xp-chip', text: '+' + r.xp + ' XP' }));
      if (r.streak) bits.push(el('span', { class: 'reward-note', text: 'Day ' + r.streak + ' of your streak' }));
      if (r.levelUp) bits.push(el('span', { class: 'reward-note level', text: 'Level ' + r.levelUp.level + ': ' + r.levelUp.title }));
      (r.badges || []).forEach(function (b) { bits.push(el('span', { class: 'reward-note badge-new', text: 'Badge: ' + b.title })); });
      return bits.length ? el('p', { class: 'reward' }, bits) : null;
    }

    /* opts: {
         label,                      shown above each question
         total,                      number of questions, or null for a timed run
         next(i) -> question|null,   the ith question (null ends the run)
         timeLimit,                  seconds, for a sprint
         onAnswer(q, correct, ms) -> reward   (ms: time taken to answer)
         onFinish(results) -> { reward, note }
         actions: [{ text, go, onclick }] on the results screen
         reviewAll,                  list every answer on the results screen, not only misses
         presetFor(q)                a preset for "See why" on a written question
       } */
    function run(box, opts) {
      const results = [];
      let i = 0, q = null, answered = false, done = false, deadline = 0, timer = 0, liveTime = null, shownAt = 0;

      function left() { return Math.max(0, Math.ceil((deadline - Date.now()) / 1000)); }
      function clock(s) { return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60); }
      function progressText() {
        const right = results.filter(function (r) { return r.correct; }).length;
        if (opts.timeLimit) return opts.label + ' · ' + clock(left()) + ' left · ' + right + ' right';
        return opts.label + ' · question ' + (i + 1) + ' of ' + opts.total + ' · ' + right + ' right';
      }
      function tick() {
        if (done) return;
        if (liveTime && liveTime.isConnected) liveTime.textContent = progressText();
        if (left() <= 0) {
          clearInterval(timer);
          if (!answered) finish();
          else { const nb = box.querySelector('.quiz-feedback .btn.go'); if (nb) nb.textContent = 'See my results'; }
        }
      }

      function show() {
        q = opts.next(i);
        if (!q) { finish(); return; }
        answered = false; drawn = null;
        box.textContent = '';
        liveTime = el('p', { class: 'quiz-progress', text: progressText() });
        box.appendChild(liveTime);
        if (q.context) box.appendChild(el('p', { class: 'quiz-context', text: q.context }));
        box.appendChild(el('h4', { class: 'quiz-q', text: q.prompt }));
        if (q.strip) { box.appendChild(stripCanvas(q)); drawPaper(); }
        const opts2 = el('div', { class: 'quiz-options', role: 'group', 'aria-label': 'Answers (keys 1 to ' + q.options.length + ')' });
        const fb = el('div', { class: 'quiz-feedback' });
        q.options.forEach(function (o, k) {
          opts2.appendChild(el('button', { class: 'quiz-opt', type: 'button', onclick: function () { answer(opts2, fb, k); } }, [
            el('span', { class: 'opt-key', 'aria-hidden': 'true', text: String(k + 1) }), o]));
        });
        box.appendChild(opts2);
        box.appendChild(fb);
        box.onkeydown = function (e) {
          if (answered || e.altKey || e.ctrlKey || e.metaKey) return;
          const k = parseInt(e.key, 10);
          if (k >= 1 && k <= q.options.length) { e.preventDefault(); answer(opts2, fb, k - 1); }
        };
        shownAt = Date.now();
        const first = opts2.querySelector('button');
        if (first && (i > 0 || opts.focusFirst)) first.focus({ preventScroll: i === 0 });
      }

      function answer(optsEl, fb, k) {
        if (answered || done) return;
        answered = true;
        const correct = k === q.answer;
        const ms = Date.now() - shownAt;
        results.push({ q: q, choice: k, correct: correct, ms: ms });
        Array.prototype.forEach.call(optsEl.children, function (b, n) {
          b.disabled = true;
          if (n === q.answer) b.classList.add('right');
          else if (n === k) b.classList.add('wrong');
          if (n === k) b.setAttribute('aria-pressed', 'true');
        });
        const reward = opts.onAnswer ? opts.onAnswer(q, correct, ms) : null;
        fb.textContent = '';
        fb.appendChild(el('p', { class: 'verdict ' + (correct ? 'ok' : 'no'), text: correct ? 'Correct.' : 'Not quite. The answer is: ' + q.options[q.answer] + '.' }));
        const rv = rewardView(reward);
        if (rv) fb.appendChild(rv);
        fb.appendChild(el('p', { text: q.why }));
        fb.appendChild(el('p', { class: 'small', text: whereLine(q) }));
        const timeUp = opts.timeLimit && left() <= 0;
        const last = timeUp || (opts.total && i >= opts.total - 1);
        const row = el('div', { class: 'row' }, [
          el('button', { class: 'btn', type: 'button', onclick: function () { seeWhy(q, opts.presetFor ? opts.presetFor(q) : null); }, text: 'See why in the vector view' }),
          el('button', { class: 'btn go', type: 'button', onclick: function () { if (last || (opts.timeLimit && left() <= 0)) finish(); else { i++; show(); } }, text: last ? 'See my results' : 'Next question' })
        ]);
        fb.appendChild(row);
        row.querySelector('.btn.go').focus({ preventScroll: true });
        if (liveTime) liveTime.textContent = progressText();
      }

      function finish() {
        if (done) return;
        done = true; drawn = null;
        clearInterval(timer);
        box.onkeydown = null;
        const right = results.filter(function (r) { return r.correct; }).length;
        const end = opts.onFinish ? opts.onFinish(results) : null;
        box.textContent = '';
        box.appendChild(el('p', { class: 'quiz-progress', text: opts.label + ' · results' }));
        box.appendChild(el('p', { class: 'quiz-score', text: right + ' / ' + results.length }));
        if (end && end.note) box.appendChild(el('p', { text: end.note }));
        const rv = rewardView(end && end.reward);
        if (rv) box.appendChild(rv);
        const list = opts.reviewAll ? results : results.filter(function (r) { return !r.correct; });
        if (list.length) {
          box.appendChild(el('h4', { text: opts.reviewAll ? 'Every answer, with the reason' : 'Worth another look' }));
          box.appendChild(el('ol', { class: 'answer-review' }, list.map(function (r) {
            return el('li', { class: r.correct ? 'ok' : 'no' }, [
              r.q.kind === 'concept' || r.q.kind === 'code' || r.q.kind === 'read' ? el('p', { class: 'small', text: (r.q.context ? r.q.context + ' ' : '') + r.q.prompt }) : null,
              el('p', {}, [el('strong', { text: (r.correct ? '✓ ' : '✗ ') + r.q.options[r.q.answer] }),
                r.correct ? '' : el('span', { class: 'small', text: ' (you chose: ' + r.q.options[r.choice] + ')' })]),
              el('details', {}, [el('summary', { text: 'Why' }), el('p', { text: r.q.why }), el('p', { class: 'small', text: whereLine(r.q) })]),
              el('button', { class: 'btn', type: 'button', onclick: function () { seeWhy(r.q, opts.presetFor ? opts.presetFor(r.q) : null); }, text: 'See why in the vector view' })
            ]);
          })));
        } else if (results.length) box.appendChild(el('p', { text: 'Every answer right.' }));
        const acts = (opts.actions || []).map(function (a) { return el('button', { class: 'btn' + (a.go ? ' go' : ''), type: 'button', onclick: a.onclick, text: a.text }); });
        if (acts.length) box.appendChild(el('div', { class: 'row' }, acts));
        const f = box.querySelector('.btn.go') || box.querySelector('.btn');
        if (f) f.focus({ preventScroll: true });
      }

      if (opts.timeLimit) { deadline = Date.now() + opts.timeLimit * 1000; timer = setInterval(tick, 250); }
      show();
      return { stop: function () { done = true; clearInterval(timer); } };
    }

    return { run: run, redraw: drawPaper, rewardView: rewardView };
  }

  return { create: create, studyLink: studyLink, PHASE_WORD: PHASE_WORD };
});
