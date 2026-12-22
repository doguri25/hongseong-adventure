// The buildings' shapes (world/architecture.js, world/mesher.js), the symbolic models beside the places
// (world/landmarks.js, data/landmarks.js) and how they come and go (world/buildings.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Mesher } from '../src/world/mesher.js';
import { KINDS, draw, adorn, describe } from '../src/world/architecture.js';
import { LAYER, LAYERS } from '../src/world/facades.js';
import { raise, outline, SIZE } from '../src/world/landmarks.js';
import { LANDMARKS } from '../src/data/landmarks.js';
import { fillerBuildings } from '../src/world/buildings.js';
import { createCollider, inRing } from '../src/sim/collider.js';
import { roadClearance } from '../src/sim/roads.js';
import { decodeFeatures, decodeBuildings, decodeHomes } from '../src/data/decode.js';
import { mappedPlaces } from '../src/world/places.js';
import { toRender, project } from '../src/frame.js';
import { RoadNavigator } from '#game/navigation.js';
import { createNpcs } from '#game/npcs.js';
import { WaterGuard } from '#game/water.js';
import { PLACES } from '#game/content.js';
import { rect } from '../../tools/3d/homes.mjs';

const flat = { renderY: () => 10 };
// a mesh's triangles: {c: middle, n: stored normal, v: corners, layer}
function triangles(m) {
  const g = m.geometry().toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, k = g.attributes.kind, out = [];
  for (let i = 0; i < p.count; i += 3) { const v = [0, 1, 2].map((a) => new THREE.Vector3().fromBufferAttribute(p, i + a)); out.push({ v, c: v[0].clone().add(v[1]).add(v[2]).divideScalar(3), n: new THREE.Vector3().fromBufferAttribute(n, i).normalize(), layer: k.getX(i) }); }
  g.computeBoundingBox(); return { t: out, box: g.boundingBox };
}
const area = ({ v: [a, b, c] }) => b.clone().sub(a).cross(c.clone().sub(a));
// triangles too thin to have a side of their own are left out
const turned = (t) => t.filter((q) => { const x = area(q); return x.length() > 1e-4 && x.dot(q.n) < -1e-3 * x.length(); });
const SPOTS = { house: [14, 9, 5.5], villa: [18, 13, 12], shop: [22, 16, 9], office: [30, 22, 32], public: [52, 20, 18], school: [70, 14, 14], apt: [52, 13, 50], dorm: [40, 14, 20], factory: [44, 26, 8], barn: [46, 14, 5.5], greenhouse: [40, 7, 3.6], hanok: [20, 10, 5], church: [28, 14, 9], canopy: [22, 14, 6], station: [50, 16, 9], shed: [4, 3, 2.6] };
const L = (w, d) => [[0, 0], [w, 0], [w, d * 1.8], [w - d, d * 1.8], [w - d, d], [0, d]];
const build = (fn, kind, ring, h, seed = 3.7) => { const m = new Mesher(); fn(m, flat, { ring, kind, h, seed, name: '101' }); return triangles(m); };

test('every kind of building: solid triangles facing out, on its footprint, of its height, whichever way the ring turns', () => {
  assert.deepEqual(Object.keys(KINDS).sort(), Object.keys(SPOTS).sort());
  for (const [kind, [w, d, h]] of Object.entries(SPOTS)) for (const ring of [rect(100, 100, w, d, 0.5), rect(100, 100, d, w, 0.2), rect(100, 100, w, d, 0.5).reverse(), L(w, d)]) for (const seed of [3.7, 40.2, 91.5]) {
    const m = build(draw, kind, ring, h, seed); assert.ok(m.t.length >= 6 && m.t.length < 900, `${kind}: ${m.t.length} triangles`);
    assert.equal(turned(m.t).length, 0, `${kind}: triangles inside out`);
    assert.ok(m.t.every((q) => q.layer >= 0 && q.layer < LAYERS), kind);
    const xs = ring.map((p) => toRender(p[0], p[1])), over = 9, box = m.box;
    assert.ok(box.min.x > Math.min(...xs.map((p) => p[0])) - over && box.max.x < Math.max(...xs.map((p) => p[0])) + over && box.min.z > Math.min(...xs.map((p) => p[1])) - over && box.max.z < Math.max(...xs.map((p) => p[1])) + over, `${kind} keeps to its place`);
    assert.ok((box.min.y < 10 || kind === 'canopy') && box.max.y > 10 + h * 0.7 && box.max.y < 10 + h + 34, `${kind}: top ${(box.max.y - 10).toFixed(1)} for ${h}`);
    const near = build(adorn, kind, ring, h, seed); assert.equal(turned(near.t).length, 0, `${kind}: near-by parts inside out`); assert.ok(near.t.length < 2600, `${kind}: ${near.t.length} near-by triangles`);
  }
});

test('what the map says decides the kind', () => {
  const as = (tags, w = 20, d = 12) => describe({ ring: rect(0, 0, w, d, 0), tags }, 4).kind;
  assert.equal(as({ building: 'school' }), 'school'); assert.equal(as({ building: 'apartments' }, 50), 'apt'); assert.equal(as({ building: 'church' }), 'church'); assert.equal(as({ building: 'greenhouse' }), 'greenhouse'); assert.equal(as({ building: 'train_station' }), 'station'); assert.equal(as({ building: 'house' }), 'house');
});

test('the symbolic models: facing out, inside their outline', () => {
  for (const kind of Object.keys(SIZE)) for (const turn of [0, 75, 210]) {
    const m = new Mesher(); raise(m, flat, { kind, x: 500, y: 700, turn }); const { t, box } = triangles(m);
    assert.ok(t.length > 60 && t.length < 1600, `${kind}: ${t.length} triangles`); assert.equal(turned(t).length, 0, `${kind}: inside out`);
    const r = outline(kind, 500, 700, turn).map((p) => toRender(p[0], p[1])), xs = r.map((p) => p[0]), zs = r.map((p) => p[1]);
    assert.ok(box.min.x > Math.min(...xs) - 6 && box.max.x < Math.max(...xs) + 6 && box.min.z > Math.min(...zs) - 6 && box.max.z < Math.max(...zs) + 6, kind);
  }
});

test('they stand by a place of the map, off the roads, buildings, water, places and villagers', () => {
  const json = (f) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8')), features = decodeFeatures(json('features.json'));
  const places = mappedPlaces(PLACES).map((p) => { const point = project([p.lon, p.lat]); return { ...p, point, x: point[0], y: point[1] }; });
  const real = [...decodeBuildings(json('buildings.json')).filter((b) => b.ring.length >= 4), ...decodeHomes(json('homes.json'))].map((b) => b.ring), roads = roadClearance(features);
  const all = createCollider([...real, ...fillerBuildings(features, real, places, roads).map((b) => b.ring)]), lines = roadClearance(features, { all: true }), water = new WaterGuard(features), npcs = createNpcs(places, new RoadNavigator(features), project);
  assert.ok(LANDMARKS.length >= 40 && new Set(LANDMARKS.map((m) => m.place)).size === LANDMARKS.length);
  for (const m of LANDMARKS) {
    const at = places.find((p) => p.id === m.place), r = outline(m.kind, m.x, m.y, m.turn), edge = r.flatMap((a, i) => { const b = r[(i + 1) % 4]; return [0, 0.25, 0.5, 0.75].map((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); });
    assert.ok(at && Math.hypot(at.x - m.x, at.y - m.y) < 200, m.place);
    for (const p of [...edge, [m.x, m.y]]) { assert.ok(lines.clearance(p[0], p[1]) > 1.5, `${m.place} on a road`); assert.ok(!all.blocked(p[0], p[1], 1), `${m.place} in a building`); assert.ok(!water.blocked(p), `${m.place} in the water`); }
    for (const p of places) assert.ok(!inRing(p.x, p.y, r), `${m.place} over ${p.id}`);
    for (const n of npcs) assert.ok(!createCollider([r]).blocked(n.point[0], n.point[1], 5), `${m.place} over ${n.id}`);
  }
});

test('LAYER names every picture of the array once', () => { assert.deepEqual(Object.values(LAYER).sort((a, b) => a - b), Array.from({ length: LAYERS }, (_, i) => i)); });
