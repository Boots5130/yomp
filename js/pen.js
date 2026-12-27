/* Pen engine: turns glyph paths into timed pen strokes with real thick/thin.
   Glyphs are authored upright, y up, baseline 0, x-height 100. The slant is added here. */
(() => {
const STEP = 2;

function parse(d) {
  const tok = d.match(/[MLCRD]|-?\d*\.?\d+/g) || [];
  const out = []; let i = 0, cmd = '', x = 0, y = 0;
  const num = () => parseFloat(tok[i++]);
  const line = (x2, y2) => {
    const n = Math.max(1, Math.round(Math.hypot(x2 - x, y2 - y) / STEP));
    for (let k = 1; k <= n; k++) out.push([x + (x2 - x) * k / n, y + (y2 - y) * k / n]);
    x = x2; y = y2;
  };
  const cubic = (a, b, c, e, x2, y2) => {
    const len = Math.hypot(a - x, b - y) + Math.hypot(c - a, e - b) + Math.hypot(x2 - c, y2 - e);
    const n = Math.max(3, Math.round(len * .85 / STEP));
    for (let k = 1; k <= n; k++) {
      const t = k / n, u = 1 - t;
      out.push([u*u*u*x + 3*u*u*t*a + 3*u*t*t*c + t*t*t*x2, u*u*u*y + 3*u*u*t*b + 3*u*t*t*e + t*t*t*y2]);
    }
    x = x2; y = y2;
  };
  while (i < tok.length) {
    if (/[A-Z]/.test(tok[i])) cmd = tok[i++];
    if (cmd === 'M') { x = num(); y = num(); out.push([x, y]); cmd = 'L'; }
    else if (cmd === 'L') line(num(), num());
    else if (cmd === 'C') cubic(num(), num(), num(), num(), num(), num());
    else if (cmd === 'R') { // centripetal-ish spline through points
      const p = [];
      if (out.length) p.push([x, y]);
      while (i < tok.length && !/[A-Z]/.test(tok[i])) p.push([num(), num()]);
      if (!out.length) { out.push(p[0].slice()); x = p[0][0]; y = p[0][1]; }
      const dist = (a, b) => Math.max(1e-3, Math.hypot(a[0] - b[0], a[1] - b[1]));
      const tan = p.map((q, k) => {
        const a = p[k - 1], b = p[k + 1];
        if (!a || !b) return null;
        const da = Math.sqrt(dist(a, q)), db = Math.sqrt(dist(q, b));
        return [0, 1].map(j => (q[j]-a[j])/da - (b[j]-a[j])/(da+db) + (b[j]-q[j])/db);
      });
      for (let k = 0; k < p.length - 1; k++) {
        const a = p[k], b = p[k + 1], h = Math.sqrt(dist(a, b));
        let m0 = tan[k], m1 = tan[k + 1]; // open ends follow the curve they belong to
        if (!m0 && m1) m0 = m1.map((v, j) => 2*(b[j]-a[j])/h - v); else if (!m1 && m0) m1 = m0.map((v, j) => 2*(b[j]-a[j])/h - v);
        const c1 = m0 ? [a[0] + m0[0]*h/3, a[1] + m0[1]*h/3] : null;
        const c2 = m1 ? [b[0] - m1[0]*h/3, b[1] - m1[1]*h/3] : null;
        const q1 = c1 || [(a[0] + (c2||b)[0])/2, (a[1] + (c2||b)[1])/2];
        const q2 = c2 || [(b[0] + (c1||a)[0])/2, (b[1] + (c1||a)[1])/2];
        cubic(q1[0], q1[1], q2[0], q2[1], b[0], b[1]);
      }
    }
  }
  return out;
}

const smooth = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v*v*(3 - 2*v); };

function hull(p) {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const c = (o, a, b) => (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0]);
  const half = q => { const h = []; for (const v of q) { while (h.length > 1 && c(h[h.length-2], h[h.length-1], v) <= 0) h.pop(); h.push(v); } h.pop(); return h; };
  return half(p).concat(half(p.reverse()));
}
const disc = (x, y, r) => { const o = []; for (let k = 0; k < 12; k++) o.push([x + r*Math.cos(k*Math.PI/6), y + r*Math.sin(k*Math.PI/6)]); return o; };

/* Upright centreline -> positioned stroke: pts [{x,y,w}] (y down) and one polygon list per step. */
function ink(raw, hand, ox, oy, opt = {}) {
  const sl = hand.slant, S = ([x, y]) => [ox + x + y*sl, oy - y];
  const P = raw.filter((p, i) => !i || Math.hypot(p[0]-raw[i-1][0], p[1]-raw[i-1][1]) > .05);
  const n = P.length, pts = [], polys = [];
  if (opt.dot) {
    for (let k = 1; k <= 12; k++) {
      const q = S(P[0]), r = opt.dot * k / 12;
      pts.push({ x: q[0] + Math.cos(k)*r*.3, y: q[1] + Math.sin(k)*r*.3, w: r*2, p: k/12 });
      polys.push([disc(q[0], q[1], r)]);
    }
    return { pts, polys, dur: 260 };
  }
  const dir = [];
  for (let i = 0; i < n - 1; i++) { const dx = P[i+1][0]-P[i][0], dy = P[i+1][1]-P[i][1], l = Math.hypot(dx, dy); dir.push([dx/l, dy/l, l]); }
  if (!dir.length) dir.push([0, -1, 1]);
  const at = (i, j) => dir[Math.min(dir.length-1, Math.max(0, j === undefined ? i : j))];
  let pr = P.map((_, i) => { const a = at(i-1), b = at(i); return smooth(.5, .97, -(a[1]+b[1])/2) * (opt.p ?? 1); });
  if (hand.airy) pr = pr.map((v, i) => { // small curls stay light so they never clog
    const a = at(i-5), b = at(i+4), turn = Math.acos(Math.max(-1, Math.min(1, a[0]*b[0]+a[1]*b[1]))), R = 9*STEP/Math.max(.01, turn);
    return v * smooth(24, 58, R);
  });
  const win = Math.round((opt.s ?? 9) / STEP);
  for (let pass = 0; pass < 2; pass++) pr = pr.map((_, i) => {
    let s = 0, c = 0; for (let k = Math.max(0, i-win); k <= Math.min(n-1, i+win); k++) { s += pr[k]; c++; } return s/c;
  });
  let dur = 0; const thick = [];
  const Q = P.map(S);
  if (hand.type === 'pointed') {
    const W = P.map((_, i) => {
      if (hand.mono) return hand.mono;
      const [tx, ty] = at(i), k = Math.hypot(tx + ty*sl, ty); // keep hairlines even once slanted
      return hand.hair * Math.min(1.5, Math.max(.75, k)) * (1 - pr[i]) + hand.shade * pr[i];
    });
    const edge = (i, d) => { const h = W[i]/2; return [S([P[i][0]-d[1]*h, P[i][1]+d[0]*h]), S([P[i][0]+d[1]*h, P[i][1]-d[0]*h])]; };
    const mean = i => { const a = at(i-1), b = at(i), dot = a[0]*b[0]+a[1]*b[1]; if (dot < .75) return null; const l = Math.hypot(a[0]+b[0], a[1]+b[1]); return [(a[0]+b[0])/l, (a[1]+b[1])/l]; };
    for (let i = 0; i < n; i++) {
      pts.push({ x: Q[i][0], y: Q[i][1], w: W[i], p: hand.mono ? 0 : pr[i] });
      const list = [];
      if (i) {
        const d = at(i-1);
        list.push(hull([...edge(i-1, mean(i-1) || d), ...edge(i, mean(i) || d)]));
      }
      const end = i === 0 || i === n - 1;
      if ((end && (hand.mono || pr[i] < .6)) || (!end && !mean(i))) list.push(disc(Q[i][0], Q[i][1], W[i]*.5));
      polys.push(list);
      if (i) dur += dir[i-1][2] * (hand.mono ? 3.2 : 2.6 + pr[i]*2.2);
    }
    if (hand.faux) for (let a = 0; a < n; a++) if (pr[a] > .1) { // second line beside each downstroke, with the gap filled in
      let b = a, top = 0; while (b < n && pr[b] > .1) top = Math.max(top, pr[b++]);
      if (top > .45 && b - a > 11) {
        const side = i => { const d = at(i), w = pr[i]*hand.shade; return S([P[i][0]-d[1]*w, P[i][1]+d[0]*w]); }, t = { pts: [], polys: [], dur: 0 };
        for (let i = a; i < b; i++) {
          const e = side(i); t.pts.push({ x: e[0], y: e[1], w: hand.mono, p: 0 });
          t.polys.push(i > a ? [hull([S(P[i-1]), side(i-1), S(P[i]), e])] : [disc(e[0], e[1], hand.mono*.3)]);
          if (i > a) t.dur += dir[i-1][2] * 4;
        }
        t.dur = Math.max(260, t.dur); thick.push(t);
      }
      a = b;
    }
  } else {
    const a = hand.angle * Math.PI/180, h = hand.nib/2, ex = Math.cos(a)*h, ey = -Math.sin(a)*h, fx = Math.sin(a)*.9, fy = Math.cos(a)*.9;
    const nib = q => [[q[0]+ex+fx, q[1]+ey+fy], [q[0]+ex-fx, q[1]+ey-fy], [q[0]-ex+fx, q[1]-ey+fy], [q[0]-ex-fx, q[1]-ey-fy]];
    for (let i = 0; i < n; i++) {
      const u = i ? [Q[i][0]-Q[i-1][0], Q[i][1]-Q[i-1][1]] : [0, 1], l = Math.hypot(...u) || 1;
      const w = Math.abs(u[0]*ey - u[1]*ex) / l * 2 + 1.8;
      pts.push({ x: Q[i][0], y: Q[i][1], w, p: 0 });
      polys.push([hull(i ? [...nib(Q[i-1]), ...nib(Q[i])] : nib(Q[i]))]);
      if (i) dur += dir[i-1][2] * 3.6;
    }
  }
  return { pts, polys, dur: Math.max(220, dur), thick };
}

const unit = (a, b) => { const l = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1; return [(b[0]-a[0])/l, (b[1]-a[1])/l]; };
const curve = (a, ta, b, tb, k) => {
  const d = Math.hypot(b[0]-a[0], b[1]-a[1]) * (k || .4);
  return parse(`M ${a} C ${a[0]+ta[0]*d} ${a[1]+ta[1]*d} ${b[0]-tb[0]*d} ${b[1]-tb[1]*d} ${b[0]} ${b[1]}`.replace(/,/g, ' ')).slice(1);
};
const FIX = { '’': "'", '‘': "'", '“': '"', '”': '"', '–': '-', '—': '-', '…': '...', 'ß': 'ss', 'æ': 'ae', 'ø': 'o', 'Æ': 'AE', 'Ø': 'O' };
const clean = t => t.replace(/[’‘“”–—…ßæøÆØ]/g, c => FIX[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function layout(text, hand, maxWidth = 1500) {
  const G = hand.glyphs, words = [], skipped = new Set();
  for (const [li, para] of clean(text).split('\n').entries()) for (const w of para.split(/\s+/).filter(Boolean)) {
    const cs = [...w].filter(c => (G[c] && c !== '$') || (skipped.add(c), false));
    if (cs.length) words.push({ cs, para: li });
  }
  const built = words.map(({ cs, para }) => {
    const st = []; let x = 0, prev = null, minX = 1e9, maxX = -1e9; // prev = {arr, end, tan, hi}
    const finish = last => {
      if (!prev) return;
      const { arr, end, tan, hi } = prev, F = G.$;
      if (F && F.lo && last) { arr.push(...parse((hi ? F.hi : F.lo)(end[0], end[1])).slice(1)); prev.st.swash = true; prev = null; return; }
      arr.push(...(hi ? curve(end, tan, [end[0]+20, end[1]+6], [.8, .6]) : curve(end, tan, [end[0]+30, end[1]+50], [.45, .9])));
      prev = null;
    };
    cs.forEach((c, ci) => {
      const g = G[c], e = g.in;
      const F = G.$ || {}, fin = F.last && ci === cs.length - 1 && F.last[c];
      const parsed = g.s.map(st0 => fin && st0[0] === fin[0] ? fin : st0).map(([key, d, opt]) => ({ key, opt: opt || {}, raw: parse(d) }));
      if (prev && e) {
        const hi = prev.hi; let J, tan;
        if (e === 'trim') {
          const r = parsed[0].raw, lim = hi ? (g.joinHi || 74) : (g.join || 44);
          let k = r.findIndex(p => p[1] >= lim); if (k < 1) k = 1;
          J = r[k]; tan = unit(r[k-1], r[Math.min(k+1, r.length-1)]);
          parsed[0].raw = r.slice(k);
        } else if (e === 'oval') { J = hi ? [6, 80] : [1, 46]; tan = hi ? [.6, .8] : [.35, .94]; }
        else { J = hi ? [0, 88] : [0, 70]; tan = [.35, .94]; }
        const gap = hi ? (g.joinHi ? 62 : e === 'trim' ? 34 : 26) : e === 'stem' ? 38 : e === 'oval' ? 32 : g.joinHi ? 46 : 24;
        x = prev.end[0] + gap - J[0];
        prev.arr.push(...curve(prev.end, prev.tan, [J[0]+x, J[1]], tan, hi ? .5 : .42));
        prev = null;
      } else {
        if (prev) { const ex = prev.end[0]; finish(); x = ex + 48; }
        const curl = F.lead && !ci;
        if (e === 'stem') parsed.unshift({ key: 'lead', opt: {}, raw: parse(curl ? F.lead(-40, 0) + ' C -24 8 -8 40 0 72' : 'M -36 0 C -22 6 -8 40 0 72') });
        if (e === 'oval') parsed.unshift({ key: 'lead', opt: {}, raw: parse(curl ? F.lead(-32, 0) + ' C -18 8 -6 26 1 48' : 'M -28 0 C -16 6 -6 26 1 48') });
        if (e === 'trim' && curl) { const r = parsed[0].raw; parsed[0].raw = parse(F.lead(r[0][0], r[0][1])).concat(r.slice(3)); }
      }
      const shift = e === 'stem' || e === 'oval' ? parsed.length - g.s.length : 0;
      parsed.forEach((s, k) => {
        const arr = s.raw.map(p => [p[0]+x, p[1]]);
        st.push({ key: s.key, opt: s.opt, arr, char: c, ci, k });
        if (g.exit && k - shift === g.exit[0]) prev = { arr, st: st[st.length-1], end: arr[arr.length-1], tan: unit(arr[arr.length-3], arr[arr.length-1]), hi: g.exit[1] === 'hi' };
      });
      x += g.adv;
    });
    finish(true);
    for (const s of st) for (const p of s.arr) { const X = p[0] + p[1]*hand.slant; minX = Math.min(minX, X); maxX = Math.max(maxX, X); }
    return { st, cs, para, minX, maxX };
  });
  const strokes = [], chars = [], W = []; let lx = 0, line = 0, para = 0; const lines = [];
  built.forEach((w, wi) => {
    const width = w.maxX - w.minX, sp = hand.space;
    if (wi && (w.para !== para || lx + width > maxWidth)) { line++; lx = 0; }
    para = w.para;
    const ox = lx - w.minX, oy = line * hand.lead; lx += width + sp;
    lines[line] = lx - sp;
    const base = chars.length;
    w.cs.forEach(c => chars.push({ c, word: wi, line }));
    const from = strokes.length;
    for (const s of w.st) strokes.push({ ...ink(s.arr, hand, ox, oy, s.opt), key: s.key, swash: s.swash, char: s.char, ch: base + s.ci, k: s.k, word: wi, line });
    if (hand.faux) for (const s of strokes.slice(from)) (s.thick || []).forEach((t, n) => strokes.push({ ...t, key: 'thick', char: s.char, ch: s.ch, k: 100 + s.k*10 + n, word: wi, line }));
    W.push({ from, to: strokes.length, text: w.cs.join(''), line });
  });
  const box = list => { const b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; for (const s of list) for (const p of s.pts) { b.x0 = Math.min(b.x0, p.x-8); b.x1 = Math.max(b.x1, p.x+8); b.y0 = Math.min(b.y0, p.y-8); b.y1 = Math.max(b.y1, p.y+8); } return b; };
  chars.forEach((c, i) => { c.strokes = strokes.map((s, k) => s.ch === i ? k : -1).filter(k => k >= 0); c.box = box(c.strokes.map(k => strokes[k])); });
  W.forEach(w => w.box = box(strokes.slice(w.from, w.to)));
  lines.forEach((width, l) => { // centre lines
    const dx = (Math.max(...lines) - width) / 2;
    if (dx < 1) return;
    const mv = b => { b.x0 += dx; b.x1 += dx; };
    for (const s of strokes) if (s.line === l) { s.pts.forEach(p => p.x += dx); s.polys.forEach(q => q.forEach(g => g.forEach(v => v[0] += dx))); }
    chars.forEach(c => c.line === l && mv(c.box)); W.forEach(w => w.line === l && mv(w.box));
  });
  return { strokes, chars, words: W, lines: lines.length, box: box(strokes), skipped: [...skipped], hand };
}

/* Path of the first k steps of a stroke (all when k is omitted). */
function path(s, k = s.polys.length) {
  if (k >= s.polys.length && s.full) return s.full;
  const p = new Path2D();
  for (let i = 0; i < k && i < s.polys.length; i++) for (const g of s.polys[i]) {
    g.forEach((v, j) => j ? p.lineTo(v[0], v[1]) : p.moveTo(v[0], v[1])); p.closePath();
  }
  if (k >= s.polys.length) s.full = p;
  return p;
}
window.Pen = { parse, layout, path };
})();
