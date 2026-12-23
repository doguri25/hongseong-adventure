import test from 'node:test';
import assert from 'node:assert/strict';
import { HeightField } from '../src/world/heightfield.js';
import { createCollider } from '../src/sim/collider.js';
import { buildRoadGraph } from '../src/sim/roadgraph.js';
import { WaterGuard } from '#game/water.js';
import { RoadNavigator } from '#game/navigation.js';
import { createPlayer, stepPlayer, speedMax } from '../src/sim/player.js';
import { createTravel, startTrip, endTrip, accessLimit, tripStep, tripEnded, tripToast, landHint, walkHint, FERRY_STOPPED, AT_ACCESS } from '../src/game/travel.js';

const place = (id, x, y, name = '장소' + id) => ({ id, name, point: [x, y] });
const school = place('school', 1000, 1000, '홍성초등학교');
const shop = place('shop', 500, 1000, '가게');
const park = place('park', 700, 1000, '3.1공원');

test('a trip remembers its target, its place and its kind; ending it drops everything and says what was dropped', () => {
  const t = createTravel();
  assert.deepEqual(t, { target: null, place: null, access: null, ferry: false });
  startTrip(t, [10, 20]);
  assert.deepEqual(t, { target: [10, 20], place: null, access: null, ferry: false });
  startTrip(t, school.point, { place: school });
  assert.deepEqual(t.target, [1000, 1000]);
  assert.equal(t.place, school);
  t.access = [990, 900];
  startTrip(t, [5, 5], { ferry: true });   // a new trip replaces the old one, its access point too
  assert.deepEqual(t, { target: [5, 5], place: null, access: null, ferry: true });
  assert.deepEqual(endTrip(t), { place: null, access: null, ferry: true });
  assert.deepEqual(t, { target: null, place: null, access: null, ferry: false });
  assert.deepEqual(endTrip(t), { place: null, access: null, ferry: false }, 'nothing to end');
  // with the player: a new trip plans afresh (the old access point and a car's route go); the end drops the road route
  const player = { route: [[1, 1]], routeKey: '1,1', routeAccess: [1, 1], car: { goal: {}, route: [1], goalTarget: [7, 7] } };
  startTrip(t, [7, 7], {}, player);
  assert.deepEqual([player.routeAccess, player.car.goal, player.car.route, player.car.goalTarget], [null, null, null, null], 'the same place pressed again is looked for again');
  endTrip(t, player);
  assert.deepEqual([player.route, player.routeKey, player.routeAccess], [null, null, null]);
});

test('a road route to a place may end 350 m from it, to a tapped point 800 m (2D walkTo id ? 350 : 800)', () => {
  const t = createTravel();
  startTrip(t, [1, 1]);
  assert.equal(accessLimit(t), 800);
  startTrip(t, school.point, { place: school });
  assert.equal(accessLimit(t), 350);
  startTrip(t, [1, 1], { ferry: true });
  assert.equal(accessLimit(t), 800);
});

// 2D world.js l.82: while routePlace is set, only that place opens; the others entered on the way stay held
test('pass-by: a guided trip opens only its own place; the places passed on the way open nothing and the trip goes on', () => {
  const t = createTravel();
  startTrip(t, school.point, { place: school });
  let r = tripStep(t, { entered: [shop, park], at: [600, 1000] });
  assert.deepEqual([r.open, r.pass], [[], [shop, park]]);
  assert.equal(r.ended, false);
  assert.equal(t.place, school, 'still heading for the school');
  r = tripStep(t, { entered: [park, school], at: [960, 1000] });
  assert.deepEqual([r.open, r.pass], [[school], [park]], 'the route place opens, even with another place in the same step');
  assert.equal(r.hold, false, 'arrivals() already held it');
  assert.equal(r.ended, true);
  assert.equal(t.target, null);
});

test('walking past opens nothing, with a tapped point or without one: the places are only passed, 탐방 opens them', () => {
  const t = createTravel();
  startTrip(t, [2000, 1000]);
  const r = tripStep(t, { entered: [shop, park], at: [600, 1000] });
  assert.deepEqual([r.open, r.pass], [[], [shop, park]]);
  assert.equal(r.ended, false);
  const none = createTravel();
  const free = tripStep(none, { entered: [shop], at: [0, 0] });
  assert.deepEqual([free.open, free.pass], [[], [shop]], 'no trip at all');
  startTrip(t, [2000, 1000]);
  const end = tripStep(t, { entered: [], ended: true, at: [1995, 1000] });
  assert.deepEqual(end.open, []);
  assert.equal(end.ended, true);
  assert.equal(t.target, null);
});

// 2D world.js l.83: at the route end, open the place when it is in reach or the explorer stands on the access point
test('route end: the place opens (with a hold) in reach or on the access point, else the trip just ends', () => {
  const t = createTravel();
  startTrip(t, school.point, { place: school });
  tripStep(t, { entered: [], at: [0, 0], access: [995, 910] });   // the road route was planned: its access point
  assert.deepEqual(t.access, [995, 910]);
  let r = tripStep(t, { entered: [], ended: true, at: [995.5, 911], reach: () => false });
  assert.deepEqual(r.open, [school]);
  assert.equal(r.hold, true, 'not entered: hold the places in reach before the visit (2D openPlace)');
  assert.equal(r.ended, true);
  assert.equal(t.place, null);

  startTrip(t, school.point, { place: school });
  tripStep(t, { at: [0, 0], access: [995, 910] });
  r = tripStep(t, { ended: true, at: [995, 910 - AT_ACCESS - 0.1], reach: () => false });
  assert.deepEqual(r.open, [], 'stopped short of the access point (water, say): nothing opens');
  assert.equal(r.ended, true);

  startTrip(t, school.point, { place: school });
  r = tripStep(t, { ended: true, at: [900, 900], reach: (p) => p === school });
  assert.deepEqual(r.open, [school], 'in reach (2D canVisit, car reach, wall contact)');
  assert.equal(r.hold, true);

  startTrip(t, school.point, { place: school });
  r = tripStep(t, { ended: false, at: [995, 910], access: [995, 910], reach: () => true });
  assert.deepEqual(r.open, [], 'not at the end yet: nothing opens early');
  assert.equal(t.place, school);
});

test('a flight to a place ends over it with the hint to land (arrivals never fire in the air)', () => {
  const t = createTravel();
  startTrip(t, school.point, { place: school });
  const r = tripStep(t, { ended: true, at: [1000, 1005], flying: true, reach: () => true });
  assert.deepEqual(r.open, []);
  assert.equal(r.note, landHint(school));
  assert.ok(r.note.includes('홍성초등학교') && r.note.includes('내려서 탐방'));
  assert.equal(r.ended, true);
  startTrip(t, [3, 3]);
  assert.equal(tripStep(t, { ended: true, at: [3, 3], flying: true }).note, null, 'a tapped point: no hint');
});

// 2D ferryPending: nothing opens on the way to the pier; at the end the ferry dialog opens there, else the child is told
test('the trip to the pier opens nothing on the way, the ferry at the pier, and says so when it ends away from it', () => {
  const t = createTravel();
  startTrip(t, [0, 0], { ferry: true });
  let r = tripStep(t, { entered: [shop], at: [300, 0] });
  assert.deepEqual(r.open, []);
  assert.equal(r.ferry, false);
  r = tripStep(t, { ended: true, at: [2, 0], nearPier: true });
  assert.equal(r.ferry, true);
  assert.equal(r.note, null);
  assert.equal(r.ended, true);
  assert.equal(t.ferry, false);
  startTrip(t, [0, 0], { ferry: true });
  r = tripStep(t, { ended: true, at: [900, 0], nearPier: false });
  assert.equal(r.ferry, false);
  assert.equal(r.note, FERRY_STOPPED);
  assert.ok(FERRY_STOPPED.includes('배 타고 죽도로'), 'names the HUD button to press at the pier');
});

test('the trip toast is the 2D navigate wording, told for the 3D vehicles', () => {
  const walker = (movementMode) => ({ mode: 'walk', movementMode });
  assert.equal(tripToast(school, walker('roads')), '홍성초등학교를 향해 이동해요. 멀면 탈것을 바꾸어 보세요.', 'a walk goes to the place itself');
  assert.equal(tripToast(school, { mode: 'bike', movementMode: 'roads' }), '홍성초등학교 근처 길까지 따라가요. 멀면 탈것을 바꾸어 보세요.');
  assert.equal(tripToast(school, { mode: 'car', movementMode: 'free' }), '홍성초등학교 근처 길까지 따라가요. 멀면 탈것을 바꾸어 보세요.', 'a car keeps to its roads');
  assert.equal(tripToast(school, { mode: 'plane', movementMode: 'roads' }), '홍성초등학교를 향해 날아가요. 멀면 탈것을 바꾸어 보세요.');
  assert.equal(tripToast(park, walker('free')), '3.1공원을 향해 이동해요. 멀면 탈것을 바꾸어 보세요.');
});

test('tripEnded: within 12 m on foot with no way planned yet, a way run out or stopped by water, a plane over the spot, a car arrived', () => {
  const t = createTravel(), at = (x, extra = {}) => ({ x, y: 1000, mode: 'walk', movementMode: 'free', speed: 0, routeKey: null, route: null, ...extra });
  assert.equal(tripEnded(t, at(1000), []), false, 'no trip');
  startTrip(t, school.point, { place: school });
  assert.equal(tripEnded(t, at(989), []), true);
  assert.equal(tripEnded(t, at(980), []), false);
  assert.equal(tripEnded(t, at(900, { mode: 'bike', movementMode: 'roads', routeKey: 'k', route: [] }), []), true, 'the road route ran out');
  assert.equal(tripEnded(t, at(900, { movementMode: 'roads', routeKey: 'k', route: null }), []), true, 'stopped by water');
  assert.equal(tripEnded(t, at(900, { movementMode: 'roads', routeKey: 'k', route: [[950, 1000]] }), []), false, 'still walking');
  assert.equal(tripEnded(t, at(900, { movementMode: 'roads' }), []), false, 'not planned yet');
  // ruling Q9: in roads mode a live route ends the trip only where it runs out (the braked end), not at the 12 m radius
  assert.equal(tripEnded(t, at(995, { movementMode: 'roads', routeKey: 'k', route: [[1000, 1000]], speed: 70 }), []), false, 'a live route 5 m short: still walking');
  assert.equal(tripEnded(t, at(1000, { movementMode: 'roads', routeKey: 'k', route: [] }), []), true, 'at the route end');
  assert.equal(tripEnded(t, at(995, { movementMode: 'roads' }), []), true, 'routeless (not planned yet): the 12 m radius');
  assert.equal(tripEnded(t, at(995, { movementMode: 'roads', routeKey: 'k', route: null }), []), true, 'no route (water, no-route): ends at once');
  assert.equal(tripEnded(t, at(900, { mode: 'plane', speed: 100 }), []), false, '100 m short at 100 m/s: it stops within 60 m');
  assert.equal(tripEnded(t, at(970, { mode: 'slowplane', speed: 50 }), []), true, '30 m short at 50 m/s: within speed x 0.4 + 20 = 40 m');
  assert.equal(tripEnded(t, at(500, { mode: 'car' }), []), false);
  assert.equal(tripEnded(t, at(500, { mode: 'car' }), ['arrived']), true);
});

// one east-west road along y = 0 from x = -600 to 600, as the services stepPlayer takes
const roadWorld = () => {
  const road = [[-600, 0], [0, 0], [600, 0]];
  const features = [{ kind: 'road', tags: { highway: 'tertiary' }, points: road, holes: [], bounds: [-600, 0, 600, 0] }];
  return {
    field: new HeightField({ w: 241, h: 241, cell: 25 }, new Float32Array(241 * 241).fill(10)), bounds: [-3000, -3000, 3000, 3000],
    collider: createCollider([]), graph: buildRoadGraph(features), water: new WaterGuard(features), navigator: new RoadNavigator(features),
  };
};

test('a car stops where the car roads end: within 350 m that is the place\'s way in, farther off the walk is named', () => {
  const by = (dist, driving) => { const t = createTravel(); startTrip(t, school.point, { place: school }); return tripStep(t, { ended: true, at: [1000 - dist, 1000], driving }); };
  assert.deepEqual(by(300, true).open, [school]); assert.equal(by(300, true).hold, true); assert.equal(by(300, true).note, null);
  assert.deepEqual(by(400, true).open, []); assert.equal(by(400, true).note, walkHint(school));
  assert.deepEqual(by(300, false).open, [], 'on foot the access point counts, as before');
});

// phase 2a final review: a second 길 안내 press for the same place kept the old route (same routeKey), so it never replanned
test('a repeated guided press for the same place replans and still opens the place at the route end', () => {
  const s = roadWorld();
  const p = createPlayer({ x: -200, y: 0, movementMode: 'roads' }), t = createTravel();
  const cafe = place('cafe', 300, 200, '카페');   // 200 m off the road
  const step = () => {
    const { events } = stepPlayer(p, { x: 0, y: 0, camYaw: 0, camMode: 'tilt', target: t.target, maxAccess: accessLimit(t) }, s, 1 / 30);
    return tripStep(t, { ended: tripEnded(t, p, events), at: [p.x, p.y], access: p.routeAccess, reach: () => false });
  };
  startTrip(t, cafe.point, { place: cafe }, p);
  for (let i = 0; i < 60; i++) step();
  assert.ok(p.x > -200 && p.routeAccess, 'walking the first route');
  startTrip(t, cafe.point, { place: cafe }, p);   // the same press again
  assert.equal(p.route, null); assert.equal(p.routeKey, null);
  let r = null;
  for (let i = 0; i < 600 && !(r = step()).ended; i++);
  assert.deepEqual(r.open, [cafe]);
  assert.ok(r.hold);
});

// phase 3a final review I2 (ruling Q9): a tap sets the raw ground point (main.js tap), and the 12 m radius ended a walk
// to a road point 11 m short at full speed, before the route's braked end; the walker then froze there, or with a
// roadCursor left over from the stick glided on past the point. In roads mode a trip with a live route ends where the
// route runs out, at rest, whatever the stick did before, at any frame rate.
test('in roads mode a tap on a road ends at the braked route end, at rest, whatever the stick did before', () => {
  const rest = { x: 0, y: 0, camYaw: 0, camMode: 'tilt', target: null };
  for (const mode of ['walk', 'bike']) for (const stickFirst of [false, true]) for (const dt of [1 / 120, 1 / 30, 1 / 10]) {
    const label = `${mode}${stickFirst ? ' after the stick' : ''} at dt 1/${Math.round(1 / dt)}`;
    const s = roadWorld(), p = createPlayer({ x: -560, y: 0, mode, movementMode: 'roads' }), t = createTravel(), vmax = speedMax(p);
    if (stickFirst) {   // east with the stick, then let go and glide to a stop: the glide is over before the trip
      for (let i = Math.round(0.5 / dt); i > 0; i--) stepPlayer(p, { ...rest, x: 1 }, s, dt);
      for (let i = Math.round(1 / dt); i > 0; i--) stepPlayer(p, rest, s, dt);
      assert.ok(p.speed === 0 && p.x > -560, `${label}: the stick moved it and it stopped`);
    }
    startTrip(t, [0, 0], {}, p);   // a tap on the road
    const speeds = [];
    let r = null;
    for (let i = 0; i < Math.round(30 / dt) && !r?.ended; i++) {   // main.js simulate: the step, then the trip's rule
      const { events } = stepPlayer(p, { ...rest, target: t.target, maxAccess: accessLimit(t) }, s, dt);
      r = tripStep(t, { ended: tripEnded(t, p, events), at: [p.x, p.y], access: p.routeAccess, reach: () => false });
      if (r.ended) endTrip(t, p);   // main.js clearTarget
      speeds.push(p.speed);
    }
    assert.ok(r.ended, `${label}: the trip ended`);
    assert.ok(Math.hypot(p.x, p.y) < 0.01, `${label}: ended at the route end, not ${(-p.x).toFixed(1)} m short`);
    assert.ok(p.speed < 0.01 * vmax, `${label}: at rest when it ended, not at ${p.speed.toFixed(1)} m/s`);
    const last = speeds.slice(-4, -1);   // the frames before the end slow down, the last one well below cruising
    assert.ok(last.every((v, k) => k === 0 || v < last[k - 1]), `${label}: braked over its last frames: ${last.map((v) => v.toFixed(1))}`);
    assert.ok(last.at(-1) < 0.5 * vmax, `${label}: eased right down before the end: ${last.at(-1).toFixed(1)}`);
    for (let i = Math.round(1 / dt); i > 0; i--) {   // and stays there: no glide on, no pop
      stepPlayer(p, rest, s, dt);
      assert.ok(Math.hypot(p.x, p.y) < 0.01 && p.speed === 0 && !p.moving, `${label}: moved on after the end to ${p.x.toFixed(2)} at ${p.speed}`);
    }
  }
});
