import test from 'node:test'; import assert from 'node:assert/strict';
import { createStore, clean, seed, feeFor, isbnOk, checkBook, callNo, LIMIT } from '../src/store.js';
import { BOOKS } from '../src/books.js'; import { today, add } from '../src/dates.js';
const mem = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };
test('every catalogue entry is valid', () => { for (const [title, author, year, dewey, pages, isbn, copies] of BOOKS) assert.equal(checkBook({ title, author, year, dewey, pages, isbn, copies }).error, undefined, title); });
test('late fees start the day after and stop at the ceiling', () => { assert.equal(feeFor('2026-03-10', '2026-03-10'), 0); assert.equal(feeFor('2026-03-10', '2026-03-13'), 1.5); assert.equal(feeFor('2026-03-10', '2027-03-10'), 20); assert.equal(feeFor('2026-03-10', '2026-03-01'), 0); });
test('lending uses up copies, then stops', () => { const s = createStore(mem()), b = s.state.books.find((x) => x.title === 'Animal Farm'); assert.ok(s.lend(b.id, 5).loan); assert.match(s.lend(b.id, 5).error, /already/); assert.ok(s.lend(b.id, 3).loan); assert.match(s.lend(b.id, 1).error, /out/); });
test('a returned copy waits for the first person in the queue', () => { const s = createStore(mem()), b = s.state.books.find((x) => x.title === 'Born a Crime'); s.giveBack(s.out(b.id, 1).id); assert.equal(s.why(b.id, 1).code, 'held'); assert.ok(s.lend(b.id, 5).loan); assert.equal(s.queue(b.id).length, 0); });
test('overdue members and full members cannot borrow', () => { const s = createStore(mem()); assert.equal(s.why(1 + BOOKS.findIndex((b) => b[0] === 'Night'), 2).code, 'late'); let n = s.loansOf(1).length; for (const b of s.state.books) { if (n >= LIMIT.Student) break; if (!s.why(b.id, 1)) { s.lend(b.id, 1); n++; } } const free = s.state.books.find((b) => s.copiesIn(b.id).length && !s.loansOf(1).some((l) => l.book === b.id) && !s.queue(b.id).length); assert.equal(s.why(free.id, 1).code, 'limit'); });
test('renewal is once, on time and only when nobody waits', () => { const s = createStore(mem()), l = s.loansOf(1)[0]; const d = l.due; assert.ok(s.renew(l.id)); assert.equal(l.due, add(d, 14)); assert.equal(s.renew(l.id), false); assert.equal(s.renew(s.loansOf(2)[0].id), false); });
test('ISBN check digits', () => { assert.ok(isbnOk('978-0-14-102338-0')); assert.ok(isbnOk('080442957X')); assert.equal(isbnOk('9780141023381'), false); });
test('hostile storage is trimmed or refused', () => {
  assert.equal(clean(null), null); assert.equal(clean({ v: 2, books: 'x' }), null); const x = JSON.parse(JSON.stringify(seed()));
  x.books[0].title = '<img src=x>'.repeat(40); x.books.push({ id: 5 }); x.loans.push({ id: 9999, book: 77777, copy: 1 }); x.members[0].type = 'root'; x.me = '1; drop'; const c = clean(x);
  assert.equal(c.books[0].title.length, 140); assert.equal(c.books.length, 74); assert.equal(c.members[0].type, 'Student'); assert.equal(c.me, 1); assert.ok(!c.loans.some((l) => l.book === 77777));
});
test('call numbers', () => { assert.equal(callNo({ dewey: '823.914', author: "Ngugi wa Thiong'o" }), '823.914 NGU'); assert.equal(callNo({ dewey: '843.914', author: 'Mariama Bâ' }), '843.914 BA'); });
test('a book on loan cannot be removed', () => { const s = createStore(mem()); const l = s.open()[0]; assert.equal(s.removeBook(l.book), false); assert.equal(today().length, 10); });
