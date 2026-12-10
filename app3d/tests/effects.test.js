import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MAX_PARTICLES, KIND, GRAVITY, SPARKLE, createPool, emit, stepPool, burst, EffectsLayer } from '../src/world/effects.js';
import { PlaceLayer, TYPE_COLOR } from '../src/world/places.js';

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
  assert.deepEqual({ count: SPARKLE.count, life: SPARKLE.life, low: SPARKLE.low, high: SPARKLE.high, rise: SPARKLE.rise }, { count: 40, life: 1.2, low: 2, high: 30, rise: [8, 20] });
  assert.equal(GRAVITY, 9);
  const pool = createPool(), pin = { r: 0.03, g: 0.17, b: 0.52 };
  const n = burst(pool, [100, 50, -20], pin, seeded(1));
  assert.equal(n, 40); assert.equal(pool.live, 40);
  const vy0 = [], heights = [];
  for (let i = 0; i < 40; i++) {
    const x = pool.pos[i * 3], y = pool.pos[i * 3 + 1], z = pool.pos[i * 3 + 2], vx = pool.vel[i * 3], vy = pool.vel[i * 3 + 1], vz = pool.vel[i * 3 + 2];
    assert.ok(y >= 50 + 2 - 1e-4 && y <= 50 + 30 + 1e-4, `spawn height ${y - 50} m above the ground`);
    assert.ok(Math.hypot(x - 100, z + 20) <= 4, 'on the place');
    assert.ok(vy >= 8 - 1e-4 && vy <= 20 + 1e-4, `rises at ${vy} m/s`);
    assert.ok(Math.hypot(vx, vz) <= 4, 'a little spread');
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
  assert.ok(Array.from({ length: 40 }, (_, i) => pool.vel[i * 3 + 1]).some((v) => v < 0), 'the slower ones are falling by 1.1 s');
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
  assert.equal(add.material.blending, THREE.AdditiveBlending); assert.equal(add.material.fog, false);
  assert.equal(soft.material.blending, THREE.NormalBlending); assert.equal(soft.material.transparent, true);
  for (const m of [add.material, soft.material]) { assert.equal(m.depthWrite, false); assert.equal(m.transparent, true); }
  assert.equal(add.material.uniforms.uMap.value, soft.material.uniforms.uMap.value, 'one shared texture');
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
    assert.ok(Math.hypot(pos[i * 3] - 10, pos[i * 3 + 2] + 5) < 5 && pos[i * 3 + 1] > 20 + 2 && pos[i * 3 + 1] < 20 + 31, 'drawn at the place');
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
    assert.ok(Math.hypot(P.pos[i * 3] - it.X, P.pos[i * 3 + 2] - it.Z) <= 4);
    assert.ok(P.pos[i * 3 + 1] >= it.groundY + 2 - 1e-3 && P.pos[i * 3 + 1] <= it.groundY + 30 + 1e-3);
    // linear colour, between the pin's and white: red stays the strongest channel of a heritage (red-brown) pin
    const r = P.color[i * 3], g = P.color[i * 3 + 1], b = P.color[i * 3 + 2];
    assert.ok(r > pin.r && g > pin.g && b > pin.b && r <= 1 && r > g && r > b, `colour ${r} ${g} ${b}`);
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
