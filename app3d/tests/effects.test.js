import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MAX_PARTICLES, KIND, GRAVITY, SPARKLE, DUST, TRAIL, EMITTER, createPool, emit, stepPool, burst, dustGap, trailGap, EffectsLayer } from '../src/world/effects.js';
import { PlaceLayer, TYPE_COLOR } from '../src/world/places.js';
import { speedMax } from '../src/sim/player.js';
import { toRender } from '../src/frame.js';

// A 2D-canvas stand-in: the layer paints its particle texture (and PlaceLayer its pins) on canvases (no DOM in Node).
const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {}, width: 10 })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

// a small seeded generator (mulberry32), so a burst is the same at every frame rate
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const ys = (pool) => Array.from({ length: pool.live }, (_, i) => pool.pos[i * 3 + 1]);
const meanY = (pool) => ys(pool).reduce((s, y) => s + y, 0) / Math.max(1, pool.live);
const WHITE = { r: 1, g: 1, b: 1 };
const player = { x: 0, y: 0, h: 0, mode: 'walk', speed: 0, heading: 0 };

test('emit fills up to the cap and then replaces the oldest', () => {
  assert.equal(MAX_PARTICLES, 600);
  assert.equal(createPool().cap, MAX_PARTICLES);
  const pool = createPool(4);
  assert.equal(pool.cap, 4); assert.equal(pool.live, 0);
  for (let k = 0; k < 4; k++) { assert.equal(emit(pool, { y: k, life: 10 }), k); stepPool(pool, 0.1, 0); }   // ages 0.4 .. 0.1
  assert.equal(pool.live, 4);
  const i = emit(pool, { y: 4, life: 10 });
  assert.equal(pool.live, 4, 'never more than the cap');
  assert.equal(i, 0, 'the first one emitted (age 0.4) is replaced');
  assert.equal(pool.age[0], 0); assert.equal(pool.pos[1], 4);
  assert.deepEqual(ys(pool).sort(), [1, 2, 3, 4]);
  stepPool(pool, 0.1, 0);
  const j = emit(pool, { y: 5, life: 10 });   // now y 1 (age 0.4) is the oldest
  assert.equal(pool.live, 4);
  assert.deepEqual(ys(pool).sort(), [2, 3, 4, 5]);
  assert.equal(pool.pos[j * 3 + 1], 5);
  // emit copies every field it is given; what it is not given gets a plain default (white, size 1, opaque, sparkle)
  const p = createPool(2), k = emit(p, { x: 1, y: 2, z: 3, vx: 4, vy: 5, vz: 6, life: 2, size0: 3, size1: 9, alpha0: 0.35, r: 0.5, g: 0.4, b: 0.3, kind: KIND.dust, fall: 0 });
  assert.deepEqual([...p.pos.slice(k * 3, k * 3 + 3)], [1, 2, 3]);
  assert.deepEqual([...p.vel.slice(k * 3, k * 3 + 3)], [4, 5, 6]);
  assert.equal(p.life[k], 2); assert.equal(p.size0[k], 3); assert.equal(p.size1[k], 9); assert.ok(Math.abs(p.alpha0[k] - 0.35) < 1e-6);
  assert.ok(Math.abs(p.color[k * 3] - 0.5) < 1e-6 && Math.abs(p.color[k * 3 + 2] - 0.3) < 1e-6);
  assert.equal(p.kind[k], KIND.dust); assert.equal(p.fall[k], 0);
  const d = emit(p, {});
  assert.deepEqual([p.life[d], p.size0[d], p.size1[d], p.alpha0[d], p.kind[d], p.fall[d]], [1, 1, 1, 1, KIND.sparkle, 1]);
  assert.deepEqual([...p.color.slice(d * 3, d * 3 + 3)], [1, 1, 1]);
});

test('stepPool retires a particle when age >= life and keeps the live ones packed', () => {
  const pool = createPool(8);
  emit(pool, { y: 0, life: 1, r: 0.1 });
  emit(pool, { y: 1, life: 0.25 });
  emit(pool, { y: 2, life: 1, vy: 3, size0: 7, size1: 8, alpha0: 0.5, r: 0.3, kind: KIND.dust, fall: 0 });
  stepPool(pool, 0.2, 0);
  assert.equal(pool.live, 3, 'all three still young');
  stepPool(pool, 0.05, 0);   // the middle one reaches its life of 0.25 s
  assert.equal(pool.live, 2);
  // swap-remove: the last particle moved, whole, into the hole; the first did not move
  assert.equal(pool.pos[1], 0); assert.ok(Math.abs(pool.color[0] - 0.1) < 1e-6);
  assert.ok(Math.abs(pool.pos[4] - (2 + 3 * 0.25)) < 1e-5, `moved particle at ${pool.pos[4]}`);
  assert.equal(pool.vel[4], 3); assert.equal(pool.size0[1], 7); assert.equal(pool.size1[1], 8); assert.equal(pool.alpha0[1], 0.5);
  assert.ok(Math.abs(pool.color[3] - 0.3) < 1e-6); assert.equal(pool.kind[1], KIND.dust); assert.equal(pool.fall[1], 0);
  assert.ok(Math.abs(pool.age[1] - 0.25) < 1e-6); assert.equal(pool.life[1], 1);
  // a batch dying in one step, between long-lived ones: the survivors end up in slots 0..live-1
  for (let k = 0; k < 5; k++) emit(pool, { y: 10 + k, life: 0.1 });
  emit(pool, { y: 99, life: 5 });
  assert.equal(pool.live, 8);
  stepPool(pool, 0.1, 0);
  assert.equal(pool.live, 3);
  assert.deepEqual(ys(pool).map((y) => Math.round(y * 100) / 100).sort((a, b) => a - b), [0, 3.05, 99]);
  for (let i = 0; i < pool.live; i++) assert.ok(pool.age[i] < pool.life[i]);
  // gravity scales by each particle's fall factor, integrated exactly
  const g = createPool(2);
  emit(g, { vy: 10, life: 5 }); emit(g, { vy: 10, life: 5, fall: 0 });
  for (let k = 0; k < 10; k++) stepPool(g, 0.1, 9);
  assert.ok(Math.abs(g.pos[1] - (10 - 4.5)) < 1e-4, `falling particle at ${g.pos[1]}`);
  assert.ok(Math.abs(g.vel[1] - 1) < 1e-4);
  assert.ok(Math.abs(g.pos[4] - 10) < 1e-4 && g.vel[4] === 10, 'fall 0: no gravity');
  // firstDt: a particle's first step can differ (0: it is drawn where it was born, at age 0); later steps use dt
  const f = createPool(4);
  emit(f, { vy: 1, life: 5 });
  stepPool(f, 0.2, 0, 0);
  emit(f, { vy: 1, life: 5 });
  stepPool(f, 0.2, 0, 0);
  assert.ok(Math.abs(f.age[0] - 0.2) < 1e-6 && Math.abs(f.pos[1] - 0.2) < 1e-6, `older: age ${f.age[0]}`);
  assert.equal(f.age[1], 0); assert.equal(f.pos[4], 0);
  stepPool(f, 0.2, 0, 0);
  assert.ok(Math.abs(f.age[1] - 0.2) < 1e-6, 'then it ages like the rest');
});

test('a burst gives 40 particles that rise, fall and are gone by 1.2 s', () => {
  assert.deepEqual({ count: SPARKLE.count, life: SPARKLE.life, low: SPARKLE.low, high: SPARKLE.high, rise: SPARKLE.rise }, { count: 40, life: 1.2, low: 2, high: 30, rise: [10, 30] });
  assert.equal(GRAVITY, 9);
  const pool = createPool(), pin = { r: 0.03, g: 0.17, b: 0.52 };
  const n = burst(pool, [100, 50, -20], pin, seeded(1));
  assert.equal(n, 40); assert.equal(pool.live, 40);
  const vy0 = [], heights = [];
  for (let i = 0; i < 40; i++) {
    const x = pool.pos[i * 3], y = pool.pos[i * 3 + 1], z = pool.pos[i * 3 + 2], vx = pool.vel[i * 3], vy = pool.vel[i * 3 + 1], vz = pool.vel[i * 3 + 2];
    assert.ok(y >= 50 + 2 - 1e-4 && y <= 50 + 30 + 1e-4, `spawn height ${y - 50} m above the ground`);
    assert.ok(Math.hypot(x - 100, z + 20) <= SPARKLE.radius + 1e-3, 'on the place');
    assert.ok(vy >= 10 - 1e-4 && vy <= 30 + 1e-4, `rises at ${vy} m/s`);
    assert.ok(Math.hypot(vx, vz) <= SPARKLE.spread + 1e-3, 'spreads');
    for (const [k, c] of [['r', 0], ['g', 1], ['b', 2]]) {
      const v = pool.color[i * 3 + c];
      assert.ok(v >= pin[k] - 1e-6 && v <= 1 + 1e-6, `${k} ${v} between the pin colour and white`);
    }
    assert.ok(pool.color[i * 3] > pin.r + 0.05 && pool.color[i * 3 + 2] < 1 - 0.01, 'mixed, neither the pin colour nor plain white');
    assert.equal(pool.kind[i], KIND.sparkle); assert.ok(Math.abs(pool.life[i] - 1.2) < 1e-6);
    vy0.push(vy); heights.push(y - 50);
  }
  assert.ok(Math.max(...heights) - Math.min(...heights) > 14, `spread over the 2-30 m band: ${Math.min(...heights).toFixed(1)}..${Math.max(...heights).toFixed(1)}`);
  const y0 = meanY(pool);
  let t = 0;
  const run = (until) => { while (t < until - 1e-9) { stepPool(pool, 1 / 60, GRAVITY); t += 1 / 60; } };
  run(0.5);
  assert.equal(pool.live, 40);
  assert.ok(meanY(pool) > y0 + 4, `rising: mean ${meanY(pool) - y0} m up after 0.5 s`);
  run(1.1);
  assert.equal(pool.live, 40, 'all still there at 1.1 s');
  for (let i = 0; i < 40; i++) assert.ok(Math.abs(pool.vel[i * 3 + 1] - (vy0[i] - GRAVITY * 1.1)) < 1e-3, 'slowed by gravity');
  assert.ok(Array.from({ length: 40 }, (_, i) => pool.vel[i * 3 + 1]).some((v) => v < 5), 'the slower ones have all but stopped by 1.1 s');
  run(1.2);
  assert.equal(pool.live, 0, 'gone by 1.2 s');
});

test('a burst stepped at dt 1/120, 1/30, 1/10 has the same live count (±2) and mean height (±1 m) at 0.6 s', () => {
  const run = (dt, T) => {
    const pool = createPool();
    burst(pool, [0, 0, 0], WHITE, seeded(7));
    for (let k = 0, n = Math.round(T / dt); k < n; k++) stepPool(pool, dt, GRAVITY);
    return { live: pool.live, mean: meanY(pool) };
  };
  // the analytic mean at 0.6 s: y0 + vy0 t - g t^2 / 2
  const ref = createPool(); burst(ref, [0, 0, 0], WHITE, seeded(7));
  let exact = 0;
  for (let i = 0; i < 40; i++) exact += ref.pos[i * 3 + 1] + ref.vel[i * 3 + 1] * 0.6 - GRAVITY * 0.18;
  exact /= 40;
  for (const T of [0.6, 1]) {
    const base = run(1 / 120, T);
    if (T === 0.6) assert.ok(Math.abs(base.mean - exact) < 0.05, `mean ${base.mean} vs exact ${exact}`);
    for (const dt of [1 / 30, 1 / 10]) {
      const r = run(dt, T);
      assert.ok(Math.abs(r.live - base.live) <= 2, `live at ${T} s: ${r.live} at dt ${dt} vs ${base.live}`);
      assert.ok(Math.abs(r.mean - base.mean) <= 1, `mean height at ${T} s: ${r.mean} at dt ${dt} vs ${base.mean}`);
    }
  }
});

test('reduced: sparkle() emits nothing and turning reduced on clears live particles', () => {
  const scene = new THREE.Scene(), spot = { X: 10, Z: -5, groundY: 20, color: '#2f73c0' };
  const places = { item: (id) => (id === 'a' ? spot : null) };
  const fx = new EffectsLayer(scene, { reduced: true, quality: 'high', places });
  const { add, soft } = fx.points;
  const group = scene.getObjectByName('effects');
  assert.ok(group && group.parent === scene && add.parent === group && soft.parent === group, 'two Points in the scene');
  assert.ok(add.isPoints && soft.isPoints);
  // the sparkle adds light and ignores fog; dust and cloud blend normally; neither writes depth
  assert.equal(add.material.blending, THREE.CustomBlending); assert.equal(add.material.blendSrc, THREE.OneFactor); assert.equal(add.material.blendDst, THREE.OneMinusSrcAlphaFactor); assert.ok('SPARK' in add.material.defines); assert.equal(add.material.fog, false);
  assert.equal(soft.material.blending, THREE.NormalBlending); assert.equal(soft.material.transparent, true);
  for (const m of [add.material, soft.material]) { assert.equal(m.depthWrite, false); assert.equal(m.transparent, true); }
  assert.ok(add.material.uniforms.uMap.value.isTexture && soft.material.uniforms.uMap.value.isTexture && add.material.uniforms.uMap.value !== soft.material.uniforms.uMap.value, 'a star and a puff');
  assert.equal(fx.sparkle({ id: 'a' }), 0, 'reduced: nothing');
  fx.update(player, 1 / 60, 0);
  assert.equal(fx.live, 0); assert.equal(add.visible, false);
  fx.reduced = false;
  assert.equal(fx.reduced, false);
  assert.equal(fx.sparkle({ id: 'a' }), 40);
  assert.equal(fx.sparkle({ id: 'nowhere' }), 0, 'a place the layer does not know: nothing');
  fx.update(player, 1 / 60, 1 / 60);
  assert.equal(fx.live, 40);
  assert.ok(add.visible && add.geometry.drawRange.count === 40, `additive draw range ${add.geometry.drawRange.count}`);
  assert.ok(!soft.visible && soft.geometry.drawRange.count === 0);
  const pos = add.geometry.attributes.position.array, tint = add.geometry.attributes.tint.array, size = add.geometry.attributes.psize.array;
  for (let i = 0; i < 40; i++) {
    assert.ok(Math.hypot(pos[i * 3] - 10, pos[i * 3 + 2] + 5) <= SPARKLE.radius + 1e-2 && pos[i * 3 + 1] > 20 + 2 && pos[i * 3 + 1] < 20 + 31, 'drawn at the place');
    assert.ok(tint[i * 4 + 3] > 0.9 && tint[i * 4 + 3] <= 1 && size[i] > 0, 'bright at the start');
  }
  fx.reduced = true;
  assert.equal(fx.live, 0, 'cleared at once');
  assert.ok(!add.visible && add.geometry.drawRange.count === 0, 'and hidden before the next update');
  fx.update(player, 1 / 60, 2 / 60);
  assert.equal(fx.live, 0);
  assert.equal(fx.sparkle({ id: 'a' }), 0);
  // the particles fade and shrink over their life on screen
  fx.reduced = false; fx.sparkle({ id: 'a' });
  fx.update(player, 1 / 60, 3 / 60);
  const a0 = tint[3], s0 = size[0];
  for (let k = 0; k < 40; k++) fx.update(player, 1 / 60, (4 + k) / 60);
  assert.ok(tint[3] < a0 * 0.5 && size[0] < s0, `alpha ${a0} -> ${tint[3]}, size ${s0} -> ${size[0]}`);
  for (let k = 0; k < 40; k++) fx.update(player, 1 / 60, (44 + k) / 60);
  assert.equal(fx.live, 0); assert.equal(add.visible, false);
});

test('stepPool allocates nothing (the typed-array identities are unchanged after 1000 steps)', () => {
  const pool = createPool(), keys = Object.keys(pool).sort();
  const arrays = Object.entries(pool).filter(([, v]) => ArrayBuffer.isView(v));
  assert.ok(arrays.length >= 10, `${arrays.length} typed arrays`);
  const rng = seeded(3);
  for (let k = 0; k < 1000; k++) {
    if (k % 25 === 0) burst(pool, [0, 0, 0], WHITE, rng);   // keeps the pool full and replacing
    stepPool(pool, 1 / 60, GRAVITY);
    assert.ok(pool.live <= pool.cap);
  }
  assert.deepEqual(Object.keys(pool).sort(), keys);
  for (const [k, v] of arrays) { assert.equal(pool[k], v, `${k} is the same array`); assert.equal(pool[k].length, v.length); }
  // nor does the layer's per-frame update: the draw buffers stay the same arrays
  const fx = new EffectsLayer(new THREE.Scene(), { places: { item: () => ({ X: 0, Z: 0, groundY: 0, color: '#ffffff' }) } });
  const bufs = [fx.points.add, fx.points.soft].flatMap((p) => Object.values(p.geometry.attributes).map((a) => [a, a.array]));
  for (let k = 0; k < 1000; k++) { if (k % 30 === 0) fx.sparkle({ id: 'x' }); fx.update(player, 1 / 60, k / 60); }
  for (const [a, arr] of bufs) assert.equal(a.array, arr);
});

test('low quality halves the emission and the cap', () => {
  const places = { item: () => ({ X: 0, Z: 0, groundY: 0, color: '#e0952b' }) };
  const fx = new EffectsLayer(new THREE.Scene(), { quality: 'low', places });
  assert.equal(fx.pool.cap, MAX_PARTICLES / 2);
  assert.equal(fx.sparkle({ id: 'x' }), 20);
  fx.setQuality('medium');
  assert.equal(fx.pool.cap, MAX_PARTICLES);
  assert.equal(fx.sparkle({ id: 'x' }), 40);
  for (let k = 0; k < 20; k++) fx.sparkle({ id: 'x' });
  assert.equal(fx.live, MAX_PARTICLES, 'full at the high cap');
  fx.setQuality('low');
  assert.equal(fx.live, MAX_PARTICLES / 2, 'the low cap drops the extra particles at once');
  for (let k = 0; k < 20; k++) fx.sparkle({ id: 'x' });
  assert.equal(fx.live, MAX_PARTICLES / 2);
  fx.setQuality('high');
  assert.equal(fx.pool.cap, MAX_PARTICLES);
});

test('the sparkle rises from the place layer\'s own spot in its pin colour mixed with white', () => {
  const field = { renderY: (x, y) => 30 + x * 0.001 };
  const src = [{ id: 'p1', name: '홍주성', type: 'heritage', lon: 126.66, lat: 36.6 }, { id: 'p2', name: '숲', type: 'nature', lon: 126.5, lat: 36.55 }];
  const layer = new PlaceLayer(new THREE.Scene(), src, null, field);
  const it = layer.item('p1');
  assert.equal(it, layer.items[0]); assert.equal(layer.item('p2'), layer.items[1]); assert.equal(layer.item('none'), undefined);
  const fx = new EffectsLayer(new THREE.Scene(), { places: layer });
  assert.equal(fx.sparkle(layer.places[0]), 40);
  const pin = new THREE.Color(TYPE_COLOR.heritage), P = fx.pool;
  for (let i = 0; i < P.live; i++) {
    assert.ok(Math.hypot(P.pos[i * 3] - it.X, P.pos[i * 3 + 2] - it.Z) <= SPARKLE.radius + 1e-2);
    assert.ok(P.pos[i * 3 + 1] >= it.groundY + 2 - 1e-3 && P.pos[i * 3 + 1] <= it.groundY + 30 + 1e-3);
    // linear colour, between the pin's and white: red stays the strongest channel of a heritage (red-brown) pin
    const r = P.color[i * 3], g = P.color[i * 3 + 1], b = P.color[i * 3 + 2];
    assert.ok(r > pin.r && g > pin.g && b > pin.b && r <= 1 && r > g && r > b, `colour ${r} ${g} ${b}`);
  }
});

test('the sparkle keeps the pin colour: added to the bright daylight ground, a paler one shows as white', () => {
  const sat = (r, g, b) => (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b);   // of a linear colour
  for (const [type, hex] of Object.entries(TYPE_COLOR)) {
    const pool = createPool(), pin = new THREE.Color(hex);
    burst(pool, [0, 0, 0], pin, seeded(4));
    const s = Array.from({ length: pool.live }, (_, i) => sat(pool.color[i * 3], pool.color[i * 3 + 1], pool.color[i * 3 + 2]));
    assert.ok(Math.min(...s) >= 0.5, `${type}: saturation ${Math.min(...s).toFixed(2)}..${Math.max(...s).toFixed(2)} (the pin's own ${sat(pin.r, pin.g, pin.b).toFixed(2)})`);
  }
});

test('the layer steps by real frame time, so a sparkle lasts 1.2 s behind a dialog and on a slow device', () => {
  const places = { item: () => ({ X: 0, Z: 0, groundY: 0, color: '#3d9a4e' }) };
  // [real gap between frames, the game's clamped dt]: a paused dialog's 10 fps, a slow device's 0.3 s frames
  for (const [gap, dt] of [[0.1, 0.05], [0.3, 0.05], [1 / 60, 1 / 60]]) {
    const fx = new EffectsLayer(new THREE.Scene(), { places });
    let t = 100;
    fx.update(player, dt, t);
    // as main.js: the arrival (simulate) and then the layer's update in the same frame, after a long stall
    t += 0.45;
    fx.sparkle({ id: 'x' }); fx.update(player, dt, t);
    assert.equal(fx.pool.age[0], 0, `${gap} s frames: drawn where it was born, at age 0, in its first frame`);
    const frames = Math.round(1.2 / gap);
    for (let k = 1; k < frames; k++) fx.update(player, dt, (t += gap));
    assert.equal(fx.live, 40, `${gap} s frames: still there before 1.2 s`);
    fx.update(player, dt, (t += gap));
    assert.equal(fx.live, 0, `${gap} s frames: gone at 1.2 s of real time`);
  }
  // a hidden tab's long gap counts as at most 0.5 s; a clock that did not move steps by dt
  const fx = new EffectsLayer(new THREE.Scene(), { places });
  fx.sparkle({ id: 'x' }); fx.update(player, 1 / 60, 5);
  fx.update(player, 0.05, 65);
  assert.equal(fx.live, 40);
  assert.ok(Math.abs(fx.pool.age[0] - 0.5) < 1e-5, `age ${fx.pool.age[0]} after a 60 s gap`);
  fx.update(player, 0.05, 65);
  assert.ok(Math.abs(fx.pool.age[0] - 0.55) < 1e-5, `age ${fx.pool.age[0]} after a repeated clock`);
});

// ---------- car dust and plane cloud trails (phase 3b task 2)
// a player in `mode` at `ratio` of its top speed, facing `heading` (sim: 0 = north, clockwise), at height 20
function rider(mode, ratio, heading = 0, extra = {}) {
  const p = { x: 5000, y: 3000, h: 20, mode, speedSetting: 1, speed: 0, heading, bank: 0, ...extra };
  p.speed = ratio * speedMax(p);
  return p;
}
// drive p for `secs` s of frames `gap` s apart, as main.js does: the sim moves the player by the clamped dt (0.05 s at
// most), the layer steps by the real gap. The first frame only shows the layer where the vehicle is.
function drive(fx, p, gap, secs, t = 100) {
  fx.update(p, Math.min(gap, 0.05), t);
  for (let k = 0, n = Math.round(secs / gap); k < n; k++) {
    const dt = Math.min(gap, 0.05);
    p.x += Math.sin(p.heading) * p.speed * dt; p.y -= Math.cos(p.heading) * p.speed * dt;
    fx.update(p, dt, (t += gap));
  }
  return t;
}
const count = (pool, kind) => { let n = 0; for (let i = 0; i < pool.live; i++) if (pool.kind[i] === kind) n++; return n; };
const NO_PLACES = { item: () => null };

test('dust only from a car or supercar above 0.35 of its top speed', () => {
  assert.deepEqual({ gap: DUST.gap, from: DUST.from, life: DUST.life }, { gap: 4, from: 0.35, life: 0.9 });
  for (const m of ['walk', 'bike', 'boat', 'slowplane', 'plane']) assert.equal(dustGap(rider(m, 1)), 0, `${m}: no dust`);
  assert.equal(dustGap(null), 0);
  for (const m of ['car', 'supercar']) {
    for (const k of [0, 0.3, 0.35]) assert.equal(dustGap(rider(m, k)), 0, `${m} at ${k} x vmax: not above it`);
    for (const k of [0.4, 1, 1.5]) assert.equal(dustGap(rider(m, k)), 4, `${m} at ${k}: a puff every 4 m`);
    assert.ok(dustGap(rider(m, 0.6, 0, { speedSetting: 2 })) > 0 && dustGap(rider(m, 0.3, 0, { speedSetting: 2 })) === 0, 'by the speed setting\'s vmax');
  }
  assert.ok(DUST.size[1] * (1 - DUST.vary) > 2 * DUST.gap, 'the puffs of one wheel close up into a cloud');
});

test('a trail only from a plane flying above half its top speed', () => {
  assert.deepEqual({ gap: TRAIL.gap, from: TRAIL.from, life: TRAIL.life }, { gap: { slowplane: 6, plane: 14 }, from: 0.5, life: 1.6 });
  for (const m of ['walk', 'bike', 'car', 'supercar', 'boat']) assert.equal(trailGap(rider(m, 1)), 0, `${m}: on the ground`);
  assert.equal(trailGap(null), 0);
  for (const m of ['slowplane', 'plane']) {
    for (const k of [0.3, 0.5]) assert.equal(trailGap(rider(m, k)), 0, `${m} at ${k} x vmax: not above it`);
    for (const k of [0.55, 1]) assert.equal(trailGap(rider(m, k)), TRAIL.gap[m]);
    assert.ok(TRAIL.size[m][1] * (1 - TRAIL.vary) > 1.5 * TRAIL.gap[m], 'the puffs close up into a ribbon');
    assert.ok(2 * TRAIL.life * speedMax(rider(m, 1, 0, { speedSetting: 1.4 })) / TRAIL.gap[m] < MAX_PARTICLES, `${m}: a whole trail fits in the pool at the fastest setting`);
  }
});

test('emission by distance: 1 s at dt 1/120 and at dt 1/20 emits the same, and a slower device keeps the spacing', () => {
  const runs = [1 / 120, 1 / 30, 1 / 20].map((gap) => {
    const plane = rider('plane', 0.9, 0.7), car = rider('supercar', 0.8, -2.1);
    const fp = new EffectsLayer(new THREE.Scene(), { places: NO_PLACES, rng: seeded(5) });
    const fc = new EffectsLayer(new THREE.Scene(), { places: NO_PLACES, rng: seeded(5) });
    drive(fp, plane, gap, 1); drive(fc, car, gap, 1);
    return { gap, cloud: count(fp.pool, KIND.cloud), others: fp.live - count(fp.pool, KIND.cloud), dust: count(fc.pool, KIND.dust), dustY: meanY(fc.pool), plane, fp };
  });
  // the trail lives 1.6 s, so all of 1 s is still there, from each of the two wingtips
  const clouds = 2 * rider('plane', 0.9).speed / TRAIL.gap.plane, dusts = 0.9 * rider('supercar', 0.8).speed / DUST.gap;
  for (const r of runs) {
    assert.ok(Math.abs(r.cloud - clouds) <= 2, `${r.gap}: ${r.cloud} cloud particles after 1 s`);
    assert.equal(r.others, 0, 'only cloud from a plane');
    // the dust lives 0.9 s: what was raised in the last 0.9 s
    assert.ok(Math.abs(r.dust - dusts) <= 1.01, `${r.gap}: ${r.dust} dust puffs`);
    assert.ok(Math.abs(r.dust - runs[0].dust) <= 1 && Math.abs(r.cloud - runs[0].cloud) <= 2, `${r.gap}: the same count as at 1/120`);
    assert.ok(Math.abs(r.dustY - runs[0].dustY) <= 1, `${r.gap}: mean dust height ${r.dustY} vs ${runs[0].dustY}`);
  }
  // at 10 and 4 fps the game moves 0.05 s a frame only: still a puff every 4 m of the way, not more on less road
  for (const gap of [1 / 10, 1 / 4]) {
    const car = rider('car', 1, 0), fx = new EffectsLayer(new THREE.Scene(), { places: NO_PLACES, rng: () => 0.5 });
    drive(fx, car, gap, 2);
    const z = Array.from({ length: fx.live }, (_, i) => fx.pool.pos[i * 3 + 2]).sort((a, b) => a - b), d = z.slice(1).map((v, i) => v - z[i]);
    assert.ok(z.length > 10 && Math.min(...d) > 3.4 && Math.max(...d) < 4.6, `${gap}: ${Math.min(...d).toFixed(2)}..${Math.max(...d).toFixed(2)} m apart`);
  }
  // the trail leaves the two wingtips: either side of the plane's track, at the wing's height
  const { plane, fp } = runs[0], P = fp.pool, h = plane.heading, E = EMITTER.plane;
  const [X, Z] = toRender(plane.x, plane.y);
  let left = 0, right = 0;
  for (let i = 0; i < P.live; i++) {
    const dx = P.pos[i * 3] - X, dz = P.pos[i * 3 + 2] - Z, lat = dx * Math.cos(h) + dz * Math.sin(h);
    assert.ok(Math.abs(Math.abs(lat) - E.side) < 0.5, `${lat.toFixed(1)} m from the track: a wingtip`);
    assert.ok(Math.abs(P.pos[i * 3 + 1] - (plane.h + E.up)) < 0.5, 'at the wing\'s height');
    if (lat > 0) right++; else left++;
  }
  assert.equal(left, right, 'both wingtips');
  // and nothing is allocated: the pool and draw buffers are the same arrays after 1000 frames of dust and trails
  const fx = new EffectsLayer(new THREE.Scene(), { places: NO_PLACES });
  const arrays = Object.entries(fx.pool).filter(([, v]) => ArrayBuffer.isView(v));
  const bufs = [fx.points.add, fx.points.soft].flatMap((p) => Object.values(p.geometry.attributes).map((a) => [a, a.array]));
  drive(fx, rider('car', 1), 1 / 60, 8); drive(fx, rider('plane', 1), 1 / 60, 8, 200);
  for (const [k, v] of arrays) assert.equal(fx.pool[k], v);
  for (const [a, arr] of bufs) assert.equal(a.array, arr);
  assert.ok(fx.live <= MAX_PARTICLES);
});

test('dust puffs spawn behind the car (in the half-space opposite its heading)', () => {
  for (const mode of ['car', 'supercar']) {
    for (const heading of [0, Math.PI / 2, 2.3, -1, Math.PI]) {
      const car = rider(mode, 1, heading), fx = new EffectsLayer(new THREE.Scene(), { places: NO_PLACES, rng: seeded(9) });
      drive(fx, car, 1 / 60, 0.6);
      const P = fx.pool, E = EMITTER[mode], [X, Z] = toRender(car.x, car.y);
      const fwd = [Math.sin(heading), -Math.cos(heading)], right = [Math.cos(heading), Math.sin(heading)];
      assert.ok(count(P, KIND.dust) >= 15 && count(P, KIND.dust) === P.live, `${mode} ${heading}: ${P.live} puffs`);
      let left = 0, rt = 0;
      for (let i = 0; i < P.live; i++) {
        const dx = P.pos[i * 3] - X, dz = P.pos[i * 3 + 2] - Z;
        assert.ok(dx * fwd[0] + dz * fwd[1] < -E.back + 5, `${mode} ${heading}: behind the rear (${(dx * fwd[0] + dz * fwd[1]).toFixed(1)} m along)`);
        const lat = dx * right[0] + dz * right[1];
        assert.ok(Math.abs(Math.abs(lat) - E.side) < DUST.stray + DUST.spread * 0.6, `${mode} ${heading}: at a rear corner (${lat.toFixed(1)} m across)`);
        if (lat > 0) rt++; else left++;
        assert.ok(P.pos[i * 3 + 1] > car.h && P.pos[i * 3 + 1] < car.h + 8, 'on the ground');
        assert.equal(P.fall[i], 0);
      }
      assert.ok(Math.abs(left - rt) <= 1, `both rear corners: ${left} / ${rt}`);
    }
  }
  // after a stall (one 0.45 s step) the puffs spread along the car's path with their ages: not a clump at one point
  const car = rider('car', 1, 0.4), fx = new EffectsLayer(new THREE.Scene(), { places: NO_PLACES, rng: seeded(2) });
  fx.update(car, 1 / 60, 50);
  const [x0, z0] = toRender(car.x, car.y), fwd = [Math.sin(car.heading), -Math.cos(car.heading)];
  car.x += fwd[0] * car.speed * 0.05; car.y += fwd[1] * car.speed * 0.05;   // the sim's clamped dt
  fx.update(car, 0.05, 50.45);
  const P = fx.pool, along = [], ages = [];
  assert.ok(Math.abs(P.live - car.speed * 0.05 / DUST.gap) <= 1, `${P.live} puffs for ${(car.speed * 0.05).toFixed(1)} m`);
  for (let i = 0; i < P.live; i++) { along.push((P.pos[i * 3] - x0) * fwd[0] + (P.pos[i * 3 + 2] - z0) * fwd[1]); ages.push(P.age[i]); }
  assert.ok(Math.max(...along) - Math.min(...along) > 0.4 * car.speed * 0.05, `spread ${(Math.max(...along) - Math.min(...along)).toFixed(1)} m along the ${(car.speed * 0.05).toFixed(1)} m path`);
  assert.ok(Math.min(...ages) < 0.15 && Math.max(...ages) > 0.3 && Math.max(...ages) <= 0.45 + 1e-6, `ages ${Math.min(...ages)}..${Math.max(...ages)}`);
});

test('reduced: no dust, no trail', () => {
  const fx = new EffectsLayer(new THREE.Scene(), { reduced: true, places: NO_PLACES });
  let t = drive(fx, rider('supercar', 1), 1 / 60, 1);
  t = drive(fx, rider('plane', 1), 1 / 60, 1, t + 1);
  assert.equal(fx.live, 0); assert.equal(fx.points.soft.visible, false);
  fx.reduced = false;
  const plane = rider('plane', 1);
  t = drive(fx, plane, 1 / 60, 0.5, t + 1);
  assert.ok(fx.live > 10 && fx.points.soft.visible, `${fx.live} cloud particles`);
  fx.reduced = true;
  assert.equal(fx.live, 0, 'cleared at once'); assert.equal(fx.points.soft.visible, false);
  drive(fx, plane, 1 / 60, 0.5, t + 1);
  assert.equal(fx.live, 0);
});

test('nothing without a player (the ferry voyage) or from a vehicle standing still (the world paused behind a dialog)', () => {
  const fx = new EffectsLayer(new THREE.Scene(), { places: NO_PLACES });
  let t = 10;
  for (let k = 0; k < 120; k++) fx.update(null, 1 / 60, (t += 1 / 60));   // main.js: no player while G.voyage is set
  assert.equal(fx.live, 0);
  // a fast car the sim does not move (paused): the layer still renders, at 10 fps, but raises nothing
  const car = rider('car', 1);
  for (let k = 0; k < 30; k++) fx.update(car, 0.05, (t += 0.1));
  assert.equal(fx.live, 0);
  // a jump (a teleport, the ferry's landing) is not a path to spread puffs along
  drive(fx, car, 1 / 60, 0.2, t);
  const before = fx.live;
  car.x += 5000; fx.update(car, 1 / 60, (t += 1));
  assert.ok(fx.live <= before, 'no puffs strung across the jump');
});

test('low quality halves the emission', () => {
  const run = (quality, p) => { const fx = new EffectsLayer(new THREE.Scene(), { quality, places: NO_PLACES }); drive(fx, p, 1 / 60, 1); return fx.live; };
  const high = run('high', rider('plane', 1)), low = run('low', rider('plane', 1));
  const all = 2 * speedMax(rider('plane', 1)) / TRAIL.gap.plane;
  assert.ok(Math.abs(high - all) <= 2 && Math.abs(low - all / 2) <= 2, `trail ${high} -> ${low}`);
  const dh = run('medium', rider('car', 1)), dl = run('low', rider('car', 1));
  const puffs = 0.9 * speedMax(rider('car', 1)) / DUST.gap;
  assert.ok(Math.abs(dh - puffs) <= 1.01 && Math.abs(dl - puffs / 2) <= 1.01, `dust ${dh} -> ${dl}`);
});
