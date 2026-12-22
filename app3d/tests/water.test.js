import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeFeatures, bend } from '../src/data/decode.js';
import { Waters, STREAM_WIDTH } from '../src/sim/water.js';
import { walkPath, reachFrom } from '../src/sim/walkpath.js';
import { createCollider } from '../src/sim/collider.js';
import { createNavigator } from '../src/sim/walkgraph.js';
import { createPlayer, stepPlayer, setMode } from '../src/sim/player.js';
import { mappedPlaces } from '../src/world/places.js';
import { PLACES } from '#game/content.js';

const line = (kind, tags, points) => ({ kind, tags, points, bounds: [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))] });
// a stream running north to south at x = 500, a lane over it at y = 700, a pond and a lake
const stream = line('waterway', { waterway: 'stream' }, [[500, 0], [500, 1000]]), lane = line('road', { highway: 'path' }, [[300, 700], [700, 700]]);
const pond = line('water', { natural: 'water', water: 'pond' }, [[800, 300], [840, 300], [840, 340], [800, 340]]), lake = line('water', { natural: 'water', water: 'reservoir' }, [[1000, 0], [1500, 0], [1500, 500], [1000, 500]]);
const features = [stream, lane, pond, lake], water = new Waters(features), collider = createCollider([]);
const services = { water, collider, navigator: createNavigator(features), field: { renderY: () => 0, heightAt: () => 1 }, bounds: [0, 0, 2000, 1000] };

test('a stream stops one over its whole width and nowhere else', () => {
  const half = STREAM_WIDTH.stream / 2;
  for (const d of [0, half - 0.1, -half + 0.1]) assert.ok(water.blocked([500 + d, 400]), `${d} m from its middle`);
  for (const d of [half + 2, -half - 2]) assert.ok(!water.blocked([500 + d, 400]), `${d} m from its middle`);
  assert.ok(water.blocked([820, 320]), 'a pond'); assert.ok(water.blocked([1200, 200]), 'a lake');
  assert.ok(!water.open([500, 400]) && !water.open([820, 320]) && water.open([1200, 200]), 'a plane is kept off the lake only');
  assert.equal(water.waterAt([500, 400]), null, 'a stream has no water level of its own');
});

test('a road or a path over it is a bridge, wide enough to walk', () => {
  assert.equal(water.streams.bridges(1, 2).length, 1);
  for (let x = 480; x <= 520; x += 1) for (const y of [695, 700, 705]) assert.ok(!water.blocked([x, y]), `${x}, ${y}`);
  assert.ok(water.blocked([500, 685]) && water.blocked([500, 715]), 'the water goes on beside it');
});

test('the way across leads over the bridge, and a walker gets there dry', () => {
  const from = [470, 620], to = [540, 620], way = walkPath(services, from, to);
  assert.ok(way.some((p) => Math.abs(p[1] - 700) < 9), JSON.stringify(way));
  const p = createPlayer({ x: from[0], y: from[1] });
  for (let i = 0; i < 60 * 30 && Math.hypot(p.x - to[0], p.y - to[1]) > 2; i++) { stepPlayer(p, { x: 0, y: 0, camYaw: 0, target: to }, services, 1 / 60); assert.ok(!water.blocked([p.x, p.y])); }
  assert.ok(Math.hypot(p.x - to[0], p.y - to[1]) <= 2);
  const near = reachFrom(services, from, 60); assert.ok(near([440, 620]) && !near([525, 620]), 'without a bridge near, only this bank');
});

test('walking at the water: along the bank when aslant, stopped with a word when straight at it', () => {
  const go = (x, y) => { const p = createPlayer({ x: 480, y: 400 }), seen = []; for (let i = 0; i < 180; i++) { seen.push(...stepPlayer(p, { x, y, camYaw: 0 }, services, 1 / 60).events); assert.ok(!water.blocked([p.x, p.y])); } return { p, seen }; };
  const slant = go(0.8, 0.6); assert.ok(slant.p.y < 380, `along the bank, at ${slant.p.y}`);
  const straight = go(1, 0); assert.ok(straight.p.x < 500 && straight.seen.includes('water'));
});

test('a plane comes down beside a stream, on dry land', () => {
  const p = createPlayer({ x: 500, y: 400 }); setMode(p, 'plane', services); p.x = 500; p.y = 400;
  assert.ok(setMode(p, 'walk', services).ok);
  for (let i = 0; i < 60 * 40 && p.mode !== 'walk'; i++) stepPlayer(p, { x: 0, y: 0, camYaw: 0 }, services, 1 / 60);
  assert.equal(p.mode, 'walk'); assert.ok(!water.blocked([p.x, p.y]), `${p.x}, ${p.y}`);
});

test('a bent stream keeps its points and does not swing out', () => {
  const pts = [[0, 0], [70, 0], [100, 60], [100, 200], [30, 220]], b = bend(pts);
  for (const p of pts) assert.ok(b.includes(p));
  for (const q of b) assert.ok(Math.min(...pts.slice(1).map((p, i) => { const a = pts[i], dx = p[0] - a[0], dy = p[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(q[0] - a[0] - dx * t, q[1] - a[1] - dy * t); })) < 12, JSON.stringify(q));
});

test('홍성군: every road is dry, every place can be stood at', () => {
  const real = decodeFeatures(JSON.parse(readFileSync(new URL('../public/data/features.json', import.meta.url)))), w = new Waters(real), wet = [];
  for (const f of real) if (f.kind === 'road' && f.tags.highway && f.tags.area !== 'yes') for (let i = 1; i < f.points.length; i += 3) { const a = f.points[i - 1], b = f.points[i], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (w.streams.at(...m)) wet.push(m); }
  assert.deepEqual(wet, []);
  assert.deepEqual(mappedPlaces(PLACES).filter((p) => p.point && w.blocked(p.point)).map((p) => p.name), []);
});
