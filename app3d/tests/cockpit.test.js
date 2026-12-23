// world/cockpit.js: what the rider, the driver and the pilot see of their own vehicle in the 1인칭 view.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EYE } from '../src/sim/camera.js';

const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document ||= { createElement: () => ({ getContext: () => ctx, width: 0, height: 0 }) };
const { Cockpit, hasCockpit, SCALE, DEEP } = await import('../src/world/cockpit.js');
const seat = { yaw: 0, pitch: 0, roll: 0 }, eye = [10, 20, 30];
const made = (mode, state = {}) => { const c = new Cockpit(new THREE.Scene()); for (let i = 0; i < 60; i++) c.update(mode, eye, seat, { aspect: 1.6, ...state }, 1 / 30); c.group.updateMatrixWorld(true); return c; };
const meshes = (c) => { const out = []; c.rig.group.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };

test('every vehicle seen from inside has a cockpit of its own; on foot and on the ferry there is none', () => {
  const seen = new Set();
  for (const mode of Object.keys(EYE)) {
    assert.equal(hasCockpit(mode), mode !== 'walk', mode); if (mode === 'walk') continue;
    const c = made(mode), list = meshes(c), tris = list.reduce((n, m) => n + m.geometry.attributes.position.count / 3, 0);
    assert.ok(list.length >= 1 && list.length <= 12, `${mode}: ${list.length} draws`); assert.ok(tris < 60000, `${mode}: ${tris} triangles`); seen.add(tris);
    assert.ok(list.every((m) => !m.castShadow && m.renderOrder < -2), 'drawn before the world, no shadow'); assert.deepEqual(c.group.position.toArray(), eye);
    // drawn into the first part of the depth, and the rest of the picture is left as it was
    const calls = [], r = { getContext: () => ({ depthRange: (...a) => calls.push(a) }) }; list[0].onBeforeRender(r); list[0].onAfterRender(r); assert.deepEqual(calls, [[0, DEEP], [0, 1]]);
    for (const m of list) { const p = m.geometry.attributes.position.array; assert.ok(p.every(Number.isFinite), mode); }
  }
  assert.equal(seen.size, 5, 'five different ones'); const c = made('walk'); assert.equal(c.group.visible, false); assert.equal(hasCockpit('boat'), false);
});

test('the way ahead stays free: nothing solid within 9° of the horizon in the middle of the picture', () => {
  const ray = new THREE.Raycaster();
  for (const mode of ['bike', 'car', 'supercar', 'slowplane', 'plane']) for (const aspect of [1.6, 0.5]) {
    const c = made(mode, { aspect }), list = meshes(c);
    for (let x = -14; x <= 14; x += 4) for (let y = -9; y <= 6; y += 3) {
      const a = x * Math.PI / 180, b = y * Math.PI / 180; ray.set(new THREE.Vector3(...eye), new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)));
      assert.equal(ray.intersectObjects(list, false).length, 0, `${mode} ${aspect}: something at ${x}°, ${y}°`);
    }
  }
});

test('the planes: the panel lies low, everything down to 21° under the horizon is the view, with the dials still in the picture', () => {
  const ray = new THREE.Raycaster();
  for (const mode of ['slowplane', 'plane']) for (const aspect of [1.6, 0.5]) {
    const c = made(mode, { aspect }), list = meshes(c);
    for (let x = -14; x <= 14; x += 4) for (let y = -21; y <= 6; y += 3) {
      const a = x * Math.PI / 180, b = y * Math.PI / 180; ray.set(new THREE.Vector3(...eye), new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)));
      assert.equal(ray.intersectObjects(list, false).length, 0, `${mode} ${aspect}: something at ${x}°, ${y}°`);
    }
    const p = c.rig.parts.horizon.getWorldPosition(new THREE.Vector3()), under = Math.atan2(eye[1] - p.y, eye[2] - p.z) * 180 / Math.PI; assert.ok(under > 28 && under < 40, `${mode} ${aspect}: the horizon dial ${under.toFixed(1)}° down`);
  }
});

test('the wheel and the dials follow the vehicle', () => {
  assert.ok(made('car', { steer: 1 }).rig.turning.rotation.z < -0.5, 'right is clockwise'); assert.ok(made('car', { steer: -1 }).rig.turning.rotation.z > 0.5); assert.ok(made('bike', { steer: 1 }).rig.turning.rotation.y < -0.2, 'the bars to the right');
  const slow = made('plane', { speed: 0 }).rig.parts.speed.rotation.z, fast = made('plane', { speed: 1 }).rig.parts.speed.rotation.z; assert.ok(slow > 2 && fast < -2, 'from the lower left round to the lower right');
  const c = made('slowplane', { bank: -0.3, heading: 1.2, climb: 0.1 }); assert.ok(Math.abs(c.rig.parts.horizon.rotation.z - 0.3) < 1e-9 && Math.abs(c.rig.parts.compass.rotation.z - 1.2) < 1e-9);
});

test('one at a time, each kept for the next ride', () => {
  const c = made('car'), was = c.rig; c.update('plane', eye, seat, {}, 0.03); assert.equal(c.group.children.filter((g) => g.visible).length, 1); c.update('car', eye, seat, {}, 0.03); assert.equal(c.rig, was, 'not made anew');
  c.hide(); assert.equal(c.group.visible, false); assert.ok(SCALE > 1);
});
