// Vector tests. Run: node apps/vector-src/tests/run.mjs
// Every preset, run through the model, must meet its own criteria when
// measured by the app's own measurement code; plus geometry identities and
// parameter fidelity (axis, transition, intervals).
import { load } from './load.mjs';

const V = load((f) => !f.startsWith('ui/') && !f.startsWith('ecgpaper/'));
const G = V.require('model/geometry');
const S = V.require('model/synth');
const M = V.require('model/measure');
const C = V.require('criteria');
const PRE = V.require('curriculum/presets');
const CH = V.require('game/challenges');
const verbose = process.argv.includes('-v');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; if (verbose) console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }
const near = (a, b, tol, what) => assert(a != null && Math.abs(a - b) <= tol, `${what}: got ${a == null ? a : a.toFixed(1)}, wanted ${b} +/- ${tol}`);
const run = (params) => { const s = S.synthesize(params); return { s, m: M.measure(s) }; };

// ---------- geometry ----------
test('Einthoven and Goldberger identities hold on every sample', () => {
  const { s } = run({ rate: 80, axis: 20 });
  const L = s.clean;
  for (let i = 0; i < L.I.length; i += 7) {
    assert(Math.abs(L.II[i] - (L.I[i] + L.III[i])) < 1e-6, 'II = I + III');
    assert(Math.abs(L.aVR[i] + L.aVL[i] + L.aVF[i]) < 1e-6, 'aVR + aVL + aVF = 0');
    assert(Math.abs(L.aVF[i] - (L.II[i] + L.III[i]) / 2) < 1e-6, 'aVF = (II + III)/2');
  }
});
test('Limb leads are projections onto the hexaxial angles', () => {
  for (const [name, ang] of Object.entries(G.LIMB_ANGLES)) {
    const v = G.LEAD_VECTORS[name];
    near(Math.atan2(v[1], v[0]) / G.DEG, ang, 1e-9, name + ' angle');
  }
});
test('LA/RA reversal inverts I, swaps II/III and aVR/aVL, leaves aVF and V leads', () => {
  const a = S.synthesize({ seed: 3 }).clean, b = S.synthesize({ seed: 3, reversal: 'LA-RA' }).clean;
  for (let i = 0; i < a.I.length; i += 11) {
    assert(Math.abs(b.I[i] + a.I[i]) < 1e-6, 'I inverted');
    assert(Math.abs(b.II[i] - a.III[i]) < 1e-6 && Math.abs(b.III[i] - a.II[i]) < 1e-6, 'II and III swap');
    assert(Math.abs(b.aVR[i] - a.aVL[i]) < 1e-6 && Math.abs(b.aVF[i] - a.aVF[i]) < 1e-6, 'aVR/aVL swap, aVF unchanged');
    assert(Math.abs(b.V3[i] - a.V3[i]) < 1e-6, 'precordials unchanged');
  }
});
test('Same seed gives the same strip; noise touches the displayed leads only', () => {
  const a = S.synthesize({ seed: 5, noise: { wander: true, hum: true, muscle: true } });
  const b = S.synthesize({ seed: 5, noise: { wander: true, hum: true, muscle: true } });
  const c = S.synthesize({ seed: 5 });
  assert(a.leads.II.every((x, i) => x === b.leads.II[i]), 'deterministic');
  assert(a.clean.II.every((x, i) => x === c.clean.II[i]), 'clean copy unaffected by noise');
  assert(a.leads.II.some((x, i) => Math.abs(x - c.clean.II[i]) > 0.01), 'noise visible');
});

// ---------- parameter fidelity ----------
test('Measured frontal axis matches the requested axis within 5 deg (-90 to +180)', () => {
  for (let ax = -90; ax <= 180; ax += 15) near(run({ axis: ax }).m.axis, ax, 5, 'axis ' + ax);
});
test('Precordial transition lands where requested (1.5 to 4.5)', () => {
  for (const t of [1.5, 2.5, 3.5, 4.5]) {
    const got = run({ transition: t }).m.transition;
    assert(got === 'V' + Math.ceil(t), `transition ${t}: got ${got}`);
  }
});
test('QRS duration follows the parameter (+/- 10 ms)', () => {
  for (const q of [80, 90, 100, 108]) near(run({ qrs: q }).m.qrs, q, 10, 'QRS ' + q);
});
test('PR follows the parameter (+/- 10 ms)', () => {
  for (const pr of [120, 160, 200, 260, 320]) near(run({ pr }).m.pr, pr, 10, 'PR ' + pr);
});
test('QTc (Fridericia) follows the parameter at 50-110 bpm (+/- 12 ms)', () => {
  for (const rate of [50, 70, 90, 110]) for (const qtc of [380, 440, 500]) {
    const rr = 60 / rate, qt = qtc / 1000 * Math.cbrt(rr);
    if (qt + 0.08 > rr - 0.16) continue;   // the next P would land on this T: not a fair test of the T end
    near(run({ rate, qtc }).m.qtcF, qtc, 12, `QTcF ${qtc} at ${rate}`);
  }
});
test('Rate follows the parameter (+/- 1 bpm)', () => {
  for (const rate of [40, 60, 75, 100, 140]) near(run({ rate, pr: rate > 120 ? 130 : 160 }).m.rate, rate, 1, 'rate ' + rate);
});

// ---------- presets meet their criteria ----------
for (const p of PRE.LIST) {
  test(`Preset "${p.title}" meets its criteria`, () => {
    const { m } = run(p.params);
    const r = C.evaluate(p.criteria, m, { sex: p.sex || 'M' });
    const bad = r.filter((x) => !x.pass);
    assert(!bad.length, bad.map((x) => `${x.id} (${x.value})`).join('; '));
  });
}
test('Randomised rhythms meet their criteria on any seed', () => {
  for (const id of ['af', 'flutter', 'chb', 'vt', 'mobitz1', 'mobitz2', 'avb-2to1', 'normal', 'mat', 'pvc', 'pac', 'torsades', 'vf',
    'avnrt', 'avrt', 'wpw', 'svt-aberrant', 'sinus-arrhythmia', 'chb-junctional', 'early-repol', 'paced-ddd', 'asystole']) {
    const p = PRE.BY_ID[id];
    for (let seed = 1; seed <= 8; seed++) {
      const { m } = run(Object.assign({}, p.params, { seed }));
      const bad = C.evaluate(p.criteria, m, { sex: 'M' }).filter((x) => !x.pass);
      assert(!bad.length, `${id} seed ${seed}: ` + bad.map((x) => `${x.id} (${x.value})`).join('; '));
    }
  }
});
test('Caliper challenges: every pick is answerable and grading is fair', () => {
  const rand = V.require('model/rhythm').rng(42);
  const mf = (p, seed) => M.measure(S.synthesize(Object.assign({}, p.params, { seed })));
  for (let i = 0; i < 12; i++) {
    const pick = CH.pick(rand, mf);
    assert(pick, 'no challenge picked');
    const m = mf(PRE.BY_ID[pick.preset], pick.seed);
    const t = CH.TYPES.find((x) => x.id === pick.type);
    const truth = t.truth(m);
    assert(CH.grade(t.id, m, truth).score === 100, 'exact answer scores 100');
    assert(CH.grade(t.id, m, truth + t.tol[1] * 2).score === 0, 'far answer scores 0');
  }
  assert(CH.score(40, [20, 60]) === 50, 'linear between tolerances');
});
test('Every criterion cites a known source; every preset names at least one criterion', () => {
  for (const c of C.LIST) assert(C.SOURCES[c.source], 'no source for ' + c.id);
  for (const p of PRE.LIST) assert(p.criteria.length > 0, p.id);
});
test('Every criterion is used by at least one preset', () => {
  const used = new Set(PRE.LIST.flatMap((p) => p.criteria));
  const unused = C.LIST.filter((c) => !used.has(c.id)).map((c) => c.id);
  assert(!unused.length, 'unused: ' + unused.join(', '));
});

// ---------- vector view ----------
const VM = V.require('vectorview/math');
const PH = V.require('model/physiology');
test('Vector view: H projected on each drawn lead axis equals the lead on paper (every cable arrangement)', () => {
  for (const rev of Object.keys(G.REVERSALS)) {
    const { s } = run({ rate: 75, axis: 35, reversal: rev, st: { lad: 0.2 } });
    const LV = VM.effectiveLeadVectors(rev);
    for (const k of G.LEADS) {
      for (let i = 0; i < s.H.x.length; i += 11) {
        const v = LV[k][0] * s.H.x[i] + LV[k][1] * s.H.y[i] + LV[k][2] * s.H.z[i];
        assert(Math.abs(v - s.clean[k][i]) < 1e-5, `${rev} ${k} sample ${i}: ${v} vs ${s.clean[k][i]}`);
      }
    }
  }
  const LV = VM.effectiveLeadVectors('none');
  for (const k of G.LEADS) for (let j = 0; j < 3; j++) assert(Math.abs(LV[k][j] - G.LEAD_VECTORS[k][j]) < 1e-6, 'cables correct: ' + k);
  near(Math.atan2(VM.effectiveLeadVectors('LA-RA').I[1], VM.effectiveLeadVectors('LA-RA').I[0]) / G.DEG, 180, 1e-6, 'arm swap turns lead I round');
});
test('Vector view: the mean QRS arrow drawn in the frontal plane matches the measured axis (+/- 4 deg)', () => {
  for (const id of ['normal', 'lafb', 'lpfb', 'rbbb', 'lbbb', 'lvh', 'rvh', 'vt', 'paced', 'af']) {
    const p = PRE.BY_ID[id];
    const { s, m } = run(p.params);
    const cyc = VM.cycles(s);
    const c = cyc[Math.floor(cyc.length / 2)];
    const l = VM.loopsFor(s, c, c.beat.qrsOn);
    const d = Math.abs(G.wrapDeg(VM.frontalDeg(VM.meanOf(l.qrs.pts, s.fs)) - m.axis));
    assert(d <= 4, `${id}: drawn ${VM.frontalDeg(VM.meanOf(l.qrs.pts, s.fs)).toFixed(1)}, measured ${m.axis.toFixed(1)}`);
  }
});
test('Vector view: dragging the frontal arrow to an angle gives that measured axis (+/- 5 deg)', () => {
  for (const [id, angles] of [['normal', [-75, -30, 0, 45, 100, 160]], ['vt', [-150, -90, 30]], ['paced', [-80, -40]]]) {
    for (const a of angles) {
      const params = PH.merge(PH.DEFAULTS, JSON.parse(JSON.stringify(PRE.BY_ID[id].params)));
      const tg = VM.dragTargets(S.synthesize(params)).frontal;
      assert(tg, id + ' has a frontal target');
      tg.key.split('.').reduce((o, k, i, ks) => (i === ks.length - 1 ? (o[k] = a) : o[k]), params);
      const m = M.measure(S.synthesize(params));
      near(G.wrapDeg(m.axis - a), 0, 5, `${id} axis ${a}`);
    }
  }
  assert(!VM.dragTargets(S.synthesize(PRE.BY_ID.chb.params)).frontal, 'fixed escape focus has no frontal target');
});
test('Vector view: the horizontal drag table is monotonic and lands on the transition asked for', () => {
  for (const base of [{}, { axis: 0 }, { axis: 30, lvh: 0.5 }, { axis: -30, transition: 2 }]) {
    const params = PH.merge(PH.DEFAULTS, base);
    const tab = VM.transitionTable(params);
    for (let i = 1; i < tab.length; i++) assert(tab[i].angle < tab[i - 1].angle, `angle falls as the transition moves later (${tab[i].transition})`);
    for (const tr of [1.5, 2.5, 3.5, 4.5]) {
      const row = tab.find((r) => Math.abs(r.transition - tr) < 1e-9);
      assert(Math.abs(VM.transitionForAngle(tab, row.angle) - tr) < 1e-9, 'round trip ' + tr);
      const m = M.measure(S.synthesize(PH.merge(params, { transition: VM.transitionForAngle(tab, row.angle) })));
      assert(m.transition === 'V' + Math.ceil(tr), `transition ${tr}: measured ${m.transition}`);
    }
    assert(VM.dragTargets(S.synthesize(params)).horizontal, 'horizontal drag on for ' + JSON.stringify(base));
  }
  assert(!VM.dragTargets(S.synthesize(PH.merge(PH.DEFAULTS, { axis: 90 }))).horizontal, 'switched off when the axis is vertical');
});
test('Vector view: every beat has a cycle, and the playhead names the wave under it', () => {
  const { s } = run({ rate: 70 });
  const cyc = VM.cycles(s);
  assert(cyc.length === s.beats.length, 'one cycle per beat');
  const b = s.beats[2];
  assert(VM.phaseAt(s, (b.qrsOn + b.qrsOff) / 2) === 'QRS', 'QRS');
  assert(VM.phaseAt(s, (b.tOn + b.tEnd) / 2) === 'T wave', 'T wave');
  assert(VM.phaseAt(s, cyc[2].p.t + 0.03) === 'P wave', 'P wave');
  assert(VM.cycleAt(cyc, b.qrsOn) === cyc[2], 'cycleAt');
});

// ---------- 3D heart ----------
const AN = V.require('heart/anatomy');
const AC = V.require('heart/activation');
function wallPoints(ids) {
  const pts = [], ch = [];
  for (const id of ids) {
    const c = AN.chamber(id);
    for (let i = 0; i < 24; i++) for (let j = 1; j < 24; j++) {
      const th = (i / 24) * 2 * Math.PI, ph = (j / 24) * Math.PI;
      const u = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
      pts.push(AN.toModel(AN.surface(c, u))); ch.push(id);
    }
  }
  return { pts, ch };
}
// Direction activation travels: from the centroid of the first fifth to the centroid of the last fifth.
function spread(pattern) {
  const { pts } = wallPoints(['lv', 'rv']);
  const f = AC.fractions(pts, pattern.sources, wallPoints(['lv', 'rv']).ch);
  const c = (lo, hi) => { const s = [0, 0, 0]; let n = 0; pts.forEach((p, i) => { if (f[i] >= lo && f[i] <= hi) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; n++; } }); return s.map((x) => x / n); };
  const a = c(0, 0.2), b = c(0.8, 1);
  return [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
}
const meanFrac = (pattern, id) => { const { pts, ch } = wallPoints(['lv', 'rv']); const f = AC.fractions(pts, pattern.sources, ch); let s = 0, n = 0; ch.forEach((c, i) => { if (c === id) { s += f[i]; n++; } }); return s / n; };
test('Heart: the long axis points to the apex: leftward, inferior and anterior', () => {
  const apex = AN.toModel(AN.SITES.lvApex), base = AN.toModel(AN.SITES.avn);
  const d = G.unit([apex[0] - base[0], apex[1] - base[1], apex[2] - base[2]]);
  assert(d[0] > 0.3 && d[1] > 0.3 && d[2] > 0, 'apex direction ' + d.map((x) => x.toFixed(2)));
  const rv = AN.toModel(AN.chamber('rv').center), lv = AN.toModel(AN.chamber('lv').center);
  assert(rv[2] > lv[2] && rv[0] < lv[0], 'RV lies in front of and to the right of the LV');
});
test('Heart: bundle branch blocks activate the blocked side late, as the QRS loops do', () => {
  const r = PH.resolve({});
  const rb = AC.patternFor(PH.resolve({ conduction: { rbbb: true } }), 'conducted');
  assert(meanFrac(rb, 'rv') > meanFrac(rb, 'lv') + 0.15, 'RBBB: RV late');
  const sR = spread(rb);
  assert(sR[0] < 0, 'RBBB: activation ends rightward, like the terminal rightward forces');
  const lb = AC.patternFor(PH.resolve({ conduction: { lbbb: true } }), 'conducted');
  assert(meanFrac(lb, 'lv') > meanFrac(lb, 'rv') + 0.15, 'LBBB: LV late');
  assert(spread(lb)[0] > 0, 'LBBB: activation travels leftward');
  const nl = AC.patternFor(r, 'conducted');
  assert(Math.abs(meanFrac(nl, 'lv') - meanFrac(nl, 'rv')) < 0.2, 'normal: the two ventricles activate together');
  assert(nl.reverse && !lb.reverse, 'repolarisation reverses only for normal conduction');
});
test('Heart: fascicular blocks delay their own territory', () => {
  const { pts } = wallPoints(['lv']);
  const sup = (p) => p[1] < AN.toModel(AN.chamber('lv').center)[1] - 0.3;   // superior LV
  const inf = (p) => p[1] > AN.toModel(AN.chamber('lv').center)[1] + 0.3;
  const avg = (pat, sel) => { const f = AC.fractions(pts, pat.sources); let s = 0, n = 0; pts.forEach((p, i) => { if (sel(p)) { s += f[i]; n++; } }); return s / n; };
  const la = AC.patternFor(PH.resolve({ conduction: { lafb: true } }), 'conducted');
  const lp = AC.patternFor(PH.resolve({ conduction: { lpfb: true } }), 'conducted');
  assert(avg(la, sup) > avg(lp, sup), 'LAFB: superior LV later than in LPFB');
  assert(avg(lp, inf) > avg(la, inf), 'LPFB: inferior LV later than in LAFB');
  assert(spread(la)[1] < spread(lp)[1], 'activation ends more superiorly in LAFB than in LPFB');
});
test('Heart: ventricular and paced beats spread the way their QRS axes point', () => {
  const vt = spread(AC.patternFor(PH.resolve({}), 'vent'));
  assert(vt[1] < 0 && vt[0] < 0, 'VT from the inferolateral LV spreads superior and rightward (northwest axis)');
  const pc = spread(AC.patternFor(PH.resolve({}), 'paced'));
  assert(pc[1] < 0 && pc[2] < 0, 'RV apical pacing spreads from the apex up to the base: superior (the superior axis) and backward');
});
test('Heart: atria activate from the SA node, the left atrium after the right', () => {
  const { pts, ch } = wallPoints(['ra', 'la']);
  const f = AC.atrialFractions(pts, ch, 'sinus');
  let ra = 0, la = 0, nr = 0, nl = 0;
  ch.forEach((c, i) => { if (c === 'ra') { ra += f[i]; nr++; } else { la += f[i]; nl++; } });
  assert(la / nl > ra / nr, 'LA later than RA');
  const fr = AC.atrialFractions(pts, ch, 'retro');
  const sa = AN.toModel(AN.SITES.sa);
  let iNear = 0, dBest = 1e9; pts.forEach((p, i) => { const d = Math.hypot(p[0] - sa[0], p[1] - sa[1], p[2] - sa[2]); if (d < dBest) { dBest = d; iNear = i; } });
  assert(f[iNear] < 0.15 && fr[iNear] > 0.4, 'the SA region is first in sinus rhythm and late in a retrograde P');
});
test('Heart: the words under the heart follow the playhead', () => {
  const { s } = run({ rate: 70 });
  const b = s.beats[2];
  assert(/QRS/.test(AC.describe(s, b.qrsOn + 0.02)), 'QRS');
  assert(/T wave/.test(AC.describe(s, (b.tOn + b.tOff) / 2)), 'T');
  assert(/His/.test(AC.describe(s, b.qrsOn - 0.02)), 'His');
  const a = s.atrial.find((x) => x.t > b.qrsOn);
  assert(/P wave/.test(AC.describe(s, a.t + 0.03)), 'P');
  const m2 = S.synthesize(PRE.BY_ID.mobitz2.params);
  const blockedP = m2.atrial.find((x) => { const n = m2.beats.find((y) => y.qrsOn > x.t); return x.t > 1 && (!n || n.qrsOn - x.t > 0.45); });
  assert(/blocked/.test(AC.describe(m2, blockedP.t + blockedP.dur + 0.05)), 'blocked P named');
});

test('Heart: every Purkinje branch hangs from a real bundle, and each block silences only its own branches', () => {
  const ids = AN.PATHS.map((p) => p.id);
  AN.PURKINJE.forEach((p) => assert(ids.includes(p.feed), p.id + ' feed ' + p.feed));
  const silenced = (c) => { const bl = AC.patternFor({ conduction: c }, 'conducted').blocked; return AN.PURKINJE.filter((p) => bl.includes(p.feed)).length; };
  assert(silenced({}) === 0, 'normal: none silenced');
  assert(silenced({ rbbb: true }) === AN.PURKINJE.filter((p) => p.feed === 'rb').length, 'RBBB: RV branches only');
  assert(silenced({ lbbb: true }) === AN.PURKINJE.filter((p) => p.feed !== 'rb').length, 'LBBB: every LV branch');
  assert(silenced({ lafb: true }) === AN.PURKINJE.filter((p) => p.feed === 'laf').length, 'LAFB: anterior branches only');
});

test('Vector view: P and T loops are magnified by a labelled gain, and readouts stay true', () => {
  const VMm = V.require('vectorview/math');
  ['normal', 'lvh', 'hyperk-peaked', 'af', 'chb'].forEach((id) => {
    const s = S.synthesize(PRE.BY_ID[id].params);
    let R = 0.4;
    s.beats.forEach((b) => VMm.path(s, b.qrsOn, b.qrsOff).forEach((p) => { R = Math.max(R, G.norm(p.v)); }));
    R *= 1.08;
    const g = VMm.loopGains(s, R);
    assert(Number.isInteger(g.p) && g.p >= 1 && g.p <= 10 && Number.isInteger(g.t) && g.t >= 1 && g.t <= 10, id + ' gains ' + JSON.stringify(g));
    const cyc = VMm.cycles(s)[2];
    const raw = VMm.loopsFor(s, cyc, cyc.beat.tOn + 0.05), big = VMm.magnify(raw, g);
    const peak = (lp) => lp ? Math.max(...lp.pts.map((p) => G.norm(p.v))) : 0;
    assert(peak(big.t) <= 0.6 * R + 1e-9, id + ' T within scale');
    assert(Math.abs(peak(big.t) - g.t * peak(raw.t)) < 1e-9, id + ' T scaled exactly by its gain');
    assert(big.qrs === raw.qrs, id + ' QRS never magnified');
    assert(VMm.gainAt(raw, g, cyc.beat.qrsOn + 0.02) === 1, id + ' arrow true size in the QRS');
    if (id === 'normal') assert(g.p >= 3, 'normal P loop magnified (gain ' + g.p + ')');
    if (id === 'af') assert(g.p === 1, 'no P loop gain in AF');
  });
});


test('Phase 4 rhythms: VF and torsades leave intervals unmeasured; asystole measures without crashing', () => {
  const vf = run({ rhythm: 'vf' }).m, tdp = run({ rhythm: 'torsades', rate: 230 }).m, as = run({ rhythm: 'asystole' }).m;
  assert(vf.chaotic && vf.qrs == null && vf.pr == null, 'VF intervals left blank');
  assert(tdp.chaotic && Math.abs(tdp.rate - 230) < 25, 'torsades rate from the dominant cycle: ' + tdp.rate);
  assert(!as.chaotic && as.rhythm.qrsCount === 0 && as.rate == null, 'asystole: no QRS, no rate');
  const n = run({ rate: 72 }).m, af = run({ rhythm: 'af', rate: 110, seed: 7 }).m, fl = run({ rhythm: 'flutter', flutterConduction: [2] }).m;
  assert(!n.chaotic && !af.chaotic && !fl.chaotic, 'organised rhythms are never called chaotic');
});
test('Phase 4 rhythms: the heart starts PVCs in the RV outflow tract and torsades in the ventricle', () => {
  assert(AC.patternFor({}, 'pvc').id === 'pvc' && AC.patternFor({}, 'tdp').id === 'tdp', 'patterns');
  const s = S.synthesize({ rhythm: 'vf' });
  assert(/fibrillation/i.test(AC.describe(s, 1)), 'VF named under the heart');
  const t = VM.dragTargets(s);
  assert(!t.frontal && !t.horizontal && t.frontalWhy, 'no axis handle in VF');
});
test('Phase 4 rhythms: the delta wave lengthens the initial QRS slur and the PR shortens', () => {
  const a = run({ rate: 72, pr: 178, pDur: 90 }).m, b = run({ rate: 72, pr: 178, pDur: 90, wpw: 1 }).m;
  assert(b.initialSlur - a.initialSlur >= 30, 'slur ' + a.initialSlur + ' -> ' + b.initialSlur);
  assert(a.pr - b.pr >= 50 && b.qrs - a.qrs >= 40, 'PR ' + a.pr + ' -> ' + b.pr + ', QRS ' + a.qrs + ' -> ' + b.qrs);
});

// ---------- curriculum and quiz (phase 4) ----------
const TOP = V.require('curriculum/topics');
const QZ = V.require('game/quiz');
const rngOf = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
test('Topics: Tiers 1-3 are covered, and every preset, criterion and source they name exists', () => {
  assert(TOP.LIST.length >= 20, 'topic count ' + TOP.LIST.length);
  [1, 2, 3].forEach((n) => assert(TOP.LIST.some((t) => t.tier === n), 'tier ' + n));
  for (const t of TOP.LIST) {
    t.presets.concat(t.confusers).forEach((id) => assert(PRE.BY_ID[id], t.id + ': unknown preset ' + id));
    t.criteria.forEach((id) => assert(C.BY_ID[id], t.id + ': unknown criterion ' + id));
    t.next.sources.forEach((k) => assert(C.SOURCES[k], t.id + ': unknown source ' + k));
    assert(/^Invented case:/.test(t.vignette), t.id + ': vignette must say it is invented');
    assert(t.teach.length >= 2 && t.next.points.length >= 1, t.id + ': teaching text and a next step');
    assert(G.LEADS.includes(t.focus.lead) && ['p', 'qrs', 'st', 't'].includes(t.focus.phase), t.id + ': focus');
    t.concepts.forEach((c, i) => {
      assert(c.answer >= 0 && c.answer < c.options.length && new Set(c.options).size === c.options.length, t.id + ' concept ' + i + ': answer and options');
      assert(c.why && c.why.length > 20, t.id + ' concept ' + i + ': explains why');
    });
    t.presets.forEach((id) => assert(TOP.LABELS[id], t.id + ': answer label for ' + id));
  }
});
test('Topics: every Tier 1-3 rhythm preset is taught somewhere', () => {
  const taught = new Set(TOP.LIST.flatMap((t) => t.presets));
  const groups = ['Normal and rate', 'Normal variants', 'AV conduction', 'Bundle branches and fascicles', 'Rhythms'];
  PRE.LIST.filter((p) => groups.includes(p.group)).forEach((p) => assert(taught.has(p.id), 'not taught: ' + p.id));
});
test('Quiz: every topic builds 5 answerable questions; strip answers come from strips that meet their criteria', () => {
  for (const t of TOP.LIST) {
    const qs = QZ.build(t.id, rngOf(t.id.length * 97 + 3), 5);
    assert(qs.length === 5, t.id + ': got ' + qs.length + ' questions');
    for (const q of qs) {
      assert(q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length, t.id + ': answer index');
      assert(new Set(q.options).size === q.options.length, t.id + ': duplicate options ' + q.options.join('|'));
      const shown = (l) => G.LEADS.includes(l) || (G.EXTRA.includes(l) && !!PRE.BY_ID[t.presets[0]].params.leadSet);
      assert(q.why && q.focus && shown(q.focus.lead), t.id + ': feedback with a place to look');
      if (q.strip) {
        const p = PRE.BY_ID[q.strip.preset];
        const m = M.measure(S.synthesize(Object.assign({}, p.params, { seed: q.strip.seed })));
        const bad = C.evaluate(p.criteria, m, { sex: 'M' }).filter((x) => !x.pass);
        assert(!bad.length, t.id + ' ' + q.strip.preset + ' seed ' + q.strip.seed + ': ' + bad.map((x) => x.id).join(','));
        if (q.kind === 'rate') assert(Math.abs(parseInt(q.options[q.answer], 10) - m.rate) <= 3, t.id + ': rate answer matches the measurement');
        if (q.kind === 'axis') assert(QZ.AXIS_BINS.find((b) => b.label === q.options[q.answer]).test(m.axis), t.id + ': axis answer matches the measurement');
      }
    }
    assert(QZ.grade(qs[0], qs[0].answer).correct && !QZ.grade(qs[0], (qs[0].answer + 1) % qs[0].options.length).correct, t.id + ': grading');
  }
});
test('Quiz: "see why" lands the playhead inside the phase it names', () => {
  const s = S.synthesize({ rate: 72 });
  const inBeat = (t, f) => s.beats.some(f);
  assert(VM.phaseAt(s, QZ.focusTime(s, 'p')) === 'P wave', 'P: ' + VM.phaseAt(s, QZ.focusTime(s, 'p')));
  assert(VM.phaseAt(s, QZ.focusTime(s, 'qrs')) === 'QRS', 'QRS');
  assert(VM.phaseAt(s, QZ.focusTime(s, 'st')) === 'ST segment', 'ST: ' + VM.phaseAt(s, QZ.focusTime(s, 'st')));
  assert(VM.phaseAt(s, QZ.focusTime(s, 't')) === 'T wave', 'T');
  const vf = S.synthesize({ rhythm: 'vf' });
  const t = QZ.focusTime(vf, 'qrs');
  assert(t > 0 && t < vf.duration, 'VF focus inside the strip');
});

// ---------- progress (Phase 5) ----------
const PG = V.require('game/progress');
test('Progress: level curve (100, 300, 600 XP) and titles', () => {
  assert(PG.levelFor(0).level === 1 && PG.levelFor(99).level === 1 && PG.levelFor(100).level === 2, 'level 2 at 100');
  assert(PG.levelFor(299).level === 2 && PG.levelFor(300).level === 3 && PG.levelFor(600).level === 4, 'levels 3 and 4');
  const L = PG.levelFor(150);
  assert(L.into === 50 && L.need === 200 && L.next === 300, 'progress within a level');
  assert(PG.levelFor(0).title === 'Intern' && PG.levelFor(xpAt(4)).title === 'Senior resident' && PG.levelFor(xpAt(8)).title === 'Chief resident' && PG.levelFor(xpAt(13)).title === 'Attending' && PG.levelFor(xpAt(20)).title === 'Electrophysiologist', 'the ladder: Intern to Electrophysiologist');
  function xpAt(l) { return PG.xpForLevel(l); }
});
test('Progress: streak counts calendar days, across month and year ends', () => {
  const s = PG.blank();
  assert(PG.touchDay(s, '2026-11-30').streak === 1, 'first day');
  assert(PG.touchDay(s, '2026-11-30').extended === false, 'same day twice');
  assert(PG.touchDay(s, '2026-12-01').streak === 2, 'month end');
  assert(PG.currentStreak(s, '2026-12-02') === 2 && PG.currentStreak(s, '2026-12-03') === 2 && PG.currentStreak(s, '2026-12-04') === 0, 'one missed day is covered by the freeze, two are not');
  const fz = PG.touchDay(s, '2026-12-03');
  assert(fz.streak === 3 && fz.froze && s.days.freeze === '2026-12-02', 'the weekly freeze covers one missed day');
  assert(PG.touchDay(s, '2026-12-05').streak === 1 && s.days.best === 3, 'a second miss within the week resets; best kept');
  PG.touchDay(s, '2026-12-06'); PG.touchDay(s, '2026-12-07'); PG.touchDay(s, '2026-12-08');
  assert(PG.touchDay(s, '2026-12-10').streak === 5, 'a freeze is ready again 7 days after the last');
  const y = PG.blank(); PG.touchDay(y, '2026-12-31');
  assert(PG.touchDay(y, '2027-01-01').streak === 2, 'year end');
  assert(PG.daysBetween('2028-02-28', '2028-03-01') === 2, 'leap year');
});
test('Progress: SM-2 intervals 1, 6, then times the ease; a miss resets to tomorrow', () => {
  let c = PG.sm2(null, 4, '2026-12-01');
  assert(c.iv === 1 && c.due === '2026-12-02' && c.ef === 2.5, 'first: 1 day, ease unchanged at quality 4');
  c = PG.sm2(c, 4, '2026-12-02'); assert(c.iv === 6 && c.due === '2026-12-08', 'second: 6 days');
  c = PG.sm2(c, 4, '2026-12-08'); assert(c.iv === 15, 'third: 6 x 2.5 = 15, got ' + c.iv);
  c = PG.sm2(c, 2, '2026-12-23');
  assert(c.iv === 1 && c.n === 0 && c.lapses === 1 && Math.abs(c.ef - 2.18) < 1e-9, 'miss: back to 1 day, ease 2.5 - 0.32, got ' + c.ef);
  for (let k = 0; k < 20; k++) c = PG.sm2(c, 2, '2026-12-24');
  assert(c.ef === 1.3, 'ease never below 1.3');
});
test('Progress: due cards, oldest first; XP, badges and mastery from answers', () => {
  const s = PG.blank();
  const ctx = { topicBest: {} };
  let r = PG.answer(s, { topic: 'af', card: 'dx:af:af', correct: true, mode: 'lesson' }, ctx, '2026-12-01');
  assert(r.xp === 12 && r.badges.some((b) => b.id === 'first'), 'first right answer (Tier 2): 12 XP and the First beat badge');
  r = PG.answer(s, { topic: 'af', card: 'c:af:0', correct: false, mode: 'lesson' }, ctx, '2026-12-01');
  assert(r.xp === 2 && !r.badges.length, 'a miss earns 2 XP');
  r = PG.answer(s, { topic: 'af', card: 'c:af:1', correct: true, mode: 'review' }, ctx, '2026-12-02');
  assert(r.xp === 22 && r.streak === 2, 'next day: 12 + 10 for the streak');
  assert(PG.dueCards(s, '2026-12-01').length === 0, 'nothing due on the day answered');
  assert(PG.dueCards(s, '2026-12-02').join() === 'c:af:0,dx:af:af', 'due the next day; on the same day the harder card (lower ease) first: ' + PG.dueCards(s, '2026-12-02').join());
  s.cards['dx:af:af'].due = '2026-11-20';
  assert(PG.dueCards(s, '2026-12-02', 1).join() === 'dx:af:af', 'the oldest due card comes first, limit respected');
  assert(PG.mastery(PG.blank(), 'af') === 0, 'no answers, no mastery');
  const m3 = PG.mastery(s, 'af', ['dx:af:af', 'c:af:0', 'c:af:1']);
  assert(m3 > 0 && m3 < 40, 'two of three right is still early: ' + m3);
  for (let k = 0; k < 10; k++) PG.answer(s, { topic: 'af', card: null, correct: true, mode: 'mixed' }, ctx, '2026-12-02');
  const m = PG.mastery(s, 'af', ['dx:af:af']);
  assert(m >= 70 && m <= 100, 'ten right: at least 70, got ' + m);
  assert(PG.masteryBand(0, false).n === 0 && PG.masteryBand(95, true).n === 4, 'bands');
});
test('Progress: set bonuses and badges (perfect, sprint, tier, code, calipers, see why, reviews)', () => {
  const s = PG.blank(), t = '2026-12-01';
  let r = PG.finishSet(s, { mode: 'lesson', score: 5, of: 5 }, {}, t);
  assert(r.xp === 25 && r.badges.some((b) => b.id === 'perfect'), 'full marks: 25 XP and Clean sweep');
  assert(PG.finishSet(s, { mode: 'lesson', score: 4, of: 5 }, {}, t).xp === 0, 'no bonus below full marks');
  assert(PG.finishSet(s, { mode: 'sprint', score: 10, of: 12 }, {}, t).badges.some((b) => b.id === 'sprint10'), 'sprint 10');
  const tier3 = Object.fromEntries(TOP.LIST.filter((x) => x.tier === 3).map((x) => [x.id, { score: 4, of: 5 }]));
  assert(PG.checkBadges(s, { topicBest: tier3 }, t).map((b) => b.id).join() === 'tier3', 'tier 3 done at 4 of 5 on every topic');
  tier3.avb1.score = 3;
  const s2 = PG.blank();
  assert(!PG.checkBadges(s2, { topicBest: tier3 }, t).length, 'one topic short: no tier badge');
  assert(PG.checkBadges(s2, { topicBest: { arrest: { score: 5, of: 5 } } }, t).some((b) => b.id === 'code'), 'Code ready');
  assert(PG.caliper(s2, 92, {}, t).badges.some((b) => b.id === 'caliper90') && s2.xp >= 9, 'caliper 92: Steady hands and 9 XP');
  for (let k = 0; k < 9; k++) PG.seeWhy(s2, {}, t);
  assert(PG.seeWhy(s2, {}, t).badges.some((b) => b.id === 'curious'), 'tenth "see why"');
  for (let k = 0; k < 20; k++) PG.answer(s2, { topic: 'af', card: 'c:af:0', correct: true, mode: 'review' }, {}, t);
  assert(s2.badges.reviewer, '20 reviews');
  assert(new Set(PG.BADGES.map((b) => b.id)).size === PG.BADGES.length, 'badge ids unique');
});
test('Progress: a damaged or old saved state is replaced, not trusted', () => {
  assert(PG.normalise(null).xp === 0 && PG.normalise({ v: 9 }).xp === 0, 'unknown version');
  const s = PG.normalise({ v: 1, xp: -5, counts: { answers: 3 } });
  assert(s.xp === 0 && s.counts.answers === 3 && s.counts.seeWhy === 0 && typeof s.cards === 'object', 'filled in');
});
test('Quiz cards: every card id builds its question, ids are stable, strips meet their criteria', () => {
  const rand = rngOf(4242);
  const ids = QZ.allCards();
  assert(new Set(ids).size === ids.length, 'card ids unique');
  for (const id of ids) {
    const q = QZ.question(id, rand);
    assert(q, 'no question for ' + id);
    assert(q.card === id && q.topic === id.split(':')[1], id + ': tagged with its card');
    assert(q.options[q.answer] && new Set(q.options).size === q.options.length, id + ': options');
    if (q.strip) {
      const p = PRE.BY_ID[q.strip.preset];
      const m = M.measure(S.synthesize(Object.assign({}, p.params, { seed: q.strip.seed })));
      assert(C.evaluate(p.criteria, m, { sex: 'M' }).every((x) => x.pass), id + ': strip meets criteria');
    }
  }
  assert(QZ.question('dx:nope:normal', rand) === null && QZ.question('c:af:999', rand) === null, 'a retired card gives null');
  const lesson = QZ.build('af', rngOf(7), 5);
  lesson.filter((q) => q.kind === 'dx' || q.kind === 'concept').forEach((q) => assert(ids.includes(q.card), 'lesson question card ' + q.card));
  for (let k = 0; k < 4; k++) {
    const sq = QZ.sprintQuestion(rand);
    assert(sq && sq.kind === 'dx' && sq.strip, 'sprint question is a strip diagnosis');
  }
  const weak = QZ.mixedQuestion(rand, (id) => (id === 'chb' ? 1000 : 0));
  assert(weak && weak.topic === 'chb', 'mixed practice favours the weakest topic');
});

// ---------- phase 6: extra leads and STEMI mimics ----------
test('Right-sided and posterior leads point where they should', () => {
  const E = G.EXTRA_VECTORS, LV = G.LEAD_VECTORS;
  ['V3', 'V4', 'V5', 'V6'].forEach((k) => {
    const r = E[k + 'R'];
    assert(Math.abs(r[0] + LV[k][0]) < 1e-9 && Math.abs(r[2] - LV[k][2]) < 1e-9, k + 'R mirrors ' + k);
  });
  // V7-V9 sit on the back: their anteroposterior component is opposite V2's.
  ['V7', 'V8', 'V9'].forEach((k) => assert(Math.sign(E[k][2]) === -Math.sign(LV.V2[2]), k + ' is posterior'));
  const { m } = run(Object.assign({}, PRE.BY_ID['stemi-rv'].params, { seed: 2 }));
  G.EXTRA.forEach((k) => assert(m.leads[k] && m.leads[k].stJ != null, k + ' measured'));
});
test('STEMI mimics do not meet the STEMI rules they imitate', () => {
  const fails = (id, crit) => {
    for (const seed of [1, 3, 5]) {
      const { m } = run(Object.assign({}, PRE.BY_ID[id].params, { seed }));
      assert(!C.BY_ID[crit].check(m, { sex: 'M' }).pass, id + ' should not meet ' + crit + ' (seed ' + seed + ')');
    }
  };
  fails('lbbb', 'sgarbossa.concordant');
  fails('lbbb', 'smith.ratio');
  fails('lbbb', 'sgarbossa.v13');
  fails('lv-aneurysm', 'acute.ratio');
  fails('stemi-anterior', 'aneurysm.ratio');
  fails('pericarditis', 'st.recip.inferior');
  fails('stemi-inferior', 'peri.norecip');
  fails('takotsubo', 'stemi.anterior');
  fails('normal', 'brugada.type1');
  fails('rbbb', 'arvc.t');
  fails('normal', 'peri.pr');
});

test('Progress: XP scales with tier and speed; daily, axis and build rewards', () => {
  assert(PG.answerXp({ topic: 'systematic-read', correct: true }) === 10, 'tier 1: 10');
  assert(PG.answerXp({ topic: 'brugada', correct: true }) === 18, 'tier 5: 18');
  assert(PG.answerXp({ topic: 'brugada', correct: true, ms: 3000 }) === 21, 'quick: +3');
  assert(PG.answerXp({ topic: 'brugada', correct: false, ms: 3000 }) === 2, 'a miss: 2');
  const s = PG.blank(), ctx = { topicBest: {} };
  let r = PG.finishSet(s, { mode: 'daily', score: 5, of: 5, dxRight: true, readRight: true }, ctx, '2026-12-04');
  assert(r.xp === 35 && s.counts.cleanReads === 1, 'strip of the day: 20 + 15 for the systematic read');
  r = PG.finishSet(s, { mode: 'daily', score: 5, of: 5, dxRight: true, readRight: true }, ctx, '2026-12-04');
  assert(r.xp === 0, 'only once a day');
  for (let k = 0; k < 10; k++) PG.axisGuess(s, k % 2 ? 14 : -9, ctx, '2026-12-04');
  assert(s.counts.axis15 === 10 && s.badges.axis15, 'ten estimates within 15 degrees earn True north');
  assert(!PG.axisGuess(s, 16, ctx, '2026-12-04').hit, '16 degrees off is a miss');
  r = PG.built(s, 85, ctx, '2026-12-04');
  assert(r.xp === 26 && s.counts.builds === 1, 'build-a-strip: XP in proportion, 80+ counts');
});

// ---------- phase 6: game modes ----------
const MD = V.require('game/modes');
test('Modes: strip of the day is the same all day, and its read steps match the strip', () => {
  const a = MD.stripOfDay('2026-12-04'), b = MD.stripOfDay('2026-12-04'), c = MD.stripOfDay('2026-12-05');
  assert(a && a.preset === b.preset && a.seed === b.seed, 'repeatable for a date');
  assert(a.preset !== c.preset || a.seed !== c.seed, 'changes the next day');
  assert(a.dx && a.dx.options[a.dx.answer] && a.reads.length >= 1, 'read steps and a diagnosis');
  for (let d = 1; d <= 20; d++) {
    const x = MD.stripOfDay('2027-01-' + String(d).padStart(2, '0'));
    assert(x, 'a strip every day');
    const m = M.measure(S.synthesize(Object.assign({}, PRE.BY_ID[x.preset].params, { seed: x.seed })));
    x.reads.forEach((q) => {
      const ans = q.options[q.answer];
      if (/^Under 60/.test(ans)) assert(m.rate < 60, 'rate band'); if (/^Over 100/.test(ans)) assert(m.rate > 100, 'rate band');
      if (/^Wide/.test(ans)) assert(m.qrs >= 120, 'wide'); if (/^Narrow/.test(ans)) assert(m.qrs < 120, 'narrow');
    });
  }
});
test('Modes: speed read, mimic hunt and Code Blue build sound questions', () => {
  const rand = rngOf(99);
  for (let k = 0; k < 8; k++) {
    const q = MD.speedQuestion(rand);
    assert(q && q.view === 'monitor' && MD.MONITOR_PRESETS.includes(q.strip.preset) && new Set(q.options).size === q.options.length, 'speed question');
    const mq = MD.mimicQuestion(rand);
    assert(mq && mq.options.length === 2 && (mq.occlusion ? MD.OCCLUSION : MD.MIMICS).includes(mq.strip.preset), 'mimic question');
  }
  assert(!MD.OCCLUSION.some((p) => MD.MIMICS.includes(p)), 'no preset is both occlusion and mimic');
  MD.SCENARIOS.forEach((sc) => {
    const r = MD.codeQuestions(sc.id, rngOf(sc.id.length));
    assert(r.questions.length === sc.steps.length, sc.id + ': every step has a valid strip');
    r.questions.forEach((q, i) => assert(q.options[q.answer] === sc.steps[i].options[0] && q.context, sc.id + ': answer and context'));
  });
});
test('Modes: build-a-strip scores 100 for the target itself and less when off; axis error wraps', () => {
  const t = MD.buildTarget(rngOf(5));
  const mt = MD.measureParams(t.params, t.seed);
  assert(MD.buildScore(mt, mt).score === 100, 'perfect match');
  const off = MD.measureParams(Object.assign({}, t.params, { rate: t.params.rate + 30, qrs: t.params.qrs + 40 }), t.seed);
  const sc = MD.buildScore(mt, off);
  assert(sc.score < 70 && sc.rows.find((r) => r.key === 'rate').score === 0, 'off by a lot scores low: ' + sc.score);
  assert(MD.axisError(170, -175) === -15 && MD.axisError(-170, 175) === 15, 'axis error across 180');
  for (let k = 1; k <= 12; k++) {
    const tg = MD.buildTarget(rngOf(100 + k)), m = MD.measureParams(tg.params, tg.seed);
    MD.BUILD.forEach((b) => { const v = b.get(m); assert(v != null && Math.abs(b.circular ? MD.axisError(v, tg.params[b.param]) : v - tg.params[b.param]) <= b.tol, 'build target ' + k + ': ' + b.key + ' readable and near its setting (' + v + ' vs ' + tg.params[b.param] + ')'); });
  }
  const at = MD.axisTarget(rngOf(8));
  assert(at && Math.abs(at.axis - at.params.axis) < 20, 'the axis target measures near its setting');
});

test('Modes: monitor alarms fire for the rhythms they should, and not for normal sinus', () => {
  const al = (id) => { const st = S.synthesize(Object.assign({}, PRE.BY_ID[id].params, { seed: 3 })); return MD.alarms(st, M.measure(st)).map((a) => a.text); };
  assert(al('normal').length === 0, 'normal: no alarm, got ' + al('normal'));
  assert(al('vf')[0] === 'VF / POLY VT', 'VF');
  assert(al('asystole')[0] === 'ASYSTOLE', 'asystole');
  assert(al('vt')[0] === 'V-TACH', 'VT');
  assert(al('chb').includes('HR LOW'), 'complete heart block: HR low');
  assert(al('af').includes('IRREGULAR'), 'AF: irregular, got ' + al('af'));
  assert(!al('paced').includes('V-TACH'), 'paced rhythm is not VT');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
