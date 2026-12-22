import test from 'node:test';
import assert from 'node:assert/strict';
import { HeightField } from '../src/world/heightfield.js';
import { createCollider } from '../src/sim/collider.js';
import { buildRoadGraph } from '../src/sim/roadgraph.js';
import { WaterGuard } from '#game/water.js';
import { RoadNavigator } from '#game/navigation.js';
import { FLIGHT, createPlayer, stepPlayer, setMode, waterSurface, speedMax, TOAST, FACING_RATE, WALK_RAMP, QUICK_TURN, QUICK_TURN_RATE, ROAD_ROOM, NEAR } from '../src/sim/player.js';

const DT = 1 / 30;
const ring = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const bounds = [-3000, -3000, 3000, 3000];
const bbox = pts => [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
const road = (points, highway = 'tertiary') => ({ kind: 'road', tags: { highway }, points, holes: [], bounds: bbox(points) });
const poly = (tags, points) => ({ tags, points, holes: [], bounds: bbox(points) });

function world(extra = []) {
  const features = [
    poly({ building: 'yes' }, ring(100, -50, 140, 50)),                    // wall west face at x=100
    poly({ natural: 'water', water: 'reservoir' }, ring(-400, 300, 400, 700)),  // pond
    road([[-600, 0], [0, 0], [600, 0]]),                                      // east-west road, y=0
    road([[0, -600], [0, 0], [0, 600]]),
    ...extra,
  ];
  const field = new HeightField({ w: 241, h: 241, cell: 25 }, new Float32Array(241 * 241).fill(10));
  return {
    field, bounds,
    collider: createCollider([ring(100, -50, 140, 50)]),
    graph: buildRoadGraph(features.filter(f => f.tags.highway)),
    water: new WaterGuard(features), navigator: new RoadNavigator(features),
  };
}
const run = (p, input, s, n) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...stepPlayer(p, input, s, DT).events); return ev; };
// stick pointing east with camera yaw 0: right = (1, 0)
const east = { x: 1, y: 0, camYaw: 0, camMode: 'tilt', target: null };
const north = { x: 0, y: 1, camYaw: 0, camMode: 'tilt', target: null };

test('free walk slides along a wall', () => {
  const s = world(), p = createPlayer({ x: 60, y: -30, movementMode: 'free', speedSetting: 2 });
  // heading east-south-east into the west face of the building
  const input = { x: 1, y: -0.3, camYaw: 0, camMode: 'tilt', target: null };
  run(p, input, s, 45);
  assert.ok(p.x <= 100 - 5 + 1e-6 && p.x > 80, `x ${p.x}`);
  assert.ok(p.y > -30 + 15, `slid south ${p.y}`);
  assert.ok(!s.collider.containing(p.x, p.y));
});

test('free walk speed is 78 * setting', () => {
  const s = world(), p = createPlayer({ x: -500, y: -200, movementMode: 'free', speedSetting: 1 });
  run(p, east, s, 120);
  assert.ok(Math.abs(p.speed - 78) < 1, `speed ${p.speed}`);
  assert.ok(Math.abs(p.heading - Math.PI / 2) < 0.05);
});

test('water blocks walk but not plane', () => {
  const s = world(), w = createPlayer({ x: 0, y: 200, movementMode: 'free', speedSetting: 3 });
  const ev = run(w, { x: 0, y: -1, camYaw: 0, camMode: 'tilt', target: null }, s, 200);   // south, into the pond
  assert.ok(ev.includes('water'));
  assert.ok(!s.water.blocked([w.x, w.y]) && w.y < 300);
  const f = createPlayer({ x: 0, y: 200, mode: 'plane' });
  f.alt = 700; f.heading = Math.PI; f.speed = 500;
  run(f, { x: 0, y: 1, camYaw: Math.PI, camMode: 'follow', target: null }, s, 20);
  assert.ok(f.y > 500 && s.water.blocked([f.x, f.y]), `plane y ${f.y}`);
});

// 길로만 is the bike's: it keeps to the roads, ROAD_ROOM either side of their middle. A walk goes anywhere.
test('a walk leaves the road as it likes, whatever the movement setting', () => {
  for (const movementMode of ['roads', 'free']) {
    const s = world(), p = createPlayer({ x: -300, y: 0, movementMode });
    assert.ok(setMode(p, 'bike', s).ok); assert.ok(setMode(p, 'walk', s).ok);
    run(p, north, s, 90);
    assert.ok(Math.abs(p.x + 300) < 1e-6 && p.y < -200, `${movementMode}: straight off the road to ${p.x},${p.y}`);
    const at = p.y; run(p, rest, s, 30); assert.ok(p.speed === 0 && at - p.y < 16, `${movementMode}: a short glide to a stop`);
  }
});

test('a walk is stopped by a building beside the road, and by water', () => {
  const s = world(), p = createPlayer({ x: 40, y: 20 });
  run(p, east, s, 100); assert.ok(Math.abs(p.x - 95) < 0.1 && p.speed < 1, `at the wall: ${p.x}, ${p.speed} m/s`);
  const q = createPlayer({ x: -200, y: 200 }), ev = run(q, { ...north, y: -1 }, s, 100);
  assert.ok(ev.includes('water') && q.y <= 300, `on the shore: ${q.y}`);
});

test('a bike in 길로만 mode has room on the road: across it to the edge, along the edge at full speed', () => {
  const s = world(), p = createPlayer({ x: -500, y: 0, mode: 'bike' }), vmax = speedMax(p);
  run(p, north, s, 60);
  assert.ok(Math.abs(p.y + ROAD_ROOM) < 0.01 && Math.abs(p.x + 500) < 1e-6 && p.speed < 1, `rode to the edge and stands there: ${p.x},${p.y} at ${p.speed}`);
  const x = p.x; run(p, { x: 0.7, y: 0.7, camYaw: 0, camMode: 'tilt', target: null }, s, 60);
  assert.ok(Math.abs(p.y + ROAD_ROOM) < 0.01 && p.x - x > 1.6 * vmax && p.speed > 0.95 * vmax, `on along the edge: ${p.x - x} m at ${p.speed}`);
  run(p, east, s, 90);
  assert.ok(p.x > 145, `past the building that stands across the road: ${p.x}`);
  const f = createPlayer({ x: -500, y: 0, mode: 'bike', movementMode: 'free' }); run(f, north, s, 60);
  assert.ok(f.y < -200, 'in 자유롭게 mode it leaves the road');
});

test('no jumps where a road runs through a building: riding in the middle, to the side, stopping, getting off', () => {
  const s = world();
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 60; k++) {
    const p = createPlayer({ x: 60 + rnd() * 120, y: rnd() * 6 - 3, mode: 'bike' }), vmax = speedMax(p);
    let a = 0;
    for (let i = 0; i < 200; i++) {
      if (i % 20 === 0) a = rnd() * 2 * Math.PI;
      const x = p.x, y = p.y;
      stepPlayer(p, { x: Math.cos(a), y: Math.sin(a), camYaw: 0, camMode: 'tilt', target: null }, s, DT);
      const d = Math.hypot(p.x - x, p.y - y);
      assert.ok(d <= vmax * DT * 1.05 + 0.35, `ride ${k} step ${i}: ${d.toFixed(2)} m at ${x.toFixed(1)},${y.toFixed(1)}`);
    }
  }
  const p = createPlayer({ x: 120, y: 0, mode: 'bike' });
  setMode(p, 'walk', s);
  assert.ok(!s.collider.blocked(p.x, p.y, 4.9), `got off beside the building: ${p.x},${p.y}`);
  const x = p.x, y = p.y; stepPlayer(p, rest, s, DT); assert.deepEqual([p.x, p.y], [x, y]);
});

test('a walk through a door-less gap between two buildings: never inside one', () => {
  const s = { ...world(), collider: createCollider([ring(100, -50, 140, -3), ring(100, 3, 140, 50)]) }, p = createPlayer({ x: 60, y: 1 });
  for (let i = 0; i < 120; i++) { stepPlayer(p, { ...east, y: Math.sin(i / 7) * 0.4 }, s, DT); assert.ok(!s.collider.blocked(p.x, p.y, 0), `${p.x},${p.y}`); }
});

test('a bike taken out in a field is not pulled onto a road: it rides freely until it is on one', () => {
  const s = world(), p = createPlayer({ x: -300, y: -200 });
  assert.ok(setMode(p, 'bike', s).ok); assert.deepEqual([p.x, p.y], [-300, -200]);
  run(p, { ...east, x: -1 }, s, 15); assert.ok(p.x < -330 && Math.abs(p.y + 200) < 1e-6);
  run(p, { ...north, y: -1 }, s, 90); assert.ok(p.y <= ROAD_ROOM + 0.01 && p.y > 0, `now it keeps to the road: ${p.y}`);
});

test('the bike turns the corner of two roads with the stick held along the second', () => {
  const s = world(), p = createPlayer({ x: -60, y: 0, mode: 'bike' });
  run(p, { x: 0.8, y: 0.6, camYaw: 0, camMode: 'tilt', target: null }, s, 60);
  assert.ok(p.y < -60 && Math.abs(p.x) <= ROAD_ROOM + 0.01, `north on the crossing road: ${p.x},${p.y}`);
});

// a trip on foot: straight there, round what is in the way; a long one takes the roads
test('a tap in a field is walked to in a straight line, off the roads', () => {
  const s = world(), p = createPlayer({ x: -300, y: -40 });
  run(p, tap([-500, -300]), s, 200);
  assert.ok(Math.hypot(p.x + 500, p.y + 300) < 1e-6 && p.route.length === 0, `${p.x},${p.y}`);
});

test('a trip on foot goes round a building and round the pond', () => {
  const s = world();
  for (const [from, to] of [[[60, 0], [200, 10]], [[-430, 500], [430, 520]]]) {
    const p = createPlayer({ x: from[0], y: from[1] }), ev = [];
    for (let i = 0; i < 900 && !(p.routeKey && !p.route?.length); i++) {
      ev.push(...stepPlayer(p, tap(to), s, DT).events);
      assert.ok(!s.collider.blocked(p.x, p.y, 4.5) && !s.water.blocked([p.x, p.y]), `on free ground at ${p.x},${p.y}`);
    }
    assert.deepEqual(ev, []); assert.ok(Math.hypot(p.x - to[0], p.y - to[1]) < 1e-6, `${p.x},${p.y}`);
  }
});

test('a trip to a point in a building ends at its wall, to one out in the pond on the shore', () => {
  const s = world(), p = createPlayer({ x: 60, y: 20 });
  run(p, tap([110, 20]), s, 200); assert.ok(Math.abs(p.x - 95) < 0.1 && Math.abs(p.y - 20) < 0.1, `${p.x},${p.y}`);
  assert.deepEqual(p.routeAccess, [p.x, p.y]);
  const q = createPlayer({ x: -100, y: 200 }); run(q, tap([-100, 340]), s, 300);
  assert.ok(!s.water.blocked([q.x, q.y]) && Math.hypot(q.x + 100, q.y - 340) < 60 && q.route.length === 0, `${q.x},${q.y}`);
});

test('a trip longer than NEAR takes the roads, and leaves them for its goal', () => {
  const s = world(), p = createPlayer({ x: -580, y: -60 }), seen = [];
  stepPlayer(p, tap([500, -80]), s, DT);
  assert.ok(Math.hypot(1080, 20) > NEAR && p.route.some(q => q[0] === 0 && q[1] === 0), 'by the crossing of the roads');
  for (let i = 0; i < 700 && p.route?.length; i++) { stepPlayer(p, tap([500, -80]), s, DT); seen.push([p.x, p.y]); }
  assert.ok(seen.filter(q => Math.abs(q[1]) < 0.01).length > 0.7 * seen.length, 'mostly on the road');
  assert.ok(Math.hypot(p.x - 500, p.y + 80) < 1e-6, `${p.x},${p.y}`);
});

test('a long trip on foot goes round a building that stands across its road', () => {
  const s = world(), p = createPlayer({ x: -580, y: 0 });
  for (let i = 0; i < 800 && !(p.routeKey && !p.route?.length); i++) { stepPlayer(p, tap([560, 0]), s, DT); assert.ok(!s.collider.blocked(p.x, p.y, 0), `not inside it at ${p.x},${p.y}`); }
  assert.ok(Math.hypot(p.x - 560, p.y) < 1e-6, `${p.x},${p.y}`);
});

test('a road on the far side of water only: no way, rather than a walk into the water', () => {
  const s = world(), sea = { blocked: q => q[1] > 900 && q[1] < 1700, waterAt: () => null, nearestLand: q => q, clip: (a, b) => { for (let k = 1; k <= 300; k++) { const q = [a[0] + (b[0] - a[0]) * k / 300, a[1] + (b[1] - a[1]) * k / 300]; if (sea.blocked(q)) return { position: a, blocked: true }; } return { position: b, blocked: false }; } };
  s.water = sea;
  const p = createPlayer({ x: 0, y: 1900 }), ev = run(p, tap([500, 0]), s, 5);
  assert.ok(ev.includes('no-route') && !ev.includes('water') && p.y === 1900, `${ev}`);
});

test('roads-mode tap target follows a route', () => {
  const s = world(), p = createPlayer({ x: -200, y: 0, mode: 'bike', movementMode: 'roads' });
  run(p, { x: 0, y: 0, camYaw: 0, camMode: 'tilt', target: [0, 300] }, s, 400);
  assert.ok(Math.hypot(p.x, p.y - 300) < 2, `${p.x},${p.y}`);
});

// C1 (2D walkTo): a road route to an off-road goal ends on the road at its access point, which the player keeps
// (game/travel.js opens the place there); input.maxAccess bounds how far that may be (a place 350 m, a tap 800 m)
test('roads-mode route to an off-road goal ends at the access point, within input.maxAccess', () => {
  const s = world(), p = createPlayer({ x: -200, y: 0, mode: 'bike', movementMode: 'roads' });
  run(p, { x: 0, y: 0, camYaw: 0, camMode: 'tilt', target: [300, 200], maxAccess: 350 }, s, 400);
  assert.deepEqual(p.routeAccess, [300, 0]);
  assert.equal(p.route.length, 0, 'the route ran out');
  assert.ok(Math.hypot(p.x - 300, p.y) < 1e-6, `${p.x},${p.y}`);
  const far = createPlayer({ x: -200, y: 0, mode: 'bike', movementMode: 'roads' });   // 672 m from the nearest road
  assert.ok(run(far, { x: 0, y: 0, camYaw: 0, camMode: 'tilt', target: [1100, 450], maxAccess: 350 }, s, 2).includes('no-route'));
  assert.equal(far.routeAccess, null);
  const tap = createPlayer({ x: -200, y: 0, mode: 'bike', movementMode: 'roads' });
  assert.ok(!run(tap, { x: 0, y: 0, camYaw: 0, camMode: 'tilt', target: [1100, 450] }, s, 2).includes('no-route'), 'a tap reaches 800 m');
  assert.deepEqual(tap.routeAccess, [600, 0]);
});

test('free tap target walks straight and stops', () => {
  const s = world(), p = createPlayer({ x: -300, y: -200, movementMode: 'free', speedSetting: 2 });
  run(p, { x: 0, y: 0, camYaw: 0, camMode: 'tilt', target: [-100, -200] }, s, 300);
  assert.ok(Math.hypot(p.x + 100, p.y + 200) < 20, `${p.x},${p.y}`);
  assert.ok(p.speed < 5);
});

test('setMode car 700 m from roads fails', () => {
  const s = world(), p = createPlayer({ x: 1500, y: 1500, movementMode: 'free' });
  const r = setMode(p, 'car', s);
  assert.equal(r.ok, false); assert.ok(r.toast); assert.equal(p.mode, 'walk');
  const q = createPlayer({ x: 200, y: 30 });
  assert.equal(setMode(q, 'car', s).ok, true); assert.equal(q.mode, 'car');
});

test('car drives along the road and exposes velocity', () => {
  const s = world(), p = createPlayer({ x: -300, y: 4, movementMode: 'roads' });
  p.heading = Math.PI / 2;
  assert.ok(setMode(p, 'car', s).ok);
  run(p, { x: 0, y: 1, camYaw: Math.PI / 2, camMode: 'follow', target: null }, s, 40);
  assert.ok(p.speed > 20 && Math.abs(p.vx - Math.sin(p.heading) * p.speed) < 1e-9, [p.speed, p.vx, p.heading, p.x, p.y].join(' '));
  assert.ok(Math.abs(p.y) < 8 && p.x > -300);
});

test('plane landing over water is refused', () => {
  const s = world(), p = createPlayer({ x: 0, y: 500, mode: 'walk', movementMode: 'free' });
  p.x = 0; p.y = 200; assert.ok(setMode(p, 'plane', s).ok);
  p.y = 500;
  const r = setMode(p, 'walk', s);
  assert.equal(r.ok, false); assert.equal(p.pending, null); assert.equal(p.mode, 'plane');
});

test('plane landing as car far from roads becomes walk', () => {
  const s = world(), p = createPlayer({ x: 1500, y: 1500, mode: 'plane', movementMode: 'free' });
  p.alt = 400;
  assert.ok(setMode(p, 'car', s).ok); assert.equal(p.pending, 'car');
  let toast, ev = [];
  for (let i = 0; i < 600 && p.pending; i++) { const r = stepPlayer(p, north, s, DT); ev.push(...r.events); if (r.toast) toast = r.toast; }
  assert.equal(p.mode, 'walk'); assert.ok(ev.includes('landed')); assert.ok(toast);
  assert.ok(Math.abs(p.h - s.field.renderY(p.x, p.y)) < 3);
});

test('plane landing as car near road puts a car on the road', () => {
  const s = world(), p = createPlayer({ x: -300, y: 40, mode: 'walk', movementMode: 'free' });
  setMode(p, 'slowplane', s);
  assert.ok(setMode(p, 'car', s).ok);
  for (let i = 0; i < 900 && p.pending; i++) stepPlayer(p, { x: 0, y: 0, camYaw: 0, camMode: 'tilt', target: null }, s, DT);
  assert.equal(p.mode, 'car'); assert.ok(p.car); assert.ok(Math.abs(p.y) < 6);
});

test('plane speed equals 78*1.4*16 and altitude holds above ground', () => {
  const s = world(), p = createPlayer({ x: -2000, y: -2000, mode: 'walk', movementMode: 'free', speedSetting: 1.4 });
  const ev = [];
  setMode(p, 'plane', s);
  ev.push(...stepPlayer(p, north, s, DT).events);
  assert.ok(ev.includes('took-off'));
  const input = { x: 0, y: 1, camYaw: 0, camMode: 'follow', target: null };
  run(p, input, s, 700);
  assert.ok(Math.abs(p.speed - 78 * 1.4 * 16) < 1, `speed ${p.speed}`);
  assert.ok(p.h > s.field.renderY(p.x, p.y) + 400, `h ${p.h}`);
});

// the planes answer the stick in both cameras: they always turn toward it (straight back too), in little room, and stop
// soon after it is let go
const airborne = (mode, s) => { const p = createPlayer({ x: 0, y: 0, mode: 'walk', movementMode: 'free' }); setMode(p, mode, s); run(p, { x: 0, y: 1, camYaw: 0, camMode: 'tilt', target: null }, s, 150); return p; };
const openWorld = () => { const s = world(); s.bounds = [-60000, -60000, 60000, 60000]; return s; };
test('a plane turns toward the stick from any heading on the tilted map, straight back within 3 s', () => {
  for (const mode of ['slowplane', 'plane']) for (const [x, y, want] of [[1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2], [0, -1, Math.PI], [0.7, -0.7, 3 * Math.PI / 4]]) {
    const s = openWorld(), p = airborne(mode, s), from = [p.x, p.y];
    assert.ok(Math.abs(p.heading) < 0.01 && p.speed > 200, `${mode} flies north first (${p.speed})`);
    let wide = 0;
    for (let i = 0; i < 90; i++) { stepPlayer(p, { x, y, camYaw: 0, camMode: 'tilt', target: null }, s, DT); wide = Math.max(wide, Math.hypot(p.x - from[0], p.y - from[1])); }
    const off = Math.abs(Math.atan2(Math.sin(p.heading - want), Math.cos(p.heading - want)));
    assert.ok(off < 0.1, `${mode} to ${x},${y}: ${off.toFixed(2)} rad off after 3 s`);
    assert.ok(p.speed > 40, `${mode} keeps flying: ${p.speed}`);
    assert.ok(wide < (mode === 'plane' ? 3200 : 800), `${mode} turned within ${wide.toFixed(0)} m`);
  }
});
test('behind the plane the stick is a wheel: left and right turn without losing the air, down brakes', () => {
  for (const mode of ['slowplane', 'plane']) {
    const s = openWorld(), p = airborne(mode, s), vmax = p.speed;
    run(p, { x: 1, y: 0, camYaw: 0, camMode: 'follow', target: null }, s, 60);
    assert.ok(Math.abs(p.turnRate) > 1.4, `${mode} turns: ${p.turnRate}`);
    assert.ok(p.speed > vmax * 0.4, `${mode} flies on through the turn: ${p.speed}`);
    run(p, { x: 0, y: -1, camYaw: 0, camMode: 'follow', target: null }, s, 60);
    assert.ok(p.speed < vmax * 0.02, `${mode} braked: ${p.speed}`);
  }
});
test('a plane slows to a stop after the stick is let go, and 위로 / 아래로 change its height within limits', () => {
  for (const [mode, reach] of [['slowplane', 320], ['plane', 1300]]) {
    const s = openWorld(), p = airborne(mode, s), at = [p.x, p.y], none = { x: 0, y: 0, camYaw: 0, camMode: 'tilt', target: null };
    run(p, none, s, 240);
    assert.equal(p.speed, 0, mode); assert.ok(Math.hypot(p.x - at[0], p.y - at[1]) < reach, `${mode} glided ${Math.hypot(p.x - at[0], p.y - at[1]).toFixed(0)} m`);
    const ground = s.field.renderY(p.x, p.y), high = p.alt;
    run(p, { ...none, lift: 1 }, s, 60); const up = p.alt;
    assert.ok(up > high + 150, `${mode} up: ${high.toFixed(0)} -> ${up.toFixed(0)}`);
    run(p, none, s, 90); assert.ok(Math.abs(p.alt - ground - p.cruise) < 30, `${mode} holds the new height`);
    run(p, { ...none, lift: -1 }, s, 400);
    assert.ok(p.alt - ground >= FLIGHT[mode].low - 1 && p.alt - ground < FLIGHT[mode].low + 20, `${mode} lowest: ${(p.alt - ground).toFixed(0)}`);
    run(p, { ...none, lift: 1 }, s, 400);
    assert.ok(p.alt - ground <= FLIGHT[mode].high + 1, `${mode} highest: ${(p.alt - ground).toFixed(0)}`);
  }
});
test('a thumb resting a hair off the middle neither steers a plane nor breaks it', () => {
  for (const camMode of ['tilt', 'follow']) {
    const s = openWorld(), p = airborne('slowplane', s), h = p.heading;
    run(p, { x: 0.00175, y: -0.00058, camYaw: 0, camMode, target: null }, s, 60);
    assert.ok(Math.abs(p.heading - h) < 1e-6 && Number.isFinite(p.x), camMode);
  }
});
test('위로 and 아래로 answer at once, also right after one another', () => {
  for (const mode of ['slowplane', 'plane']) {
    const s = openWorld(), p = airborne(mode, s), none = { x: 0, y: 0, camYaw: 0, camMode: 'tilt', target: null };
    run(p, none, s, 120);
    run(p, { ...none, lift: 1 }, s, 45); const top = p.alt;
    run(p, { ...none, lift: -1 }, s, 6); assert.ok(p.climb < 0 && p.alt < top, `${mode} goes down within 6 steps of 아래로 (${p.climb.toFixed(1)} m/s)`);
    run(p, { ...none, lift: -1 }, s, 20); const low = p.alt;
    run(p, { ...none, lift: 1 }, s, 6); assert.ok(p.climb > 0 && p.alt > low, `${mode} goes up within 6 steps of 위로 (${p.climb.toFixed(1)} m/s)`);
  }
});
test('a flight to a place slows down to it and ends over it, from any side', () => {
  for (const mode of ['slowplane', 'plane']) for (const goal of [[0, 9000], [7000, -2000], [-600, 300]]) {
    const s = openWorld(), p = airborne(mode, s);
    let d = Infinity, i = 0;
    for (; i < 1500; i++) { stepPlayer(p, { x: 0, y: 0, camYaw: 0, camMode: 'tilt', target: goal }, s, DT); d = Math.hypot(goal[0] - p.x, goal[1] - p.y); if (d < p.speed * 0.4 + 20) break; }
    assert.ok(i < 1500, `${mode} to ${goal} arrives`);
    run(p, { x: 0, y: 0, camYaw: 0, camMode: 'tilt', target: null }, s, 120);
    assert.ok(Math.hypot(goal[0] - p.x, goal[1] - p.y) < 120, `${mode} to ${goal}: stops ${Math.hypot(goal[0] - p.x, goal[1] - p.y).toFixed(0)} m off`);
  }
});

test('boat is left alone', () => {
  const s = world(), p = createPlayer({ x: 5, y: 5, mode: 'boat' });
  stepPlayer(p, east, s, DT); assert.equal(p.x, 5);
});

test('free walk: diagonal stick is capped at vmax, half stick settles at half', () => {
  const s = world(), p = createPlayer({ x: -2000, y: -2000, movementMode: 'free', speedSetting: 1 });
  run(p, { x: 1, y: 1, camYaw: 0, camMode: 'tilt', target: null }, s, 150);
  assert.ok(Math.abs(p.speed - 78) < 0.5, `diagonal ${p.speed}`);
  const q = createPlayer({ x: -2000, y: -2000, movementMode: 'free', speedSetting: 1 });
  run(q, { x: 0.5, y: 0, camYaw: 0, camMode: 'tilt', target: null }, s, 150);
  assert.ok(Math.abs(q.speed - 39) < 0.5, `half ${q.speed}`);
});

// I1: a sea south of y = 1000 (dry land north of it)
const seaWorld = () => world([poly({ natural: 'water', water: 'sea' }, ring(-3000, 1000, 3000, 2990))]);
const flyingSouth = (s, mode, x, y) => {
  const p = createPlayer({ x, y, mode: 'walk', movementMode: 'free', speedSetting: 1 });
  setMode(p, mode, s); stepPlayer(p, { x: 0, y: 0, camYaw: 0, camMode: 'tilt' }, s, DT);
  p.heading = Math.PI; p.speed = 78 * (mode === 'plane' ? 16 : 4); p.alt = s.field.renderY(x, y) + (mode === 'plane' ? 600 : 270);
  p.x = x; p.y = y;
  return p;
};
const land = (p, s, input, max = 1200) => {
  const out = { events: [], toasts: [] };
  for (let i = 0; i < max && p.pending; i++) { const r = stepPlayer(p, input, s, DT); out.events.push(...r.events); if (r.toast) out.toasts.push(r.toast); }
  return out;
};
const still = { x: 0, y: 0, camYaw: Math.PI, camMode: 'follow', target: null };

test('landing with the stick released brakes and touches down near where it was chosen, on land', () => {
  const s = seaWorld();
  for (const [mode, reach] of [['slowplane', 70], ['plane', 190]]) {
    const p = flyingSouth(s, mode, -1000, 800);           // 200 m before the coast, at full speed toward the sea
    assert.ok(setMode(p, 'walk', s).ok, mode);
    const r = land(p, s, still);
    assert.equal(p.mode, 'walk', mode); assert.ok(r.events.includes('landed'), mode);
    assert.ok(Math.hypot(p.x + 1000, p.y - 800) < reach, `${mode} landed ${Math.round(p.y - 800)} m on`);
    assert.ok(!s.water.blocked([p.x, p.y]), `${mode} on land`);
    const at = [p.x, p.y];
    run(p, { x: 0.7, y: 0.7, camYaw: 0, camMode: 'tilt', target: null }, s, 60);   // and can walk away
    assert.ok(Math.hypot(p.x - at[0], p.y - at[1]) > 30, `${mode} walker moves`);
  }
});

test('touch-down over water calls the landing off and climbs back (WaterGuard decides)', () => {
  const s = seaWorld(), p = flyingSouth(s, 'slowplane', -1000, 900);
  assert.ok(setMode(p, 'walk', s).ok); assert.equal(p.pending, 'walk');
  // the stick held forward keeps the plane flying out over the sea while it descends
  const r = land(p, s, { x: 0, y: 1, camYaw: Math.PI, camMode: 'follow', target: null });
  assert.equal(p.pending, null); assert.equal(p.mode, 'slowplane');
  assert.ok(r.events.includes('landing-cancelled') && !r.events.includes('landed'));
  assert.deepEqual(r.toasts, [TOAST.water]);
  assert.ok(s.water.blocked([p.x, p.y]));
  assert.ok(p.speed >= 78 * 4 * 0.25 - 1e-6, `flies on: ${p.speed}`);
  const low = p.alt;
  run(p, still, s, 150);
  assert.ok(p.alt > low + 100, `climbs back: ${p.alt - low}`);
  assert.equal(p.mode, 'slowplane');
});

test('landing is refused only where WaterGuard says water, not on low dry land', () => {
  const s = seaWorld();
  s.field.data.fill(0.3);                                  // dry coast the carve left at its 0.3 m floor
  const p = flyingSouth(s, 'slowplane', 0, -500);
  assert.ok(setMode(p, 'walk', s).ok, 'low dry land accepts a landing');
  const q = flyingSouth(s, 'slowplane', 0, 1500);
  const r = setMode(q, 'walk', s);
  assert.equal(r.ok, false); assert.equal(r.toast, TOAST.water); assert.equal(q.pending, null);
});

test('a walker standing on water walks toward land instead of freezing, never further out', () => {
  for (const movementMode of ['free', 'roads']) {
    const s = world(), p = createPlayer({ x: 0, y: 340, movementMode, speedSetting: 1 });   // 40 m into the pond, on the x = 0 road line
    assert.ok(s.water.blocked([p.x, p.y]));
    run(p, { x: 0, y: -1, camYaw: 0, camMode: 'tilt', target: null }, s, 30);    // south: further out
    assert.ok(p.y <= 340 + 1e-6, `${movementMode} not further out: ${p.y}`);
    run(p, north, s, 90);                                                          // north: toward the shore
    assert.ok(!s.water.blocked([p.x, p.y]) && p.y < 300, `${movementMode} reached land: ${p.x},${p.y}`);
  }
});

// phase-1 follow-up: the sea floor is carved under the water plane (render Y = 0), so a landing that descends over the
// sea must stop at the water, not at the sea floor, before it is called off
const carvedSea = (depth = -5) => {
  const s = seaWorld(), { w, h, cell, data } = s.field;
  for (let j = 0; j < h; j++) if (j * cell > 1000) for (let i = 0; i < w; i++) data[j * w + i] = depth;
  return s;
};
const lowestOverWater = (p, s, input, max = 1200) => {
  const out = { events: [], low: Infinity };
  for (let i = 0; i < max && p.pending; i++) {
    out.events.push(...stepPlayer(p, input, s, DT).events);
    if (s.water.waterAt([p.x, p.y])) out.low = Math.min(out.low, p.h);
  }
  return out;
};

test('a landing called off over the sea never dips under the water plane (floor = max(ground, water level))', () => {
  const s = carvedSea(), p = flyingSouth(s, 'slowplane', -1000, 900);
  assert.ok(s.field.renderY(-1000, 2000) < -5, 'the sea floor lies under the water plane');
  assert.ok(setMode(p, 'walk', s).ok);
  const r = lowestOverWater(p, s, { x: 0, y: 1, camYaw: Math.PI, camMode: 'follow', target: null });
  assert.ok(r.events.includes('landing-cancelled') && !r.events.includes('landed'), r.events.join(','));
  assert.ok(r.low >= 0 && r.low < 3, `lowest over the sea ${r.low.toFixed(2)} m (water plane at 0)`);
  assert.equal(p.mode, 'slowplane'); assert.equal(p.pending, null);
});

test('waterSurface: the sea plane at 0, a lake at its carved shore level, null on dry land', () => {
  const s = seaWorld(), pond = s.water.waters.find((f) => f.tags.water === 'reservoir');
  const waterY = waterSurface(s.water, [{ feature: pond, level: 10 }]);
  assert.ok(Math.abs(waterY(0, 500) - (10 * 1.2 - 0.2)) < 1e-9, `pond ${waterY(0, 500)}`);
  assert.equal(waterY(0, 2000), 0);
  assert.equal(waterY(-1000, -500), null);
  assert.equal(waterSurface(s.water)(0, 500), 0, 'a water body without a carved level sits at the sea plane');
});

test('over a lake the descent floor is its water surface (services.waterY)', () => {
  const s = world(), pond = s.water.waters.find((f) => f.tags.water === 'reservoir'), { w, h, cell, data } = s.field;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (s.water.waterAt([i * cell, j * cell])) data[j * w + i] = 8.4;   // the carve: shore 10 - 1.6
  s.waterY = waterSurface(s.water, [{ feature: pond, level: 10 }]);
  const p = createPlayer({ x: 200, y: 500, mode: 'slowplane', movementMode: 'free' });
  p.alt = 60; p.speed = 20; p.pending = 'walk';   // a landing that drifted out over the pond
  const r = lowestOverWater(p, s, still);
  assert.ok(r.events.includes('landing-cancelled'), r.events.join(','));
  assert.ok(r.low >= 11.8 - 1e-6, `lowest over the pond ${r.low.toFixed(2)} (surface 11.8, floor ${s.field.renderY(200, 500).toFixed(2)})`);
});

// phase 3a: walking and riding ease in and out, and the body (facing) turns instead of snapping
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const angleTo = (a, b) => Math.abs(wrap(a - b));
const rest = { x: 0, y: 0, camYaw: 0, camMode: 'tilt', target: null };
const tap = target => ({ x: 0, y: 0, camYaw: 0, camMode: 'tilt', target });
// one snapshot per frame
const frames = (p, input, s, n, dt = DT) => Array.from({ length: n }, () => {
  stepPlayer(p, input, s, dt);
  return { x: p.x, y: p.y, speed: p.speed, moving: p.moving, heading: p.heading, facing: p.facing, turnRate: p.turnRate };
});
// along the route (-200, 0) -> (0, 0) -> (0, 250): east on the y = 0 road, then south on the x = 0 road
const along = q => (Math.abs(q.y) < 1e-9 ? q.x + 200 : 200 + q.y);

test('roads-mode walk ramps up from rest and cruises at vmax', () => {
  for (const mode of ['walk', 'bike']) {
    const s = world(), p = createPlayer({ x: -500, y: 0, mode, movementMode: 'roads' }), vmax = speedMax(p);
    const f = frames(p, east, s, 60);
    assert.ok(f[0].speed > 0 && f[0].speed < 0.5 * vmax, `${mode} after 1 frame ${f[0].speed}`);
    assert.ok(f[17].speed >= 0.95 * vmax, `${mode} after 0.6 s ${f[17].speed}`);
    assert.ok(Math.abs(f[17].speed - vmax * (1 - Math.exp(-WALK_RAMP * 0.6))) < 1e-6, `${mode} damps with WALK_RAMP`);
    assert.ok(f.every(q => q.speed <= vmax + 1e-9), `${mode} never above vmax`);
    assert.ok(Math.abs(f[59].x - f[58].x - vmax * DT) < 0.01, `${mode} cruises at vmax: ${(f[59].x - f[58].x) / DT}`);
    assert.ok(f.every(q => Math.abs(q.y) < 1e-6), `${mode} stays on the road`);
  }
});

test('roads-mode tap trip eases to a stop at the route end and arrives', () => {
  const s = world(), p = createPlayer({ x: -200, y: 0, movementMode: 'roads' }), vmax = speedMax(p);
  const f = frames(p, tap([0, 250]), s, 300);
  const moving = f.filter(q => q.moving), last = moving.slice(-3).map(q => q.speed);
  assert.ok(last[0] > last[1] && last[1] > last[2], `the last 3 frames slow down: ${last.map(v => v.toFixed(1))}`);
  assert.ok(moving.at(-2).speed < 0.3 * vmax, `eased right down before the end: ${moving.at(-2).speed}`);
  assert.ok(Math.hypot(p.x, p.y - 250) < 1, `arrived ${p.x},${p.y}`);
  assert.equal(p.route.length, 0, 'the route ran out: the trip ends (travel.js tripEnded)');
  for (let i = 1; i < f.length; i++) assert.ok(along(f[i]) >= along(f[i - 1]) - 1e-9, `no backtracking at frame ${i}`);
  assert.ok(f.slice(-10).every(q => !q.moving && q.speed === 0), 'stays put at the end');
});

test('releasing the stick in roads mode slows over a few frames instead of stopping dead', () => {
  const s = world(), p = createPlayer({ x: -500, y: 0, movementMode: 'roads' }), vmax = speedMax(p);
  run(p, east, s, 60);
  const x0 = p.x, f = frames(p, rest, s, 30);
  const stop = f.findIndex(q => q.speed === 0);
  assert.ok(stop >= 3, `${stop} frames of falling speed`);
  for (let i = 0, prev = vmax; i < stop; i++) { assert.ok(f[i].speed < prev && f[i].moving, `frame ${i}: ${f[i].speed}`); prev = f[i].speed; }
  assert.ok((stop + 1) * DT <= 0.5 + 1e-9, `stopped after ${((stop + 1) * DT).toFixed(2)} s`);
  assert.ok(f.slice(stop + 1).every(q => !q.moving && q.speed === 0), 'stays stopped');
  assert.ok(p.x > x0 + 5 && Math.abs(p.y) < 1e-6, `glided on along the road: ${p.x - x0} m`);
});

test('facing turns through a 90° corner over several frames, never more than FACING_RATE × dt per frame', () => {
  const s = world(), p = createPlayer({ x: -200, y: 0, mode: 'bike', movementMode: 'roads' });
  const f = frames(p, tap([0, 250]), s, 300);
  let prev = 0;
  for (const q of f) {
    const d = wrap(q.facing - prev);
    assert.ok(Math.abs(d) <= FACING_RATE * DT + 1e-9, `turned ${d} in one frame`);
    assert.ok(Math.abs(q.turnRate - d / DT) < 1e-6, 'turnRate is the rate of change of facing');
    prev = q.facing;
  }
  const c = f.findIndex(q => q.y > 0);   // the first frame past the corner
  assert.ok(angleTo(f[c - 1].facing, Math.PI / 2) < 0.05, 'faced east along the first road');
  const turning = f.slice(c).findIndex(q => angleTo(q.facing, Math.PI) < 0.05);
  assert.ok(turning >= 3, `took ${turning} frames to face south`);
  assert.ok(f[c + 1].turnRate > 0, 'a right turn has a positive turnRate');
  assert.ok(angleTo(p.facing, Math.PI) < 0.05, `ends facing south: ${p.facing}`);
});

test('facing wraps the short way across ±π', () => {
  const s = world(), p = createPlayer({ x: 200, y: 0, movementMode: 'roads' });
  p.facing = Math.PI - 0.2;   // facing south, a little east of it; now walk west: turn clockwise through ±π, not back through 0
  const f = frames(p, { x: -1, y: 0, camYaw: 0, camMode: 'tilt', target: null }, s, 30);
  let prev = Math.PI - 0.2, turned = 0;
  for (const q of f) {
    const d = wrap(q.facing - prev);
    assert.ok(d >= -1e-9, `turned back ${d}`);
    assert.ok(Math.abs(q.facing) >= Math.PI / 2 - 1e-6, `swung through the north: ${q.facing}`);
    turned += d; prev = q.facing;
  }
  assert.ok(Math.abs(turned - (Math.PI / 2 + 0.2)) < 0.05, `turned ${turned}`);
  assert.ok(angleTo(p.facing, -Math.PI / 2) < 0.05, `ends facing west: ${p.facing}`);
});

test('facing holds when the walker stops', () => {
  const s = world(), p = createPlayer({ x: -500, y: 0, movementMode: 'roads' });
  run(p, east, s, 45);
  run(p, rest, s, 20);
  assert.ok(!p.moving && p.speed === 0, 'stopped');
  const facing = p.facing;
  assert.ok(angleTo(facing, Math.PI / 2) < 0.05, `faces east, the way it walked: ${facing}`);
  const f = frames(p, { ...rest, camYaw: 1.2 }, s, 30);   // the camera swings round; the walker stays as it is
  assert.ok(f.every(q => q.facing === facing && q.turnRate === 0 && !q.moving));
});

test('the same straight roads walk at dt 1/120, 1/30, 1/10 ends within 2 m', () => {
  const s = world();
  const straight = dt => {
    const p = createPlayer({ x: -500, y: 0, movementMode: 'roads' });
    for (let i = Math.round(1.5 / dt); i > 0; i--) stepPlayer(p, east, s, dt);   // set off and cruise
    const mid = p.x;
    for (let i = Math.round(0.7 / dt); i > 0; i--) stepPlayer(p, rest, s, dt);   // let go: glide to a stop
    return { mid, end: p.x };
  };
  // facing converges the same way: the corner of the tap trip, at every dt
  const corner = dt => {
    const p = createPlayer({ x: -200, y: 0, mode: 'bike', movementMode: 'roads' }), out = { at: [], settle: null };
    for (let i = 1, past = null; i <= Math.round(4 / dt); i++) {
      const before = p.facing;
      stepPlayer(p, tap([0, 250]), s, dt);
      assert.ok(angleTo(p.facing, before) <= FACING_RATE * dt + 1e-9, `dt ${dt}: turn per frame`);
      if (past == null && p.y > 0) past = i * dt;
      if (past != null && out.settle == null && angleTo(p.facing, Math.PI) < 0.05) out.settle = i * dt - past;
      if (i % Math.round(1 / dt) === 0) out.at.push(along(p));   // along the route each second
    }
    return out;
  };
  const ref = straight(1 / 30), refCorner = corner(1 / 30);
  for (const dt of [1 / 120, 1 / 10]) {
    const r = straight(dt);
    assert.ok(Math.abs(r.mid - ref.mid) < 2, `dt ${dt}: after 1.5 s ${r.mid} vs ${ref.mid}`);
    assert.ok(Math.abs(r.end - ref.end) < 2, `dt ${dt}: stopped at ${r.end} vs ${ref.end}`);
    const c = corner(dt);
    c.at.forEach((a, k) => assert.ok(Math.abs(a - refCorner.at[k]) < 2, `dt ${dt}: trip at ${k + 1} s ${a} vs ${refCorner.at[k]}`));
    assert.ok(c.settle != null && c.settle <= 0.5, `dt ${dt}: faced south ${c.settle} s after the corner`);
  }
  assert.ok(refCorner.settle != null && refCorner.settle <= 0.5, `faced south ${refCorner.settle} s after the corner`);
});

test('vehicles face their heading, and stepping out of one keeps it', () => {
  const s = world(), car = createPlayer({ x: -300, y: 4, movementMode: 'roads' });
  car.heading = Math.PI / 2; setMode(car, 'car', s);
  for (const q of frames(car, { x: 0, y: 1, camYaw: Math.PI / 2, camMode: 'follow', target: null }, s, 20)) assert.equal(q.facing, q.heading);
  const plane = createPlayer({ x: -2000, y: -2000, movementMode: 'free' });
  setMode(plane, 'plane', s);
  for (const q of frames(plane, { x: 0.5, y: 1, camYaw: 0, camMode: 'follow', target: null }, s, 20)) assert.equal(q.facing, q.heading);
  const boat = createPlayer({ x: 5, y: 5, mode: 'boat' });
  boat.heading = 2;   // the ferry (main.js stepVoyage) steers the boat
  stepPlayer(boat, rest, s, DT); assert.equal(boat.facing, 2);
  boat.heading = 2.5; setMode(boat, 'walk', s);   // the voyage ends without another step
  assert.equal(boat.facing, 2.5, 'steps off the boat facing the way it sailed');
});

// Q4: a reversal spins round instead of walking backwards for a third of a second
test('a full-speed reversal spins round within 0.15 s, in roads and free mode, never faster than QUICK_TURN_RATE × FACING_RATE', () => {
  assert.ok(QUICK_TURN > Math.PI / 2 && QUICK_TURN < Math.PI);
  const west = { x: -1, y: 0, camYaw: 0, camMode: 'tilt', target: null };
  for (const movementMode of ['roads', 'free']) {
    const s = world(), p = createPlayer({ x: -500, y: movementMode === 'roads' ? 0 : -200, movementMode });
    run(p, east, s, 60);
    assert.ok(angleTo(p.facing, Math.PI / 2) < 0.01 && p.speed > 75, `${movementMode}: walking east at full speed`);
    let prev = p.facing;
    const f = frames(p, west, s, 30);
    for (const q of f) {
      assert.ok(angleTo(q.facing, prev) <= QUICK_TURN_RATE * FACING_RATE * DT + 1e-9, `${movementMode}: turned ${angleTo(q.facing, prev)} in one frame`);
      prev = q.facing;
    }
    const r = f.findIndex(q => angleTo(q.heading, -Math.PI / 2) < 0.1);   // the motion turns round (free mode slows down first)
    const done = f.findIndex((q, i) => i >= r && angleTo(q.facing, q.heading) < 0.1);
    assert.ok(r >= 0 && done >= r && (done - r + 1) * DT <= 0.15 + 1e-9, `${movementMode}: faced the new way ${((done - r + 1) * DT).toFixed(3)} s after turning round`);
    assert.ok(f.slice(done).every(q => angleTo(q.facing, -Math.PI / 2) < 0.1), `${movementMode}: and keeps facing it`);
    const backwards = f.filter(q => q.moving && angleTo(q.facing, q.heading) > Math.PI / 2).length;
    assert.ok(backwards * DT <= 0.05 + 1e-9, `${movementMode}: walked backwards for ${backwards} frames`);
  }
});

// phase 3a final review I1: the walker's turn rate (a reversal spins at up to QUICK_TURN_RATE × FACING_RATE) is the body's,
// not a vehicle's: 6 or the travel picker go straight to setMode with no stopPlayer, and flight damps its own turn rate
// from whatever it is handed, so a take-off out of a spin yawed and banked the plane on its own
const spinning = () => {
  const s = world(), p = createPlayer({ x: -500, y: 0, movementMode: 'roads' });
  run(p, east, s, 60);
  for (let i = 0; i < 8 && Math.abs(p.turnRate) < 1; i++) stepPlayer(p, { x: -1, y: 0, camYaw: 0, camMode: 'tilt', target: null }, s, DT);   // reverse: the body spins round
  assert.ok(Math.abs(p.turnRate) > (1 + QUICK_TURN_RATE) / 2 * FACING_RATE, `spinning at ${p.turnRate} rad/s`);
  return { s, p };
};

test('a take-off out of a spin flies straight: with the stick released the plane neither yaws nor banks', () => {
  for (const mode of ['slowplane', 'plane']) {
    const { s, p } = spinning();
    assert.ok(setMode(p, mode, s).ok, mode);
    const heading = p.heading;
    for (let i = 0; i < 30; i++) {   // 1 s, no input
      stepPlayer(p, still, s, DT);
      assert.ok(angleTo(p.heading, heading) < 1e-9, `${mode}: yawed ${(angleTo(p.heading, heading) * 180 / Math.PI).toFixed(1)}° after ${i + 1} frames`);
      assert.ok(Math.abs(p.bank) < 1e-9, `${mode}: banked ${(p.bank * 180 / Math.PI).toFixed(1)}° after ${i + 1} frames`);
    }
  }
});

test('no mode change hands the walker\'s spin on: a car, the boat, the bike and the planes start with no turn rate', () => {
  for (const mode of ['car', 'supercar', 'boat', 'bike', 'slowplane', 'plane']) {
    const { s, p } = spinning();
    assert.ok(setMode(p, mode, s).ok, mode);
    assert.equal(p.turnRate, 0, mode);
  }
  // a plane switched in the air keeps its own turn rate (flight handling is unchanged)
  const s = world(), f = createPlayer({ x: -2000, y: -2000, movementMode: 'free' });
  setMode(f, 'slowplane', s);
  run(f, { x: 1, y: 1, camYaw: 0, camMode: 'follow', target: null }, s, 20);
  const rate = f.turnRate;
  assert.ok(Math.abs(rate) > 0.1, `turning in the air: ${rate}`);
  setMode(f, 'plane', s);
  assert.equal(f.turnRate, rate);
});

// phase 3a final review (Task 1 Minor, with I2): the glide after a released stick starts only where the stick drove, the road
// the stick moved on; a route trip leaves that road, so it must not leave the cursor behind for a glide to find once the
// trip is over (stopped by water at speed, the one way a road trip now ends moving) and make the stop hang on history
test('a road trip stopped by water stays stopped, whatever the stick did before, at any frame rate', () => {
  for (const dt of [1 / 120, 1 / 30, 1 / 10]) for (const stickFirst of [false, true]) {
    const label = `dt 1/${Math.round(1 / dt)}${stickFirst ? ' after the stick' : ''}`;
    const s = world(), p = createPlayer({ x: -300, y: 0, mode: 'bike', movementMode: 'roads' });
    if (stickFirst) {   // east with the stick, then let go and glide to a stop on the y = 0 road
      for (let i = Math.round(0.5 / dt); i > 0; i--) stepPlayer(p, east, s, dt);
      for (let i = Math.round(1 / dt); i > 0; i--) stepPlayer(p, rest, s, dt);
      assert.ok(p.speed === 0 && p.x > -300, `${label}: the stick moved it and it stopped`);
    }
    const ev = [];   // a tap on the x = 0 road out in the pond: the route runs into the water at y = 300
    for (let i = 0; i < Math.round(30 / dt) && !(p.routeKey && !p.route); i++) ev.push(...stepPlayer(p, tap([0, 500]), s, dt).events);
    assert.ok(ev.includes('water') && p.route === null, `${label}: stopped by water`);
    const at = [p.x, p.y];   // the trip is over (travel.js tripEnded, main.js clearTarget): let it be
    for (let i = Math.round(1 / dt); i > 0; i--) stepPlayer(p, rest, s, dt);
    assert.ok(Math.hypot(p.x - at[0], p.y - at[1]) < 1e-9 && p.speed === 0, `${label}: moved on ${Math.hypot(p.x - at[0], p.y - at[1]).toFixed(2)} m after the stop`);
    assert.ok(!s.water.blocked([p.x, p.y]), `${label}: on dry land`);
  }
});
