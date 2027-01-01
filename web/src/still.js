import * as THREE from 'three';

// When nothing moves, the picture is drawn many times over: each time the window light comes from another point of the window,
// the light of the room from another direction, and the camera is a fraction of a pixel off. The average has soft shadows,
// real darkness in the corners and clean edges. While something moves, a single plain drawing is shown instead.
export function createStill(renderer, scene, camera, { lite, sun, sky, middle, reach, small }) {
  const PLAIN = '.47', TOTAL = small ? 28 : 64, size = new THREE.Vector2();
  const target = (samples, depthBuffer) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, depthBuffer, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false });
  // Three averages are kept. One made while a book is held carries the number of that holding, one of the shelf alone carries 0,
  // so the finished picture of the shelf is still there when the book goes back. ref is the plain drawing it was made for, with the distance in alpha.
  const now = target(4, true), one = target(0, true), sets = [0, 1, 2].map(() => ({ sum: target(0, false), ref: target(0, false), ok: false, tag: 0, k: 0, age: 0 }));
  let spare = target(0, false); now.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); quad.frustumCulled = false;
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), vs = 'varying vec2 p; void main(){ p = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
  const pass = (uniforms, body, more = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: `varying vec2 p; ${body}`, depthTest: false, depthWrite: false, toneMapped: false, ...more });
  const T = () => ({ value: null }), N = () => ({ value: 0 });
  const mixIn = pass({ a: T(), b: T(), k: N() }, 'uniform sampler2D a, b; uniform float k; void main(){ gl_FragColor = mix(texture2D(a, p), min(texture2D(b, p), vec4(40.)), k); }');
  const far = { value: new THREE.Vector2(camera.near, camera.far) }, away = 'uniform sampler2D deep; uniform vec2 far; float away(vec2 q){ return far.x * far.y / (far.y - texture2D(deep, q).x * (far.y - far.x)); }';
  const copy = pass({ a: T(), deep: T(), far }, `uniform sampler2D a; ${away} void main(){ gl_FragColor = vec4(texture2D(a, p).rgb, away(p)); }`);
  // An average counts only where the same surface is still in view, so nothing of a book stays behind where the book has been.
  // The plain drawing comes out brighter than the average, by nearly the same factor on every surface; PLAIN evens that out.
  // Where that surface has another colour or a shadow now, it keeps its colour and takes the light of the average around it.
  const show = pass({ now: T(), deep: T(), far, px: { value: new THREE.Vector2() }, s0: T(), r0: T(), s1: T(), r1: T(), s2: T(), r2: T(), k: { value: new THREE.Vector3() } }, `uniform sampler2D now, s0, r0, s1, r1, s2, r2; uniform vec2 px; uniform vec3 k; ${away}
    vec3 over(vec3 c, vec3 n, float z, sampler2D s, sampler2D r, float k){
      if (k <= 0.) return c; vec4 q = texture2D(r, p); float here = 1. - smoothstep(.003, .008, abs(q.a - z)); if (here <= 0.) return c;
      vec3 d = abs(n - q.rgb), a = texture2D(s, p).rgb; float same = 1. - smoothstep(.012, .05, max(d.r, max(d.g, d.b)) / (max(n.r, max(n.g, n.b)) + .04));
      if (same < 1.) {
        vec3 S = a + .004, R = q.rgb + .004;
        for (int i = 0; i < 12; i++) { float f = float(i) * 2.4, l = 2. + float(i) * 1.1; vec2 o = p + vec2(cos(f), sin(f)) * l * px; vec4 t = textureLod(r, o, 0.); float w = step(abs(t.a - q.a), .02); S += textureLod(s, o, 0.).rgb * w; R += t.rgb * w; }
        a = mix(n * clamp(S / R, .2, 1.6), a, same);
      }
      return mix(c, a, k * here);
    }
    void main(){ vec3 n = texture2D(now, p).rgb, c = n * ${PLAIN}; float z = away(p); c = over(c, n, z, s0, r0, k.x); c = over(c, n, z, s1, r1, k.y); c = over(c, n, z, s2, r2, k.z);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, { toneMapped: true });
  const run = (m, to) => { quad.material = m; renderer.setRenderTarget(to); const a = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.render(quad, flat); renderer.shadowMap.autoUpdate = a; renderer.setRenderTarget(null); };

  sky.visible = false; sky.shadow.autoUpdate = sun.shadow.autoUpdate = false;
  let stale = true, cur = 0, n = -1, was = '', on = true, slow = 0, tag = 0, made = 0, drawn = 0;
  const rest = { i: sun.intensity, p: new THREE.Vector3() }, vdc = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const c1 = new THREE.Color(), dir = new THREE.Vector3(), mid = new THREE.Vector3();
  const wanted = (q) => (q.ok && (!q.tag || q.tag === tag) ? 1 : 0), fading = () => sets.some((q) => q.k !== wanted(q));
  const fade = (dt) => { for (const q of sets) { const to = wanted(q); q.k = q.ok ? (q.k < to ? Math.min(to, q.k + dt / 0.35) : Math.max(to, q.k - dt / 0.2)) : 0; } };
  function present() { // the shelf alone at the bottom, newer averages over older ones
    const u = show.uniforms; u.now.value = now.texture; u.deep.value = now.depthTexture; u.px.value.set(1 / size.x, 1 / size.y);
    [...sets].sort((a, b) => !!a.tag - !!b.tag || a.age - b.age).forEach((q, i) => { u[`s${i}`].value = q.sum.texture; u[`r${i}`].value = q.ref.texture; u.k.value.setComponent(i, q.k); }); run(show, null);
  }
  // The next average goes where nothing is lost: not over the latest one of the shelf alone, nor over the latest one in view.
  function place() { const old = sets.filter((q) => q.ok).sort((a, b) => b.age - a.age), keep = [old.find((q) => !q.tag), old.find((q) => q.tag === tag)]; return sets.find((q) => !q.ok) || old.reverse().find((q) => !keep.includes(q)); }
  // One drawing with the lights moved to sample i.
  function sample(i) {
    const a = (i + 0.5) / TOTAL, b = vdc(i, 2), c = vdc(i, 3), d = vdc(i, 5), e = vdc(i, 7), m = middle(), r = reach(); mid.copy(m);
    sun.position.set(m.x - 2.0 + (b - 0.5) * 0.5, 1.75 + c * 1.15, 1.35 + d * 1.6); sun.intensity = 1.85;
    // the room: half a sphere in front of the wall, brighter on the window side and at the ceiling
    const y = -0.32 + 1.3 * a, f = Math.PI * vdc(i + 1, 2), h = Math.sqrt(Math.max(0, 1 - y * y)); dir.set(-Math.cos(f) * h, y, Math.sin(f) * h + 0.02).normalize();
    const left = 0.5 - dir.x / 2, up = Math.max(0, dir.y); c1.setRGB(0.93 + 0.1 * (1 - left), 0.97, 0.94 + 0.12 * left); sky.color.copy(c1); sky.intensity = (0.2 + 0.36 * left * left + 0.32 * up) * (dir.y < 0 ? 0.55 : 1) * 3.3;
    sky.position.copy(mid).addScaledVector(dir, 3); sky.target.position.copy(mid); sky.target.updateMatrixWorld(); Object.assign(sky.shadow.camera, { left: -r, right: r, top: r * 0.75, bottom: -r * 0.75, near: 1, far: 5 }); sky.shadow.camera.updateProjectionMatrix(); sky.shadow.needsUpdate = sun.shadow.needsUpdate = stale = true;
    sky.visible = true; lite.value = 1; camera.setViewOffset(size.x, size.y, d - 0.5, e - 0.5, size.x, size.y); renderer.setRenderTarget(one); renderer.render(scene, camera); renderer.setRenderTarget(null); camera.clearViewOffset();
    lite.value = 0; sun.position.copy(rest.p); sun.intensity = rest.i; sky.visible = false;
  }
  return {
    sets, size() { renderer.getDrawingBufferSize(size); if (size.x * size.y > 5.2e6) on = false; for (const t of [now, one, spare, ...sets.flatMap((q) => [q.sum, q.ref])]) t.setSize(size.x, size.y); for (const q of sets) q.ok = false; n = -1; },
    // both ways of lighting are compiled before the picture is first shown, so the first still frame does not stutter
    async ready() { sky.visible = true; renderer.setRenderTarget(one); const a = renderer.compileAsync(scene, camera); sky.visible = false; const b = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); await Promise.all([a, b]); },
    present, stir() { stale = true; },
    // the plain drawing, and the start of a new average; held is the number of the holding while a book is out, else 0
    frame(cam, held) {
      const key = cam.map((x) => x.toFixed(5)).join(), t = performance.now(); if (key !== was) for (const q of sets) q.ok = false; was = key; tag = held; fade(Math.min(0.05, (t - drawn) / 1000)); drawn = t;
      rest.p.copy(sun.position); rest.i = sun.intensity; if (stale) { sun.shadow.needsUpdate = true; stale = false; } renderer.setRenderTarget(now); renderer.render(scene, camera); renderer.setRenderTarget(null); present(); n = on ? 0 : -1;
    },
    // called while nothing moves; true while there is more to do
    more(dt) {
      if (!on && !fading()) return false; if (fading()) { fade(dt); present(); } if (n < 0) return fading();
      if (n === 0) { cur = sets.indexOf(place()); Object.assign(sets[cur], { ok: false, k: 0, tag }); copy.uniforms.a.value = now.texture; copy.uniforms.deep.value = now.depthTexture; run(copy, sets[cur].ref); rest.p.copy(sun.position); }
      if (n > 2) { slow = dt > 0.13 ? slow + 1 : Math.max(0, slow - 1); if (slow > 5) { on = false; n = -1; return fading(); } }
      const s = sets[cur]; for (let j = 0; j < (dt < 0.02 ? 2 : 1) && n < TOTAL; j++, n++) { sample(n); mixIn.uniforms.a.value = s.sum.texture; mixIn.uniforms.b.value = one.texture; mixIn.uniforms.k.value = 1 / (n + 1); run(mixIn, spare); [s.sum, spare] = [spare, s.sum]; }
      if (n >= TOTAL) { n = -1; s.ok = true; s.age = ++made; }
      return true;
    },
  };
}
