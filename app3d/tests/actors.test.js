import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { freshState, sanitizeState } from '#game/core.js';
import { toRender } from '../src/frame.js';

// A 2D-canvas stand-in: Actors paints its shadow, ring and trail textures on canvases (no DOM in Node).
const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {}, width: 10 })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };
const { Actors, wardrobeFx, stepTrail, trailAlpha, TRAIL_EVERY, TRAIL_LIFE, lean, tiltFor, lookDown, FIDGET, FOOT_SHADE } = await import('../src/world/actors.js');
const { HIP } = await import('../src/world/figure/motion.js');
const { SEAT } = await import('../src/world/figure/bike.js');

const field = { renderY: () => 5 };
const walker = () => ({ x: 1000, y: 1000, h: 5, mode: 'walk', vx: 78, vy: 0, heading: Math.PI / 2, facing: Math.PI / 2, speed: 78, speedSetting: 1, phase: 0, moving: true, bank: 0, climb: 0, turnRate: 0 });
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const make = (opts, scene = new THREE.Scene()) => new Actors(scene, {}, opts);
// walk east for `secs` at 30 fps, the camera looking north
function walk(a, p, secs, t0 = 0) {
  let t = t0;
  for (let i = 0; i < secs * 30; i++) { t += 1 / 30; p.x += p.vx / 30; a.update(p, { yaw: 0 }, 1 / 30, t, field); }
  return t;
}
const shownDrops = (a) => a.trail.meshes.filter((m) => m.visible);

test('the trail and ring come from state.equipped as sanitizeState leaves it', () => {
  const worn = sanitizeState({ ...freshState(), owned: ['trail-heart', 'ring-sea'], equipped: { ...freshState().equipped, trail: 'heart', ring: 'sea' } });
  assert.deepEqual(wardrobeFx(worn.equipped), { trail: { glyph: '♥', color: '#ef93aa' }, ring: '#63cce1' });
  const star = sanitizeState({ ...freshState(), owned: ['starlight', 'ring-forest'], equipped: { ...freshState().equipped, trail: 'star', ring: 'forest' } });
  assert.deepEqual(wardrobeFx(star.equipped), { trail: { glyph: '✧', color: '#fff3a8' }, ring: '#91cb7a' });
  // not owned: sanitizeState takes it off, so nothing shows; default and missing show nothing either
  const unowned = sanitizeState({ ...freshState(), equipped: { ...freshState().equipped, trail: 'music', ring: 'sun' } });
  assert.deepEqual(wardrobeFx(unowned.equipped), { trail: null, ring: null });
  assert.deepEqual(wardrobeFx(freshState().equipped), { trail: null, ring: null });
  assert.deepEqual(wardrobeFx(undefined), { trail: null, ring: null });
});

test('a trail drop every 130 ms while moving, each fading out over 1.5 s (2D world.js)', () => {
  assert.equal(TRAIL_EVERY, 0.13); assert.equal(TRAIL_LIFE, 1.5);
  const drops = [];
  for (let i = 0; i <= 60; i++) stepTrail(drops, i / 60, [i, 0, 0], true);   // one second at 60 fps
  assert.ok(drops.length >= 7 && drops.length <= 8, `${drops.length} drops in 1 s`);
  for (let i = 1; i < drops.length; i++) { const gap = drops[i].t - drops[i - 1].t; assert.ok(gap > 0.13 && gap < 0.13 + 1 / 60 + 1e-9, `gap ${gap}`); }
  const n = drops.length;
  stepTrail(drops, 1.2, [99, 0, 0], false);   // standing still: no new drop
  assert.equal(drops.length, n);
  assert.ok(Math.abs(trailAlpha(drops[0], drops[0].t) - 0.8) < 1e-9 && trailAlpha(drops[0], drops[0].t + 0.75) < trailAlpha(drops[0], drops[0].t + 0.1));
  stepTrail(drops, 2.6, [99, 0, 0], false);   // 1.5 s after the last drop
  assert.equal(drops.length, 0);
});

test('Actors: the equipped trail and ring follow equip and unequip live', () => {
  const a = make({ equipped: { trail: 'heart', ring: 'sea' } });
  const p = walker();
  let t = walk(a, p, 1);
  const lit = shownDrops(a);
  assert.ok(lit.length >= 6, `${lit.length} trail drops behind the walker`);
  assert.ok(lit.every((m) => m.material.color.getHexString() === 'ef93aa'), 'in the heart colour');
  const ages = lit.map((m) => m.material.opacity);
  assert.ok(Math.min(...ages) < Math.max(...ages) && Math.max(...ages) <= 0.8 + 1e-9, `fading ${ages.map((o) => o.toFixed(2))}`);
  const [X, Z] = toRender(p.x, p.y);
  assert.ok(lit.every((m) => m.position.x <= X + 1e-6 && m.position.x > X - 78 * 1.6 && Math.abs(m.position.z - Z) < 1e-6), 'dropped on the path behind the walker');
  assert.ok(a.ring.visible && a.ring.material.color.getHexString() === '63cce1', 'the 바다 ring under the walker');
  assert.ok(Math.abs(a.ring.position.x - X) < 1e-6 && Math.abs(a.ring.position.z - Z) < 1e-6 && a.ring.position.y > 5 && a.ring.position.y < 6, 'on the ground under the walker');
  const walkRing = a.ring.scale.x;
  // taken off in 꾸미기: gone at once
  a.setEffects({ trail: 'default', ring: 'default' });
  assert.equal(shownDrops(a).length, 0); assert.equal(a.ring.visible, false);
  t = walk(a, p, 0.5, t);
  assert.equal(shownDrops(a).length, 0); assert.equal(a.ring.visible, false);
  // put on again (another ring): back at once, in the new colour
  a.setEffects({ trail: 'leaf', ring: 'forest' });
  t = walk(a, p, 0.5, t);
  assert.ok(shownDrops(a).length > 0 && shownDrops(a).every((m) => m.material.color.getHexString() === '69b582'));
  assert.ok(a.ring.visible && a.ring.material.color.getHexString() === '91cb7a');
  // a car drops no trail (walking and biking only) but keeps a wider ring
  p.mode = 'car';
  walk(a, p, 2, t);
  assert.equal(shownDrops(a).length, 0, 'no trail behind the car');
  assert.ok(a.ring.visible && a.ring.scale.x > walkRing * 2, `car ring ${a.ring.scale.x} vs walk ${walkRing}`);
});

/* ---- the character on foot and on the bicycle ---- */
const CAM = (pitch, yaw = 0) => ({ yaw, position: [0, 100 * Math.tan(pitch * DEG), 100], target: [0, 0, 0] });
const bodies = (a) => Object.entries(a.figures).filter(([, f]) => f.group.visible).map(([id]) => id);
const drawn = (f) => Object.entries(f.bodies).filter(([, g]) => g.visible).map(([k]) => k);
// one step of a walker (or rider) at `speed` along its facing
function step(p, dt, speed) {
  const cycle = p.mode === 'bike' ? 30 : 24;
  p.speed = speed; p.moving = speed > 0; p.vx = Math.sin(p.facing) * speed; p.vy = -Math.cos(p.facing) * speed;
  p.x += p.vx * dt; p.y += p.vy * dt; p.phase = (p.phase + speed * dt / cycle * TAU) % TAU;
}

test('exactly one body shows: the chosen character on foot or on the bicycle, nobody beside a vehicle', () => {
  const a = make({ character: 'boy' }), p = { ...walker(), moving: false, speed: 0 };
  let t = 0;
  const frame = (mode) => { p.mode = mode; a.update(p, CAM(50), 1 / 30, t += 1 / 30, field); };
  for (const id of ['boy', 'raccoon', 'explorer', 'boy', 'nobody']) {
    a.setCharacter(id);
    const want = id === 'nobody' ? 'explorer' : id;   // an unknown character from an old save
    for (const mode of ['walk', 'bike', 'car', 'bike', 'walk', 'plane', 'walk']) {
      frame(mode);
      const on = mode === 'walk' || mode === 'bike';
      assert.equal(a.body.visible, on, `${want} ${mode}`);
      assert.deepEqual(bodies(a), [want]);
      if (!on) { assert.equal(Object.values(a.vehicles).filter((v) => v.group.visible).length, 1); continue; }
      assert.deepEqual(drawn(a.figure), [mode === 'bike' ? 'helmet' : 'pith'], `${want} ${mode}: headgear`);
      assert.equal(!!a.bike?.group.visible, mode === 'bike');
      const [x, y, z] = a.figure.group.position.toArray();
      assert.deepEqual([x, y, z], mode === 'bike' ? [0, SEAT[1] - HIP, SEAT[2]] : [0, 0, 0]);
      assert.ok(Object.values(a.vehicles).every((v) => !v.group.visible));
    }
  }
  assert.equal(Object.keys(a.figures).length, 3, 'one figure per character, however often it is chosen');
});

test('the body stands on the ground facing its way, leans into the turn and follows the slope on the bicycle', () => {
  const a = make(), hill = { renderY: (x) => 5 + (x - 1000) * 0.1 }, p = walker();
  for (const mode of ['walk', 'bike']) {
    Object.assign(p, { mode, facing: Math.PI / 2, turnRate: 2, x: 1000, y: 1000 });
    for (let i = 0; i < 60; i++) { step(p, 1 / 60, mode === 'bike' ? 156 : 78); a.update(p, CAM(17), 1 / 60, i / 60, hill); }
    const [X, Z] = toRender(p.x, p.y);
    assert.deepEqual(a.body.position.toArray(), [X, hill.renderY(p.x), Z]);
    assert.equal(a.body.rotation.y, -Math.PI / 2);
    assert.ok(a.body.rotation.z < -0.02 && a.body.rotation.z >= -0.12 - 1e-9, `${mode}: turning right leans right (${a.body.rotation.z})`);
    if (mode === 'bike') assert.ok(Math.abs(a.body.rotation.x - Math.atan(0.1)) < 1e-6, 'nose up the slope'); else assert.equal(a.body.rotation.x, 0);
  }
  for (const rate of [-40, -9, -1, 0, 1, 9, 40]) for (const r of [0, 0.5, 1, 1.5]) {
    assert.equal(lean(rate, r, true), 0);
    const l = lean(rate, r, false);
    assert.ok(Math.abs(l) <= 0.12 + 1e-12 && l * rate >= 0);
  }
});

test('a stop settles into standing within 0.4 s, at any frame rate, also when a dialog freezes the game mid-stride', () => {
  for (const dt of [1 / 120, 1 / 30, 1 / 10]) for (const frozen of [false, true]) for (const reduced of [false, true]) {
    const a = make({ reduced }), p = walker();
    let t = 0;
    for (let i = 0; i < 1 / dt; i++) { step(p, dt, 78); a.update(p, CAM(50), dt, t += dt, field); }
    assert.ok(a.gait.stride > 0.99, 'running');
    if (!frozen) step(p, 0, 0);   // a frozen game leaves player.moving as it was
    for (let i = 0; i < 0.4 / dt; i++) a.update(p, CAM(50), dt, t += dt, field);
    assert.ok(a.gait.stride < 0.03, `dt ${dt} frozen ${frozen}: stride ${a.gait.stride}`);
    const B = a.figure.bones;
    for (const j of ['legR', 'legL', 'shinR', 'shinL']) assert.ok(Math.abs(B[j].rotation.x) < 0.06, `${j} ${B[j].rotation.x}`);
    assert.ok(B.root.position.y < 0.05, 'feet on the ground');
  }
});

test('the legs step only with the ground covered: a held phase holds them, however long', () => {
  const a = make(), p = walker();
  let t = 0;
  for (let i = 0; i < 60; i++) { step(p, 1 / 60, 78); a.update(p, CAM(50), 1 / 60, t += 1 / 60, field); }
  const at = a.figure.bones.legR.rotation.x;
  for (let i = 0; i < 120; i++) { p.x += 0.01; a.update(p, CAM(50), 1 / 60, t += 1 / 60, field); }   // creeping: moving, phase as good as held
  assert.ok(Math.abs(a.figure.bones.legR.rotation.x - at) < 0.01);
});

test('움직임 줄이기: no bounce, lean, gesture or blink; switched on in the middle of a jump it ends at once', () => {
  const a = make({ reduced: true }), p = { ...walker(), turnRate: 2 };
  let t = 0;
  for (let i = 0; i < 600; i++) {
    step(p, 1 / 60, i < 120 ? 78 : 0); if (i === 200) a.cheer();
    a.update(p, CAM(50), 1 / 60, t += 1 / 60, field);
    assert.equal(a.figure.bones.root.position.y, 0); assert.equal(Math.abs(a.body.rotation.z), 0);
    assert.equal(a.figure.gesture, null); assert.equal(a.figure.shown, 'open');
  }
  const b = make(), q = { ...walker(), moving: false, speed: 0 };
  t = 0; b.update(q, CAM(50), 1 / 60, t, field); b.cheer();
  let top = 0;
  for (let i = 0; i < 30; i++) { b.update(q, CAM(50), 1 / 60, t += 1 / 60, field); top = Math.max(top, b.figure.bones.root.position.y); }
  assert.ok(top > 2.5, `the arrival jump (${top} m)`); assert.equal(b.figure.shown, 'happy');
  b.reduced = true; b.update(q, CAM(50), 1 / 60, t += 1 / 60, field);
  assert.equal(b.figure.bones.root.position.y, 0); assert.equal(b.figure.gesture, null); assert.equal(b.figure.shown, 'open');
  b.reduced = false; b.update(q, CAM(50), 1 / 60, t += 1 / 60, field);
  assert.equal(b.figure.gesture, null, 'and does not come back');
});

test('the arrival cheer: a jump on foot, a smile on the bicycle, nothing kept from an arrival by car', () => {
  const a = make(), p = { ...walker(), moving: false, speed: 0, mode: 'car' };
  a.cheer(); a.update(p, CAM(50), 1 / 60, 0, field);
  p.mode = 'walk'; a.update(p, CAM(50), 1 / 60, 0.1, field);
  assert.equal(a.figure.gesture, null, 'stepping out later does not cheer');
  a.cheer(); a.update(p, CAM(50), 1 / 60, 0.2, field); assert.equal(a.figure.gesture.name, 'cheer');
  p.mode = 'bike'; a.cheer(); a.update(p, CAM(50), 1 / 60, 0.3, field); assert.equal(a.figure.gesture.name, 'smile');
  a.update(p, CAM(50), 1 / 60, 0.8, field);
  assert.equal(a.figure.bones.root.position.y, 0, 'the rider stays in the saddle');
});

test('standing about brings a small gesture now and then, and walking off ends it', () => {
  const a = make(), p = { ...walker(), moving: false, speed: 0 }, seen = [];
  let t = 0;
  for (let i = 0; i < 40 * 30; i++) { a.update(p, CAM(50), 1 / 30, t += 1 / 30, field); const g = a.figure.gesture?.name; if (g && seen.at(-1)?.g !== g) seen.push({ g, t }); }
  assert.deepEqual(seen.map((s) => s.g), ['look', 'wave', 'stretch', 'look']);
  assert.ok(seen[0].t >= FIDGET && seen[0].t < FIDGET + 0.2);
  while (!a.figure.gesture) a.update(p, CAM(50), 1 / 30, t += 1 / 30, field);
  for (let i = 0; i < 15; i++) { step(p, 1 / 30, 78); a.update(p, CAM(50), 1 / 30, t += 1 / 30, field); }
  assert.equal(a.figure.gesture, null);
});

test('seen from above the figure leans away from the camera; from eye height it does not', () => {
  assert.equal(tiltFor(4 * DEG), 0); assert.equal(tiltFor(11.9 * DEG), 0);
  assert.ok(tiltFor(50 * DEG) > 0.3 && tiltFor(88 * DEG) < 0.8);
  assert.ok(Math.abs(lookDown(CAM(50)) - 50 * DEG) < 1e-9); assert.equal(lookDown({ yaw: 0 }), 0); assert.equal(lookDown(null), 0);
  const p = { ...walker(), moving: false, speed: 0 }, at = new THREE.Vector3(), foot = new THREE.Vector3(), base = new THREE.Vector3();
  for (const facing of [0, 1.1, Math.PI, -2]) for (const yaw of [0, 0.7, -2.4]) {
    const a = make({ reduced: true });
    p.facing = facing; a.update(p, CAM(10, yaw), 1 / 60, 0, field); a.group.updateMatrixWorld(true);
    a.figure.bones.head.getWorldPosition(at); a.figure.bones.footR.getWorldPosition(base);
    const low = at.clone();
    a.update(p, CAM(50, yaw), 1 / 60, 0, field); a.group.updateMatrixWorld(true);
    a.figure.bones.head.getWorldPosition(at).sub(low); a.figure.bones.footR.getWorldPosition(foot);
    const away = at.x * Math.sin(yaw) - at.z * Math.cos(yaw), aside = at.x * Math.cos(yaw) + at.z * Math.sin(yaw);
    assert.ok(away > 0.6 && Math.abs(aside) < 0.1, `facing ${facing}, camera ${yaw}: neck ${away.toFixed(2)} m away, ${aside.toFixed(2)} m aside`);
    assert.ok(foot.distanceTo(base) < 1e-6, 'the feet stay');
  }
});

test('탐험복 repaints the clothes on every body the character has, and comes off again', () => {
  const a = make({ character: 'explorer', outfit: 'ocean' }), p = { ...walker(), moving: false, speed: 0 };
  const colors = (gear) => a.figure.bodies[gear].children[0].geometry.attributes.color.array.slice();
  a.update(p, CAM(50), 1 / 60, 0, field);
  const ocean = colors('pith');
  assert.equal(a.prepare(), true, 'the bicycle first'); assert.equal(a.prepare(), false); assert.equal(a.figure.gear, 'pith', 'prepare leaves the headgear as it was'); assert.ok(a.bike && a.figure.bodies.helmet);
  a.setOutfit('default'); const plain = colors('pith'), helmet = colors('helmet');
  a.setOutfit('rose'); assert.notDeepEqual(colors('pith'), plain); assert.notDeepEqual(colors('helmet'), helmet);
  a.setOutfit('default'); assert.deepEqual(colors('pith'), plain); assert.deepEqual(colors('helmet'), helmet);
  assert.notDeepEqual(ocean, plain);
  // changed while another character is on: put on when it comes back
  a.setCharacter('raccoon'); a.setOutfit('ocean'); a.setCharacter('explorer');
  assert.deepEqual(colors('pith'), ocean);
  a.setCharacter('raccoon'); a.update(p, CAM(50), 1 / 60, 0.1, field);
  assert.deepEqual(drawn(a.figure), ['pith+vest'], 'the raccoon puts a vest on');
  a.setOutfit('default'); assert.deepEqual(drawn(a.figure), ['pith']);
});

test('the round shade: light beside the sun\'s shadow, full where there is none, along the slope; a car keeps its own', () => {
  const a = make(), p = walker(), slope = { renderY: (x) => 5 + x * 0.2 };
  a.update(p, { yaw: 0 }, 1 / 30, 1, field);
  const foot = a.shadow.material; assert.equal(foot.opacity, FOOT_SHADE);
  a.sunShadow = false; a.update(p, { yaw: 0 }, 1 / 30, 1.1, slope);
  assert.equal(a.shadow.material, foot); assert.equal(foot.opacity, 1);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(a.shadow.quaternion); assert.ok(up.x < -0.15 && Math.abs(up.z) < 1e-6, `lies on the slope (${up.toArray()})`);
  a.update({ ...p, mode: 'car', heading: 1 }, { yaw: 0 }, 1 / 30, 1.2, field);
  assert.notEqual(a.shadow.material, foot); assert.deepEqual(a.shadow.rotation.toArray().slice(0, 3).map((v) => +v.toFixed(6) + 0), [0, -1, 0]);
});

test('a gesture does not follow onto the bicycle', () => {
  const a = make(), p = { ...walker(), moving: false, speed: 0 };
  a.update(p, CAM(50), 1 / 30, 1, field); a.cheer(); a.update(p, CAM(50), 1 / 30, 1.03, field); a.update(p, CAM(50), 1 / 30, 1.5, field);
  assert.equal(a.figure.gesture?.name, 'cheer');
  p.mode = 'bike'; a.update(p, CAM(50), 1 / 30, 1.53, field);
  assert.equal(a.figure.gesture, null); assert.ok(Math.abs(a.figure.bones.armR.rotation.z) < 0.5, 'hands on the bars');
});
