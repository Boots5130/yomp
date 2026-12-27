/* Makes a whole landscape from a hill code: shape of the ground, water, woods, tracks, landmarks, names and a route.
   No page code in here, so it can be tested on its own. Distances are metres; e = east, n = north, map runs 0 to 3000. */
(function (root) {
  const N = 513, CELL = 10, OFF = 1060, MAP = 3000;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

  function rng(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
    let a = h >>> 0;
    const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    f(); f();
    f.pick = l => l[Math.floor(f() * l.length)]; f.range = (a, b) => a + (b - a) * f();
    f.shuffle = l => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
    return f;
  }
  function perlin(r) {
    const p = new Uint8Array(512), o = r.shuffle([...Array(256).keys()]); for (let i = 0; i < 512; i++) p[i] = o[i & 255];
    const G = [...Array(16)].map((_, i) => [Math.cos(i * Math.PI / 8) * 1.45, Math.sin(i * Math.PI / 8) * 1.45]);
    const f = t => t * t * t * (t * (t * 6 - 15) + 10);
    const noise = (x, y) => {
      const X = Math.floor(x), Y = Math.floor(y); x -= X; y -= Y;
      const a = p[(X & 255) + p[Y & 255]] & 15, b = p[(X + 1 & 255) + p[Y & 255]] & 15, c = p[(X & 255) + p[Y + 1 & 255]] & 15, d = p[(X + 1 & 255) + p[Y + 1 & 255]] & 15;
      const u = f(x), v = f(y);
      return lerp(lerp(G[a][0] * x + G[a][1] * y, G[b][0] * (x - 1) + G[b][1] * y, u), lerp(G[c][0] * x + G[c][1] * (y - 1), G[d][0] * (x - 1) + G[d][1] * (y - 1), u), v);
    };
    noise.fbm = (x, y, n) => { let s = 0, a = 1, t = 0; for (let i = 0; i < n; i++) { s += a * noise(x + i * 17.3, y - i * 9.1); t += a; a *= .5; x *= 2.03; y *= 2.03; } return s / t; };
    return noise;
  }
  /* Smallest-first queue */
  function heap(cap) {
    let k = new Float64Array(cap), v = new Int32Array(cap), n = 0;
    return {
      get size() { return n; },
      push(key, val) { if (n === k.length) { const a = new Float64Array(n * 2), b = new Int32Array(n * 2); a.set(k); b.set(v); k = a; v = b; } let i = n++; while (i) { const p = i - 1 >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; },
      pop() { const out = v[0], key = k[--n], val = v[n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = key; v[i] = val; return out; }
    };
  }

  const NAMES = {
    fells: {
      first: ['Raven', 'Cold', 'Black', 'Grey', 'Hare', 'Wether', 'Bleak', 'Crow', 'Stag', 'Whin', 'Thorn', 'Winter', 'Kestrel', 'Long', 'Hollin', 'Rowan', 'Brack', 'Yew', 'Otter', 'Gallow', 'Peat', 'Drover'],
      hill: [' Fell', ' Pike', ' Crag', ' Law', ' Rigg', ' Tor', ' How'], water: [' Tarn', ' Water', 'mere'], stream: [' Beck', ' Burn', ' Gill', ' Sike'], valley: ['dale', 'hope', ' Clough', ' Bottom'], wood: [' Wood', ' Plantation', ' Spinney']
    },
    appalachia: {
      first: ['Laurel', 'Panther', 'Buck', 'Paint', 'Turkey', 'Bear', 'Sugar', 'Locust', 'Hickory', 'Copperhead', 'Sassafras', 'Wildcat', 'Chestnut', 'Fiddler', 'Coal', 'Muddy', 'Owl', 'Granny', 'Dogwood', 'Rattlesnake', 'Lonesome', 'Blackberry'],
      hill: [' Knob', ' Mountain', ' Ridge', ' Top', ' Bald'], water: [' Pond', ' Lake'], stream: [' Run', ' Fork', ' Creek', ' Branch', ' Lick'], valley: [' Hollow', ' Cove', ' Gap', ' Bottom'], wood: [' Woods', ' Thicket', ' Grove']
    }
  };
  /* what: how it reads in a sentence. old: lettered in blackletter on the map */
  const KINDS = {
    bothy: { name: 'Bothy', what: 'the bothy' }, cabin: { name: 'Cabin', what: 'the cabin' },
    trig: { name: 'Trig pillar', what: 'the trig pillar' }, tower: { name: 'Fire tower', what: 'the fire tower' },
    cairn: { name: 'Cairn', what: 'the cairn' }, stones: { name: 'Stone circle', what: 'the stone circle', old: 1 }, ruin: { name: 'Ruined chapel', what: 'the ruined chapel', old: 1 },
    fold: { name: 'Sheepfold', what: 'the sheepfold' }, boulder: { name: 'Boulder', what: 'the big boulder' }, pine: { name: 'Lone pine', what: 'the lone pine' }, oak: { name: 'Lone oak', what: 'the lone oak' },
    chimney: { name: 'Old chimney', what: 'the old chimney', old: 1 }, barn: { name: 'Barn', what: 'the barn' }, still: { name: 'Moonshine still', what: 'the moonshine still' }
  };

  function make(code) {
    code = String(code).toUpperCase();
    const r = rng(code), region = code[0] === 'F' ? 'fells' : code[0] === 'A' ? 'appalachia' : r() < .5 ? 'fells' : 'appalachia', ap = region === 'appalachia';
    const noise = perlin(r), T = N * N, h = new Float32Array(T), at = (i, j) => j * N + i;
    const E = i => i * CELL - OFF, phi = r.range(0, Math.PI), cp = Math.cos(phi), sp = Math.sin(phi);
    // ---- the shape of the ground
    const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
    const M = 257, big = new Float32Array(M * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const e = E(i * 2) + 7000, n = E(j * 2) + 7000; let y;
      if (ap) { // long parallel ridges cut by hollows
        const u = e * cp + n * sp + 200 * noise(e / 1100, n / 1100), v = -e * sp + n * cp + 170 * noise(e / 900 + 9, n / 900);
        const ridge = 1 - Math.abs(noise(u / 3400, v / 950)) * 1.7;
        y = 250 + 190 * Math.pow(Math.max(0, ridge), 1.6) + 85 * noise.fbm(u / 620, v / 900, 3) + 17 * noise(e / 170, n / 170);
      } else { // rounder tops, steeper sides
        const u = e + 210 * noise(e / 900, n / 900), v = n + 210 * noise(e / 900 + 31, n / 900 + 7), a = noise.fbm(u / 1700, v / 1700, 3);
        const ridge = Math.pow(1 - Math.min(1, Math.abs(noise(u / 1500 + 5, v / 1500)) * 1.9), 2);
        y = 260 + 330 * a + 130 * ridge * smooth(-.25, .35, a) + 38 * noise.fbm(e / 330, n / 330, 3);
      }
      big[j * M + i] = y;
    }
    // let rain run over it for a long time: rivers cut down, hillsides slump, and proper valleys appear
    const wob = Float32Array.from({ length: M * M }, () => r() ** 3 * .5); // tiny bumps, so rivers wander over flat ground
    for (let pass = 0; pass < 9; pass++) {
      const S = M * M, f = new Float32Array(big), to = new Int32Array(S).fill(-1), ord = new Int32Array(S), dn = new Uint8Array(S), Q = heap(S), A = new Float32Array(S).fill(1); let k = 0;
      for (let i = 0; i < M; i++) for (const c of [i, (M - 1) * M + i, i * M, i * M + M - 1]) if (!dn[c]) { dn[c] = 1; Q.push(f[c], c); }
      while (Q.size) { const c = Q.pop(), ci = c % M, cj = c / M | 0; ord[k++] = c; for (let z = 0; z < 8; z++) { const i = ci + DX[z], j = cj + DY[z]; if (i < 0 || j < 0 || i >= M || j >= M) continue; const d = j * M + i; if (dn[d]) continue; dn[d] = 1; to[d] = c; f[d] = Math.max(big[d], f[c] + .01 + wob[d]); Q.push(f[d], d); } }
      for (let x = S - 1; x >= 0; x--) if (to[ord[x]] >= 0) A[to[ord[x]]] += A[ord[x]];
      for (let x = 0; x < S; x++) { const c = ord[x], t = to[c]; if (t < 0) { big[c] -= 1.2 * Math.min(6, Math.sqrt(A[c]) / 8); continue; } const K = .02 * Math.sqrt(A[c]); big[c] = Math.max((f[c] + K * big[t]) / (1 + K), big[t] + .02); }
      const o = big.slice(); for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) { const c = j * M + i; big[c] = o[c] * .72 + .07 * (o[c - 1] + o[c + 1] + o[c - M] + o[c + M]); }
    }
    const cub = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))), g = (i, j) => big[clamp(j, 0, M - 1) * M + clamp(i, 0, M - 1)];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i >> 1, y = j >> 1, t = (i & 1) / 2, u = (j & 1) / 2, row = b => t ? cub(g(x - 1, b), g(x, b), g(x + 1, b), g(x + 2, b), t) : g(x, b);
      h[at(i, j)] = (u ? cub(row(y - 1), row(y), row(y + 1), row(y + 2), u) : row(y));
    }
    // rough up the slopes but leave valley floors smooth, so they drain
    const base = h.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const c = at(i, j), e = E(i), n = E(j), s = Math.hypot(base[c + 1] - base[c - 1], base[c + N] - base[c - N]) / 20; h[c] += smooth(.04, .3, s) * (1.6 * noise(e / 42 + 99, n / 42) + 4 * noise(e / 110, n / 110 + 40)); }
    const dug = new Set();
    // a few hollows for water to sit in
    for (let t = 0, made = 0, want = ap ? r.pick([1, 1, 2]) : r.pick([2, 3, 4]); t < 400 && made < want; t++) {
      const i = Math.floor(r.range(125, 388)), j = Math.floor(r.range(125, 388)), R = r.range(5, ap ? 9 : 13), y = h[at(i, j)];
      if ([[R, 0], [-R, 0], [0, R], [0, -R]].some(([a, b]) => Math.abs(h[at(Math.round(i + a), Math.round(j + b))] - y) > R * 1.25)) continue;
      for (let b = -20; b <= 20; b++) for (let a = -20; a <= 20; a++) { const d = Math.hypot(a, b) / (R * (1 + .45 * noise((i + a) / 9, (j + b) / 9))); if (d < 1.4) { const c = at(i + a, j + b); h[c] = lerp(h[c], y - 7 * (1 - d * d), smooth(1.4, .8, d)); } }
      dug.add(at(i, j)); made++;
    }
    // ---- water: fill every hollow to its lip, then let each cell drain to the one that flooded it
    const done = new Uint8Array(T), parent = new Int32Array(T).fill(-1), order = new Int32Array(T), fill = new Float32Array(h), q = heap(T), bump = Float32Array.from({ length: T }, () => r() ** 3 * .12); let k = 0;
    for (let i = 0; i < N; i++) for (const c of [at(i, 0), at(i, N - 1), at(0, i), at(N - 1, i)]) if (!done[c]) { done[c] = 1; q.push(h[c], c); }
    while (q.size) {
      const c = q.pop(), ci = c % N, cj = c / N | 0; order[k++] = c;
      for (let z = 0; z < 8; z++) { const i = ci + DX[z], j = cj + DY[z]; if (i < 0 || j < 0 || i >= N || j >= N) continue; const d = at(i, j); if (done[d]) continue; done[d] = 1; parent[d] = c; fill[d] = Math.max(h[d], fill[c] + .001 + bump[d]); q.push(fill[d], d); }
    }
    const lake = new Uint8Array(T), seen = new Uint8Array(T), lakes = []; let extra = 0;
    for (let c = 0; c < T; c++) if (!seen[c] && fill[c] - h[c] > .7) {
      const cells = [c]; seen[c] = 1; let deep = 0;
      for (let x = 0; x < cells.length; x++) { const d = cells[x], i = d % N, j = d / N | 0; deep = Math.max(deep, fill[d] - h[d]); for (const [a, b] of D8.slice(0, 4)) { const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= N || J >= N) continue; const m = at(I, J); if (!seen[m] && fill[m] - h[m] > .7) { seen[m] = 1; cells.push(m); } } }
      if (deep > 2 && cells.length > 22 && (cells.some(d => dug.has(d)) || cells.length > 90 && deep > 5 && extra++ < 2)) { let s = 0, t = 0; const lvl = Math.min(...cells.slice(0, 5000).map(d => fill[d])); for (const d of cells) { lake[d] = 1; s += d % N; t += d / N | 0; fill[d] = lvl; } lakes.push({ e: E(s / cells.length), n: E(t / cells.length), size: cells.length }); }
    }
    h.set(fill);
    const acc = new Float32Array(T).fill(1); for (let x = T - 1; x >= 0; x--) if (parent[order[x]] >= 0) acc[parent[order[x]]] += acc[order[x]];
    const THR = 1100, stream = new Uint8Array(T), fed = new Uint8Array(T); for (let c = 0; c < T; c++) if (acc[c] > THR) { stream[c] = 1; if (parent[c] >= 0) fed[parent[c]] = 1; }
    const curve = pts => { for (let t = 0; t < 2; t++) { const o = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = pts[i], [c, d] = pts[i + 1]; o.push([a * .75 + c * .25, b * .75 + d * .25], [a * .25 + c * .75, b * .25 + d * .75]); } o.push(pts[pts.length - 1]); pts = o; } return pts; };
    const thin = pts => pts.filter((p, i) => !i || i === pts.length - 1 || i % 2 === 0);
    const used = new Uint8Array(T), streams = [];
    for (const c0 of order.slice().reverse()) if (stream[c0] && !fed[c0]) {
      let c = c0, line = []; const cut = () => { if (line.length > 6) streams.push({ pts: curve(thin(line)), flow: acc[c] }); line = []; };
      while (c >= 0) { if (lake[c]) { line.push([E(c % N), E(c / N | 0)]); cut(); while (c >= 0 && lake[c]) c = parent[c]; if (c < 0) break; } line.push([E(c % N), E(c / N | 0)]); if (used[c]) break; used[c] = 1; c = parent[c]; }
      if (line.length) { c = Math.max(c, 0); cut(); }
    }
    for (let c = 0; c < T; c++) if (stream[c] && !lake[c]) h[c] -= 1.1;

    const H = (e, n) => { const x = clamp((e + OFF) / CELL, 0, N - 1.001), y = clamp((n + OFF) / CELL, 0, N - 1.001), i = x | 0, j = y | 0, u = x - i, v = y - j, a = h[at(i, j)], b = h[at(i + 1, j)], c = h[at(i, j + 1)], d = h[at(i + 1, j + 1)]; return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); };
    const cellAt = (e, n) => at(clamp(Math.round((e + OFF) / CELL), 0, N - 1), clamp(Math.round((n + OFF) / CELL), 0, N - 1));
    const steep = (e, n) => Math.hypot(H(e + 12, n) - H(e - 12, n), H(e, n + 12) - H(e, n - 12)) / 24;
    // ---- woods, as a smooth 0..1 field (0.5 is the edge)
    const wood = new Float32Array(T); let lo = 1e9, hi = -1e9; for (let j = 106; j <= 406; j++) for (let i = 106; i <= 406; i++) { const y = h[at(i, j)]; lo = Math.min(lo, y); hi = Math.max(hi, y); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const c = at(i, j), e = E(i), n = E(j), w = noise.fbm(e / 520 + 50, n / 520 + 50, 3), up = (h[c] - lo) / (hi - lo); wood[c] = lake[c] ? 0 : clamp(.5 + (w - (ap ? .03 : .2) - (ap ? .5 * smooth(.8, 1, up) : .7 * smooth(.45, .75, up))) * 5, 0, 1); }

    // ---- landmarks
    const marks = [], far = (e, n, d) => marks.every(m => Math.hypot(m.e - e, m.n - n) > d), inMap = (e, n, p) => e > p && n > p && e < MAP - p && n < MAP - p;
    const put = (kind, e, n) => { const m = { id: marks.length, kind, e: Math.round(e), n: Math.round(n), rot: r.range(0, 6.28), ...KINDS[kind] }; marks.push(m); const c = cellAt(e, n), ci = c % N, cj = c / N | 0; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const d = at(ci + a, cj + b); wood[d] = Math.min(wood[d], .1); } return m; };
    const tops = [];
    for (let j = 118; j < 395; j += 1) for (let i = 118; i < 395; i += 1) { const c = at(i, j), y = h[c]; let top = !lake[c]; for (let a = 0; top && a < 16; a++) for (const d of [3, 10, 20]) if (h[at(Math.round(i + d * Math.cos(a * .3927)), Math.round(j + d * Math.sin(a * .3927)))] >= y) { top = false; break; } if (top) tops.push({ e: E(i), n: E(j), y }); }
    tops.sort((a, b) => b.y - a.y);
    const hills = []; for (const t of tops) if (hills.every(o => Math.hypot(o.e - t.e, o.n - t.n) > 420) && hills.length < 7) hills.push(t);
    if (hills[0]) put(ap ? 'tower' : 'trig', hills[0].e, hills[0].n);
    hills.slice(1, 4).forEach(t => put('cairn', t.e, t.n));
    const near = (e, n, f, d) => { for (let a = 0; a < 12; a++) if (f[cellAt(e + d * Math.cos(a * .52), n + d * Math.sin(a * .52))]) return true; return false; };
    const place = (kind, count, ok, gap = 300) => { for (let t = 0; t < 500 && count; t++) { const e = r.range(170, MAP - 170), n = r.range(170, MAP - 170), c = cellAt(e, n); if (lake[c] || stream[c] || near(e, n, lake, 30) || near(e, n, stream, 18) || !far(e, n, gap) || !ok(e, n, c, t / 500)) continue; put(kind, e, n); count--; } };
    const flat = s => (e, n, c, t) => steep(e, n) < s + t * .3, low = (e, n, c, t) => steep(e, n) < .12 + t * .3 && (h[c] - lo) / (hi - lo) < .45 + t;
    place(ap ? 'cabin' : 'bothy', 2, low, 700);
    if (ap) { place('barn', 1, low); place('chimney', 2, flat(.18)); place('still', 1, (e, n, c, t) => near(e, n, stream, 50) || t > .7); place('oak', 2, (e, n, c, t) => wood[c] < .3 + t); place('boulder', 3, flat(.4)); }
    else { place('stones', 1, flat(.12)); place('ruin', 1, low); place('fold', 2, flat(.25)); place('pine', 2, (e, n, c, t) => wood[c] < .2 + t); place('boulder', 3, flat(.4)); }

    // ---- how long ground takes to cross: Naismith's rule (12 min a km, plus a minute for every 10 m climbed)
    const track = new Uint8Array(T);
    const pace = c => track[c] ? .66 : wood[c] > .5 ? 1.05 : .74; // seconds a metre on the flat
    function route(a, b, bend = 1) { // quickest way between two points, avoiding water
      const s = cellAt(a.e, a.n), g = cellAt(b.e, b.n), gi = g % N, gj = g / N | 0, cost = new Float32Array(T).fill(1e9), from = new Int32Array(T).fill(-1), open = heap(8192), shut = new Uint8Array(T);
      cost[s] = 0; open.push(0, s);
      while (open.size) {
        const c = open.pop(); if (c === g) break; if (shut[c]) continue; shut[c] = 1; const ci = c % N, cj = c / N | 0;
        for (let z = 0; z < 8; z++) { const x = DX[z], y = DY[z], i = ci + x, j = cj + y; if (i < 100 || j < 100 || i > 412 || j > 412) continue; const d = at(i, j); if (lake[d] || shut[d]) continue; const len = x && y ? 14.14 : 10, up = h[d] - h[c], t = len * pace(d) * (Math.abs(up) / len > .8 ? 3 : 1) + Math.max(0, up) * 6 * bend + (stream[d] ? 12 : 0), w = cost[c] + t; if (w < cost[d]) { cost[d] = w; from[d] = c; open.push(w + Math.hypot(gi - i, gj - j) * 6.5, d); } }
      }
      if (from[g] < 0) return null;
      const cells = []; let c = g, climb = 0; while (c >= 0) { cells.push(c); if (from[c] >= 0) climb += Math.max(0, h[c] - h[from[c]]); c = from[c]; } cells.reverse();
      return { cells, pts: cells.map(c => [E(c % N), E(c / N | 0)]), secs: cost[g], climb, dist: cells.reduce((s, c, i) => i ? s + Math.hypot(c % N - cells[i - 1] % N, (c / N | 0) - (cells[i - 1] / N | 0)) * 10 : 0, 0) };
    }
    const homes = marks.filter(m => m.kind === 'bothy' || m.kind === 'cabin'), tracks = [];
    if (homes[0]) { // a few tracks: between shelters, and off the sheet
      const ends = [homes[1], { e: r() < .5 ? -40 : MAP + 40, n: r.range(400, 2600) }, { e: r.range(400, 2600), n: r() < .5 ? -40 : MAP + 40 }, marks.find(m => m.kind === (ap ? 'barn' : 'ruin'))].filter(Boolean);
      for (const t of ends) { const p = route(homes[0], t, 2.2); if (!p) continue; p.cells.forEach(c => { track[c] = 1; }); tracks.push(curve(thin(p.pts))); }
    }

    // ---- names
    const W = NAMES[region], firsts = r.shuffle(W.first); let f = 0; const nm = l => firsts[f++ % firsts.length] + r.pick(l), labels = [];
    hills.slice(0, 5).forEach((t, i) => { t.name = nm(W.hill); labels.push({ type: 'hill', text: t.name, e: t.e, n: t.n, y: Math.round(t.y), big: i < 2 }); });
    lakes.filter(l => inMap(l.e, l.n, 120) && l.size > 40).sort((a, b) => b.size - a.size).slice(0, 3).forEach(l => labels.push({ type: 'water', text: nm(W.water), e: l.e, n: l.n }));
    streams.map(s => ({ s, len: s.pts.filter(p => inMap(p[0], p[1], 100)).length })).filter(x => x.len > 50).sort((a, b) => b.len - a.len).slice(0, 4).forEach(({ s }) => {
      const inn = s.pts.filter(p => inMap(p[0], p[1], 200)); if (inn.length < 30) return; const i = Math.floor(inn.length * .5), a = inn[Math.max(0, i - 14)], b = inn[Math.min(inn.length - 1, i + 14)];
      let ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI; labels.push({ type: 'stream', text: nm(W.stream), e: inn[i][0], n: inn[i][1], ang });
    });
    const spot = (type, list, test) => { for (let t = 0; t < 400; t++) { const e = r.range(350, MAP - 350), n = r.range(250, MAP - 250); if (test(e, n) && labels.every(l => Math.hypot(l.e - e, (l.n - n) * 2) > 480) && far(e, n, 130)) { labels.push({ type, text: nm(list), e, n }); return; } } };
    for (let i = 0; i < 3; i++) spot('wood', W.wood, (e, n) => [0, 90, -90].every(d => wood[cellAt(e + d, n)] > .6));
    for (let i = 0; i < 2; i++) spot('valley', W.valley, (e, n) => (H(e, n) - lo) / (hi - lo) < .35 && !near(e, n, lake, 60));
    const title = (labels.find(l => l.type === 'valley') || labels[0] || { text: 'The Hill' }).text + ' & ' + (hills[0] ? hills[0].name : 'Beyond');

    // ---- a route: start at a shelter, visit landmarks, come home
    function course(size) {
      const want = { short: 3, medium: 5, long: 7 }[size] || 3, R = rng(code + size), home = homes[0] || marks[0]; let best = null;
      const pts = marks.filter(m => m !== home);
      for (let t = 0; t < 900; t++) {
        const pickd = [home]; let score = 0;
        while (pickd.length <= want) { const last = pickd[pickd.length - 1], opts = pts.filter(m => !pickd.includes(m) && (d => d > 330 && d < 1150)(Math.hypot(m.e - last.e, m.n - last.n))); if (!opts.length) { score = -99; break; } pickd.push(R.pick(opts)); }
        if (score < 0) continue;
        const kinds = new Set(pickd.map(m => m.kind)).size, back = Math.hypot(pickd[want].e - home.e, pickd[want].n - home.n); let total = back, turn = 0;
        for (let i = 1; i <= want; i++) total += Math.hypot(pickd[i].e - pickd[i - 1].e, pickd[i].n - pickd[i - 1].n);
        for (let i = 1; i < want; i++) { const a = pickd[i - 1], b = pickd[i], c = pickd[i + 1], x = Math.atan2(b.e - a.e, b.n - a.n) - Math.atan2(c.e - b.e, c.n - b.n); turn += Math.abs(Math.atan2(Math.sin(x), Math.cos(x))) > 2.4 ? 1 : 0; }
        score = kinds * 1.5 - turn * 2 - Math.max(0, back - 1100) / 200 - Math.abs(total - want * 720) / 600;
        if (!best || score > best.score) best = { score, list: pickd };
      }
      const list = best ? best.list : [home, ...pts.slice(0, want)], stops = [...list, home], legs = [], keep = [stops[0]];
      for (let i = 1; i < stops.length; i++) { const a = keep[keep.length - 1], b = stops[i], p = a === b ? null : route(a, b); if (!p) continue; keep.push(b); legs.push({ ...p, line: Math.hypot(b.e - a.e, b.n - a.n) }); }
      return { stops: keep, legs, par: legs.reduce((s, l) => s + l.secs, 0) };
    }
    const g0 = { e: 20 + Math.floor(r() * 60), n: 20 + Math.floor(r() * 60) };
    const pad = x => String(x).padStart(3, '0');
    const gridRef = (e, n) => `${pad(g0.e * 10 + Math.floor(clamp(e, 0, 2999) / 100))} ${pad(g0.n * 10 + Math.floor(clamp(n, 0, 2999) / 100))}`;
    return { code, region, h, wood, lake, stream, track, streams, tracks, marks, labels, hills, title, lo, hi, H, cellAt, pace, course, gridRef, grid0: g0, noise, usual: r.pick(['clear', 'clear', 'dusk', 'clag', 'snow', 'night']) };
  }

  /* Lines of equal value through a grid. get(i, j) on 0..w-1, 0..d-1. Returns [{ pts: [[x, y]], closed }] in grid units. */
  function contours(get, w, d, level) {
    const next = new Map(), key = (i, j, v) => (j * w + i) * 2 + v, P = new Map();
    const pt = (i, j, v) => { const k = key(i, j, v); if (!P.has(k)) { const a = get(i, j), b = v ? get(i, j + 1) : get(i + 1, j), t = clamp((level - a) / (b - a || 1), .001, .999); P.set(k, v ? [i, j + t] : [i + t, j]); } return k; };
    for (let j = 0; j < d - 1; j++) for (let i = 0; i < w - 1; i++) {
      const a = get(i, j) >= level, b = get(i + 1, j) >= level, c = get(i + 1, j + 1) >= level, e = get(i, j + 1) >= level, m = a | b << 1 | c << 2 | e << 3; if (!m || m === 15) continue;
      const S = () => pt(i, j, 0), R = () => pt(i + 1, j, 1), U = () => pt(i, j + 1, 0), L = () => pt(i, j, 1), add = (x, y) => next.set(x, y); // high ground kept on the left
      switch (m) { case 1: add(S(), L()); break; case 2: add(R(), S()); break; case 3: add(R(), L()); break; case 4: add(U(), R()); break; case 5: add(S(), R()); add(U(), L()); break; case 6: add(U(), S()); break; case 7: add(U(), L()); break; case 8: add(L(), U()); break; case 9: add(S(), U()); break; case 10: add(R(), U()); add(L(), S()); break; case 11: add(R(), U()); break; case 12: add(L(), R()); break; case 13: add(S(), R()); break; case 14: add(L(), S()); break; }
    }
    const out = [], ends = new Set(next.values()), walk = s => { const pts = []; let k = s; while (k !== undefined && next.has(k)) { pts.push(P.get(k)); const n = next.get(k); next.delete(k); k = n; } const closed = k === s; pts.push(P.get(k)); if (pts.length > 2) out.push({ pts, closed }); };
    for (const s of [...next.keys()]) if (!ends.has(s)) walk(s);
    for (const s of [...next.keys()]) if (next.has(s)) walk(s);
    return out;
  }
  const bearing = (a, b) => (Math.atan2(b.e - a.e, b.n - a.n) * 180 / Math.PI + 360) % 360;
  root.World = { make, contours, bearing, rng, clamp, lerp, smooth, KINDS, N, CELL, OFF, MAP };
  if (typeof module === 'object') module.exports = root.World;
})(globalThis);
