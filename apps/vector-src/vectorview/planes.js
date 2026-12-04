/* vectorview/planes: the two classic diagrams, each with a mean-QRS arrow you
   can drag.

   Frontal plane: the hexaxial reference system, drawn as on every ECG
   teaching chart: the patient's left on the right, the feet at the bottom,
   angles measured from lead I (0°) toward the feet (aVF +90°).
   Horizontal plane: seen from the feet, the front of the chest at the top and
   the patient's left on the right, with V1-V6 where the model's precordial
   leads point.

   Lead axes are read from the lead-building code (vectorview/math
   effectiveLeadVectors), so a swapped cable moves the axis on the diagram
   exactly as it changes the paper. */
Vector.define('vectorview/planes', ['vectorview/draw', 'model/geometry'], function (D, G) {
  'use strict';
  const DEG = Math.PI / 180;
  const PLANE = {
    frontal: { leads: ['I', 'II', 'III', 'aVR', 'aVL', 'aVF'], xy: function (v) { return [v[0], v[1]]; }, angle: function (v) { return Math.atan2(v[1], v[0]) / DEG; } },
    horizontal: { leads: ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'], xy: function (v) { return [v[0], -v[2]]; }, angle: function (v) { return Math.atan2(v[2], v[0]) / DEG; } }
  };

  function create(wrap, kind, opts) {
    const pl = PLANE[kind];
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'vv-handle';
    handle.setAttribute('role', 'slider');
    handle.setAttribute('aria-label', opts.handleLabel);
    wrap.appendChild(canvas);
    wrap.appendChild(handle);
    let data = null, size = 280, geom = null;

    function draw() {
      size = Math.max(200, Math.min(340, wrap.clientWidth || 280));
      const ctx = D.fit(canvas, size, size);
      if (!data) return;
      const th = D.THEMES[data.theme] || D.THEMES.modern;
      const cx = size / 2, cy = size / 2, rr = size * 0.36, s = rr / data.R;
      geom = { cx: cx, cy: cy, rr: rr };
      const XY = function (v) { const p = pl.xy(v); return [cx + p[0] * s, cy + p[1] * s]; };
      const atAngle = function (deg, r) { const u = kind === 'frontal' ? [Math.cos(deg * DEG), Math.sin(deg * DEG)] : [Math.cos(deg * DEG), -Math.sin(deg * DEG)]; return [cx + u[0] * r, cy + u[1] * r]; };
      // Ring and 30° ticks.
      ctx.strokeStyle = th.ring; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 2 * Math.PI); ctx.stroke();
      for (let a = 0; a < 360; a += 30) {
        const p = atAngle(a, rr - 4), q = atAngle(a, rr + 4);
        ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
      }
      // Lead axes and labels.
      const LV = data.leadVectors;
      // Right-sided and posterior leads join the horizontal plane when the paper shows them.
      const shown = kind === 'horizontal' ? pl.leads.concat(G.EXTRA.filter(function (k) { return LV[k]; })) : pl.leads;
      shown.forEach(function (k) {
        const ang = pl.angle(LV[k]);
        const sel = k === data.lead;
        ctx.strokeStyle = sel ? th.leadSel : th.lead; ctx.lineWidth = sel ? 2 : 1;
        const e = atAngle(ang, rr), o = atAngle(ang + 180, rr);
        if (kind === 'frontal') { ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(o[0], o[1]); ctx.stroke(); ctx.setLineDash([]); }
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(e[0], e[1]); ctx.stroke();
        const lp = atAngle(ang, rr + (kind === 'frontal' ? 26 : 16));
        const txt = kind === 'frontal' ? k + ' ' + D.sign(Math.round(G.wrapDeg(ang))) + '°' : k;
        D.label(ctx, txt, lp[0], lp[1], sel ? th.leadSel : th.leadText, { size: 12, weight: sel ? 700 : 600, halo: th.bg });
      });
      // Loops, traced as time passes.
      ['p', 't', 'qrs'].forEach(function (w) { D.loop(ctx, data.loops[w], w, XY, th, data.now); });
      // ST vector, when there is one worth showing.
      if (data.st && G.norm(data.st) > 0.04) {
        const q = XY(data.st);
        if (Math.hypot(q[0] - cx, q[1] - cy) > 4) D.arrow(ctx, cx, cy, q[0], q[1], th.st, 2, 8);
      }
      // The chosen lead's reading: H's shadow on its axis.
      if (shown.indexOf(data.lead) >= 0) {
        const u = G.unit(LV[data.lead]);
        const h = XY(data.H), pr = XY(G.scale(u, G.dot(data.H, u)));
        ctx.strokeStyle = th.leadSel;
        ctx.setLineDash([2, 3]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(h[0], h[1]); ctx.lineTo(pr[0], pr[1]); ctx.stroke(); ctx.setLineDash([]);
        ctx.globalAlpha = 0.75; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(pr[0], pr[1]); ctx.stroke(); ctx.globalAlpha = 1;
      }
      // Mean QRS arrow (fixed length: its direction is the axis).
      if (data.mean) {
        const ang = pl.angle(data.mean), tip = atAngle(ang, rr * 0.82);
        ctx.save(); ctx.globalAlpha = data.enabled ? 0.85 : 0.5;
        D.arrow(ctx, cx, cy, tip[0], tip[1], th.mean, 4.5, 13);
        ctx.restore();
        handle.style.left = tip[0] + 'px';
        handle.style.top = tip[1] + 'px';
      }
      handle.hidden = !data.enabled || !data.mean;
      handle.setAttribute('aria-valuemin', data.min);
      handle.setAttribute('aria-valuemax', data.max);
      if (data.valueNow != null) handle.setAttribute('aria-valuenow', data.valueNow);
      if (data.valueText) handle.setAttribute('aria-valuetext', data.valueText);
      // H(t).
      const t = XY(data.H);
      D.arrow(ctx, cx, cy, t[0], t[1], th.h, 2.4, 10);
      if (data.hGain > 1) D.label(ctx, '×' + data.hGain, t[0] + 9, t[1] - 9, th.h, { size: 12, weight: 700, halo: th.bg, align: 'left' });
      ctx.fillStyle = th.h; ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, 6.2832); ctx.fill();
      canvas.setAttribute('aria-label', opts.describe ? opts.describe(data) : '');
    }

    function update(d) { data = d; draw(); }

    // Dragging the handle: the angle from the centre to the pointer.
    let dragging = null;
    function angleAt(e) {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left - geom.cx, y = e.clientY - r.top - geom.cy;
      return kind === 'frontal' ? Math.atan2(y, x) / DEG : Math.atan2(-y, x) / DEG;
    }
    handle.addEventListener('pointerdown', function (e) {
      if (!geom) return;
      dragging = e.pointerId;
      handle.setPointerCapture(e.pointerId);
      handle.classList.add('dragging');
      if (opts.onStart) opts.onStart();
      e.preventDefault();
    });
    handle.addEventListener('pointermove', function (e) {
      if (dragging !== e.pointerId) return;
      opts.onDrag(G.wrapDeg(angleAt(e)));
    });
    const stop = function () { if (dragging != null) { dragging = null; handle.classList.remove('dragging'); if (opts.onEnd) opts.onEnd(); } };
    handle.addEventListener('pointerup', stop);
    handle.addEventListener('pointercancel', stop);
    handle.addEventListener('keydown', function (e) {
      const step = e.shiftKey ? 10 : 1;
      let d = 0;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') d = step;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') d = -step;
      else if (e.key === 'PageUp') d = 10; else if (e.key === 'PageDown') d = -10;
      else return;
      e.preventDefault();
      if (opts.onStart) opts.onStart();
      opts.onKey(d);
    });

    return { update: update, draw: draw, canvas: canvas, handle: handle };
  }

  return { create: create, PLANE: PLANE };
});
