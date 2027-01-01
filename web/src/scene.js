import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStill } from './still.js';
import { design, drawSpine, drawSlip, stampAt, slot } from './spine.js';

// The bookcase, in metres. Spines stand 1 cm behind the front edge.
const BOARD = 0.02, PLINTH = 0.055, CLEAR = 0.272, DEEP = 0.25, SHELVES = 2, FRONT = -0.012;
const Y0 = PLINTH + BOARD, PITCH = CLEAR + BOARD, TOP = Y0 + SHELVES * PITCH;
const mm = 0.001;
export const coverUrl = ([id, , big], large) => `https://covers.openlibrary.org/b/id/${id}${large && big ? '' : '-L'}.jpg`;
// Books put out on show when they are in, first choice first.
const SHOW = ['9780735208193', '9780571368136', '9780684801223', '9780007789955', '9780399588198', '9780425071601', '9780030565816', '9781559603065', '9780771038501', '9780192860927'];
let BAY = 0.93; // width of one bay, set by how much there is to hold

export async function createStage(canvas, { base = '', small = false, wall = 0xd3dad0 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.06; renderer.info.autoReset = true; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.05, 12);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.62; pm.dispose();
  const lite = { value: 0 }; // 1 while a still frame is being built from many real lights, 0 while things move
  const sun = new THREE.DirectionalLight(0xfff0da, 2.5); sun.castShadow = true; sun.shadow.mapSize.set(small ? 2048 : 4096, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.0012; scene.add(sun, sun.target);
  const sky = new THREE.DirectionalLight(0xffffff, 0); sky.castShadow = true; sky.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); sky.shadow.bias = -0.0004; sky.shadow.normalBias = 0.0016; scene.add(sky, sky.target);

  const tl = new THREE.TextureLoader(), tex = async (n, srgb) => { const t = await tl.loadAsync(`${base}tex/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const [oak, oakN, cloth, clothN, plaster, plasterN, boards] = await Promise.all([tex('oak', true), tex('oak-n'), tex('cloth', true), tex('cloth-n'), tex('wall', true), tex('wall-n'), tex('floor', true)]);
  plaster.repeat.set(7, 2.5); plasterN.repeat.copy(plaster.repeat); boards.repeat.set(3, 8.24); boards.rotation = Math.PI / 2;

  /* shading inside the case: light falls off towards the back and under each shelf */
  const caseW = { value: 2 };
  const shade = (m) => {
    m.onBeforeCompile = (s) => {
      s.uniforms.caseW = caseW; s.uniforms.lite = lite;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP_;').replace('#include <project_vertex>', '#include <project_vertex>\nwP_ = (modelMatrix * vec4(transformed, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wP_; uniform float caseW, lite;').replace('#include <aomap_fragment>', `
        float in_ = step(${(Y0 - 0.001).toFixed(4)}, wP_.y) * step(wP_.y, ${(TOP - BOARD + 0.001).toFixed(4)}) * step(0., wP_.x) * step(wP_.x, caseW);
        float ly_ = mod(wP_.y - ${Y0.toFixed(4)}, ${PITCH.toFixed(4)}), back_ = smoothstep(.012, -.17, wP_.z);
        float ao_ = mix(1., (1. - .74 * back_) * (1. - .5 * exp(-max(${CLEAR.toFixed(4)} - ly_, 0.) / .035) * smoothstep(.0, -.03, wP_.z)) * (1. - .35 * exp(-ly_ / .012) * smoothstep(.0, -.02, wP_.z)), in_);
        float wall_ = step(wP_.z, ${(-DEEP + 0.001).toFixed(4)}) * (1. - in_); vec2 q_ = max(vec2(-wP_.x, wP_.y - ${TOP.toFixed(4)}), vec2(wP_.x - caseW, 0.)); float dw_ = length(max(q_, 0.));
        ao_ *= 1. - wall_ * .55 * exp(-dw_ / .07);
        float lit_ = mix(1., 1.08 - .34 * smoothstep(.2, 2.6, length((wP_.xy - vec2(caseW * .22, 1.02)) * vec2(1., 1.5))), wall_); reflectedLight.directDiffuse *= lit_; reflectedLight.indirectDiffuse *= lit_;
        reflectedLight.indirectDiffuse *= ao_ * mix(1., .16, lite); reflectedLight.indirectSpecular *= ao_; reflectedLight.directDiffuse *= mix(mix(1., ao_, .5), 1., lite); reflectedLight.directSpecular *= mix(ao_, 1., lite);`);
    }; return m;
  };
  const wood = shade(new THREE.MeshStandardMaterial({ map: oak, normalMap: oakN, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.46, color: 0xc8bba6 }));
  // things that stand outside the case only need the ambient light turned down while the still frame is built
  const plainLit = (m) => { m.onBeforeCompile = (s) => { s.uniforms.lite = lite; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float lite;').replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= mix(1., .16, lite);'); }; return m; };
  let turn = 0;
  function plank(w, h, d, along) { // grain runs along the longest side; every board is cut from another place
    const g = new RoundedBoxGeometry(w, h, d, 2, 0.0018), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, o = [(turn * 0.37) % 1, (turn * 0.61) % 1], S = 1.15; turn++;
    for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], a = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))], ax = a.indexOf(Math.max(...a)), rest = [0, 1, 2].filter((k) => k !== ax), l = rest.includes(along) ? along : rest[1], c = rest.find((k) => k !== l); uv.setXY(i, v[c] / S + o[0], v[l] / S + o[1]); }
    const m = new THREE.Mesh(g, wood); m.castShadow = m.receiveShadow = true; return m;
  }
  const furniture = new THREE.Group(); scene.add(furniture);
  const wallMat = shade(new THREE.MeshStandardMaterial({ color: wall, map: plaster, normalMap: plasterN, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.94 })), floorMat = plainLit(new THREE.MeshStandardMaterial({ map: boards, color: 0xe2ddd4, roughness: 0.5 })), skirtMat = plainLit(new THREE.MeshStandardMaterial({ color: 0xe5e6df, roughness: 0.5 }));
  let bays = 0;
  function build(n, wide) {
    if (n === bays && Math.abs(wide - BAY) < 0.03) return; bays = n; BAY = wide; turn = 3; for (const c of [...furniture.children]) { furniture.remove(c); c.geometry.dispose(); }
    const W = n * BAY + BOARD; caseW.value = W; rest.p.x = pad.position.x = 0.33; stamp.position.copy(rest.p); if (plant) plant.position.set(W - 0.455, TOP + 0.001, -0.125); if (clock) clock.position.set(W - 0.13, TOP + 0.185, -DEEP - 0.011); const put = (m, x, y, z) => { m.position.set(x, y, z); furniture.add(m); return m; };
    put(plank(W - 0.03, PLINTH, DEEP - 0.03, 0), W / 2, PLINTH / 2, -DEEP / 2 - 0.012); put(plank(W + 0.012, BOARD + 0.002, DEEP + 0.012, 0), W / 2, TOP - BOARD / 2 + 0.001, -DEEP / 2 + 0.004);
    for (let i = 0; i <= n; i++) put(plank(BOARD, SHELVES * PITCH, DEEP, 1), BOARD / 2 + i * BAY, PLINTH + SHELVES * PITCH / 2, -DEEP / 2);
    for (let i = 0; i < n; i++) for (let s = 0; s < SHELVES; s++) put(plank(BAY - BOARD, BOARD, DEEP - 0.004, 0), BOARD + i * BAY + (BAY - BOARD) / 2, Y0 + s * PITCH - BOARD / 2, -DEEP / 2 - 0.002);
    put(plank(W - 0.004, SHELVES * PITCH, 0.006, 0), W / 2, PLINTH + SHELVES * PITCH / 2, -DEEP + 0.003);
    const flat = (w, h, m) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.receiveShadow = true; return q; };
    put(flat(14, 5, wallMat), W / 2, 2.4, -DEEP - 0.012); const f = put(flat(14, 5, floorMat), W / 2, 0, 2.2); f.rotation.x = -Math.PI / 2;
    const sk = put(new THREE.Mesh(new THREE.BoxGeometry(14, 0.09, 0.014), skirtMat), W / 2, 0.045, -DEEP - 0.006); sk.receiveShadow = true;
    sun.position.set(W / 2 - 1.5, 2.5, 2.7); sun.target.position.set(W / 2, 0.35, -0.1); Object.assign(sun.shadow.camera, { left: -W / 2 - 0.35, right: W / 2 + 0.35, top: 0.75, bottom: -0.55, near: 1.5, far: 5.5 }); sun.shadow.camera.updateProjectionMatrix();
  }

  /* books */
  const clothMats = new Map(), paper = shade(new THREE.MeshStandardMaterial({ map: leaves(), roughness: 0.92, color: 0xffffff }));
  const clothMat = (hex) => { if (!clothMats.has(hex)) clothMats.set(hex, shade(new THREE.MeshStandardMaterial({ map: cloth, normalMap: clothN, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.74, color: new THREE.Color(hex).convertSRGBToLinear().multiplyScalar(1.22).convertLinearToSRGB() }))); return clothMats.get(hex); };
  const printMats = new Map(); // smooth printed card, for a book with a paper cover or a jacket
  const printMat = (hex) => { if (!printMats.has(hex)) printMats.set(hex, shade(new THREE.MeshStandardMaterial({ roughness: 0.5, envMapIntensity: 0.55, color: hex }))); return printMats.get(hex); };
  const skin = (D) => (D.real ? printMat(D.cloth) : clothMat(D.cloth));
  // Pictures of the covers come from Open Library while the page is open. One that does not arrive leaves the plain binding in place.
  // Each takes seconds to come, however small, so they are sent for ahead: a book under the pointer at once, the others a few at a time.
  const pictures = new Map(), covers = new Map();
  function fetchCover(url, priority = 'high') {
    if (!pictures.has(url)) pictures.set(url, new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.referrerPolicy = 'no-referrer'; i.fetchPriority = priority; i.decoding = 'async'; i.onerror = () => { pictures.delete(url); ok(null); }; i.onload = () => ok(i.naturalWidth < 60 ? null : i); i.src = url; })); return pictures.get(url);
  }
  function coverOf(D, large) {
    if (!D.real) return Promise.resolve(null); const url = coverUrl(D.real, large); if (covers.has(url)) return covers.get(url);
    const p = fetchCover(url).then(async (i) => { if (!i) { covers.delete(url); return null; } await i.decode().catch(() => {}); const k = Math.min(1, 1100 / i.naturalWidth), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); const g = c.getContext('2d'); if (D.real[3]) g.filter = `brightness(${D.real[3]})`; g.drawImage(i, 0, 0, c.width, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.userData.keep = true; return t; });
    covers.set(url, p); return p;
  }
  function expect(key) { const v = vols.get(key); if (v?.D.real) fetchCover(coverUrl(v.D.real, false)); }
  let ahead = null;
  async function fetchAhead() { // one book after another, in shelf order; asked again after the catalogue changes, it goes on with what is new
    const urls = new Set([...titles.values()].filter((t) => t.D.real).map((t) => coverUrl(t.D.real, false))), todo = [...urls].filter((u) => !pictures.has(u)), mine = ahead = {};
    await Promise.all(Array.from({ length: 6 }, async () => { while (todo.length && ahead === mine) await fetchCover(todo.shift(), 'low'); }));
  }
  // Half a cross-section of the binding: board, joint, rounded back.
  const arc = (t) => Math.min(5.5 * mm, t * 0.17);
  function clothUV(g, S = 0.09) { const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); uv[i * 2] = (ax > 0.7 ? p.getZ(i) : p.getX(i)) / S; uv[i * 2 + 1] = (ay > 0.7 ? p.getZ(i) : p.getY(i)) / S; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; }
  function binding(D, part) { // part: 'all' on the shelf, 'back' when the front board is hinged separately
    const t = D.t * mm / 2, d = D.d * mm, b = 2.3 * mm, s = arc(D.t * mm), J = 8 * mm, out = [], inn = [];
    const side = (k) => [[k * t, -d], [k * t, -J - 2.5 * mm], [k * (t - 1.1 * mm), -J], [k * (t - 0.4 * mm), -J + 2.5 * mm], [k * (t - 0.5 * mm), -s]];
    const curve = []; for (let i = 1; i < 14; i++) { const a = i / 14; curve.push([(t - 0.5 * mm) * (1 - 2 * a), -s * (2 * a - 1) ** 2]); }
    const R = side(1), L = side(-1); if (part === 'all') out.push(...R); else out.push(...R.slice(3)); out.push(...curve, ...[...L].reverse());
    inn.push([-t + b, -d], [-t + b, -s - b]); for (let i = 13; i > 0; i--) { const a = i / 14; inn.push([(t - b) * (1 - 2 * a), -s * (2 * a - 1) ** 2 - b * 0.8]); } inn.push([t - b, -s - b]); if (part === 'all') inn.push([t - b, -d]); else inn.push([t - b, -J + 2 * mm]);
    const sh = new THREE.Shape([...out, ...inn].map(([x, z]) => new THREE.Vector2(x, -z)));
    let g = new THREE.ExtrudeGeometry(sh, { depth: D.h * mm - 0.8 * mm, bevelEnabled: true, bevelThickness: 0.4 * mm, bevelSize: 0.35 * mm, bevelOffset: -0.35 * mm, bevelSegments: 1, steps: 1 });
    g.rotateX(-Math.PI / 2); g.scale(1, 1, 1); g.translate(0, 0.4 * mm, 0); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g.clearGroups(); g = toCreasedNormals(mergeVertices(g, 1e-5), 0.7); return clothUV(g);
  }
  const block = (D) => { const t = D.t * mm - 4.8 * mm, d = D.d * mm - 6 * mm - arc(D.t * mm), h = D.h * mm - 6 * mm, g = new THREE.BoxGeometry(t, h, d); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.012, (Math.abs(g.attributes.normal.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i)) / 0.3); g.translate(0, D.h * mm / 2, -d / 2 - arc(D.t * mm) - 2.4 * mm); return g; };
  function letters(D, box) { // lettering follows the curve of the back
    const t = D.t * mm / 2 - 0.6 * mm, s = arc(D.t * mm), N = 12, P = [], U = [], I = [], M = []; for (let i = 0; i <= N; i++) { const a = i / N, x = -t + 2 * t * a, z = -s * (1 - 2 * a) ** 2 + 0.25 * mm, dz = -s * 2 * (1 - 2 * a) * -2, nn = Math.hypot(dz, 2 * t); for (const v of [0, 1]) { P.push(x, 0.5 * mm + v * (D.h - 1) * mm, z); M.push(-dz / nn, 0, 2 * t / nn); U.push(box[0] + (box[2] - box[0]) * a, box[1] + (box[3] - box[1]) * v); } if (i) { const k = i * 2; I.push(k - 2, k, k - 1, k, k + 1, k - 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
  }

  // One sheet holds the lettering of every spine; it is drawn again when the catalogue changes.
  const K = small ? 3.4 : 4.6, AW = 4096; let atlas = null, titles = new Map(), inkMat = null, sheetKey = '';
  function sheet(books) {
    const key = books.map((b) => b.id + b.title + (b.cover ? b.cover[0] : '')).join(); if (key === sheetKey) return false; sheetKey = key;
    for (const t of titles.values()) { t.cover.dispose(); t.pages.dispose(); t.ink.dispose(); } titles = new Map();
    const list = books.map((b) => ({ b, D: design(b) })).sort((a, z) => z.D.h - a.D.h); let x = 2, y = 2, row = 0;
    for (const q of list) { const w = Math.ceil(q.D.t * K), h = Math.ceil(q.D.h * K); if (x + w + 4 > AW) { x = 2; y += row + 6; row = 0; } q.r = [x, y, w, h]; x += w + 6; row = Math.max(row, h); }
    const H = Math.min(8192, 2 ** Math.ceil(Math.log2(y + row + 2))), c = document.createElement('canvas'); c.width = AW; c.height = H; const g = c.getContext('2d');
    for (const { b, D, r } of list) drawSpine(g, ...r, b, D, K, false);
    if (atlas) atlas.dispose(); atlas = new THREE.CanvasTexture(c); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 16; atlas.premultiplyAlpha = true;
    if (inkMat) inkMat.dispose(); inkMat = shade(new THREE.MeshStandardMaterial({ map: atlas, transparent: true, premultipliedAlpha: true, roughness: 0.75, envMapIntensity: 0.15, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
    for (const { b, D, r } of list) titles.set(b.id, { D, box: [r[0] / AW, 1 - (r[1] + r[3]) / H, (r[0] + r[2]) / AW, 1 - r[1] / H], cover: binding(D, 'all'), pages: block(D), ink: null });
    for (const t of titles.values()) t.ink = letters(t.D, t.box); return true;
  }

  let ledge = null; const vols = new Map(), shelf = new THREE.Group(), cards = new THREE.Group(); scene.add(shelf, cards); let order = [];
  // list: [{ key, book, copy, state: 'in' | 'out' | 'mine', due }] in shelf order
  function setBooks(list, books) {
    const fresh = sheet(books); if (fresh) for (const v of vols.values()) { shelf.remove(v.g); } if (fresh) vols.clear();
    const shown = []; for (const n of SHOW) { if (shown.length >= 4) break; const e = list.find((q) => q.book.isbn === n && q.state === 'in' && titles.get(q.book.id).D.real); if (e) shown.push(e); }
    order = list; list = list.filter((e) => !shown.includes(e)); const wideOf = (e) => titles.get(e.book.id).D.t * mm + 0.5 * mm, total = list.reduce((n, e) => n + wideOf(e), 0), n = Math.max(2, Math.ceil(total / (0.95 * SHELVES))), each = total / (n * SHELVES); build(n, Math.min(1.02, Math.max(0.6, each * 1.1 + 0.045)));
    const room = BAY - BOARD - 0.03, per = Math.min(room, each + 0.016), rows = []; let row = [], w = 0; for (const e of list) { const t = wideOf(e); if (w + t > per && rows.length < n * SHELVES - 1) { rows.push(row); row = []; w = 0; } row.push(e); w += t; } rows.push(row);
    for (const c of [...cards.children]) { cards.remove(c); c.geometry.dispose(); c.material.map.dispose(); c.material.dispose(); }
    const keep = new Set();
    const make = (e, T) => { const g = new THREE.Group(), a = new THREE.Mesh(T.cover, skin(T.D)), p = new THREE.Mesh(T.pages, paper), k = new THREE.Mesh(T.ink, inkMat); a.castShadow = a.receiveShadow = p.receiveShadow = k.receiveShadow = true; p.castShadow = true; k.renderOrder = 1; g.add(a, p, k); g.traverse((o) => { o.userData.key = e.key; }); shelf.add(g); const v = { g, to: { p: new THREE.Vector3(), r: new THREE.Euler() }, key: e.key }; vols.set(e.key, v); return v; };
    rows.forEach((r, i) => {
      const bay = Math.floor(i / SHELVES), sh = SHELVES - 1 - i % SHELVES; let x = BOARD + bay * BAY + 0.004; const y = Y0 + sh * PITCH; let prev = null;
      r.forEach((e, j) => {
        const T = titles.get(e.book.id), t = T.D.t * mm; keep.add(e.key); let v = vols.get(e.key), born = false;
        if (!v) { born = true; v = make(e, T); }
        Object.assign(v, { book: e.book, copy: e.copy, state: e.state, D: T.D, home: new THREE.Vector3(x + t / 2, y, FRONT - ((e.book.id * 7) % 5) * 0.4 * mm), lean: 0, face: false }); if (v.pic) v.pic.visible = false;
        if (j === r.length - 1 && prev && e.state === 'in' && prev.state === 'in' && r.length > 6) { const a = 0.1 + (i % 3) * 0.035; v.lean = a; v.home.x = x + T.D.h * mm * Math.sin(a) * Math.min(1, prev.D.h / T.D.h) + Math.cos(a) * t / 2; v.home.y = y + Math.sin(a) * t / 2; }
        if (e.state !== 'in') cards.add(card(e, t, T.D, x + t / 2, y));
        v.born = born; prev = v; x += t + 0.5 * mm;
      });
    });
    // a few stand face out on top of the case, leaning back on a ledge
    let fx = 0; const gap = 0.026, wideAll = shown.reduce((n, e) => n + titles.get(e.book.id).D.d * mm + gap, 0); fx = Math.max(0.485, (caseW.value - 0.64 + 0.44) / 2 - wideAll / 2);
    for (const e of shown) {
      const T = titles.get(e.book.id), t = T.D.t * mm, tilt = 0.17; keep.add(e.key); let v = vols.get(e.key); const born = !v; if (!v) v = make(e, T);
      Object.assign(v, { book: e.book, copy: e.copy, state: e.state, D: T.D, face: true, lean: tilt, home: new THREE.Vector3(fx, TOP + 0.0025 + Math.sin(tilt) * t / 2, -0.105), born }); fx += T.D.d * mm + gap;
      if (!v.pic) { const f = new THREE.Mesh(new THREE.PlaneGeometry(T.D.d * mm - 0.4 * mm, T.D.h * mm - 0.6 * mm), shade(new THREE.MeshStandardMaterial({ color: T.D.cloth, roughness: 0.8, envMapIntensity: 0.15, polygonOffset: true, polygonOffsetFactor: -2 }))); f.rotation.y = Math.PI / 2; f.position.set(t / 2 + 0.25 * mm, T.D.h * mm / 2, -T.D.d * mm / 2); f.receiveShadow = true; f.userData.key = e.key; v.g.add(f); v.pic = f; coverOf(T.D, false).then((tx) => { if (tx) { f.material.map = tx; f.material.color.set(0xdedede); f.material.needsUpdate = true; api.changed?.(); } }); }
      v.pic.visible = true;
    }
    if (ledge) { furniture.remove(ledge); ledge = null; }
    if (shown.length) { const L = wideAll + 0.03; ledge = new THREE.Group(); const lip = plank(L, 0.011, 0.007, 0); lip.position.y = 0.0055; ledge.add(lip); ledge.position.set(fx - wideAll / 2 - gap / 2, TOP + 0.001, -0.064); ledge.geometry = { dispose() { lip.geometry.dispose(); } }; furniture.add(ledge); }
    for (const [k, v] of vols) if (!keep.has(k)) { shelf.remove(v.g); vols.delete(k); }
    // what you have borrowed lies on top of the case, the largest at the bottom
    const mine = list.filter((e) => e.state === 'mine').map((e) => vols.get(e.key)).sort((a, b) => b.D.h - a.D.h); let yy = TOP + 0.002; const px = caseW.value - 0.27;
    mine.forEach((v, i) => { v.pile = { x: px, y: yy + v.D.t * mm / 2, z: -0.045 - (i % 2) * 0.006, a: ((v.book.id * 13) % 9 - 4) * 0.014 }; yy += v.D.t * mm + 0.0008; });
    for (const v of vols.values()) { aim(v); if (v.born) { settle(v); v.born = false; } } api.dirty = true; return pileBox(px, yy);
  }
  let pile = null; const pileBox = (x, y) => { pile = { x, y }; return pile; };
  function aim(v) {
    v.g.visible = v.state !== 'out' && v !== picked?.v;
    if (v.state === 'mine' && v.pile) { v.to.p.set(v.pile.x + v.D.h * mm / 2, v.pile.y, v.pile.z); v.to.r.set(0, v.pile.a, Math.PI / 2, 'YXZ'); if (hot === v) v.to.p.z += 0.02; }
    else if (v.face) { v.to.p.copy(v.home); v.to.r.set(0, -Math.PI / 2, v.lean, 'YXZ'); if (hot === v) { v.to.p.z += 0.012; v.to.p.y += 0.006; } }
    else { v.to.p.copy(v.home); v.to.r.set(0, 0, v.lean, 'YXZ'); if (found?.has(v.key)) v.to.p.z += 0.032; if (hot === v) v.to.p.z += 0.022; }
  }
  const settle = (v) => { v.g.position.copy(v.to.p); v.g.rotation.copy(v.to.r); };

  function card(e, t, D, x, y) { // a card standing in the gap says when the copy is due back
    const w = Math.max(9, D.t - 1.5), h = 172, k = 5, c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const g = c.getContext('2d'); g.fillStyle = '#cdb778'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#a3241f'; g.fillRect(0, 0, c.width, 9 * k);
    g.translate(c.width / 2, 0); g.rotate(Math.PI / 2); g.fillStyle = '#2b2415'; g.textBaseline = 'middle'; const s = Math.min(12, w * 0.74) * k; g.font = `700 ${s}px "Archivo Condensed", sans-serif`; if (e.late) g.fillStyle = '#9c1c17'; g.fillText(e.due, 15 * k, s * 0.05, 84 * k); g.font = `500 ${Math.min(s * 0.8, 6.4 * k)}px "Archivo Condensed", sans-serif`; g.textAlign = 'right'; g.fillText(e.book.title, (h - 5) * k, s * 0.05, 66 * k);
    const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; const q = new THREE.Mesh(new THREE.BoxGeometry(w * mm, h * mm, 0.6 * mm), shade(new THREE.MeshStandardMaterial({ map: m, roughness: 0.85 }))); q.position.set(x, y + h * mm / 2, -0.03); q.rotation.x = -0.05; q.castShadow = q.receiveShadow = true; q.userData.key = e.key; return q;
  }
  function leaves() { const c = document.createElement('canvas'); c.width = 128; c.height = 8; const g = c.getContext('2d'); for (let i = 0; i < 128; i++) { const v = 205 + ((i * 7919) % 43); g.fillStyle = `rgb(${v},${v - 9},${v - 30})`; g.fillRect(i, 0, 1, 8); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

  /* the book in your hands */
  let picked = null, hot = null, found = null, holds = 0;
  const face = (w, h, tex, col) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), plainLit(new THREE.MeshStandardMaterial({ map: tex || null, color: col || 0xf0eadc, roughness: 0.95 })));
  const SW = 72, SH = 116, SK = 8;
  function hold(v, rows, plate) {
    const D = v.D, d = D.d * mm, h = D.h * mm, t = D.t * mm, mat = plainLit(skin(D).clone()); const g = new THREE.Group(), add = (geo, m) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; g.add(q); return q; };
    add(binding(D, 'back'), mat); add(titles.get(v.book.id).pages, plainLit(new THREE.MeshStandardMaterial({ map: paper.map, roughness: 0.92 }))); add(titles.get(v.book.id).ink, plainLit(new THREE.MeshStandardMaterial({ map: atlas, transparent: true, premultipliedAlpha: true, roughness: 0.75, envMapIntensity: 0.15, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }))).castShadow = false;
    const pw = d - 9 * mm, ph = h - 6 * mm, ec = canvasTex(Math.round(pw * 5000), Math.round(ph * 5000), (c, W, H) => { c.fillStyle = '#efe8d6'; c.fillRect(0, 0, W, H); const s = c.createLinearGradient(0, 0, W * 0.16, 0); s.addColorStop(0, 'rgba(60,45,25,.42)'); s.addColorStop(1, 'rgba(60,45,25,0)'); c.fillStyle = s; c.fillRect(0, 0, W, H); const sx = (pw / 2 - 3 * mm - SW * mm / 2) * 5000, sy = (ph / 2 - (h * 0.52 - h / 2) - SH * mm / 2) * 5000; c.shadowColor = 'rgba(50,38,18,.55)'; c.shadowBlur = 16; c.shadowOffsetX = 5; c.shadowOffsetY = 6; c.fillStyle = '#d8cfb8'; c.fillRect(W / 2 + (3 * mm - SW * mm / 2) * 5000, sy, SW * 5, SH * 5); });
    const page = face(pw, ph, ec); page.rotation.y = Math.PI / 2; page.position.set(t / 2 - 2.3 * mm, h / 2, -pw / 2 - 6 * mm); g.add(page); page.receiveShadow = true;
    const slip = canvasTex(SW * SK, SH * SK, (c, W, H) => drawSlip(c, W, H, SK, rows, v.book.title)), sl = face(SW * mm, SH * mm, slip, 0xffffff); sl.rotation.set(0, Math.PI / 2, 0.012, 'YXZ'); sl.position.set(t / 2 - 2.0 * mm, h * 0.52, -pw / 2 - 9 * mm); g.add(sl); sl.receiveShadow = true;
    const hinge = new THREE.Group(); hinge.position.set(t / 2 - 1.2 * mm, 0, -8 * mm); g.add(hinge); const bw = d - 8 * mm, bd = new THREE.Mesh(clothUV(new RoundedBoxGeometry(2.4 * mm, h, bw, 2, 0.9 * mm)), mat); bd.castShadow = bd.receiveShadow = true; bd.position.set(0, h / 2, -bw / 2); hinge.add(bd);
    const front = canvasTex(Math.round(bw * 4000), Math.round(h * 4000), (c, W, H) => title(c, W, H, v.book, D)), fr = face(bw - 4 * mm, h - 4 * mm, front); Object.assign(fr.material, { transparent: true, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 }); fr.rotation.y = Math.PI / 2; fr.position.set(1.35 * mm, h / 2, -bw / 2); hinge.add(fr);
    // the printed cover: most of it on the hinged board, the strip beside the joint on the back
    const strip = face(8 * mm - arc(t), h - 0.6 * mm, null, 0xffffff); strip.rotation.y = Math.PI / 2; strip.position.set(t / 2 + 0.22 * mm, h / 2, -(8 * mm + arc(t)) / 2); strip.visible = false; g.add(strip); strip.material.roughness = 0.38;
    const print = fr.clone(); print.material = plainLit(fr.material.clone()); print.material.map = null; print.renderOrder = 1; print.visible = false; print.castShadow = print.receiveShadow = false; hinge.add(print);
    const dressed = (tx) => {
      if (!tx || !g.parent) return; const cut = 8 * mm / d, wrap = (m, W, H, a, b) => { m.geometry.dispose(); m.geometry = new THREE.PlaneGeometry(W, H); const uv = m.geometry.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, a + uv.getX(i) * (b - a)); m.material.map = tx; m.material.transparent = true; m.material.color.set(0xffffff); m.material.needsUpdate = true; };
      wrap(print, bw - 0.4 * mm, h - 0.6 * mm, cut, 1); print.material.roughness = strip.material.roughness = 0.5; print.material.envMapIntensity = strip.material.envMapIntensity = 0.4; wrap(strip, 8 * mm - arc(t), h - 0.6 * mm, arc(t) / d, cut); strip.material.polygonOffset = print.material.polygonOffset = true; strip.material.polygonOffsetFactor = -2; print.material.polygonOffsetFactor = -4; if (!print.visible) { const at = picked?.o.g === g && picked.t > 0.15 ? 0 : 1; print.material.opacity = strip.material.opacity = at; print.visible = strip.visible = true; } api.changed?.();
    };
    coverOf(D, false).then((tx) => { dressed(tx); if (D.real?.[2]) coverOf(D, true).then(dressed); });
    const inside = canvasTex(Math.round(pw * 4000), Math.round(ph * 4000), (c, W, H) => bookplate(c, W, H, plate)), ins = face(bw - 5 * mm, h - 6 * mm, inside); ins.rotation.y = -Math.PI / 2; ins.position.set(-1.35 * mm, h / 2, -bw / 2); ins.receiveShadow = true; hinge.add(ins);
    scene.add(g); return { g, hinge, slip, rows, sl, print, strip };
  }
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData = { g, w, h }; return t; }
  function title(c, W, H, b, D) { c.clearRect(0, 0, W, H); c.fillStyle = D.foil; c.textAlign = 'center'; const words = b.title.split(' '), lines = []; let s = W * 0.125; c.font = `700 ${s}px "Archivo Condensed", sans-serif`; let l = ''; for (const w of words) { const q = l ? `${l} ${w}` : w; if (c.measureText(q).width > W * 0.78 && l) { lines.push(l); l = w; } else l = q; } lines.push(l); const k = Math.min(1, W * 0.84 / Math.max(...lines.map((x) => c.measureText(x).width))); s *= k; c.font = `700 ${s}px "Archivo Condensed", sans-serif`; lines.forEach((x, i) => c.fillText(x, W / 2, H * 0.24 + i * s * 1.12)); c.font = `500 ${W * 0.062}px "Archivo Condensed", sans-serif`; c.fillText(b.author, W / 2, H * 0.24 + lines.length * s * 1.12 + W * 0.05, W * 0.86); }
  function bookplate(c, W, H, p) { c.fillStyle = '#eae2cd'; c.fillRect(0, 0, W, H); const s = c.createLinearGradient(W, 0, W * 0.86, 0); s.addColorStop(0, 'rgba(60,45,25,.4)'); s.addColorStop(1, 'rgba(60,45,25,0)'); c.fillStyle = s; c.fillRect(0, 0, W, H); const w = W * 0.62, h = w * 0.62, x = (W - w) / 2, y = H * 0.12; c.fillStyle = '#f8f5ea'; c.fillRect(x, y, w, h); c.strokeStyle = '#1c5c45'; c.lineWidth = W * 0.006; c.strokeRect(x + w * 0.035, y + w * 0.035, w * 0.93, h - w * 0.07); c.fillStyle = '#1c5c45'; c.textAlign = 'center'; c.font = `700 ${w * 0.13}px "Archivo Condensed", sans-serif`; c.fillText('Bibliotheca', W / 2, y + h * 0.36); c.font = `500 ${w * 0.075}px "Archivo Condensed", sans-serif`; c.fillStyle = '#3a372f'; c.fillText(p[0], W / 2, y + h * 0.6); c.fillText(p[1], W / 2, y + h * 0.78); }

  /* the date stamp */
  const stamp = new THREE.Group(); { const pts = [[0, 0], [0.011, 0], [0.012, 0.004], [0.008, 0.012], [0.0075, 0.026], [0.012, 0.04], [0.0145, 0.052], [0.012, 0.064], [0.006, 0.07], [0, 0.0712]].map((p) => new THREE.Vector2(...p)), hd = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(48), 36), new THREE.MeshPhysicalMaterial({ color: 0x5a2413, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.15, map: oak })), st = new THREE.MeshStandardMaterial({ color: 0xb9bcbd, metalness: 0.9, roughness: 0.32 }), fr = new THREE.Mesh(new RoundedBoxGeometry(0.036, 0.014, 0.012, 2, 0.0015), st), rb = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.004, 0.0075), new THREE.MeshStandardMaterial({ color: 0x6e2320, roughness: 0.9 })); hd.position.y = 0.018; fr.position.y = 0.011; rb.position.y = 0.002; stamp.add(hd, fr, rb); stamp.traverse((o) => { o.castShadow = o.receiveShadow = true; }); }
  const pad = new THREE.Group(); { const tin = new THREE.MeshStandardMaterial({ color: 0x23282a, roughness: 0.35, metalness: 0.5 }), a = new THREE.Mesh(new RoundedBoxGeometry(0.105, 0.012, 0.07, 2, 0.003), tin), f = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.002, 0.057), new THREE.MeshStandardMaterial({ color: 0x5e1518, roughness: 0.95 })); a.position.y = 0.006; f.position.y = 0.0125; pad.add(a, f); pad.traverse((o) => { o.castShadow = o.receiveShadow = true; }); }
  /* a clock that tells the time and a plant */
  let clock = null, plant = null; const gltf = new GLTFLoader(), dress = (o, f) => o.traverse((m) => { if (m.isMesh) { if (m.material.transmission || m.material.transparent) m.material = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.09, roughness: 0.08, depthWrite: false }); m.castShadow = m.receiveShadow = !m.material.transparent; f(m.material); if (m.material.map) m.material.map.anisotropy = 8; } });
  const seen = new Set(), once = (m) => { if (!seen.has(m)) { seen.add(m); plainLit(m); } };
  await Promise.all([
    gltf.loadAsync(`${base}models/clock.glb`).then((q) => { clock = new THREE.Group(); clock.add(q.scene); q.scene.scale.setScalar(0.66); dress(q.scene, once); const s = q.scene.getObjectByName('wall_clock_second_hand'); if (s) s.visible = false; scene.add(clock); }).catch(() => {}),
    gltf.loadAsync(`${base}models/plant.glb`).then((q) => { plant = new THREE.Group(); plant.add(q.scene); q.scene.scale.setScalar(0.86); q.scene.rotation.y = 0.7; dress(q.scene, once); scene.add(plant); }).catch(() => {}),
  ]);
  function setTime(d) { // the hands were modelled at 10:09:28
    if (!clock) return; const m = d.getMinutes() + d.getSeconds() / 60, turnTo = (n, deg, was) => { const o = clock.getObjectByName(n); if (o) o.rotation.z = -THREE.MathUtils.degToRad(deg - was); }; turnTo('wall_clock_minute_hand', m * 6, 56.85); turnTo('wall_clock_hours_hand', (d.getHours() % 12 + m / 60) * 30, 304.7); api.dirty = true;
  }
  scene.add(stamp, pad); const rest = { p: new THREE.Vector3(0.8, TOP + 0.0135, -0.1), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.3, 0)) }; pad.position.set(0.8, TOP + 0.001, -0.1); pad.rotation.y = 0.12; stamp.position.copy(rest.p); stamp.quaternion.copy(rest.q);

  /* camera: x and y of the middle, and how many metres of shelf the picture is high */
  let W = 0, H = 0; const view = { x: 1, y: 0.4, h: 1 }, goal = { x: 1, y: 0.4, h: 1 };
  const th = Math.tan(THREE.MathUtils.degToRad(13)), aspect = () => W / Math.max(1, H);
  const full = () => { const a = aspect(), h = a < 1 ? 0.92 : Math.max(1.1, Math.min(1.5, (caseW.value + 0.12) / a)); return { x: a * h < caseW.value ? a * h / 2 - 0.05 : caseW.value / 2, y: a < 1 ? 0.46 : Math.max(0.42, TOP + 0.25 + 58 / Math.max(300, H) * h - h / 2), h }; };
  function clampGoal() { const w = goal.h * aspect(), m = caseW.value; goal.h = Math.min(Math.max(goal.h, 0.26), full().h); goal.x = w >= m + 0.1 ? m / 2 : Math.min(m - w / 2 + 0.06, Math.max(w / 2 - 0.06, goal.x)); goal.y = Math.min(Math.max(goal.y, goal.h / 2 - 0.02), Math.max(goal.h / 2, TOP + 0.16 - goal.h / 2)); }
  function home() { Object.assign(goal, full()); clampGoal(); }
  function fit(keys, tight = 0.5) { // bring a set of volumes into the picture
    const b = new THREE.Box3(); for (const k of keys) { const v = vols.get(k); if (!v) continue; const p = v.state === 'mine' && v.pile ? new THREE.Vector3(v.pile.x, v.pile.y, 0) : v.home; b.expandByPoint(p); b.expandByPoint(new THREE.Vector3(p.x, p.y + (v.state === 'mine' ? 0.05 : v.D.h * mm), 0)); }
    if (b.isEmpty()) return home(); const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()); goal.h = Math.max(tight, s.y * 1.25, Math.min((s.x + 0.12) / aspect(), full().h)); goal.x = c.x; goal.y = c.y; clampGoal(); if (s.x + 0.12 > goal.h * aspect()) { goal.x = b.min.x + goal.h * aspect() / 2 - 0.06; clampGoal(); }
  }
  function place() {
    camera.aspect = aspect(); const dist = view.h / 2 / th; camera.position.set(view.x, view.y + 0.09 * dist, dist); camera.lookAt(view.x, view.y, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  // where a chosen book is held: beside the panel on wide screens, above it on narrow ones
  let free = { x0: 0, x1: 1 };
  const pose = (open, D) => {
    const a = aspect(), room = (free.x1 - free.x0) * a, wide = free.x1 < 1, need = Math.max(D.h * mm * (wide ? 1.32 : 1.22), (D.d * mm * (1.12 + open * 0.98)) / room), dist = need / 2 / th, cx = ((free.x0 + free.x1) / 2 - 0.5) * need * a, p = new THREE.Vector3(cx - (1 - open) * D.d * mm / 2, -D.h * mm / 2 + need * (wide ? -0.03 : 0.005), -dist);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.05, -Math.PI / 2 + 0.34 * (1 - open), 0, 'XYZ')); p.applyMatrix4(camera.matrixWorld); return { p, q: camera.quaternion.clone().multiply(q) };
  };

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), ramp = (t, a, b) => ease(Math.min(1, Math.max(0, (t - a) / (b - a))));
  function pick(key, rows, plate) {
    const v = vols.get(key); if (!v) return; if (picked) { drop(picked); picked = null; }
    const o = hold(v, rows, plate); picked = { v, o, n: ++holds, t: 0, dir: 1, op: 0, wantOpen: false, from: { p: v.g.position.clone(), q: v.g.quaternion.clone() } }; if (v.state === 'out') { picked.from.p.copy(v.home); picked.from.q.identity(); } v.g.visible = false; hot = null; api.dirty = true;
  }
  const drop = (k) => { scene.remove(k.o.g); k.o.g.traverse((m) => { if (m.isMesh) { if (m.material.map && m.material.map !== atlas && m.material.map !== paper.map && m.material.map !== cloth && !m.material.map.userData.keep) m.material.map.dispose(); m.material.dispose(); } }); k.v.g.visible = k.v.state !== 'out'; };
  function putBack(now) { if (!picked) return; aim(picked.v); picked.v.g.position.copy(picked.v.to.p); picked.v.g.rotation.copy(picked.v.to.r); picked.from = { p: picked.v.to.p.clone(), q: new THREE.Quaternion().setFromEuler(picked.v.to.r) }; picked.dir = -1; picked.wantOpen = false; if (picked.v.state === 'out') picked.from.p.z += 0.03; if (now) picked.t = picked.op = 0; api.dirty = true; }
  let press = null;
  function stampSlip(text) { return new Promise((ok) => { if (!picked) return ok(); picked.wantOpen = true; press = { t: 0, text, ok, i: Math.min(21, picked.o.rows.length) }; api.dirty = true; }); }

  function step(dt, still) {
    let moving = false; const k = still ? 1 : 1 - Math.exp(-dt * 7);
    for (const n of ['x', 'y', 'h']) { const d = goal[n] - view[n]; if (Math.abs(d) > 0.0002) { view[n] += d * k; moving = true; } else view[n] = goal[n]; }
    place(); if (picked || press || api.dirty) stirred = true; const kb = still ? 1 : 1 - Math.exp(-dt * 11);
    for (const v of vols.values()) { if (!v.g.visible) continue; const d = v.to.p.distanceTo(v.g.position), a = Math.abs(v.to.r.z - v.g.rotation.z) + Math.abs(v.to.r.y - v.g.rotation.y); if (d > 0.0001 || a > 0.002) { v.g.position.lerp(v.to.p, kb); v.g.rotation.set(0, v.g.rotation.y + (v.to.r.y - v.g.rotation.y) * kb, v.g.rotation.z + (v.to.r.z - v.g.rotation.z) * kb, 'YXZ'); moving = stirred = true; } else if (d || a) { settle(v); stirred = true; } }
    if (picked) {
      const c = picked.o.print; if (c.visible && c.material.opacity < 1) { c.material.opacity = picked.o.strip.material.opacity = still ? 1 : Math.min(1, c.material.opacity + dt / 0.3); moving = true; }
      const P = picked, goalT = P.dir > 0 ? 1 : 0; if (P.t !== goalT && (P.dir > 0 || P.op < 0.45)) { P.t = still ? goalT : Math.min(1, Math.max(0, P.t + P.dir * dt / (P.dir > 0 ? 1.05 : 0.8))); moving = true; }
      const wo = P.wantOpen && P.t > 0.9 ? 1 : 0; if (P.op !== wo) { P.op = still ? wo : Math.min(1, Math.max(0, P.op + Math.sign(wo - P.op) * dt / (P.dir < 0 ? 0.7 : 1.15))); moving = true; } if (P.dir < 0 && P.t > 0) moving = true;
      const s = ramp(P.t, 0, 1), op = ease(P.op), z = pose(op, P.v.D), lift = Math.sin(Math.PI * Math.min(1, s * 1.15)) * 0.09; P.o.g.position.lerpVectors(P.from.p, z.p, s); P.o.g.position.z += lift * (1 - s); P.o.g.quaternion.slerpQuaternions(P.from.q, z.q, ramp(P.t, 0.1, 1)); P.o.hinge.rotation.y = -op * 2.94;
      if (P.dir < 0 && P.t === 0) { drop(P); picked = null; moving = true; api.onBack?.(); }
    }
    if (press && picked) moving = true;
    if (press && picked && picked.op === 1) {
      const q = press; q.t = still ? 1 : Math.min(1, q.t + dt / 1.25); moving = true; const [sx, sy] = slot(SW, SH, 1, q.i), at = new THREE.Vector3((sx - SW / 2) * mm, (SH / 2 - sy) * mm, 0), o = picked.o; o.g.updateMatrixWorld(true); const nrm = new THREE.Vector3(0, 0, 1).transformDirection(o.sl.matrixWorld); o.sl.localToWorld(at);
      const up = at.clone().addScaledVector(nrm, 0.07).add(new THREE.Vector3(0.05, 0.03, 0)), qq = o.sl.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)));
      const down = ramp(q.t, 0.3, 0.48), away = ramp(q.t, 0.58, 1), bring = ramp(q.t, 0, 0.34); stamp.position.lerpVectors(rest.p, up, bring).lerp(at, down).lerp(up, ramp(q.t, 0.58, 0.72)).lerp(rest.p, ramp(q.t, 0.7, 1)); stamp.quaternion.slerpQuaternions(rest.q, qq, bring).slerp(rest.q, away);
      if (!q.done && q.t >= 0.5) { q.done = true; const { g, w, h } = o.slip.userData; stampAt(g, w, h, SK, q.i, q.text, true); o.slip.needsUpdate = true; o.rows.push(q.text); }
      if (q.t === 1) { stamp.position.copy(rest.p); stamp.quaternion.copy(rest.q); press = null; q.ok(); }
    }
    return moving;
  }
  const at = () => camera.matrixWorld.elements.concat(camera.projectionMatrix.elements);
  const refine = createStill(renderer, scene, camera, { lite, sun, sky, small, middle: () => new THREE.Vector3(caseW.value / 2, 0.45, -0.1), reach: () => caseW.value / 2 + 0.3 });
  // shadows are only drawn again when a thing has moved; going along the shelf leaves them as they are
  let stirred = true;
  function draw() { place(); if (stirred) refine.stir(); refine.frame(at(), picked && picked.dir > 0 ? picked.n : 0); api.dirty = false; stirred = false; }
  function resize() { const r = canvas.parentElement.getBoundingClientRect(); if (!r.width || !r.height) return; const dpr = Math.min(devicePixelRatio || 1, 2); if (r.width === W && r.height === H && renderer.getPixelRatio() === dpr) return; const was = Math.abs(goal.h - full().h) < 0.02 || !W; W = r.width; H = r.height; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); refine.size(); if (was) { home(); Object.assign(view, goal); } else clampGoal(); api.dirty = true; }
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
  function hit(px, py) { ray.setFromCamera(v2.set(px / W * 2 - 1, 1 - py / H * 2), camera); if (picked) return ray.intersectObject(picked.o.g, true).length ? 'held' : null; const h = ray.intersectObjects([...shelf.children.filter((g) => g.visible), ...cards.children], true)[0]; return h ? h.object.userData.key : null; }
  function hover(key) { const v = key ? vols.get(key) : null; if (v === hot) return; const o = hot; hot = v && v.state !== 'out' ? v : null; if (o) aim(o); if (hot) { aim(hot); expect(key); } api.dirty = true; }
  function find(keys) { found = keys ? new Set(keys) : null; for (const v of vols.values()) aim(v); api.dirty = true; }
  const v3 = new THREE.Vector3();
  function head(key) { const v = vols.get(key); if (!v) return null; if (v.state === 'mine') v3.copy(v.g.position).add(new THREE.Vector3(-v.D.h * mm / 2, v.D.t * mm / 2 + 0.004, 0.02)); else v3.copy(v.home).add(new THREE.Vector3(0, v.D.h * mm + 0.004, 0.03)); v3.project(camera); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H }; }
  const atHome = () => goal.h > full().h * 0.95 && !picked;
  const api = { expect, fetchAhead, atHome, renderer, scene, camera, view, goal, refine, present: refine.present, setBooks, openBook(on) { if (picked) { picked.wantOpen = on; api.dirty = true; } }, get opened() { return !!picked?.wantOpen; }, setTime, pick, putBack, stampSlip, step, draw, resize, hit, hover, find, fit, home, head, clampGoal, dirty: true, get picked() { return picked; }, get size() { return [W, H]; }, setFree(a, b) { free = { x0: a, x1: b }; }, metresPerPixel: () => view.h / H, order: () => order, vols };
  return api;
}
