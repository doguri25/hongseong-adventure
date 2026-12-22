// Small effects (spec §6 효과): one fixed pool of at most MAX_PARTICLES shared by every effect, drawn as two
// THREE.Points: stars and soft puffs. The arrival sparkle shines and ignores fog, so it shows from afar;
// dust and cloud trails (phase 3b task 2) blend normally under the fog. Neither writes depth.
// The pool is plain typed arrays (no Three.js): emit copies a particle in (the oldest one makes room when the pool is
// full), stepPool ages and moves them with exact constant-gravity motion, so a burst looks the same at any frame rate,
// and retires the dead ones by swap-remove. Nothing is allocated per frame. 움직임 줄이기 (reduced) emits nothing and
// clears what is alive; the low quality tier halves the emission and the cap. Dust and trails leave a puff every `gap`
// metres of the way (the car does 312 m/s, the jet 1248: by time alone they were strung out as single dots), each born at
// its own moment of the step and placed along the vehicle's path for it.
import * as THREE from 'three';
import { toRender } from '../frame.js';
import { speedMax } from '../sim/player.js';
import { CAR_LENGTH, SUPERCAR_LENGTH } from './actors.js';

export const MAX_PARTICLES = 600;
// kind: which Points draws a particle (sparkle: the shining one; dust, cloud: normal blending) and what Task 2 emits
export const KIND = { sparkle: 0, dust: 1, cloud: 2 };
export const GRAVITY = 9;   // m/s²
// All sizes are to the scale of the game's figures (24 m tall) and cars (39 m long), not of real ones.
// The arrival sparkle: `count` stars burst from `low` to `high` m above the place's ground, rise rise[0]..rise[1] m/s with
// up to `spread` m/s sideways from within `radius` m of the pin, fall under GRAVITY and fade over `life` s. Sizes shrink
// from size[0]..size[1] to `shrink` of that. Colour: the pin colour mixed white[0]..white[1] of the way to white (linear),
// around a white core (FS).
export const SPARKLE = { count: 40, life: 1.2, low: 2, high: 30, rise: [10, 30], spread: 26, radius: 10, size: [7, 15], shrink: 0.3, white: [0.06, 0.15] };
// Car dust: car and supercar on the ground above `from` x speedMax leave a puff every `gap` m, from the two rear corners
// in turn, up to `stray` m off to a side; each grows size[0] -> size[1] m (give or take `vary`) and fades from `alpha` over `life` s, drifting up
// rise[0]..rise[1] m/s and up to `spread` m/s sideways. Colour: `color` (sRGB).
export const DUST = { gap: 4, from: 0.35, life: 0.9, size: [22, 38], vary: 0.35, alpha: 0.3, color: '#d8c8a4', rise: [1, 6], spread: 6, stray: 4 };
// Plane cloud trail: flying above `from` x speedMax, each wingtip leaves a white puff every gap[mode] m, growing
// size[mode][0] -> size[mode][1] m and fading from `alpha` over `life` s, left in the air where it was made.
export const TRAIL = { gap: { slowplane: 6, plane: 14 }, from: 0.5, life: 1.6, size: { slowplane: [8, 20], plane: [14, 36] }, vary: 0.2, alpha: 0.6 };
// Where they leave, in metres in the vehicle's own frame (Actors: models point down -Z, rotation.y = -heading): `back`
// behind its centre, `side` out to either side, `up` above player.h. Cars: the rear corners of Actors' CAR_LENGTH /
// SUPERCAR_LENGTH models (fitted by length only: the width is its fallback car's 0.46 of the length). Planes, from the
// models' own numbers (actors.js): makeSlowPlane's wingtips (outer edge x 6.3, trailing edge z -0.04, y 1.05; scale 9)
// and makeJet's (x 0.6 + 7.6, trailing edge z 3.4, y -0.2; scale 8.5).
export const EMITTER = {
  car: { back: CAR_LENGTH / 2, side: CAR_LENGTH * 0.23, up: 1.5 },
  supercar: { back: SUPERCAR_LENGTH / 2, side: SUPERCAR_LENGTH * 0.23, up: 1.5 },
  slowplane: { back: -0.04 * 9, side: 6.3 * 9, up: 1.05 * 9 },
  plane: { back: 3.4 * 8.5, side: 8.2 * 8.5, up: -0.2 * 8.5 },
};
const LOW_SCALE = 0.5;     // low quality: half the emission and half the cap,
const LOW_SIZE = 1.4;      // the puffs larger, so that they still close up
const DUST_LIFT = 0.3;     // a dust puff sits on the ground: its centre this share of its size higher, or the road would cut it off
const RETIRE_EPS = 1e-4;   // ages are float32 sums: a particle retires within 0.1 ms of its life
const MAX_STEP = 0.5;      // s, the longest particle step: a slow device's frames come 0.2-0.7 s apart; a hidden tab's gap is cut
const MIN_PX = 0.008;      // the sparkle's smallest point, as a share of the viewport height, so it shows from afar
const MAX_PX = 0.3;        // and the largest point of all, so that a puff in front of the camera does not fill the picture
const TAU = Math.PI * 2, clamp01 = (v) => Math.max(0, Math.min(1, v));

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

const isCar = (m) => m === 'car' || m === 'supercar';
const isFlying = (m) => m === 'slowplane' || m === 'plane';   // as travel.js: sim/player.js does not export its own
const ratio = (p) => { const top = speedMax(p); return top > 0 ? (p.speed || 0) / top : 0; };
/** Metres from one dust puff to the next: car or supercar (always on the ground) above DUST.from x speedMax; else 0: none. */
export function dustGap(p) { return p && isCar(p.mode) && ratio(p) > DUST.from ? DUST.gap : 0; }
/** Metres from one cloud puff to the next at each wingtip: flying above TRAIL.from x speedMax; else 0: none. */
export function trailGap(p) { return p && isFlying(p.mode) && ratio(p) > TRAIL.from ? TRAIL.gap[p.mode] : 0; }

// The render frame is the game frame moved by toRender (frame.js); its offset is read once, so the per-frame emission
// allocates nothing.
const [OX, OZ] = toRender(0, 0);
const DUST_RGB = new THREE.Color(DUST.color);   // linear, as the sparkle's tint
// dust and trails' reused particle
const puff = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size0: 0, size1: 0, alpha0: 0, r: 0, g: 0, b: 0, kind: 0, fall: 0 };
// puff.x/y/z = the point (side, up, back) of a vehicle centred at cx, cy, cz with heading cos/sin (ch, sh) and bank
// cos/sin (cb, sb): the bank (Actors' rotation.z) turns the wing about the nose-tail axis, then the heading turns it
// about the vertical: right = (cos h, sin h), back = (-sin h, cos h) on the ground plane.
function place(cx, cy, cz, side, up, back, ch, sh, cb, sb) {
  const lx = side * cb - up * sb, ly = side * sb + up * cb;
  puff.x = cx + ch * lx - sh * back; puff.y = cy + ly; puff.z = cz + sh * lx + ch * back;
}

// ---------- drawing
// Sizes are world metres: the Three.js points attenuation (scale / -z, scale = half the viewport height), times
// projectionMatrix[1][1] = 1 / tan(fov / 2) so a 3 m particle covers what 3 m of the world does at that distance.
const VS = /* glsl */`
uniform float uScale;
uniform float uMinPx;
uniform float uMaxPx;
attribute float psize;
attribute vec4 tint;
varying vec4 vTint;
#include <fog_pars_vertex>
void main() {
  vTint = tint;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = clamp(psize * projectionMatrix[1][1] * uScale / -mvPosition.z, uMinPx, uMaxPx);
  #include <fog_vertex>
}`;
const FS = /* glsl */`
uniform sampler2D uMap;
varying vec4 vTint;
#include <fog_pars_fragment>
void main() {
  float shape = texture2D(uMap, gl_PointCoord).a, a = vTint.a * shape;
  if (a < 0.003) discard;
  #ifdef SPARK
    gl_FragColor = vec4(mix(vTint.rgb * 1.3, vec3(1.3), 1.0 - smoothstep(0.03, 0.13, length(gl_PointCoord - 0.5))), a);   // a white heart, points in the pin's colour
  #else
    gl_FragColor = vec4(vTint.rgb, a);
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  #ifdef SPARK
    gl_FragColor.rgb *= a;   // premultiplied: it shines at night and still covers the bright ground by day
  #endif
}`;

// The two shapes, in the alpha channel (the colour is each particle's own): a soft puff, and a four-pointed star in a
// faint glow.
const stops = (gr, list) => { for (const [at, a] of list) gr.addColorStop(at, `rgba(255,255,255,${a})`); return gr; };
function shapeTexture(star) {
  const c = document.createElement('canvas'), S = 64; c.width = c.height = S * 2;
  const g = c.getContext('2d');
  g.fillStyle = stops(g.createRadialGradient(S, S, 0, S, S, S), star ? [[0, 0.75], [0.2, 0.4], [0.5, 0.1], [1, 0]] : [[0, 1], [0.2, 0.8], [0.4, 0.44], [0.6, 0.18], [0.8, 0.04], [1, 0]]);
  g.fillRect(0, 0, S * 2, S * 2);
  if (star) {
    g.fillStyle = stops(g.createRadialGradient(S, S, 0, S, S, S), [[0, 1], [0.5, 0.95], [1, 0.1]]);
    g.beginPath(); g.moveTo(S, 0);
    for (const [x, y] of [[2, 1], [1, 2], [0, 1], [1, 0]]) g.quadraticCurveTo(S, S, x * S, y * S);
    g.fill();
  }
  return new THREE.CanvasTexture(c);
}

const viewport = new THREE.Vector4();
// the viewport being drawn (the post chain's render target, or the canvas) sets the point scale
function fitViewport(renderer, scene, camera, geometry, material) {
  const h = renderer.getCurrentViewport(viewport).w;
  material.uniforms.uScale.value = h * 0.5;
  material.uniforms.uMinPx.value = h * material.userData.minPx;
  material.uniforms.uMaxPx.value = h * MAX_PX;
}

function makePoints(spark) {
  const geo = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['psize', 1], ['tint', 4]]) {
    geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * size), size).setUsage(THREE.DynamicDrawUsage));
  }
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: null }, uScale: { value: 400 }, uMinPx: { value: 0 }, uMaxPx: { value: 400 } }]),
    vertexShader: VS, fragmentShader: FS, defines: spark ? { SPARK: '' } : {},
    transparent: true, depthWrite: false, fog: !spark,
    ...(spark && { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }),
  });
  mat.uniforms.uMap.value = shapeTexture(spark);
  mat.userData.minPx = spark ? MIN_PX : 0;
  const pts = new THREE.Points(geo, mat);
  pts.name = spark ? 'sparkle' : 'dust-cloud';
  pts.frustumCulled = false;   // the particles move every frame; the bounds are never recomputed
  pts.renderOrder = spark ? 9 : 4;   // the sparkle with the pins (places.js); dust and cloud after the villagers' far drawings (3)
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
    this.points = { add: makePoints(true), soft: makePoints(false) };
    this.group = new THREE.Group(); this.group.name = 'effects'; this.group.add(this.points.add, this.points.soft);
    scene.add(this.group);
    this.lastT = null;
    this.tint = new THREE.Color(); this.at = [0, 0, 0];
    // where the vehicle was last frame (render frame; mode null: nothing to spread along yet), the emission
    // accumulators (puffs owed) and which rear corner puffs next
    this.src = { mode: null, X: 0, Y: 0, Z: 0 };
    this.acc = { dust: 0, trail: 0 };
    this.corner = 0;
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
    if (this._reduced) { this.pool.live = 0; this._forget(); this._draw(); }
  }

  /** q: a QUALITY tier ('high' | 'medium' | 'low'); low halves the emission and the cap. */
  setQuality(q) {
    this.quality = q;
    this.scale = q === 'low' ? LOW_SCALE : 1; this.puffs = q === 'low' ? LOW_SIZE : 1;
    setCap(this.pool, Math.floor(MAX_PARTICLES * this.scale));
    this._draw();
  }

  /** The same burst at a spot of the render frame, in `color` (class play's boxes and chests) -> how many particles. */
  shine(X, Y, Z, color) {
    if (this._reduced) return 0;
    this.at[0] = X; this.at[1] = Y; this.at[2] = Z;
    return burst(this.pool, this.at, this.tint.set(color), this.rng, Math.round(SPARKLE.count * this.scale));
  }

  /** An arrival at `place` (one of PlaceLayer.places) -> how many particles it emitted. */
  sparkle(place) {
    if (this._reduced || !place) return 0;
    const it = this.places?.item(place.id);
    if (!it) return 0;
    return this.shine(it.X, it.groundY, it.Z, it.color);
  }

  /**
   * One frame: step the particles and draw them. dt is the game's clamped frame step; t the frame clock (s). The
   * particles step by the real time between frames, up to MAX_STEP (as the post chain's flash fades), so behind a
   * dialog, where the world renders at 10 fps with dt clamped to 0.05, a sparkle still lasts its 1.2 s; the first frame
   * (and a clock that did not move) steps by dt. Particles emitted this frame (the arrival comes first, in simulate)
   * are not stepped: they are drawn where they were born. player: for the dust and trails, emitted by the same step
   * (null: none, as main.js passes during the ferry voyage).
   */
  update(player, dt, t) {
    const real = this.lastT === null ? 0 : t - this.lastT;
    this.lastT = t;
    if (this._reduced) return;
    const step = real > 0 ? Math.min(real, MAX_STEP) : dt;
    this._emit(player, step);
    if (!this.pool.live && !this.points.add.visible && !this.points.soft.visible) return;
    stepPool(this.pool, step, GRAVITY, 0);
    this._draw();
  }

  // nothing to spread along and nothing owed: the next emitting frame starts afresh
  _forget() { this.src.mode = null; this.acc.dust = this.acc.trail = 0; }

  // Dust and trails for one step of `step` s. Only a vehicle that moved since the last frame emits (the world paused
  // behind a dialog still renders, at 10 fps, with the player standing still); a new mode or a jump further than the
  // vehicle could go in MAX_STEP (a teleport) starts afresh, so no puffs are strung across it.
  _emit(p, step) {
    if (!p) { this._forget(); return; }
    const s = this.src, X = p.x + OX, Y = p.h || 0, Z = p.y + OZ;
    const x0 = s.X, y0 = s.Y, z0 = s.Z, jump = s.mode !== p.mode || Math.hypot(X - x0, Z - z0) > speedMax(p) * MAX_STEP;
    s.mode = p.mode; s.X = X; s.Y = Y; s.Z = Z;
    const dust = dustGap(p), trail = trailGap(p), moved = Math.hypot(X - x0, Y - y0, Z - z0);
    if (!dust) this.acc.dust = 0;
    if (!trail) this.acc.trail = 0;
    if (jump) { this.acc.dust = this.acc.trail = 0; return; }
    if (!moved) return;
    if (dust) this.acc.dust = this._spawn(KIND.dust, this.acc.dust, moved / dust * this.scale, step, p, x0, y0, z0);
    if (trail) this.acc.trail = this._spawn(KIND.cloud, this.acc.trail, moved / trail * this.scale, step, p, x0, y0, z0);
  }

  // Emit the `owe` puffs of the way from (x0, y0, z0) to here, done in `step` s, given `acc` already owed -> what is owed
  // after. The j-th came (j - acc) / owe of the way: it is placed there and given the age it has reached by the frame's
  // end, so the spacing is the same at every frame rate and a stall spreads its puffs along the path.
  _spawn(kind, acc, owe, step, p, x0, y0, z0) {
    const total = acc + owe, n = Math.floor(total + 1e-9);
    if (n <= 0) return total;
    const s = this.src, E = EMITTER[p.mode], h = p.heading || 0, ch = Math.cos(h), sh = Math.sin(h);
    const bank = kind === KIND.cloud ? p.bank || 0 : 0, cb = Math.cos(bank), sb = Math.sin(bank), rng = this.rng;
    for (let j = 1; j <= n; j++) {
      const f = clamp01((j - acc) / owe), age = step * (1 - f);
      const cx = x0 + (s.X - x0) * f, cy = y0 + (s.Y - y0) * f, cz = z0 + (s.Z - z0) * f;
      if (kind === KIND.dust) {
        const D = DUST, off = (rng() * 2 - 1) * D.stray;
        place(cx, cy, cz, ((this.corner ^= 1) ? E.side : -E.side) + off, E.up, E.back, ch, sh, 1, 0);
        const ang = rng() * TAU, sp = Math.sqrt(rng()) * D.spread;
        puff.vx = Math.cos(ang) * sp; puff.vz = Math.sin(ang) * sp; puff.vy = D.rise[0] + rng() * (D.rise[1] - D.rise[0]);
        const k = this.puffs * (1 + (rng() * 2 - 1) * D.vary);
        puff.life = D.life; puff.size0 = D.size[0] * k; puff.size1 = D.size[1] * k; puff.alpha0 = D.alpha;
        puff.r = DUST_RGB.r; puff.g = DUST_RGB.g; puff.b = DUST_RGB.b; puff.kind = KIND.dust; puff.fall = 0;
        this._born(age);
      } else {
        const size = TRAIL.size[p.mode], k = this.puffs * (1 + (rng() * 2 - 1) * TRAIL.vary);
        puff.vx = puff.vy = puff.vz = 0;
        puff.life = TRAIL.life; puff.size0 = size[0] * k; puff.size1 = size[1] * k; puff.alpha0 = TRAIL.alpha;
        puff.r = puff.g = puff.b = 1; puff.kind = KIND.cloud; puff.fall = 0;
        for (let side = -1; side <= 1; side += 2) { place(cx, cy, cz, side * E.side, E.up, E.back, ch, sh, cb, sb); this._born(age); }   // both wingtips
      }
    }
    return total - n;
  }

  // emit `puff` as it is `age` s after its birth (it moved on at its velocity; stepPool's firstDt 0 keeps that age)
  _born(age) {
    puff.x += puff.vx * age; puff.y += puff.vy * age; puff.z += puff.vz * age;
    const i = emit(this.pool, puff);
    if (i >= 0) this.pool.age[i] = age;
  }

  // copy the live particles into the two Points' attributes: size and alpha follow each one's age
  _draw() {
    const P = this.pool, add = this.points.add, soft = this.points.soft;
    const A = add.geometry.attributes, S = soft.geometry.attributes;
    let na = 0, ns = 0;
    for (let i = 0; i < P.live; i++) {
      const spark = P.kind[i] === KIND.sparkle, B = spark ? A : S, j = spark ? na++ : ns++;
      const u = P.age[i] / P.life[i], i3 = i * 3, j3 = j * 3, j4 = j * 4, pos = B.position.array, tint = B.tint.array;
      const size = P.size0[i] + (P.size1[i] - P.size0[i]) * u;
      pos[j3] = P.pos[i3]; pos[j3 + 1] = P.pos[i3 + 1] + (P.kind[i] === KIND.dust ? size * DUST_LIFT : 0); pos[j3 + 2] = P.pos[i3 + 2];
      B.psize.array[j] = size;
      tint[j4] = P.color[i3]; tint[j4 + 1] = P.color[i3 + 1]; tint[j4 + 2] = P.color[i3 + 2];
      tint[j4 + 3] = P.alpha0[i] * (1 - u);
    }
    finish(add, na); finish(soft, ns);
  }
}
