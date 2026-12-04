/* ecgpaper/paper: the 12-lead on real ECG paper, drawn on a canvas.
   Grid: 1 mm minor and 5 mm major squares. At 25 mm/s one small square is
   40 ms and one large square 200 ms; at 10 mm/mV one small square is 0.1 mV
   (Kligfield 2007, Part I). Layout: the standard 3 x 4 (each column 2.5 s of
   simultaneous leads) plus a 10 s lead II rhythm strip, with a 1 mV
   calibration pulse at the start of every row. Everything is laid out in
   millimetres and drawn at the screen's pixel density, so it stays crisp at
   any zoom. */
Vector.define('ecgpaper/paper', [], function () {
  'use strict';
  const GRID = [['I', 'aVR', 'V1', 'V4'], ['II', 'aVL', 'V2', 'V5'], ['III', 'aVF', 'V3', 'V6']];
  const RHYTHM_LEAD = 'II';
  /* Extra chest leads replace the standard ones in the fourth and third
     columns: right-sided V3R-V6R for right ventricular infarction, posterior
     V7-V9 for posterior infarction (Thygesen 2018 recommends both). */
  const LEAD_SETS = {
    standard: { label: 'Standard (V1-V6)', swap: {} },
    right: { label: 'Right-sided (V3R-V6R)', swap: { V3: 'V3R', V4: 'V4R', V5: 'V5R', V6: 'V6R' } },
    posterior: { label: 'Posterior (V7-V9)', swap: { V4: 'V7', V5: 'V8', V6: 'V9' } }
  };
  function gridFor(set) {
    const sw = (LEAD_SETS[set] || LEAD_SETS.standard).swap;
    return GRID.map(function (row) { return row.map(function (k) { return sw[k] || k; }); });
  }
  function extrasFor(set) { const sw = (LEAD_SETS[set] || LEAD_SETS.standard).swap; return Object.keys(sw).map(function (k) { return sw[k]; }); }
  const ROW_H = 32;          // mm per row
  const TOP = 3, LEFT = 3, RIGHT = 4, BOTTOM = 3;

  const THEMES = {
    modern: { paper: '#fffaf8', minor: '#f5cfcc', major: '#e4918b', trace: '#1b1b1f', label: '#7a1f1a', cal: '#1b1b1f', tick: '#7a1f1a' },
    terminal: { paper: '#000000', minor: 'rgba(0,255,102,0.10)', major: 'rgba(0,255,102,0.30)', trace: '#00ff66', label: '#9db8a6', cal: '#00ff66', tick: '#9db8a6' }
  };

  // Geometry in mm for the current speed and gain.
  function layout(strip, speed, gain) {
    const calW = 0.2 * speed;                 // 200 ms wide
    const x0 = LEFT + calW + 3;
    const colT = strip.duration / 4;
    const colW = colT * speed;
    const width = x0 + 4 * colW + RIGHT;
    const rows = 4;
    const height = TOP + rows * ROW_H + BOTTOM;
    const segs = [];
    gridFor(strip.params && strip.params.leadSet).forEach(function (row, r) {
      row.forEach(function (lead, c) {
        segs.push({ lead: lead, row: r, col: c, x: x0 + c * colW, w: colW, t0: c * colT, t1: (c + 1) * colT, base: baseline(r) });
      });
    });
    const rhythm = { lead: RHYTHM_LEAD, row: 3, col: 0, x: x0, w: 4 * colW, t0: 0, t1: strip.duration, base: baseline(3), rhythm: true };
    segs.push(rhythm);
    return { speed: speed, gain: gain, calW: calW, x0: x0, colW: colW, width: width, height: height, rowH: ROW_H, segs: segs, rhythm: rhythm };
  }
  function baseline(row) { return TOP + row * ROW_H + ROW_H * 0.62; }

  function segmentAt(lay, xmm, ymm) {
    for (let i = 0; i < lay.segs.length; i++) {
      const s = lay.segs[i];
      if (xmm >= s.x && xmm < s.x + s.w && ymm >= s.base - ROW_H * 0.62 && ymm < s.base + ROW_H * 0.38) return s;
    }
    return null;
  }

  /* opts: { pxPerMm, dpr, theme, speed, gain, leads (which array set to draw) } */
  function draw(canvas, strip, opts) {
    const lay = layout(strip, opts.speed, opts.gain);
    const k = opts.pxPerMm * (opts.dpr || 1);
    const W = Math.round(lay.width * k), H = Math.round(lay.height * k);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    canvas.style.width = (W / (opts.dpr || 1)) + 'px';
    canvas.style.height = (H / (opts.dpr || 1)) + 'px';
    const ctx = canvas.getContext('2d');
    const th = THEMES[opts.theme] || THEMES.modern;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = th.paper;
    ctx.fillRect(0, 0, W, H);
    drawGrid(ctx, lay, k, th);
    const leads = opts.leads || strip.leads;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Calibration pulses: 1 mV tall, 200 ms wide, at the start of every row.
    ctx.strokeStyle = th.cal;
    ctx.lineWidth = Math.max(1, 0.28 * k);
    for (let r = 0; r < 4; r++) {
      const b = baseline(r), x = LEFT, h = lay.gain;
      ctx.beginPath();
      ctx.moveTo(x * k, b * k);
      ctx.lineTo((x + 1) * k, b * k);
      ctx.lineTo((x + 1) * k, (b - h) * k);
      ctx.lineTo((x + 1 + lay.calW) * k, (b - h) * k);
      ctx.lineTo((x + 1 + lay.calW) * k, b * k);
      ctx.lineTo((lay.x0) * k, b * k);
      ctx.stroke();
    }
    ctx.strokeStyle = th.trace;
    ctx.lineWidth = Math.max(1, 0.26 * k);
    lay.segs.forEach(function (s) { drawSegment(ctx, s, leads[s.lead], strip.fs, lay, k); });
    // Pacing spikes are drawn as crisp verticals, as carts do.
    if (strip.spikes && strip.spikes.length) {
      ctx.lineWidth = Math.max(1, 0.18 * k);
      lay.segs.forEach(function (s) {
        strip.spikes.forEach(function (sp) {
          if (sp.t < s.t0 || sp.t >= s.t1) return;
          const x = (s.x + (sp.t - s.t0) * lay.speed) * k;
          ctx.beginPath(); ctx.moveTo(x, (s.base - 0.6 * lay.gain) * k); ctx.lineTo(x, (s.base + 0.3 * lay.gain) * k); ctx.stroke();
        });
      });
    }
    // Lead labels and lead-change ticks.
    ctx.fillStyle = th.label;
    ctx.strokeStyle = th.tick;
    ctx.lineWidth = Math.max(1, 0.25 * k);
    ctx.font = '600 ' + Math.round(3.2 * k) + 'px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'top';
    lay.segs.forEach(function (s) {
      ctx.fillText(s.lead, (s.x + 1.2) * k, (s.base - ROW_H * 0.58) * k);
      if (s.col > 0 && !s.rhythm) {
        ctx.beginPath(); ctx.moveTo(s.x * k, (s.base - 3) * k); ctx.lineTo(s.x * k, (s.base + 3) * k); ctx.stroke();
      }
    });
    ctx.textBaseline = 'alphabetic';
    ctx.font = Math.round(2.6 * k) + 'px Inter, system-ui, sans-serif';
    const note = lay.speed + ' mm/s   ' + lay.gain + ' mm/mV' + (lay.gain === 5 ? ' (half standard)' : '') + '   synthetic ECG';
    ctx.fillText(note, (lay.width - RIGHT - ctx.measureText(note).width / k) * k, (lay.height - 0.8) * k);
    return lay;
  }

  function drawGrid(ctx, lay, k, th) {
    const W = lay.width, H = lay.height;
    const line = function (major) {
      ctx.strokeStyle = major ? th.major : th.minor;
      ctx.lineWidth = major ? Math.max(1, 0.16 * k) : Math.max(0.6, 0.07 * k);
      ctx.beginPath();
      for (let x = 0; x <= W + 1e-6; x += 1) {
        const isMajor = Math.round(x) % 5 === 0;
        if (isMajor !== major) continue;
        const px = Math.round(x * k) + 0.5;
        ctx.moveTo(px, 0); ctx.lineTo(px, H * k);
      }
      for (let y = 0; y <= H + 1e-6; y += 1) {
        const isMajor = Math.round(y) % 5 === 0;
        if (isMajor !== major) continue;
        const py = Math.round(y * k) + 0.5;
        ctx.moveTo(0, py); ctx.lineTo(W * k, py);
      }
      ctx.stroke();
    };
    if (k >= 2.2) line(false);   // skip the minor grid when it would turn to mush
    line(true);
  }

  function drawSegment(ctx, s, data, fs, lay, k) {
    const i0 = Math.max(0, Math.floor(s.t0 * fs)), i1 = Math.min(data.length - 1, Math.ceil(s.t1 * fs) - 1);
    ctx.beginPath();
    for (let i = i0; i <= i1; i++) {
      const x = (s.x + (i / fs - s.t0) * lay.speed) * k;
      const y = (s.base - data[i] * lay.gain) * k;
      if (i === i0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // A single lead, enlarged, full length.
  function drawSingle(canvas, strip, lead, opts) {
    const speed = opts.speed, gain = opts.gain;
    const lay = { speed: speed, gain: gain, width: LEFT + 0.2 * speed + 3 + strip.duration * speed + RIGHT, height: 46, calW: 0.2 * speed, x0: LEFT + 0.2 * speed + 3 };
    const seg = { lead: lead, x: lay.x0, w: strip.duration * speed, t0: 0, t1: strip.duration, base: 30 };
    const k = opts.pxPerMm * (opts.dpr || 1);
    canvas.width = Math.round(lay.width * k); canvas.height = Math.round(lay.height * k);
    canvas.style.width = (canvas.width / (opts.dpr || 1)) + 'px';
    canvas.style.height = (canvas.height / (opts.dpr || 1)) + 'px';
    const ctx = canvas.getContext('2d');
    const th = THEMES[opts.theme] || THEMES.modern;
    ctx.fillStyle = th.paper; ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawGrid(ctx, lay, k, th);
    ctx.strokeStyle = th.cal; ctx.lineWidth = Math.max(1, 0.28 * k);
    ctx.beginPath();
    ctx.moveTo(LEFT * k, 30 * k); ctx.lineTo((LEFT + 1) * k, 30 * k); ctx.lineTo((LEFT + 1) * k, (30 - gain) * k);
    ctx.lineTo((LEFT + 1 + lay.calW) * k, (30 - gain) * k); ctx.lineTo((LEFT + 1 + lay.calW) * k, 30 * k); ctx.lineTo(lay.x0 * k, 30 * k);
    ctx.stroke();
    ctx.strokeStyle = th.trace; ctx.lineWidth = Math.max(1, 0.26 * k); ctx.lineJoin = 'round';
    drawSegment(ctx, seg, (opts.leads || strip.leads)[lead], strip.fs, lay, k);
    ctx.fillStyle = th.label; ctx.font = '600 ' + Math.round(3.6 * k) + 'px Inter, system-ui, sans-serif'; ctx.textBaseline = 'top';
    ctx.fillText(lead, (lay.x0 + 1) * k, 2 * k);
  }

  return { GRID: GRID, LEAD_SETS: LEAD_SETS, gridFor: gridFor, extrasFor: extrasFor, RHYTHM_LEAD: RHYTHM_LEAD, THEMES: THEMES, layout: layout, draw: draw, drawSingle: drawSingle, segmentAt: segmentAt };
});
