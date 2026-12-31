// Reads the barcode on the back of a book (EAN-13, which begins 978 or 979) out of a grey picture. Nothing is sent anywhere.

// Widths of the four stripes of each digit, light first. Digits in the right half use the same widths, dark first.
const ODD = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'].map((s) => [...s].map(Number)), EVEN = ODD.map((w) => [...w].reverse());
const FIRST = ['OOOOOO', 'OOEOEE', 'OOEEOE', 'OOEEEO', 'OEOOEE', 'OEEOOE', 'OEEEOO', 'OEOEOE', 'OEOEEO', 'OEEOEO'];
export const checkDigit = (d) => (10 - [...d.slice(0, 12)].reduce((n, c, i) => n + c * (i % 2 ? 3 : 1), 0) % 10) % 10;

// Where a line of brightness crosses from dark to light and back, to a fraction of a pixel. The line is compared with the middle of its own surroundings, so a shadow over half the code does no harm.
function edges(row, n, reach) {
  const lo = new Float32Array(n), hi = new Float32Array(n), out = []; let top = 0, low = 255; for (let i = 0; i < n; i++) { top = Math.max(top, row[i]); low = Math.min(low, row[i]); }
  if (top - low < 24) return out;
  slide(row, n, reach, lo, (a, b) => a <= b); slide(row, n, reach, hi, (a, b) => a >= b);
  let dark = null, prev = 0; const floor = (top - low) * 0.18;
  for (let i = 0; i < n; i++) {
    const gap = hi[i] - lo[i], v = row[i] - (hi[i] + lo[i]) / 2; if (gap < floor) { prev = Math.max(1, v); if (dark === true) out.push({ x: i, dark: false }); if (dark !== false) dark = false; continue; }
    const slack = gap * 0.06, now = v < -slack ? true : v > slack ? false : dark;
    if (dark !== null && now !== dark) { let j = i; while (j > 0 && (row[j - 1] - (hi[j - 1] + lo[j - 1]) / 2 < 0) === now && i - j < 6) j--; const a = j > 0 ? row[j - 1] - (hi[j - 1] + lo[j - 1]) / 2 : prev, b = row[j] - (hi[j] + lo[j]) / 2, f = a === b ? 0 : Math.min(1, Math.max(0, a / (a - b))); out.push({ x: j - 1 + f, dark: now }); }
    dark = now; prev = v;
  }
  return out;
}
// Smallest or largest value within reach of each place on the line.
function slide(row, n, reach, out, keep) { const q = new Int32Array(n); let a = 0, b = 0; for (let i = 0; i < n + reach; i++) { if (i < n) { while (b > a && keep(row[i], row[q[b - 1]])) b--; q[b++] = i; } const at = i - reach; if (at >= 0) { while (q[a] < at - reach) a++; out[at] = row[q[a]]; } } }

function digit(w, at, dark, m, spread, sets) { // the best digit for four stripes, or null when nothing fits well
  const v = [0, 1, 2, 3].map((i) => w[at + i] + ((i % 2 === 0) === dark ? -spread : spread)), sum = v[0] + v[1] + v[2] + v[3]; if (Math.abs(sum - 7 * m) > 1.6 * m) return null;
  let best = null, err = 9, next = 9; for (const [name, set] of sets) for (let d = 0; d < 10; d++) { let e = 0; for (let i = 0; i < 4; i++) { const q = v[i] * 7 / sum - set[d][i]; e += q * q; } if (e < err) { next = err; err = e; best = { d, name }; } else if (e < next) next = e; }
  return err < 0.9 && next - err > 0.12 ? { ...best, err } : null;
}
function decode(e) {
  const w = []; for (let i = 0; i + 1 < e.length; i++) w.push(e[i + 1].x - e[i].x);
  for (let s = 0; s + 59 <= w.length; s++) {
    if (!e[s].dark) continue; const long = e[s + 59].x - e[s].x, m = long / 95; if (m < 0.8) continue;
    const a = w[s] + w[s + 1] + w[s + 2], z = w[s + 56] + w[s + 57] + w[s + 58], c = w[s + 27] + w[s + 28] + w[s + 29] + w[s + 30] + w[s + 31]; if (Math.abs(a - 3 * m) > 1.3 * m || Math.abs(z - 3 * m) > 1.3 * m || Math.abs(c - 5 * m) > 1.7 * m) continue;
    const bars = (w[s] + w[s + 2] + w[s + 28] + w[s + 30] + w[s + 56] + w[s + 58]) / 6, gaps = (w[s + 1] + w[s + 27] + w[s + 29] + w[s + 31] + w[s + 57]) / 5, spread = Math.max(-0.5 * m, Math.min(0.5 * m, (bars - gaps) / 2));
    let code = '', side = '', err = 0; for (let i = 0; i < 12; i++) { const right = i > 5, d = digit(w, s + 3 + i * 4 + (right ? 5 : 0), right, m, spread, right ? [['R', ODD]] : [['O', ODD], ['E', EVEN]]); if (!d) { code = ''; break; } code += d.d; if (!right) side += d.name; err += d.err; }
    if (!code) continue; const first = FIRST.indexOf(side); if (first < 0 || err > 5) continue; const all = first + code; if (/^97[89]/.test(all) && checkDigit(all) === +all[12]) return all;
  }
  return null;
}
// Undoes some of the blur of a camera that cannot focus this close.
function sharpen(row, n, r, out) { let sum = 0, k = 0; for (let i = 0; i < Math.min(r, n); i++) { sum += row[i]; k++; } for (let i = 0; i < n; i++) { if (i + r < n) { sum += row[i + r]; k++; } if (i - r - 1 >= 0) { sum -= row[i - r - 1]; k--; } out[i] = row[i] + 3 * (row[i] - sum / k); } return out; }
// One line of brightness, read forwards and backwards.
export function readLine(row, n = row.length) {
  const sharp = new Float32Array(n); for (const blur of [0, 2, 4]) for (const part of blur ? [40] : [14, 40]) {
    const e = edges(blur ? sharpen(row, n, blur, sharp) : row, n, Math.max(6, Math.round(n / part))); if (e.length < 60) continue; const a = decode(e); if (a) return a;
    const b = decode(e.map((q) => ({ x: n - q.x, dark: !q.dark })).reverse()); if (b) return b;
  } return null;
}

// Looks along lines across the whole picture, level first, then tilted, then on its side. `quick` keeps to what one camera frame has time for, either 'level' or 'side'.
export function readPicture(grey, w, h, quick = '') {
  const count = new Map(), tilts = quick ? [0, 0.14, -0.14, 0.34, -0.34] : [0, 0.09, -0.09, 0.18, -0.18, 0.3, -0.3, 0.45, -0.45, 0.65, -0.65, 0.9, -0.9];
  for (const onSide of quick ? [quick === 'side'] : [false, true]) {
    const W = onSide ? h : w, H = onSide ? w : h, step = Math.max(2, Math.round(H / (quick ? 24 : 80))), row = new Float32Array(W), px = onSide ? w : 1, py = onSide ? 1 : w;
    for (const tilt of tilts) for (let k = 0, y0 = H >> 1; k * step < H * (1 + Math.abs(tilt)); k++) {
      const y = y0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * step; let n = 0;
      for (let x = 0; x < W; x++) { const q = Math.round(y + (x - W / 2) * tilt); if (q < 1 || q >= H - 1) { row[x] = 255; continue; } const i = q * py + x * px; row[x] = (grey[i - py] + 2 * grey[i] + grey[i + py]) / 4; n++; }
      if (n < W * 0.25) continue; const code = readLine(row, W); if (code) { const c = (count.get(code) || 0) + 1; if (c > 1) return code; count.set(code, c); }
    }
  }
  return null;
}
export function greyOf(data, w, h) { const g = new Uint8Array(w * h); for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8; return g; }
