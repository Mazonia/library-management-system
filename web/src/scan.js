// The camera panel that reads a book's barcode. The demo and the PHP app both use it. Pictures are read here in the browser and then dropped.
import { readPicture, greyOf } from './barcode.js';

export const LIVE = !!navigator.mediaDevices?.getUserMedia; // browsers give a page the camera over HTTPS or on the same computer only
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const rest = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const pixels = (c, source, sx, sy, sw, sh, w, h) => { c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(source, sx, sy, sw, sh, 0, 0, w, h); return greyOf(g.getImageData(0, 0, w, h).data, w, h); };

export async function readFile(file) {
  let im; try { if (file.size > 4e7) throw 0; im = await createImageBitmap(file); } catch { throw new Error('That picture could not be opened. Use JPEG, PNG or WebP.'); }
  try { const c = el('canvas'); for (const side of [1400, 800, 2400]) { const k = side / Math.max(im.width, im.height); if (k > 1 && side !== 800) continue; const w = Math.max(1, Math.round(im.width * Math.min(1, k))), h = Math.max(1, Math.round(im.height * Math.min(1, k))), code = readPicture(pixels(c, im, 0, 0, im.width, im.height, w, h), w, h); if (code) return code; await rest(0); } } finally { im.close(); }
  throw new Error('No barcode was found in that picture. Fill it with the stripes, or type the number under them.');
}

// Puts a camera view into `box`. Calls found(code) once and closes itself, or closed(reason) when it is given up.
export function createScanner(box, { found, closed }) {
  let stream = null, run = 0;
  function stop() { run++; for (const t of stream?.getTracks() || []) t.stop(); stream = null; box.replaceChildren(); box.hidden = true; }
  const shut = (why = '') => { stop(); closed(why); };
  async function start() {
    stop(); const mine = run, view = el('video', { autoplay: true, playsInline: true, muted: true }), tell = el('p', { textContent: 'Opening the camera' }), canvas = el('canvas'); tell.setAttribute('role', 'status');
    box.hidden = false; box.replaceChildren(el('div', { className: 'cam' }, view, el('i', { className: 'cam-mark' }), tell, el('button', { type: 'button', className: 'btn small', textContent: 'Close', onclick: () => shut() })));
    let got; try { got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); } catch (e) { if (mine === run) shut(e.name === 'NotAllowedError' ? 'The camera was not allowed. Allow it in the browser\u2019s settings for this page, use a picture, or type the number.' : 'No camera was found on this device. Use a picture, or type the number.'); return; }
    if (mine !== run) { for (const t of got.getTracks()) t.stop(); return; } stream = got; view.srcObject = got; await view.play().catch(() => {}); tell.textContent = 'Hold the barcode inside the frame.'; const began = performance.now();
    // Each turn looks at the frame in another way: all of it, or the middle at full size, with the stripes upright or on their side.
    for (let n = 0; mine === run; n++) {
      const w = view.videoWidth, h = view.videoHeight; if (w && document.visibilityState === 'visible') {
        const near = n % 2 === 1 && Math.max(w, h) > 1280, k = Math.min(1, 1280 / Math.max(w, h)), sw = near ? Math.min(w, 1280) : w, sh = near ? Math.min(h, 720) : h, cw = near ? sw : Math.round(w * k), ch = near ? sh : Math.round(h * k);
        const code = readPicture(pixels(canvas, view, (w - sw) / 2, (h - sh) / 2, sw, sh, cw, ch), cw, ch, n % 4 > 1 ? 'side' : 'level'); if (code) { navigator.vibrate?.(60); stop(); return found(code); }
      }
      if (performance.now() - began > 12000) tell.textContent = 'Nothing read yet. Move the book further away until the stripes are sharp.'; await rest(70);
    }
  }
  return { start, stop, get on() { return !!stream; } };
}
