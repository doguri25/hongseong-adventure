import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decodeFeatures } from '../src/data/decode.js';
import { RoadNavigator } from '#game/navigation.js';
import { SpatialIndex } from '#game/geography.js';
import { createNavigator } from '../src/sim/walkgraph.js';
import { Grid } from '../src/sim/grid.js';
import { buildRoadGraph } from '../src/sim/roadgraph.js';

const features = decodeFeatures(JSON.parse(fs.readFileSync(new URL('../public/data/features.json', import.meta.url))));

test('the quick walking graph is the 2D one: nodes, edges, components, and what it answers', () => {
  const a = new RoadNavigator(features), b = createNavigator(features);
  assert.equal(b.graph.nodes.length, a.graph.nodes.length); assert.deepEqual(b.graph.edges, a.graph.edges);
  for (let i = 0; i < a.graph.nodes.length; i += 97) assert.deepEqual([b.graph.nodes[i].p, [...b.graph.nodes[i].edges]], [a.graph.nodes[i].p, [...a.graph.nodes[i].edges]]);
  assert.equal(new Set([...a.component]).size, new Set([...b.component]).size);
  const pair = new Map(); a.component.forEach((c, i) => { if (!pair.has(c)) pair.set(c, b.component[i]); assert.equal(b.component[i], pair.get(c)); });
  for (const p of [[23800, 10100], [12900, 9000], [27200, 15100], [100, 100], [23801, 10101], [30500, 21000], [6000, 14000], [24117, 3845], [18000, 24000]]) {
    const { p: q, d } = a.nearest(p), r = b.nearest(p); assert.deepEqual([r.p, r.d], [q, d]);
    const way = a.route([23800, 10100], p); assert.deepEqual(b.route([23800, 10100], p), way); assert.equal(b.reaches([23800, 10100], p), !!way);
  }
});

test('Grid answers as the 2D index does, in the same order', () => {
  const list = features.filter((f) => f.bounds), a = new SpatialIndex(list, 512), b = new Grid(list, 512);
  for (const q of [[23800, 10100, 23800, 10100], [23000, 9500, 24600, 10900], [-50, -50, 900, 900]]) assert.deepEqual(b.query(q), a.query(q));
  const f = b.find(23800, 10100, () => true), l = a.query([23800, 10100, 23800, 10100]); assert.equal(f, l[0] ?? null);
  assert.equal(b.find(23800, 10100, () => false), null);
});

test('a route changes from one carriageway of a big road to the other where it likes, but not over water', () => {
  const road = (points, highway = 'primary') => ({ kind: 'road', tags: { highway }, points }), row = (y) => Array.from({ length: 41 }, (_, i) => [i * 50, y]);
  const list = [road(row(0)), road(row(12).reverse()), road([[0, 0], [0, 12]]), road([[2000, 0], [2000, 12]]), road([[1000, 12], [1000, 500]], 'residential')];
  const nav = createNavigator(list), long = (r) => r.points.reduce((n, p, i) => n + (i ? Math.hypot(p[0] - r.points[i - 1][0], p[1] - r.points[i - 1][1]) : 0), 0);
  const from = [300, -5], to = [1000, 400], round = long(nav.route(from, to)); assert.ok(round > 1690, `only by the road's end: ${round}`);
  const edges = nav.graph.edges.length; const over = buildRoadGraph(list).across(), way = (nav.join(over), nav.route(from, to)); assert.ok(long(way) < 700 + 388 + 15, `straight there: ${long(way)}`); assert.equal(nav.graph.edges.length, edges);
  assert.ok(way.points.every((p) => p[1] >= -0.01 && (p[0] === 1000 || p[1] <= 12.01)), 'on the road all the way');
  nav.join(over, () => false); assert.equal(long(nav.route(from, to)), round);
});
