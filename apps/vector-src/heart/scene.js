/* heart/scene: the 3D heart, drawn with Three.js (r170, a pinned local copy
   passed in by ui/app once it has loaded).

   The walls are see-through so the conduction system shows inside. Every
   colour is recomputed for the playhead time t from the strip on screen:
   which atrial event and which beat are under way, and how far activation
   has spread (heart/activation). The heart sits in the same body coordinates
   as the heart vector, so the arrow inside it is H(t) itself.

   Three.js is y-up; the model is y-down (toward the feet). m2t converts. */
Vector.define('heart/scene', ['heart/anatomy', 'heart/activation', 'model/geometry', 'model/physiology'], function (A, AC, G, PH) {
  'use strict';
  const m2t = function (p) { return [p[0], -p[1], p[2]]; };
  const DEG = Math.PI / 180;

  const PALETTE = {
    modern: {
      ventricle: [0.83, 0.47, 0.47], atrium: [0.86, 0.58, 0.55], active: [1.0, 0.74, 0.18], front: [1.0, 0.95, 0.72],
      conduction: [0.36, 0.24, 0.40], condActive: [1.0, 0.45, 0.0], block: [0.80, 0.12, 0.10], vessel: [0.62, 0.66, 0.74],
      injury: [0.75, 0.05, 0.08], lead: [0.25, 0.27, 0.30], spike: [0.10, 0.40, 1.0], h: 0x15201a, mean: 0x1463ff,
      wall: 0.40, atrialWall: 0.34, vesselWall: 0.22, label: '#15201a', labelBg: 'rgb(255 255 255 / 0.82)'
    },
    terminal: {
      ventricle: [0.05, 0.42, 0.20], atrium: [0.05, 0.36, 0.18], active: [0.55, 1.0, 0.35], front: [0.95, 1.0, 0.75],
      conduction: [0.45, 0.62, 0.50], condActive: [1.0, 0.90, 0.0], block: [1.0, 0.33, 0.33], vessel: [0.20, 0.36, 0.28],
      injury: [1.0, 0.30, 0.30], lead: [0.6, 0.7, 0.65], spike: [0.0, 0.9, 1.0], h: 0xe9f1eb, mean: 0x00e5ff,
      wall: 0.42, atrialWall: 0.36, vesselWall: 0.25, label: '#e9f1eb', labelBg: 'rgb(0 0 0 / 0.72)'
    }
  };
  const VIEWS = {
    angled: { yaw: 24, pitch: 12, label: '3D' },
    front: { yaw: 0, pitch: 0, label: 'Front' },
    lao: { yaw: 45, pitch: 0, label: 'LAO 45°' },
    feet: { yaw: 0, pitch: -89, label: 'From the feet' },
    side: { yaw: 90, pitch: 0, label: 'Left side' }
  };

  const clamp01 = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
  const mix3 = function (a, b, k, out, o) { out[o] = a[0] + (b[0] - a[0]) * k; out[o + 1] = a[1] + (b[1] - a[1]) * k; out[o + 2] = a[2] + (b[2] - a[2]) * k; };

  function create(container, THREE, opts) {
    opts = opts || {};
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const canvas = renderer.domElement;
    canvas.className = 'heart-canvas';
    canvas.setAttribute('role', 'img');
    canvas.tabIndex = 0;
    container.appendChild(canvas);
    const labelLayer = document.createElement('div');
    labelLayer.className = 'heart-labels';
    labelLayer.setAttribute('aria-hidden', 'true');
    container.appendChild(labelLayer);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    const DIST = 9.8;
    let yaw = VIEWS.angled.yaw, pitch = VIEWS.angled.pitch, tween = 0;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const LOOK = (function () {
      const c = [0, 0, 0];
      A.CHAMBERS.forEach(function (ch) { const m = m2t(A.toModel(ch.center)); c[0] += m[0] / 4; c[1] += m[1] / 4; c[2] += m[2] / 4; });
      return c;
    })();
    const LIGHT = new THREE.Vector3(-0.35, 0.65, 0.68).normalize();

    let theme = 'modern', pal = PALETTE.modern;
    let params = null, built = null, strip = null, showLabels = true, showVector = true;

    // ---------- geometry ----------
    function shadeOf(geo) {
      const n = geo.attributes.normal, out = new Float32Array(n.count);
      for (let i = 0; i < n.count; i++) {
        const d = n.getX(i) * LIGHT.x + n.getY(i) * LIGHT.y + n.getZ(i) * LIGHT.z;
        out[i] = 0.62 + 0.38 * Math.abs(d);     // both faces lit: the walls are see-through
      }
      return out;
    }
    function wall(ch, opacity) {
      const geo = new THREE.SphereGeometry(1, 56, 36);
      const pos = geo.attributes.position, model = [];
      for (let i = 0; i < pos.count; i++) {
        const u = [pos.getX(i), pos.getY(i), pos.getZ(i)];
        const m = A.toModel(A.surface(ch, u, params));
        model.push(m);
        const t = m2t(m);
        pos.setXYZ(i, t[0], t[1], t[2]);
      }
      geo.computeVertexNormals();
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: opacity, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 2;
      return { id: ch.id, mesh: mesh, model: model, shade: shadeOf(geo) };
    }
    function tube(pts, r, segs) {
      const curve = new THREE.CatmullRomCurve3(pts.map(function (p) { const t = m2t(A.toModel(p)); return new THREE.Vector3(t[0], t[1], t[2]); }));
      const geo = new THREE.TubeGeometry(curve, segs || 40, r, 8, false);
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
      return geo;
    }
    function ball(p, r) {
      const geo = new THREE.SphereGeometry(r, 16, 12);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }));
      mesh.renderOrder = 4;
      const t = m2t(A.toModel(p));
      mesh.position.set(t[0], t[1], t[2]);
      return mesh;
    }
    function arrowMesh(color, opacity) {
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: color, transparent: opacity < 1, opacity: opacity, depthTest: false });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 12), mat);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.42, 16), mat);
      g.add(shaft); g.add(head);
      g.renderOrder = 5;
      shaft.renderOrder = head.renderOrder = 5;
      g.userData = { shaft: shaft, head: head, mat: mat };
      return g;
    }
    function setArrow(g, v, k) {
      const len = G.norm(v) * k;
      g.visible = len > 0.05;
      if (!g.visible) return;
      const t = m2t(G.unit(v));
      const dir = new THREE.Vector3(t[0], t[1], t[2]);
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const head = Math.min(0.42, len * 0.45);
      g.userData.shaft.scale.set(1, Math.max(0.001, len - head), 1);
      g.userData.shaft.position.set(0, (len - head) / 2, 0);
      g.userData.head.scale.set(1, head / 0.42, 1);
      g.userData.head.position.set(0, len - head / 2, 0);
    }

    function build() {
      if (built) { scene.remove(built.root); built.root.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
      const root = new THREE.Group();
      const walls = {};
      A.CHAMBERS.forEach(function (ch) {
        const w = wall(ch, ch.id === 'lv' || ch.id === 'rv' ? pal.wall : pal.atrialWall);
        walls[ch.id] = w; root.add(w.mesh);
      });
      const vessels = A.VESSELS.map(function (v) {
        const geo = tube(v.pts, v.r, 30);
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: pal.vesselWall, depthWrite: false }));
        mesh.renderOrder = 1;
        const c = geo.attributes.color, sh = shadeOf(geo);
        for (let i = 0; i < c.count; i++) c.setXYZ(i, pal.vessel[0] * sh[i], pal.vessel[1] * sh[i], pal.vessel[2] * sh[i]);
        root.add(mesh);
        return mesh;
      });
      const paths = A.PATHS.concat(A.PURKINJE).map(function (p) {
        const geo = tube(p.pts, p.role === 'purkinje' ? 0.03 : 0.055, p.role === 'purkinje' ? 20 : 40);
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false }));
        mesh.renderOrder = 3;      // drawn over the see-through walls, like an X-ray
        root.add(mesh);
        return { id: p.id, role: p.role, feed: p.feed, mesh: mesh, rings: geo.parameters.tubularSegments + 1, per: geo.parameters.radialSegments + 1 };
      });
      const sa = ball(A.SITES.sa, 0.14), avn = ball(A.SITES.avn, 0.13);
      root.add(sa); root.add(avn);
      const leadGeo = tube(A.LEAD, 0.035, 50);
      const lead = new THREE.Mesh(leadGeo, new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false }));
      lead.renderOrder = 3;
      const tip = ball(A.SITES.rvApex, 0.09);
      root.add(lead); root.add(tip);
      const focus = ball(A.SITES.vtFocus, 0.11), escape = ball(A.SITES.escapeFocus, 0.1);
      root.add(focus); root.add(escape);
      const hArrow = arrowMesh(pal.h, 1), meanArrow = arrowMesh(pal.mean, 0.45);
      root.add(meanArrow); root.add(hArrow);
      scene.add(root);
      // Activation order, ventricles and atria.
      const vPts = walls.lv.model.concat(walls.rv.model);
      const vCh = walls.lv.model.map(function () { return 'lv'; }).concat(walls.rv.model.map(function () { return 'rv'; }));
      const aPts = walls.ra.model.concat(walls.la.model);
      const aCh = walls.ra.model.map(function () { return 'ra'; }).concat(walls.la.model.map(function () { return 'la'; }));
      // Injury weights per ventricular point: how squarely it faces each territory's injury direction.
      // Measured from the ventricles' centre, so each territory is the wall facing that way.
      const vc = [0, 0, 0];
      vPts.forEach(function (p) { vc[0] += p[0] / vPts.length; vc[1] += p[1] / vPts.length; vc[2] += p[2] / vPts.length; });
      const injury = {};
      Object.keys(PH.INJURY_DIRS).forEach(function (k) {
        const d = PH.INJURY_DIRS[k];
        injury[k] = new Float32Array(vPts.length);
        vPts.forEach(function (p, i) {
          const c = G.dot(G.unit([p[0] - vc[0], p[1] - vc[1], p[2] - vc[2]]), d);
          const x = clamp01((c - 0.25) / 0.5);
          injury[k][i] = x * x * (3 - 2 * x);
        });
      });
      // Flutter: each atrial point's angle round the tricuspid annulus.
      const tv = A.toModel(A.SITES.tvCenter), rvC = A.toModel(A.chamber('rv').center);
      const ax = G.unit([rvC[0] - tv[0], rvC[1] - tv[1], rvC[2] - tv[2]]);
      const e1 = G.unit([ax[1], -ax[0], 0]), e2 = [ax[1] * e1[2] - ax[2] * e1[1], ax[2] * e1[0] - ax[0] * e1[2], ax[0] * e1[1] - ax[1] * e1[0]];
      const angle = new Float32Array(aPts.length);
      aPts.forEach(function (p, i) {
        const d = [p[0] - tv[0], p[1] - tv[1], p[2] - tv[2]];
        angle[i] = (Math.atan2(G.dot(d, e2), G.dot(d, e1)) / (2 * Math.PI) + 1) % 1;
      });
      built = {
        root: root, walls: walls, vessels: vessels, paths: paths, sa: sa, avn: avn, lead: lead, tip: tip, focus: focus, escape: escape,
        hArrow: hArrow, meanArrow: meanArrow, vPts: vPts, vCh: vCh, aPts: aPts, aCh: aCh, injury: injury, angle: angle,
        vFrac: {}, aFrac: {}, key: anatomyKey(params)
      };
      buildLabels();
    }
    function anatomyKey(p) { return p ? [p.lvh, p.rvh, p.rae, p.lae].map(function (x) { return Math.round((x || 0) * 10); }).join(',') : ''; }
    function vFrac(pattern) {
      if (!built.vFrac[pattern.id]) built.vFrac[pattern.id] = AC.fractions(built.vPts, pattern.sources, built.vCh);
      return built.vFrac[pattern.id];
    }
    function aFrac(kind) {
      if (!built.aFrac[kind]) built.aFrac[kind] = AC.atrialFractions(built.aPts, built.aCh, kind);
      return built.aFrac[kind];
    }

    // ---------- labels ----------
    let labelEls = [];
    function buildLabels() {
      labelLayer.textContent = '';
      const order = A.LABELS.filter(function (l) { return l.id.length === 2; }).concat(A.LABELS.filter(function (l) { return l.id.length !== 2; }));
      labelEls = order.map(function (l) {
        const e = document.createElement('span');
        e.className = 'heart-label' + (l.id.length === 2 ? ' chamber' : '');
        e.textContent = l.text;
        labelLayer.appendChild(e);
        const t = m2t(A.toModel(l.at));
        return { el: e, v: new THREE.Vector3(t[0], t[1], t[2]) };
      });
    }
    function placeLabels(w, h) {
      labelLayer.hidden = !showLabels;
      if (!showLabels) return;
      // Chamber names first, then the conduction labels; a label that would
      // overlap one already placed is hidden for this view.
      const v = new THREE.Vector3(), boxes = [];
      labelEls.forEach(function (l) {
        v.copy(l.v).project(camera);
        const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h;
        if (!l.w) { l.w = l.el.offsetWidth || 60; l.h = l.el.offsetHeight || 18; }
        const b = [x - l.w / 2 - 2, y - l.h / 2 - 1, x + l.w / 2 + 2, y + l.h / 2 + 1];
        const hit = boxes.some(function (o) { return b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]; });
        l.el.style.visibility = hit ? 'hidden' : 'visible';
        if (!hit) boxes.push(b);
        l.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%, -50%)';
      });
    }

    // ---------- colouring for time t ----------
    function latest(list, key, t, lead) { let x = null; for (let i = 0; i < list.length; i++) if (list[i][key] - (lead || 0) <= t) x = list[i]; return x; }

    function paint(t) {
      if (!built || !strip) return;
      const r = strip.params;
      const P = pal;
      // Beats that can still be showing (activation or repolarisation) at t.
      const beats = strip.beats.filter(function (b) { return b.qrsOn - 0.06 <= t && t <= b.tOff + 0.1; });
      // ----- ventricles -----
      const nL = built.walls.lv.model.length;
      const vIntensity = new Float32Array(built.vPts.length), vFront = new Float32Array(built.vPts.length);
      beats.forEach(function (b) {
        const pat = AC.patternFor(r, b.kind);
        const f = vFrac(pat), dur = b.qrsOff - b.qrsOn, td = b.tOff - b.tOn;
        for (let i = 0; i < f.length; i++) {
          const ta = b.qrsOn + f[i] * dur * 0.92;
          const on = clamp01((t - ta) / 0.010);
          if (on <= 0) continue;
          const rf = pat.reverse ? 1 - f[i] : f[i];
          const tr = b.tOn + (0.15 + 0.7 * rf) * td;
          const off = clamp01((t - tr) / (0.25 * td));
          const v = on * (1 - off);
          if (v > vIntensity[i]) vIntensity[i] = v;
          const fr = Math.exp(-Math.max(0, t - ta) / 0.018) * on;
          if (fr > vFront[i]) vFront[i] = fr;
        }
      });
      // Ventricular fibrillation: patches of muscle fire out of step with each other.
      if (strip.vf) {
        for (let i = 0; i < vIntensity.length; i++) {
          const q = built.vPts[i];
          const s = Math.sin(5.1 * q[0] + 31 * t) + Math.sin(4.3 * q[1] - 27 * t + 1.7) + Math.sin(6.2 * q[2] + 23 * t + 0.6);
          vIntensity[i] = Math.max(vIntensity[i], clamp01(0.5 + 0.3 * s));
        }
      }
      // Injury tint: strong during the ST segment and T wave, faint otherwise.
      const inST = beats.some(function (b) { return t >= b.qrsOff && t <= b.tEnd; });
      const inj = new Float32Array(built.vPts.length);
      Object.keys(built.injury).forEach(function (k) {
        const amt = (r.st && r.st[k]) || 0;
        if (amt <= 0.04) return;
        const w = built.injury[k], s = Math.min(1, amt * 3.5) * (inST ? 0.9 : 0.45);
        for (let i = 0; i < inj.length; i++) inj[i] = Math.max(inj[i], w[i] * s);
      });
      ['lv', 'rv'].forEach(function (id, wi) {
        const w = built.walls[id], c = w.mesh.geometry.attributes.color, off = wi ? nL : 0, out = c.array;
        const tmp = [0, 0, 0];
        for (let i = 0; i < w.model.length; i++) {
          const j = off + i, sh = w.shade[i];
          mix3(P.ventricle, P.active, vIntensity[j], tmp, 0);
          if (vFront[j] > 0) mix3(tmp, P.front, vFront[j] * 0.8, tmp, 0);
          if (inj[j] > 0) mix3(tmp, P.injury, inj[j], tmp, 0);
          const lit = 1 - 0.38 * (1 - sh) * (1 - vIntensity[j]);
          out[i * 3] = tmp[0] * lit; out[i * 3 + 1] = tmp[1] * lit; out[i * 3 + 2] = tmp[2] * lit;
        }
        c.needsUpdate = true;
      });
      // ----- atria -----
      const nRA = built.walls.ra.model.length;
      const aI = new Float32Array(built.aPts.length), aF = new Float32Array(built.aPts.length);
      if (strip.flutter) {
        const fl = strip.flutter, ph = ((t - fl.t0) / fl.cycle % 1 + 1) % 1;
        for (let i = 0; i < aI.length; i++) {
          const lag = built.aCh[i] === 'la' ? 0.25 : 0;
          let d = ((built.angle[i] + lag - ph) % 1 + 1) % 1;        // 0 just behind the front
          d = 1 - d;
          aI[i] = d < 0.45 ? 1 - d / 0.45 : 0;
          aF[i] = d < 0.06 ? 1 - d / 0.06 : 0;
        }
      } else if (strip.fib) {
        for (let i = 0; i < aI.length; i++) {
          const p = built.aPts[i];
          const ph = Math.sin(p[0] * 3.1 + t * 2.3) + Math.sin(p[1] * 2.7 - t * 1.7) + Math.sin(p[2] * 3.7 + t * 2.9);
          const x = ((t * 7.5 + ph * 0.6) % 1 + 1) % 1;
          aI[i] = x < 0.35 ? 1 - x / 0.35 : 0;
        }
      } else {
        strip.atrial.forEach(function (a) {
          if (t < a.t || t > a.t + a.dur + 0.45) return;
          const f = aFrac(a.kind);
          for (let i = 0; i < f.length; i++) {
            const ta = a.t + f[i] * a.dur * 0.9;
            const on = clamp01((t - ta) / 0.012);
            if (on <= 0) continue;
            const off = clamp01((t - (a.t + a.dur + 0.08 + f[i] * 0.1)) / 0.2);   // atrial repolarisation, hidden in the QRS on paper
            const v = on * (1 - off);
            if (v > aI[i]) aI[i] = v;
            const fr = Math.exp(-(t - ta) / 0.02) * on;
            if (fr > aF[i]) aF[i] = fr;
          }
        });
      }
      ['ra', 'la'].forEach(function (id, wi) {
        const w = built.walls[id], c = w.mesh.geometry.attributes.color, off = wi ? nRA : 0, out = c.array;
        const tmp = [0, 0, 0];
        for (let i = 0; i < w.model.length; i++) {
          const j = off + i, sh = w.shade[i];
          mix3(P.atrium, P.active, aI[j], tmp, 0);
          if (aF[j] > 0) mix3(tmp, P.front, aF[j] * 0.8, tmp, 0);
          const lit = 1 - 0.38 * (1 - sh) * (1 - aI[j]);
          out[i * 3] = tmp[0] * lit; out[i * 3 + 1] = tmp[1] * lit; out[i * 3 + 2] = tmp[2] * lit;
        }
        c.needsUpdate = true;
      });
      // ----- conduction system -----
      const b = latest(strip.beats, 'qrsOn', t, 0.06);
      const live = b && t <= b.tOff ? b : null;
      const conducted = live && live.kind === 'conducted';
      const pat = live ? AC.patternFor(r, live.kind) : AC.patternFor(r, 'conducted');
      const blockedPaths = {};
      pat.blocked.forEach(function (id) { blockedPaths[id] = true; });
      const a = latest(strip.atrial, 't', t);
      const aLive = a && t <= a.t + a.dur + 0.5 ? a : null;
      // Was this P wave conducted? (the next QRS follows it within a PR interval)
      let pBlocked = false;
      if (aLive && !strip.flutter && !strip.fib && aLive.kind !== 'retro') {
        const nxt = strip.beats.filter(function (x) { return x.qrsOn > aLive.t; })[0];
        pBlocked = !nxt || nxt.qrsOn - aLive.t > 0.45 || nxt.kind !== 'conducted' || (r.av && r.av.mode === 'chb');
      }
      const blockAtHis = r.av && r.av.mode === 'mobitz2';
      const W = {
        'internodal-a': aLive && aLive.kind === 'sinus' ? [aLive.t, aLive.t + 0.6 * aLive.dur, aLive.t + aLive.dur + 0.3] : null,
        'internodal-p': aLive && aLive.kind === 'sinus' ? [aLive.t, aLive.t + 0.6 * aLive.dur, aLive.t + aLive.dur + 0.3] : null,
        bachmann: aLive && aLive.kind === 'sinus' ? [aLive.t, aLive.t + 0.35 * aLive.dur, aLive.t + aLive.dur + 0.3] : null
      };
      const hisT = conducted ? [live.qrsOn - 0.045, live.qrsOn - 0.03, live.tOn] : null;
      const bbT = conducted ? [live.qrsOn - 0.03, live.qrsOn - 0.008, live.tOn] : null;
      const fasT = conducted ? [live.qrsOn - 0.012, live.qrsOn + 0.006, live.tOn] : null;
      const pkT = conducted ? [live.qrsOn - 0.004, live.qrsOn + 0.014, live.tOn] : null;
      // A blocked P stops in the AV node (or below the His bundle in Mobitz II).
      let hisStop = 1;
      let hisW = hisT;
      if (!conducted && pBlocked && blockAtHis && aLive) { hisW = [aLive.t + aLive.dur + 0.06, aLive.t + aLive.dur + 0.075, aLive.t + aLive.dur + 0.35]; hisStop = 0.45; }
      built.paths.forEach(function (p) {
        let w = W[p.id] || null, stop = 1;
        if (p.role === 'his') { w = hisW; stop = hisStop; }
        else if (p.role === 'rb' || p.role === 'lb') w = bbT;
        else if (p.role === 'laf' || p.role === 'lpf') w = fasT;
        else if (p.role === 'purkinje') w = blockedPaths[p.feed] ? null : pkT;   // fed by a blocked fascicle: reached late, through muscle
        const blocked = !!blockedPaths[p.id] && (!live || live.kind === 'conducted');
        if (blocked) stop = 0.25;
        paintPath(p, w, t, stop, blocked);
      });
      // Nodes.
      const saOn = aLive && aLive.kind === 'sinus' && !strip.flutter && !strip.fib ? Math.exp(-Math.max(0, t - aLive.t) / 0.06) * (t >= aLive.t ? 1 : 0) : 0;
      setColor(built.sa, mixC(P.conduction, P.condActive, Math.max(saOn, 0.15)));
      let avOn = 0, avBlock = 0;
      if (aLive && !strip.flutter && !strip.fib) {
        const tIn = aLive.kind === 'retro' ? aLive.t - 0.03 : aLive.t + 0.6 * aLive.dur;
        const tOut = conducted && live.qrsOn > aLive.t ? live.qrsOn - 0.045 : aLive.t + aLive.dur + 0.06;
        if (t >= tIn && t <= tOut + 0.03) avOn = 0.6 + 0.4 * Math.sin((t - tIn) * 40);
        if (pBlocked && !blockAtHis && t > aLive.t + aLive.dur + 0.02 && t < aLive.t + aLive.dur + 0.3) avBlock = 1;
      }
      if (live && live.kind === 'conducted' && strip.params.rhythm === 'junctional' && t >= live.qrsOn - 0.06 && t < live.qrsOn) avOn = 1;
      if (strip.fib || strip.flutter) avOn = Math.max(avOn, 0.35 + 0.35 * Math.max(0, Math.sin(t * 37)));
      setColor(built.avn, avBlock ? P.block : mixC(P.conduction, P.condActive, avOn));
      // Pacing lead, foci.
      const paced = strip.beats.some(function (x) { return x.kind === 'paced'; });
      built.lead.visible = built.tip.visible = paced;
      if (paced) {
        const sp = strip.spikes.some(function (s) { return Math.abs(t - s.t) < 0.02; });
        const lc = built.lead.geometry.attributes.color;
        for (let i = 0; i < lc.count; i++) lc.setXYZ(i, P.lead[0], P.lead[1], P.lead[2]);
        lc.needsUpdate = true;
        setColor(built.tip, sp ? P.spike : P.lead);
        built.tip.scale.setScalar(sp ? 1.8 : 1);
      }
      const vtOn = strip.beats.some(function (x) { return x.kind === 'vent' || x.kind === 'tdp'; });
      built.focus.visible = vtOn;
      if (vtOn) { const fx = live && (live.kind === 'vent' || live.kind === 'tdp') ? Math.exp(-Math.max(0, t - live.qrsOn) / 0.05) * (t >= live.qrsOn - 0.005 ? 1 : 0) : 0; setColor(built.focus, mixC(P.block, P.front, fx)); built.focus.scale.setScalar(1 + fx); }
      const escOn = strip.beats.some(function (x) { return x.kind === 'escape'; });
      built.escape.visible = escOn;
      if (escOn) { const fx = live && live.kind === 'escape' ? Math.exp(-Math.max(0, t - live.qrsOn) / 0.05) * (t >= live.qrsOn - 0.005 ? 1 : 0) : 0; setColor(built.escape, mixC(P.block, P.front, fx)); built.escape.scale.setScalar(1 + fx); }
      // The heart vector.
      built.hArrow.visible = built.meanArrow.visible = showVector;
      if (showVector && opts.vector) {
        const v = opts.vector(t);
        setArrow(built.hArrow, v.H, 1.25);
        if (v.mean) setArrow(built.meanArrow, G.scale(G.unit(v.mean), 2.2), 1);
        else built.meanArrow.visible = false;
      }
    }
    function mixC(a, b, k) { const o = [0, 0, 0]; mix3(a, b, clamp01(k), o, 0); return o; }
    function setColor(mesh, c) { mesh.material.color.setRGB(c[0], c[1], c[2]); }
    function paintPath(p, w, t, stop, blocked) {
      const c = p.mesh.geometry.attributes.color, out = c.array, P = pal;
      const base = blocked ? P.block : P.conduction;
      for (let ring = 0; ring < p.rings; ring++) {
        const s = ring / (p.rings - 1);
        let k = 0;
        if (w && s <= stop) {
          const ts = w[0] + s * (w[1] - w[0]);
          if (t >= ts && t <= w[2]) k = Math.max(0.55, Math.exp(-(t - ts) / 0.03));
          else if (t > w[2] && t <= w[2] + 0.15) k = 0.55 * (1 - (t - w[2]) / 0.15);
        }
        const col = blocked && s > stop ? P.block : null;
        const r = col ? col : [base[0] + (P.condActive[0] - base[0]) * k, base[1] + (P.condActive[1] - base[1]) * k, base[2] + (P.condActive[2] - base[2]) * k];
        for (let j = 0; j < p.per; j++) { const i = (ring * p.per + j) * 3; out[i] = r[0]; out[i + 1] = r[1]; out[i + 2] = r[2]; }
      }
      c.needsUpdate = true;
    }

    // ---------- camera ----------
    function placeCamera() {
      const cp = Math.cos(pitch * DEG), sp = Math.sin(pitch * DEG);
      camera.position.set(DIST * cp * Math.sin(yaw * DEG), DIST * sp, DIST * cp * Math.cos(yaw * DEG));
      camera.up.set(0, 1, 0);
      camera.lookAt(LOOK[0], LOOK[1], LOOK[2]);
    }
    let w = 0, h = 0;
    function resize() {
      const nw = Math.max(240, container.clientWidth), nh = Math.round(Math.max(280, Math.min(520, nw * 0.78)));
      if (nw === w && nh === h) return;
      w = nw; h = nh;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    let lastT = 0;
    function render(t) {
      if (t != null) lastT = t;
      resize();
      placeCamera();
      paint(lastT);
      renderer.render(scene, camera);
      placeLabels(w, h);
    }

    function update(s, t) {
      strip = s;
      const key = anatomyKey(s.params);
      if (!built || built.key !== key) { params = s.params; build(); }
      render(t);
    }
    function setTheme(name) {
      theme = PALETTE[name] ? name : 'modern';
      pal = PALETTE[theme];
      if (built) build();
      labelLayer.style.setProperty('--hl-ink', pal.label);
      labelLayer.style.setProperty('--hl-bg', pal.labelBg);
      render();
    }
    function setView(name) {
      const v = VIEWS[name];
      if (!v) return;
      cancelAnimationFrame(tween);
      if (reduced) { yaw = v.yaw; pitch = v.pitch; render(); return; }
      const y0 = yaw, p0 = pitch, dy = G.wrapDeg(v.yaw - y0), t0 = performance.now();
      const step = function (now) {
        const f = Math.min(1, (now - t0) / 420), e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
        yaw = y0 + dy * e; pitch = p0 + (v.pitch - p0) * e;
        render();
        if (f < 1) tween = requestAnimationFrame(step);
      };
      tween = requestAnimationFrame(step);
    }
    // Orbit: sideways drags turn the heart; on touch screens an up-and-down drag scrolls the page.
    let drag = null;
    canvas.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, yaw: yaw, pitch: pitch, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); cancelAnimationFrame(tween); });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      yaw = drag.yaw - (e.clientX - drag.x) * 0.5;
      pitch = Math.max(-89, Math.min(89, drag.pitch + (e.clientY - drag.y) * 0.5));
      render();
    });
    const end = function () { drag = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('keydown', function (e) {
      const s = e.shiftKey ? 2 : 8;
      if (e.key === 'ArrowLeft') yaw += s; else if (e.key === 'ArrowRight') yaw -= s;
      else if (e.key === 'ArrowUp') pitch = Math.min(89, pitch + s); else if (e.key === 'ArrowDown') pitch = Math.max(-89, pitch - s);
      else return;
      e.preventDefault(); render();
    });

    return {
      update: update, render: render, setTheme: setTheme, setView: setView, canvas: canvas,
      setLabels: function (on) { showLabels = on; render(); },
      setVector: function (on) { showVector = on; render(); },
      pattern: function (s, t) { const b = latest(s.beats, 'qrsOn', t, 0.06); return AC.patternFor(s.params, b ? b.kind : 'conducted'); }
    };
  }

  return { create: create, VIEWS: VIEWS, PALETTE: PALETTE };
});
