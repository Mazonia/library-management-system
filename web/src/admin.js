// The librarian's side: loans, books, members and the report. A book is added from its barcode.
import { CLASSES, LIMIT, callNo, feeFor, isbnOk } from './store.js';
import { today, add, day, short } from './dates.js';
import { lookup } from './isbn.js';
import { LIVE, createScanner, readFile } from './scan.js';

const PARTS = ['loans', 'books', 'add', 'members', 'report'];
// The shape of a cover and two colours for the binding: that of its left edge, and one that can be read on it.
const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const measure = (id) => new Promise((ok) => {
  const i = new Image(), end = setTimeout(() => ok(null), 9000); i.crossOrigin = 'anonymous'; i.referrerPolicy = 'no-referrer'; i.onerror = () => { clearTimeout(end); ok(null); };
  i.onload = () => { clearTimeout(end); const ar = i.naturalWidth / i.naturalHeight; if (i.naturalWidth < 60 || ar < 0.5 || ar > 1.05) return ok(null); try { const c = document.createElement('canvas'); c.width = 40; c.height = 60; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 40, 60); const d = g.getImageData(1, 4, 5, 52).data, px = [0, 1, 2].map((k) => Array.from({ length: 260 }, (_, n) => d[n * 4 + k]).sort((a, b) => a - b)[130]); ok([id, +ar.toFixed(3), hex(px), px[0] * 0.3 + px[1] * 0.59 + px[2] * 0.11 > 140 ? '#1c1b19' : '#f6f3ea']); } catch { ok(null); } };
  i.src = `https://covers.openlibrary.org/b/id/${id}-L.jpg?default=false`;
});

export function createAdmin({ $, h, store, plain, sorted, cash, plural, bringBack, openTitle, toast, say }) {
  let part = 'loans', shown = null, bookQ = '', cover = null, coming = null, asked = 0, held = null;
  const F = $('#add-book').elements, tidy = (s) => s.replace(/[\s-]/g, '').toUpperCase(), empty = (t) => h('tr', {}, h('td', { colspan: '6', class: 'none' }, t));
  const note = (box, bad, ...kids) => { const p = $(box); p.className = bad ? 'gone' : ''; p.replaceChildren(...kids.filter(Boolean)); };
  const scanners = {};

  /* ---------- pages ---------- */
  function go(p) {
    const next = p === null ? null : PARTS.includes(p) ? p : 'loans'; if (next !== shown) for (const s of Object.values(scanners)) s.stop(); if (next === 'add' && shown !== 'add') blank(); shown = next; if (!next) return; part = next;
    for (const a of document.querySelectorAll('[data-menu]')) a.toggleAttribute('aria-current', a.dataset.menu === (part === 'add' ? 'books' : part)); for (const e of document.querySelectorAll('[data-part]')) e.hidden = e.dataset.part !== part;
  }
  function draw() { ({ loans, books, members, report, add: () => $('#classes-used').replaceChildren(...[...new Map(sorted().map((b) => [b.dewey, b.title]))].map(([d, t]) => h('option', { value: d }, `as ${t}`))) })[part](); }
  function sure(btn, f) { if (btn.dataset.sure) return f(); btn.dataset.sure = 1; const w = btn.textContent; btn.textContent = 'Press again'; setTimeout(() => { if (btn.isConnected) { delete btn.dataset.sure; btn.textContent = w; } }, 3000); }

  function loans() {
    const t = today(), O = store.open(), late = O.filter((l) => l.due < t), S = store.state; $('#d-sum').textContent = `${plural(O.length, 'book')} out, ${late.length} late, ${plural(S.holds.length, 'reservation')}.`;
    const keep = $('#l-member').value; $('#l-member').replaceChildren(...S.members.map((m) => h('option', { value: String(m.id), selected: String(m.id) === keep }, m.name))); $('#titles').replaceChildren(...sorted().map((b) => h('option', { value: b.title })));
    $('#d-out').replaceChildren(...(O.length ? O.map((l) => { const b = store.book(l.book), fee = feeFor(l.due, t); return h('tr', {}, h('th', { scope: 'row' }, b.title), h('td', {}, store.member(l.member).name), h('td', { class: fee ? 'gone' : '' }, fee ? `${short(l.due)}, late` : short(l.due)), h('td', { class: 'num' }, fee ? cash(fee) : ''), h('td', { class: 'act' }, h('button', { type: 'button', class: 'btn small', onclick: () => bringBack(l.id) }, 'Take back'))); }) : [empty('Every book is in.')]));
    $('#d-holds').replaceChildren(...(S.holds.length ? S.holds.map((x) => { const i = store.queue(x.book).indexOf(x), ready = store.copiesIn(x.book).length > i; return h('tr', {}, h('th', { scope: 'row' }, store.book(x.book).title), h('td', {}, store.member(x.member).name), h('td', { class: ready ? 'in' : '' }, ready ? 'Ready to collect' : `Since ${day(x.on)}`), h('td', { class: 'act' }, ready ? h('button', { type: 'button', class: 'btn small', onclick: () => lend(x.book, x.member) }, 'Lend') : h('button', { type: 'button', class: 'btn small', onclick: () => store.dropHold(x.book, x.member) }, 'Cancel'))); }) : [empty('No reservations.')]));
  }
  function books() {
    const q = plain(bookQ.trim()), B = sorted().filter((b) => !q || plain(`${b.title} ${b.author} ${callNo(b)} ${b.isbn}`).includes(q)), S = store.state.books; $('#b-sum').textContent = `${plural(S.length, 'title')}, ${plural(S.reduce((n, b) => n + b.copies, 0), 'copy', 'copies')}.`;
    $('#d-books').replaceChildren(...(B.length ? B.map((b) => h('tr', {}, h('td', { class: 'call' }, callNo(b)), h('th', { scope: 'row' }, b.title), h('td', {}, b.author), h('td', {}, h('input', { type: 'number', min: '1', max: '9', value: String(b.copies), 'aria-label': `Copies of ${b.title}`, onchange: (e) => { if (!store.setCopies(b.id, +e.target.value)) { e.target.value = b.copies; toast('Copies run from 1 to 9, and a copy that is out cannot be taken off the list.'); } } })), h('td', { class: 'act' }, h('button', { type: 'button', class: 'btn small', disabled: !!store.out(b.id), title: store.out(b.id) ? 'A copy is out' : null, onclick: (e) => sure(e.target, () => { store.removeBook(b.id); toast(`${b.title} is off the catalogue.`); }) }, 'Remove')))) : [empty('No book matches.')]));
  }
  function members() {
    const M = store.state.members, count = (t) => M.filter((m) => m.type === t).length; $('#m-sum').textContent = `${plural(count('Student'), 'student')}, ${count('Staff')} staff.`;
    $('#d-members').replaceChildren(...M.map((m) => { const n = store.loansOf(m.id).length; return h('tr', {}, h('th', { scope: 'row' }, m.name), h('td', {}, m.type), h('td', {}, m.group), h('td', { class: 'num' }, `${n} of ${LIMIT[m.type]}`), h('td', { class: 'act' }, h('button', { type: 'button', class: 'btn small', disabled: n > 0 || M.length < 2, title: n ? 'Has books out' : null, onclick: (e) => sure(e.target, () => store.removeMember(m.id)) }, 'Remove'))); }));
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

  /* ---------- lending ---------- */
  function lend(book, member) { const r = store.lend(book, member), t = r.error || `${store.book(book).title} lent to ${store.member(member).name}, due ${short(r.loan.due)}.`; toast(t); say(t); return !r.error; }
  // A book held up at the loans page: ready to lend, or to take back. The scanned one is remembered, since a library can have two editions of one title.
  function scanned(code) {
    const b = store.state.books.find((x) => x.isbn === code); if (!b) return note('#l-note', true, `No book in the catalogue has the ISBN ${code}. `, h('a', { href: '#admin/add', onclick: () => setTimeout(() => find(code), 60) }, 'Add it')); $('#l-book').value = b.title; held = b.id; const out = store.open().filter((l) => l.book === b.id);
    note('#l-note', false, `${b.title}, ${store.copiesIn(b.id).length} of ${b.copies} in.`, out.length && h('span', { class: 'back-in' }, out.map((l) => h('button', { type: 'button', class: 'btn small', onclick: () => { bringBack(l.id); note('#l-note'); $('#l-book').value = ''; held = null; } }, `Take back from ${store.member(l.member).name}`))));
  }
  $('#lend').addEventListener('submit', (e) => { e.preventDefault(); const t = plain($('#l-book').value.trim()), b = t && ((held && store.book(held)) || store.state.books.find((x) => plain(x.title) === t || x.isbn === tidy(t)) || sorted().find((x) => plain(x.title).includes(t))); if (!b) return toast('No book has that title or ISBN.'); if (lend(b.id, +$('#l-member').value)) { $('#l-book').value = ''; held = null; note('#l-note'); } });
  $('#l-book').addEventListener('input', () => { held = null; note('#l-note'); });

  /* ---------- adding a book ---------- */
  const about = $('#b-pic').querySelector('p'), ways = $('#b-pic').querySelector('.scan-ways');
  function picture(src) { $('#b-pic').replaceChildren(src ? h('img', { src, alt: 'Front cover', crossorigin: 'anonymous', referrerpolicy: 'no-referrer', onerror: () => picture() }) : about, ways); }
  function blank() { asked++; cover = coming = null; $('#add-book').reset(); picture(); note('#book-note', false, 'The 10 or 13 digits under the stripes.'); }
  async function find(typed) {
    const code = tidy(typed), mine = ++asked; F.isbn.value = code; cover = coming = null; picture(); if (!isbnOk(code)) return note('#book-note', true, 'That ISBN does not add up. Check the digits.');
    const have = store.state.books.find((b) => b.isbn === code); if (have) return note('#book-note', false, `${have.title} is in the catalogue already, with ${plural(have.copies, 'copy', 'copies')}. `, have.copies < 9 && h('button', { type: 'button', class: 'btn small', onclick: () => { if (store.setCopies(have.id, have.copies + 1)) { blank(); note('#book-note', false, `${have.title} now has ${store.book(have.id).copies} copies.`); } } }, 'Add one more copy'));
    note('#book-note', false, 'Looking it up.'); let b; try { b = await lookup(code); } catch { if (mine === asked) note('#book-note', true, 'The lookup did not answer. Check the connection, or fill in the rest by hand.'); return; } if (mine !== asked) return;
    if (!b) { note('#book-note', true, 'Open Library does not know this ISBN. Fill in the rest by hand.'); F.title.focus(); return; }
    for (const k of ['title', 'author', 'year', 'pages', 'dewey']) F[k].value = b[k] ?? ''; const gaps = [['author', 'author'], ['dewey', 'class number'], ['year', 'year'], ['pages', 'number of pages']].filter(([k]) => !b[k]);
    note('#book-note', false, gaps.length ? `Found. Fill in the ${gaps.map((g) => g[1]).join(' and the ')}, which Open Library does not give.` : 'Found. Check it, then put it on the shelf.'); (gaps.length ? F[gaps[0][0]] : $('#add-book .go')).focus({ preventScroll: true });
    if (b.cover) { const m = await (coming = measure(b.cover)); if (mine === asked && m) { cover = m; picture(`https://covers.openlibrary.org/b/id/${m[0]}-L.jpg?default=false`); } }
  }
  $('#b-find').addEventListener('click', () => find(F.isbn.value));
  F.isbn.addEventListener('input', () => { const c = tidy(F.isbn.value); if (c.length === 13 && isbnOk(c)) find(c); });
  F.isbn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!F.title.value) find(F.isbn.value); } }); // hand-held scanners end with Enter
  $('#add-book').addEventListener('submit', (e) => {
    e.preventDefault(); const late = !cover && coming, r = store.addBook({ ...Object.fromEntries(new FormData(e.target)), cover }); if (r.error) { note('#book-note', true, r.error); return; } late && late.then((m) => m && store.setCover(r.book.id, m)); blank();
    note('#book-note', false, `${r.book.title} is on the shelf at ${callNo(r.book)}. `, h('button', { type: 'button', class: 'btn small', onclick: () => openTitle(r.book.id) }, 'See it there')); $('#add-book').scrollIntoView({ block: 'nearest' });
  });

  // A camera button where the page may use the camera, and always a way to use a picture.
  for (const box of document.querySelectorAll('[data-scan]')) {
    const k = box.dataset.scan, told = k === 'l' ? '#l-note' : '#book-note', use = k === 'l' ? scanned : find, idle = () => { box.hidden = false; if (k === 'b') $('#b-pic').hidden = false; };
    const s = scanners[k] = createScanner($(`#${k}-cam`), { found: (c) => { idle(); use(c); }, closed: (why) => { idle(); note(told, !!why, why); } }), stop = s.stop; s.stop = () => { stop(); idle(); };
    const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', capture: LIVE ? null : 'environment', onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; note(told, false, 'Reading the picture.'); try { use(await readFile(f)); } catch (x) { note(told, true, x.message); } } });
    box.append(...(LIVE ? [h('button', { type: 'button', class: `btn${k === 'b' ? ' go' : ''}`, onclick: () => { if (k === 'l') note(told); box.hidden = true; if (k === 'b') $('#b-pic').hidden = true; s.start(); } }, 'Scan the barcode')] : []), h('label', { class: `btn file${LIVE || k === 'l' ? '' : ' go'}` }, LIVE ? 'Use a picture' : 'Take a picture', file));
  }

  $('#book-q').addEventListener('input', (e) => { bookQ = e.target.value.slice(0, 80); books(); });
  $('#add-member').addEventListener('submit', (e) => { e.preventDefault(); const m = store.addMember(Object.fromEntries(new FormData(e.target))); toast(m ? `${m.name} added.` : 'Enter a name of at least two letters.'); if (m) e.target.reset(); });
  $('#reset').addEventListener('click', (e) => sure(e.target, () => { store.reset(); toast('The sample library is back as it was.'); }));
  return { go, draw };
}
