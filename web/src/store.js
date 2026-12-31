import { BOOKS } from './books.js';
import { today, add, between, isDate } from './dates.js';

// House rules. The PHP app in this repository uses the same ones.
export const LOAN_DAYS = 14, FEE = 0.5, FEE_MAX = 20, LIMIT = { Student: 5, Staff: 10 };
export const CLASSES = [['0', 'Computing and general'], ['1', 'Philosophy and psychology'], ['3', 'Social sciences'], ['5', 'Science'], ['6', 'Technology and medicine'], ['7', 'Arts'], ['8', 'Literature'], ['9', 'History and biography'], ['2', 'Religion'], ['4', 'Language']];
const KEY = 'bibliotheca.v2', CAP = { books: 160, members: 60, loans: 600 };

// Names that libraries file under something other than the last word.
const FILED = { "Ngugi wa Thiong'o": 'Ngugi', 'Gabriel García Márquez': 'García Márquez' };
export const surname = (a) => FILED[a] || a.replace(/,.*$/, '').trim().split(/\s+/).pop();
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const callNo = (b) => `${b.dewey} ${plain(surname(b.author)).replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase()}`;
export const byShelf = (a, b) => { const x = callNo(a), y = callNo(b); return x < y ? -1 : x > y ? 1 : plain(a.title) < plain(b.title) ? -1 : 1; };
export const feeFor = (due, back) => Math.min(FEE_MAX, Math.max(0, between(due, back)) * FEE);

// Small repeatable generator so that every visitor starts from the same sample library.
const rng = (n) => () => { n |= 0; n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function seed(t = today()) {
  const books = BOOKS.map(([title, author, year, dewey, pages, isbn, copies], i) => ({ id: i + 1, title, author, year, dewey, pages, isbn, copies }));
  const members = [
    { id: 1, name: 'Akosua Owusu', type: 'Student', group: 'Form 3 Science' }, { id: 2, name: 'Kwabena Ofori', type: 'Student', group: 'Form 2 Arts' },
    { id: 3, name: 'Efua Sarpong', type: 'Staff', group: 'English department' }, { id: 4, name: 'Yaw Boakye', type: 'Student', group: 'Form 1 Business' },
    { id: 5, name: 'Adjoa Mensah', type: 'Staff', group: 'Physics department' },
  ];
  const at = (title) => books.find((b) => b.title === title).id;
  const loans = []; let id = 1; const loan = (title, copy, member, out, back = null) => loans.push({ id: id++, book: at(title), copy, member, out: add(t, out), due: add(t, out + LOAN_DAYS), back: back === null ? null : add(t, back), renewed: false });
  // finished loans fill the date slips
  const r = rng(41);
  for (const b of books) for (let c = 1; c <= b.copies; c++) { let d = -20 - Math.floor(r() * 40); const n = 1 + Math.floor(r() * 7); const rows = []; for (let k = 0; k < n; k++) { const o = d - LOAN_DAYS, len = 5 + Math.floor(r() * 12); rows.unshift([b.title, c, 1 + Math.floor(r() * 5), o, o + len]); d = o - 3 - Math.floor(r() * 50); } rows.forEach((x) => loan(...x)); }
  loan('Things Fall Apart', 1, 1, -9); loan('A Brief History of Time', 1, 1, -13);
  loan('1984', 1, 2, -17); loan('Homegoing', 1, 2, -4); loan('Dune', 2, 4, -20); loan('Half of a Yellow Sun', 1, 3, -6); loan('Pedagogy of the Oppressed', 1, 3, -11); loan('The Elegant Universe', 1, 5, -2); loan('Clean Code', 1, 4, -1);
  loan('Born a Crime', 1, 3, -8); loan('Born a Crime', 2, 2, -3);
  return { v: 2, me: 1, next: { book: books.length + 1, member: 6, loan: id }, books, members, loans, holds: [{ book: at('Born a Crime'), member: 5, on: add(t, -2) }] };
}

/* ---------- storage is outside our control: accept only what fits the shape ---------- */
const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
const text = (x, n) => (typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '');
export const isbnOk = (s) => {
  const d = String(s).replace(/[\s-]/g, '');
  if (/^\d{13}$/.test(d)) return [...d].reduce((n, c, i) => n + c * (i % 2 ? 3 : 1), 0) % 10 === 0;
  if (/^\d{9}[\dXx]$/.test(d)) return [...d].reduce((n, c, i) => n + (c === 'X' || c === 'x' ? 10 : +c) * (10 - i), 0) % 11 === 0;
  return false;
};
export function checkBook(x) {
  const b = { title: text(x.title, 140), author: text(x.author, 90), year: +x.year, dewey: text(String(x.dewey ?? ''), 8), pages: +x.pages, isbn: String(x.isbn ?? '').replace(/[\s-]/g, '').slice(0, 13), copies: +x.copies };
  if (!b.title) return { error: 'Enter a title.' }; if (!b.author || !/[A-Za-z]/.test(plain(b.author))) return { error: 'Enter an author.' };
  if (!int(b.year, 1, new Date().getFullYear() + 1)) return { error: 'Enter the year it was first published.' };
  if (!/^\d{3}(\.\d{1,4})?$/.test(b.dewey)) return { error: 'A class number has three digits, such as 823 or 823.914.' };
  if (!int(b.pages, 8, 3000)) return { error: 'Pages must be from 8 to 3,000.' }; if (!isbnOk(b.isbn)) return { error: 'That ISBN does not add up. Check the digits.' };
  if (!int(b.copies, 1, 9)) return { error: 'Copies must be from 1 to 9.' };
  const c = x.cover; if (Array.isArray(c) && int(c[0], 1, 1e9) && c[1] >= 0.5 && c[1] <= 1.05 && [c[2], c[3]].every((k) => /^#[0-9a-f]{6}$/.test(k))) b.cover = [c[0], +c[1], c[2], c[3]]; // Open Library's number for the cover, its shape, and the colours of the binding
  return { book: b };
}
export function clean(s) {
  if (!s || typeof s !== 'object' || s.v !== 2 || !['books', 'members', 'loans', 'holds'].every((k) => Array.isArray(s[k])) || typeof s.next !== 'object' || !s.next) return null;
  const seenB = new Set(), seenM = new Set(), books = [], members = [], loans = [], holds = [];
  for (const x of s.books.slice(0, CAP.books)) { if (!x || !int(x.id, 1, 1e6) || seenB.has(x.id)) continue; const { book } = checkBook(x); if (book) { seenB.add(x.id); books.push({ id: x.id, ...book }); } }
  for (const x of s.members.slice(0, CAP.members)) { if (!x || !int(x.id, 1, 1e6) || seenM.has(x.id)) continue; const name = text(x.name, 60); if (name.length < 2) continue; seenM.add(x.id); members.push({ id: x.id, name, type: x.type === 'Staff' ? 'Staff' : 'Student', group: text(x.group, 40) }); }
  const out = new Set();
  for (const x of s.loans.slice(-CAP.loans)) {
    const b = x && books.find((q) => q.id === x.book); if (!b || !int(x.id, 1, 1e7) || !int(x.copy, 1, b.copies) || !isDate(x.out) || !isDate(x.due) || !(x.back === null || isDate(x.back))) continue;
    if (x.back === null) { const k = `${x.book}/${x.copy}`; if (out.has(k) || !seenM.has(x.member)) continue; out.add(k); }
    loans.push({ id: x.id, book: x.book, copy: x.copy, member: int(x.member, 1, 1e6) ? x.member : 0, out: x.out, due: x.due, back: x.back, renewed: x.renewed === true });
  }
  for (const x of s.holds.slice(0, 200)) if (x && seenB.has(x.book) && seenM.has(x.member) && isDate(x.on) && !holds.some((h) => h.book === x.book && h.member === x.member)) holds.push({ book: x.book, member: x.member, on: x.on });
  if (!books.length || !members.length) return null;
  const top = (a) => a.reduce((n, x) => Math.max(n, x.id), 0) + 1;
  return { v: 2, me: seenM.has(s.me) ? s.me : members[0].id, next: { book: top(books), member: top(members), loan: top(loans) }, books, members, loans, holds };
}

export function createStore(storage) {
  let s = null; try { s = clean(JSON.parse(storage.getItem(KEY))); } catch { /* unreadable: start again */ }
  if (!s) s = seed();
  const subs = new Set(), save = () => { try { storage.setItem(KEY, JSON.stringify(s)); } catch { /* storage is off: keep going in memory */ } subs.forEach((f) => f()); };
  const api = {
    get state() { return s; }, subscribe: (f) => subs.add(f),
    book: (id) => s.books.find((b) => b.id === id), member: (id) => s.members.find((m) => m.id === id), me: () => api.member(s.me), setMe(id) { if (api.member(id)) { s.me = id; save(); } },
    out: (book, copy) => s.loans.find((l) => l.book === book && l.back === null && (copy == null || l.copy === copy)) || null,
    loansOf: (member) => s.loans.filter((l) => l.member === member && l.back === null).sort((a, b) => (a.due < b.due ? -1 : 1)),
    open: () => s.loans.filter((l) => l.back === null).sort((a, b) => (a.due < b.due ? -1 : 1)),
    slip: (book, copy) => s.loans.filter((l) => l.book === book && l.copy === copy).sort((a, b) => a.id - b.id),
    copiesIn(id) { const b = api.book(id), r = []; for (let c = 1; c <= b.copies; c++) if (!api.out(id, c)) r.push(c); return r; },
    queue: (id) => s.holds.filter((h) => h.book === id), nextDue: (id) => s.loans.filter((l) => l.book === id && l.back === null).map((l) => l.due).sort()[0] || null,
    // Why a member cannot take a book now, or null when they can.
    why(id, member = s.me) {
      const m = api.member(member), mine = api.loansOf(member), t = today();
      if (mine.some((l) => l.book === id)) return { code: 'have', text: `${m.name} already has this book.` };
      const free = api.copiesIn(id).length, q = api.queue(id), ahead = q.findIndex((h) => h.member === member), before = ahead < 0 ? q.length : ahead;
      if (!free) return { code: 'out', text: 'Every copy is out.' };
      if (free <= before) return { code: 'held', text: `The copy on the shelf is held for ${api.member(q[0].member).name}.` };
      if (mine.some((l) => l.due < t)) return { code: 'late', text: `${m.name} has a book overdue. It has to come back first.` };
      if (mine.length >= LIMIT[m.type]) return { code: 'limit', text: `${m.name} has ${mine.length} books out, which is the limit for ${m.type === 'Staff' ? 'staff' : 'students'}.` };
      return null;
    },
    lend(id, member = s.me, copy = null) {
      const no = api.why(id, member); if (no) return { error: no.text };
      const free = api.copiesIn(id), c = free.includes(copy) ? copy : free[0], l = { id: s.next.loan++, book: id, copy: c, member, out: today(), due: add(today(), LOAN_DAYS), back: null, renewed: false };
      s.loans.push(l); s.holds = s.holds.filter((h) => !(h.book === id && h.member === member)); save(); return { loan: l };
    },
    giveBack(loan) { const l = s.loans.find((x) => x.id === loan && x.back === null); if (!l) return null; l.back = today(); const fee = feeFor(l.due, l.back), next = api.queue(l.book)[0]; save(); return { fee, next: next ? api.member(next.member) : null }; },
    canRenew(l) { return l.renewed ? 'Renewed once already.' : l.due < today() ? 'Overdue books cannot be renewed.' : api.queue(l.book).length ? 'Someone is waiting for it.' : null; },
    renew(loan) { const l = s.loans.find((x) => x.id === loan && x.back === null); if (!l || api.canRenew(l)) return false; l.due = add(l.due, LOAN_DAYS); l.renewed = true; save(); return true; },
    hold(id, member = s.me) { const no = api.why(id, member); if (!no || no.code === 'have' || s.holds.some((h) => h.book === id && h.member === member)) return false; s.holds.push({ book: id, member, on: today() }); save(); return true; },
    dropHold(id, member) { s.holds = s.holds.filter((h) => !(h.book === id && h.member === member)); save(); },
    addBook(x) {
      const r = checkBook(x); if (r.error) return r; if (s.books.some((b) => b.isbn === r.book.isbn)) return { error: 'A book with that ISBN is already in the catalogue.' };
      if (s.books.length >= CAP.books) return { error: 'The sample library is full.' }; const b = { id: s.next.book++, ...r.book }; s.books.push(b); save(); return { book: b };
    },
    setCover(id, cover) { const b = api.book(id), c = b && checkBook({ ...b, cover }).book?.cover; if (!c) return false; b.cover = c; save(); return true; },
    setCopies(id, n) { const b = api.book(id); if (!b || !int(n, 1, 9)) return false; if (s.loans.some((l) => l.book === id && l.back === null && l.copy > n)) return false; b.copies = n; save(); return true; },
    removeBook(id) { if (api.out(id)) return false; s.books = s.books.filter((b) => b.id !== id); s.loans = s.loans.filter((l) => l.book !== id); s.holds = s.holds.filter((h) => h.book !== id); if (!s.books.length) s = seed(); save(); return true; },
    addMember(x) { const name = text(x.name, 60); if (name.length < 2 || s.members.length >= CAP.members) return null; const m = { id: s.next.member++, name, type: x.type === 'Staff' ? 'Staff' : 'Student', group: text(x.group, 40) }; s.members.push(m); save(); return m; },
    removeMember(id) { if (s.members.length < 2 || api.loansOf(id).length) return false; s.members = s.members.filter((m) => m.id !== id); s.holds = s.holds.filter((h) => h.member !== id); if (s.me === id) s.me = s.members[0].id; save(); return true; },
    reset() { s = seed(); save(); },
  };
  return api;
}
