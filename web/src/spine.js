import { callNo, surname } from './store.js';
import { COVERS } from './facts.js';

const GAIN = { 9780435900434: 1.55, 9780670065707: 1.2, 9780007789955: 1.18, 9780007174485: 1.2 }; // covers that were scanned too dark

// Library buckram, the foil that suits it, and how each title is bound. The same title always looks the same.
const CLOTH = [['#5b2026', '#dcc48e'], ['#223150', '#e3dcc8'], ['#1f3f33', '#dcc48e'], ['#4b3527', '#dcc48e'], ['#53595d', '#efeadd'], ['#8f7034', '#221a12'], ['#7c2a22', '#efe6d0'], ['#30566f', '#efeadd'], ['#26272a', '#d9c08a'], ['#9a8462', '#2a2018'], ['#255c5c', '#efe6d0'], ['#51435a', '#e6dfd0'], ['#3d4b2c', '#e6dcb8'], ['#a4532c', '#f3e8d2']];
const PANEL = ['#1d1d1f', '#5b1a1f', '#1c3a30', '#1f2c49'];
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ (h >>> 15)) >>> 0; };
export function design(b) {
  const q = hash(b.title + b.isbn), r = (n, k) => ((q >>> k) % 997) / 997 * n, c = b.dewey[0], [cloth, foil] = CLOTH[q % CLOTH.length];
  const tall = c === '7' ? 244 : c === '8' ? 192 + r(20, 5) : b.pages > 900 ? 240 : 204 + r(30, 5);
  const c5 = COVERS[b.isbn] || (b.cover && [b.cover[0], b.cover[1], 0, b.cover[2], b.cover[3], b.cover[3]]); if (c5) { const [id, ar, big, bg, ink, second] = c5; return { cloth: bg, foil: ink, h: tall, d: tall * Math.min(0.84, Math.max(0.58, ar)), t: Math.min(78, 6 + b.pages * 0.064), style: second === ink ? 2 : [2, 4, 2, 5][(q >>> 7) % 4], panel: second, tone: 1, age: 0, real: [id, ar, big, GAIN[b.isbn] || 0] }; }
  return { cloth, foil, h: tall, d: tall * (0.64 + r(0.05, 9)), t: Math.min(78, 6 + b.pages * 0.064), style: (q >>> 7) % 4, panel: PANEL[(q >>> 11) % 4], tone: 0.92 + r(0.16, 3), age: r(1, 12) };
}
const F = (w, s) => `${w} ${s}px "Archivo Condensed", "Arial Narrow", sans-serif`;
const wide = (g, t, w, s) => { g.font = F(w, s); return g.measureText(t).width; };

// Letters for one spine on a w x h box in pixels; k is pixels per millimetre. Top of the box is the head of the book.
export function drawSpine(g, x, y, w, h, b, D, k, ground) {
  g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  if (ground) {
    g.fillStyle = D.cloth; g.fillRect(0, 0, w, h);
    const s = g.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(0,0,0,.42)'); s.addColorStop(0.16, 'rgba(0,0,0,.05)'); s.addColorStop(0.36, 'rgba(255,255,255,.13)'); s.addColorStop(0.7, 'rgba(0,0,0,.04)'); s.addColorStop(1, 'rgba(0,0,0,.46)');
    g.fillStyle = s; g.fillRect(0, 0, w, h);
  }
  const lab = 27 * k, foot = 11 * k, head = 11 * k, end = h - foot - lab - 7 * k; // letters run from head to end
  g.fillStyle = D.foil;
  if (D.style === 0) for (const yy of [6, 7.6]) { g.fillRect(0, yy * k, w, 0.5 * k); g.fillRect(0, h - yy * k, w, 0.5 * k); }
  if (D.style === 3) { g.fillRect(0, 5.5 * k, w, 1.1 * k); g.fillRect(0, h - 6.5 * k, w, 1.1 * k); }
  if (D.style === 4) { g.fillStyle = D.panel; g.fillRect(0, h - foot - lab - 5.5 * k, w, h); g.fillStyle = D.foil; }
  if (D.style === 5) { g.fillStyle = D.panel; g.fillRect(0, 0, w, 6 * k); g.fillStyle = D.foil; }
  const author = surname(b.author), full = end - head;
  let size = Math.min(w * 0.6, 11.5 * k), lines = [b.title];
  const len = (s) => Math.max(...lines.map((t) => wide(g, t, 700, s))) + 5 * k + wide(g, author, 500, s * 0.78);
  let fit = Math.min(1, full / len(size));
  if (fit < 0.74 && w > 15 * k && /\s/.test(b.title)) {
    const words = b.title.split(' '); let best = null;
    for (let i = 1; i < words.length; i++) { const p = [words.slice(0, i).join(' '), words.slice(i).join(' ')], m = Math.max(...p.map((t) => wide(g, t, 700, 100))); if (!best || m < best.m) best = { p, m }; }
    const two = Math.min(w * 0.36, 11 * k); lines = best.p; const f2 = Math.min(1, full / len(two)); if (two * f2 > size * fit) { size = two; fit = f2; } else lines = [b.title];
  }
  size *= fit;
  const run = Math.max(...lines.map((t) => wide(g, t, 700, size)));
  if (D.style === 1) { g.fillStyle = D.panel; g.fillRect(0, head - 3 * k, w, run + 6 * k); g.fillStyle = D.panel === D.cloth ? D.foil : '#d2bd8b'; g.fillRect(0, head - 3 * k, w, 0.6 * k); g.fillRect(0, head + run + 2.4 * k, w, 0.6 * k); }
  g.save(); g.translate(w / 2, 0); g.rotate(Math.PI / 2); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  const cap = 0.35, lead = size * 1.02;
  g.font = F(700, size); g.font = F(D.style === 1 ? 620 : 700, size); lines.forEach((t, i) => g.fillText(t, head, size * cap + (i - (lines.length - 1) / 2) * lead));
  g.fillStyle = D.foil; g.font = F(D.real ? 600 : 500, size * 0.78); g.textAlign = 'right'; g.fillText(author, end, size * 0.78 * cap); g.restore();
  // class label
  const [num, let3] = callNo(b).split(' '), parts = num.includes('.') ? [num.slice(0, 3), num.slice(3), let3] : [num, let3], lw = Math.min(w - 1.2 * k, 25 * k), lx = (w - lw) / 2, ly = h - foot - lab;
  g.fillStyle = '#f1eee3'; g.beginPath(); g.roundRect(lx, ly, lw, lab, 1 * k); g.fill();
  const ls = Math.min(7.6 * k, lw * 0.9 / Math.max(...parts.map((t) => wide(g, t, 700, 1)))); g.font = F(700, ls); g.fillStyle = '#26241f'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  parts.forEach((t, i) => g.fillText(t, w / 2, ly + lab / 2 + ls * 0.36 + (i - (parts.length - 1) / 2) * Math.min(ls * 1.08, 8.4 * k)));
  g.restore();
}
// A book lying flat, spine to the viewer, for lists. Returns a canvas sized in CSS pixels at k pixels per millimetre.
export function flatSpine(b, k = 1.5) {
  const D = design(b), q = Math.min(3, Math.max(2, devicePixelRatio || 1)), c = document.createElement('canvas'), L = D.h * k, T = Math.max(D.t * k, 17);
  c.width = Math.round(L * q); c.height = Math.round(T * q); c.style.width = `${L}px`; c.style.height = `${T}px`; const g = c.getContext('2d');
  g.translate(0, c.height); g.rotate(-Math.PI / 2); drawSpine(g, 0, 0, c.height, c.width, b, D, k * q, true); return c;
}

// The date slip pasted inside the book.
const INK = ['#8c2a2a', '#2f3a7a', '#5a2f78', '#23262b'];
export function drawSlip(g, W, H, k, rows, title) {
  g.fillStyle = '#f3efe2'; g.fillRect(0, 0, W, H); g.fillStyle = '#4c463b'; g.textAlign = 'center'; g.font = F(700, 6.2 * k); g.fillText('Date due', W / 2, 9 * k);
  g.font = F(500, 3 * k); g.fillText('Bring this book back on or before the last date stamped', W / 2, 13.6 * k, W * 0.94);
  g.strokeStyle = '#a49b86'; g.lineWidth = 0.22 * k; const top = 17 * k, n = 11, step = (H - top - 4 * k) / n;
  g.beginPath(); for (let i = 0; i <= n; i++) { g.moveTo(3 * k, top + i * step); g.lineTo(W - 3 * k, top + i * step); } g.moveTo(W / 2, top); g.lineTo(W / 2, top + n * step); g.stroke();
  rows.slice(-2 * n).forEach((t, i) => stampAt(g, W, H, k, i, t));
}
export const slot = (W, H, k, i) => { const n = 11, top = 17 * k, step = (H - top - 4 * k) / n; return [W * (i < n ? 0.26 : 0.74), top + ((i % n) + 0.5) * step]; };
export function stampAt(g, W, H, k, i, text, fresh) {
  const [x, y] = slot(W, H, k, i), q = hash(text + i), r = (n) => ((q >>> n) % 101) / 101 - 0.5; g.save(); g.translate(x + r(3) * 5 * k, y + r(6) * 1.4 * k); g.rotate(r(9) * 0.13);
  g.globalAlpha = fresh ? 0.97 : 0.72 + r(12) * 0.3; g.fillStyle = fresh ? '#a3241f' : INK[q % 4]; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = F(700, 6.1 * k); g.letterSpacing = `${0.35 * k}px`; g.fillText(text.toUpperCase(), 0, 0.3 * k);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(243,239,226,.5)'; for (let j = 0; j < 46; j++) { const a = ((q >>> (j % 17)) * (j + 7)) % 1000 / 1000, b = ((q >>> (j % 13)) * (j + 31)) % 997 / 997; g.beginPath(); g.arc((a - 0.5) * 27 * k, (b - 0.5) * 6 * k, (0.12 + a * 0.22) * k, 0, 7); g.fill(); }
  g.restore();
}
