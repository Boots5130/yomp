/* Wind, boots, and a fiddle by the fire. Everything is made here; there are no recordings. */
const Sound = (() => {
  let ctx, master, wind, windF, box, noise, live = [], timer = 0, muted = false;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function on() {
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 1; const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * .97 + (Math.random() * 2 - 1) * .1; d[i] = b * 2 + (Math.random() * 2 - 1) * .08; }
      const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 420; windF.Q.value = .7; wind = ctx.createGain(); wind.gain.value = 0; s.connect(windF); windF.connect(wind); wind.connect(master); s.start();
      box = ctx.createGain(); box.gain.value = .45; let last = box; for (const [f, g] of [[290, 4], [460, 4], [1100, 2], [2600, 3]]) { const q = ctx.createBiquadFilter(); q.type = 'peaking'; q.frequency.value = f; q.Q.value = 1.6; q.gain.value = g; last.connect(q); last = q; } const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800; last.connect(lp); lp.connect(master);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {}); return ctx;
  }
  /* how exposed you are, 0 to 1 */
  function breeze(x, t) { if (!ctx) return; const g = Math.sin(t * .31) * .5 + Math.sin(t * .83 + 2) * .3; wind.gain.setTargetAtTime(.05 + .2 * x + .05 * g * x, ctx.currentTime, .6); windF.frequency.setTargetAtTime(300 + 380 * x + 120 * g, ctx.currentTime, .8); }
  function hit(f, q, vol, len, type = 'bandpass') { if (!ctx || muted) return; const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime; s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(b); b.connect(g); g.connect(master); s.start(t, Math.random() * 3); s.stop(t + len + .05); }
  const boot = on => { const r = .85 + Math.random() * .3; if (on === 'wet') { hit(900 * r, .8, .5, .22); hit(420 * r, 1, .4, .16); } else if (on === 'path') hit(1700 * r, .7, .34, .1); else if (on === 'snow') hit(2600 * r, .9, .3, .17); else if (on === 'wood') { hit(1300 * r, .6, .26, .14); hit(3200 * r, 1, .14, .08); } else hit(620 * r, .8, .4, .12); };
  function tone(m, at, len, vol, type = 'triangle') { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = type; o.frequency.value = hz(m); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g); g.connect(master); o.start(t); o.stop(t + len + .05); }
  function punch() { if (!on()) return; hit(2400, 2, .7, .06); [74, 78, 81].forEach((m, i) => tone(m, .05 + i * .09, .5, .13)); }
  function note(midi, secs, t) {
    const end = t + Math.max(.09, secs * .95), g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.26, t + .045); g.gain.setValueAtTime(.26, Math.max(t + .05, end - .05)); g.gain.linearRampToValueAtTime(0, end); g.connect(box);
    const vib = ctx.createOscillator(), dep = ctx.createGain(); vib.frequency.value = 5.4; dep.gain.setValueAtTime(0, t); dep.gain.linearRampToValueAtTime(secs > .5 ? 9 : 0, t + .5); vib.connect(dep);
    const os = [-3, 3].map(d => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(midi); o.detune.value = d; dep.connect(o.detune); o.connect(g); return o; }); for (const o of [...os, vib]) { o.start(t); o.stop(end + .02); } const v = { g, os: [...os, vib] }; live.push(v); os[0].onended = () => { live = live.filter(x => x !== v); };
  }
  function stop() { clearInterval(timer); timer = 0; if (!ctx) return; const t = ctx.currentTime; for (const v of live) { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, .03); v.os.forEach(o => { try { o.stop(t + .15); } catch (e) {} }); } live = []; }
  /* Picks a tune, plays it twice through, and returns its name */
  function fiddle(pick) {
    if (!on()) return ''; stop(); const all = Object.values(FiddleTunes), T = all[Math.floor(pick * all.length) % all.length]; let tune; try { tune = Music.fromSession(T, T.type); } catch (e) {} if (!tune) return '';
    const spb = 60 / (T.type === 'waltz' ? 118 : /jig|slide/.test(T.type) ? 150 : T.type === 'polka' ? 100 : 158), notes = tune.bars.flat(), all2 = [...notes, ...notes]; let i = 0, at = ctx.currentTime + .7;
    const feed = () => { while (i < all2.length && at < ctx.currentTime + 1.5) { const n = all2[i++], s = n.beats * spb; if (n.midi !== null) note(n.midi, s, at); at += s; } if (i >= all2.length) clearInterval(timer); }; timer = setInterval(feed, 300); feed(); return T.name;
  }
  function mute(m) { muted = m; if (ctx) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, .05); }
  const rest = () => { if (ctx) ctx.suspend().catch(() => {}); };
  return { on, breeze, boot, punch, fiddle, stop, mute, rest };
})();
