/* node tests/icon.js : draws the app icons (a contoured hill with a control ring), using nothing but Node */
const zlib = require('zlib'), fs = require('fs'), path = require('path');
const hill = (x, y) => { const a = Math.exp(-(((x - .56) / .30) ** 2 + ((y - .44) / .24) ** 2)), b = .72 * Math.exp(-(((x - .26) / .17) ** 2 + ((y - .72) / .19) ** 2)); return a + b + .05 * Math.sin(x * 9 + y * 4) + .04 * Math.sin(y * 11 - x * 3); };
const crc = b => { let c, n = -1; for (const x of b) { c = (n ^ x) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; n = n >>> 8 ^ c; } return (n ^ -1) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4), c = Buffer.alloc(4), b = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
for (const S of [192, 512]) {
  const Q = 3, out = Buffer.alloc((S * 3 + 1) * S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const s = [0, 0, 0];
    for (let b = 0; b < Q; b++) for (let a = 0; a < Q; a++) { const x = (i + (a + .5) / Q) / S, y = (j + (b + .5) / Q) / S, h = hill(x, y), e = .001, g = Math.hypot(hill(x + e, y) - h, hill(x, y + e) - h) / e || 1e-6, step = .125, t = h / step, d = Math.abs(t - Math.round(t)) * step / g, major = Math.round(t) % 3 === 0;
      let c = h > .82 ? [240, 214, 178] : h > .45 ? [222, 232, 196] : [251, 252, 248]; if (d < (major ? .0105 : .006) && Math.round(t) > 0) c = [201, 121, 58];
      const R = Math.hypot(x - .5, y - .5); if (Math.abs(R - .235) < .033) c = [180, 16, 122]; if (R < .04) c = [34, 48, 43]; for (let k = 0; k < 3; k++) s[k] += c[k]; }
    const o = j * (S * 3 + 1) + 1 + i * 3; for (let k = 0; k < 3; k++) out[o + k] = s[k] / (Q * Q); }
  const H = Buffer.alloc(13); H.writeUInt32BE(S, 0); H.writeUInt32BE(S, 4); H[8] = 8; H[9] = 2;
  fs.writeFileSync(path.join(__dirname, '../icons/icon-' + S + '.png'), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', H), chunk('IDAT', zlib.deflateSync(out, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
