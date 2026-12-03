/* ecgpaper/calipers: draggable calipers over the paper.
   Time calipers measure an interval in ms (and the rate it implies);
   amplitude calipers measure a height in mV. "March" repeats the time
   interval across the whole strip, the way you march out P waves with real
   dividers. The arms are real buttons laid over the canvas: drag them, or
   focus one and use the arrow keys (Shift for larger steps). */
Vector.define('ecgpaper/calipers', [], function () {
  'use strict';

  function el(tag, cls, parent) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }

  function create(layer, onChange) {
    const st = { mode: 'off', march: false, x1: 0, x2: 0, y1: 0, y2: 0, anchorX: 0 };
    let lay = null, ppm = 4;
    const marchBox = el('div', 'cal-march', layer);
    const lineA = el('div', 'cal-line', layer), lineB = el('div', 'cal-line', layer);
    const bar = el('div', 'cal-bar', layer);
    const handleA = el('button', 'cal-handle', layer), handleB = el('button', 'cal-handle', layer);
    const readout = el('div', 'cal-readout', layer);
    handleA.type = handleB.type = 'button';
    readout.setAttribute('aria-hidden', 'true');

    function reading() {
      if (!lay) return null;
      if (st.mode === 'time') {
        const ms = Math.abs(st.x2 - st.x1) / lay.speed * 1000;
        return { mode: 'time', ms: ms, bpm: ms > 0 ? 60000 / ms : null, mm: Math.abs(st.x2 - st.x1) };
      }
      if (st.mode === 'amp') {
        const mm = Math.abs(st.y2 - st.y1);
        return { mode: 'amp', mV: mm / lay.gain, mm: mm };
      }
      return null;
    }
    function text(r) {
      if (!r) return '';
      if (r.mode === 'time') return Math.round(r.ms) + ' ms' + (r.bpm ? ' · ' + Math.round(r.bpm) + '/min' : '');
      return (Math.round(r.mV * 100) / 100).toFixed(2) + ' mV · ' + (Math.round(r.mm * 10) / 10) + ' mm';
    }

    function render() {
      const on = st.mode !== 'off' && lay;
      [lineA, lineB, handleA, handleB, readout, bar].forEach(function (e) { e.hidden = !on; });
      marchBox.hidden = !(on && st.mode === 'time' && st.march);
      layer.classList.toggle('cal-time', st.mode === 'time');
      layer.classList.toggle('cal-amp', st.mode === 'amp');
      if (!on) { onChange && onChange(null); return; }
      const px = function (mm) { return mm * ppm + 'px'; };
      if (st.mode === 'time') {
        lineA.style.cssText = 'left:' + px(st.x1) + ';top:0;bottom:0;';
        lineB.style.cssText = 'left:' + px(st.x2) + ';top:0;bottom:0;';
        const top = 1.2;
        handleA.style.cssText = 'left:' + px(st.x1) + ';top:' + px(top) + ';';
        handleB.style.cssText = 'left:' + px(st.x2) + ';top:' + px(top) + ';';
        const a = Math.min(st.x1, st.x2), b = Math.max(st.x1, st.x2);
        bar.style.cssText = 'left:' + px(a) + ';width:' + px(b - a) + ';top:' + px(top) + ';height:0;';
        readout.style.cssText = 'left:' + px((a + b) / 2) + ';top:' + px(top + 2.2) + ';';
        handleA.setAttribute('aria-label', 'Caliper arm 1 at ' + ((st.x1 - lay.x0) / lay.speed).toFixed(2) + ' s. Arrow keys move it.');
        handleB.setAttribute('aria-label', 'Caliper arm 2 at ' + ((st.x2 - lay.x0) / lay.speed).toFixed(2) + ' s. Arrow keys move it.');
        if (st.march) drawMarch();
      } else {
        lineA.style.cssText = 'top:' + px(st.y1) + ';left:0;right:0;';
        lineB.style.cssText = 'top:' + px(st.y2) + ';left:0;right:0;';
        const x = st.anchorX;
        handleA.style.cssText = 'left:' + px(x) + ';top:' + px(st.y1) + ';';
        handleB.style.cssText = 'left:' + px(x) + ';top:' + px(st.y2) + ';';
        const a = Math.min(st.y1, st.y2), b = Math.max(st.y1, st.y2);
        bar.style.cssText = 'left:' + px(x) + ';top:' + px(a) + ';height:' + px(b - a) + ';width:0;';
        readout.style.cssText = 'left:' + px(x + 4) + ';top:' + px((a + b) / 2 - 2) + ';transform:none;';
        handleA.setAttribute('aria-label', 'Amplitude caliper line 1. Arrow keys move it.');
        handleB.setAttribute('aria-label', 'Amplitude caliper line 2. Arrow keys move it.');
      }
      readout.textContent = text(reading());
      onChange && onChange(reading());
    }

    function drawMarch() {
      marchBox.textContent = '';
      const d = st.x2 - st.x1;
      if (Math.abs(d) < 1.5) return;
      const lo = lay.x0, hi = lay.width - 4;
      for (let x = st.x1; x >= lo; x -= Math.abs(d)) addTick(x);
      for (let x = st.x1 + Math.abs(d); x <= hi; x += Math.abs(d)) addTick(x);
      function addTick(x) {
        if (Math.abs(x - st.x1) < 0.01 || Math.abs(x - st.x2) < 0.01) return;
        const t = el('div', 'cal-tick', marchBox);
        t.style.left = x * ppm + 'px';
      }
    }

    function clampX(x) { return Math.max(lay.x0, Math.min(lay.width - 4, x)); }
    function clampY(y) { return Math.max(1, Math.min(lay.height - 1, y)); }

    function drag(handle, which) {
      handle.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        handle.setPointerCapture(e.pointerId);
        handle.classList.add('dragging');
        const move = function (ev) {
          const r = layer.getBoundingClientRect();
          if (st.mode === 'time') st[which === 'a' ? 'x1' : 'x2'] = clampX((ev.clientX - r.left) / ppm);
          else st[which === 'a' ? 'y1' : 'y2'] = clampY((ev.clientY - r.top) / ppm);
          render();
        };
        const up = function () {
          handle.classList.remove('dragging');
          handle.removeEventListener('pointermove', move);
          handle.removeEventListener('pointerup', up);
          handle.removeEventListener('pointercancel', up);
        };
        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', up);
        handle.addEventListener('pointercancel', up);
      });
      handle.addEventListener('keydown', function (e) {
        const step = e.shiftKey ? 1 : 0.2;   // mm: 0.2 mm = 8 ms at 25 mm/s
        let dx = 0, dy = 0;
        if (e.key === 'ArrowLeft') dx = -step; else if (e.key === 'ArrowRight') dx = step;
        else if (e.key === 'ArrowUp') dy = -step; else if (e.key === 'ArrowDown') dy = step;
        else return;
        e.preventDefault();
        if (st.mode === 'time') { const k = which === 'a' ? 'x1' : 'x2'; st[k] = clampX(st[k] + (dx || dy)); }
        else { const k = which === 'a' ? 'y1' : 'y2'; st[k] = clampY(st[k] + (dy || -dx)); }
        render();
      });
    }
    drag(handleA, 'a');
    drag(handleB, 'b');

    return {
      setGeometry: function (layout, pxPerMm) {
        const first = !lay;
        const old = lay;
        lay = layout; ppm = pxPerMm;
        layer.style.width = lay.width * ppm + 'px';
        layer.style.height = lay.height * ppm + 'px';
        if (first) this.reset();
        else if (old.speed !== lay.speed) {     // keep the same times when the speed changes
          const f = lay.speed / old.speed;
          st.x1 = lay.x0 + (st.x1 - old.x0) * f; st.x2 = lay.x0 + (st.x2 - old.x0) * f;
        }
        render();
      },
      reset: function () {
        if (!lay) return;
        const r = lay.rhythm;
        st.x1 = r.x + 3.6 * lay.speed; st.x2 = st.x1 + 0.6 * lay.speed;
        st.y1 = r.base - lay.gain; st.y2 = r.base;
        st.anchorX = r.x + 4;
        render();
      },
      setMode: function (m) { st.mode = m; render(); },
      setMarch: function (b) { st.march = !!b; render(); },
      setAnchor: function (xmm) { st.anchorX = xmm; if (st.mode === 'amp') render(); },
      placeTime: function (t1, t2, seg) {     // seconds within a segment
        st.x1 = seg.x + (t1 - seg.t0) * lay.speed; st.x2 = seg.x + (t2 - seg.t0) * lay.speed; render();
      },
      placeAmp: function (mv1, mv2, seg) { st.y1 = seg.base - mv1 * lay.gain; st.y2 = seg.base - mv2 * lay.gain; render(); },
      reading: reading,
      text: function () { return text(reading()); },
      state: st
    };
  }

  return { create: create };
});
