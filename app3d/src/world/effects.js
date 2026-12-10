// Small effects (spec §6 효과): one fixed pool of at most MAX_PARTICLES shared by every effect, drawn as two
// THREE.Points with one radial-gradient texture. The arrival sparkle adds light and ignores fog, so it shows from afar;
// dust and cloud trails (phase 3b task 2) blend normally under the fog. Neither writes depth.
// The pool is plain typed arrays (no Three.js): emit copies a particle in (the oldest one makes room when the pool is
// full), stepPool ages and moves them with exact constant-gravity motion, so a burst looks the same at any frame rate,
// and retires the dead ones by swap-remove. Nothing is allocated per frame. 움직임 줄이기 (reduced) emits nothing and
// clears what is alive; the low quality tier halves the emission and the cap.
import * as THREE from 'three';

export const MAX_PARTICLES = 600;
// kind: which Points draws a particle (sparkle: additive; dust, cloud: normal blending) and what Task 2 emits
export const KIND = { sparkle: 0, dust: 1, cloud: 2 };
export const GRAVITY = 9;   // m/s²
// The arrival sparkle (plan Design calls): `count` particles burst from `low` to `high` m above the place's ground,
// rise rise[0]..rise[1] m/s with up to `spread` m/s sideways from within `radius` m of the pin, fall under GRAVITY and
// fade over `life` s. Sizes (world metres) shrink from size[0]..size[1] to `shrink` of that. Colour: the pin colour
// mixed white[0]..white[1] of the way to white (linear).
export const SPARKLE = { count: 40, life: 1.2, low: 2, high: 30, rise: [8, 20], spread: 3, radius: 2.5, size: [2.2, 3.6], shrink: 0.35, white: [0.2, 0.6] };
const LOW_SCALE = 0.5;     // low quality: half the emission and half the cap
const RETIRE_EPS = 1e-4;   // ages are float32 sums: a particle retires within 0.1 ms of its life
const MAX_STEP = 0.5;      // s, the longest particle step: a slow device's frames come 0.2-0.7 s apart; a hidden tab's gap is cut
const MIN_PX = 0.004;      // the sparkle's smallest point, as a share of the viewport height, so it shows from afar
const TAU = Math.PI * 2;

/** A pool of `cap` particles: typed arrays (pos, vel and color are xyz / rgb triples) and `live`, the packed count. */
export function createPool(cap = MAX_PARTICLES) {
  return {
    cap, live: 0,
    pos: new Float32Array(cap * 3), vel: new Float32Array(cap * 3),
    age: new Float32Array(cap), life: new Float32Array(cap),
    size0: new Float32Array(cap), size1: new Float32Array(cap), alpha0: new Float32Array(cap),
    color: new Float32Array(cap * 3), kind: new Uint8Array(cap),
    fall: new Float32Array(cap),   // how much of the gravity a particle feels (sparkle 1; drifting dust or cloud 0)
    fresh: new Uint8Array(cap),    // emitted since the last step (stepPool's firstDt)
  };
}

/** Lower or restore the live limit (at most what was allocated); particles above it go at once. */
export function setCap(pool, cap) {
  pool.cap = Math.max(0, Math.min(cap, pool.life.length));
  if (pool.live > pool.cap) pool.live = pool.cap;
}

// the particle that has lived longest
function oldest(pool) {
  let k = 0, a = -1;
  for (let i = 0; i < pool.live; i++) if (pool.age[i] > a) { a = pool.age[i]; k = i; }
  return k;
}

/**
 * Emit one particle -> its index (-1 with no room at all). p: {x, y, z, vx, vy, vz (render frame, m and m/s), life (s),
 * size0, size1 (m, start and end), alpha0, r, g, b (linear), kind, fall}; missing fields take plain defaults. The
 * fields are copied, so a caller can reuse one object. A full pool gives the oldest particle's slot.
 */
export function emit(pool, p) {
  if (pool.cap <= 0) return -1;
  let i = pool.live;
  if (i < pool.cap) pool.live++; else i = oldest(pool);
  const i3 = i * 3;
  pool.pos[i3] = p.x ?? 0; pool.pos[i3 + 1] = p.y ?? 0; pool.pos[i3 + 2] = p.z ?? 0;
  pool.vel[i3] = p.vx ?? 0; pool.vel[i3 + 1] = p.vy ?? 0; pool.vel[i3 + 2] = p.vz ?? 0;
  pool.age[i] = 0; pool.life[i] = p.life ?? 1;
  pool.size0[i] = p.size0 ?? 1; pool.size1[i] = p.size1 ?? p.size0 ?? 1; pool.alpha0[i] = p.alpha0 ?? 1;
  pool.color[i3] = p.r ?? 1; pool.color[i3 + 1] = p.g ?? 1; pool.color[i3 + 2] = p.b ?? 1;
  pool.kind[i] = p.kind ?? KIND.sparkle; pool.fall[i] = p.fall ?? 1; pool.fresh[i] = 1;
  return i;
}

// swap-remove: the last live particle moves, whole, into slot i
function retire(pool, i) {
  const j = --pool.live;
  if (i === j) return;
  const i3 = i * 3, j3 = j * 3, { pos, vel, color } = pool;
  pos[i3] = pos[j3]; pos[i3 + 1] = pos[j3 + 1]; pos[i3 + 2] = pos[j3 + 2];
  vel[i3] = vel[j3]; vel[i3 + 1] = vel[j3 + 1]; vel[i3 + 2] = vel[j3 + 2];
  color[i3] = color[j3]; color[i3 + 1] = color[j3 + 1]; color[i3 + 2] = color[j3 + 2];
  pool.age[i] = pool.age[j]; pool.life[i] = pool.life[j];
  pool.size0[i] = pool.size0[j]; pool.size1[i] = pool.size1[j]; pool.alpha0[i] = pool.alpha0[j];
  pool.kind[i] = pool.kind[j]; pool.fall[i] = pool.fall[j]; pool.fresh[i] = pool.fresh[j];
}

/**
 * Age every live particle by dt and move it: straight lines plus `gravity` (m/s², down) times its fall factor,
 * integrated exactly, so the path does not depend on the step size. A particle whose age reaches its life is retired
 * and the live ones stay packed in 0..live-1. Particles emitted since the last step take `firstDt` instead (the layer
 * passes 0: one born this frame is drawn where it was born, not aged by the time before its birth).
 */
export function stepPool(pool, dt, gravity = GRAVITY, firstDt = dt) {
  const { pos, vel, age, life, fall, fresh } = pool;
  let i = 0;
  while (i < pool.live) {
    const h = fresh[i] ? firstDt : dt;
    fresh[i] = 0;
    const a = age[i] + h;
    if (a >= life[i] - RETIRE_EPS) { retire(pool, i); continue; }   // slot i now holds the moved particle: step it
    age[i] = a;
    const i3 = i * 3, g = gravity * fall[i];
    pos[i3] += vel[i3] * h;
    pos[i3 + 1] += (vel[i3 + 1] - 0.5 * g * h) * h;
    pos[i3 + 2] += vel[i3 + 2] * h;
    vel[i3 + 1] -= g * h;
    i++;
  }
}

// burst's reused particle
const spark = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size0: 0, size1: 0, alpha0: 0, r: 0, g: 0, b: 0, kind: 0, fall: 0 };
/**
 * The arrival sparkle (SPARKLE) at `at` = [X, groundY, Z] in the render frame, tinted from `color` ({r, g, b}, linear:
 * a THREE.Color) towards white -> how many it emitted. rng() in [0, 1); `count` lets low quality halve it.
 */
export function burst(pool, at, color, rng = Math.random, count = SPARKLE.count) {
  const S = SPARKLE, p = spark;
  let n = 0;
  for (let k = 0; k < count; k++) {
    const ang = rng() * TAU, rad = Math.sqrt(rng()) * S.radius, dir = rng() * TAU, side = rng() * S.spread;
    p.x = at[0] + Math.cos(ang) * rad; p.z = at[2] + Math.sin(ang) * rad;
    p.y = at[1] + S.low + rng() * (S.high - S.low);
    p.vx = Math.cos(dir) * side; p.vz = Math.sin(dir) * side;
    p.vy = S.rise[0] + rng() * (S.rise[1] - S.rise[0]);
    p.life = S.life;
    p.size0 = S.size[0] + rng() * (S.size[1] - S.size[0]); p.size1 = p.size0 * S.shrink; p.alpha0 = 1;
    const w = S.white[0] + rng() * (S.white[1] - S.white[0]);
    p.r = color.r + (1 - color.r) * w; p.g = color.g + (1 - color.g) * w; p.b = color.b + (1 - color.b) * w;
    p.kind = KIND.sparkle; p.fall = 1;
    if (emit(pool, p) >= 0) n++;
  }
  return n;
}

// ---------- drawing
// Sizes are world metres: the Three.js points attenuation (scale / -z, scale = half the viewport height), times
// projectionMatrix[1][1] = 1 / tan(fov / 2) so a 3 m particle covers what 3 m of the world does at that distance.
const VS = /* glsl */`
uniform float uScale;
uniform float uMinPx;
attribute float psize;
attribute vec4 tint;
varying vec4 vTint;
#include <fog_pars_vertex>
void main() {
  vTint = tint;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = max(psize * projectionMatrix[1][1] * uScale / -mvPosition.z, uMinPx);
  #include <fog_vertex>
}`;
const FS = /* glsl */`
uniform sampler2D uMap;
varying vec4 vTint;
#include <fog_pars_fragment>
void main() {
  vec4 tex = texture2D(uMap, gl_PointCoord);
  float a = vTint.a * tex.a;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vTint.rgb * tex.rgb, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// a soft white dot: bright core, fading edge (tinted per particle)
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.8)');
  gr.addColorStop(0.55, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const viewport = new THREE.Vector4();
// the viewport being drawn (the post chain's render target, or the canvas) sets the point scale
function fitViewport(renderer, scene, camera, geometry, material) {
  const h = renderer.getCurrentViewport(viewport).w;
  material.uniforms.uScale.value = h * 0.5;
  material.uniforms.uMinPx.value = h * material.userData.minPx;
}

function makePoints(map, additive) {
  const geo = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['psize', 1], ['tint', 4]]) {
    geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * size), size).setUsage(THREE.DynamicDrawUsage));
  }
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: null }, uScale: { value: 400 }, uMinPx: { value: 0 } }]),
    vertexShader: VS, fragmentShader: FS,
    transparent: true, depthWrite: false, fog: !additive, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  mat.uniforms.uMap.value = map;   // after the merge, which clones textures: both Points share this one
  mat.userData.minPx = additive ? MIN_PX : 0;
  const pts = new THREE.Points(geo, mat);
  pts.name = additive ? 'sparkle' : 'dust-cloud';
  pts.frustumCulled = false;   // the particles move every frame; the bounds are never recomputed
  pts.renderOrder = additive ? 9 : 4;   // the sparkle with the pins (places.js); dust and cloud after the explorer's sprite (3)
  pts.visible = false;
  pts.onBeforeRender = fitViewport;
  return pts;
}

// show the first n points of a Points. The whole buffers go up (19 KB at most): an update range would have Three.js
// sort the ranges with a new closure on every upload.
function finish(pts, n) {
  pts.geometry.setDrawRange(0, n);
  pts.visible = n > 0;
  if (!n) return;
  const at = pts.geometry.attributes;
  at.position.needsUpdate = at.psize.needsUpdate = at.tint.needsUpdate = true;
}

/**
 * The effects layer. scene: the THREE.Scene. options: reduced (움직임 줄이기, live through `reduced`), quality (a
 * QUALITY tier: 'low' halves the emission and the cap; setQuality changes it), places (world/places.js PlaceLayer:
 * item(id) gives the place's own render spot {X, Z, groundY} and pin colour), rng (for tests; Math.random).
 */
export class EffectsLayer {
  constructor(scene, { reduced = false, quality = 'high', places = null, rng = Math.random } = {}) {
    this.places = places; this.rng = rng;
    this.pool = createPool(MAX_PARTICLES);
    const map = dotTexture();
    this.points = { add: makePoints(map, true), soft: makePoints(map, false) };
    this.group = new THREE.Group(); this.group.name = 'effects'; this.group.add(this.points.add, this.points.soft);
    scene.add(this.group);
    this.lastT = null;
    this.tint = new THREE.Color(); this.at = [0, 0, 0];
    this._reduced = false;
    this.reduced = reduced;
    this.setQuality(quality);
  }

  /** Live particles (the smoke reads this through window.__hs3d.effects). */
  get live() { return this.pool.live; }

  get reduced() { return this._reduced; }
  /** 움직임 줄이기: on, nothing is emitted and every live particle goes at once. */
  set reduced(v) {
    this._reduced = !!v;
    if (this._reduced) { this.pool.live = 0; this._draw(); }
  }

  /** q: a QUALITY tier ('high' | 'medium' | 'low'); low halves the emission and the cap. */
  setQuality(q) {
    this.quality = q;
    this.scale = q === 'low' ? LOW_SCALE : 1;
    setCap(this.pool, Math.floor(MAX_PARTICLES * this.scale));
    this._draw();
  }

  /** An arrival at `place` (one of PlaceLayer.places) -> how many particles it emitted. */
  sparkle(place) {
    if (this._reduced || !place) return 0;
    const it = this.places?.item(place.id);
    if (!it) return 0;
    this.at[0] = it.X; this.at[1] = it.groundY; this.at[2] = it.Z;
    return burst(this.pool, this.at, this.tint.set(it.color), this.rng, Math.round(SPARKLE.count * this.scale));
  }

  /**
   * One frame: step the particles and draw them. dt is the game's clamped frame step; t the frame clock (s). The
   * particles step by the real time between frames, up to MAX_STEP (as the post chain's flash fades), so behind a
   * dialog, where the world renders at 10 fps with dt clamped to 0.05, a sparkle still lasts its 1.2 s; the first frame
   * (and a clock that did not move) steps by dt. Particles emitted this frame (the arrival comes first, in simulate)
   * are not stepped: they are drawn where they were born. player: for the dust and trails.
   */
  update(player, dt, t) {
    const real = this.lastT === null ? 0 : t - this.lastT;
    this.lastT = t;
    if (this._reduced || (!this.pool.live && !this.points.add.visible && !this.points.soft.visible)) return;
    stepPool(this.pool, real > 0 ? Math.min(real, MAX_STEP) : dt, GRAVITY, 0);
    this._draw();
  }

  // copy the live particles into the two Points' attributes: size and alpha follow each one's age
  _draw() {
    const P = this.pool, add = this.points.add, soft = this.points.soft;
    const A = add.geometry.attributes, S = soft.geometry.attributes;
    let na = 0, ns = 0;
    for (let i = 0; i < P.live; i++) {
      const additive = P.kind[i] === KIND.sparkle, B = additive ? A : S, j = additive ? na++ : ns++;
      const u = P.age[i] / P.life[i], i3 = i * 3, j3 = j * 3, j4 = j * 4, pos = B.position.array, tint = B.tint.array;
      pos[j3] = P.pos[i3]; pos[j3 + 1] = P.pos[i3 + 1]; pos[j3 + 2] = P.pos[i3 + 2];
      B.psize.array[j] = P.size0[i] + (P.size1[i] - P.size0[i]) * u;
      tint[j4] = P.color[i3]; tint[j4 + 1] = P.color[i3 + 1]; tint[j4 + 2] = P.color[i3 + 2];
      tint[j4 + 3] = P.alpha0[i] * (1 - u);
    }
    finish(add, na); finish(soft, ns);
  }
}
