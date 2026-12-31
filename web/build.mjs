// node build.mjs : writes ../index.html, ../assets/app.js, ../assets/app.css and, for the PHP app, ../js/scan.js
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir, unlink } from 'node:fs/promises';
import { BOOKS } from './src/books.js';
import { callNo, byShelf } from './src/store.js';
import { COVERS } from './src/facts.js';

const out = '../assets/';
for (const f of await readdir(out)) if (/^(app|chunk|scene)-?.*\.js$/.test(f)) await unlink(out + f);
await build({ entryPoints: ['src/app.js'], bundle: true, minify: true, splitting: true, format: 'esm', target: 'es2022', outdir: out, chunkNames: 'chunk-[hash]', legalComments: 'none' });
await build({ entryPoints: ['src/app.css'], bundle: true, minify: true, outdir: out, external: ['fonts/*'] });
await build({ entryPoints: { scan: 'src/php-scan.js' }, bundle: true, minify: true, format: 'iife', target: 'es2022', outdir: '../js', legalComments: 'none', banner: { js: '// Built from web/src/php-scan.js. Change it there.' } });
const boot = (await readFile('src/boot.html', 'utf8')).trim(), sha = (t) => `'sha256-${createHash('sha256').update(t).digest('base64')}'`;
const inline = [...boot.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => sha(m[1]));
const styles = [...boot.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => sha(m[1]));
const csp = ["default-src 'none'", `script-src 'self' 'wasm-unsafe-eval' ${inline.join(' ')}`, `style-src 'self' ${styles.join(' ')}`, "img-src 'self' data: blob: https://covers.openlibrary.org https://archive.org https://*.archive.org", "font-src 'self'", "connect-src 'self' data: blob: https://openlibrary.org", "worker-src 'self' blob:", "base-uri 'none'", "form-action 'self'"].join('; ');
const v = createHash('sha256').update(await readFile(out + 'app.js')).update(await readFile(out + 'app.css')).digest('hex').slice(0, 10);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const books = BOOKS.map(([title, author, year, dewey, pages, isbn, copies]) => ({ title, author, year, dewey, pages, isbn, copies })).sort(byShelf);
const rows = books.map((b) => `<tr><td class="pic"><span class="cover">${COVERS[b.isbn] ? `<img alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="180" height="${Math.round(180 / COVERS[b.isbn][1])}" src="https://covers.openlibrary.org/b/id/${COVERS[b.isbn][0]}-M.jpg">` : ''}</span></td><td class="call">${esc(callNo(b))}</td><th scope="row">${esc(b.title)}</th><td>${esc(b.author)}</td><td class="num yr">${b.year < 1000 ? 'about ' : ''}${b.year}</td><td class="num pg">${b.pages.toLocaleString('en-GB')}</td><td>${b.copies}</td></tr>`).join('');
const count = `${books.length} titles, ${books.reduce((n, b) => n + b.copies, 0)} copies.`;
let page = await readFile('src/page.html', 'utf8');
for (const [k, t] of Object.entries({ csp, boot, v, rows, count })) page = page.replaceAll(`{{${k}}}`, () => t);
await writeFile('../index.html', page);
console.log('built', v, (await readdir(out)).filter((f) => /\.(js|css)$/.test(f)).join(' '));
