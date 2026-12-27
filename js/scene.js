/* The view from where you are standing, drawn like a screen-printed travel poster: flat inks, a few tones, layered haze. */
const Scene = (() => {
  const { N, CELL, OFF, MAP, clamp } = World, CH = 64, CW = CH + 1;
  /* sky top, sky low, haze, sun ink, light, shade, fog start/end metres, sun direction (east, up, south: always in the southern half), stars, torch */
  const MOODS = {
    clear: { name: 'Clear day', note: 'You can see for miles.', top: '#3f8fb8', low: '#cfe6dc', haze: '#b9d8d6', sun: '#fff3c9', lit: 1.06, shade: .56, tint: '#ffffff', near: 500, far: 5200, dir: [.58, .62, .5], cloud: .5 },
    dusk: { name: 'Last light', note: 'Long shadows and a low sun.', top: '#43446f', low: '#f6a35c', haze: '#d98f6d', sun: '#ffe2a0', lit: 1.0, shade: .4, tint: '#ffcf9f', near: 350, far: 4600, dir: [-.86, .2, .42], cloud: .6 },
    clag: { name: 'In the clag', note: 'Thick cloud. Trust the compass.', top: '#cbd3d2', low: '#cbd3d2', haze: '#cbd3d2', sun: '#cbd3d2', lit: .92, shade: .68, tint: '#eef2f2', near: 8, far: 150, dir: [-.3, .9, -.3], cloud: 0 },
    snow: { name: 'Snow', note: 'Tracks and streams are harder to spot.', top: '#6fa3c4', low: '#eef3f2', haze: '#d9e6ea', sun: '#fffbe8', lit: 1.05, shade: .66, tint: '#ffffff', near: 350, far: 4200, dir: [.45, .42, .68], cloud: .45, snow: 1 },
    night: { name: 'Night', note: 'A head torch and the skyline.', top: '#0a1430', low: '#25365a', haze: '#17233f', sun: '#eef0d8', lit: .3, shade: .16, tint: '#9db4e6', near: 120, far: 3200, dir: [.5, .5, .6], cloud: .25, stars: 1, torch: 1 }
  };
  const GROUND = {
    fells: { low: '#8fae4e', mid: '#a9a24a', top: '#a5784f', rock: '#7d7f86', wood: '#3f6b45', path: '#d9c69a', water: '#5aa3bd', leaf: ['#2f5f48', '#3c7350', '#264f43'], tuft: ['#b9b957', '#8d9d45', '#a56a86'] },
    appalachia: { low: '#9fae4c', mid: '#c29a45', top: '#b9824a', rock: '#8a8078', wood: '#a8662f', path: '#e0c79a', water: '#4f98ab', leaf: ['#c9582e', '#dc8a2f', '#a8432f', '#e0ae45', '#6d8a3e'], tuft: ['#c9b154', '#a3a348', '#c98144'] }
  };
  /* The North Star, then the Plough: [hour angle, degrees from the pole]. As seen from 40 degrees north on a winter evening. */
  const PLOUGH = [[0, 0], [11.06, 28.2], [11.03, 33.6], [11.9, 36.3], [12.26, 33], [12.9, 34], [13.4, 35.1], [13.79, 40.7]].flatMap(([h, r]) => { const a = (h - 5) * Math.PI / 12, L = 40 * Math.PI / 180, s = Math.sin(r * Math.PI / 180), c = Math.cos(r * Math.PI / 180); return [s * Math.sin(a), c * Math.sin(L) + s * Math.cos(a) * Math.cos(L), -c * Math.cos(L) + s * Math.cos(a) * Math.sin(L)]; });
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

  const COMMON = `#version 300 es
precision highp float; precision highp int;
uniform vec3 uEye, uSun, uHaze, uLow, uTop, uTint; uniform vec2 uFog; uniform float uLit, uShade, uSnow, uTorch, uTime; uniform vec3 uFwd;`;
  const FRAG = COMMON + `
float hash(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
/* three flat tones, with a slightly wobbly edge like cut paper */
vec3 tone(vec3 c, vec3 n, float wob){ float l = dot(n, uSun) + wob; float t = smoothstep(.02,.06,l)*.45 + smoothstep(.40,.44,l)*.32 + smoothstep(.74,.78,l)*.23; return c * uTint * mix(uShade, uLit, t); }
vec3 finish(vec3 c, vec3 raw, vec3 p, vec3 n){ vec3 v = p - uEye; float d = length(v);
  if (uTorch > 0.) { vec3 q = v / d; float cone = smoothstep(.80, .95, dot(q, uFwd)); float f = cone * exp(-d / 26.) * 1.5 * (.55 + .45*max(0., dot(n, -q))); c += raw * vec3(1., .93, .74) * floor(f * 7. + .5) / 7.; }
  float h = clamp((d - uFog.x) / (uFog.y - uFog.x), 0., 1.); h = 1. - pow(1. - h, 1.7); h = mix(h, floor(h * 9. + .5) / 9., .55); return mix(c, uHaze, h); }`;
  const SHADERS = {
    ground: [COMMON + `
layout(location=0) in float aH; layout(location=1) in vec2 aN; uniform mat4 uVP; uniform vec2 uChunk; out vec3 vP; out vec3 vN; out vec2 vUV;
void main(){ int i = gl_VertexID % ${CW}, j = gl_VertexID / ${CW}; vec2 g = uChunk + vec2(i, j); vP = vec3(g.x * ${CELL}. - ${OFF}., aH, -(g.y * ${CELL}. - ${OFF}.)); vN = vec3(aN.x, 0., -aN.y); vUV = (g + .5) / ${N}.; gl_Position = uVP * vec4(vP, 1.); }`,
    FRAG + `
in vec3 vP; in vec3 vN; in vec2 vUV; uniform sampler2D uFeat; uniform vec3 uC[6]; uniform vec2 uLoHi; out vec4 o; uniform vec3 uWater;
void main(){ vec3 n = normalize(vec3(vN.x, 1., vN.z)); vec2 p = vP.xz; float d = length(vP - uEye), near = 1. - smoothstep(20., 160., d);
  float a = vn(p * .035), b = vn(p * .16 + 7.), c = vn(p * .9), up = (vP.y - uLoHi.x) / (uLoHi.y - uLoHi.x) + (a - .5) * .35;
  vec4 f = texture(uFeat, vec2(vUV.x, vUV.y));
  vec3 g = mix(uC[0], uC[1], smoothstep(.30, .34, up)); g = mix(g, uC[2], smoothstep(.62, .66, up + (b - .5) * .2));
  g = mix(g, g * .9, step(.56, b)); g = mix(g, g * mix(vec3(1.), vec3(1.1,1.08,1.), near), step(.60, c));
  g = mix(g, uC[4], smoothstep(.45, .55, f.b + (b - .5) * .25));
  float rock = smoothstep(.79, .76, n.y + (b - .5) * .12); g = mix(g, uC[3] * (.92 + .16 * step(.5, vn(vec2(p.x + p.y, vP.y * 3.) * .35))), rock);
  if (uSnow > 0.) g = mix(g, vec3(.93, .96, .98) * (.97 + .05 * step(.5, b)), .94 * (1. - rock * .75) * (1. - .35 * smoothstep(.45, .55, f.b)));
  float w2 = (vn(p * .5) - .5) * .25; g = mix(g, mix(uC[5], vec3(.80, .86, .90), uSnow * .75), smoothstep(.42, .58, f.r + w2 * near));
  float water = smoothstep(.46, .54, max(f.g, f.a));
  vec3 q = tone(g, n, (b - .5) * .12), raw = g;
  if (water > 0.) { vec3 v = normalize(vP - uEye); float r = vn(vec2(p.x * .05 + p.y * .02, p.y * .5 + uTime * .25)); float fr = pow(1. - max(0., -v.y), 3.); vec3 wc = mix(uWater * mix(.75, 1., uLit), mix(uLow, uTop, .35), clamp(fr * .75, 0., .8)); wc = mix(wc, wc * 1.12 + .04, step(.62, r)); q = mix(q, wc * mix(vec3(1.), uTint, .5), water); raw = mix(raw, uWater * .6, water); }
  o = vec4(finish(q, raw, vP, n), 1.); }`],
    sky: [`#version 300 es
out vec2 q; void main(){ q = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(q, .99999, 1.); }`,
    FRAG + `
in vec2 q; out vec4 o; uniform mat3 uRay; uniform vec3 uSunC; uniform float uStars, uCloud, uClag; uniform vec2 uSeed; uniform vec3 uPlough[8];
void main(){ vec3 d = normalize(uRay * vec3(q, 1.)); float y = d.y; float band = clamp(y * 2.2, 0., 1.); band = mix(band, floor(band * 8. + .5) / 8., .7);
  vec3 c = mix(uLow, uTop, band); float s = dot(d, uSun);
  c = mix(c, mix(c, uSunC, .30), smoothstep(.955, .957, s) * (1. - uStars)); c = mix(c, mix(c, uSunC, .38), smoothstep(.985, .9862, s) * (1. - uStars * .6)); c = mix(c, uSunC, smoothstep(.9972, .9976, s) * (1. - uClag));
  if (uStars > 0. && y > 0.) { vec3 g = floor(d * 170.); float h = fract(sin(dot(g, vec3(12.98, 78.23, 37.72))) * 43758.5); vec3 e = fract(d * 170.) - .5; c = mix(c, vec3(.95, .96, .88), step(.994, h) * smoothstep(.38, .1, length(e)) * smoothstep(0., .2, y));
    for (int i = 0; i < 8; i++) { float R = i == 0 ? .0062 : .0050; c = mix(c, vec3(1., .99, .92), smoothstep(R, R * .45, length(d - uPlough[i]))); } }
  if (uCloud > 0. && y > .02) { vec2 p = d.xz / (y + .12) * vec2(.9, 1.); float k = vn(p * 1.1 + uSeed + uTime * .004) * .65 + vn(p * 2.7 + uSeed) * .35; float e = 1. - uCloud * .72; c = mix(c, mix(c, mix(uLow, vec3(1.), .55) * mix(1., .35, uStars), .55), smoothstep(e, e + .02, k) * smoothstep(.02, .12, y)); c = mix(c, mix(uLow, vec3(1.), .8) * mix(1., .35, uStars), .6 * smoothstep(e + .1, e + .12, k) * smoothstep(.04, .14, y)); }
  if (uClag < 1.) { float A = atan(d.x, -d.z); vec2 ci = vec2(sin(A), cos(A));
    for (int i = 0; i < 3; i++) { float k = float(i), h = vn(ci * (2.2 + k) + uSeed + k * 11.) * .55 + vn(ci * (6. + k * 2.) + uSeed.yx + k * 5.) * .30 + vn(ci * 19. + k * 3.) * .10; h = h * (.115 - k * .022) + .012 - k * .012; c = mix(c, mix(uHaze, mix(uTop, uLow, .45), .52 - k * .17), smoothstep(h + .0012, h - .0012, y)); } }
  if (y < 0.) c = uHaze; o = vec4(c, 1.); }`],
    thing: [COMMON + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in vec4 iP; layout(location=4) in vec4 iC; uniform mat4 uVP; uniform float uReach, uSway; out vec3 vP; out vec3 vN; out vec3 vC;
void main(){ float c = cos(iC.w * 6.283), s = sin(iC.w * 6.283); mat2 r = mat2(c, s, -s, c); vec3 p = aP * iP.w; float far = distance(iP.xz, uEye.xz); p *= 1. - smoothstep(uReach * .82, uReach, far); p.xz = r * p.xz; p.x += uSway * aP.y * aP.y * sin(uTime * 1.7 + iP.x * .3 + iP.z * .2); vP = p + iP.xyz; vN = vec3(0, aN.y, 0); vN.xz = r * aN.xz; vC = mix(aC, aC * iC.rgb, step(.9, aC.r) * step(.9, aC.g) * step(.9, aC.b)); gl_Position = uVP * vec4(vP, 1.); }`,
    FRAG + `
in vec3 vP; in vec3 vN; in vec3 vC; out vec4 o; uniform float uGlow; void main(){ vec3 n = normalize(vN); vec3 c = vC; if (uSnow > 0. && uGlow < .5) c = mix(c, vec3(.94, .97, .99), smoothstep(.30, .42, n.y) * .85); vec3 q = uGlow > .5 ? c : tone(c, n, 0.); o = vec4(finish(q, c, vP, n), 1.); }`]
  };

  // ---------- small models, built from simple solids: [x, y, z, normal, colour]
  function kit() {
    const v = [], tri = (a, b, c, col) => { const u = [0, 1, 2].map(i => b[i] - a[i]), w = [0, 1, 2].map(i => c[i] - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; for (const p of [a, b, c]) v.push(...p, n[0] / l, n[1] / l, n[2] / l, ...col); };
    const quad = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };
    const K = {
      v, tri, quad,
      box(x, y, z, w, h, d, col, rot = 0, top = 1) { col = C(col); const c = Math.cos(rot), s = Math.sin(rot), P = (a, b, e) => [x + (a * c - e * s), y + b, z + (a * s + e * c)], W = w / 2, D = d / 2, A = W * top, B = D * top, p = [P(-W, 0, D), P(W, 0, D), P(W, 0, -D), P(-W, 0, -D), P(-A, h, B), P(A, h, B), P(A, h, -B), P(-A, h, -B)]; quad(p[0], p[1], p[5], p[4], col); quad(p[1], p[2], p[6], p[5], col); quad(p[2], p[3], p[7], p[6], col); quad(p[3], p[0], p[4], p[7], col); quad(p[4], p[5], p[6], p[7], col); },
      cone(x, y, z, r, h, col, n = 7, r2 = 0) { col = C(col); for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, p = t => [x + r * Math.cos(t), y, z + r * Math.sin(t)], q = t => [x + r2 * Math.cos(t), y + h, z + r2 * Math.sin(t)]; tri(p(b), p(a), q(a), col); if (r2) { tri(p(b), q(a), q(b), col); tri(q(b), q(a), [x, y + h, z], col); } } },
      blob(x, y, z, r, col, sq = 1, seed = 1) { col = C(col); const R = World.rng('b' + seed), n = 7, m = 4, g = []; for (let j = 0; j <= m; j++) { const row = []; for (let i = 0; i < n; i++) { const t = j / m * Math.PI, a = (i + (j % 2) / 2) / n * 6.2832, k = r * (j % m ? .86 + .26 * R() : 1); row.push([x + k * Math.sin(t) * Math.cos(a), y + k * sq * Math.cos(t), z + k * Math.sin(t) * Math.sin(a)]); } g.push(row); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = g[j][i], b = g[j][(i + 1) % n], c = g[j + 1][i], d = g[j + 1][(i + 1) % n]; if (j) tri(a, b, c, col); if (j < m - 1) tri(b, d, c, col); } },
      roof(x, y, z, w, h, d, col, wall) { col = C(col); wall = C(wall); const W = w / 2, D = d / 2, o = .35, a = [x - W - o, y - .1, z + D + o], b = [x + W + o, y - .1, z + D + o], c = [x + W + o, y - .1, z - D - o], e = [x - W - o, y - .1, z - D - o], r = [x - W - o, y + h, z], s = [x + W + o, y + h, z]; quad(a, b, s, r, col); quad(c, e, r, s, col); tri([x + W, y, z + D], [x + W, y, z - D], [x + W, y + h * .93, z], wall); tri([x - W, y, z - D], [x - W, y, z + D], [x - W, y + h * .93, z], wall); }
    }; return K;
  }
  const C = c => typeof c === 'string' ? rgb(c) : c, W1 = [1, 1, 1];
  const MODELS = {
    conifer(k) { k.cone(0, 0, 0, .28, 1.6, '#5b4336', 5, .2); k.cone(0, 1.2, 0, 2.1, 3.6, W1); k.cone(0, 3.2, 0, 1.6, 3.2, W1); k.cone(0, 5.2, 0, 1.05, 3.2, W1); },
    broad(k) { k.cone(0, 0, 0, .3, 3.4, '#5a4638', 5, .2); k.blob(0, 5, 0, 2.6, W1, .9, 1); k.blob(1.3, 4, .8, 1.6, W1, .85, 2); },
    tuft(k) { for (let i = 0; i < 6; i++) { const a = i * 1.05, r = .13 + .05 * (i % 2), x = r * Math.cos(a), z = r * Math.sin(a), dx = .035 * Math.sin(a), dz = -.035 * Math.cos(a), t = [x * 2.4, .42 + .16 * (i % 3), z * 2.4]; k.tri([x - dx, 0, z - dz], [x + dx, 0, z + dz], t, [1, 1, 1]); k.tri([x + dx, 0, z + dz], [x - dx, 0, z - dz], t, [1, 1, 1]); } },
    rock(k) { k.blob(0, .15, 0, .6, '#8b8d92', .65, 5); },
    trig(k) { k.box(0, 0, 0, 1.5, .25, 1.5, '#b9bab4'); k.box(0, .2, 0, .95, 2.2, .95, '#f2f1ea', 0, .62); k.box(0, 2.4, 0, .3, .08, .3, '#55595a'); },
    cairn(k) { for (const [r, n, y] of [[1.25, 8, .3], [.85, 6, .85], [.5, 4, 1.35], [0, 1, 1.85]]) for (let i = 0; i < n; i++) k.blob(r * Math.cos(i / n * 6.283 + y), y, r * Math.sin(i / n * 6.283 + y), .5, i % 2 ? '#8f9196' : '#a3a199', .72, i + n); },
    bothy(k) { k.box(0, -1, 0, 7, 3.7, 4.4, '#c9c6ba'); k.roof(0, 2.7, 0, 7, 2, 4.4, '#5d6672', '#c9c6ba'); k.box(-2.7, 2.6, 0, .8, 2.7, .9, '#a7a498'); k.box(.6, -.2, 2.22, 1, 2.1, .1, '#8d2f2b'); k.box(-1.6, 1, 2.22, .8, .8, .1, '#33424c'); k.box(2.4, 1, 2.22, .8, .8, .1, '#33424c'); },
    cabin(k) { for (let i = 0; i < 6; i++) k.box(0, -.7 + i * .52, 0, 6.6 + (i % 2) * .5, .5, 4.6 - (i % 2) * .4, i % 2 ? '#7d5636' : '#8f6540'); k.roof(0, 2.4, 0, 6.8, 2.1, 5, '#74493a', '#85603c'); k.box(3.5, -1, -.4, 1, 6, 1.1, '#9a948a'); k.box(0, -.3, 3.3, 6.4, .25, 2, '#9b7148'); for (const x of [-3, 3]) k.box(x, -.3, 4.1, .2, 2.7, .2, '#6b482e'); k.box(0, 2.3, 3.3, 6.8, .15, 2.4, '#74493a'); k.box(.4, 0, 2.32, 1, 2, .1, '#3f5a58'); },
    stones(k) { for (let i = 0; i < 9; i++) { const a = i * .698, h = [3.1, 2.4, 2.8, 1.5, 3.3, 2.6, 2.1, 3, 2.5][i]; k.box(7 * Math.cos(a), -.5, 7 * Math.sin(a), 1.2, h + .5, .65, i % 3 ? '#8d9094' : '#9c9a90', -a + 1.57 + .1 * (i % 3), .72); } },
    ruin(k) { k.box(0, -1, -3, 9, 3.4, .8, '#aba698'); k.box(0, -1, 3, 9, 2, .8, '#a29d90'); k.box(-4.5, -1, 0, .9, 7.4, 6.8, '#b4afa0', 0, .55); k.box(4.4, -1, -1.6, .8, 2.8, 3, '#a29d90'); k.box(-4.5, 2.2, 0, 1, 1.8, 1.1, '#3f4a4d'); },
    fold(k) { for (let i = 0; i < 16; i++) if (i > 0) { const a = i / 16 * 6.283; k.box(5.6 * Math.cos(a), -.8, 5.6 * Math.sin(a), 2.4, 2.4 + .15 * (i % 3), .7, i % 2 ? '#96948b' : '#a5a298', a + 1.57, .85); } },
    boulder(k) { k.blob(0, 1.3, 0, 3.1, '#96979a', .8, 9); k.blob(2.8, .4, 1, 1.2, '#85878b', .8, 3); },
    pine(k) { k.cone(0, -.5, 0, .55, 8, '#6b4c3a', 6, .3); k.blob(.4, 8.6, 0, 3.2, '#2c5f45', .5, 4); k.blob(-1.4, 7, .8, 2.1, '#356d4c', .5, 6); k.blob(.6, 10.2, .2, 2, '#356d4c', .5, 7); },
    oak(k) { k.cone(0, -.5, 0, .8, 5, '#66503f', 7, .5); k.blob(0, 7.4, 0, 4.2, '#c0672d', .8, 4); k.blob(2.8, 6, 1, 2.6, '#d58a34', .8, 6); k.blob(-2.6, 6.2, -.8, 2.6, '#b0542b', .8, 7); },
    tower(k) { for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (let i = 0; i < 8; i++) { const t = i / 8, r = 2.6 - 1.2 * t; k.box(x * r, i * 1.9 - .5, z * r, .28, 2, .28, '#7c8488'); } for (let i = 1; i < 5; i++) { const r = 2.6 - 1.2 * (i / 4.2); for (const z of [-r, r]) k.box(0, i * 3.4, z, r * 2, .18, .18, '#7c8488'); for (const x of [-r, r]) k.box(x, i * 3.4, 0, .18, .18, r * 2, '#7c8488'); } k.box(0, 15, 0, 4.4, .3, 4.4, '#8a6a45'); k.box(0, 15.3, 0, 3.3, 1.1, 3.3, '#e9e4d2'); k.box(0, 16.4, 0, 3.1, 1.1, 3.1, '#41535c'); k.box(0, 17.5, 0, 4.2, 1.6, 4.2, '#a33e2d', 0, .05); },
    chimney(k) { k.box(0, -.6, 0, 3, 2.6, 1.8, '#a39a8c'); k.box(0, 2, 0, 1.7, 5, 1.3, '#968d80', 0, .85); k.box(0, .1, .92, 1.2, 1.2, .1, '#2c2a2a'); k.box(3.2, -.5, -1, 3, 1, .6, '#a39a8c', .2); },
    barn(k) { k.box(0, -1, 0, 9, 5, 6.4, '#a33b2c'); k.roof(0, 4, 0, 9, 2.8, 6.4, '#6d7578', '#a33b2c'); k.box(0, -.5, 3.22, 2.8, 3.6, .1, '#efe7d6'); k.box(0, -.4, 3.28, 2.4, 3.3, .1, '#8a3126'); },
    still(k) { k.cone(0, -.3, 0, 1.1, 1.2, '#7e7a74', 9, 1.1); k.cone(0, .8, 0, .95, 1.4, '#c4763b', 9, .85); k.cone(0, 2.2, 0, .85, .8, '#d08a4c', 9, .15); k.box(1, 2.85, 0, 2, .14, .14, '#c4763b'); k.cone(2, -.2, 0, .6, 1.5, '#8a6440', 9, .55); k.box(2, 1.3, 0, .14, 1.6, .14, '#c4763b'); for (const x of [-2.6, 3.8]) k.box(x, -.5, -1.4, .2, 3.3, .2, '#6b482e'); k.box(.6, 2.8, -1.2, 7.4, .15, 2.4, '#7d5636'); },
    flag(k) { k.box(0, -.3, 0, .07, 2.3, .07, '#4a4f50'); const z = .26; for (const [a, b] of [[0, 2.094], [2.094, 4.189], [4.189, 6.283]]) { const p = [z * Math.cos(a), 1.2, z * Math.sin(a)], q = [z * Math.cos(b), 1.2, z * Math.sin(b)], r = [q[0], 1.75, q[2]], s = [p[0], 1.75, p[2]]; k.tri(p, r, s, C('#fafafa')); k.tri(p, q, r, C('#f2641a')); k.tri(p, s, r, C('#fafafa')); k.tri(p, r, q, C('#f2641a')); } },
    fire(k) { k.box(0, 0, 0, 1.3, .2, .2, '#4a3528', .5); k.box(0, 0, 0, 1.3, .2, .2, '#4a3528', 2.1); k.cone(0, .1, 0, .38, 1.1, '#ff9a2e', 5); k.cone(.14, .1, .1, .22, .75, '#ffd75e', 5); k.cone(-.18, .1, -.05, .2, .65, '#ff6a2b', 5); }
  };

  function create(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) return null;
    const prog = ([a, b]) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, a], [gl.FRAGMENT_SHADER, b]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const m = gl.getActiveUniform(p, i).name; u[m.replace('[0]', '')] = gl.getUniformLocation(p, m); } return { p, u }; };
    const P = {}; for (const k in SHADERS) P[k] = prog(SHADERS[k]);
    const buf = (data, t = gl.ARRAY_BUFFER, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, data, use); return b; };
    gl.bindVertexArray(null); const ix = new Uint16Array(CH * CH * 6); let q = 0; for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) { const a = j * CW + i; ix.set([a, a + 1, a + CW, a + 1, a + CW + 1, a + CW], q); q += 6; } const index = buf(ix, gl.ELEMENT_ARRAY_BUFFER);
    const models = {}; for (const k in MODELS) { const K = kit(); MODELS[k](K); const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buf(new Float32Array(K.v)); [3, 3, 3].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, i * 12); }); const inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, inst); for (const [l, o] of [[3, 0], [4, 16]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, o); gl.vertexAttribDivisor(l, 1); } gl.bindVertexArray(null); models[k] = { vao, inst, count: K.v.length / 9, n: 0 }; }
    const setInst = (m, arr) => { gl.bindBuffer(gl.ARRAY_BUFFER, m.inst); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW); m.n = arr.length / 8; };
    let w = null, chunks = [], feat = null, M = MOODS.clear, G = GROUND.fells, woodAt = null, tuftAt = null, scale = 1, slow = 0, last = 0, flags = [];

    function world(nw, mood) {
      M = MOODS[mood]; if (w === nw) { woodAt = tuftAt = null; return; } w = nw; G = GROUND[w.region]; woodAt = tuftAt = null;
      chunks.forEach(c => { gl.deleteBuffer(c.b); gl.deleteVertexArray(c.vao); }); chunks = [];
      const g = (i, j) => w.h[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
      for (let cj = 0; cj < 8; cj++) for (let ci = 0; ci < 8; ci++) { const d = new Float32Array(CW * CW * 3); let k = 0, lo = 1e9, hi = -1e9; for (let j = 0; j < CW; j++) for (let i = 0; i < CW; i++) { const x = ci * CH + i, y = cj * CH + j, h = g(x, y); lo = Math.min(lo, h); hi = Math.max(hi, h); d[k++] = h; d[k++] = (g(x - 1, y) - g(x + 1, y)) / 20; d[k++] = (g(x, y - 1) - g(x, y + 1)) / 20; } const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = buf(d); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 12, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 12, 4); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); chunks.push({ vao, b, x: ci * CH, y: cj * CH, lo, hi }); }
      gl.bindVertexArray(null);
      // a picture of the ground from above: red tracks, green lakes, blue woods, streams kept in alpha
      const S = 2048, k = S / (N * CELL), layer = f => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); x.setTransform(k, 0, 0, k, (OFF + CELL / 2) * k, (OFF + CELL / 2) * k); x.lineJoin = x.lineCap = 'round'; x.strokeStyle = '#fff'; f(x); return x.getImageData(0, 0, S, S).data; };
      const line = (x, pts, lw) => { x.lineWidth = lw; x.beginPath(); pts.forEach(([e, n], i) => i ? x.lineTo(e, n) : x.moveTo(e, n)); x.stroke(); };
      const tr = layer(x => w.tracks.forEach(t => line(x, t, 5))), st = layer(x => w.streams.forEach(s => line(x, s.pts, clamp(Math.sqrt(s.flow) / 9, 4, 9)))), out = new Uint8Array(S * S * 4);
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const X = clamp((i + .5) / S * N - .5, 0, N - 1.001), Y = clamp((j + .5) / S * N - .5, 0, N - 1.001), a = X | 0, b = Y | 0, u = X - a, v = Y - b, c = b * N + a, bl = f => (f[c] * (1 - u) + f[c + 1] * u) * (1 - v) + (f[c + N] * (1 - u) + f[c + N + 1] * u) * v, o = (j * S + i) * 4; out[o] = tr[o + 3]; out[o + 1] = bl(w.lake) * 255; out[o + 2] = bl(w.wood) * 255; out[o + 3] = st[o + 3]; }
      if (feat) gl.deleteTexture(feat); feat = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, feat); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, out); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const t of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, t, gl.CLAMP_TO_EDGE);
      const by = {}; for (const m of w.marks) (by[m.kind] ||= []).push(m.e, w.H(m.e, m.n), -m.n, m.kind === 'boulder' ? 1.2 : 1.12, 1, 1, 1, m.rot / 6.283); for (const kd in World.KINDS) setInst(models[kd], by[kd] || []);
    }
    function markers(stops, fire) { const a = []; stops.forEach(m => { const e = m.e + 3.4 * Math.cos(m.id * 2.1) * (/stones|fold/.test(m.kind) ? .3 : /barn|bothy|cabin|ruin/.test(m.kind) ? 2 : 1.2), n = m.n + 3.4 * Math.sin(m.id * 2.1) * (/stones|fold/.test(m.kind) ? .3 : /barn|bothy|cabin|ruin/.test(m.kind) ? 2 : 1.2); a.push(e, w.H(e, n), -n, 1.5, 1, 1, 1, 0); }); setInst(models.flag, a); setInst(models.fire, fire ? [fire.e, w.H(fire.e, fire.n), -fire.n, 1.5, 1, 1, 1, 0] : []); }
    const hash = (a, b, c) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 2147483647) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
    function scatter(e, n) { // trees, grass and stones only exist near you, always in the same places
      const reach = Math.min(420, M.far * 1.1);
      if (!woodAt || Math.hypot(woodAt[0] - e, woodAt[1] - n) > 30) { woodAt = [e, n]; const a = [], c = 9.5, r = Math.ceil((reach + 30) / c), I = Math.round(e / c), J = Math.round(n / c), leaf = G.leaf.map(rgb);
        for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (i * i + j * j > r * r) continue; const x = I + i, y = J + j, X = (x + .8 * hash(x, y, 1) - .4) * c, Y = (y + .8 * hash(x, y, 2) - .4) * c, q = w.cellAt(X, Y), d = w.wood[q]; const k = hash(x, y, 3); if (w.track[q] || w.stream[q] || w.lake[q]) continue; if (!(d > .5 && k < .88) && !(k < (d > .2 ? .09 : .004))) continue; if (w.marks.some(m => Math.abs(m.e - X) < 11 && Math.abs(m.n - Y) < 11)) continue; const t = leaf[Math.floor(hash(x, y, 4) * leaf.length)], b = .9 + .2 * hash(x, y, 5); a.push(X, w.H(X, Y) - .3, -Y, .8 + .7 * hash(x, y, 6), t[0] * b, t[1] * b, t[2] * b, hash(x, y, 7)); }
        const f = G === GROUND.fells; setInst(models.conifer, f ? a : []); setInst(models.broad, f ? [] : a); }
      if (!tuftAt || Math.hypot(tuftAt[0] - e, tuftAt[1] - n) > 6) { tuftAt = [e, n]; const a = [], b = [], c = 1.5, r = 32, I = Math.round(e / c), J = Math.round(n / c), col = G.tuft.map(rgb);
        for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (i * i + j * j > r * r) continue; const x = I + i, y = J + j, X = (x + hash(x, y, 11)) * c, Y = (y + hash(x, y, 12)) * c, q = w.cellAt(X, Y), k = hash(x, y, 13); if (w.lake[q] || w.track[q] || w.stream[q]) continue; const patch = w.noise(X / 13, Y / 13); if (k < .035) { b.push(X, w.H(X, Y), -Y, .5 + hash(x, y, 14) * 1.1, 1, 1, 1, k * 28); continue; } if (k > .5 + patch * .7) continue; const t = col[Math.floor((patch * .8 + .5 + hash(x, y, 15) * .35) * col.length * .8) % col.length] || col[0], z = .85 + .3 * hash(x, y, 16); a.push(X, w.H(X, Y) - .03, -Y, .75 + .7 * hash(x, y, 17), t[0] * z, t[1] * z, t[2] * z, k); }
        setInst(models.tuft, a); setInst(models.rock, b); }
      return reach;
    }
    const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[i * 4 + j] += b[i * 4 + k] * a[k * 4 + j]; return o; };

    /* cam = { e, n, up (eye height), yaw and pitch in radians } */
    function draw(cam, time) {
      if (!w || gl.isContextLost()) return;
      const dt = time - last; last = time; if (dt < .2) slow = slow * .95 + dt * .05; if (slow > .027 && scale > .55) { scale -= .1; slow = .016; } // ease off on slower phones
      const D = Math.min(devicePixelRatio || 1, 2) * scale, W = Math.round(canvas.clientWidth * D), Hh = Math.round(canvas.clientHeight * D); if (!W || !Hh) return; if (canvas.width !== W || canvas.height !== Hh) { canvas.width = W; canvas.height = Hh; }
      gl.viewport(0, 0, W, Hh); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.clear(gl.DEPTH_BUFFER_BIT);
      const y = w.H(cam.e, cam.n) + cam.up, eye = [cam.e, y, -cam.n], cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), f = [sy * cp, sp, -cy * cp], r = [cy, 0, sy], u = [-sy * sp, cp, cy * sp];
      const as = W / Hh, t = as > 1 ? Math.tan(.52) : Math.tan(.52) / Math.max(as, .62) * .92, tx = t * as, n = .25, F = 6500, pr = new Float32Array([1 / tx, 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, -(F + n) / (F - n), -1, 0, 0, -2 * F * n / (F - n), 0]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const vw = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1]), vp = mul(pr, vw), sl = Math.hypot(...M.dir), sun = M.dir.map(x => x / sl), day = M.torch ? .8 : 1;
      const use = (k, reach) => { const { p, u: U } = P[k]; gl.useProgram(p); const s3 = (n, v) => U[n] && gl.uniform3fv(U[n], v), s1 = (n, v) => U[n] && gl.uniform1f(U[n], v); s3('uEye', eye); s3('uSun', sun); s3('uHaze', rgb(M.haze)); s3('uLow', rgb(M.low)); s3('uTop', rgb(M.top)); s3('uTint', rgb(M.tint)); s3('uFwd', f); if (U.uFog) gl.uniform2f(U.uFog, M.near, M.far); s1('uLit', M.lit); s1('uShade', M.shade); s1('uSnow', M.snow || 0); s1('uTorch', M.torch || 0); s1('uTime', time); if (U.uVP) gl.uniformMatrix4fv(U.uVP, false, vp); return { U, s3, s1 }; };
      let g = use('ground'); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, feat); gl.uniform1i(g.U.uFeat, 0); gl.uniform3fv(g.U.uC, [G.low, G.mid, G.top, G.rock, G.wood, G.path].flatMap(rgb)); gl.uniform2f(g.U.uLoHi, w.lo, w.hi); g.s3('uWater', rgb(G.water));
      for (const c of chunks) { const x0 = c.x * CELL - OFF, y0 = c.y * CELL - OFF, z = CH * CELL, dx = clamp(cam.e, x0, x0 + z) - cam.e, dy = clamp(cam.n, y0, y0 + z) - cam.n; if (Math.hypot(dx, dy) > M.far + 50) continue; // skip what is behind you or lost in the haze
        let out = [1, 1, 1]; for (const e of [x0, x0 + z]) for (const m of [y0, y0 + z]) for (const h of [c.lo, c.hi]) { const v = [e - eye[0], h - eye[1], -m - eye[2]], a = dot(v, f), b = dot(v, r); if (a > 0) out[0] = 0; if (b < a * tx) out[1] = 0; if (b > -a * tx) out[2] = 0; } if (out[0] || out[1] || out[2]) continue;
        gl.uniform2f(g.U.uChunk, c.x, c.y); gl.bindVertexArray(c.vao); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0); }
      const reach = scatter(cam.e, cam.n); g = use('thing');
      const put = (k, R, sway, glow) => { const m = models[k]; if (!m.n) return; g.s1('uReach', R); g.s1('uSway', sway || 0); g.s1('uGlow', glow || 0); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, m.n); };
      put('conifer', reach, .003); put('broad', reach, .003); put('tuft', 46, .12); put('rock', 47); for (const k in World.KINDS) put(k, 9000); put('flag', 9000, .01); put('fire', 9000, .06 , 1);
      g = use('sky'); gl.depthFunc(gl.LEQUAL); gl.uniformMatrix3fv(g.U.uRay, false, [...r.map(x => x * tx), ...u.map(x => x * t), ...f]); g.s3('uSunC', rgb(M.sun)); g.s1('uStars', M.stars || 0); gl.uniform3fv(g.U.uPlough, PLOUGH); g.s1('uCloud', M.cloud); g.s1('uClag', M.far < 300 ? 1 : 0); gl.uniform2f(g.U.uSeed, w.grid0.e * 3.7, w.grid0.n * 1.9); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
      return { fps: 1 / slow, scale };
    }
    return { world, markers, draw, gl };
  }
  return { create, MOODS };
})();
