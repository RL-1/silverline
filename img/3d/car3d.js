/* The car of the «Свій колір» sheet: the owner's model from Blender (silverlinecar.blend), turned by a finger about its vertical axis only.
   It is shown the way Blender's Material Preview shows it: the same light (Blender's forest.exr, CC0, Poly Haven), AgX colour,
   and the model's own material (its colour, roughness and normal maps). Only the paint takes the chosen colour.
   The glass and the light strips are their own materials in the model. It draws only when something changed. */
import * as T from './three.module.js';
import { GLTFLoader } from './GLTFLoader.js';
import { MeshoptDecoder } from './meshopt_decoder.module.js';

const DEG = Math.PI / 180, START = -38 * DEG;
const ENV_TURN = 0;              // the turn of the light about the vertical, matched to Blender's view by eye

/* Blender's light: forest.exr packed as RGBE in two lossless pictures without alpha (env-rgb: mantissa, env-e: exponent) */
async function forest(r) {
  const px = async n => { const b = await (await fetch(new URL(n, import.meta.url))).blob(), im = await createImageBitmap(b);
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height) };
  const [a, e] = await Promise.all([px('env-rgb.webp'), px('env-e.webp')]), w = a.width, h = a.height, f = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = (y * w + x) * 4, d = ((h - 1 - y) * w + x) * 4, E = e.data[s];      // rows go bottom-up in the texture
    const k = E ? Math.pow(2, E - 136) : 0; f[d] = a.data[s] * k; f[d + 1] = a.data[s + 1] * k; f[d + 2] = a.data[s + 2] * k; f[d + 3] = 1 }
  const t = new T.DataTexture(f, w, h, T.RGBAFormat, T.FloatType); t.mapping = T.EquirectangularReflectionMapping; t.colorSpace = T.LinearSRGBColorSpace;
  t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true;
  const pm = new T.PMREMGenerator(r), env = pm.fromEquirectangular(t).texture; pm.dispose(); t.dispose(); return env;
}

/* the body keeps its own material; the near-white paint takes the chosen colour, keeping the texture's light and shade.
   The atlas is cut into small islands with black gaps: the lightest of a few nearby texels says whether a pixel is paint,
   so dark dots at island edges do not show. The wheel discs (white in the texture) keep their colour.
   fit: where this mesh sits in a frame where the car is centred and 2 units long (the wheel positions are measured there) */
function body(m, paint, fit) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uPaint = paint; sh.uniforms.uFitA = { value: fit.a }; sh.uniforms.uFitB = { value: fit.b };
    sh.uniforms.uTx = { value: 2.5 / ((m.map && m.map.image && m.map.image.width) || 2048) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj; uniform float uFitA; uniform vec3 uFitB;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = transformed * uFitA + uFitB;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vObj; uniform vec3 uPaint; uniform float uTx;
#define lum(o) mn3(texture2D(map, vMapUv + (o)).rgb)
float mn3(vec3 c) { return min(c.r, min(c.g, c.b)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{ vec3 c = diffuseColor.rgb; float sat = max(c.r, max(c.g, c.b)) - mn3(c), d = uTx;
  float lo = max(mn3(c), max(max(lum(vec2(d, 0.)), lum(vec2(-d, 0.))), max(lum(vec2(0., d)), lum(vec2(0., -d)))));
  lo = max(lo, max(max(lum(vec2(d, d) * .7), lum(vec2(-d, d) * .7)), max(lum(vec2(d, -d) * .7), lum(vec2(-d, -d) * .7))));
  vec2 w = vec2(vObj.y + .185, abs(vObj.z - (vObj.z > 0. ? .589 : -.613)));
  float wheel = (1. - smoothstep(.150, .162, length(w))) * smoothstep(.30, .36, abs(vObj.x));
  float k = smoothstep(.3, .46, lo) * (1. - smoothstep(.08, .14, sat)) * (1. - wheel);
  /* the white of the texture (linear ~.8) stands for the chosen colour itself */
  diffuseColor.rgb = mix(diffuseColor.rgb, uPaint * clamp(lo / .8, 0., 1.15), k);
}`);
  };
  m.customProgramCacheKey = () => 'silverline-body';
  return m;
}

/* an LED strip: the strip itself is flat light, and a row of soft points along it is the glow that spreads over the body.
   The glow fades out as the strip turns away, so it never shines through the car. */
function led(mesh, rgb, glowRgb, radius, power) {
  mesh.material = new T.MeshBasicMaterial({ color: new T.Color(...rgb), toneMapped: false });
  const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal;
  g.computeBoundingBox(); const bb = g.boundingBox, k = mesh.scale.x, n = Math.max(8, Math.round((bb.max.x - bb.min.x) * k / (radius * .3)));   // k: the quantized model keeps its scale on the node
  const sum = Array.from({ length: n }, () => ({ p: new T.Vector3(), q: new T.Vector3(), k: 0 })), v = new T.Vector3();
  for (let i = 0; i < P.count; i++) {
    const b = sum[Math.min(n - 1, Math.floor((P.getX(i) - bb.min.x) / (bb.max.x - bb.min.x) * n))];
    b.p.add(v.fromBufferAttribute(P, i)); b.q.add(v.fromBufferAttribute(N, i)); b.k++;
  }
  const pos = [], nor = [];
  for (const b of sum) if (b.k) { b.p.divideScalar(b.k); b.q.normalize(); b.p.addScaledVector(b.q, radius * .15 / k); pos.push(...b.p.toArray()); nor.push(...b.q.toArray()) }
  const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); pg.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  const pm = new T.ShaderMaterial({
    uniforms: { uScale: { value: 500 }, uR: { value: radius }, uC: { value: new T.Color(...glowRgb) }, uPow: { value: power } },
    vertexShader: `uniform float uScale, uR; varying float vFace;
void main() { vec4 mv = modelViewMatrix * vec4(position, 1.); vFace = smoothstep(.08, .45, dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv; gl_PointSize = 2. * uR * uScale / -mv.z; }`,
    fragmentShader: `uniform vec3 uC; uniform float uPow; varying float vFace;
void main() { float r2 = dot(gl_PointCoord - .5, gl_PointCoord - .5) * 4.; if (r2 > 1.) discard;
  float a = (exp(-r2 * 9.) * .55 + exp(-r2 * 3.2) * .45) * (1. - r2) * uPow * vFace; gl_FragColor = vec4(uC * a, a); }`,
    /* light is added to the colour; the alpha grows only as much as the glow covers, so off the car it stays a soft glow on the page */
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor,
    depthWrite: false, depthTest: false, transparent: true, toneMapped: false,
  });
  const pts = new T.Points(pg, pm); pts.renderOrder = 2; pts.frustumCulled = false; mesh.add(pts); return pm;
}

/* the soft shadow under the car, which turns with it */
function shadow(len, wid) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d');
  g.translate(128, 256); g.scale(1, 2);
  const r = g.createRadialGradient(0, 0, 0, 0, 0, 127); r.addColorStop(0, 'rgba(0,0,0,.62)'); r.addColorStop(.38, 'rgba(0,0,0,.42)'); r.addColorStop(.7, 'rgba(0,0,0,.12)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(-128, -128, 256, 256);
  const m = new T.Mesh(new T.PlaneGeometry(wid * 1.35, len * 1.22), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; return m;
}

export async function mount(host, hex, url) {
  const r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.toneMapping = T.AgXToneMapping; r.toneMappingExposure = 1; r.setClearColor(0, 0);       // Blender: AgX, exposure 0
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, .05, 20);
  /* Blender's Material Preview keeps its light fixed to the view, as here: the camera stays and the car turns */
  scene.environmentRotation.set(0, ENV_TURN, 0);
  const paint = { value: new T.Color(hex) };
  const [gl, env] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url), forest(r)]);
  scene.environment = env;
  const car = new T.Group(), model = gl.scene; car.add(model);
  const glows = [], meshes = []; model.traverse(o => { if (o.isMesh) meshes.push(o) });
  model.updateMatrixWorld(true); const b0 = new T.Box3().setFromObject(model), c0 = b0.getCenter(new T.Vector3()), k0 = 2 / b0.getSize(new T.Vector3()).z;
  for (const o of meshes) { const name = o.material.name || ''; o.geometry.computeBoundingBox();
    if (name.startsWith('Тонировка')) continue;                                                     // the glass as it is in Blender
    else if (name === 'Фара LED') glows.push(led(o, [1, 1, 1], [.82, .9, 1], .03, .18));               // the white front light bar
    else if (name.startsWith('Фонарь')) glows.push(led(o, [1, .02, .05], [1, .02, .04], .045, .7));  // the red tail lights
    else { const t = new T.Vector3().setFromMatrixPosition(o.matrixWorld);
      o.material = body(o.material, paint, { a: new T.Vector3().setFromMatrixScale(o.matrixWorld).x * k0, b: t.sub(c0).multiplyScalar(k0) }) } }
  const b = new T.Box3().setFromObject(model), size = b.getSize(new T.Vector3()), mid = b.getCenter(new T.Vector3());
  model.position.set(-mid.x, -b.min.y, -mid.z);
  const sh = shadow(size.z, size.x); sh.position.y = .002; car.add(sh);
  scene.add(car);

  const cv = r.domElement; cv.className = 'c3d'; cv.setAttribute('aria-label', 'Повернути автомобіль'); cv.setAttribute('role', 'img');
  let ang = START, vel = 0, drag = null, raf = 0, w = 0, h = 0;
  const frame = () => {
    const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return;
    if (W !== w || H !== h) { w = W; h = H; r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.setSize(W, H, false); cam.aspect = W / H;
      /* the car fills the width whatever the frame: the distance is found from the car's length */
      const d = Math.max(size.z * .585 / Math.tan(cam.fov * DEG / 2) / Math.min(cam.aspect, 2.1), size.y * 2.4);
      cam.position.set(0, size.y * 1.05 + d * .22, d); cam.lookAt(0, size.y * .42, 0); cam.updateProjectionMatrix();
      const s = H * r.getPixelRatio() * cam.projectionMatrix.elements[5] / 2; for (const g of glows) g.uniforms.uScale.value = s }
    car.rotation.y = ang; r.render(scene, cam);
  };
  /* left alone, the car turns slowly about its axis (a full turn in 40 s). A touch stops it; it starts again, easing in,
     2.5 s after the hand and the throw have come to rest. It does not turn when the system asks for less motion,
     and it stops drawing while the car is off screen or the page is hidden. */
  const SPIN = 9 * DEG, still = matchMedia('(prefers-reduced-motion: reduce)');
  let rest = performance.now(), last = 0, seen = true;
  const spinning = () => !still.matches && !drag && seen && !document.hidden && cv.isConnected;
  const tick = now => { raf = 0; const dt = last ? Math.min((now - last) / 1000, .05) : 0; last = now; let more = false;
    if (!drag && Math.abs(vel) > 1e-4) { ang += vel; vel *= .93; rest = now; more = true }
    else if (spinning()) { const k = Math.min(Math.max((now - rest - 2500) / 1600, 0), 1); ang += SPIN * dt * k * k * (3 - 2 * k); more = true }
    frame(); if (more) raf = requestAnimationFrame(tick); else last = 0 };
  const draw = () => { if (!raf) raf = requestAnimationFrame(tick) };
  new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; if (seen) draw() }).observe(cv);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) draw() });
  still.addEventListener?.('change', draw);
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, t: e.timeStamp, a: ang, id: e.pointerId, moved: false }; vel = 0 });
  cv.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 4) { drag.moved = true; cv.setPointerCapture(e.pointerId) }
    if (!drag.moved) return; const na = drag.a + dx * .011, dt = Math.max(e.timeStamp - (drag.lt || drag.t), 1);
    vel = (na - ang) / dt * 16; ang = na; drag.lt = e.timeStamp; draw() });
  const up = e => { if (!drag || e.pointerId !== drag.id) return; drag = null; vel = Math.max(-.12, Math.min(.12, vel)); rest = performance.now(); draw() };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { ang += (e.key === 'ArrowLeft' ? -12 : 12) * DEG; rest = performance.now(); draw(); e.preventDefault() } });
  cv.tabIndex = 0;
  const ro = new ResizeObserver(draw); ro.observe(host);
  rest = performance.now() - 2500;      // on arrival the turn begins at once, easing in
  return {
    canvas: cv,
    attach(el) { if (host !== el) { ro.unobserve(host); host = el; ro.observe(el) } el.appendChild(cv); w = 0; draw() },
    turn(a) { ang = START + a * DEG; vel = 0; frame() },
    color(x) { paint.value.set(x); draw() },
    light(a) { scene.environmentRotation.y = a; draw() },
    draw,
  };
}
