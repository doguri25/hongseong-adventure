import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRoadGraph } from '../src/sim/roadgraph.js';
import { createCar, driveCar, haltCar, sideRoom } from '../src/sim/car.js';
import { createCollider } from '../src/sim/collider.js';

const DT = 1 / 30, HALF = Math.PI / 2;
const road = (points, extra = {}, highway = 'tertiary') => ({ kind: 'road', tags: { highway, ...extra }, points });
const idle = { throttle: 0, turn: null, stickHeading: null, target: null };
const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
function run(car, input, n, speedMax = 100, bounds) {
  let out;
  const events = [];
  for (let i = 0; i < n; i++) { out = driveCar(car, input, speedMax, DT, bounds); events.push(...out.events); }
  return { out, events };
}
// a + junction at the origin: west-east and north-south ways sharing a vertex
const plus = () => [road([[-300, 0], [0, 0], [300, 0]]), road([[0, -300], [0, 0], [0, 300]])];

test('keeps to the right lane through a curve', () => {
  const R = 300, pts = [];
  for (let i = 0; i <= 45; i++) { const a = i / 45 * HALF; pts.push([R * Math.sin(a) - R * 0, R * (1 - Math.cos(a)) * -1 + 0]); }
  // arc starting at origin heading east, curving north (y decreasing)
  const g = buildRoadGraph([road(pts)]);
  const car = createCar(g, pts[0][0] + 1, pts[0][1], HALF);
  let worst = 0, best = 99;
  for (let i = 0; i < 400; i++) {
    const o = driveCar(car, { ...idle, throttle: 1 }, 60, DT);
    if (i < 40 || car.speed < 1) continue;
    let d = 1e9;
    for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
      const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.y - ay) * dy) / l));
      d = Math.min(d, Math.hypot(o.x - ax - dx * t, o.y - ay - dy * t));
    }
    worst = Math.max(worst, d); best = Math.min(best, d);
  }
  assert.ok(best >= 4.2 && worst <= 4.8, `its lane is 4.5 m right of the middle of an 18 m road: ${best}..${worst}`);
});

test('booked right turn is taken at the junction', () => {
  const g = buildRoadGraph(plus());
  const car = createCar(g, -150, 0, HALF);
  run(car, { ...idle, throttle: 1, turn: 'right' }, 1);
  const { out } = run(car, { ...idle, throttle: 1 }, 200);
  const dh = wrap(out.heading - HALF);
  assert.ok(Math.abs(dh - HALF) < 0.35, `turned ${dh}`);
  assert.ok(out.y > 20, 'ended up south of the junction');
});

test('booked left turn survives a junction with no left', () => {
  // T at x=0 with only a south arm; a second junction at x=300 offers a north arm
  const g = buildRoadGraph([road([[-300, 0], [0, 0], [300, 0], [600, 0]]), road([[0, 0], [0, 300]]), road([[300, 0], [300, -300]])]);
  const car = createCar(g, -150, 0, HALF);
  run(car, { ...idle, throttle: 1, turn: 'left' }, 1);
  let hint = null;
  for (let i = 0; i < 160; i++) { const o = driveCar(car, { ...idle, throttle: 1 }, 100, DT); if (car.x > 60 && car.x < 200) hint = o.hint; }
  assert.equal(hint, 'left', 'still booked after the T');
  const { out } = run(car, { ...idle, throttle: 1 }, 220);
  assert.ok(out.y < -30, 'went up the north arm');
  assert.ok(Math.abs(wrap(out.heading - HALF) + HALF) < 0.35);
});

test('holding brake at a standstill turns round once', () => {
  const g = buildRoadGraph(plus());
  const car = createCar(g, -150, 0, HALF);
  const d0 = car.dir;
  const { events } = run(car, { ...idle, throttle: -1 }, 90);
  assert.equal(events.filter(e => e === 'uturn').length, 1);
  assert.equal(car.dir, -d0);
  run(car, idle, 3);
  const r = run(car, { ...idle, throttle: -1 }, 60);
  assert.equal(r.events.filter(e => e === 'uturn').length, 1, 're-armed after release');
});

test('route reaches a target two junctions away', () => {
  const g = buildRoadGraph([road([[-300, 0], [0, 0], [300, 0], [600, 0]]), road([[0, -300], [0, 0], [0, 300]]), road([[300, -300], [300, 0], [300, 300]])]);
  const car = createCar(g, -150, 0, HALF);
  const input = { ...idle, target: [300, 150] };
  const { out, events } = run(car, input, 1500, 100);
  assert.ok(events.includes('arrived'), 'arrived');
  assert.ok(Math.hypot(out.x - 300, out.y - 150) < 8, `at ${out.x},${out.y}`);
  assert.ok(out.speed < 1);
});

test('prefers the legal direction of a one-way', () => {
  const g = buildRoadGraph([
    road([[-300, 0], [0, 0]]),
    road([[0, 0], [200, -20]], { oneway: 'yes' }),   // legal, slightly off straight
    road([[0, 0], [200, 5]], { oneway: '-1' }),      // straighter but against its direction
  ]);
  const car = createCar(g, -100, 0, HALF);
  const { out } = run(car, { ...idle, throttle: 1 }, 150, 80);
  assert.ok(out.y < -5, `took the legal branch, y=${out.y}`);
});

test('dead end stops with an event; map edge stops too', () => {
  const g = buildRoadGraph([road([[0, 0], [200, 0]])]);
  const car = createCar(g, 10, 0, HALF);
  const { out, events } = run(car, { ...idle, throttle: 1 }, 200, 80);
  assert.ok(events.includes('dead-end'));
  assert.ok(out.speed < 0.5 && out.x <= 200.5);
  const car2 = createCar(g, 10, 0, HALF);
  const r = run(car2, { ...idle, throttle: 1 }, 200, 80, [-50, -50, 100, 50]);
  assert.ok(r.events.includes('map-edge'));
  assert.ok(r.out.x <= 101);
});

test('carNeedsRoad: createCar returns null 700 m from any road', () => {
  const g = buildRoadGraph(plus());
  assert.equal(createCar(g, 0, 700 + 300, 0), null);
  assert.equal(createCar(g, 900, 900, 0, 600), null);
  assert.ok(createCar(g, 0, 900, 0, 700));
  assert.ok(createCar(g, 20, 20, 0));
});

test('graph skips footways and shares nodes at 0.5 m', () => {
  const g = buildRoadGraph([...plus(), road([[0, 0], [50, 50]], {}, 'footway')]);
  assert.equal(g.edges.length, 4);
  assert.equal(g.nodes.size, 5);
  assert.equal(g.edges[0].way, 0);
});

test('haltCar stops a moving car and clears its route, goal and booked turn; it stays put afterwards', () => {
  const g = buildRoadGraph([road([[0, 0], [2000, 0]])]);
  const car = createCar(g, 100, 0, HALF);
  for (let i = 0; i < 90; i++) driveCar(car, { throttle: 1, turn: 'left', stickHeading: null, target: null }, 300, DT, null);
  assert.ok(car.speed > 10);
  car.goal = { edge: car.edge, s: 1500 }; car.route = [1];
  haltCar(car);
  assert.equal(car.speed, 0);
  assert.equal(car.goal, null); assert.equal(car.route, null); assert.equal(car.intent, null);
  const s0 = car.s;
  for (let i = 0; i < 30; i++) driveCar(car, idle, 300, DT, null);
  assert.equal(car.s, s0);
});

// room on the road: the stick moves the car across it, not only along it
const straight = (extra = {}) => { const g = buildRoadGraph([road([[-3000, 0], [3000, 0]], extra)]), car = createCar(g, -2900, 0, HALF); run(car, { ...idle, throttle: 1 }, 60); return car; };
const EAST = { ...idle, stickHeading: HALF, throttle: 1 }, stick = (deg) => ({ ...EAST, stickHeading: HALF + deg * Math.PI / 180 });

test('a stick aslant steers the car across the road, to its edge at most, and there it stays', () => {
  const car = straight(), room = sideRoom(car.edge);
  assert.ok(Math.abs(car.y - 4.5) < 0.05, `in its lane ${car.y}`);
  run(car, stick(15), 60); assert.ok(Math.abs(car.y - 4.5) < 0.05, 'a stick a little off the road only drives on');
  let y = car.y;
  for (let i = 0; i < 45; i++) { const { out } = run(car, stick(45), 1); assert.ok(out.y >= y - 1e-9 && out.y - y < 1.2, `no jump: ${out.y - y}`); y = out.y; }
  assert.ok(room > 7 && Math.abs(car.y - room) < 0.3, `at the right edge: ${car.y} of ${room}`);
  assert.ok(car.speed > 60 && Math.abs(wrap(car.heading - HALF)) < 0.05, 'driving on');
  run(car, EAST, 90); assert.ok(Math.abs(car.y - room) < 0.1, `let go it stays: ${car.y}`);
  run(car, stick(-45), 60); assert.ok(car.y < -room + 0.5, `and over to the left edge: ${car.y}`);
  run(car, EAST, 150); assert.ok(Math.abs(car.y - 4.5) < 0.4, `from the wrong side it eases back to its lane: ${car.y}`);
  run(car, { ...idle, throttle: 1, side: 1 }, 60); assert.ok(Math.abs(car.y - room) < 0.3, `the follow camera's stick to the right: ${car.y}`);
});

test('a trip keeps the car in its lane', () => {
  const car = straight(); run(car, stick(-45), 60);
  assert.ok(car.y < 0);
  run(car, { ...idle, target: [2000, 0] }, 90); assert.ok(Math.abs(car.y - 4.5) < 0.2, `${car.y}`);
});

test('turning round does not jump the car across the road', () => {
  const car = straight(); run(car, idle, 200);
  let y = car.y, turned = false;
  for (let i = 0; i < 60; i++) { const { out, events } = run(car, { ...idle, throttle: -1 }, 1); turned ||= events.includes('uturn'); assert.ok(Math.abs(out.y - y) < 1.2, `${out.y - y} m in a frame`); y = out.y; }
  assert.ok(turned && Math.abs(car.y + 4.5) < 0.5, `in the other lane: ${car.y}`);
});

test('held left beside a building, the car draws in from it but does not cross to the other lane', () => {
  const car = straight(), wall = createCollider([[[-2000, -60], [-1500, -60], [-1500, -12], [-2000, -12]]]);
  let right = -99;
  for (let i = 0; i < 900 && car.x < -1300; i++) { driveCar(car, stick(-45), 100, DT, null, wall); if (car.x > -2200) right = Math.max(right, car.y); }
  assert.ok(car.x >= -1300 && right < -4, `kept left: ${right}`);
});

test('a building beside the road keeps the car in its lane, not in the wall', () => {
  const car = straight(), wall = createCollider([[[-2000, 12], [-1500, 12], [-1500, 60], [-2000, 60]]]);
  let worst = 0;
  for (let i = 0; i < 700 && car.x < -1400; i++) { driveCar(car, stick(45), 100, DT, null, wall); if (car.x > -1990 && car.x < -1510) worst = Math.max(worst, car.y); }
  assert.ok(car.x >= -1400 && worst < 6.1, `beside the wall at ${worst}`);
});

test('a short road cut off from all others takes no car, and a way is looked for on the roads joined to the car\'s own', () => {
  const main = road([[-3000, 0], [3000, 0]]), yard = road([[0, 60], [100, 60]]), isle = road([[-3000, 400], [-1000, 400]]);
  const g = buildRoadGraph([main, yard, isle]);
  assert.equal(g.edges.length, 3, 'all three are drawn and lit');
  assert.equal(g.nearest(50, 60, 200).edge.pts[0][1], 0, 'beside the yard: the main road'); assert.equal(g.nearest(-2000, 390, 200).edge.pts[0][1], 400, 'a long one stands for itself');
  const car = createCar(g, -2500, 0, HALF), goal = [-2000, 390]; assert.equal(car.edge.pts[0][1], 0);
  assert.equal(g.nearest(...goal, 500, car.edge.a.part).edge, car.edge);
  const { events } = run(car, { ...idle, target: goal }, 30 * 60); assert.ok(events.includes('arrived'), 'it stops at the point of its own roads nearest the place'); assert.ok(Math.abs(car.x + 2000) < 30, String(car.x));
});
