/* model/measure: the app's own ECG measurement code. It reads only the lead
   signals (never the model's internals), the way an ECG cart's program
   would, so the tests can check that each preset really shows what it claims.

   - QRS onset and offset: global, from the spatial velocity of the eight
     independent leads (I, II, V1-V6), as the AHA/ACCF/HRS 2009 recommendations
     (Kligfield P, et al. Circulation 2007;115:1306-24, Part I) advise:
     intervals are measured across leads, from the earliest onset to the
     latest offset.
   - T end: tangent method on the root-mean-square of the eight leads.
   - P waves: bounded bumps of atrial activity outside the QRS-T windows.
   - Axis: the direction of the mean (area) QRS vector from leads I and aVF.
   Results are in ms and mV. */
Vector.define('model/measure', ['model/geometry', 'model/tangent'], function (G, Tan) {
  'use strict';
  const IND = ['I', 'II', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];

  function median(a) {
    if (!a.length) return null;
    const s = a.slice().sort(function (p, q) { return p - q; });
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  function mean(a) { return a.length ? a.reduce(function (p, q) { return p + q; }, 0) / a.length : null; }
  function sd(a) { const m = mean(a); return a.length > 1 ? Math.sqrt(a.reduce(function (p, q) { return p + (q - m) * (q - m); }, 0) / (a.length - 1)) : 0; }
  function percentile(arr, p) { const s = Array.from(arr).sort(function (a, b) { return a - b; }); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; }

  function detectSpikes(L, fs) {
    const n = L.I.length, spikes = [];
    for (let i = 1; i < n; i++) {
      let big = false;
      for (let j = 0; j < IND.length; j++) if (Math.abs(L[IND[j]][i] - L[IND[j]][i - 1]) > 1.2) { big = true; break; }
      if (big && (!spikes.length || i - spikes[spikes.length - 1] > 3)) spikes.push(i);
    }
    return spikes;
  }
  function despike(L, spikes) {
    if (!spikes.length) return L;
    const out = {};
    Object.keys(L).forEach(function (k) {
      const a = Float32Array.from(L[k]);
      spikes.forEach(function (i) {
        const lo = Math.max(0, i - 2), hi = Math.min(a.length - 1, i + 2);
        for (let j = lo + 1; j < hi; j++) a[j] = a[lo] + (a[hi] - a[lo]) * (j - lo) / (hi - lo);
      });
      out[k] = a;
    });
    return out;
  }

  function velocity(L, fs) {
    const n = L.I.length, v = new Float64Array(n);
    for (let i = 1; i < n - 1; i++) {
      let s = 0;
      for (let j = 0; j < IND.length; j++) { const d = (L[IND[j]][i + 1] - L[IND[j]][i - 1]) * fs / 2; s += d * d; }
      v[i] = Math.sqrt(s);
    }
    v[0] = v[1]; v[n - 1] = v[n - 2];
    const sm = new Float64Array(n);   // 3-sample (6 ms) smoothing
    for (let i = 0; i < n; i++) sm[i] = (v[Math.max(0, i - 1)] + v[i] + v[Math.min(n - 1, i + 1)]) / 3;
    return sm;
  }
  function rmsAt(L, i, base) {
    let s = 0;
    for (let j = 0; j < IND.length; j++) { const d = L[IND[j]][i] - (base ? base[IND[j]] : 0); s += d * d; }
    return Math.sqrt(s / IND.length);
  }
  function baselineAt(L, i0, i1) {
    const b = {};
    Object.keys(L).forEach(function (k) {
      let s = 0, c = 0;
      for (let i = Math.max(0, i0); i <= Math.min(L[k].length - 1, i1); i++) { s += L[k][i]; c++; }
      b[k] = c ? s / c : 0;
    });
    return b;
  }

  // Spatial acceleration: QRS kernels are several times sharper than T waves,
  // so their second derivative stands far above a tall T's.
  function acceleration(L, fs) {
    const n = L.I.length, a = new Float64Array(n);
    for (let i = 2; i < n - 2; i++) {
      let s = 0;
      for (let j = 0; j < IND.length; j++) { const x = L[IND[j]]; const d = (x[i + 2] - 2 * x[i] + x[i - 2]) * fs * fs / 4; s += d * d; }
      a[i] = Math.sqrt(s);
    }
    const sm = new Float64Array(n);
    for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = -2; k <= 2; k++) if (i + k >= 0 && i + k < n) { s += a[i + k]; c++; } sm[i] = s / c; }
    return sm;
  }

  function findQRS(L, fs, vel) {
    const n = vel.length;
    const acc = acceleration(L, fs);
    const amax = percentile(acc, 0.995);
    const floor = percentile(vel, 0.3);
    const thrHigh = 0.25 * amax;
    const thrLow = Math.max(1.2, 3 * floor);
    const regions = [];
    // Nothing sharper than a P wave anywhere (asystole, P-wave asystole): no QRS. P waves
    // reach a few hundred to about 1500 mV/s^2; even the bluntest sine-wave QRS is far above.
    if (amax < 2500) return { qrs: [], thrLow: thrLow };
    let i = 0;
    while (i < n) {
      if (acc[i] > thrHigh) {
        let j = i;
        while (j < n && acc[j] > thrHigh) j++;
        const last = regions[regions.length - 1];
        if (last && (i - last.b) / fs < 0.1) last.b = j; else regions.push({ a: i, b: j });
        i = j;
      } else i++;
    }
    // Keep the sharpest candidates first; nothing within 270 ms of a kept one
    // (that is the next T wave, e.g. a peaked hyperkalaemic T), then drop
    // leftovers far softer than a typical QRS.
    regions.forEach(function (rg) { let pk = 0; for (let k = rg.a; k < rg.b; k++) pk = Math.max(pk, acc[k]); rg.peak = pk; });
    const kept = [];
    regions.slice().sort(function (p, q) { return q.peak - p.peak; }).forEach(function (rg) {
      if (kept.every(function (k2) { return Math.abs(k2.a - rg.a) / fs >= 0.27; })) kept.push(rg);
    });
    const typical = percentile(kept.map(function (k2) { return k2.peak; }), 0.5);
    regions.length = 0;
    kept.filter(function (k2) { return k2.peak >= 0.45 * typical; }).sort(function (p, q) { return p.a - q.a; }).forEach(function (k2) { regions.push(k2); });
    const hold = Math.round(0.01 * fs);
    const qrs = [];
    regions.forEach(function (rg, idx) {
      const prevEnd = idx > 0 ? regions[idx - 1].b : 0;
      let on = rg.a;
      while (on > prevEnd + 1 && vel[on - 1] > thrLow) on--;
      let off = rg.b;
      const limit = idx + 1 < regions.length ? regions[idx + 1].a : n - 1;
      while (off < limit) {
        let quiet = true;
        for (let q = 0; q < hold && off + q < n; q++) if (vel[off + q] > thrLow) { quiet = false; break; }
        if (quiet) break;
        off++;
      }
      qrs.push({ on: on, off: off, complete: on > 1 && off < n - 2 });
    });
    return { qrs: qrs, thrLow: thrLow };
  }

  function tEnd(L, fs, beat, nextOn) {
    const n = L.I.length;
    const a = beat.off + Math.round(0.04 * fs);
    const b = Math.min(nextOn != null ? nextOn - Math.round(0.02 * fs) : n - 2, beat.on + Math.round(0.75 * fs), n - 2);
    if (b - a < 10) return null;
    const y = new Float64Array(b + 2);
    for (let i = a - 1; i <= b + 1 && i < n; i++) y[i] = rmsAt(L, i, beat.base);
    // The T peak is the first local maximum reaching 30% of the window's maximum,
    // so a U wave taller than a flattened T (hypokalaemia) is not read as the T.
    let top = 0;
    for (let i = a; i <= b; i++) top = Math.max(top, y[i]);
    let first = -1;
    for (let i = a + 1; i < b; i++) if (y[i] >= 0.3 * top && y[i] >= y[i - 1] && y[i] > y[i + 1]) { first = i; break; }
    const res = Tan.tangentEnd(y, a, b, 1 / fs, first > 0 ? first : null);
    if (!res || res.end > b + Math.round(0.05 * fs)) return null;
    return { peak: res.peak, end: res.end };
  }

  function findP(L, fs, blocked) {
    // Bounded atrial bumps outside QRS-T windows: RMS rises above 0.03 mV and returns below 0.002 mV on both sides.
    const n = L.I.length, out = [];
    const r = new Float64Array(n);
    for (let i = 0; i < n; i++) r[i] = blocked[i] ? -1 : rmsAt(L, i, null);
    let i = 0;
    while (i < n) {
      if (r[i] > 0.03) {
        let a = i, b = i;
        while (a > 0 && r[a - 1] >= 0.002) a--;
        while (b < n - 1 && r[b + 1] >= 0.002) b++;
        // A real P wave is followed by a flat stretch (the PR segment, or the
        // TP segment for a blocked P): ask for 16 ms of truly quiet baseline
        // after it, and quiet baseline or a T window before it. A fibrillating
        // or flutter baseline never offers that.
        const q = Math.round(0.016 * fs);
        // A depressed PR segment (pericarditis) keeps the signal off zero right
        // up to the QRS: end the P where the level stops changing instead.
        let level = false;
        const runEnd = b;
        // Only after a quiet T-P baseline, and only if the level holds all the
        // way to the QRS (a fibrillating baseline never does).
        if (b + 1 < n && r[b + 1] < 0 && a > 0 && r[a - 1] >= 0) {
          for (let e = a + Math.round(0.04 * fs); e + q < b; e++) {
            let still = true;
            for (let k = e + 1; still && k <= b; k++) if (Math.abs(r[k] - r[e]) >= 0.004) still = false;
            if (still) { b = e; level = true; break; }
          }
        }
        let flat = a - q >= 0 && b + q < n;
        for (let k = 1; flat && k <= q; k++) {
          if (r[a - k] >= 0.004) flat = false;
          if (r[b + k] < 0 || (level ? Math.abs(r[b + k] - r[b + 1]) >= 0.004 : r[b + k] >= 0.004)) flat = false;
        }
        const bounded = flat, dur = (b - a) / fs;
        if (bounded && dur >= 0.04 && dur <= 0.17) out.push({ on: a, off: b + 1 });
        i = runEnd + 1;
      } else i++;
    }
    return out;
  }

  // Q, R, S, R' labelling of one lead's QRS.
  function morphology(x, on, off, base, fs) {
    const lobes = [];
    let cur = null;
    for (let i = on; i <= off; i++) {
      const v = x[i] - base;
      const sign = v > 0.02 ? 1 : (v < -0.02 ? -1 : 0);
      if (sign === 0) { cur = null; continue; }
      if (!cur || cur.sign !== sign) { cur = { sign: sign, a: i, b: i, peak: v, at: i }; lobes.push(cur); }
      cur.b = i;
      if (Math.abs(v) > Math.abs(cur.peak)) { cur.peak = v; cur.at = i; }
    }
    // A last lobe whose peak sits at the J point is the ST shelf (injury, LBBB), not a wave.
    const lastL = lobes[lobes.length - 1];
    if (lastL && lastL.at >= off - 1) lobes.pop();
    const sig = lobes.filter(function (l) { return Math.abs(l.peak) >= 0.05; });
    // Merge neighbouring lobes of the same sign left after dropping tiny ones.
    const m = [];
    sig.forEach(function (l) {
      const last = m[m.length - 1];
      if (last && last.sign === l.sign) { last.b = l.b; if (Math.abs(l.peak) > Math.abs(last.peak)) { last.peak = l.peak; last.at = l.at; } }
      else m.push(Object.assign({}, l));
    });
    let pattern = '', q = null, r = 0, rAt = null, s = 0, rPrime = 0, rPrimeAt = null, seenR = false, rCount = 0;
    m.forEach(function (l, idx) {
      const big = Math.abs(l.peak) >= 0.5;
      if (l.sign < 0) {
        if (!seenR) {
          q = { amp: -l.peak, dur: (l.b - l.a + 1) * 1000 / fs };
          pattern += m.length === 1 ? 'QS' : (big ? 'Q' : 'q');
        } else {
          s = Math.max(s, -l.peak);
          pattern += big ? 'S' : 's';
          if (rCount > 1) pattern += "'";
        }
      } else {
        rCount++;
        if (!seenR) { seenR = true; r = l.peak; rAt = l.at; pattern += big ? 'R' : 'r'; }
        else { rPrime = Math.max(rPrime, l.peak); rPrimeAt = l.at; pattern += (big ? 'R' : 'r') + "'"; }
      }
    });
    const sLobe = m.filter(function (l) { return l.sign < 0 && seenR; });
    const lastLobe = m[m.length - 1];
    return {
      termR: lastLobe && lastLobe.sign > 0 && m.length > 1 ? lastLobe.peak : 0,
      pattern: pattern || '(flat)', q: q, r: r, rPrime: rPrime, s: s, lobes: m.length,
      rPeakTime: rAt == null ? null : ((rPrimeAt != null && rPrime > r * 0.6 ? rPrimeAt : rAt) - on) * 1000 / fs,
      rDur: m.filter(function (l) { return l.sign > 0; }).reduce(function (p, l) { return Math.max(p, (l.b - l.a + 1) * 1000 / fs); }, 0),
      sDur: sLobe.length ? (sLobe[sLobe.length - 1].b - sLobe[sLobe.length - 1].a + 1) * 1000 / fs : 0,
      notched: m.filter(function (l) { return l.sign > 0; }).some(function (l) { return hasNotch(x, l, base); })
    };
  }
  function hasNotch(x, lobe, base) {   // a dip of >= 0.05 mV inside one positive lobe
    let peak1 = -Infinity, dip = Infinity, found = false;
    for (let i = lobe.a; i <= lobe.b; i++) {
      const v = x[i] - base;
      if (v > peak1) { peak1 = v; dip = v; }
      else if (v < dip) dip = v;
      else if (v - dip >= 0.05 && peak1 - dip >= 0.05) found = true;
    }
    return found;
  }

  /* A late hump: a positive wave at the end of the QRS that rises again after a
     dip (an Osborn J wave, an epsilon wave, a Brugada r'). Searched from the
     QRS's tallest point to 30 ms after its end; returns its height above the
     baseline and how far it stands out from the dip before it (mV). */
  function lateHump(x, on, off, base, fs) {
    let pk = on;
    for (let i = on; i <= off; i++) if (x[i] > x[pk]) pk = i;
    const end = Math.min(x.length - 2, off + Math.round(0.03 * fs));
    let lo = Infinity, best = { height: 0, prom: 0 };
    for (let i = pk + 1; i <= end; i++) {
      if (x[i] < lo) lo = x[i];
      const prom = x[i] - lo;
      if (x[i] >= x[i - 1] && x[i] >= x[i + 1] && prom > best.prom) best = { height: x[i] - base, prom: prom };
    }
    return best;
  }

  function areaOf(x, a, b, base, fs) {
    let s = 0;
    for (let i = a; i <= b; i++) s += x[i] - base;
    return s * 1000 / fs;   // mV*ms
  }

  function measure(strip) {
    const fs = strip.fs;
    const raw = strip.clean;
    const spikeIdx = detectSpikes(raw, fs);
    const L = despike(raw, spikeIdx);
    const n = L.I.length;
    const vel = velocity(L, fs);
    const found = findQRS(L, fs, vel);
    const qrsList = found.qrs;
    const ms = function (i) { return i * 1000 / fs; };

    // Per beat: baseline just before QRS onset, T end.
    qrsList.forEach(function (q, i) {
      q.base = baselineAt(L, q.on - Math.round(0.014 * fs), q.on - Math.round(0.004 * fs));
      const next = qrsList[i + 1];
      q.t = tEnd(L, fs, q, next ? next.on : null);
    });

    // P waves outside QRS-T windows.
    const blocked = new Uint8Array(n);
    qrsList.forEach(function (q) {
      const a = Math.max(0, q.on - 2), b = Math.min(n - 1, q.t ? Math.ceil(q.t.end) + Math.round(0.03 * fs) : q.off + Math.round(0.35 * fs));
      for (let i = a; i <= b; i++) blocked[i] = 1;
    });
    const pList = findP(L, fs, blocked);
    qrsList.forEach(function (q, i) {
      const prevOn = i > 0 ? qrsList[i - 1].off : -1;
      const cands = pList.filter(function (p) { return p.off <= q.on + 2 && p.on > prevOn && (q.on - p.on) / fs <= 0.5; });
      q.p = cands.length ? cands[cands.length - 1] : null;
    });
    // A P wave in the last 450 ms may conduct after the record ends: not counted as blocked.
    const blockedP = pList.filter(function (p) {
      return n - p.on > Math.round(0.45 * fs) && !qrsList.some(function (q) { return q.p === p; });
    });

    const complete = qrsList.filter(function (q) { return q.complete; });
    const rr = [];
    for (let i = 1; i < qrsList.length; i++) rr.push(ms(qrsList[i].on - qrsList[i - 1].on));
    const rrMed = median(rr);
    const qrsDur = median(complete.map(function (q) { return ms(q.off - q.on); }));
    const prs = complete.filter(function (q) { return q.p; }).map(function (q) { return ms(q.on - q.p.on); });
    const qts = [], qtcB = [], qtcF = [];
    complete.forEach(function (q) {
      if (!q.t) return;
      const idx = qrsList.indexOf(q);
      const qt = (q.t.end - q.on) * 1000 / fs;
      qts.push(qt);
      const rrs = idx > 0 ? (q.on - qrsList[idx - 1].on) / fs : (rrMed ? rrMed / 1000 : null);
      if (rrs) { qtcB.push(qt / Math.sqrt(rrs)); qtcF.push(qt / Math.cbrt(rrs)); }
    });
    // Atrial rate from consecutive P waves.
    const pp = [];
    for (let i = 1; i < pList.length; i++) pp.push(ms(pList[i].on - pList[i - 1].on));
    const ppMin = pp.length ? Math.min.apply(null, pp) : null;
    const ppMed = median(pp.filter(function (x) { return x < ppMin * 1.5; }));

    // Representative beat: a complete one near the middle, preferring one with a P and a T end.
    let rep = null;
    const good = complete.filter(function (q) { return q.t; });
    const pool = good.filter(function (q) { return q.p; }).length ? good.filter(function (q) { return q.p; }) : (good.length ? good : complete);
    if (pool.length) {
      const mid = n / 2;
      rep = pool.slice().sort(function (a, b) { return Math.abs(a.on - mid) - Math.abs(b.on - mid); })[0];
    }

    const leads = {};
    let initialSlur = null, vereckei = null;
    let axis = null, pAxis = null, tAxis = null, transition = null, stSegment = null, jtPeak = null, tPeakToEnd = null;
    if (rep) {
      const b = rep.base;
      G.LEADS.concat(G.EXTRA.filter(function (k) { return L[k]; })).forEach(function (name) {
        const x = L[name];
        const mo = morphology(x, rep.on, rep.off, b[name], fs);
        mo.hump = lateHump(x, rep.on, rep.off, b[name], fs);
        const j = rep.off;
        const j60 = Math.min(n - 1, rep.off + Math.round(0.06 * fs));
        const lead = Object.assign(mo, {
          area: areaOf(x, rep.on, rep.off, b[name], fs),
          stJ: x[j] - b[name],
          st60: x[j60] - b[name]
        });
        if (rep.t) {
          const ta = rep.off + Math.round(0.4 * (rep.t.end - rep.off)), tb = Math.round(rep.t.end);
          let ext = 0;
          for (let i = ta; i <= tb; i++) { const v = x[i] - b[name]; if (Math.abs(v) > Math.abs(ext)) ext = v; }
          lead.t = ext;
          let tMax = -Infinity, tMin = Infinity, tMaxAt = 0, tMinAt = 0;
          for (let i = rep.off + Math.round(0.25 * (rep.t.end - rep.off)); i <= tb; i++) { const v = x[i] - b[name]; if (v > tMax) { tMax = v; tMaxAt = i; } if (v < tMin) { tMin = v; tMinAt = i; } }
          lead.tMax = tMax; lead.tMin = tMin; lead.tUpFirst = tMaxAt < tMinAt;
          lead.tArea = areaOf(x, rep.off, tb, b[name], fs);
          let u = 0;
          const ua = Math.round(rep.t.end) + Math.round(0.02 * fs), ub = Math.min(n - 1, Math.round(rep.t.end) + Math.round(0.25 * fs));
          const nextQ = qrsList[qrsList.indexOf(rep) + 1];
          const stopAt = nextQ ? Math.min(ub, (nextQ.p ? nextQ.p.on : nextQ.on) - 2) : ub;
          for (let i = ua; i <= stopAt; i++) u = Math.max(u, x[i] - b[name]);
          lead.u = u;
        }
        if (rep.p) {
          let ext = 0, neg = 0, negLen = 0;
          const pm = Math.round((rep.p.on + rep.p.off) / 2);
          for (let i = rep.p.on; i <= rep.p.off; i++) {
            const v = x[i] - b[name];
            if (Math.abs(v) > Math.abs(ext)) ext = v;
            if (i >= pm && v < -0.01) { neg += -v; negLen++; }
          }
          lead.p = ext;
          lead.pArea = areaOf(x, rep.p.on, rep.p.off, b[name], fs);
          lead.pTerminalNeg = neg / fs;           // mV*s (Morris index uses mm*s)
          lead.pTerminalNegDur = negLen * 1000 / fs;
          // PR segment against the T-P baseline before the P wave (PR depression in pericarditis).
          const tp = baselineAt({ x: x }, rep.p.on - Math.round(0.04 * fs), rep.p.on - Math.round(0.01 * fs)).x;
          const pr0 = rep.p.off + Math.round(0.01 * fs), pr1 = rep.on - Math.round(0.006 * fs);
          lead.prSeg = pr1 > pr0 ? baselineAt({ x: x }, pr0, pr1).x - tp : null;
        }
        leads[name] = lead;
      });
      axis = Math.atan2(leads.aVF.area / G.R32, leads.I.area) / G.DEG;
      // Initial slur (delta wave): time from QRS onset until the spatial velocity first
      // reaches half its peak. A normal QRS gets there within about 20 ms.
      let vpk = 0;
      for (let i = rep.on; i <= rep.off; i++) vpk = Math.max(vpk, vel[i]);
      let i50 = rep.on;
      while (i50 < rep.off && vel[i50] < 0.5 * vpk) i50++;
      initialSlur = ms(i50 - rep.on);
      // Brugada step 2: R onset to S nadir in each precordial lead with an RS complex.
      G.PRECORDIAL.forEach(function (name) {
        const lead = leads[name];
        if (!/R|r/.test(lead.pattern || '') || !/S|s/.test(lead.pattern || '')) return;
        let lo = 0, at = null;
        for (let i = rep.on; i <= rep.off; i++) { const v = L[name][i] - rep.base[name]; if (v < lo) { lo = v; at = i; } }
        if (at != null) lead.rsInterval = ms(at - rep.on);
      });
      // Vereckei aVR: voltage travelled in the first 40 ms (vi) and the last 40 ms (vt).
      const w40 = Math.round(0.04 * fs), xr = L.aVR;
      const travel = function (a, b) { let t = 0; for (let i = a + 1; i <= b; i++) t += Math.abs(xr[i] - xr[i - 1]); return t; };
      vereckei = { vi: travel(rep.on, rep.on + w40), vt: travel(rep.off - w40, rep.off) };
      if (rep.p) pAxis = Math.atan2(leads.aVF.pArea / G.R32, leads.I.pArea) / G.DEG;
      if (rep.t) {
        tAxis = Math.atan2(leads.aVF.tArea / G.R32, leads.I.tArea) / G.DEG;
        jtPeak = ms(rep.t.peak - rep.off);
        tPeakToEnd = ms(rep.t.end - rep.t.peak);
      }
      const pre = G.PRECORDIAL.map(function (k) { return leads[k].area; });
      for (let i = 0; i < 6; i++) if (pre[i] >= 0) { transition = 'V' + (i + 1); break; }
      if (!transition) transition = 'beyond V6';
    }

    // P axis of every P wave (multifocal atrial rhythms), and how many distinct shapes.
    const pAxes = pList.map(function (p) {
      const b0 = baselineAt(L, p.on - Math.round(0.012 * fs), p.on - 1);
      return Math.atan2(areaOf(L.aVF, p.on, p.off, b0.aVF, fs) / G.R32, areaOf(L.I, p.on, p.off, b0.I, fs)) / G.DEG;
    });
    const pShapes = [];
    pAxes.forEach(function (a) {
      if (!pShapes.some(function (c) { return Math.abs(((a - c + 540) % 360) - 180) < 25; })) pShapes.push(a);
    });

    // Per beat: width and prematurity against the median RR.
    const beatInfo = qrsList.map(function (q, i) {
      const pre = i > 0 ? ms(q.on - qrsList[i - 1].on) : null;
      const post = i + 1 < qrsList.length ? ms(qrsList[i + 1].on - q.on) : null;
      return { qrs: ms(q.off - q.on), pre: pre, post: post, hasP: !!q.p,
        premature: pre != null && rrMed != null && pre < 0.85 * rrMed, complete: q.complete };
    });

    // Chaotic or sinusoidal rhythms (VF, torsades): how often the baseline is quiet,
    // the dominant frequency, and how much the complexes' size swings.
    const chaos = chaosStats(L, vel, fs, found.thrLow);
    // No flat baseline anywhere and no separable complexes: VF or torsades. Beat-by-beat
    // intervals mean nothing there, so they are left unmeasured and the rate comes from
    // the dominant cycle.
    const chaotic = chaos.quietFrac < 0.05 && chaos.contrast != null && chaos.contrast < CHAOS_CONTRAST &&
      ((chaos.swing != null && chaos.swing > 2) || chaos.regularity < 0.5);

    // Masked autocorrelation of II for an atrial cycle (flutter waves).
    const atrialCycle = maskedCycle(L.II, blocked, fs);

    const rhythmFeatures = {
      rrCV: rr.length > 2 ? sd(rr) / mean(rr) : 0,
      prSD: prs.length > 1 ? sd(prs) : 0,
      pCount: pList.length,
      qrsCount: qrsList.length,
      blockedP: blockedP.length,
      spikes: spikeIdx.length,
      pacedFraction: qrsList.length ? qrsList.filter(function (q) {
        return spikeIdx.some(function (s) { return q.on - s >= -2 && q.on - s <= Math.round(0.02 * fs); });
      }).length / qrsList.length : 0
    };

    // Mobitz I vs II: PR of the beat before and after each blocked P wave.
    const mobitz = blockedP.map(function (p) {
      const before = qrsList.filter(function (q) { return q.on < p.on && q.p; }).pop();
      const after = qrsList.filter(function (q) { return q.on > p.off && q.p; })[0];
      return { before: before ? ms(before.on - before.p.on) : null, after: after ? ms(after.on - after.p.on) : null };
    }).filter(function (x) { return x.before != null && x.after != null; });

    if (chaotic) {
      return {
        fs: fs, chaotic: true, rate: chaos.cycleMs && chaos.regularity >= 0.5 ? 60000 / chaos.cycleMs : null, rrMedian: null, rr: [],
        atrialRate: null, atrialCycle: null, pr: null, prs: [], pDur: null, qrs: null, qt: null, qtcB: null, qtcF: null,
        axis: null, pAxis: null, tAxis: null, transition: null, jtPeak: null, tPeakToEnd: null, leads: {},
        rhythm: { rrCV: 0, prSD: 0, pCount: 0, qrsCount: 0, blockedP: 0, spikes: spikeIdx.length, pacedFraction: 0 },
        mobitz: [], beats: [], pWaves: [], pAxes: [], pShapes: 0, beatInfo: [], chaos: chaos,
        initialSlur: null, vereckei: null, rep: null, spikeTimes: spikeIdx.map(ms)
      };
    }
    return {
      fs: fs, chaotic: false,
      rate: rrMed ? 60000 / mean(rr) : null,
      rrMedian: rrMed, rr: rr,
      atrialRate: ppMed ? 60000 / ppMed : null,
      atrialCycle: atrialCycle,
      pr: median(prs), prs: prs,
      pDur: rep && rep.p ? ms(rep.p.off - rep.p.on) : null,
      qrs: qrsDur,
      qt: median(qts), qtcB: median(qtcB), qtcF: median(qtcF),
      axis: axis, pAxis: pAxis, tAxis: tAxis, transition: transition,
      jtPeak: jtPeak, tPeakToEnd: tPeakToEnd,
      leads: leads, rhythm: rhythmFeatures, mobitz: mobitz,
      beats: qrsList.map(function (q) {
        return { on: ms(q.on), off: ms(q.off), tEnd: q.t ? ms(q.t.end) : null, tPeak: q.t ? ms(q.t.peak) : null,
          pOn: q.p ? ms(q.p.on) : null, pOff: q.p ? ms(q.p.off) : null, complete: q.complete };
      }),
      pWaves: pList.map(function (p) { return { on: ms(p.on), off: ms(p.off) }; }),
      pAxes: pAxes, pShapes: pShapes.length, beatInfo: beatInfo, chaos: chaos,
      initialSlur: initialSlur, vereckei: vereckei,
      rep: rep ? qrsList.indexOf(rep) : null,
      spikeTimes: spikeIdx.map(ms)
    };
  }

  const CHAOS_CONTRAST = 7;
  function chaosStats(L, vel, fs, thr) {
    const n = vel.length;
    // Dominant frequency: the strongest autocorrelation peak (100-400 ms lag) of the
    // lead with the most energy; its height says how regular the rhythm is.
    let bestLead = 'II', bestE = 0;
    G.LEADS.forEach(function (k) { let e = 0; const x = L[k]; for (let i = 0; i < n; i++) e += x[i] * x[i]; if (e > bestE) { bestE = e; bestLead = k; } });
    const x = L[bestLead];
    let m = 0;
    for (let i = 0; i < n; i++) m += x[i];
    m /= n;
    let lagBest = null, rBest = -1, r0 = 0;
    for (let i = 0; i < n; i++) r0 += (x[i] - m) * (x[i] - m);
    let prev = 1, rising = false;
    for (let lag = Math.round(0.1 * fs); lag <= Math.round(0.4 * fs); lag++) {
      let s = 0;
      for (let i = 0; i + lag < n; i++) s += (x[i] - m) * (x[i + lag] - m);
      const r = r0 > 0 ? s / r0 : 0;
      if (r > prev) rising = true;
      if (rising && r > rBest) { rBest = r; lagBest = lag; }
      prev = r;
    }
    // Size swing: peak-to-peak in 0.5 s windows of the same lead; the ratio of the 90th to the 10th percentile.
    const win = Math.round(0.5 * fs), amps = [];
    for (let a = 0; a + win <= n; a += Math.round(win / 2)) {
      let lo = Infinity, hi = -Infinity;
      for (let i = a; i < a + win; i++) { lo = Math.min(lo, x[i]); hi = Math.max(hi, x[i]); }
      amps.push(hi - lo);
    }
    const p10 = amps.length ? percentile(amps, 0.1) : 0, p90 = amps.length ? percentile(amps, 0.9) : 0;
    let pk = 0;
    for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(x[i] - m));
    // Quiet baseline: the share of 40 ms stretches where no lead moves by 0.05 mV.
    const w = Math.round(0.04 * fs);
    let quiet = 0, total = 0;
    for (let a = 0; a + w <= n; a += w) {
      total++;
      const still = G.LEADS.every(function (k) {
        let lo = Infinity, hi = -Infinity; const y = L[k];
        for (let i = a; i < a + w; i++) { if (y[i] < lo) lo = y[i]; if (y[i] > hi) hi = y[i]; }
        return hi - lo < 0.05;
      });
      if (still) quiet++;
    }
    // Contrast: sharp complexes over a slow baseline give a high ratio; a continuous
    // sine-like signal (VF, torsades) gives a low one.
    const v99 = percentile(vel, 0.99), v50 = percentile(vel, 0.5);
    return {
      contrast: v50 > 1e-9 ? v99 / v50 : null,
      quietFrac: total ? quiet / total : 1, lead: bestLead, peakMv: pk,
      cycleMs: lagBest ? lagBest * 1000 / fs : null, regularity: rBest,
      swing: p10 > 1e-6 ? p90 / p10 : null
    };
  }

  function maskedCycle(x, mask, fs) {
    const n = x.length;
    let best = null, bestC = 0.5;
    for (let lag = Math.round(0.15 * fs); lag <= Math.round(0.45 * fs); lag++) {
      let sxy = 0, sxx = 0, syy = 0, c = 0;
      for (let i = 0; i + lag < n; i++) {
        if (mask[i] || mask[i + lag]) continue;
        sxy += x[i] * x[i + lag]; sxx += x[i] * x[i]; syy += x[i + lag] * x[i + lag]; c++;
      }
      if (c < 0.1 * fs || sxx < 1e-6) continue;
      const r = sxy / Math.sqrt(sxx * syy);
      if (r > bestC) { bestC = r; best = lag; }
    }
    return best ? best * 1000 / fs : null;
  }

  return { measure: measure, median: median };
});
