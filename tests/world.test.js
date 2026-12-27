/* node tests/world.test.js [how many] [first] : makes hills and checks every one can be played. Run several at once with different firsts. */
const W = require('../js/world.js'), assert = require('assert'); let slow = 0, n = +process.argv[2] || 12, first = +process.argv[3] || 0; const t0 = Date.now();
assert.equal(W.bearing({ e: 0, n: 0 }, { e: 1, n: 0 }), 90); assert.equal(W.bearing({ e: 0, n: 0 }, { e: 0, n: -1 }), 180);
const c = W.contours((i, j) => -Math.hypot(i - 10, j - 10), 21, 21, -5); assert(c.length === 1 && c[0].closed);
for (let k = first; k < first + n; k++) {
  const code = 'FA'[k % 2] + 'T' + k, t = Date.now(), w = W.make(code); slow = Math.max(slow, Date.now() - t);
  let lk = 0, wd = 0, st = 0; for (let j = 106; j <= 406; j++) for (let i = 106; i <= 406; i++) { const q = j * W.N + i; lk += w.lake[q]; wd += w.wood[q] > .5; st += w.stream[q]; assert(Number.isFinite(w.h[q])); }
  const line = [];
  for (const s of ['short', 'medium', 'long']) {
    const r = w.course(s), want = { short: 3, medium: 5, long: 7 }[s]; line.push(`${s[0]} ${r.stops.length - 2}/${want} ${(r.legs.reduce((a, l) => a + l.dist, 0) / 1000).toFixed(1)}km ${Math.round(r.par / 60)}min`);
    assert(r.stops.length - 2 >= want - 1, code + ' too few stops'); assert.equal(r.stops[0], r.stops[r.stops.length - 1], code + ' does not end at home');
    r.stops.forEach(m => assert(!w.lake[w.cellAt(m.e, m.n)]));
    assert.deepEqual(r.stops.map(m => m.id), W.make(code).course(s).stops.map(m => m.id), 'same code must give the same hill');
    if (k % 5) break;
  }
  if (k < 6) console.log(code, w.region, w.title, `| ${Math.round(w.lo)}-${Math.round(w.hi)}m lake ${(lk / 906).toFixed(1)}% wood ${(wd / 906).toFixed(0)}% marks ${w.marks.length} |`, line.join(' | '));
}
console.log(`${n} hills fine, slowest ${slow} ms, total ${Date.now() - t0} ms`);
