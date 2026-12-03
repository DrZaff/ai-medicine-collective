/* vectorview/view3d: the heart vector in three dimensions, drawn with a plain
   canvas (Three.js arrives with the 3D heart in phase 3).

   Body axes: x to the patient's left, y toward the feet, z toward the front of
   the chest. The camera orbits the origin: yaw turns it round the body's long
   axis, pitch lifts it over the head or under the feet. "Front" looks at the
   chest with the patient's left on the right of the screen, as when facing
   the patient; "From the feet" looks up the body with the front of the chest
   at the top, which is the horizontal-plane diagram beside it. */
Vector.define('vectorview/view3d', ['vectorview/draw', 'model/geometry'], function (D, G) {
  'use strict';
  const DEG = Math.PI / 180;
  const VIEWS = {
    angled: { yaw: -32, pitch: -16, label: '3D' },
    front: { yaw: 0, pitch: 0, label: 'Front' },
    feet: { yaw: 0, pitch: 90, label: 'From the feet' },
    side: { yaw: -90, pitch: 0, label: 'Left side' }
  };
  const LIMB = { I: 1, II: 1, III: 1, aVR: 1, aVL: 1, aVF: 1 };

  function create(canvas, opts) {
    opts = opts || {};
    let yaw = VIEWS.angled.yaw, pitch = VIEWS.angled.pitch;
    let data = null, tween = 0, cssW = 300, cssH = 300;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function rot(v) {
      const cy = Math.cos(yaw * DEG), sy = Math.sin(yaw * DEG), cp = Math.cos(pitch * DEG), sp = Math.sin(pitch * DEG);
      const x1 = v[0] * cy + v[2] * sy, z1 = -v[0] * sy + v[2] * cy, y1 = v[1];
      return [x1, y1 * cp - z1 * sp, y1 * sp + z1 * cp];
    }

    function draw() {
      cssW = Math.max(220, canvas.parentNode.clientWidth || 300);
      cssH = Math.round(Math.max(240, Math.min(470, cssW * 0.82)));
      const ctx = D.fit(canvas, cssW, cssH);
      if (!data) return;
      const th = D.THEMES[data.theme] || D.THEMES.modern;
      const R = data.R, cx = cssW / 2, cy = cssH / 2 + 4;
      const ppm = Math.min(cssW, cssH) * 0.33 / R, Dist = 5 * R;
      const P = function (v) {
        const r = rot(v), s = Dist / (Dist - r[2]);
        return [cx + r[0] * ppm * s, cy + r[1] * ppm * s];
      };
      const N = 72;
      // The two planes as faint discs.
      [['frontal', function (a) { return [R * Math.cos(a), R * Math.sin(a), 0]; }],
       ['horizontal', function (a) { return [R * Math.cos(a), 0, R * Math.sin(a)]; }]].forEach(function (pl) {
        ctx.beginPath();
        for (let i = 0; i <= N; i++) { const p = P(pl[1](i / N * 2 * Math.PI)); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
        ctx.fillStyle = th.plane; ctx.fill();
        ctx.strokeStyle = th.planeEdge; ctx.lineWidth = 1; ctx.stroke();
      });
      const lp = function (a, b) { const p = P(a), q = P(b); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); };
      // Body axes.
      ctx.strokeStyle = th.axis; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach(function (u) { lp(G.scale(u, -1.18 * R), G.scale(u, 1.18 * R)); });
      ctx.setLineDash([]);
      [[[1, 0, 0], 'Left'], [[-1, 0, 0], 'Right'], [[0, 1, 0], 'Feet'], [[0, -1, 0], 'Head'], [[0, 0, 1], 'Front'], [[0, 0, -1], 'Back']].forEach(function (a) {
        const p = P(G.scale(a[0], 1.3 * R));
        D.label(ctx, a[1], p[0], p[1], th.text, { size: 12, weight: 600, halo: th.bg });
      });
      // Lead axes: every lead faint, the chosen one strong with the vector's shadow on it.
      const LV = data.leadVectors;
      Object.keys(LV).forEach(function (k) {
        if (k === data.lead) return;
        const u = G.unit(LV[k]);
        ctx.strokeStyle = th.lead; ctx.lineWidth = 1;
        if (LIMB[k]) { ctx.setLineDash([2, 4]); lp(G.scale(u, -R), [0, 0, 0]); ctx.setLineDash([]); }
        lp([0, 0, 0], G.scale(u, R));
      });
      // Loop shadows on the two planes.
      ['p', 'qrs', 't'].forEach(function (w) {
        const l = data.loops[w];
        if (!l) return;
        D.loop(ctx, l, w, function (v) { return P([v[0] * data.k, v[1] * data.k, 0]); }, th, null, { faint: true, thin: true, alpha: 0.5 });
        D.loop(ctx, l, w, function (v) { return P([v[0] * data.k, 0, v[2] * data.k]); }, th, null, { faint: true, thin: true, alpha: 0.5 });
      });
      // The loops themselves.
      ['p', 't', 'qrs'].forEach(function (w) {
        D.loop(ctx, data.loops[w], w, function (v) { return P(G.scale(v, data.k)); }, th, data.now);
      });
      // ST vector (injury current), when there is one worth showing.
      if (data.st && G.norm(data.st) > 0.04) {
        const o = P([0, 0, 0]), q = P(G.scale(data.st, data.k));
        D.arrow(ctx, o[0], o[1], q[0], q[1], th.st, 2, 8);
      }
      // Mean QRS axis.
      if (data.mean) {
        const m = G.scale(G.unit(data.mean), 0.92 * R), o = P([0, 0, 0]), q = P(m);
        ctx.save(); ctx.globalAlpha = 0.55; D.arrow(ctx, o[0], o[1], q[0], q[1], th.mean, 5, 14); ctx.restore();
      }
      // The chosen lead and the shadow of H on it.
      if (data.lead && LV[data.lead]) {
        const u = G.unit(LV[data.lead]);
        ctx.strokeStyle = th.leadSel; ctx.lineWidth = 2;
        if (LIMB[data.lead]) { ctx.setLineDash([3, 4]); lp(G.scale(u, -R), [0, 0, 0]); ctx.setLineDash([]); }
        lp([0, 0, 0], G.scale(u, 1.05 * R));
        const e = P(G.scale(u, 1.15 * R));
        D.label(ctx, data.lead + ' +', e[0], e[1], th.leadSel, { size: 13, weight: 700, halo: th.bg });
        const h = G.scale(data.H, data.k), proj = G.scale(u, G.dot(h, u));
        const a = P(h), b = P(proj), o = P([0, 0, 0]);
        ctx.setLineDash([2, 3]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
        ctx.lineWidth = 5; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.globalAlpha = 1;
      }
      // H(t).
      const o = P([0, 0, 0]), tip = P(G.scale(data.H, data.k));
      D.arrow(ctx, o[0], o[1], tip[0], tip[1], th.h, 2.6, 11);
      if (data.hGain > 1) D.label(ctx, '×' + data.hGain, tip[0] + 10, tip[1] - 10, th.h, { size: 12, weight: 700, halo: th.bg, align: 'left' });
      ctx.fillStyle = th.h; ctx.beginPath(); ctx.arc(o[0], o[1], 2.5, 0, 6.2832); ctx.fill();
    }

    function update(d) { data = d; draw(); }

    function setView(name) {
      const v = VIEWS[name];
      if (!v) return;
      cancelAnimationFrame(tween);
      if (reduced) { yaw = v.yaw; pitch = v.pitch; draw(); changed(); return; }
      const y0 = yaw, p0 = pitch, dy = G.wrapDeg(v.yaw - y0), t0 = performance.now();
      const step = function (now) {
        const f = Math.min(1, (now - t0) / 380), e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
        yaw = y0 + dy * e; pitch = p0 + (v.pitch - p0) * e;
        draw();
        if (f < 1) tween = requestAnimationFrame(step); else changed();
      };
      tween = requestAnimationFrame(step);
    }
    function changed() { if (opts.onView) opts.onView(describe()); }
    function describe() { return 'Turned ' + Math.round(G.wrapDeg(yaw)) + '° round the body, ' + Math.round(pitch) + '° up or down.'; }

    // Orbit by pointer. Sideways drags turn the view; on touch screens an up-and-down drag scrolls the page.
    let drag = null;
    canvas.addEventListener('pointerdown', function (e) {
      drag = { x: e.clientX, y: e.clientY, yaw: yaw, pitch: pitch, id: e.pointerId };
      canvas.setPointerCapture(e.pointerId);
      cancelAnimationFrame(tween);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      yaw = drag.yaw + (e.clientX - drag.x) * 0.5;
      pitch = Math.max(-90, Math.min(90, drag.pitch - (e.clientY - drag.y) * 0.5));
      draw();
    });
    const end = function () { if (drag) { drag = null; changed(); } };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('keydown', function (e) {
      const k = e.key, s = e.shiftKey ? 2 : 8;
      if (k === 'ArrowLeft') yaw -= s; else if (k === 'ArrowRight') yaw += s;
      else if (k === 'ArrowUp') pitch = Math.max(-90, pitch - s); else if (k === 'ArrowDown') pitch = Math.min(90, pitch + s);
      else return;
      e.preventDefault(); draw(); changed();
    });

    return { update: update, draw: draw, setView: setView, describe: describe, VIEWS: VIEWS };
  }

  return { create: create, VIEWS: VIEWS };
});
