/* ecgpaper/monitor: one lead drawn like a bedside or telemetry monitor: a
   dark screen, a bright trace, the heart rate, and a sweep that writes the
   trace from left to right and erases just ahead of itself. Monitors are
   dark in both themes; only the trace colour follows the theme.

   draw(canvas, strip, lead, opts):
     opts.width, opts.height   CSS pixels
     opts.dpr                  device pixel ratio
     opts.theme                'modern' | 'terminal'
     opts.window               seconds across the screen (default: the whole strip)
     opts.t                    sweep time in seconds; null draws the whole window, still
     opts.hr                   heart rate text ('72', '---'), or null for none
     opts.alarm                { level: 'crisis'|'warning'|'advisory', text } or null */
Vector.define('ecgpaper/monitor', [], function () {
  'use strict';

  const THEMES = {
    modern: { bg: '#07130d', grid: 'rgba(120,200,160,0.10)', trace: '#5dff9d', text: '#c9f7dc', label: '#7fbf9c' },
    terminal: { bg: '#000000', grid: 'rgba(0,255,102,0.10)', trace: '#00ff66', text: '#e9f1eb', label: '#9db8a6' }
  };
  const ALARM = { crisis: '#ff4d4d', warning: '#ffbd2e', advisory: '#4dc3ff' };

  function draw(canvas, strip, lead, opts) {
    const dpr = opts.dpr || 1, W = Math.max(120, opts.width), H = Math.max(80, opts.height);
    const cw = Math.round(W * dpr), chh = Math.round(H * dpr);
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== chh) canvas.height = chh;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const th = THEMES[opts.theme] || THEMES.modern;
    ctx.fillStyle = th.bg; ctx.fillRect(0, 0, W, H);

    const side = W >= 420 ? 92 : 64;                 // the number panel on the right
    const pw = W - side - 8, x0 = 6, top = 22, ph = H - top - 8;
    // faint 0.2 s / 0.5 mV grid
    const win = opts.window || strip.duration;
    const pxs = pw / win;
    const data = strip.leads[lead];
    const fs = strip.fs;
    // Scale: fit the strip's own range, but never more than 1 mV = 40% of the height.
    let lo = 0, hi = 0;
    for (let i = 0; i < data.length; i++) { if (data[i] < lo) lo = data[i]; if (data[i] > hi) hi = data[i]; }
    const span = Math.max(1.6, hi - lo);
    const g = Math.min(ph * 0.4, (ph * 0.86) / span);
    const mid = top + ph * 0.5 + ((hi + lo) / 2) * g;
    ctx.strokeStyle = th.grid; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let s = 0; s <= win + 1e-6; s += 0.2) { const x = Math.round(x0 + s * pxs) + 0.5; ctx.moveTo(x, top); ctx.lineTo(x, top + ph); }
    for (let v = -3; v <= 3; v += 0.5) { const y = Math.round(mid - v * g) + 0.5; if (y > top && y < top + ph) { ctx.moveTo(x0, y); ctx.lineTo(x0 + pw, y); } }
    ctx.stroke();

    // The trace: still (whole window) or sweeping (up to t, with a gap ahead).
    ctx.strokeStyle = th.trace; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
    const n = Math.min(data.length, Math.floor(win * fs));
    const sweep = opts.t != null;
    const tNow = sweep ? opts.t % win : win;
    const gap = 0.25;
    function segment(a, b, prevOffset) {
      ctx.beginPath();
      let started = false;
      for (let i = a; i < b; i++) {
        const x = x0 + (i / fs) * pxs;
        const src = (i + prevOffset) % data.length;
        const y = mid - data[src] * g;
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    if (!sweep) segment(0, n, 0);
    else {
      // The pass being written now: samples from the current lap; the old lap beyond the gap.
      const lap = Math.floor(opts.t / win);
      const iNow = Math.floor(tNow * fs);
      const off = (lap * n) % data.length;
      segment(0, iNow, off);
      const iGap = Math.min(n, Math.floor((tNow + gap) * fs));
      if (lap > 0 && iGap < n) segment(iGap, n, ((lap - 1) * n) % data.length);
      // the bright write head
      const hx = x0 + tNow * pxs, hy = mid - data[(off + iNow) % data.length] * g;
      ctx.fillStyle = th.trace; ctx.beginPath(); ctx.arc(hx, hy, 2.4, 0, 2 * Math.PI); ctx.fill();
    }

    // Labels: lead, scale, heart rate, alarm.
    ctx.fillStyle = th.label; ctx.font = '600 12px Inter, system-ui, sans-serif'; ctx.textBaseline = 'top';
    ctx.fillText(lead, x0 + 2, 5);
    ctx.textAlign = 'right';
    ctx.fillText('synthetic', x0 + pw, 5);
    ctx.textAlign = 'left';
    const sx = W - side + 4;
    if (opts.hr != null) {
      ctx.fillStyle = th.label; ctx.font = '600 11px Inter, system-ui, sans-serif';
      ctx.fillText('HR', sx, top);
      ctx.fillStyle = th.trace; ctx.font = '700 ' + (side > 70 ? 40 : 28) + 'px Inter, system-ui, sans-serif';
      ctx.fillText(String(opts.hr), sx, top + 14);
    }
    if (opts.alarm) {
      const c = ALARM[opts.alarm.level] || ALARM.advisory;
      ctx.fillStyle = c;
      ctx.fillRect(sx - 2, H - 34, side - 6, 26);
      ctx.fillStyle = '#000'; ctx.font = '700 ' + (side > 70 ? 11 : 9) + 'px Inter, system-ui, sans-serif'; ctx.textBaseline = 'middle';
      ctx.fillText(opts.alarm.text.slice(0, side > 70 ? 14 : 10), sx + 2, H - 21);
    }
  }

  return { draw: draw, THEMES: THEMES };
});
