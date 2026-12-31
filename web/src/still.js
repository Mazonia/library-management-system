import * as THREE from 'three';

// When nothing moves, the picture is drawn many times over: each time the window light comes from another point of the window,
// the light of the room from another direction, and the camera is a fraction of a pixel off. The average has soft shadows,
// real darkness in the corners and clean edges. While something moves, a single plain drawing is shown instead.
export function createStill(renderer, scene, camera, { lite, sun, sky, middle, reach, small }) {
  const TOTAL = small ? 28 : 64, size = new THREE.Vector2();
  const target = (samples = 0) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, depthBuffer: true, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false });
  const now = target(4), one = target(), sets = [0, 1].map(() => ({ sum: target(), ref: target(), ok: false }));
  let spare = target();
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); quad.frustumCulled = false;
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), vs = 'varying vec2 p; void main(){ p = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
  const pass = (uniforms, body, more = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: `varying vec2 p; ${body}`, depthTest: false, depthWrite: false, toneMapped: false, ...more });
  const T = () => ({ value: null }), N = () => ({ value: 0 });
  const mixIn = pass({ a: T(), b: T(), k: N() }, 'uniform sampler2D a, b; uniform float k; void main(){ gl_FragColor = mix(texture2D(a, p), min(texture2D(b, p), vec4(40.)), k); }');
  const copy = pass({ a: T() }, 'uniform sampler2D a; void main(){ gl_FragColor = texture2D(a, p); }');
  // Where the plain drawing still matches the one the average was made for, the average is shown.
  const show = pass({ now: T(), s0: T(), r0: T(), s1: T(), r1: T(), k0: N(), k1: N() }, `uniform sampler2D now, s0, r0, s1, r1; uniform float k0, k1;
    float same(vec3 a, vec3 b){ vec3 d = abs(a - b); return 1. - smoothstep(.012, .05, max(d.r, max(d.g, d.b)) / (max(a.r, max(a.g, a.b)) + .04)); }
    void main(){ vec3 n = texture2D(now, p).rgb, c = mix(n, texture2D(s0, p).rgb, k0 * same(n, texture2D(r0, p).rgb)); if (k1 > 0.) c = mix(c, texture2D(s1, p).rgb, k1 * same(n, texture2D(r1, p).rgb));
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, { toneMapped: true });
  const run = (m, to) => { quad.material = m; renderer.setRenderTarget(to); const a = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.render(quad, flat); renderer.shadowMap.autoUpdate = a; renderer.setRenderTarget(null); };

  sky.visible = false; sky.shadow.autoUpdate = sun.shadow.autoUpdate = false;
  let stale = true, cur = 0, n = -1, fade = 1, was = '', on = true, slow = 0, t0 = 0, hadCam = null;
  const rest = { i: sun.intensity, p: new THREE.Vector3() }, vdc = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const c1 = new THREE.Color(), dir = new THREE.Vector3(), mid = new THREE.Vector3();
  function present() { const u = show.uniforms, a = sets[1 - cur], b = sets[cur]; u.now.value = now.texture; u.s0.value = a.sum.texture; u.r0.value = a.ref.texture; u.k0.value = a.ok ? 1 : 0; u.s1.value = b.sum.texture; u.r1.value = b.ref.texture; u.k1.value = b.ok ? fade : 0; run(show, null); }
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
    get busy() { return on && (n >= 0 || fade < 1); }, get done() { return !on || (n < 0 && fade === 1 && sets[cur].ok); }, set enabled(v) { on = v; }, get enabled() { return on; }, samples: TOTAL,
    size() { renderer.getDrawingBufferSize(size); if (size.x * size.y > 5.2e6) on = false; for (const t of [now, one, spare, ...sets.flatMap((s) => [s.sum, s.ref])]) t.setSize(size.x, size.y); for (const s of sets) s.ok = false; n = -1; fade = 1; },
    // both ways of lighting are compiled before the picture is first shown, so the first still frame does not stutter
    async ready() { sky.visible = true; renderer.setRenderTarget(one); const a = renderer.compileAsync(scene, camera); sky.visible = false; const b = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); await Promise.all([a, b]); },
    present, stir() { stale = true; },
    // the plain drawing, and the start of a new average
    frame(cam) {
      const key = cam.map((x) => x.toFixed(5)).join(), moved = key !== was; was = key; if (moved) { for (const s of sets) s.ok = false; fade = 1; }
      rest.p.copy(sun.position); rest.i = sun.intensity; if (stale) { sun.shadow.needsUpdate = true; stale = false; } renderer.setRenderTarget(now); renderer.render(scene, camera); renderer.setRenderTarget(null); present(); n = on ? 0 : -1; t0 = 0;
    },
    // called while nothing moves; true while there is more to do
    more(dt) {
      if (!on) return false;
      if (n < 0) { if (fade < 1) { fade = Math.min(1, fade + dt / 0.35); present(); return true; } return false; }
      if (n === 0) { if (fade < 1) fade = 1; cur = 1 - cur; sets[cur].ok = false; copy.uniforms.a.value = now.texture; run(copy, sets[cur].ref); rest.p.copy(sun.position); }
      if (n > 2) { slow = dt > 0.13 ? slow + 1 : Math.max(0, slow - 1); if (slow > 5) { on = false; n = -1; sets[cur].ok = false; cur = 1 - cur; present(); return false; } }
      const s = sets[cur]; for (let j = 0; j < (dt < 0.02 ? 2 : 1) && n < TOTAL; j++, n++) { sample(n); mixIn.uniforms.a.value = s.sum.texture; mixIn.uniforms.b.value = one.texture; mixIn.uniforms.k.value = 1 / (n + 1); run(mixIn, spare); [s.sum, spare] = [spare, s.sum]; }
      if (n >= TOTAL) { n = -1; fade = 0; s.ok = true; }
      return true;
    },
  };
}
