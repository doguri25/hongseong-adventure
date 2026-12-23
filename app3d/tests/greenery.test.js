// The fields (sim/fields.js) and what grows near the explorer (sim/greenery.js, world/greenery.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TILE, PATCHES, CROPS, fieldsIn, toWorld, toTile, fieldWeight } from '../src/sim/fields.js';
import { createGreenery, CELL, KINDS } from '../src/sim/greenery.js';
import { Greenery, greeneryShapes } from '../src/world/greenery.js';
import { createCollider } from '../src/sim/collider.js';
import { createShoreTest } from '../src/sim/lampspots.js';
import { roadClearance, ROAD_WIDTH } from '../src/sim/roads.js';
import { QUALITY } from '../src/render/quality.js';
import { CX, CY } from '../src/frame.js';

test('the fields fill their tile exactly, in every kind of crop', () => {
  assert.ok(Math.abs(PATCHES.reduce((s, p) => s + p.w * p.h, 0) - TILE * TILE) < 1);
  for (const k of Object.keys(CROPS)) assert.ok(PATCHES.filter((p) => p.kind === k).length > 10, k);
  assert.ok(PATCHES.every((p) => p.u >= 0 && p.v >= 0 && p.u + p.w <= TILE + 1e-6 && p.v + p.h <= TILE + 1e-6 && p.w >= 38 - 1e-6 && p.h >= 27 - 1e-6));
  const [x, y] = toWorld(...toTile(1234, 5678)); assert.ok(Math.abs(x - 1234) + Math.abs(y - 5678) < 1e-6);
});

test('fieldsIn gives every field once, whatever the boxes', () => {
  const all = fieldsIn(3000, 4000, 4400, 5400), id = (f) => f.u0.toFixed(2) + ',' + f.v0.toFixed(2), parts = [0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3].flatMap((j) => fieldsIn(3000 + i * 350, 4000 + j * 350, 3350 + i * 350, 4350 + j * 350)));
  assert.ok(all.length > 600); assert.deepEqual(parts.map(id).sort(), all.map(id).sort());
});

test('fieldWeight: flat low land is fields, hillsides are not', () => {
  assert.equal(fieldWeight(0.01, 10), 1); assert.equal(fieldWeight(0.1, 10), 0); assert.equal(fieldWeight(0.01, 80), 0);
});

const road = { kind: 'road', tags: { highway: 'tertiary' }, points: [[0, 500], [2000, 500]] }, lane = { kind: 'road', tags: { highway: 'track' }, points: [[500, 0], [500, 2000]] };
const barn = [[600, 600], [650, 600], [650, 615], [600, 615]], house = [[620, 560], [634, 560], [634, 570], [620, 570]];
const world = (over = {}) => ({ field: { heightAt: () => 10, slopeAt: () => 0.01, renderY: () => 12 }, density: (x) => (x < 350 ? 1 : 0), clearance: roadClearance([road, lane], { all: true }).clearance, collider: createCollider([barn, house]), isWater: (x, y) => y > 900,
  edges: [1, 2, 3, 4, 5].map((n) => ({ hw: 'tertiary', pts: road.points.map(([x, y]) => [x, y]) })).slice(0, 1), widths: ROAD_WIDTH, homes: [{ ring: barn, kind: 'barn' }, { ring: house, kind: 'house' }], keep: [[100, 100]], ...over });

test('greenery stands clear of roads, lanes, walls, water and the kept points, the same every time', () => {
  const G = createGreenery(world()), w = world(), sum = {};
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const c = G.cell(i, j); assert.deepEqual(c, createGreenery(world()).cell(i, j));
    for (const k of KINDS) for (const [x, y, size, turn, tone] of c[k]) {
      sum[k] = (sum[k] || 0) + 1;
      assert.ok(x >= i * CELL - 60 && x < (i + 1) * CELL + 60 && size > 0.4 && size < 2.6 && turn >= 0 && tone >= 0 && tone < 1, k);
      assert.ok(w.clearance(x, y) >= 2 && !w.collider.blocked(x, y, 2) && !w.isWater(x, y) && Math.hypot(x - 100, y - 100) > 13, `${k} at ${x | 0},${y | 0}`);
    }
  }
  assert.ok(sum.pine > 200 && sum.broad > 200 && sum.bale > 3 && sum.cabbage > 50, JSON.stringify(sum));
  const wood = G.cell(0, 0); assert.ok(wood.pine.length + wood.broad.length > 400, 'a wood is dense'); assert.ok(G.cell(0, 0, 19).pine.length < wood.pine.length, 'and thinner on the low quality');
});

test('hillside meadow gets grass and a few trees, no crops', () => {
  const c = createGreenery(world({ field: { heightAt: () => 10, slopeAt: () => 0.2 }, density: () => 0 })).cell(1, 0);
  assert.ok(c.tuft.length > 100 && c.broad.length > 5 && c.broad.length < 80 && !c.bale.length && !c.cabbage.length);
});

test('the layer builds one cell a frame, nearest first, up to its reach, and lets go when flying', () => {
  const scene = new THREE.Scene(), v = { value: 0 }, B = { near: 760, step: 14, nearShadow: true }, L = new Greenery(scene, { renderY: () => 12 }, createGreenery(world()), { wind: {}, hole: {}, budget: B });
  const at = (x, y, z = 0) => new THREE.Vector3(x - CX, z, y - CY), cam = at(500, 700, 150), to = at(500, 500);
  L.update(cam, to, 0); assert.equal(L.cells.size, 1); assert.equal(L.bare, true, 'the land close by first: the frame gives it more time');
  let bare = 0; for (let i = 0; i < 40; i++) { L.update(cam, to, 0); if (L.bare) bare = i + 1; } assert.ok(bare > 2 && bare < 16 && !L.bare, `${bare} frames`);
  const full = L.cells.size, u = L.near.uNear.value; assert.ok(full > 10 && full < 34, `${full} cells`); assert.equal(u.z, 760); assert.ok(L.count > 1500 && scene.children.length < full * 6);
  assert.ok(scene.children.some((m) => m.castShadow) && scene.children.filter((m) => !m.userData.tree).every((m) => !m.castShadow));
  L.update(cam, to, 0, { ...B, nearShadow: false }); assert.ok(scene.children.every((m) => !m.castShadow));
  L.update(cam, to, 115, null); assert.ok(L.near.uNear.value.z > 300 && L.near.uNear.value.z < 500);
  L.update(cam, to, 500); assert.equal(L.cells.size, 0); assert.equal(scene.children.length, 0); assert.equal(L.bare, false);
  L.update(cam, to, 0); L.dispose(); assert.equal(scene.children.length, 0); assert.ok(v);
});

test('light shapes, and a smaller reach on lighter qualities', () => {
  const n = Object.fromEntries(Object.entries(greeneryShapes()).map(([k, g]) => [k, g.attributes.position.count / 3]));
  assert.deepEqual(Object.keys(n), KINDS); assert.ok(n.pine < 30 && n.broad <= 50 && n.tuft < 10 && n.bale <= 32 && n.cabbage <= 20 && n.cow <= 84, JSON.stringify(n));
  const { high: h, medium: m, low: l } = Object.fromEntries(Object.entries(QUALITY).map(([k, q]) => [k, q.props]));
  assert.ok(h.near > m.near && m.near > l.near && h.step < m.step && m.step < l.step && !l.nearShadow);
});

test('no tree in the water, on the beach or with its crown over the water: the sea, a lake, a stream', () => {
  const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], bounds = (p) => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];
  const f = (kind, tags, points, holes = []) => ({ kind, tags, points, holes, bounds: bounds(points) });
  const island = box(-300, 200, -100, 400), list = [f('water', { natural: 'water', water: 'sea' }, box(-1000, -1000, 0, 3000), [island]), f('water', { natural: 'water', water: 'reservoir', name: '저수지' }, box(400, 0, 700, 300)), f('waterway', { waterway: 'stream' }, [[1000, -500], [1000, 2000]]), f('landuse', { natural: 'beach' }, box(0, 1000, 200, 1100))];
  const shore = createShoreTest(list), yes = [[-500, 100], [39, 100], [-110, 300], [550, 150], [381, 150], [1000, 500], [1014, 500], [190, 1050]], no = [[41, 100], [-200, 300], [379, 150], [1015, 500], [100, 1200]];
  for (const p of yes) assert.equal(shore(...p), true, `too near the water: ${p}`); for (const p of no) assert.equal(shore(...p), false, `free for a tree: ${p}`);
  const w = world({ density: () => 1, shore, clearance: () => 99, collider: createCollider([]), isWater: () => false, keep: [] }), G = createGreenery(w); let trees = 0;
  for (const [i, j] of [[0, 0], [1, 0], [2, 0], [-1, 0], [0, 3]]) { const c = G.cell(i, j); for (const [x, y] of [...c.pine, ...c.broad]) { trees++; assert.equal(shore(x, y), false, `${x}, ${y}`); } }
  assert.ok(trees > 500, `${trees} trees elsewhere`);
});
