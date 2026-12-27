/* Turns ABC music text into fiddle tabs. No page code in here, so it can be tested on its own. */
(function (root) {
  const STRINGS = [ { name: 'E', midi: 76 }, { name: 'A', midi: 69 }, { name: 'D', midi: 62 }, { name: 'G', midi: 55 } ];
  // half-steps above the open string -> finger, and whether it slides low (toward the scroll) or high
  const FINGERS = [[0, ''], [1, 'low'], [1, ''], [2, 'low'], [2, ''], [3, ''], [3, 'high'], [4, ''], [4, 'high']];
  const LOW = 55, HIGH = 84;
  const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const FIFTHS = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, F: -1 };
  const MODES = { maj: 0, ion: 0, mix: -1, dor: -2, m: -3, min: -3, aeo: -3, phr: -4, loc: -5, lyd: 1 };

  function toTab(midi) {
    for (let i = 0; i < 4; i++) {
      const semi = midi - STRINGS[i].midi;
      if (semi >= 0) return semi < FINGERS.length ? { string: STRINGS[i].name, row: i, semi, finger: FINGERS[semi][0], shift: FINGERS[semi][1] } : null;
    }
    return null;
  }

  function keyMap(text) {
    const map = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 };
    const m = /^\s*([A-G])([#b]?)\s*([A-Za-z]*)/.exec(text || '');
    if (!m) return map;
    const word = m[3].toLowerCase();
    const mode = word === 'm' ? -3 : (MODES[word.slice(0, 3)] ?? 0);
    const n = FIFTHS[m[1]] + (m[2] === '#' ? 7 : m[2] === 'b' ? -7 : 0) + mode;
    const order = n > 0 ? 'FCGDAEB' : 'BEADGCF';
    for (let i = 0; i < Math.min(7, Math.abs(n)); i++) map[order[i]] = n > 0 ? 1 : -1;
    return map;
  }

  const frac = s => { const m = /^(\d+)\/(\d+)$/.exec(s.trim()); return m ? m[1] / m[2] : null; };
  function meter(s) {
    s = (s || '').trim();
    if (s === 'C') return [4, 4];
    if (s === 'C|') return [2, 2];
    const m = /^(\d+)\/(\d+)/.exec(s);
    return m ? [+m[1], +m[2]] : [4, 4];
  }
  function length(s) { // "2", "/", "3/2", "//"
    if (!s) return 1;
    const m = /^(\d*)(\/*)(\d*)$/.exec(s);
    const top = m[1] ? +m[1] : 1;
    if (!m[2]) return top;
    return top / (m[3] ? +m[3] : Math.pow(2, m[2].length));
  }

  /* Returns { title, meter, bars: [[{midi|null, beats, word}]] } with repeats written out in full. beats are quarter notes. */
  function parseABC(abc, opts = {}) {
    let title = opts.title || '', mt = opts.meter || [4, 4], unit = opts.unit || null, key = keyMap(opts.key), started = false, stop = false;
    const words = [];
    let body = '';
    String(abc).replace(/\r/g, '').split('\n').forEach(raw => {
      if (stop) return;
      const line = raw.replace(/(^|[^\\])%.*$/, '$1');
      const h = /^\s*([A-Za-z]):(.*)$/.exec(line);
      if (h && !/^\s*\|/.test(line)) {
        const v = h[2].trim();
        if (h[1] === 'X' && started) { stop = true; return; }
        if (h[1] === 'T' && !title) title = v;
        else if (h[1] === 'w') words.push(v);
        else if (h[1] === 'M') { if (started) body += `[M:${v}]`; else mt = meter(v); }
        else if (h[1] === 'L') { if (started) body += `[L:${v}]`; else unit = frac(v); }
        else if (h[1] === 'K') { if (started) body += `[K:${v}]`; else key = keyMap(v); }
        return;
      }
      if (line.trim()) { started = true; body += line.replace(/\\\s*$/, '') + ' '; }
    });
    if (!unit) unit = mt[0] / mt[1] < 0.75 ? 1 / 16 : 1 / 8;

    body = body.replace(/![a-z0-9.+<>()]+!/gi, m => /^!(trill|fermata|accent|tenuto|segno|coda|fine|roll|turn|slide|upbow|downbow|mordent|[0-5])/i.test(m) ? ' ' : m)
      .replace(/\+[a-z]+\+/gi, ' ').replace(/"[^"]*"/g, '').replace(/\{[^}]*\}/g, '').replace(/!/g, ' ');

    const bars = [];
    let bar = { notes: [] }, acc = {}, tie = null, tup = null, broken = 1, last = null, ending = null;
    const push = () => { if (bar.notes.length) { if (ending) bar.ending = ending; bars.push(bar); } else if (bar.start && bars.length) { return; } bar = { notes: [] }; acc = {}; };
    const add = (midi, beats) => {
      if (tup) { beats *= tup.f; if (--tup.n <= 0) tup = null; }
      if (broken !== 1) { beats *= broken; broken = 1; }
      const tied = tie && midi !== null && tie.midi === midi && last === tie;
      tie = null;
      if (tied && bar.notes.length) { last.beats += beats; return; }
      last = tied ? { midi, beats, hold: true } : { midi, beats }; bar.notes.push(last); // hold = same bow stroke carried over the bar line
    };
    const NOTE = /^(\^\^|\^|__|_|=)?([A-Ga-g])([,']*)(\d*\/*\d*)/;
    const pitch = m => {
      const L = m[2].toUpperCase();
      let oct = m[2] === L ? 0 : 1;
      for (const c of m[3]) oct += c === "'" ? 1 : -1;
      const id = L + oct;
      if (m[1]) acc[id] = { '^': 1, '^^': 2, _: -1, __: -2, '=': 0 }[m[1]];
      return 60 + STEP[L] + 12 * oct + (id in acc ? acc[id] : key[L]);
    };
    let i = 0;
    while (i < body.length) {
      const s = body.slice(i);
      let m;
      if ((m = /^\[([A-Za-z]):([^\]]*)\]/.exec(s))) {
        if (m[1] === 'K') key = keyMap(m[2]); else if (m[1] === 'L') unit = frac(m[2]) || unit;
        i += m[0].length;
      } else if ((m = /^(:*\|[\]|]?:*|::|\[\||:+(?=\s*$))/.exec(s))) {
        const t = m[0], close = t[0] === ':', open = t.length > 1 && t.endsWith(':') && (t.includes('|') || t === '::');
        const had = bar.notes.length > 0;
        push();
        if (close && bars.length) bars[bars.length - 1].close = true;
        if (close || open || t === '||' || t === '|]') ending = null;
        if (open) { bar.start = true; }
        else if (!had && t === '|' && bar.start) { /* keep the start flag */ }
        i += t.length;
        const e = /^\s*\[?(\d(?:[,-]\d)*)(?![\/\d])/.exec(body.slice(i));
        if (e && (/^\s*\[/.test(e[0]) || !/^\s/.test(e[0]))) { ending = ends(e[1]); i += e[0].length; }
      } else if ((m = /^\[(\d(?:[,-]\d)*)/.exec(s))) {
        push(); ending = ends(m[1]); i += m[0].length;
      } else if ((m = /^\((\d)(?::(\d?))?(?::(\d?))?/.exec(s))) {
        const p = +m[1], q = m[2] ? +m[2] : ({ 2: 3, 3: 2, 4: 3, 6: 2, 8: 3 }[p] || 2);
        tup = { n: m[3] ? +m[3] : p, f: q / p }; i += m[0].length;
      } else if (s[0] === '[' && (m = /^\[([^\]]*)\](\d*\/*\d*)/.exec(s))) {
        // a chord: keep the top note, it is nearly always the tune
        let best = null, len = 1, r = m[1], n;
        while (r) { if ((n = NOTE.exec(r))) { const p = pitch(n); if (best === null || p > best) { best = p; len = length(n[4]); } r = r.slice(n[0].length); } else r = r.slice(1); }
        if (best !== null) add(best, len * length(m[2]) * unit * 4);
        i += m[0].length;
      } else if ((m = NOTE.exec(s))) {
        add(pitch(m), length(m[4]) * unit * 4); i += m[0].length;
      } else if ((m = /^[zx](\d*\/*\d*)/.exec(s))) {
        add(null, length(m[1]) * unit * 4); i += m[0].length;
      } else if ((m = /^Z(\d*)/.exec(s))) {
        add(null, (+m[1] || 1) * mt[0] / mt[1] * 4); i += m[0].length;
      } else if ((m = /^(>+|<+)/.exec(s))) {
        const k = Math.pow(2, m[0].length), long = 2 - 1 / k, short = 1 / k;
        if (last) { last.beats *= m[0][0] === '>' ? long : short; broken = m[0][0] === '>' ? short : long; }
        i += m[0].length;
      } else if (s[0] === '-') { tie = last; i++; } else i++;
    }
    push();

    // words go on before repeats are written out
    const syl = words.join(' ').replace(/\|/g, ' ').split(/\s+/).filter(Boolean);
    if (syl.length) { let k = 0; bars.forEach(b => b.notes.forEach(n => { if (n.midi !== null && !n.hold && k < syl.length) { const w = syl[k++]; n.word = w === '_' ? '' : w; } })); }

    // write repeats out so the player only ever reads forward
    const out = [];
    let start = 0, pass = 1, prevEnding = false, guard = 0;
    for (let b = 0; b < bars.length && guard++ < 2000; b++) {
      const x = bars[b];
      if (x.start && b !== start) { start = b; pass = 1; }
      if (!x.ending && prevEnding && b > start) { start = b; pass = 1; }
      if (x.ending && !x.ending.includes(pass)) { continue; }
      out.push(x.notes.map(n => ({ ...n })));
      prevEnding = !!x.ending;
      if (x.close) {
        let top = 2;
        for (let y = b + 1; y < bars.length && bars[y].ending && !bars[y].start; y++) top = Math.max(top, ...bars[y].ending);
        if (pass < top) { pass++; b = start - 1; prevEnding = false; }
        else { start = b + 1; pass = 1; prevEnding = false; }
      }
    }
    return { title, meter: mt, bars: out };
  }
  function ends(s) { const r = []; s.split(',').forEach(p => { const [a, b] = p.split('-').map(Number); for (let i = a; i <= (b || a); i++) r.push(i); }); return r; }

  /* Moves a tune so every note can be played without moving the hand up the neck. */
  function fit(tune) {
    const all = tune.bars.flat().filter(n => n.midi !== null).map(n => n.midi);
    const lo = Math.min(...all), hi = Math.max(...all);
    let move = 0, folded = false;
    if (lo < LOW || hi > HIGH) {
      const tries = [12, -12, 24, -24, -5, 7, 5, -7, 2, -2, -3, 3, 1, -1, 4, -4, 6, -6, 8, -8, 9, -9, 10, -10, 11, -11, 14, -14, 17, -17, 19, -19];
      const ok = tries.find(t => lo + t >= LOW && hi + t <= HIGH);
      if (ok !== undefined) move = ok; else folded = true;
    }
    tune.bars.forEach(b => b.forEach(n => {
      if (n.midi === null) return;
      n.midi += move;
      while (n.midi < LOW) n.midi += 12;
      while (n.midi > HIGH) n.midi -= 12;
      n.tab = toTab(n.midi);
    }));
    tune.moved = move; tune.folded = folded;
    return tune;
  }
  const TYPES = { reel: [4, 4], hornpipe: [4, 4], barndance: [4, 4], strathspey: [4, 4], march: [4, 4], polka: [2, 4], jig: [6, 8], 'slip jig': [9, 8], slide: [12, 8], waltz: [3, 4], mazurka: [3, 4], 'three-two': [3, 2] };
  const load = (abc, opts) => { const t = parseABC(abc, opts); if (!t.bars.flat().some(n => n.midi !== null)) return null; return fit(t); };
  // thesession.org writes "!" where a new line of music starts, and leaves out the header lines
  const fromSession = (s, type) => load(s.abc.replace(/!(\s|$)/g, '\n'), { key: s.key, meter: TYPES[type] || [4, 4], unit: 1 / 8 });
  root.Music = { fromSession, STRINGS, FINGERS, TYPES, LOW, HIGH, toTab, parseABC, fit, load };
})(typeof globalThis !== 'undefined' ? globalThis : window);
