/* vectorview/trace: a short moving window of one lead around the playhead,
   with the P, QRS and T windows shaded in the colours of their loops, so the
   deflection on paper and the loop that made it are seen together. */
Vector.define('vectorview/trace', ['vectorview/draw'], function (D) {
  'use strict';
  const BEFORE = 1.4, AFTER = 0.6;   // seconds shown either side of the playhead

  function draw(canvas, strip, lead, now, theme) {
    const w = Math.max(200, canvas.parentNode.clientWidth || 300), h = 112;
    const ctx = D.fit(canvas, w, h);
    const th = D.THEMES[theme] || D.THEMES.modern;
    const y = strip.clean[lead], fs = strip.fs;
    let lo = 0, hi = 0;
    for (let i = 0; i < y.length; i++) { if (y[i] < lo) lo = y[i]; if (y[i] > hi) hi = y[i]; }
    const pad = 0.12 * (hi - lo || 1), top = 18, bot = h - 8;
    const Y = function (v) { return bot - (v - (lo - pad)) / ((hi + pad) - (lo - pad)) * (bot - top); };
    const t0 = now - BEFORE, t1 = now + AFTER;
    const X = function (t) { return (t - t0) / (t1 - t0) * w; };
    ctx.fillStyle = th.paper; ctx.fillRect(0, 0, w, h);
    // 200 ms grid
    ctx.strokeStyle = th.grid; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let g = Math.ceil(t0 / 0.2) * 0.2; g < t1; g += 0.2) { const x = Math.round(X(g)) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    ctx.stroke();
    const band = function (a, b, key, letter) {
      if (b < t0 || a > t1) return;
      ctx.fillStyle = th.band[key];
      ctx.fillRect(X(a), 0, X(b) - X(a), h);
      D.label(ctx, letter, (X(Math.max(a, t0)) + X(Math.min(b, t1))) / 2, 9, th[key], { size: 11, weight: 700 });
    };
    strip.atrial.forEach(function (a) { band(a.t, a.t + a.dur, 'p', 'P'); });
    strip.beats.forEach(function (b) { band(b.qrsOn, b.qrsOff, 'qrs', 'QRS'); if (b.tEnd - b.tOn > 0.02) band(b.tOn, b.tEnd, 't', 'T'); });
    // baseline and trace
    ctx.strokeStyle = th.ring; ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(w, Y(0)); ctx.stroke();
    ctx.strokeStyle = th.trace; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
    ctx.beginPath();
    const i0 = Math.max(0, Math.floor(t0 * fs)), i1 = Math.min(y.length - 1, Math.ceil(t1 * fs));
    for (let i = i0; i <= i1; i++) { const x = X(i / fs), yy = Y(y[i]); if (i === i0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); }
    ctx.stroke();
    // playhead
    const xp = X(now);
    ctx.strokeStyle = th.leadSel; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(xp, 0); ctx.lineTo(xp, h); ctx.stroke();
    const f = Math.max(0, Math.min(y.length - 1, now * fs)), i = Math.floor(f), a = f - i;
    const v = y[i] * (1 - a) + y[Math.min(y.length - 1, i + 1)] * a;
    ctx.fillStyle = th.leadSel; ctx.beginPath(); ctx.arc(xp, Y(v), 4, 0, 6.2832); ctx.fill();
    D.label(ctx, lead, 8, h - 14, th.strong, { size: 12, weight: 700, align: 'left' });
    return v;
  }
  return { draw: draw, BEFORE: BEFORE, AFTER: AFTER };
});
