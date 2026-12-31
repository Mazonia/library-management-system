// Draws a barcode the way a camera would see it: tilted, blurred, unevenly lit and grainy. Used by the tests only.
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], flip = (s) => [...s].map((c) => (c === '1' ? '0' : '1')).join(''), turn = (s) => [...s].reverse().join('');
const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
export const stripes = (code) => `101${[...code.slice(1, 7)].map((d, i) => (FIRST[code[0]][i] === 'L' ? L[d] : turn(flip(L[d])))).join('')}01010${[...code.slice(7)].map((d) => flip(L[d])).join('')}101`;
export const random = (n) => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export function picture(code, { w = 640, h = 480, unit = 3, angle = 0, blur = 0, grain = 0, shade = 0, ink = 40, paper = 220, spread = 0, seed = 1 } = {}) {
  const s = stripes(code), g = new Float32Array(w * h), c = Math.cos(angle), q = Math.sin(angle), r = random(seed), half = 95 * unit / 2, tall = Math.min(h * 0.36, 95 * unit * 0.3), S = 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0; for (let k = 0; k < S; k++) { const dx = x + (k + 0.5) / S - w / 2, dy = y + 0.5 - h / 2, u = dx * c + dy * q, t = -dx * q + dy * c; let dark = 0; if (Math.abs(t) < tall && Math.abs(u) < half) { const p = (u + half) / unit, i = Math.floor(p), f = p - i; dark = s[i] === '1' || (spread && ((s[i - 1] === '1' && f < spread) || (s[i + 1] === '1' && f > 1 - spread))) ? 1 : 0; } else if (Math.abs(t) > tall * 1.35 || Math.abs(u) > half + unit * 9) dark = 0.55; v += dark ? paper + (ink - paper) * dark : paper; }
    g[y * w + x] = v / S * (1 - shade * (x / w));
  }
  for (let pass = 0; pass < 2 && blur; pass++) for (const [n, m, a, b] of [[h, w, w, 1], [w, h, 1, w]]) for (let i = 0; i < n; i++) { const l = Float32Array.from({ length: m }, (_, j) => g[i * a + j * b]); for (let j = 0; j < m; j++) { let sum = 0, k = 0; for (let d = -Math.ceil(blur); d <= Math.ceil(blur); d++) { const e = j + d; if (e < 0 || e >= m) continue; const t = Math.abs(d) <= Math.floor(blur) ? 1 : blur % 1; sum += l[e] * t; k += t; } g[i * a + j * b] = sum / k; } }
  return Uint8Array.from(g, (v) => Math.max(0, Math.min(255, v + (r() - 0.5) * 2 * grain)));
}
