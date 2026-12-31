// Asks Open Library what book an ISBN belongs to. What comes back is somebody else's text: every value is cut to size and checked before it reaches a form.
const text = (x, n) => (typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[\u02bc\u2019]/g, "'").replace(/\s+/g, ' ').trim().slice(0, n) : '');
const whole = (x, a, b) => (Number.isInteger(x) && x >= a && x <= b ? x : null), list = (x) => (Array.isArray(x) ? x.slice(0, 60) : []);

// Libraries class the same book differently. This takes the three digits most of them agree on, then the number that most of the longer ones begin with.
export function pickClass(given) {
  const all = [...new Set(list(given).map((x) => String(x).replace(/[/'\s]/g, '').match(/^\d{3}(\.\d{1,4})?/)?.[0]).filter(Boolean))]; if (!all.length) return '';
  const count = {}; for (const d of all) count[d.slice(0, 3)] = (count[d.slice(0, 3)] || 0) + 1; const top = Object.keys(count).sort((a, b) => count[b] - count[a] || all.findIndex((d) => d.startsWith(a)) - all.findIndex((d) => d.startsWith(b)))[0];
  const near = all.filter((d) => d.startsWith(top) && d.includes('.')), score = (d) => near.filter((e) => e.startsWith(d)).length; return near.sort((a, b) => score(b) - score(a) || a.length - b.length)[0] || top;
}
export function shape(work, edition, isbn, now = new Date().getFullYear()) {
  const w = list(work?.docs)[0] || {}, e = (edition && typeof edition === 'object' && edition[`ISBN:${isbn}`]) || {}, title = text(e.title, 140) || text(w.title, 140); if (!title) return null;
  let names = list(e.authors).map((a) => text(a?.name, 60)).filter(Boolean); if (!names.length) names = list(w.author_name).map((a) => text(a, 60)).filter(Boolean); let author = ''; for (const n of names.slice(0, 3)) if (`${author}, ${n}`.length <= 90) author = author ? `${author}, ${n}` : n;
  const printed = +(/\b(1[4-9]|20)\d\d\b/.exec(text(e.publish_date, 40))?.[0] || 0), own = list(e.classifications?.dewey_decimal_class), cover = +(/\/b\/id\/(\d{1,9})-/.exec(text(e.cover?.medium, 120))?.[1] || 0);
  return { title, author, year: whole(w.first_publish_year, 1, now + 1) ?? whole(printed, 1, now + 1), pages: whole(e.number_of_pages, 8, 3000) ?? whole(w.number_of_pages_median, 8, 3000), dewey: pickClass(own.length ? own : w.ddc), cover: whole(cover, 1, 1e9) ?? whole(w.cover_i, 1, 1e9) };
}
// The book, or null when Open Library does not know it. Throws when it cannot be reached.
export async function lookup(isbn, get = fetch) {
  if (!/^(\d{13}|\d{9}[\dX])$/.test(isbn)) return null;
  const ask = async (path) => { const r = await get(`https://openlibrary.org${path}`, { signal: AbortSignal.timeout(9000), referrerPolicy: 'no-referrer', credentials: 'omit' }); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
  const [work, edition] = await Promise.allSettled([ask(`/search.json?isbn=${isbn}&fields=title,author_name,first_publish_year,ddc,number_of_pages_median,cover_i&limit=1`), ask(`/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`)]);
  const found = shape(work.value, edition.value, isbn); if (!found && (work.reason || edition.reason)) throw new Error('Open Library could not be reached.'); return found;
}
