/* vectorview/draw: colours and canvas helpers shared by the 3D view, the two
   plane diagrams and the mini trace. Loops are told apart by line style as
   well as colour (P dotted, QRS solid, T dashed), so colour is never the only
   cue. */
Vector.define('vectorview/draw', [], function () {
  'use strict';
  const THEMES = {
    modern: {
      bg: '#ffffff', text: '#56655c', strong: '#15201a', axis: 'rgba(21,32,26,0.35)', ring: 'rgba(21,32,26,0.14)',
      plane: 'rgba(11,93,59,0.045)', planeEdge: 'rgba(11,93,59,0.20)',
      lead: 'rgba(21,32,26,0.20)', leadSel: '#1463ff', leadText: '#56655c',
      p: '#b45309', qrs: '#0b5d3b', t: '#7c3aed', st: '#b3261e', h: '#15201a', mean: '#1463ff',
      band: { p: 'rgba(180,83,9,0.10)', qrs: 'rgba(11,93,59,0.10)', t: 'rgba(124,58,237,0.09)' },
      trace: '#1b1b1f', grid: 'rgba(228,145,139,0.35)', paper: '#fffaf8'
    },
    terminal: {
      bg: '#020802', text: '#9db8a6', strong: '#e9f1eb', axis: 'rgba(157,184,166,0.45)', ring: 'rgba(0,255,102,0.16)',
      plane: 'rgba(0,255,102,0.035)', planeEdge: 'rgba(0,255,102,0.22)',
      lead: 'rgba(157,184,166,0.26)', leadSel: '#00e5ff', leadText: '#9db8a6',
      p: '#ffe600', qrs: '#00ff66', t: '#ff4da6', st: '#ff5555', h: '#e9f1eb', mean: '#00e5ff',
      band: { p: 'rgba(255,230,0,0.10)', qrs: 'rgba(0,255,102,0.10)', t: 'rgba(255,77,166,0.10)' },
      trace: '#00ff66', grid: 'rgba(0,255,102,0.16)', paper: '#000000'
    }
  };
  const DASH = { p: [1.5, 3.5], qrs: [], t: [7, 4] };
  const WIDTH = { p: 2, qrs: 2.4, t: 2 };

  // Size a canvas for its CSS box at the screen's pixel density; returns the 2D context scaled to CSS px.
  function fit(canvas, cssW, cssH) {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const W = Math.round(cssW * dpr), H = Math.round(cssH * dpr);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    return ctx;
  }

  /* A loop: the whole path faint, then the part already traced at time `now`
     drawn strong. toXY maps a model vector to [x, y] in CSS px. */
  function loop(ctx, lp, which, toXY, th, now, opts) {
    if (!lp || !lp.pts.length) return;
    opts = opts || {};
    const col = th[which];
    ctx.save();
    ctx.setLineDash(DASH[which]);
    ctx.strokeStyle = col;
    ctx.lineWidth = (opts.width || WIDTH[which]) * (opts.thin ? 0.6 : 1);
    const traced = now != null && now >= lp.t0;
    ctx.globalAlpha = (opts.alpha || 1) * (traced && now < lp.t1 ? 0.28 : (opts.faint ? 0.3 : 0.85));
    stroke(ctx, lp.pts, toXY, Infinity);
    if (traced && now < lp.t1) {
      ctx.globalAlpha = opts.alpha || 1;
      ctx.lineWidth += 0.6;
      stroke(ctx, lp.pts, toXY, now);
    }
    ctx.restore();
    // A magnified loop says so, beside its farthest point.
    if (lp.gain > 1 && !opts.faint && th.halo !== false) {
      let far = lp.pts[0];
      lp.pts.forEach(function (p) { if (p.v[0] * p.v[0] + p.v[1] * p.v[1] + p.v[2] * p.v[2] > far.v[0] * far.v[0] + far.v[1] * far.v[1] + far.v[2] * far.v[2]) far = p; });
      const q = toXY(far.v), o = toXY([0, 0, 0]);
      const dx = q[0] - o[0], dy = q[1] - o[1], d = Math.hypot(dx, dy) || 1;
      label(ctx, (which === 'p' ? 'P' : 'T') + ' ×' + lp.gain, q[0] + dx / d * 16, q[1] + dy / d * 12, col, { size: 12, weight: 700, halo: th.bg });
    }
  }
  function stroke(ctx, pts, toXY, until) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].t > until) break;
      const p = toXY(pts[i].v);
      if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
    }
    ctx.stroke();
  }

  function arrow(ctx, x0, y0, x1, y1, color, width, head) {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
    ctx.save();
    ctx.setLineDash([]);
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width;
    if (L < 1) { ctx.beginPath(); ctx.arc(x0, y0, width, 0, 6.2832); ctx.fill(); ctx.restore(); return; }
    const h = Math.min(head || 10, L * 0.6), ux = dx / L, uy = dy / L;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - ux * h * 0.7, y1 - uy * h * 0.7); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - ux * h - uy * h * 0.45, y1 - uy * h + ux * h * 0.45);
    ctx.lineTo(x1 - ux * h + uy * h * 0.45, y1 - uy * h - ux * h * 0.45);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function label(ctx, text, x, y, color, opts) {
    opts = opts || {};
    ctx.save();
    ctx.fillStyle = color;
    ctx.font = (opts.weight || 600) + ' ' + (opts.size || 12) + 'px Inter, system-ui, sans-serif';
    ctx.textAlign = opts.align || 'center';
    ctx.textBaseline = opts.baseline || 'middle';
    if (opts.halo) { ctx.lineWidth = 3; ctx.strokeStyle = opts.halo; ctx.strokeText(text, x, y); }
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function sign(v, d) { const s = v.toFixed(d == null ? 0 : d); return (v > 0 && +s !== 0 ? '+' : '') + s.replace('-', '−'); }

  return { THEMES: THEMES, DASH: DASH, fit: fit, loop: loop, arrow: arrow, label: label, sign: sign };
});
