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
  for (const id of ['af', 'flutter', 'chb', 'vt', 'mobitz1', 'mobitz2', 'avb-2to1', 'normal']) {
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

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
