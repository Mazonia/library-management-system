import { createStore, CLASSES, LOAN_DAYS, LIMIT, FEE, FEE_MAX, callNo, byShelf, feeFor } from './store.js';
import { design } from './spine.js';
import { today, add, between, day, short } from './dates.js';
import { COVERS, AUTHORS, OPENINGS } from './facts.js';

document.documentElement.classList.add('js');
const $ = (s, r = document) => r.querySelector(s);
const h = (tag, a = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter((k) => k != null && k !== false)); return e;
};
const store = createStore((() => { try { return window.localStorage; } catch { return { getItem: () => null, setItem() {} }; } })());
const ui = { view: 'shelves', q: '', cls: '', open: null, note: '', noteBad: false, desk: 'loans', bookQ: '' };
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const still = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 860px)');
const say = (t) => { $('#live').textContent = ''; requestAnimationFrame(() => { $('#live').textContent = t; }); };
const cash = (n) => `GHS ${n.toFixed(2)}`, plural = (n, a, b = `${a}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? a : b}`;
const year = (y) => (y < 1000 ? `about ${y}` : String(y)), stampText = (d) => { const [y, m, q] = d.split('-'); return `${+q} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`; };
const sorted = () => [...store.state.books].sort(byShelf);
const matches = () => { const q = plain(ui.q.trim()).split(/\s+/).filter(Boolean); return sorted().filter((b) => (!ui.cls || b.dewey[0] === ui.cls) && q.every((w) => plain(`${b.title} ${b.author} ${callNo(b)} ${b.isbn}`).includes(w))); };

// The picture of a cover, from Open Library. If it does not arrive, the space keeps the colours of the binding.
const coverImg = (b, cls = 'cover') => { const c = COVERS[b.isbn], D = design(b), box = h('span', { class: cls }), i = c && h('img', { alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', width: '180', height: String(Math.round(180 / c[1])), src: `https://covers.openlibrary.org/b/id/${c[0]}-M.jpg`, onerror: (e) => e.target.remove() }); box.style.background = D.cloth; if (i) box.append(i); return box; };
const lived = ([, a, z]) => (!a ? '' : z ? `${a < 1000 ? 'about ' : ''}${a} to ${z}` : `Born ${a}`);
const author = (b) => { const a = AUTHORS[b.author]; return h('div', { class: 'who' }, a?.[0] && h('img', { src: `assets/authors/${a[0]}.webp`, alt: `Portrait of ${b.author}`, width: '256', height: '320' }), h('div', {}, h('p', { class: 'by' }, b.author), a && h('p', { class: 'lived' }, lived(a)), a?.[0] && h('p', { class: 'cred' }, 'Picture: ', h('a', { href: a[6], rel: 'noopener' }, a[3]), `, ${a[4]}, cropped`))); };

/* ---------- the shelf ---------- */
const stageEl = $('#stage'), canvas = $('#stage canvas'), tip = $('#tip'); let stage = null, running = false, last = 0, focusKey = null;
const volumes = () => sorted().flatMap((b) => Array.from({ length: b.copies }, (_, i) => { const l = store.out(b.id, i + 1); return { key: `${b.id}/${i + 1}`, book: b, copy: i + 1, state: !l ? 'in' : l.member === store.state.me ? 'mine' : 'out', due: l ? `Due ${day(l.due)}` : '', late: !!l && l.due < today() }; }));
function syncShelf() { if (stage) { stage.setBooks(volumes(), store.state.books); kick(); } }
function kick() { if (!running && stage) { running = true; last = performance.now(); requestAnimationFrame(loop); } }
function loop(t) { const dt = Math.min(0.05, (t - last) / 1000); last = t; const moving = stage.step(dt, still.matches); const busy = moving || stage.dirty; let more = false; if (busy) { stage.draw(); placeTip(); } else more = stage.refine.more(dt);
  stageEl.parentElement.classList.toggle('near', !stage.atHome()); document.body.classList.toggle('near', !stage.atHome()); if ((busy || more) && document.visibilityState === 'visible') requestAnimationFrame(loop); else running = false; }
function freeSpace() { if (!stage) return; const w = stage.size[0], p = $('#panel'); stage.setFree(0, narrow.matches || p.hidden ? 1 : 1 - (p.offsetWidth + 24) / w); }
function open(key, scroll) {
  const [id, copy] = key.split('/').map(Number), b = store.book(id); if (!b) return; ui.open = { id, copy }; ui.note = ''; focusKey = key; panel(); hideTip();
  if (stage) { freeSpace(); stage.pick(key, store.slip(id, copy).map((l) => stampText(l.due)), [`Class ${callNo(b)}`, `Copy ${copy} of ${b.copies}`]); kick(); }
  if (scroll) scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' }); $('#panel h2').focus({ preventScroll: true }); say(`${b.title} by ${b.author}, taken off the shelf.`);
}
function close(focus = true) { if (!ui.open) return; ui.open = null; $('#panel').hidden = true; $('#intro').hidden = false; if (stage) { stage.putBack(still.matches); kick(); } if (focus) canvas.focus({ preventScroll: true }); }
function openTitle(id) { const free = store.copiesIn(id), mine = store.loansOf(store.state.me).find((l) => l.book === id); if (ui.view !== 'shelves') { location.hash = '#shelves'; route(); } open(`${id}/${mine ? mine.copy : free[0] ?? 1}`, true); }
function showTip(key) { if (key === focusKey && !tip.hidden) return; focusKey = key; const v = stage.order().find((e) => e.key === key); if (!v) return hideTip(); tip.replaceChildren(h('b', {}, v.book.title), h('span', {}, v.state === 'in' ? v.book.author : v.state === 'mine' ? `With you, ${v.due.toLowerCase()}` : `Out, ${v.due.toLowerCase()}`)); tip.hidden = false; stage.hover(key); placeTip(); kick(); }
function hideTip() { tip.hidden = true; if (stage) { stage.hover(null); kick(); } }
function placeTip() { if (tip.hidden || !stage) return; const p = stage.head(focusKey); if (!p) return; const w = tip.offsetWidth, W = stage.size[0]; tip.style.transform = `translate(${Math.round(Math.min(W - w - 8, Math.max(8, p.x - w / 2)))}px,${Math.round(Math.max(64, p.y - tip.offsetHeight - 8))}px)`; }
function wire() {
  let d = null; const pts = new Map(); let pinch = 0;
  canvas.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, e); if (pts.size === 1) d = { x: e.clientX, y: e.clientY, gx: stage.goal.x, gy: stage.goal.y, moved: 0 }; else { d = null; pinch = 0; } });
  canvas.addEventListener('pointermove', (e) => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, e);
    if (pts.size === 2) { const [a, b] = [...pts.values()], q = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) { stage.goal.h *= pinch / q; stage.clampGoal(); kick(); } pinch = q; return; }
    if (d) { const dx = e.clientX - d.x, dy = e.clientY - d.y; d.moved = Math.max(d.moved, Math.hypot(dx, dy)); if (d.moved > 5 && !ui.open) { try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } canvas.classList.add('held'); hideTip(); const m = stage.metresPerPixel(); stage.goal.x = d.gx - dx * m; if (e.pointerType === 'mouse') stage.goal.y = d.gy + dy * m; stage.clampGoal(); kick(); } return; }
    if (e.pointerType !== 'mouse' || ui.open) return; const r = canvas.getBoundingClientRect(), k = stage.hit(e.clientX - r.left, e.clientY - r.top); canvas.classList.toggle('over', !!k); if (k) showTip(k); else hideTip();
  });
  const up = (e) => { pts.delete(e.pointerId); canvas.classList.remove('held'); if (d && d.moved <= 5 && e.type === 'pointerup') { const r = canvas.getBoundingClientRect(), k = stage.hit(e.clientX - r.left, e.clientY - r.top); if (ui.open) { if (k !== 'held') close(); else turnCover(); } else if (k) open(k); } d = null; pinch = 0; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { if (!d && !ui.open) hideTip(); });
  canvas.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); stage.goal.x += e.deltaX * stage.metresPerPixel(); stage.clampGoal(); kick(); } }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const o = stage.order(), i = o.findIndex((v) => v.key === focusKey), to = { ArrowRight: i + 1, ArrowLeft: i < 0 ? 0 : i - 1, Home: 0, End: o.length - 1 }[e.key];
    if (to != null && !ui.open) { e.preventDefault(); const v = o[Math.min(o.length - 1, Math.max(0, to))]; tip.hidden = true; showTip(v.key); stage.fit([v.key], Math.min(stage.goal.h, 0.62)); say(`${v.book.title}, ${v.book.author}. ${v.state === 'in' ? 'On the shelf' : v.due}.`); kick(); }
    if ((e.key === 'Enter' || e.key === ' ') && focusKey && !ui.open) { e.preventDefault(); open(focusKey); }
  });
  $('#zin').addEventListener('click', () => { stage.goal.h /= 1.35; stage.clampGoal(); kick(); }); $('#zout').addEventListener('click', () => { stage.goal.h *= 1.35; stage.clampGoal(); kick(); });
  new ResizeObserver(() => { stage.resize(); freeSpace(); kick(); }).observe(stageEl);
  document.addEventListener('visibilitychange', () => { stage.dirty = true; kick(); });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stageEl.classList.remove('ready'); }); canvas.addEventListener('webglcontextrestored', () => { stageEl.classList.add('ready'); stage.dirty = true; kick(); });
}

/* ---------- one book ---------- */
let busy = false;
function panel() {
  const box = $('#panel'); if (!ui.open) { box.hidden = true; $('#intro').hidden = false; return; }
  const { id } = ui.open, b = store.book(id); if (!b) return close(); const at = box.scrollTop, me = store.me(), mine = store.loansOf(me.id).find((l) => l.book === id), why = store.why(id), free = store.copiesIn(id).length, q = store.queue(id), waiting = q.some((x) => x.member === me.id);
  const acts = [];
  if (mine) { const no = store.canRenew(mine); if (ui.note && !busy) acts.push(h('button', { type: 'button', class: 'btn go', onclick: () => close() }, 'Put it on my pile')); acts.push(h('button', { type: 'button', class: ui.note && !busy ? 'btn' : 'btn go', disabled: busy, onclick: () => bringBack(mine.id) }, 'Bring it back'), h('button', { type: 'button', class: 'btn', disabled: !!no || busy, onclick: () => renew(mine.id) }, 'Renew for two weeks')); }
  else if (!why) acts.push(h('button', { type: 'button', class: 'btn go', disabled: busy, onclick: borrow }, 'Borrow for two weeks'));
  else if (why.code === 'out' || why.code === 'held') acts.push(waiting ? h('button', { type: 'button', class: 'btn', onclick: () => { store.dropHold(id, me.id); note('Your reservation is cancelled.'); } }, 'Cancel my reservation') : h('button', { type: 'button', class: 'btn go', onclick: () => { store.hold(id); note('Reserved. The next copy back is kept for you.'); } }, 'Reserve the next copy'));
  const due = mine ? `With you until ${short(mine.due)}.${mine.due < today() ? ` Late, ${cash(feeFor(mine.due, today()))} so far.` : ''} ${store.canRenew(mine) || ''}` : why ? `${why.text}${why.code === 'out' && !waiting ? ` The first is due ${short(store.nextDue(id))}.` : ''}${waiting ? ' You are in the queue for it.' : ''}` : `Due back ${short(add(today(), LOAN_DAYS))}.`;
  const about = COVERS[b.isbn]?.[6], begin = OPENINGS[b.isbn];
  if (stage) acts.push(h('button', { type: 'button', class: 'btn', disabled: busy, onclick: turnCover }, stage.opened ? 'Close the cover' : 'Look inside'));
  box.replaceChildren(h('button', { type: 'button', class: 'shut', 'aria-label': 'Put the book back', onclick: () => close() }, '×'), h('div', { class: 'title' }, !stage && coverImg(b), h('h2', { tabindex: '-1' }, b.title)), author(b), about && h('p', { class: 'about' }, about),
    h('label', {}, 'Borrowing as', h('select', { disabled: busy, onchange: (e) => { store.setMe(+e.target.value); } }, store.state.members.map((m) => h('option', { value: String(m.id), selected: m.id === me.id }, m.name)))),
    h('p', { class: 'due' }, ui.note || due), h('div', { class: 'acts' }, acts, ui.note && !busy && !mine ? h('button', { type: 'button', class: 'btn', onclick: () => close() }, 'Put it back') : null),
    h('dl', {}, [['Shelf', callNo(b)], ['First published', year(b.year)], ['Pages', b.pages.toLocaleString('en-GB')], ['ISBN', b.isbn], ['Copies', `${free} of ${b.copies} on the shelf`], q.length && ['Waiting', plural(q.length, 'person', 'people')]].filter(Boolean).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
    begin && h('div', { class: 'begin' }, h('h3', {}, 'How it begins'), begin.map((t) => h('p', {}, t))) || '');
  box.hidden = false; $('#intro').hidden = true; box.scrollTop = box.dataset.id === String(id) ? at : 0; box.dataset.id = String(id);
}
function turnCover() { if (!stage || busy) return; stage.openBook(!stage.opened); kick(); panel(); }
const note = (t) => { ui.note = t; panel(); say(t); };
async function borrow() {
  const { id, copy } = ui.open, r = store.lend(id, store.state.me, copy); if (r.error) return note(r.error); busy = true; ui.note = 'Stamping the slip.'; panel(); const at = ui.open;
  if (stage && r.loan.copy === copy) { kick(); const p = stage.stampSlip(stampText(r.loan.due)); kick(); await p; }
  busy = false; if (ui.open === at) note(`Yours until ${short(r.loan.due)}.`);
}
function bringBack(loan) { const r = store.giveBack(loan); if (!r) return; const t = `${r.fee ? `Late, ${cash(r.fee)} to pay at the desk. ` : 'Thank you. '}${r.next ? `It is kept for ${r.next.name}.` : 'It goes back on the shelf.'}`; if (ui.view === 'shelves' && ui.open) note(t); else { say(t); toast(t); } }
async function renew(loan) { if (!store.renew(loan)) return; const l = store.state.loans.find((x) => x.id === loan), t = `Renewed until ${short(l.due)}.`; if (ui.view === 'shelves' && ui.open) { busy = true; ui.note = 'Stamping the slip.'; panel(); if (stage) { const p = stage.stampSlip(stampText(l.due)); kick(); await p; } busy = false; note(t); } else { say(t); toast(t); } }
let toastT = 0; function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, 5000); }

/* ---------- finding ---------- */
function classes() {
  const n = {}; for (const b of store.state.books) n[b.dewey[0]] = (n[b.dewey[0]] || 0) + 1;
  $('#classes').replaceChildren(h('button', { type: 'button', 'aria-pressed': String(!ui.cls), onclick: () => choose('') }, 'All'), ...CLASSES.filter(([d]) => n[d]).sort().map(([d, t]) => h('button', { type: 'button', 'aria-pressed': String(ui.cls === d), onclick: () => choose(d) }, t, h('span', {}, String(n[d])))));
}
function choose(d) { ui.cls = d; classes(); look(); }
function look() { // move the camera to what was asked for, and draw it forward
  list(); if (!stage) return; close(false); hideTip(); const on = !!(ui.q.trim() || ui.cls), ids = new Set(matches().map((b) => b.id)), keys = stage.order().filter((v) => ids.has(v.book.id)).map((v) => v.key);
  stage.find(ui.q.trim() && keys.length ? keys : null); if (on && keys.length) stage.fit(keys, 0.5); else stage.home(); kick();
}
function list() {
  const m = matches(), any = ui.q.trim() || ui.cls; $('#found').textContent = any ? (m.length ? `${plural(m.length, 'title')} found` : 'Nothing found. Try an author, part of a title or a class number.') : `${plural(store.state.books.length, 'title')}, in shelf order`;
  $('#rows').replaceChildren(...m.map((b) => { const free = store.copiesIn(b.id).length, due = store.nextDue(b.id); return h('tr', {}, h('td', { class: 'pic' }, coverImg(b)), h('td', { class: 'call' }, callNo(b)), h('th', { scope: 'row' }, h('button', { type: 'button', class: 'link', onclick: () => openTitle(b.id) }, b.title)), h('td', {}, b.author), h('td', { class: 'num yr' }, year(b.year)), h('td', { class: 'num pg' }, b.pages.toLocaleString('en-GB')), h('td', { class: free ? 'in' : 'gone' }, free ? `${free} of ${b.copies} in` : `Due ${day(due)}`)); }));
}

/* ---------- my loans ---------- */
function loans() {
  const me = store.me(), L = store.loansOf(me.id), t = today(), owed = L.reduce((n, l) => n + feeFor(l.due, t), 0), holds = store.state.holds.filter((x) => x.member === me.id);
  $('#who').replaceChildren(...store.state.members.map((m) => h('option', { value: String(m.id), selected: m.id === me.id }, m.name)));
  $('#my-sum').textContent = `${L.length} of ${LIMIT[me.type]} books out${owed ? `, ${cash(owed)} in late fees so far` : ''}.`;
  $('#my-loans').replaceChildren(...(L.length ? L.map((l) => { const b = store.book(l.book), late = between(l.due, t), left = -late, no = store.canRenew(l); return h('li', {}, coverImg(b), h('div', { class: 'what' }, h('h2', {}, b.title), h('p', {}, b.author), h('p', { class: late > 0 ? 'gone' : 'left' }, late > 0 ? `${plural(late, 'day')} late, ${cash(feeFor(l.due, t))}` : left === 0 ? 'Due today' : `Due ${short(l.due)}, ${plural(left, 'day')} left`)), h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn', disabled: !!no, title: no, onclick: () => renew(l.id) }, l.renewed ? 'Renewed' : 'Renew'), h('button', { type: 'button', class: 'btn', onclick: () => bringBack(l.id) }, 'Bring back'))); }) : [h('li', { class: 'none' }, h('p', {}, 'Nothing out at the moment.'), h('a', { class: 'btn go', href: '#shelves' }, 'Go to the shelves'))]));
  $('#my-holds').replaceChildren(...holds.map((x) => { const b = store.book(x.book), i = store.queue(x.book).findIndex((q) => q.member === me.id), ready = store.copiesIn(x.book).length > i; return h('li', {}, h('span', {}, h('b', {}, b.title), ready ? ' is ready for you.' : i ? `, ${plural(i, 'person', 'people')} ahead of you.` : `, first due back ${short(store.nextDue(x.book))}.`), ready ? h('button', { type: 'button', class: 'btn small', onclick: () => openTitle(x.book) }, 'Fetch it') : h('button', { type: 'button', class: 'btn small', onclick: () => store.dropHold(x.book, me.id) }, 'Cancel')); })); $('#holds-box').hidden = !holds.length;
  const past = store.state.loans.filter((l) => l.member === me.id && l.back).sort((a, b) => (a.back < b.back ? 1 : -1)); $('#past-box').hidden = !past.length;
  $('#my-past').replaceChildren(...past.slice(0, ui.morePast ? 200 : 6).map((l) => { const b = store.book(l.book), fee = feeFor(l.due, l.back); return h('tr', {}, h('th', { scope: 'row' }, h('button', { type: 'button', class: 'link', onclick: () => openTitle(b.id) }, b.title)), h('td', {}, b.author), h('td', {}, short(l.back)), h('td', { class: 'num' }, fee ? cash(fee) : '')); }));
  $('#more-past').hidden = past.length <= 6 || !!ui.morePast; $('#more-past').textContent = `Show all ${past.length}`;
}

/* ---------- desk ---------- */
function desk() {
  const t = today(), O = store.open(), late = O.filter((l) => l.due < t), S = store.state; $('#d-sum').textContent = `${plural(O.length, 'book')} out, ${late.length} late, ${plural(S.holds.length, 'reservation')}.`;
  for (const b of document.querySelectorAll('[data-desk]')) b.setAttribute('aria-pressed', String(b.dataset.desk === ui.desk)); for (const p of document.querySelectorAll('[data-part]')) p.hidden = p.dataset.part !== ui.desk;
  if (ui.desk === 'loans') {
    const keepM = $('#l-member').value; $('#l-member').replaceChildren(...S.members.map((m) => h('option', { value: String(m.id), selected: String(m.id) === keepM }, m.name))); $('#titles').replaceChildren(...sorted().map((b) => h('option', { value: b.title })));
    $('#d-out').replaceChildren(...(O.length ? O.map((l) => { const b = store.book(l.book), fee = feeFor(l.due, t); return h('tr', {}, h('th', { scope: 'row' }, b.title), h('td', {}, store.member(l.member).name), h('td', { class: fee ? 'gone' : '' }, fee ? `${short(l.due)}, late` : short(l.due)), h('td', { class: 'num' }, fee ? cash(fee) : ''), h('td', { class: 'act' }, h('button', { type: 'button', class: 'btn small', onclick: () => bringBack(l.id) }, 'Take back'))); }) : [empty('Every book is in.')]));
    $('#d-holds').replaceChildren(...(S.holds.length ? S.holds.map((x) => { const i = store.queue(x.book).indexOf(x), ready = store.copiesIn(x.book).length > i; return h('tr', {}, h('th', { scope: 'row' }, store.book(x.book).title), h('td', {}, store.member(x.member).name), h('td', { class: ready ? 'in' : '' }, ready ? 'Ready to collect' : `Since ${day(x.on)}`), h('td', { class: 'act' }, ready ? h('button', { type: 'button', class: 'btn small', onclick: () => lend(x.book, x.member) }, 'Lend') : h('button', { type: 'button', class: 'btn small', onclick: () => store.dropHold(x.book, x.member) }, 'Cancel'))); }) : [empty('No reservations.')]));
  }
  if (ui.desk === 'report') report();
  if (ui.desk === 'books') { const q = plain(ui.bookQ.trim()), B = sorted().filter((b) => !q || plain(`${b.title} ${b.author} ${callNo(b)}`).includes(q)); $('#d-books').replaceChildren(...(B.length ? B.map((b) => h('tr', {}, h('td', { class: 'call' }, callNo(b)), h('th', { scope: 'row' }, b.title), h('td', {}, b.author), h('td', {}, h('input', { type: 'number', min: '1', max: '9', value: String(b.copies), 'aria-label': `Copies of ${b.title}`, onchange: (e) => { if (!store.setCopies(b.id, +e.target.value)) { e.target.value = b.copies; toast('Copies run from 1 to 9, and a copy that is out cannot be taken off the list.'); } } })), h('td', { class: 'act' }, h('button', { type: 'button', class: 'btn small', disabled: !!store.out(b.id), title: store.out(b.id) ? 'A copy is out' : null, onclick: (e) => sure(e.target, () => { store.removeBook(b.id); toast(`${b.title} is off the catalogue.`); }) }, 'Remove')))) : [empty('No book matches.')])); }
  if (ui.desk === 'members') $('#d-members').replaceChildren(...S.members.map((m) => { const n = store.loansOf(m.id).length; return h('tr', {}, h('th', { scope: 'row' }, m.name), h('td', {}, m.type), h('td', {}, m.group), h('td', { class: 'num' }, `${n} of ${LIMIT[m.type]}`), h('td', { class: 'act' }, h('button', { type: 'button', class: 'btn small', disabled: n > 0 || S.members.length < 2, title: n ? 'Has books out' : null, onclick: (e) => sure(e.target, () => store.removeMember(m.id)) }, 'Remove'))); }));
}
// What the last twelve months of loans say. Bars share one scale per table and every bar has its number beside it.
function report() {
  const from = add(today(), -365), S = store.state, L = S.loans.filter((l) => l.out >= from), count = new Map(); for (const l of L) count.set(l.book, (count.get(l.book) || 0) + 1);
  const bars = (box, rows) => { const top = Math.max(1, ...rows.map((r) => r[2])); box.replaceChildren(...(rows.length ? rows.map(([a, b, n]) => { const i = h('i'); i.style.width = `${n / top * 100}%`; return h('tr', {}, h('th', { scope: 'row' }, a, b && h('small', {}, b)), h('td', { class: 'bar' }, h('span', {}, i)), h('td', { class: 'num' }, String(n))); }) : [empty('No loans in this period.')])); };
  const byN = (a, b) => b[2] - a[2] || (a[0] < b[0] ? -1 : 1);
  bars($('#r-books'), S.books.filter((b) => count.get(b.id)).map((b) => [b.title, b.author, count.get(b.id)]).sort(byN).slice(0, 10));
  bars($('#r-class'), CLASSES.map(([d, t]) => [t, '', S.books.filter((b) => b.dewey[0] === d).reduce((n, b) => n + (count.get(b.id) || 0), 0), S.books.some((b) => b.dewey[0] === d)]).filter((r) => r[3]).sort(byN));
  const late = L.filter((l) => (l.back || today()) > l.due), idle = sorted().filter((b) => !count.get(b.id)); $('#r-sum').textContent = `${plural(L.length, 'loan')} in the last twelve months. ${L.length ? `${plural(late.length, 'loan')} came back late or ${late.length === 1 ? 'is' : 'are'} late now, ${cash(late.reduce((n, l) => n + feeFor(l.due, l.back || today()), 0))} in fees.` : ''}`;
  $('#r-idle').textContent = idle.length ? `${plural(idle.length, 'title')} not borrowed in that time: ${idle.slice(0, 12).map((b) => b.title).join('; ')}${idle.length > 12 ? '; and others' : ''}.` : 'Every title has been borrowed in that time.';
}
const empty = (t) => h('tr', {}, h('td', { colspan: '6', class: 'none' }, t));
function sure(btn, f) { if (btn.dataset.sure) return f(); btn.dataset.sure = 1; const w = btn.textContent; btn.textContent = 'Press again'; setTimeout(() => { if (btn.isConnected) { delete btn.dataset.sure; btn.textContent = w; } }, 3000); }
function lend(book, member) { const r = store.lend(book, member), t = r.error || `${store.book(book).title} lent to ${store.member(member).name}, due ${short(r.loan.due)}.`; toast(t); say(t); return !r.error; }

/* ---------- pages ---------- */
function route() {
  const v = location.hash.replace(/^#\/?/, ''); ui.view = ['loans', 'desk'].includes(v) ? v : 'shelves'; if (ui.view !== 'shelves' && ui.open) { ui.open = null; if (stage) stage.putBack(true); }
  for (const s of document.querySelectorAll('[data-view]')) s.hidden = s.dataset.view !== ui.view; for (const a of document.querySelectorAll('[data-nav]')) a.toggleAttribute('aria-current', a.dataset.nav === ui.view); document.body.dataset.page = ui.view; $('#search').hidden = ui.view !== 'shelves';
  scrollTo(0, 0); refresh();
}
function refresh() {
  const n = store.loansOf(store.state.me).length; $('#nav-n').textContent = n ? String(n) : ''; $('#nav-n').hidden = !n; syncShelf();
  if (ui.view === 'shelves') { classes(); list(); panel(); const c = store.state.books.reduce((k, b) => k + b.copies, 0); $('#count').textContent = `${plural(store.state.books.length, 'title')}, ${plural(c, 'copy', 'copies')}.`; } if (ui.view === 'loans') loans(); if (ui.view === 'desk') desk();
}
store.subscribe(refresh);
let typing = 0; $('#q').addEventListener('input', (e) => { ui.q = e.target.value.slice(0, 80); clearTimeout(typing); typing = setTimeout(look, 180); });
$('#search').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(typing); look(); const m = matches(); if (m.length === 1) openTitle(m[0].id); else if (m.length) say(`${m.length} titles found.`); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.open && !busy) close(); });
$('#who').addEventListener('change', (e) => store.setMe(+e.target.value));
for (const b of document.querySelectorAll('[data-desk]')) b.addEventListener('click', () => { ui.desk = b.dataset.desk; desk(); });
$('#lend').addEventListener('submit', (e) => { e.preventDefault(); const t = plain($('#l-book').value.trim()), b = t && (store.state.books.find((x) => plain(x.title) === t || x.isbn === t.replace(/[\s-]/g, '')) || sorted().find((x) => plain(x.title).includes(t))); if (!b) return toast('No book has that title or ISBN.'); if (lend(b.id, +$('#l-member').value)) $('#l-book').value = ''; });
$('#more-past').addEventListener('click', () => { ui.morePast = true; loans(); });
$('#book-q').addEventListener('input', (e) => { ui.bookQ = e.target.value.slice(0, 80); desk(); });
$('#add-book').addEventListener('submit', (e) => { e.preventDefault(); const f = new FormData(e.target), r = store.addBook(Object.fromEntries(f)), m = $('#book-note'); m.textContent = r.error || `${r.book.title} is on the shelf at ${callNo(r.book)}.`; m.className = r.error ? 'gone' : 'in'; say(m.textContent); if (!r.error) e.target.reset(); });
$('#add-member').addEventListener('submit', (e) => { e.preventDefault(); const m = store.addMember(Object.fromEntries(new FormData(e.target))); toast(m ? `${m.name} added.` : 'Enter a name of at least two letters.'); if (m) e.target.reset(); });
$('#reset').addEventListener('click', (e) => sure(e.target, () => { store.reset(); toast('The sample library is back as it was.'); }));
addEventListener('hashchange', route); route();
for (const e of document.querySelectorAll('[data-fee]')) e.textContent = `${cash(FEE)} a day, up to ${cash(FEE_MAX)}`;

(async () => {
  try {
    if (navigator.connection?.saveData) throw new Error('saving data');
    await Promise.all(['700 40px "Archivo Condensed"', '500 40px "Archivo Condensed"'].map((f) => document.fonts.load(f))).catch(() => {});
    const { createStage } = await import('./scene.js'); stage = await createStage(canvas, { base: 'assets/', small: Math.min(innerWidth, innerHeight) < 700 }); window.__stage = stage; stage.changed = () => { stage.dirty = true; kick(); }; const tick = () => { stage.setTime(new Date()); kick(); }; stage.setTime(new Date()); setInterval(tick, 20000);
    stage.setBooks(volumes(), store.state.books); stage.resize(); await stage.refine.ready().catch(() => {}); wire(); stage.step(0, true); stage.draw(); stageEl.classList.add('ready'); kick();
  } catch (e) { stage = null; stageEl.classList.add('flat'); console.info('Showing a still picture instead of the 3D shelf.', e && e.message); }
  dispatchEvent(new Event('stage:ready'));
})();
