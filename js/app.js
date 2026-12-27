/* The game: choosing a hill, walking it, using the map, finding the stops, and getting home. */
(() => {
  const $ = id => document.getElementById(id), { clamp, bearing, KINDS } = World, TAU = Math.PI * 2, DEG = 180 / Math.PI;
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('yomp.' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { v === null ? localStorage.removeItem('yomp.' + k) : localStorage.setItem('yomp.' + k, JSON.stringify(v)); } catch (e) {} } };
  const SIZES = { short: 'Short', medium: 'Medium', long: 'Long' }, prefs = { size: 'short', refs: false, mute: false, ...store.get('prefs', {}) };
  const day = new Date(), pad = n => String(n).padStart(2, '0'), todayCode = (Math.floor(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / 864e5) % 2 ? 'F' : 'A') + pad(day.getFullYear() % 100) + pad(day.getMonth() + 1) + pad(day.getDate());
  const wide = matchMedia('(min-width: 1000px)');
  let world = null, course = null, mood = 'clear', scene = null, G = null, screen = 'home', dirty = true, busy = false;
  Sound.mute(prefs.mute);

  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
  const hm = s => { const m = Math.round(s / 60); return `${Math.floor(m / 60)}:${pad(m % 60)}`; };
  const words = s => { const m = Math.max(1, Math.round(s / 60)), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };
  const far = m => m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m / 10) * 10 + ' m';
  const deg = d => String(Math.round(d) % 360).padStart(3, '0') + '°';
  const size = (cv, max = 2) => { const d = Math.min(devicePixelRatio || 1, max), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d); cv.dpr = d; if (w && h && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; return true; } return false; };
  const cap = s => s[0].toUpperCase() + s.slice(1), bare = m => m.what.replace(/^the /, '');
  const label = m => m.kind === 'trig' || m.kind === 'tower' || m.kind === 'cairn' ? (h => h ? `${m.name}, ${h.name}` : m.name)(world.hills.find(h => Math.hypot(h.e - m.e, h.n - m.n) < 25)) : m.name;

  function dialog(title, body, buttons, opts = {}) {
    const d = $('dlg'), b = $('dlgbody'); b.replaceChildren(el('h2', { textContent: title }), ...body, el('div', { className: 'row' }, ...buttons.map(([t, f, main]) => el('button', { textContent: t, className: main ? 'main' : '', onclick: () => { d.close(); f && f(); } }))));
    d.oncancel = e => { if (opts.must) e.preventDefault(); }; if (!d.open) d.showModal(); d.scrollTop = 0; return d;
  }
  const para = t => el('p', { textContent: t });
  let toastT = 0; function toast(t, ms = 3200) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), ms); }
  function show(s) { screen = s; document.body.dataset.screen = s; document.querySelector('meta[name=theme-color]').content = s === 'home' ? '#fbfcf8' : '#22302b'; dirty = true; }

  // ---------------------------------------------------------------- home
  const chips = (box, map, get, set) => $(box).replaceChildren(...Object.entries(map).map(([k, t]) => el('button', { textContent: t, onclick: () => { set(k); home(); } }))) || [...$(box).children].forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(map)[i]) === String(get())));
  function load(code, then) {
    if (world && world.code === code) { then && then(); return; }
    busy = true; $('title').textContent = 'Drawing the map'; $('about').textContent = ''; $('when').textContent = ''; $('go').disabled = $('carry').disabled = true;
    setTimeout(() => { world = World.make(code); mood = world.usual; busy = false; $('go').disabled = $('carry').disabled = false; then && then(); }, 60);
  }
  function home() {
    if (busy) return; const saved = store.get('walk', null), mid = saved && saved.code === world.code; course = world.course(prefs.size);
    $('when').textContent = mid ? 'You are part-way across' : world.code === todayCode ? 'Hill of the day, ' + day.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : 'Hill ' + world.code;
    $('title').textContent = world.title;
    const len = course.legs.reduce((s, l) => s + l.dist, 0), up = course.legs.reduce((s, l) => s + l.climb, 0), n = course.stops.length - 2;
    $('about').textContent = mid ? `${saved.i - 1} of ${saved.total} stops found, ${far(saved.dist)} walked.` : `${world.region === 'fells' ? 'The fells' : 'The Appalachians'}. ${n} stops, about ${far(len)} with ${Math.round(up / 10) * 10} m of climbing, back to the ${bare(course.stops[0])}.`;
    $('resume').hidden = !mid; $('pick').hidden = mid;
    chips('sizes', SIZES, () => prefs.size, k => { prefs.size = k; store.set('prefs', prefs); });
    chips('moods', Object.fromEntries(Object.entries(Scene.MOODS).map(([k, m]) => [k, m.name])), () => mood, k => { mood = k; }); $('moodnote').textContent = Scene.MOODS[mood].note;
    chips('refs', { false: 'Drawn on the map', true: 'Grid references only' }, () => prefs.refs, k => { prefs.refs = k === 'true'; store.set('prefs', prefs); });
    $('refnote').textContent = prefs.refs ? 'You get a six-figure reference and find it on the map yourself.' : 'Each stop is ringed on the map in order.';
    $('sum').textContent = `${SIZES[prefs.size]}, ${Scene.MOODS[mood].name.toLowerCase()}, ${prefs.refs ? 'grid references' : 'stops on the map'}`; if (innerWidth >= 760) $('opts').open = true;
    cover();
  }
  function cover() {
    const cv = $('cover'); size(cv); if (!world || !cv.width) return; const w = cv.clientWidth, h = cv.clientHeight, side = w >= 760, panel = side ? 420 : Math.min($('setup').offsetHeight, h * .82), W = side ? w - panel : w, Hh = side ? h : Math.max(h - panel, 120), xs = course.stops.map(s => s.e), ys = course.stops.map(s => s.n);
    const a = Math.min(...xs) - 220, b = Math.max(...xs) + 220, c = Math.min(...ys) - 220, d = Math.max(...ys) + 220, s = clamp(Math.min(W / (b - a), Hh / (d - c)), .1, 1.2), keepOn = (m, span) => span / s >= 3000 ? 1500 : clamp(m, span / 2 / s, 3000 - span / 2 / s), v = { s, x: keepOn((a + b) / 2, W) - (side ? panel / 2 / s : 0), y: keepOn((c + d) / 2, Hh) - (side ? 0 : panel / 2 / s) }; // keep the sheet edge out of sight where we can
    Sheet.draw(cv, world, v, { course: prefs.refs || !$('resume').hidden ? null : course, plain: 1, names: 1 });
    const lg = $('logo'); size(lg, 3); Sheet.logo(lg);
  }
  const letters = n => Array.from({ length: n }, () => 'BCDGHJKLMNPRSTVWXZ'[Math.floor(Math.random() * 18)]).join('');
  $('other').onclick = () => {
    const inp = el('input', { maxLength: 8, placeholder: 'For example F261226', autocomplete: 'off', ariaLabel: 'Hill code' }), go = c => { load(c, home); };
    dialog('Different hill', [para('Every code makes its own hill, and the same code makes the same hill on your laptop and your phone.'), el('h3', { textContent: 'Got a code?' }), inp], [['The fells', () => go('F' + letters(4))], ['Appalachians', () => go('A' + letters(4))], ['Hill of the day', () => go(todayCode)], ['Use this code', () => { const c = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c) go(c); }]]);
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('dlgbody').querySelector('.row').lastChild.click(); } };
  };
  $('how').onclick = help;
  function help() {
    const li = t => el('li', { textContent: t }), h = t => el('h3', { textContent: t });
    dialog('How to play', [para('Visit each stop in order, then get back to where you started. Nothing marks where you are, so keep track of it yourself.'),
      h('Moving'), el('ul', {}, li('Tap Walk to set off and tap again to stop. Drag the view to turn.'), li('On a laptop: W or up arrow walks, A and D turn, C faces your bearing, S takes a sight.'), li('Climbing is slow. Tracks are quick. Lakes you have to go round.')),
      h('Map and compass'), el('ul', {}, li('Measure: tap a spot for the bearing and distance from your last stop, or drag between any two points. Set compass puts that bearing on the dial.'), li('Tap the compass to turn and face the bearing you set.'), li('The paced count shows how far you have gone. Tap it to start again from zero.'), li('Sight: put something you recognise on the centre line and tap Sight. Then tap the same thing on the map. You are somewhere on that line. Two lines cross where you are.'), li('The sun and moon stay in the southern half of the sky. On a clear night the Plough points to the North Star.')),
      h('The clock'), para('It only runs while you walk, at 12 minutes a kilometre plus a minute for every 10 metres climbed. Reading the map is free. Tapping I\'m lost shows where you are and costs 15 minutes.'),
      h('Thanks'), para('Fiddle tunes are traditional, transcribed at thesession.org and used under the Open Database License. Everything else is made up on the spot by your device.')], [['Got it', null, 1]]);
  }
  $('past').onclick = () => {
    const list = store.get('past', []); if (!list.length) return dialog('Past walks', [para('Nothing here yet. Finished walks are kept on this device with the line you took.')], [['Close']]);
    const box = el('div', { className: 'walks' }); for (const p of list) { const c = el('canvas', { width: 128, height: 128 }), x = c.getContext('2d'), xs = p.track.map(t => t[0]), ys = p.track.map(t => t[1]), a = Math.min(...xs), b = Math.max(...xs), d = Math.min(...ys), e = Math.max(...ys), k = 104 / Math.max(b - a, e - d, 1); x.strokeStyle = '#0f6f63'; x.lineWidth = 5; x.lineJoin = x.lineCap = 'round'; x.beginPath(); p.track.forEach(([q, r], i) => x[i ? 'lineTo' : 'moveTo'](64 + (q - (a + b) / 2) * k, 64 - (r - (d + e) / 2) * k)); x.stroke(); box.append(el('button', { onclick: () => { $('dlg').close(); load(p.code, () => { finish(p, true); }); } }, c, el('div', {}, el('b', { textContent: p.title }), el('span', { textContent: `${p.date}. ${far(p.dist)}, ${words(p.clock)}` })))); }
    dialog('Past walks', [box], [['Close']]);
  };

  // ---------------------------------------------------------------- setting off
  function begin(saved) {
    if (!scene) { try { scene = Scene.create($('view')); } catch (e) { console.error(e); } if (!scene) return dialog('This browser can\'t draw the hills', [para('Yomp needs WebGL 2. Try an up-to-date Chrome, Edge, Firefox or Safari.')], [['Close']]); }
    Sound.stop(); Sound.on(); if (saved) { mood = saved.mood; course = world.course(saved.size); }
    const s = course.stops[0], out = { code: world.code, size: prefs.size, mood, refs: prefs.refs, i: 1, total: course.stops.length - 2, e: s.e + 9, n: s.n - 9, yaw: Math.floor(Math.random() * 8) * Math.PI / 4, clock: 0, dist: 0, paced: 0, climb: 0, lost: 0, leg: { clock: 0, dist: 0 }, track: [[s.e, s.n]], set: null, sights: [] };
    G = { ...out, ...saved, pitch: -.03, walking: false, turn: null, me: null, pending: null, ruler: null, measuring: false, bob: 0, ranOff: 0, near: null };
    scene.world(world, G.mood); scene.markers(course.stops.slice(1, -1)); const p = course.stops[G.i - 1], q = course.stops[G.i]; size($('map'));
    show('walk'); size($('map')); view = G.refs ? null : frame(p, q); if (!view) view = { x: p.e, y: p.n, s: .4 }; $('ruler').setAttribute('aria-pressed', 'false'); $('map').classList.remove('measuring'); mapOut(false); hud(); keep(); readout(); $('view').focus({ preventScroll: true });
    if (!saved && !store.get('seen', 0)) { store.set('seen', 1); help(); } else if (!saved) toast(`Start at the ${bare(s)}. Look at the map before you move.`, 4500);
  }
  const frame = (a, b) => { const cv = $('map'), w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight; return { x: (a.e + b.e) / 2, y: (a.n + b.n) / 2, s: clamp(Math.min(w, h * .8) / (Math.hypot(a.e - b.e, a.n - b.n) + 420), .3, 1.1) }; };
  const keep = () => { if (G && screen === 'walk') { const { code, size, mood, refs, i, total, e, n, yaw, clock, dist, paced, climb, lost, leg, track, set, sights } = G; store.set('walk', { code, size, mood, refs, i, total, e, n, yaw, clock, dist, paced, climb, lost, leg, track, set, sights }); } };
  $('go').onclick = () => begin(); $('carry').onclick = () => begin(store.get('walk')); $('bin').onclick = () => { store.set('walk', null); home(); };

  function hud() { const t = course.stops[G.i], last = G.i === course.stops.length - 1; $('nextname').textContent = last ? `Home to the ${bare(t)}` : `${G.i}. ${label(t)}`; $('nextref').textContent = 'GR ' + world.gridRef(t.e, t.n); }
  function walkOn(on) { if (!G || G.walking === on) return; G.walking = on; G.me = null; $('step').textContent = on ? 'Stop' : 'Walk'; $('step').setAttribute('aria-pressed', on); if (!on) keep(); else Sound.on(); }
  const mapOut = on => { document.body.classList.toggle('mapout', on); if (on) { walkOn(false); size($('map')); } dirty = true; };
  $('step').onclick = () => walkOn(!G.walking); $('mapbtn').onclick = () => mapOut(true); $('back').onclick = () => mapOut(false); $('beads').onclick = () => { G.paced = 0; toast('Pacing from zero.', 1500); };
  $('next').onclick = () => { const t = course.stops[G.i]; if (!G.refs) { view = frame(course.stops[G.i - 1], t); } if (!wide.matches) mapOut(true); dirty = true; };
  $('compass').onclick = () => { if (G.set === null) toast('No bearing set. Open the map and tap Measure.'); else { G.turn = G.set / DEG; } };
  $('sight').onclick = () => { const d = (G.yaw * DEG % 360 + 360) % 360; walkOn(false); G.pending = Math.round(d) % 360; measuring(false); toast(`Sighted ${deg(d)}. Now tap that landmark on the map.`, 4200); readout(); if (!wide.matches) setTimeout(() => { if (G && G.pending !== null) mapOut(true); }, 900); };
  $('clockcard').onclick = () => { walkOn(false); dialog('Taking a breather', [para(`${words(G.clock)} on the clock, ${far(G.dist)} walked.`)], [['Keep going', null, 1], ['How to play', help], [prefs.mute ? 'Sound on' : 'Sound off', () => { prefs.mute = !prefs.mute; store.set('prefs', prefs); Sound.mute(prefs.mute); }], ['Save and leave', () => { keep(); leave(); }]]); };
  function leave() { walkOn(false); Sound.stop(); Sound.rest(); G = null; mapOut(false); show('home'); home(); }

  // ---------------------------------------------------------------- the map in your hands
  let view = { x: 1500, y: 1500, s: .4 }; const map = $('map'), pts = new Map(); let grab = null;
  function measuring(on) { G.measuring = on; $('ruler').setAttribute('aria-pressed', on); map.classList.toggle('measuring', on); if (on) G.pending = null; readout(); }
  $('ruler').onclick = () => { measuring(!G.measuring); if (G.measuring) G.ruler = null; readout(); dirty = true; };
  $('rub').onclick = () => { G.ruler = null; G.sights = []; G.pending = null; G.me = null; readout(); dirty = true; keep(); };
  $('lost').onclick = () => dialog('Lost?', [para('I\'ll show you where you are. It costs 15 minutes on the clock.')], [['Show me', () => { G.clock += 900; G.leg.clock += 900; G.lost++; G.me = { e: G.e, n: G.n }; view = { ...view, x: G.e, y: G.n }; dirty = true; keep(); }, 1], ['I\'ll work it out']]);
  function readout() {
    const r = $('readout'), q = G && G.ruler, set = el('button', { textContent: 'Set compass' });
    if (q && Math.hypot(q.a.e - q.b.e, q.a.n - q.b.n) > 8) { const d = Math.round(bearing(q.a, q.b)) % 360; set.onclick = () => { G.set = d; G.turn = d / DEG; toast(`Compass set to ${deg(d)}.`, 2000); G.paced = 0; measuring(false); mapOut(false); keep(); }; r.replaceChildren(el('b', { textContent: deg(d) }), el('b', { textContent: far(Math.hypot(q.a.e - q.b.e, q.a.n - q.b.n)) }), set); r.hidden = false; }
    else if (G && G.measuring) { r.replaceChildren(el('span', { textContent: 'Tap where you want to go, or drag between two points.' })); r.hidden = false; }
    else if (G && G.pending !== null) { r.replaceChildren(el('span', { textContent: `Sighted ${deg(G.pending)}. Tap what you were looking at.` })); r.hidden = false; }
    else r.hidden = true;
  }
  const at = e => { const b = map.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const snap = p => { let best = p, d = 16 / view.s; for (const m of world.marks) { const q = Math.hypot(m.e - p.e, m.n - p.n); if (q < d) { d = q; best = { e: m.e, n: m.n }; } } return best; };
  const hold = () => { view.s = clamp(view.s, .08, 2.2); view.x = clamp(view.x, 0, 3000); view.y = clamp(view.y, 0, 3000); dirty = true; };
  map.onpointerdown = e => { if (!G) return; try { map.setPointerCapture(e.pointerId); } catch (x) {} pts.set(e.pointerId, at(e)); const p = at(e); if (pts.size === 1) grab = { p, v: { ...view }, moved: 0, from: snap(Sheet.toMap(map, view, ...p)) }; else { const [a, b] = [...pts.values()]; grab = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), v: { ...view }, mid: Sheet.toMap(map, view, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }; } };
  map.onpointermove = e => {
    if (!grab || !pts.has(e.pointerId)) return; pts.set(e.pointerId, at(e));
    if (pts.size > 1 && grab.pinch) { const [a, b] = [...pts.values()], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; view.s = clamp(grab.v.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / grab.pinch, .08, 2.2); const q = Sheet.toMap(map, view, ...m); view.x += grab.mid.e - q.e; view.y += grab.mid.n - q.n; return hold(); }
    if (grab.pinch) return; const p = at(e); grab.moved = Math.max(grab.moved, Math.hypot(p[0] - grab.p[0], p[1] - grab.p[1]));
    if (G.measuring && grab.moved > 9) { G.ruler = { a: grab.from, b: snap(Sheet.toMap(map, view, ...p)) }; readout(); dirty = true; } else if (!G.measuring) { view.x = grab.v.x - (p[0] - grab.p[0]) / view.s; view.y = grab.v.y + (p[1] - grab.p[1]) / view.s; hold(); }
  };
  map.onpointerup = map.onpointercancel = e => {
    if (!pts.delete(e.pointerId) || !grab) return; if (grab.pinch) { if (!pts.size) grab = null; else { grab = { p: [...pts.values()][0], v: { ...view }, moved: 99, from: { e: 0, n: 0 }, pinch: 0, dead: 1 }; } return; }
    if (e.type === 'pointerup' && grab.moved < 9) { const p = snap(Sheet.toMap(map, view, ...at(e))); if (G.pending !== null) { G.sights.push({ ...p, deg: G.pending }); G.sights = G.sights.slice(-4); G.pending = null; readout(); keep(); if (G.sights.length === 1) toast('You are somewhere on that line. Sight something else to cross it.', 4200); } else if (G.measuring) { const l = course.stops[G.i - 1]; G.ruler = { a: { e: l.e, n: l.n }, b: p }; readout(); } dirty = true; }
    grab = null;
  };
  map.addEventListener('wheel', e => { e.preventDefault(); const p = at(e), a = Sheet.toMap(map, view, ...p); view.s = clamp(view.s * Math.exp(-e.deltaY * .0014), .08, 2.2); const b = Sheet.toMap(map, view, ...p); view.x += a.e - b.e; view.y += a.n - b.n; hold(); }, { passive: false });

  // ---------------------------------------------------------------- looking about
  const V = $('view'); let drag = null; const keys = {};
  V.onpointerdown = e => { if (screen !== 'walk') return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; try { V.setPointerCapture(e.pointerId); } catch (x) {} G.turn = null; };
  V.onpointermove = e => { if (!drag || drag.id !== e.pointerId || !G) return; const k = 1.25 / Math.max(420, Math.min(V.clientWidth, 900)); G.yaw -= (e.clientX - drag.x) * k; G.pitch = clamp(G.pitch + (e.clientY - drag.y) * k, -.7, .55); drag.x = e.clientX; drag.y = e.clientY; };
  V.onpointerup = V.onpointercancel = () => { drag = null; };
  addEventListener('keydown', e => { if (screen !== 'walk' || $('dlg').open || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault(); if (e.repeat) return; keys[k] = 1; if (k === 'w' || k === 'arrowup') walkOn(true); if (k === 'c') $('compass').click(); if (k === 's' || k === 'arrowdown') k === 's' ? $('sight').click() : walkOn(false); if (k === 'm') { if (wide.matches) $('ruler').click(); else mapOut(!document.body.classList.contains('mapout')); } });
  addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys[k] = 0; if (screen === 'walk' && (k === 'w' || k === 'arrowup')) walkOn(false); });
  addEventListener('blur', () => { for (const k in keys) keys[k] = 0; if (G && screen === 'walk') walkOn(false); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G && screen === 'walk') { walkOn(false); keep(); } if (screen !== 'done') Sound.rest(); } else if (screen === 'walk') Sound.on(); });

  // ---------------------------------------------------------------- one moment on the hill
  let stride = 0;
  function move(dt, t) {
    if (keys.a || keys.arrowleft) { G.yaw -= dt * 1.5; G.turn = null; } if (keys.d || keys.arrowright) { G.yaw += dt * 1.5; G.turn = null; }
    if (G.turn !== null) { const d = Math.atan2(Math.sin(G.turn - G.yaw), Math.cos(G.turn - G.yaw)); if (Math.abs(d) < .004) { G.yaw = G.turn; G.turn = null; } else G.yaw += d * Math.min(1, dt * 6); }
    const c = world.cellAt(G.e, G.n); if (t - (move.air || 0) > .5) { move.air = t; Sound.breeze(clamp((world.H(G.e, G.n) - world.lo) / (world.hi - world.lo), 0, 1) * (world.wood[c] > .5 ? .35 : 1), t); }
    if (!G.walking) { G.bob *= 1 - Math.min(1, dt * 8); return; }
    const sx = Math.sin(G.yaw), cx = Math.cos(G.yaw), here = world.H(G.e, G.n), grade = (world.H(G.e + sx * 4, G.n + cx * 4) - here) / 4;
    const rate = world.pace(c) * (Math.abs(grade) > .8 ? 2.4 : 1) + Math.max(0, grade) * 6 + (world.stream[c] ? .8 : 0), v = Math.max(10 / rate, 4.6), d = v * dt; // the clock runs ten times quicker than your boots
    const free = (e, n) => !world.lake[world.cellAt(e, n)]; let e = G.e + sx * d, n = G.n + cx * d;
    if (!free(e, n)) { if (free(e, G.n)) n = G.n; else if (free(G.e, n)) e = G.e; else { walkOn(false); toast('Too deep. Find a way round.'); return; } if (t - (move.wet || -9) > 6) { move.wet = t; toast('Water. Following the shore.', 1800); } }
    if (e < -30 || n < -30 || e > 3030 || n > 3030) { walkOn(false); toast('That\'s the edge of the map. Turn round.'); return; }
    const went = Math.hypot(e - G.e, n - G.n), rise = Math.max(0, world.H(e, n) - here), secs = went * (rate - Math.max(0, grade) * 6) + rise * 6; G.e = e; G.n = n; G.dist += went; G.paced += went; G.climb += rise; G.clock += secs; G.leg.clock += secs; G.leg.dist += went;
    const l = G.track[G.track.length - 1]; if (Math.hypot(l[0] - e, l[1] - n) > 9) { G.track.push([Math.round(e), Math.round(n)]); if (G.track.length % 12 === 0) keep(); }
    stride += went; const pace = 3.4; if (stride > pace) { stride -= pace; Sound.boot(world.stream[c] ? 'wet' : world.track[c] ? 'path' : G.mood === 'snow' ? 'snow' : world.wood[c] > .5 ? 'wood' : 'grass'); } G.bob = Math.sin(stride / pace * Math.PI) * .09;
    const goal = course.stops[G.i]; if (Math.hypot(goal.e - e, goal.n - n) < 14) return arrive(goal);
    const other = world.marks.find(m => m !== goal && m !== course.stops[G.i - 1] && Math.hypot(m.e - e, m.n - n) < 13); if (other && G.near !== other.id) { G.near = other.id; toast(`${cap(other.what)}, but not the one you're after.`); } else if (!other) G.near = null;
  }
  function arrive(goal) {
    walkOn(false); Sound.punch(); if (navigator.vibrate) navigator.vibrate([40, 60, 40]); const leg = course.legs[G.i - 1], took = G.leg.clock, d = G.leg.dist, last = G.i === course.stops.length - 1, k = took / leg.secs;
    G.track.push([goal.e, goal.n]); G.i++; G.leg = { clock: 0, dist: 0 }; G.paced = 0; G.sights = []; G.ruler = null; G.pending = null; G.me = null; G.set = null; readout();
    if (last) return complete(); keep(); hud(); const nx = course.stops[G.i]; if (!G.refs) view = frame(goal, nx); else view = { x: goal.e, y: goal.n, s: Math.max(view.s, .4) }; dirty = true;
    const line = k < 1.1 ? 'Straight to it.' : k < 1.35 ? 'Good line.' : k < 1.9 ? 'Got there.' : 'Found it in the end.';
    dialog(`${cap(goal.what)}. ${line}`, [para(`You walked ${far(d)} in ${words(took)}. The quickest way was about ${far(leg.dist)} in ${words(leg.secs)}.`), para(G.i === course.stops.length - 1 ? `That's the last stop. Now get home to the ${bare(nx)}, GR ${world.gridRef(nx.e, nx.n)}.` : `Next is the ${bare(nx)}, GR ${world.gridRef(nx.e, nx.n)}.`)], [['Look at the map', () => { if (!wide.matches) mapOut(true); }, 1]]);
  }

  // ---------------------------------------------------------------- home again
  let shown = null;
  function complete() {
    const p = { code: world.code, size: G.size, mood: G.mood, title: world.title, date: new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }), dist: Math.round(G.dist), clock: Math.round(G.clock), climb: Math.round(G.climb), lost: G.lost, track: G.track };
    store.set('past', [p, ...store.get('past', [])].slice(0, 40)); store.set('walk', null); finish(p, false);
  }
  function finish(p, old) {
    course = world.course(p.size); if (!scene) { try { scene = Scene.create($('view')); } catch (e) {} } const h = course.stops[0], k = p.clock / course.par;
    $('verdict').textContent = old ? p.title : k < 1.12 ? 'Home. Spot on.' : k < 1.4 ? 'Home. Good navigating.' : k < 2 ? 'Home. A proper wander.' : 'Home, by the scenic route.';
    $('tale').textContent = old ? `${p.date}. Your line is in green.` : `Boots off at the ${bare(h)}. Your line is in green.`;
    $('stats').replaceChildren(...[['Walked', far(p.dist)], ['Climbed', p.climb + ' m'], ['Your time', words(p.clock)], ['Quickest route', words(course.par)], ...(p.lost ? [['Asked the way', p.lost === 1 ? 'Once' : p.lost + ' times']] : [])].map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b }))));
    const a = h.rot, fire = { e: h.e + 8 * Math.sin(a), n: h.n - 8 * Math.cos(a) }; // by the door
    if (scene) { scene.world(world, p.mood === 'clear' || p.mood === 'clag' ? 'dusk' : p.mood); scene.markers([], fire); }
    const back = 8.5, dx = fire.e - h.e, dn = fire.n - h.n, L = Math.hypot(dx, dn), side = .45, vx = dx / L * Math.cos(side) - dn / L * Math.sin(side), vn = dx / L * Math.sin(side) + dn / L * Math.cos(side);
    G = { e: fire.e + vx * back, n: fire.n + vn * back, pitch: -.02, yaw: Math.atan2(-vx, -vn), bob: 0, turn: null };
    shown = { p, t0: performance.now(), done: false }; mapOut(false); show('done'); $('done').firstElementChild.scrollTop = 0; Sound.on(); const name = prefs.mute ? '' : Sound.fiddle(Math.random()); $('tune').textContent = name ? `Playing by the fire: ${name}.` : ''; $('hush').hidden = !name; Sound.breeze(.15, 0);
  }
  function trace(now) { if (!shown || shown.done) return; const cv = $('trace'); size(cv); const p = shown.p, q = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : clamp((now - shown.t0 - 500) / 5000, 0, 1); Sheet.draw(cv, world, box(cv, p.track), { course, found: 99, track: p.track, upto: q, plain: 1, names: 1 }); if (q >= 1) shown.done = true; }
  const box = (cv, tr) => { const xs = [...tr.map(t => t[0]), ...course.stops.map(s => s.e)], ys = [...tr.map(t => t[1]), ...course.stops.map(s => s.n)], a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys); return { x: (a + b) / 2, y: (c + d) / 2, s: Math.min(cv.width, cv.height) / (cv.dpr || 1) / (Math.max(b - a, d - c) + 360) }; };
  $('hush').onclick = () => { Sound.stop(); $('hush').hidden = true; $('tune').textContent = ''; };
  $('again').onclick = () => { shown = null; leave(); };
  $('save').onclick = () => { const cv = el('canvas', { width: 2000, height: 2240 }), m = el('canvas', { width: 2000, height: 2000 }), p = shown.p; m.dpr = 1; Sheet.draw(m, world, box(m, p.track), { course, found: 99, track: p.track, names: 1, scale: 1.9 }); const x = cv.getContext('2d'); x.fillStyle = '#fbfcf8'; x.fillRect(0, 0, 2000, 2240); x.drawImage(m, 0, 0); x.fillStyle = '#22302b'; x.fillRect(0, 2000, 2000, 4); x.font = '76px Georgia, serif'; x.fillText(p.title, 60, 2105); x.font = '42px "Gill Sans","Gill Sans MT",Calibri,sans-serif'; x.fillText(`${p.date}   ${far(p.dist)}   ${p.climb} m climbed   ${words(p.clock)}   Hill ${p.code}`, 60, 2180);
    cv.toBlob(b => { const f = new File([b], `Yomp ${p.title.replace(/[^\w ]/g, '')}.png`, { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [f] }) && matchMedia('(pointer: coarse)').matches) navigator.share({ files: [f] }).catch(() => {}); else { const a = el('a', { href: URL.createObjectURL(b), download: f.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } }, 'image/png'); };

  function dial() {
    const cv = $('dial'); size(cv, 3); const x = cv.getContext('2d'), S = cv.clientWidth, R = S / 2 - 2; x.setTransform(cv.dpr, 0, 0, cv.dpr, 0, 0); x.clearRect(0, 0, S, S); x.save(); x.translate(S / 2, S / 2);
    x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fillStyle = '#fbfcf8'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#22302b'; x.stroke(); x.save(); x.rotate(-G.yaw);
    for (let i = 0; i < 72; i++) { const a = i * 5 / DEG, l = i % 18 === 0 ? 10 : i % 6 === 0 ? 8 : i % 2 ? 3 : 5; x.lineWidth = i % 6 ? 1 : 1.8; x.beginPath(); x.moveTo(Math.sin(a) * (R - 3), -Math.cos(a) * (R - 3)); x.lineTo(Math.sin(a) * (R - 3 - l), -Math.cos(a) * (R - 3 - l)); x.stroke(); }
    x.font = `600 ${S * .125}px "Gill Sans","Gill Sans MT",Calibri,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; 'NESW'.split('').forEach((c, i) => { x.save(); x.rotate(i * Math.PI / 2); x.translate(0, -R * .68); x.rotate(G.yaw - i * Math.PI / 2); x.fillStyle = i ? '#22302b' : '#b4107a'; x.fillText(c, 0, 0); x.restore(); });
    if (G.set !== null) { x.save(); x.rotate(G.set / DEG); x.fillStyle = '#d4460b'; x.beginPath(); x.moveTo(0, -R + 1); x.lineTo(8, -R + 17); x.lineTo(-8, -R + 17); x.closePath(); x.fill(); x.restore(); }
    x.restore(); x.fillStyle = '#22302b'; x.beginPath(); x.moveTo(-5, -R - 1); x.lineTo(5, -R - 1); x.lineTo(0, -R + 8); x.closePath(); x.fill(); x.font = `600 ${S * .185}px "Gill Sans","Gill Sans MT",Calibri,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(deg((G.yaw * DEG % 360 + 360) % 360), 2, 1); x.restore();
  }

  let was = 0, stat = 0;
  function tick(now) {
    requestAnimationFrame(tick); const t = now / 1000, dt = Math.min(.06, t - was); was = t; if (!G || screen === 'home') return;
    if (screen === 'walk' && !$('dlg').open) move(dt, t); if (!G) return;
    const out = document.body.classList.contains('mapout') && !wide.matches;
    if (scene && !out) stat = scene.draw({ e: G.e, n: G.n, up: 1.8 + G.bob, yaw: G.yaw, pitch: G.pitch }, t) || stat;
    if (screen === 'walk') { if (!out) dial(); const p = Math.floor(G.paced / 10) * 10 + ' m', c = hm(G.clock); if ($('paced').textContent !== p) $('paced').textContent = p; if ($('clock').textContent !== c) $('clock').textContent = c;
      if (dirty && (out || wide.matches)) { dirty = false; size(map); Sheet.draw(map, world, view, { course: G.refs ? null : course, found: G.i, ruler: G.ruler, sights: G.sights, me: G.me }); } }
    else trace(now);
  }
  $('opts').addEventListener('toggle', () => { if (screen === 'home' && !busy) cover(); });
  addEventListener('resize', () => { dirty = true; if (screen === 'home') cover(); if (shown) shown.done = false; });
  wide.addEventListener('change', () => { document.body.classList.remove('mapout'); dirty = true; });
  $('view').addEventListener('webglcontextlost', e => { e.preventDefault(); keep(); }); $('view').addEventListener('webglcontextrestored', () => location.reload());
  if (location.hostname === 'localhost') window.yomp = { get G() { return G; }, get world() { return world; }, get course() { return course; }, get stat() { return stat; }, get view() { return view; }, finish, move };

  const saved = store.get('walk', null); load(saved ? saved.code : todayCode, home); requestAnimationFrame(tick);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
