// homes.json (tools/3d/prepare_homes.mjs) and what draws it: every building clears the drawn roads, the water, the map's
// own buildings, the places and the villagers; the pure steps that make it. (Their shapes: architecture.test.js.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeFeatures, decodeBuildings, decodeHomes } from '../src/data/decode.js';
import { createCollider, inRing, ringArea } from '../src/sim/collider.js';
import { fillerBuildings } from '../src/world/buildings.js';
import { roadClearance } from '../src/sim/roads.js';
import { buildRoadGraph } from '../src/sim/roadgraph.js';
import { lampSpots, createUrbanTest } from '../src/sim/lampspots.js';
import { project } from '../src/frame.js';
import { RoadNavigator } from '#game/navigation.js';
import { WaterGuard } from '#game/water.js';
import { PLACES } from '#game/content.js';
import { createNpcs } from '#game/npcs.js';
import { minRect, rect, simplify, clearOfRoads, roadEdges, roadGap, occupancy, encodeHomes, lanePoints, ROAD_GAP } from '../../tools/3d/homes.mjs';

const json = (f) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8'));
const raw = json('homes.json'), homes = decodeHomes(raw), features = decodeFeatures(json('features.json'));
const old = decodeBuildings(json('buildings.json')).filter((b) => b.ring.length >= 4).map((b) => b.ring);
const mid = (r) => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];

test('homes.json: thousands of real footprints first, then decoration, all of a sensible size inside the county box', () => {
  assert.ok(raw.real > 9000 && homes.length - raw.real > 8000, `${raw.real} real, ${homes.length - raw.real} decoration`);
  assert.equal(raw.source, 'doi:10.5281/zenodo.8174931');
  assert.ok(homes.slice(0, raw.real).every((h) => !h.deco) && homes.slice(raw.real).every((h) => h.deco));
  for (const h of homes) {
    const a = Math.abs(ringArea(h.ring));
    assert.ok(h.ring.length >= 4 && a > 9 && a < 60000 && h.h >= 3 && h.h <= 24, `${h.kind} ${a.toFixed(0)} m2, ${h.h} m`);
    assert.ok(h.bounds[0] > -500 && h.bounds[1] > -500 && h.bounds[2] < 35300 && h.bounds[3] < 27200);
  }
  const west = homes.filter((h) => mid(h.ring)[0] < 14000); assert.ok(west.length > 3000 && west.filter((h) => !h.deco).length < west.length * 0.1, 'the west is decoration');
});

test('no building stands on a drawn road, in the water, or over a building of the map', () => {
  const edge = roadEdges(features), water = new WaterGuard(features), taken = occupancy(); for (const r of old) taken.add(r.slice(0, -1));
  let road = 0, wet = 0, over = 0;
  for (const h of homes) { if (roadGap(edge, h.ring).c < ROAD_GAP - 0.3) road++; if (h.ring.some((p) => water.blocked(p))) wet++; if (!taken.free(h.ring, 0)) over++; }
  assert.deepEqual({ road, wet, over }, { road: 0, wet: 0, over: 0 });
});

test('villagers stand free, and decoration keeps off the places', () => {
  const places = PLACES.filter((p) => Number.isFinite(p.lon) && Number.isFinite(p.lat) && !p.remote).map((p) => { const point = project([p.lon, p.lat]); return { ...p, point, x: point[0], y: point[1] }; });
  const all = createCollider(homes.map((h) => h.ring)), deco = createCollider(homes.filter((h) => h.deco).map((h) => h.ring));
  for (const n of createNpcs(places, new RoadNavigator(features), project)) assert.ok(!all.blocked(n.point[0], n.point[1], 5), n.id);
  for (const p of places) assert.ok(!deco.blocked(p.x, p.y, 20), p.id);
});

test('encodeHomes and decodeHomes: the same rings to a decimetre', () => {
  const real = [{ kind: 'shop', h: 9.4, ring: [[100.04, 200], [120, 200.5], [119.6, 215.3], [99.9, 214.8]] }], deco = [{ kind: 'greenhouse', h: 3.6, ring: rect(500, 700, 40, 7, 0.3) }];
  const got = decodeHomes(JSON.parse(JSON.stringify(encodeHomes(real, deco))));
  assert.deepEqual(got.map((h) => [h.kind, +h.h.toFixed(1), h.deco]), [['shop', 9.4, false], ['greenhouse', 3.6, true]]);
  [...real, ...deco].forEach((o, i) => o.ring.forEach((p, k) => assert.ok(Math.hypot(p[0] - got[i].ring[k][0], p[1] - got[i].ring[k][1]) < 0.11)));
});

test('minRect squares a crooked house, simplify keeps the corners that matter', () => {
  const r = minRect(rect(50, 80, 20, 10, 0.4)); assert.ok(Math.abs(r.w - 20) < 1e-6 && Math.abs(r.d - 10) < 1e-6 && Math.abs(r.x - 50) < 1e-6);
  assert.equal(simplify([[0, 0], [10, 0.4], [20, 0], [20, 10], [0, 10]], 1).length, 4);
  assert.equal(simplify([[0, 0], [20, 0], [20, 20], [10, 20], [10, 10], [0, 10]], 1).length, 6);
});

test('clearOfRoads moves a house off the widened road, and gives up between two', () => {
  const road = (y) => ({ kind: 'road', tags: { highway: 'residential' }, points: [[0, y], [400, y]] });
  const one = roadEdges([road(0)]), house = clearOfRoads(one, rect(200, 8, 12, 8, 0)); assert.ok(house && roadGap(one, house).c >= ROAD_GAP && mid(house)[1] > 8);
  const two = roadEdges([road(0), road(14)]); assert.equal(clearOfRoads(two, rect(200, 7, 12, 8, 0)), null);
});

test('occupancy: overlaps, containment and the gap all count', () => {
  const o = occupancy(); o.add(rect(0, 0, 20, 20, 0));
  assert.equal(o.free(rect(0, 0, 4, 4, 0)), false); assert.equal(o.free(rect(0, 0, 100, 100, 0)), false); assert.equal(o.free(rect(18, 0, 20, 4, 0.2)), false);
  assert.equal(o.free(rect(25, 0, 10, 10, 0), 12), false); assert.equal(o.free(rect(25, 0, 10, 10, 0), 5), true); assert.equal(o.free(rect(25, 0, 10, 10, 0)), true);
});

test('lanePoints: evenly spaced along a bent lane', () => {
  const p = lanePoints([{ kind: 'road', tags: { highway: 'residential' }, points: [[0, 0], [100, 0], [100, 100]] }], 20);
  assert.ok(p.length === 10 && p[0].x === 10 && Math.abs(p[5].y - 10) < 1e-9, JSON.stringify(p.map((q) => [q.x, q.y])));
});

test('fillerBuildings keeps off the real buildings and leaves areas that have some', () => {
  const area = { kind: 'landuse', tags: { landuse: 'residential' }, points: rect(500, 500, 400, 400, 0).concat([[300, 300]]), holes: [], bounds: [300, 300, 700, 700] }, roads = roadClearance([]);
  const empty = fillerBuildings([area], [], [], roads), some = fillerBuildings([area], [rect(420, 420, 60, 60, 0)], [], roads);
  assert.ok(empty.length > 5 && some.length > 0 && some.length < empty.length);
  for (const b of some) { const q = occupancy(); q.add(rect(420, 420, 60, 60, 0)); assert.ok(q.free(b.ring, 4)); }
  assert.equal(fillerBuildings([area], [0, 1, 2].map((k) => rect(400 + k * 60, 400, 12, 12, 0)), [], roads).length, 0);
});

test('street lamps stay in the towns: the farmhouses are not town, so 홍성읍 keeps its lamps', () => {
  const graph = buildRoadGraph(features), town = project([126.6608, 36.6009]);
  const filler = fillerBuildings(features, [...old, ...homes.map((h) => h.ring)], [], roadClearance(features)).map((b) => b.ring);
  const collider = createCollider([...old, ...homes.map((h) => h.ring), ...filler]), no = () => false;
  const near = (rings) => lampSpots(graph, collider, no, createUrbanTest(rings), no).filter((s) => Math.hypot(s.x - town[0], s.y - town[1]) < 2000).length;
  const lamps = near([...old, ...filler]);
  assert.ok(lamps > 100, `lamps within 2 km of 조양문: ${lamps}`);
});
