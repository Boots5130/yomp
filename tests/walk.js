/* Paste into the browser console on localhost during a walk: a bot walks the quickest route through the real game code. */
(() => { const y = yomp, { G, course } = y, log = []; let t = 100, steps = 0;
  for (let i = G.i; i < course.stops.length; i++) { const leg = course.legs[i - 1], end = course.stops[i], pts = [...leg.pts.slice(1), [end.e, end.n]]; let ok = false;
    for (const [e, n] of pts) { let guard = 0; while (y.G === G && G.i === i && Math.hypot(e - G.e, n - G.n) > 5 && guard++ < 400) { G.yaw = Math.atan2(e - G.e, n - G.n); G.walking = true; y.move(.03, t += .03); steps++; } if (y.G !== G || G.i !== i) { ok = true; break; } }
    log.push([i, end.kind, ok]); if (!ok) break; document.getElementById('dlg').close(); if (y.G !== G) break; }
  return { log, screen: document.body.dataset.screen, simulatedSeconds: Math.round(steps * .03), past: JSON.parse(localStorage['yomp.past'] || '[]').map(p => [p.dist, p.clock, p.climb, p.track.length]), par: Math.round(course.par) }; })()
