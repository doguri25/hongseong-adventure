import test from 'node:test';
import assert from 'node:assert/strict';
import { createCamera, stepCamera, lookInput, isFirst, EYE } from '../src/sim/camera.js';
import { createPlayer, stepPlayer } from '../src/sim/player.js';
import { Waters } from '../src/sim/water.js';
import { createCollider } from '../src/sim/collider.js';
import { toRender } from '../src/frame.js';

const flat = (h = 0) => ({ renderY: () => h });
const mk = (o = {}) => ({ x: 0, y: 0, h: 0, heading: 0, speed: 0, vx: 0, vy: 0, mode: 'walk', ...o });
const run = (cam, p, view, field, n, dt = 1 / 30) => { let r; for (let i = 0; i < n; i++) r = stepCamera(cam, p, dt, view, field); return r; };
const pitchOf = r => { const d = r.position.map((v, i) => v - r.target[i]); return Math.atan2(d[1], Math.hypot(d[0], d[2])) * 180 / Math.PI; };

test('pitch never leaves 4-88 degrees for any pitchAdj', () => {
  for (const adj of [-500, -70, 0, 70, 500]) {
    const r = run(createCamera('tilt'), mk(), { userYaw: 0, pitchAdj: adj, zoom: 1 }, flat(-1000), 200);
    const p = pitchOf(r);
    assert.ok(p >= 4 - 1e-6 && p <= 88 + 1e-6, `${adj} -> ${p}`);
  }
});

test('zoom clamps to 0.2-4 of the base distance', () => {
  const dist = z => { const r = run(createCamera('tilt'), mk(), { userYaw: 0, pitchAdj: 0, zoom: z }, flat(-1000), 400); return Math.hypot(...r.position.map((v, i) => v - r.target[i])); };
  assert.ok(Math.abs(dist(100) / dist(4) - 1) < 1e-6);
  assert.ok(Math.abs(dist(0.001) / dist(0.2) - 1) < 1e-6);
  assert.ok(Math.abs(dist(1) - 185) < 1);
});

test('follow yaw converges to the heading after 2.2 s without user input', () => {
  const cam = createCamera('follow'), p = mk({ heading: 1.2, speed: 40, vx: 0, vy: 0 });
  const view = { userYaw: 0.5, pitchAdj: 0, zoom: 1 };
  stepCamera(cam, mk({ heading: 0 }), 1 / 30, { ...view, userYaw: 0 }, flat());
  stepCamera(cam, p, 1 / 30, view, flat());   // the user just rotated the view
  run(cam, p, view, flat(), 55);               // 2 s: still inside the idle window
  assert.ok(Math.abs(cam.yaw - 1.2) > 0.3);
  const r = run(cam, p, view, flat(), 600);
  assert.ok(Math.abs(r.yaw - 1.2) < 0.02, String(r.yaw));
  assert.ok(Math.abs(view.userYaw) < 0.01);
});

test('user input in follow mode holds the heading re-alignment', () => {
  const cam = createCamera('follow'), p = mk({ heading: 1, speed: 40 }), view = { userYaw: 0, pitchAdj: 0, zoom: 1 };
  run(cam, mk({ heading: 0 }), view, flat(), 3);
  for (let i = 0; i < 150; i++) { view.userYaw += 0.01; stepCamera(cam, p, 1 / 30, view, flat()); }
  assert.ok(Math.abs(cam.base) < 0.05);
});

test('camera never goes below terrain + 12 m', () => {
  const field = { renderY: () => 400 };
  const r = run(createCamera('tilt'), mk({ h: 0 }), { userYaw: 0, pitchAdj: -70, zoom: 0.2 }, field, 200);
  assert.ok(r.position[1] >= 412 - 1e-6);
});

test('tilt yaw uses userYaw; position sits behind (south of) the target at yaw 0; target leads by velocity', () => {
  const p = mk({ x: 10, y: 20, vx: 10, vy: 0, speed: 10 });
  const r = run(createCamera('tilt'), p, { userYaw: 0, pitchAdj: 0, zoom: 1 }, flat(), 600);
  assert.ok(r.position[2] > r.target[2]);
  const [X] = toRender(10, 20);
  assert.ok(r.target[0] > X + 2);
});

test('fov widens for a fast plane', () => {
  const r = run(createCamera('tilt'), mk({ mode: 'plane', speed: 78 * 16, h: 600 }), { userYaw: 0, pitchAdj: 0, zoom: 1 }, flat(), 600);
  assert.ok(r.fov > 65 && r.fov <= 66.01);
});

test('1인칭: the eyes are where the explorer is and look the way they go; the picture is as wide as eyes see on any screen', () => {
  for (const mode of Object.keys(EYE)) {
    const cam = createCamera('first'); cam.aspect = 1.6; const p = mk({ mode, x: 100, y: 50, h: 7, heading: 1.1 }), r = run(cam, p, { userYaw: 0, pitchAdj: 0, zoom: 1 }, flat(), 30), [X, Z] = toRender(100, 50);
    assert.equal(r.first, true); assert.ok(Math.abs(r.yaw - 1.1) < 1e-6, mode); assert.ok(Math.hypot(r.position[0] - X, r.position[2] - Z) <= EYE[mode].ahead + 1e-6); assert.ok(Math.abs(r.position[1] - 7 - EYE[mode].up) < 0.1, `${mode}: ${r.position[1]}`);
    assert.ok(Math.abs(Math.atan2(r.target[0] - r.position[0], r.position[2] - r.target[2]) - 1.1) < 1e-6 && r.target[1] < r.position[1], 'ahead and a little down');
  }
  const fov = (aspect, zoom = 1) => { const cam = createCamera('first'); cam.aspect = aspect; return run(cam, mk(), { userYaw: 0, pitchAdj: 0, zoom }, flat(), 90).fov; };
  assert.ok(fov(1.78) > 40 && fov(1.78) < 60, String(fov(1.78))); assert.ok(fov(0.46) > 70 && fov(0.46) <= 84, String(fov(0.46))); assert.ok(fov(1.6, 0.5) < fov(1.6) * 0.65, 'zooming looks closer');
  const down = run(createCamera('first'), mk(), { userYaw: 0, pitchAdj: 500, zoom: 1 }, flat(), 5), up = run(createCamera('first'), mk(), { userYaw: 0, pitchAdj: -500, zoom: 1 }, flat(), 5);
  assert.ok(pitchOf(down) > 70 && pitchOf(down) < 80 && pitchOf(up) < -45 && pitchOf(up) > -55, 'down to the feet and up at the sky, never over');
  assert.equal(isFirst(createCamera('first'), mk({ mode: 'boat' })), false); assert.ok(!stepCamera(createCamera('first'), mk({ mode: 'boat' }), 0.03, {}, flat()).first, 'the ferry is seen from behind');
});

test('1인칭 on foot: left and right turn the head, up goes that way, a drag looks round and becomes the way ahead; a guided way leads the eyes', () => {
  const cam = createCamera('first'), view = { userYaw: 0, pitchAdj: 0, zoom: 1 }, field = { renderY: () => 0, heightAt: () => 0 }, p = createPlayer({ x: 0, y: 0, mode: 'walk' }), s = { field, water: new Waters([]), collider: createCollider([]), bounds: null };
  p.heading = p.facing = 0;
  const go = (x, y, n, trip = false) => { for (let i = 0; i < n; i++) { const input = lookInput(cam, p, view, { x, y, camYaw: cam.yaw, camMode: 'follow' }, trip, 1 / 30); stepPlayer(p, { ...input, target: null }, s, 1 / 30); stepCamera(cam, p, 1 / 30, view, field); } };
  go(1, 0, 15); const yaw = cam.base; assert.ok(yaw > 0.7 && yaw < 1.2, `turned right on the spot: ${yaw}`); assert.ok(Math.hypot(p.x, p.y) < 1e-6); assert.ok(Math.abs(p.heading - yaw) < 1e-6, 'and so does the arrow on the map');
  go(0, 1, 60); assert.ok(Math.abs(Math.atan2(p.x, -p.y) - yaw) < 0.03 && Math.hypot(p.x, p.y) > 60, 'straight ahead'); assert.ok(Math.abs(cam.base - yaw) < 1e-6);
  const from = [p.x, p.y]; go(0, 0, 60); const still = [p.x, p.y]; go(0, -1, 40); assert.ok((p.x - still[0]) * Math.sin(yaw) - (p.y - still[1]) * Math.cos(yaw) < -10, 'down steps back'); assert.ok(Math.abs(cam.base - yaw) < 1e-6, 'without turning round'); assert.ok(from);
  view.userYaw = 0.5; go(0, 0, 3); assert.ok(Math.abs(cam.base - yaw - 0.5) < 1e-6 && view.userYaw === 0);
  go(0, 0, 60); p.heading = -1; go(0, 0, 90, true); assert.ok(Math.abs(cam.base + 1) < 0.02, `a guided way: ${cam.base}`);
});

test('1인칭: the seat leans into a turn and slopes with the road, a look aside is of the head alone and not behind; no leaning with less motion', () => {
  const go = (o, view = {}, calm = false, field = flat()) => { const cam = createCamera('first'), v = { userYaw: 0, pitchAdj: 0, zoom: 1, ...view }; cam.calm = calm; return run(cam, mk({ h: 0, ...o }), v, field, 90); };
  const plane = go({ mode: 'plane', bank: -0.5, climb: 40, heading: 0.4 }); assert.ok(plane.seat.roll < -0.25 && plane.seat.pitch > 0.1, JSON.stringify(plane.seat)); assert.deepEqual(['roll', 'pitch'].map((k) => Math.abs(go({ mode: 'plane', bank: -0.5, climb: 40 }, {}, true).seat[k])), [0, 0]);
  const hill = { renderY: (x, y) => -y * 0.15, heightAt: () => 0 }, car = go({ mode: 'car', heading: 0 }, {}, false, hill); assert.ok(car.seat.pitch > 0.08 && car.seat.pitch < 0.15, 'uphill to the north'); assert.ok(go({ mode: 'car', heading: Math.PI }, {}, false, hill).seat.pitch < -0.08);
  const aside = go({ mode: 'car', heading: 1 }, { userYaw: 0.8 }); assert.ok(Math.abs(aside.seat.yaw - 1) < 1e-3 && Math.abs(aside.look.yaw - 0.8) < 1e-3 && Math.abs(aside.yaw - 1.8) < 1e-3); assert.ok(go({ mode: 'car' }, { userYaw: 3 }).look.yaw < 2.2, 'not behind');
});
