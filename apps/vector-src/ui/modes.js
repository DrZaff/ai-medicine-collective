/* ui/modes: the extra game modes, as tiles in the "Your progress" card's
   practice grid. Strip of the day (a systematic read before the diagnosis),
   Speed read (monitor strips), Mimic hunt, Code Blue, Axis drill and
   Build-a-strip. Question modes use ui/runner; the axis drill and
   Build-a-strip have their own controls. Rewards go through ui/progress. */
Vector.define('ui/modes', ['game/modes', 'game/progress', 'curriculum/presets', 'model/synth', 'ecgpaper/paper'],
function (MD, PG, PRE, SY, PAPER) {
  'use strict';

  const SPEED_S = 60, MIMIC_N = 10, AXIS_N = 5;

  /* ctx: { el, runner, box, begin(label, fn), closeBox, theme(), rand, reducedMotion,
            answer(q, ok, mode, ms), finishSet(set), axisGuess(err), built(score), state(), today(),
            presetFor(q), refresh() } */
  function create(ctx) {
    const el = ctx.el, box = ctx.box;
    const closeAct = { text: 'Close', onclick: ctx.closeBox };
    function again(fn) { return { text: 'Go again', go: true, onclick: fn }; }

    // A 12-lead on paper in a scroll box, sized to its box, redrawn on resize.
    const papers = [];
    function paper(strip, label) {
      const canvas = el('canvas', { class: 'quiz-paper', role: 'img', 'aria-label': label });
      const wrap = el('div', { class: 'paper-scroll quiz-scroll', tabindex: '0', 'aria-label': label + ' Scroll sideways to see all of it.' }, [canvas]);
      const p = { canvas: canvas, wrap: wrap, strip: strip };
      papers.push(p);
      setTimeout(function () { drawOne(p); }, 0);
      return { wrap: wrap, set: function (s) { p.strip = s; drawOne(p); } };
    }
    function drawOne(p) {
      if (!p.wrap.isConnected) return;
      const lay = PAPER.layout(p.strip, 25, 10);
      const w = p.wrap.clientWidth || 600;
      const ppm = Math.max(2.8, Math.min(5, (w - 2) / lay.width));
      PAPER.draw(p.canvas, p.strip, { pxPerMm: ppm, dpr: Math.min(3, window.devicePixelRatio || 1), theme: ctx.theme(), speed: 25, gain: 10 });
    }
    function redraw() {
      for (let i = papers.length - 1; i >= 0; i--) { if (!papers[i].wrap.isConnected) papers.splice(i, 1); else drawOne(papers[i]); }
    }

    // ---------------- strip of the day ----------------
    function startDaily() {
      ctx.begin('Strip of the day', function () {
        const d = MD.stripOfDay(ctx.today());
        if (!d) { box.textContent = ''; box.appendChild(el('p', { text: 'No strip today: please try again.' })); return null; }
        const already = ctx.state().daily.last === ctx.today();
        const qs = d.reads.concat([d.dx]);
        return ctx.runner.run(box, {
          label: 'Strip of the day', total: qs.length, focusFirst: true, reviewAll: true, presetFor: ctx.presetFor,
          next: function (i) { return qs[i] || null; },
          onAnswer: function (q, ok, ms) { return ctx.answer(q, ok, q.kind === 'read' ? 'read' : 'daily', ms); },
          onFinish: function (res) {
            const reads = res.filter(function (r) { return r.q.kind === 'read'; });
            const readRight = reads.length > 0 && reads.every(function (r) { return r.correct; });
            const dxRight = res.length && res[res.length - 1].correct;
            const reward = ctx.finishSet({ mode: 'daily', score: res.filter(function (r) { return r.correct; }).length, of: res.length, dxRight: dxRight, readRight: readRight && dxRight });
            const note = already ? 'Already done today, so this round earns the usual XP only. A new strip tomorrow.' :
              (dxRight ? 'Diagnosis right: +20 XP. ' : 'Diagnosis missed. ') + (readRight && dxRight ? 'And a clean systematic read first: +15 XP.' : 'The systematic read bonus needs every step right as well as the diagnosis.') + ' A new strip tomorrow.';
            return { reward: reward, note: note };
          },
          actions: [closeAct]
        });
      });
    }

    // ---------------- speed read ----------------
    function startSpeed() {
      ctx.begin('Speed read', function () {
        const qs = [];
        return ctx.runner.run(box, {
          label: 'Speed read', total: null, timeLimit: SPEED_S, focusFirst: true, reviewAll: true, presetFor: ctx.presetFor,
          next: function (i) { if (!qs[i]) qs[i] = MD.speedQuestion(ctx.rand); return qs[i]; },
          onAnswer: function (q, ok, ms) { return ctx.answer(q, ok, 'speed', ms); },
          onFinish: function (res) {
            const right = res.filter(function (r) { return r.correct; }).length;
            const before = ctx.state().counts.speedBest;
            const reward = ctx.finishSet({ mode: 'speed', score: right, of: res.length });
            return { reward: reward, note: right > before ? 'A new best speed read.' : 'Your best: ' + before + ' right.' };
          },
          actions: [again(startSpeed), closeAct]
        });
      });
    }

    // ---------------- mimic hunt ----------------
    function startMimic() {
      ctx.begin('Mimic hunt', function () {
        const qs = [];
        return ctx.runner.run(box, {
          label: 'Mimic hunt', total: MIMIC_N, focusFirst: true, presetFor: ctx.presetFor,
          next: function (i) { if (!qs[i]) qs[i] = MD.mimicQuestion(ctx.rand); return qs[i]; },
          onAnswer: function (q, ok, ms) { return ctx.answer(q, ok, 'mimic', ms); },
          onFinish: function (res) {
            const missedOcc = res.filter(function (r) { return !r.correct && r.q.occlusion; }).length;
            return { note: missedOcc ? missedOcc + ' occlusion' + (missedOcc > 1 ? 's' : '') + ' called a mimic: in practice those are the misses that cost muscle. When unsure, repeat the ECG and ask.' : 'No occlusion missed.' };
          },
          actions: [again(startMimic), closeAct]
        });
      });
    }

    // ---------------- Code Blue ----------------
    function startCodeMenu() {
      if (ctx.stop) ctx.stop();
      box.hidden = false; box.textContent = '';
      box.appendChild(el('p', { class: 'quiz-progress', text: 'Code Blue · choose a scenario' }));
      box.appendChild(el('p', { class: 'small', text: 'A resuscitation in steps. The rhythm on the monitor changes as it goes; choose the next action each time. Based on the 2020 AHA adult advanced life support guidance. Invented scenarios, synthetic strips; follow your local protocols.' }));
      box.appendChild(el('div', { class: 'row code-list' }, MD.SCENARIOS.map(function (sc) {
        return el('button', { class: 'btn', type: 'button', onclick: function () { startCode(sc.id); }, text: sc.title });
      }).concat([el('button', { class: 'btn', type: 'button', onclick: ctx.closeBox, text: 'Close' })])));
      box.querySelector('.code-list .btn').focus({ preventScroll: true });
    }
    function startCode(id) {
      ctx.begin('Code Blue', function () {
        const sc = MD.codeQuestions(id, ctx.rand);
        const qs = sc.questions;
        return ctx.runner.run(box, {
          label: 'Code Blue: ' + sc.title, total: qs.length, focusFirst: true, reviewAll: true, presetFor: ctx.presetFor,
          next: function (i) { return qs[i] || null; },
          onAnswer: function (q, ok, ms) { return ctx.answer(q, ok, 'code', ms); },
          onFinish: function (res) {
            const right = res.filter(function (r) { return r.correct; }).length;
            const reward = ctx.finishSet({ mode: 'code', score: right, of: res.length });
            return { reward: reward, note: right === res.length ? 'A clean code: every step right (+25 XP).' : 'Review the steps below; each reason follows the 2020 AHA guidance.' };
          },
          actions: [{ text: 'Another scenario', go: true, onclick: startCodeMenu }, closeAct]
        });
      });
    }

    // ---------------- axis drill ----------------
    function startAxis() {
      ctx.begin('Axis drill', function () {
        let n = 0, hits = 0;
        function round() {
          const tg = MD.axisTarget(ctx.rand);
          const strip = SY.synthesize(tg.params);
          box.textContent = '';
          box.appendChild(el('p', { class: 'quiz-progress', text: 'Axis drill · strip ' + (n + 1) + ' of ' + AXIS_N + ' · ' + hits + ' within 15°' }));
          box.appendChild(el('h4', { class: 'quiz-q', text: 'Estimate the frontal QRS axis in degrees.' }));
          box.appendChild(paper(strip, 'Twelve-lead ECG for the axis drill.').wrap);
          const dial = el('canvas', { class: 'axis-dial', width: 180, height: 180, role: 'img', 'aria-label': 'Your estimate on the hexaxial circle.' });
          const out = el('output', { class: 'axis-out' });
          const range = el('input', { type: 'range', min: -180, max: 180, step: 5, value: 60, id: 'axis-guess', 'aria-label': 'Your axis estimate in degrees',
            oninput: function () { show(); } });
          const num = el('input', { type: 'number', min: -180, max: 180, step: 1, value: 60, class: 'axis-num', 'aria-label': 'Your axis estimate in degrees (type it)',
            oninput: function () { const v = Math.max(-180, Math.min(180, +num.value || 0)); range.value = v; show(true); } });
          const fb = el('div', { class: 'quiz-feedback', 'aria-live': 'polite' });
          const check = el('button', { class: 'btn go', type: 'button', text: 'Check', onclick: function () {
            check.disabled = true; range.disabled = true; num.disabled = true;
            const guess = +range.value;
            const err = MD.axisError(guess, truthAxis);
            const r = ctx.axisGuess(err);
            if (r.hit) hits++;
            drawDial(guess, truthAxis);
            fb.textContent = '';
            fb.appendChild(el('p', { class: 'verdict ' + (r.hit ? 'ok' : 'no'), text: (r.hit ? 'Within 15°. ' : 'Not quite. ') + 'Measured axis ' + Math.round(truthAxis) + '°; you said ' + guess + '° (' + Math.round(Math.abs(err)) + '° off).' }));
            const rv = ctx.runner.rewardView(r); if (rv) fb.appendChild(rv);
            fb.appendChild(el('p', { text: 'Lead I says left or right, aVF up or down. Then find the limb lead where the QRS is most nearly equiphasic: the axis is at right angles to it.' }));
            n++;
            const nb = el('button', { class: 'btn go', type: 'button', text: n >= AXIS_N ? 'See my results' : 'Next strip', onclick: function () { if (n >= AXIS_N) results(); else round(); } });
            fb.appendChild(el('div', { class: 'row' }, [nb]));
            nb.focus({ preventScroll: true });
          } });
          const truthAxis = tg.axis;
          function show(fromNum) { if (!fromNum) num.value = range.value; out.textContent = (range.value > 0 ? '+' : '') + range.value + '°'; drawDial(+range.value, null); }
          box.appendChild(el('div', { class: 'axis-row' }, [dial, el('div', { class: 'axis-controls' }, [
            el('label', { for: 'axis-guess', text: 'Your estimate' }), range, el('div', { class: 'row' }, [num, out]), check])]));
          box.appendChild(fb);
          function drawDial(g, t) {
            const c = dial.getContext('2d'), W = 180, R = 70, cx = 90, cy = 90;
            const dpr = Math.min(3, window.devicePixelRatio || 1);
            dial.width = W * dpr; dial.height = W * dpr; dial.style.width = W + 'px'; dial.style.height = W + 'px';
            c.setTransform(dpr, 0, 0, dpr, 0, 0);
            const cs = getComputedStyle(box);
            const ink = cs.getPropertyValue('--muted') || '#888', brand = cs.getPropertyValue('--brand') || '#0b5d3b', hl = cs.getPropertyValue('--ph') || '#1463ff';
            c.clearRect(0, 0, W, W);
            c.strokeStyle = ink; c.lineWidth = 1; c.beginPath(); c.arc(cx, cy, R, 0, 2 * Math.PI); c.stroke();
            c.font = '11px Inter, system-ui, sans-serif'; c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle';
            [['I', 0], ['II', 60], ['III', 120], ['aVF', 90], ['aVL', -30], ['aVR', -150]].forEach(function (a) {
              const r = a[1] * Math.PI / 180;
              c.globalAlpha = 0.35; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + R * Math.cos(r), cy + R * Math.sin(r)); c.stroke(); c.globalAlpha = 1;
              c.fillText(a[0], cx + (R + 11) * Math.cos(r), cy + (R + 11) * Math.sin(r));
            });
            function arrow(deg, col, w) { const r = deg * Math.PI / 180; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + (R - 4) * Math.cos(r), cy + (R - 4) * Math.sin(r)); c.stroke(); }
            arrow(g, brand.trim(), 3);
            if (t != null) arrow(t, hl.trim(), 2);
          }
          show();
          range.focus({ preventScroll: true });
        }
        function results() {
          box.textContent = '';
          box.appendChild(el('p', { class: 'quiz-progress', text: 'Axis drill · results' }));
          box.appendChild(el('p', { class: 'quiz-score', text: hits + ' / ' + AXIS_N }));
          box.appendChild(el('p', { text: 'Within 15° counts toward the True north badge: ' + Math.min(10, ctx.state().counts.axis15) + ' of 10 so far.' }));
          box.appendChild(el('div', { class: 'row' }, [el('button', { class: 'btn go', type: 'button', text: 'Go again', onclick: startAxis }), el('button', { class: 'btn', type: 'button', text: 'Close', onclick: ctx.closeBox })]));
          box.querySelector('.btn.go').focus({ preventScroll: true });
        }
        round();
        return { stop: function () {} };
      });
    }

    // ---------------- build-a-strip ----------------
    function startBuild() {
      ctx.begin('Build-a-strip', function () {
        const tg = MD.buildTarget(ctx.rand);
        const target = SY.synthesize(Object.assign({}, tg.params, { seed: tg.seed }));
        const mine = { rate: 72, pr: 160, qrs: 90, qtc: 410, axis: 60 };
        const mineStrip = function () { return SY.synthesize(Object.assign({}, mine, { seed: tg.seed })); };
        box.textContent = '';
        box.appendChild(el('p', { class: 'quiz-progress', text: 'Build-a-strip' }));
        box.appendChild(el('h4', { class: 'quiz-q', text: 'Reproduce this strip: set the rate, PR, QRS, QTc and axis, then check.' }));
        box.appendChild(el('p', { class: 'small', text: 'Target' }));
        box.appendChild(paper(target, 'Target twelve-lead ECG.').wrap);
        box.appendChild(el('p', { class: 'small', text: 'Yours' }));
        const minePaper = paper(mineStrip(), 'Your twelve-lead ECG, redrawn as you change the settings.');
        box.appendChild(minePaper.wrap);
        let pend = 0;
        const sliders = el('div', { class: 'build-grid' }, MD.BUILD.map(function (b) {
          const out = el('output', { text: mine[b.param] + ' ' + b.unit });
          const r = el('input', { type: 'range', min: b.min, max: b.max, step: b.step, value: mine[b.param], id: 'build-' + b.key, oninput: function () {
            mine[b.param] = +r.value; out.textContent = r.value + ' ' + b.unit;
            if (!pend) pend = setTimeout(function () { pend = 0; minePaper.set(mineStrip()); }, ctx.reducedMotion ? 250 : 120);
          } });
          return el('div', { class: 'field build-field' }, [el('label', { for: 'build-' + b.key, text: b.label }), r, out]);
        }));
        box.appendChild(sliders);
        const fb = el('div', { class: 'quiz-feedback', 'aria-live': 'polite' });
        const check = el('button', { class: 'btn go', type: 'button', text: 'Check my strip', onclick: function () {
          const mt = MD.measureParams(tg.params, tg.seed), mm = MD.measureParams(mine, tg.seed);
          const sc = MD.buildScore(mt, mm);
          const r = ctx.built(sc.score);
          fb.textContent = '';
          fb.appendChild(el('p', { class: 'verdict ' + (sc.score >= 80 ? 'ok' : 'no'), text: 'Match: ' + sc.score + ' / 100' + (sc.score >= 80 ? '. A match.' : '. 80 or more counts as a match.') }));
          const rv = ctx.runner.rewardView(r); if (rv) fb.appendChild(rv);
          const f = function (x, u) { return x == null ? '—' : Math.round(x) + ' ' + u; };
          fb.appendChild(el('div', { class: 'table-scroll' }, [el('table', { class: 'build-table' }, [
            el('tr', {}, ['', 'Target (measured)', 'Yours (measured)', 'Score'].map(function (h) { return el('th', { scope: 'col', text: h }); }))
          ].concat(sc.rows.map(function (row) {
            return el('tr', {}, [el('th', { scope: 'row', text: row.label }), el('td', { text: f(row.target, row.unit) }), el('td', { text: f(row.mine, row.unit) }), el('td', { text: Math.round(row.score * 100) + '%' })]);
          })))]));
          fb.appendChild(el('p', { class: 'small', text: 'Both strips are measured by the app\'s own measurement code; the QTc is Fridericia\'s, the correction the model uses.' }));
          fb.appendChild(el('div', { class: 'row' }, [el('button', { class: 'btn go', type: 'button', text: 'New target', onclick: startBuild }), el('button', { class: 'btn', type: 'button', text: 'Close', onclick: ctx.closeBox })]));
        } });
        box.appendChild(el('div', { class: 'row' }, [check]));
        box.appendChild(fb);
        box.querySelector('#build-rate').focus({ preventScroll: true });
        return { stop: function () { clearTimeout(pend); } };
      });
    }

    const tiles = [
      { id: 'daily', title: 'Strip of the day', text: 'One new strip a day. Read it step by step, then name it: +20 XP, +15 for a clean read.', start: startDaily },
      { id: 'speed', title: 'Speed read', text: SPEED_S + ' seconds of monitor strips: name the rhythm.', start: startSpeed },
      { id: 'mimic', title: 'Mimic hunt', text: 'Occlusion MI or mimic? ' + MIMIC_N + ' strips.', start: startMimic },
      { id: 'code', title: 'Code Blue', text: 'Run a resuscitation as the rhythm changes.', start: startCodeMenu },
      { id: 'axis', title: 'Axis drill', text: 'Estimate the axis in degrees; within 15° scores.', start: startAxis },
      { id: 'build', title: 'Build-a-strip', text: 'Set five numbers to reproduce a target ECG.', start: startBuild }
    ];
    function dailySub() { return ctx.state().daily.last === ctx.today() ? 'Done today. A new strip tomorrow.' : tiles[0].text; }
    return { tiles: tiles, redraw: redraw, dailySub: dailySub };
  }

  return { create: create };
});
