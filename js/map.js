/* Draws the map sheet: contours, woods, water, tracks, symbols and lettering, plus everything pencilled on top. */
const Sheet = (() => {
  const { MAP, N, OFF, CELL, contours, clamp } = World, INK = '#22302b', PURPLE = '#b4107a', I0 = 106, W0 = 301;
  const SERIF = 'Georgia, "Times New Roman", serif';
  const olde = {}; // blackletter, written by the pen engine from Downstroke
  function blackletter(text) { return olde[text] ||= (() => { const L = Pen.layout(text, { ...HANDS.blackletter, space: 95 }, 1e6); return { L, w: L.box.x1 - L.box.x0, h: 168 }; })(); }

  function build(w) {
    const g = f => (i, j) => (i < 0 || j < 0 || i >= W0 || j >= W0) ? -1 : f((j + I0) * N + i + I0), pad = f => { const q = g(f); return (i, j) => q(i - 1, j - 1); };
    const path = (lines, shift = 0) => { const p = new Path2D(); for (const { pts, closed } of lines) { pts.forEach(([x, y], k) => { const X = (x - shift) * CELL, Y = MAP - (y - shift) * CELL; k ? p.lineTo(X, Y) : p.moveTo(X, Y); }); if (closed) p.closePath(); } return p; };
    const blur = a => c => (a[c] * 4 + a[c - 1] + a[c + 1] + a[c - N] + a[c + N]) / 8;
    const m = { minor: new Path2D(), major: new Path2D(), nums: [] };
    for (let y = Math.ceil(w.lo / 10) * 10; y <= w.hi; y += 10) {
      const ls = contours(g(c => w.h[c]), W0, W0, y).filter(l => l.pts.length > 7); (y % 50 ? m.minor : m.major).addPath(path(ls));
      if (y % 50 === 0) for (const l of ls) if (l.pts.length > 90) for (let k = 45; k < l.pts.length - 20; k += 210) { const [x, z] = l.pts[k], [a, b] = l.pts[k + 4], X = x * CELL, Y = MAP - z * CELL; if (X > 60 && Y > 60 && X < MAP - 60 && Y < MAP - 60) { let t = Math.atan2(-(b - z), a - x); if (t > Math.PI / 2) t -= Math.PI; if (t < -Math.PI / 2) t += Math.PI; m.nums.push([X, Y, t, y]); } }
    }
    m.wood = path(contours(pad(c => w.wood[c]), W0 + 2, W0 + 2, .5), 1);
    const lk = blur(w.lake); m.lake = path(contours(pad(lk), W0 + 2, W0 + 2, .42), 1);
    const line = pts => { const p = new Path2D(); pts.forEach(([e, n], k) => k ? p.lineTo(e, MAP - n) : p.moveTo(e, MAP - n)); return p; };
    m.streams = w.streams.map(s => ({ p: line(s.pts), w: clamp(Math.sqrt(s.flow) / 28, 1, 3) }));
    m.tracks = new Path2D(); w.tracks.forEach(t => m.tracks.addPath(line(t)));
    // crags where the ground is very steep, little trees inside woods
    m.crag = new Path2D(); m.trees = new Path2D(); const R = World.rng(w.code + 'sym'), ap = w.region === 'appalachia';
    for (let t = 0; t < 9000; t++) {
      const e = R() * MAP, n = R() * MAP, c = w.cellAt(e, n), Y = MAP - n;
      if (t < 5200) { const dx = (w.h[c + 1] - w.h[c - 1]) / 20, dy = (w.h[c + N] - w.h[c - N]) / 20, s = Math.hypot(dx, dy); if (s > .62 && !w.lake[c]) { const ux = -dx / s, uy = dy / s; for (const o of [-5, 0, 5]) { m.crag.moveTo(e - uy * o, Y + ux * o); m.crag.lineTo(e - uy * o + ux * 9, Y + ux * o + uy * 9); } m.crag.moveTo(e - uy * 8, Y + ux * 8); m.crag.lineTo(e + uy * 8, Y - ux * 8); } }
      else if (w.wood[c] > .72) { if (ap) { m.trees.moveTo(e + 6, Y); m.trees.arc(e, Y, 6, 0, 7); m.trees.moveTo(e, Y + 6); m.trees.lineTo(e, Y + 12); } else { m.trees.moveTo(e - 5, Y + 8); m.trees.lineTo(e, Y - 9); m.trees.lineTo(e + 5, Y + 8); } }
    }
    // soft shading as if lit from the north-west
    const s = document.createElement('canvas'); s.width = s.height = W0; const x = s.getContext('2d'), d = x.createImageData(W0, W0);
    for (let j = 0; j < W0; j++) for (let i = 0; i < W0; i++) { const c = (W0 - 1 - j + I0) * N + i + I0, dx = (w.h[c + 1] - w.h[c - 1]) / 20, dy = (w.h[c + N] - w.h[c - N]) / 20, l = (dx * .7 - dy * .7) / Math.sqrt(1 + dx * dx + dy * dy), k = (j * W0 + i) * 4, v = l > 0 ? 255 : 40; d.data[k] = v; d.data[k + 1] = l > 0 ? 250 : 60; d.data[k + 2] = l > 0 ? 225 : 80; d.data[k + 3] = w.lake[c] ? 0 : Math.min(120, Math.abs(l) * (l > 0 ? 130 : 190)); }
    x.putImageData(d, 0, 0); m.shade = s; return m;
  }

  /* Small pictures for each landmark, about 26 units across, drawn at a fixed size on screen */
  const SYM = {
    trig: x => { x.beginPath(); x.moveTo(0, -9); x.lineTo(9, 7); x.lineTo(-9, 7); x.closePath(); x.fillStyle = '#fff'; x.fill(); x.stroke(); dot(x, 0, 2, 1.7); },
    tower: x => { x.beginPath(); x.moveTo(-6, 9); x.lineTo(-3, -4); x.moveTo(6, 9); x.lineTo(3, -4); x.moveTo(-5, 4); x.lineTo(5, 4); x.stroke(); x.fillRect(-6, -10, 12, 6); },
    cairn: x => { for (const [a, b, r] of [[-4, 4, 3.2], [4, 4, 3.2], [0, -2, 3.2]]) dot(x, a, b, r); },
    bothy: x => house(x), cabin: x => house(x), barn: x => { x.fillRect(-8, -5, 16, 10); },
    stones: x => { for (let i = 0; i < 8; i++) dot(x, 8 * Math.cos(i * .785), 8 * Math.sin(i * .785), 1.8); },
    ruin: x => { x.setLineDash([4, 2.5]); x.strokeRect(-8, -5, 16, 10); x.setLineDash([]); },
    fold: x => { x.beginPath(); x.arc(0, 0, 7, .5, 6); x.stroke(); },
    boulder: x => { x.beginPath(); x.moveTo(-7, 5); x.lineTo(-5, -4); x.lineTo(1, -7); x.lineTo(7, -1); x.lineTo(6, 5); x.closePath(); x.fill(); },
    pine: x => { x.beginPath(); x.moveTo(0, -10); x.lineTo(6, 4); x.lineTo(-6, 4); x.closePath(); x.fillStyle = '#2c6b3f'; x.fill(); x.beginPath(); x.moveTo(0, 4); x.lineTo(0, 9); x.stroke(); },
    oak: x => { dot(x, 0, -3, 6.5, '#2c6b3f'); x.beginPath(); x.moveTo(0, 3); x.lineTo(0, 9); x.stroke(); },
    chimney: x => { x.fillRect(-3, -9, 6, 14); x.fillRect(-7, 5, 14, 3); },
    still: x => { dot(x, -2, 2, 5.5); x.beginPath(); x.moveTo(-2, -4); x.lineTo(-2, -8); x.lineTo(8, -8); x.lineTo(8, 6); x.stroke(); }
  };
  const dot = (x, a, b, r, c) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = c || INK; x.fill(); };
  const house = x => { x.beginPath(); x.moveTo(-8, 6); x.lineTo(-8, -2); x.lineTo(0, -9); x.lineTo(8, -2); x.lineTo(8, 6); x.closePath(); x.fill(); };

  /* v = { x, y, s }: the map point at the middle of the canvas, and screen pixels per metre. o = what to draw on top. */
  function draw(cv, w, v, o = {}) {
    const m = w.sheet ||= build(w), x = cv.getContext('2d'), dpr = cv.dpr || 1, CW = cv.width / dpr, CH = cv.height / dpr, s = v.s, k = clamp(s / .32, .62, 1.7) * (o.scale || 1);
    const X = e => (e - v.x) * s + CW / 2, Y = n => (v.y - n) * s + CH / 2;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = '#d5dcd6'; x.fillRect(0, 0, CW, CH);
    x.save(); x.setTransform(dpr * s, 0, 0, dpr * s, dpr * X(0), dpr * Y(MAP)); x.beginPath(); x.rect(0, 0, MAP, MAP); x.clip();
    x.fillStyle = '#fbfcf8'; x.fillRect(0, 0, MAP, MAP); x.fillStyle = w.region === 'fells' ? '#cde4b4' : '#c5e0ae'; x.fill(m.wood, 'evenodd');
    x.imageSmoothingEnabled = true; x.drawImage(m.shade, 0, 0, MAP, MAP);
    const px = 1 / s; x.lineJoin = x.lineCap = 'round';
    if (s > .16) { x.strokeStyle = '#7fae69'; x.lineWidth = Math.max(1.3, .7 * px); x.stroke(m.trees); }
    x.strokeStyle = '#c9793a'; x.globalAlpha = clamp(s * 2.6, .3, .8); x.lineWidth = Math.max(.9, .6 * px); x.stroke(m.minor); x.globalAlpha = .95; x.lineWidth = Math.max(2, 1.15 * px); x.stroke(m.major); x.globalAlpha = 1;
    x.strokeStyle = '#59605c'; x.lineWidth = Math.max(1.3, .7 * px); if (s > .14) x.stroke(m.crag);
    x.strokeStyle = '#3f9fd0'; for (const t of m.streams) { x.lineWidth = Math.max(t.w * 1.7, t.w * .8 * px); x.stroke(t.p); }
    x.fillStyle = '#a9dcf3'; x.fill(m.lake, 'evenodd'); x.lineWidth = Math.max(2, px); x.stroke(m.lake);
    x.strokeStyle = '#2c7a43'; x.lineWidth = Math.max(4.5, 1.8 * px); x.lineCap = 'butt'; x.setLineDash([Math.max(16, 6 * px), Math.max(9, 3.5 * px)]); x.stroke(m.tracks); x.setLineDash([]);
    x.strokeStyle = '#4aa3c8'; x.globalAlpha = .55; x.lineWidth = .8 * px; x.beginPath(); for (let i = 0; i <= 3; i++) { x.moveTo(i * 1000, 0); x.lineTo(i * 1000, MAP); x.moveTo(0, i * 1000); x.lineTo(MAP, i * 1000); } x.stroke();
    if (s > .5) { x.globalAlpha = .22; x.beginPath(); for (let i = 1; i < 30; i++) if (i % 10) { x.moveTo(i * 100, 0); x.lineTo(i * 100, MAP); x.moveTo(0, i * 100); x.lineTo(MAP, i * 100); } x.stroke(); }
    x.globalAlpha = 1;
    if (s > .22) for (const [a, b, t, y] of m.nums) { x.save(); x.translate(a, b); x.rotate(t); x.font = `${11 * px * Math.min(k, 1.1)}px ${SERIF}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = '#fbfcf8'; x.lineWidth = 4 * px; x.strokeText(y, 0, 0); x.fillStyle = '#a85a20'; x.fillText(y, 0, 0); x.restore(); }
    x.restore();
    // edge of the sheet with grid numbers
    x.strokeStyle = INK; x.lineWidth = 1.5; x.strokeRect(X(0), Y(MAP), MAP * s, MAP * s);
    const halo = (t, a, b, c, lw = 3.5) => { x.lineJoin = 'round'; x.strokeStyle = 'rgba(251,252,248,.88)'; x.lineWidth = lw; x.strokeText(t, a, b); x.fillStyle = c; x.fillText(t, a, b); };
    if (!o.plain) { x.font = `600 ${13 * (o.scale || 1)}px "Gill Sans","Gill Sans MT",Calibri,"Trebuchet MS",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      for (let i = 0; i < 3; i++) { const a = String(w.grid0.e + i), b = String(w.grid0.n + i), ex = X(i * 1000), ny = Y(i * 1000); // numbers sit on their own line and stay in view
        if (ex > 8 && ex < CW - 8) for (const yy of [clamp(Y(0) - 12, 0, CH - 14), clamp(Y(MAP) + 14, (o.top || 0) + 14, CH)]) halo(a, ex + (i ? 0 : 10), yy, '#1c6f94', 5);
        if (ny > 8 && ny < CH - 8) halo(b, clamp(X(0) + 12, 14, CW), ny - (i ? 0 : 26), '#1c6f94', 5); } }
    for (const l of w.labels) {
      const a = X(l.e), b = Y(l.n); if (a < -150 || b < -40 || a > CW + 150 || b > CH + 40) continue; x.textAlign = 'center'; x.textBaseline = 'middle';
      if (l.type === 'hill') { x.font = `${(l.big ? 18 : 15) * k}px ${SERIF}`; halo(l.text, a, b - 19 * k, INK); x.font = `${11 * k}px ${SERIF}`; halo('.' + l.y, a + 17 * k, b + 3 * k, INK); }
      else if (l.type === 'water') { x.font = `italic ${14 * k}px ${SERIF}`; halo(l.text, a, b, '#17658c'); }
      else if (l.type === 'stream') { x.save(); x.translate(a, b); x.rotate(l.ang); x.font = `italic ${13 * k}px ${SERIF}`; halo(l.text, 0, -9 * k, '#17658c'); x.restore(); }
      else if (l.type === 'wood') { x.font = `italic ${14 * k}px ${SERIF}`; halo(l.text, a, b, '#2f5f33'); }
      else { x.font = `${15 * k}px ${SERIF}`; try { x.letterSpacing = 3 * k + 'px'; } catch (e) {} halo(l.text.toUpperCase(), a, b, '#4a5651'); try { x.letterSpacing = '0px'; } catch (e) {} }
    }
    for (const p of w.marks) {
      const a = X(p.e), b = Y(p.n); if (a < -80 || b < -40 || a > CW + 80 || b > CH + 40) continue; const z = k * .78;
      x.save(); x.translate(a, b); x.scale(z, z); x.strokeStyle = INK; x.fillStyle = INK; x.lineWidth = 1.8; SYM[p.kind](x); x.restore();
      if (s < .2 && !o.names) continue;
      if (p.old) { const q = blackletter(p.name), f = 15 * k / q.h; x.save(); x.translate(a + 13 * k, b + 4.5 * k); x.scale(f, f); x.translate(-q.L.box.x0, 0); drawPen(x, q.L); x.restore(); }
      else if (!/trig|cairn/.test(p.kind)) { x.font = `${11.5 * k}px "Gill Sans","Gill Sans MT",Calibri,"Trebuchet MS",sans-serif`; x.textAlign = 'left'; halo(p.name, a + 11 * k, b + 1, INK, 3); }
    }
    // ---- overprint: the course, in orienteering purple
    const C = o.course; if (C) {
      x.strokeStyle = PURPLE; x.lineWidth = 2.2 * Math.max(.8, Math.min(k, 1.3)); const R = 17 * Math.max(.75, Math.min(k, 1.5)), st = C.stops, last = st.length - 1;
      x.globalAlpha = .9; for (let i = 0; i < last; i++) { const a = [X(st[i].e), Y(st[i].n)], b = [X(st[i + 1].e), Y(st[i + 1].n)], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < R * 2.3) continue; const ux = (b[0] - a[0]) / d * R * 1.12, uy = (b[1] - a[1]) / d * R * 1.12; x.beginPath(); x.moveTo(a[0] + ux, a[1] + uy); x.lineTo(b[0] - ux, b[1] - uy); x.stroke(); }
      st.forEach((p, i) => { if (i === last) return; const a = X(p.e), b = Y(p.n); x.strokeStyle = PURPLE; x.lineWidth = 2.6 * Math.max(.8, Math.min(k, 1.3)); x.beginPath(); if (!i) { const t = Math.atan2(X(st[1].e) - a, b - Y(st[1].n)); for (let q = 0; q < 3; q++) x[q ? 'lineTo' : 'moveTo'](a + R * Math.sin(t + q * 2.094), b - R * Math.cos(t + q * 2.094)); x.closePath(); x.stroke(); return; } x.arc(a, b, R, 0, 7); x.stroke(); if (i < (o.found ?? 0)) { x.beginPath(); x.moveTo(a - R * .45, b); x.lineTo(a - R * .1, b + R * .4); x.lineTo(a + R * .5, b - R * .45); x.lineWidth *= 1.5; x.stroke(); x.lineWidth /= 1.5; } x.font = `700 ${17 * Math.max(.8, Math.min(k, 1.4))}px "Gill Sans","Gill Sans MT",Calibri,sans-serif`; x.textAlign = 'center'; halo(String(i), a - R * 1.15, b - R * 1.1, PURPLE); });
      x.globalAlpha = 1;
    }
    if (o.track && o.track.length > 1) { const n = Math.max(2, Math.floor(o.track.length * (o.upto ?? 1))); x.lineJoin = x.lineCap = 'round'; for (const [c, l] of [['#fff', 6], ['#0f6f63', 3]]) { x.strokeStyle = c; x.lineWidth = l * (o.scale || 1); x.beginPath(); for (let i = 0; i < n; i++) x[i ? 'lineTo' : 'moveTo'](X(o.track[i][0]), Y(o.track[i][1])); x.stroke(); } const e = o.track[n - 1]; dot(x, X(e[0]), Y(e[1]), 6, '#fff'); dot(x, X(e[0]), Y(e[1]), 4, '#0f6f63'); }
    // ---- pencil: sight lines and the ruler
    x.lineCap = 'round';
    for (const q of o.sights || []) { const t = (q.deg + 180) * Math.PI / 180, L = 3000; x.strokeStyle = '#fff'; x.lineWidth = 4; const go = () => { x.beginPath(); x.moveTo(X(q.e), Y(q.n)); x.lineTo(X(q.e + L * Math.sin(t)), Y(q.n + L * Math.cos(t))); x.stroke(); }; go(); x.strokeStyle = '#243f9c'; x.lineWidth = 2; go(); dot(x, X(q.e), Y(q.n), 4, '#243f9c'); }
    if (o.ruler) { const { a, b } = o.ruler, A = [X(a.e), Y(a.n)], B = [X(b.e), Y(b.n)], t = Math.atan2(B[1] - A[1], B[0] - A[0]); for (const [c, l] of [['#fff', 6], ['#d4460b', 3]]) { x.strokeStyle = c; x.lineWidth = l; x.beginPath(); x.moveTo(...A); x.lineTo(...B); if (Math.hypot(B[0] - A[0], B[1] - A[1]) > 14) { x.moveTo(B[0] - 13 * Math.cos(t - .45), B[1] - 13 * Math.sin(t - .45)); x.lineTo(...B); x.lineTo(B[0] - 13 * Math.cos(t + .45), B[1] - 13 * Math.sin(t + .45)); } x.stroke(); } dot(x, ...A, 5, '#d4460b'); dot(x, ...A, 2, '#fff'); }
    if (o.me) { const a = X(o.me.e), b = Y(o.me.n); x.strokeStyle = '#fff'; x.lineWidth = 7; x.beginPath(); x.arc(a, b, 11, 0, 7); x.stroke(); x.strokeStyle = '#d4460b'; x.lineWidth = 3.5; x.stroke(); dot(x, a, b, 4, '#d4460b'); }
  }
  function drawPen(x, L) { for (const pass of [0, 1]) for (const s of L.strokes) { const p = Pen.path(s); if (pass) { x.fillStyle = INK; x.fill(p); } else { x.strokeStyle = 'rgba(251,252,248,.9)'; x.lineWidth = 34; x.lineJoin = 'round'; x.stroke(p); } } }
  const fit = (cv, pad = 16) => { const d = cv.dpr || 1, W = cv.width / d, H = cv.height / d; return { x: 1500, y: 1500, s: Math.min(W - pad * 2, H - pad * 2) / MAP }; };
  const cover = cv => { const d = cv.dpr || 1; return { x: 1500, y: 1500, s: Math.max(cv.width, cv.height) / d / 2700 }; };
  const toMap = (cv, v, px, py) => { const d = cv.dpr || 1; return { e: v.x + (px - cv.width / d / 2) / v.s, n: v.y - (py - cv.height / d / 2) / v.s }; };

  /* The name YOMP as a range of hills, drawn with the same contour code as the map */
  function logo(cv, text = 'YOMP', ink = '#c9793a') {
    const w = 300, h = 90, t = document.createElement('canvas'); t.width = w; t.height = h; const g = t.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.font = '900 68px "Arial Black","Gill Sans",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2, w - 26);
    const d = g.getImageData(0, 0, w, h).data; let f = new Float32Array(w * h); for (let i = 0; i < w * h; i++) f[i] = d[i * 4 + 3] / 255;
    const soft = (a, r) => { for (const st of [1, w]) { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { let s = 0; for (let q = -r; q <= r; q++) s += a[i + q * st] || 0; o[i] = s / (2 * r + 1); } a = o; } return a; };
    const a = soft(soft(f, 1), 1), b = soft(soft(f, 4), 5), D = cv.dpr || 1, x = cv.getContext('2d'); x.setTransform(cv.width / w, 0, 0, cv.height / h, 0, 0); x.clearRect(0, 0, w, h); x.strokeStyle = ink; x.lineJoin = 'round';
    const run = (F, l, lw, fill) => { const p = new Path2D(); for (const { pts, closed } of World.contours((i, j) => F[j * w + i], w, h, l)) { pts.forEach(([X, Y], i) => i ? p.lineTo(X, Y) : p.moveTo(X, Y)); if (closed) p.closePath(); } if (fill) { x.fillStyle = fill; x.fill(p, 'evenodd'); } x.lineWidth = lw; if (lw) x.stroke(p); };
    run(b, .06, .45); run(b, .16, .45); run(b, .28, .45); run(a, .5, 1.3, '#fbfcf8'); const e = f.map((v, i) => a[i] * b[i]); for (const l of [.42, .52, .62, .72]) run(e, l, .55);
  }
  return { draw, fit, cover, toMap, logo, SYM };
})();
