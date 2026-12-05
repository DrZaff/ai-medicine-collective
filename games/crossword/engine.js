/* Medical crossword engine: builds a symmetric American-style grid and fills it
   from the clue bank. Works in the browser (Web Worker), and in Node for the
   weekly build. Word entries: [ANSWER, easyClue, mediumClue, hardClue, quality, freq]. */
(function (root) {
  'use strict';
  var LEVEL = { easy: 1, medium: 2, hard: 3 };
  var PRESETS = {
    easy:   { size: 9,  maxLen: 7, blocks: [0.19, 0.24] },
    medium: { size: 11, maxLen: 8, blocks: [0.17, 0.22] },
    hard:   { size: 13, maxLen: 9, blocks: [0.16, 0.20] }
  };

  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }

  function Bank(words) {
    this.words = words;
    this.byLen = {};
    this.idx = {};
    for (var i = 0; i < words.length; i++) {
      var w = words[i][0], L = w.length;
      (this.byLen[L] = this.byLen[L] || []).push(i);
    }
    for (var L in this.byLen) {
      var ids = this.byLen[L], n = ids.length, words32 = Math.ceil(n / 32);
      var tab = {};
      for (var k = 0; k < n; k++) {
        var w2 = words[ids[k]][0];
        for (var p = 0; p < w2.length; p++) {
          var key = p * 32 + (w2.charCodeAt(p) - 65);
          var b = tab[key] || (tab[key] = new Uint32Array(words32));
          b[k >>> 5] |= 1 << (k & 31);
        }
      }
      this.idx[L] = { tab: tab, n: n, w32: words32 };
    }
  }

  function slotsOf(g, N) {
    var S = [], r, c, s;
    for (r = 0; r < N; r++) for (c = 0; c < N;) {
      if (g[r * N + c]) { c++; continue; }
      s = c; while (c < N && !g[r * N + c]) c++;
      var cells = []; for (var x = s; x < c; x++) cells.push(r * N + x);
      S.push({ dir: 'A', cells: cells });
    }
    for (c = 0; c < N; c++) for (r = 0; r < N;) {
      if (g[r * N + c]) { r++; continue; }
      s = r; while (r < N && !g[r * N + c]) r++;
      var cl = []; for (var y = s; y < r; y++) cl.push(y * N + c);
      S.push({ dir: 'D', cells: cl });
    }
    return S;
  }

  function connected(g, N) {
    var start = -1, open = 0;
    for (var i = 0; i < N * N; i++) if (!g[i]) { open++; if (start < 0) start = i; }
    var seen = new Uint8Array(N * N), st = [start], cnt = 0; seen[start] = 1;
    while (st.length) {
      var p = st.pop(); cnt++;
      var r = (p / N) | 0, c = p % N, nb = [];
      if (r > 0) nb.push(p - N); if (r < N - 1) nb.push(p + N);
      if (c > 0) nb.push(p - 1); if (c < N - 1) nb.push(p + 1);
      for (var j = 0; j < nb.length; j++) if (!g[nb[j]] && !seen[nb[j]]) { seen[nb[j]] = 1; st.push(nb[j]); }
    }
    return cnt === open;
  }

  function makePattern(N, preset, rand) {
    for (var attempt = 0; attempt < 400; attempt++) {
      var g = new Uint8Array(N * N);
      var lo = preset.blocks[0], hi = preset.blocks[1];
      var target = Math.round(N * N * (lo + rand() * (hi - lo)));
      var count = 0, tries = 0;
      while (count < target && tries++ < 4000) {
        var p = (rand() * N * N) | 0, q = N * N - 1 - p;
        if (g[p]) continue;
        g[p] = 1; g[q] = 1;
        var bad = false, S = slotsOf(g, N);
        for (var k = 0; k < S.length; k++) if (S[k].cells.length < 3) { bad = true; break; }
        if (!bad) bad = !connected(g, N);
        if (bad) { g[p] = 0; g[q] = 0; } else count += p === q ? 1 : 2;
      }
      var S2 = slotsOf(g, N), ok = true, threes = 0;
      for (var m = 0; m < S2.length; m++) {
        var L = S2[m].cells.length;
        if (L > preset.maxLen) { ok = false; break; }
        if (L === 3) threes++;
      }
      if (ok && threes / S2.length <= 0.34) return g;
    }
    return null;
  }

  var TEMPLATES = {};
  function pickTemplate(list, N, rand) {
    var rows = list[(rand() * list.length) | 0].split('/'), g = new Uint8Array(N * N);
    var tr = rand() < 0.5, fl = rand() < 0.5;
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      var rr = tr ? c : r, cc = tr ? r : c; if (fl) cc = N - 1 - cc;
      g[r * N + c] = rows[rr][cc] === '#' ? 1 : 0;
    }
    return g;
  }
  function clash(a, b) { // one answer starts or ends the other (ILL/ILLNESS, SCAN/CTSCAN)
    if (a.length > b.length) { var t = a; a = b; b = t; }
    return b.indexOf(a) === 0 || b.lastIndexOf(a) === b.length - a.length;
  }
  function popcount(x) { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24; }

  function fill(bank, g, N, opts, rand) {
    var S = slotsOf(g, N), letters = new Int8Array(N * N).fill(-1);
    var cross = {}; S.forEach(function (s, i) { s.cells.forEach(function (c) { (cross[c] = cross[c] || []).push(i); }); });
    var assigned = new Array(S.length).fill(-1), usedWords = {}, nodes = 0, limit = opts.nodeLimit || 6000;
    var score = opts.score;

    function candMask(s) {
      var L = s.cells.length, ix = bank.idx[L];
      if (!ix) return null;
      var m = null;
      for (var p = 0; p < L; p++) {
        var ch = letters[s.cells[p]];
        if (ch < 0) continue;
        var b = ix.tab[p * 32 + ch];
        if (!b) return new Uint32Array(ix.w32);
        if (!m) m = b.slice(); else for (var k = 0; k < m.length; k++) m[k] &= b[k];
      }
      if (!m) { m = new Uint32Array(ix.w32).fill(0xFFFFFFFF); var extra = ix.w32 * 32 - ix.n; if (extra) m[ix.w32 - 1] >>>= extra; }
      return m;
    }
    function count(m) { var t = 0; for (var k = 0; k < m.length; k++) if (m[k]) t += popcount(m[k]); return t; }
    function list(m, L) {
      var ids = bank.byLen[L], out = [];
      for (var k = 0; k < m.length; k++) { var v = m[k]; while (v) { var b = v & -v; var bit = 31 - Math.clz32(b); out.push(ids[k * 32 + bit]); v ^= b; } }
      return out;
    }
    function rec() {
      if (++nodes > limit) return false;
      var best = -1, bestM = null, bestN = Infinity;
      for (var i = 0; i < S.length; i++) {
        if (assigned[i] >= 0) continue;
        var m = candMask(S[i]); if (!m) return false;
        var n = count(m);
        if (n === 0) return false;
        if (n < bestN) { bestN = n; best = i; bestM = m; if (n === 1) break; }
      }
      if (best < 0) return true;
      var s = S[best], L = s.cells.length;
      var placed = []; for (var pi = 0; pi < assigned.length; pi++) if (assigned[pi] >= 0) placed.push(bank.words[assigned[pi]][0]);
      var cands = list(bestM, L).filter(function (id) {
        if (usedWords[id] || (opts.allowed && !opts.allowed(id))) return false;
        var w0 = bank.words[id][0];
        for (var q0 = 0; q0 < placed.length; q0++) if (clash(w0, placed[q0])) return false;
        return true;
      });
      cands = cands.map(function (id) { return [id, score(id) + rand() * opts.noise]; })
        .sort(function (a, b) { return b[1] - a[1]; }).slice(0, 60);
      // look-ahead: every crossing slot must keep candidates; prefer words that leave crossings roomy
      var crossSlots = [];
      for (var cp = 0; cp < L; cp++) { var xs0 = cross[s.cells[cp]]; for (var t0 = 0; t0 < xs0.length; t0++) if (xs0[t0] !== best && assigned[xs0[t0]] < 0) crossSlots.push(xs0[t0]); }
      var saved = s.cells.map(function (x) { return letters[x]; }), scored = [];
      for (var ci = 0; ci < cands.length; ci++) {
        var wd = bank.words[cands[ci][0]][0];
        for (var pp = 0; pp < L; pp++) letters[s.cells[pp]] = wd.charCodeAt(pp) - 65;
        var minc = Infinity, logs = 0;
        for (var cs = 0; cs < crossSlots.length; cs++) { var mk = candMask(S[crossSlots[cs]]); var cn = mk ? count(mk) : 0; if (cn < minc) minc = cn; logs += Math.log(cn + 1); if (!cn) break; }
        if (minc > 0) scored.push([cands[ci][0], cands[ci][1] + (crossSlots.length ? logs / crossSlots.length : 0) * 0.8]);
      }
      for (pp = 0; pp < L; pp++) letters[s.cells[pp]] = saved[pp];
      cands = scored.sort(function (a, b) { return b[1] - a[1]; }).slice(0, opts.branch || 12);
      for (var c = 0; c < cands.length; c++) {
        var id = cands[c][0], w = bank.words[id][0], prev = s.cells.map(function (x) { return letters[x]; });
        for (var p = 0; p < L; p++) letters[s.cells[p]] = w.charCodeAt(p) - 65;
        assigned[best] = id; usedWords[id] = 1;
        // completed crossings must be real, unused words
        var done = [], ok = true;
        for (p = 0; p < L && ok; p++) {
          var xs = cross[s.cells[p]];
          for (var t = 0; t < xs.length; t++) {
            var j = xs[t]; if (j === best || assigned[j] >= 0) continue;
            var full = S[j].cells.every(function (q) { return letters[q] >= 0; });
            if (!full) continue;
            var mm = candMask(S[j]), only = list(mm, S[j].cells.length).filter(function (x) {
              if (usedWords[x]) return false;
              var wx = bank.words[x][0];
              for (var a2 = 0; a2 < assigned.length; a2++) if (assigned[a2] >= 0 && clash(wx, bank.words[assigned[a2]][0])) return false;
              return true;
            });
            if (!only.length) { ok = false; break; }
            assigned[j] = only[0]; usedWords[only[0]] = 1; done.push(j);
          }
        }
        if (ok && rec()) return true;
        for (var d = 0; d < done.length; d++) { delete usedWords[assigned[done[d]]]; assigned[done[d]] = -1; }
        delete usedWords[id]; assigned[best] = -1;
        for (p = 0; p < L; p++) letters[s.cells[p]] = prev[p];
      }
      return false;
    }
    if (!rec()) return null;
    return { slots: S, assigned: assigned, letters: letters };
  }

  function number(g, N, S, assigned, bank) {
    var nums = {}, n = 0;
    for (var i = 0; i < N * N; i++) {
      if (g[i]) continue;
      var r = (i / N) | 0, c = i % N;
      var a = (c === 0 || g[i - 1]) && c < N - 1 && !g[i + 1];
      var d = (r === 0 || g[i - N]) && r < N - 1 && !g[i + N];
      if (a || d) nums[i] = ++n;
    }
    return S.map(function (s, k) {
      var start = s.cells[0];
      return { num: nums[start], dir: s.dir, row: (start / N) | 0, col: start % N, len: s.cells.length, id: assigned[k], answer: bank.words[assigned[k]][0] };
    }).sort(function (a, b) { return a.dir === b.dir ? a.num - b.num : (a.dir === 'A' ? -1 : 1); });
  }

  /* opts: {difficulty, seed, timeMs, size?, usedClues?: Set of normalized clue text, answerUses?: map id->uses, maxAnswerUses?} */
  function generate(bank, opts) {
    var diff = opts.difficulty || 'medium', preset = Object.assign({}, PRESETS[diff]);
    if (opts.size) { preset.size = opts.size; preset.maxLen = Math.min(opts.size - 2, preset.maxLen + (opts.size - preset.size)); }
    var N = preset.size, lvl = LEVEL[diff], rand = rng(opts.seed || (Date.now() & 0x7fffffff));
    var t0 = Date.now(), budget = opts.timeMs || 4000, best = null, attempts = 0;
    var used = opts.usedClues, uses = opts.answerUses || {}, maxUses = opts.maxAnswerUses || 99;
    function clueFor(id) {
      var w = bank.words[id], order = lvl === 1 ? [1, 2, 3] : lvl === 2 ? [2, 1, 3] : [3, 2, 1];
      for (var k = 0; k < order.length; k++) { var arr = [].concat(w[order[k]] || []); for (var a = 0; a < arr.length; a++) if (!used || !used.has(norm(arr[a]))) return arr[a]; }
      return null;
    }
    var allowed = function (id) { return (uses[id] || 0) < maxUses && clueFor(id) !== null; };
    var score = function (id) {
      var w = bank.words[id], q = w[4] || 2, f = w[5] || 3, pen = (uses[id] || 0) * 1.5;
      return (lvl === 1 ? f * 1.3 : lvl === 2 ? f : f * 0.6) + q * (lvl === 3 ? 1.6 : 1.1) + (w[6] ? 1.2 : 0) - pen;
    };
    var tpls = (opts.templates || TEMPLATES)[N], fills = 0, want = opts.fills || 3;
    while (opts.deterministic ? (attempts < (opts.maxAttempts || 400) && fills < want) : (Date.now() - t0 < budget || (!best && Date.now() - t0 < budget * 4))) {
      attempts++;
      var g = tpls && tpls.length ? pickTemplate(tpls, N, rand) : makePattern(N, preset, rand); if (!g) continue;
      var res = fill(bank, g, N, { score: score, allowed: allowed, noise: 2.2, branch: 16, nodeLimit: 4000 }, rand);
      if (!res) continue;
      var tot = 0; res.assigned.forEach(function (id) { tot += score(id); });
      var avg = tot / res.assigned.length;
      fills++;
      if (!best || avg > best.avg) best = { g: g, res: res, avg: avg };
      if (opts.firstFit) break;
    }
    if (!best) return null;
    var entries = number(best.g, N, best.res.slots, best.res.assigned, bank);
    var local = new Set();
    entries.forEach(function (e) {
      var w = bank.words[e.id], order = lvl === 1 ? [1, 2, 3] : lvl === 2 ? [2, 1, 3] : [3, 2, 1];
      outer: for (var k = 0; k < order.length; k++) {
        var arr = [].concat(w[order[k]] || []);
        for (var a = 0; a < arr.length; a++) {
          var t = arr[a], nt = norm(t);
          if (local.has(nt) || (used && used.has(nt))) continue;
          e.clue = t; local.add(nt); break outer;
        }
      }
      if (!e.clue) e.clue = [].concat(w[lvl])[0];
    });
    var rows = [];
    for (var r = 0; r < N; r++) { var row = ''; for (var c = 0; c < N; c++) row += best.g[r * N + c] ? '#' : String.fromCharCode(65 + best.res.letters[r * N + c]); rows.push(row); }
    return { size: N, difficulty: diff, grid: rows, quality: Math.round(best.avg * 100) / 100, attempts: attempts,
      entries: entries.map(function (e) { return { num: e.num, dir: e.dir, row: e.row, col: e.col, len: e.len, answer: e.answer, clue: e.clue }; }) };
  }
  function norm(t) { return String(t).toLowerCase().replace(/[^a-z0-9_]+/g, ' ').trim(); }

  var api = { Bank: Bank, generate: generate, PRESETS: PRESETS, norm: norm, setTemplates: function (t) { TEMPLATES = t; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.XWEngine = api;

  // Web Worker mode: postMessage({type:'init', words}) then {type:'gen', opts}
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) {
    var bank = null;
    root.onmessage = function (ev) {
      var m = ev.data;
      if (m.type === 'init') { bank = new Bank(m.words); if (m.templates) TEMPLATES = m.templates; root.postMessage({ type: 'ready' }); }
      else if (m.type === 'gen') { root.postMessage({ type: 'puzzle', reqId: m.reqId, puzzle: generate(bank, m.opts) }); }
    };
  }
})(typeof self !== 'undefined' ? self : this);
