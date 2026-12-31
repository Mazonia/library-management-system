// Scanning for the PHP app's admin: fills the add form from a barcode, and finds the loan of a book held up at the loans page. The build writes this to js/scan.js.
import { CLASSES, isbnOk } from './store.js';
import { lookup } from './isbn.js';
import { LIVE, createScanner, readFile } from './scan.js';

const $ = (s, r = document) => r.querySelector(s), tidy = (s) => s.replace(/[\s-]/g, '').toUpperCase();
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const note = (bad, ...kids) => { const p = $('#scan-note'); p.className = bad ? 'gone' : 'hint'; p.replaceChildren(...kids); };

function wire(use, main) {
  const ways = $('.scan-ways'), rest = $('#pic'), idle = () => { ways.hidden = false; if (rest) rest.hidden = false; };
  const s = createScanner($('#cam'), { found: (c) => { idle(); use(c); }, closed: (why) => { idle(); if (why) note(true, why); } });
  const file = make('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', onchange: async () => { const f = file.files[0]; file.value = ''; if (!f) return; note(false, 'Reading the picture.'); try { use(await readFile(f)); } catch (e) { note(true, e.message); } } }); if (!LIVE) file.capture = 'environment';
  if (LIVE) ways.append(make('button', { type: 'button', className: `btn${main ? ' go' : ''}`, textContent: 'Scan the barcode', onclick: () => { ways.hidden = true; if (rest) rest.hidden = true; s.start(); } }));
  ways.append(make('label', { className: `btn file${LIVE || !main ? '' : ' go'}` }, LIVE ? 'Use a picture' : 'Take a picture', file)); idle();
}

const add = $('#add-book');
if (add) {
  const F = add.elements, about = $('#pic p'), look = $('#look-up'); let asked = 0;
  const picture = (id) => { $('#pic img')?.remove(); about.hidden = !!id; if (id) $('#pic').prepend(make('img', { alt: 'Front cover', referrerPolicy: 'no-referrer', onerror: () => picture(0), src: `https://covers.openlibrary.org/b/id/${id}-L.jpg?default=false` })); };
  const find = async (typed) => {
    const code = tidy(typed), mine = ++asked; F.isbn.value = code; picture(0); if (!isbnOk(code)) return note(true, 'That ISBN does not add up. Check the digits.'); note(false, 'Looking it up.');
    const have = await fetch(`../api/books.php?q=${code}`).then((r) => r.json()).then((j) => j.data.find((b) => tidy(String(b.ISBN)) === code), () => null); if (mine !== asked) return;
    if (have) return note(false, `${have.Title} is in the catalogue already. `, make('a', { href: `edit_book.php?id=${+have.BookID}`, textContent: 'Change the number of copies' }));
    let b; try { b = await lookup(code); } catch { if (mine === asked) note(true, 'The lookup did not answer. Check the connection, or fill in the rest by hand.'); return; } if (mine !== asked) return;
    if (!b) { note(true, 'Open Library does not know this ISBN. Fill in the rest by hand.'); F.title.focus(); return; }
    F.title.value = b.title; F.author.value = b.author; F.publication_year.value = b.year ?? ''; F.genre.value = CLASSES.find(([d]) => d === b.dewey[0])?.[1] ?? ''; if (b.cover) picture(b.cover);
    const gaps = [['author', 'author'], ['genre', 'subject'], ['publication_year', 'year']].filter(([k]) => !F[k].value); note(false, gaps.length ? `Found. Fill in the ${gaps.map((g) => g[1]).join(' and the ')}, which Open Library does not give.` : 'Found. Check it, then add it.'); (gaps.length ? F[gaps[0][0]] : F.add_book).focus({ preventScroll: true });
  };
  look.hidden = false; look.addEventListener('click', () => find(F.isbn.value)); wire(find, true); $('.add-scan').hidden = false;
  F.isbn.addEventListener('input', () => { const c = tidy(F.isbn.value); if (c.length === 13 && isbnOk(c)) find(c); });
  F.isbn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!F.title.value) find(F.isbn.value); } }); // hand-held scanners end with Enter
}
const lend = $('#lend');
if (lend) wire((code) => {
  lend.elements.isbn.value = code; const title = [...document.querySelectorAll('#books option')].find((o) => o.value === code)?.textContent, out = [...document.querySelectorAll('[data-isbn]')].filter((r) => r.dataset.isbn === code);
  if (!title) return note(true, `No book in the catalogue has the ISBN ${code}. `, make('a', { href: 'add_book.php', textContent: 'Add it' }));
  note(false, `${title}.`, ...out.map((r) => make('button', { type: 'button', className: 'btn', textContent: `Bring back from ${$('td', r).textContent}`, onclick: () => $('[name=return]', r).click() })));
}, false);
