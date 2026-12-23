import test from 'node:test'; import assert from 'node:assert/strict';
import { Spans, CLEAR } from '../src/sim/spans.js';
import { spanShape } from '../src/world/spans.js';
import { bankPieces } from '../src/sim/banks.js';
import { Waters } from '../src/sim/water.js';
import { CX, CY } from '../src/frame.js';

const bounds = (p) => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];
const road = (points, highway = 'secondary', tags = {}) => ({ kind: 'road', tags: { highway, ...tags }, points, bounds: bounds(points) });
const lakeRing = [[1000, 0], [1100, 0], [1100, 2000], [1000, 2000]], lake = { kind: 'water', tags: { natural: 'water', water: 'reservoir' }, points: lakeRing, holes: [], bounds: bounds(lakeRing) };
// a lake 100 m wide with its surface at 10, its bed at 0; the land lies at 11 in the west and rises to 16 in the east
const waterY = (x, y) => (x > 1000 && x < 1100 && y > 0 && y < 2000 ? 10 : null), groundY = (x) => (x <= 1000 ? 11 : x < 1100 ? 0 : 16), field = { heightAt: () => 7, renderY: (x) => groundY(x) };
const make = (...roads) => new Spans(roads, waterY, groundY);

test('a road over a lake stands above the water from bank to bank, and nothing changes on the land', () => {
  const s = make(road([[600, 500], [1500, 500]])), foot = s.footing(field); assert.equal(s.list.length, 1);
  for (let x = 1001; x < 1100; x += 3) { const h = foot.renderY(x, 500); assert.ok(h >= 10 + CLEAR - 0.1 && h < 17, `${x}: ${h}`); assert.equal(foot.renderY(x, 530), 0, 'beside it lies the bed'); }
  assert.equal(foot.renderY(900, 500), 11); assert.equal(foot.renderY(1200, 500), 16); assert.equal(foot.heightAt(5, 5), 7, 'everything else is the field\'s own');
  const p = s.list[0].pts; for (let k = 1; k < p.length; k++) assert.ok(Math.abs(p[k].top - p[k - 1].top) / (p[k].d - p[k - 1].d) < 0.13, 'no steps');
  for (const e of [p[0], p[p.length - 1]]) assert.ok(e.top - e.ground < 0.4, 'the ends lie on the road');
});

test('roads on the land, and a road that only brushes the shore, get none', () => {
  assert.equal(make(road([[0, 0], [900, 900]])).list.length, 0);
  assert.equal(make(road([[600, 400], [1002, 500], [600, 600]])).list.length, 0);
  assert.equal(new Spans([road([[600, 500], [1500, 500]])], waterY, groundY, () => false).list.length, 0, 'no wide water anywhere near');
});

test('a crossing drawn as two roads meets over the water at one height', () => {
  const s = make(road([[600, 500], [1040, 500]]), road([[1040, 500], [1500, 500]])); assert.equal(s.list.length, 2);
  const [a, b] = s.list.map((q) => q.pts); assert.ok(Math.abs(a[a.length - 1].top - b[0].top) < 0.06, `${a[a.length - 1].top} ${b[0].top}`);
});

test('one gets over the lake on the deck and nowhere beside it', () => {
  const r = road([[600, 500], [1500, 500]], 'track', { bridge: 'yes' }), w = new Waters([lake, r]);
  assert.equal(w.blocked([1050, 507]), false, 'the 2D lets everybody within 8 m of a bridge over');
  w.spans = make(r); const half = w.spans.list[0].half;
  for (const [x, y, shut] of [[1050, 500, false], [1050, 500 + half - 0.5, false], [1050, 500 + half + 1, true], [1050, 507, true], [1050, 600, true], [950, 507, false]]) assert.equal(w.blocked([x, y]), shut, `${x},${y}`);
  assert.equal(w.open([1050, 500]), false); assert.equal(w.open([1050, 507]), true);
});

test('every side of a bridge looks outwards, and the deck looks up', () => {
  for (const [points, kind] of [[[[600, 500], [1500, 500]], 'motorway'], [[[1500, 700], [1050, 720], [600, 500]], 'unclassified'], [[[600, 900], [1500, 800]], 'path']]) {
    const s = make(road(points, kind)).list[0], g = spanShape(s), n = g.position.length / 9; assert.ok(n > 100 && n < 9000 && g.position.every(Number.isFinite) && g.normal.every(Number.isFinite), kind);
    let tops = 0, sides = 0;
    for (let i = 0; i < g.position.length; i += 9) {
      const c = [0, 1, 2].map((k) => (g.position[i + k] + g.position[i + 3 + k] + g.position[i + 6 + k]) / 3), x = c[0] + CX, y = c[2] + CY;
      let near = null; for (const q of s.pts) { const d = Math.hypot(q.x - x, q.y - y); if (!near || d < near.d) near = { d, q }; }
      const q = near.q, off = (x - q.x) * q.nx + (y - q.y) * q.ny, out = g.normal[i] * q.nx + g.normal[i + 2] * q.ny;
      if (Math.abs(c[1] - q.top) < 0.4 && Math.abs(g.normal[i + 1]) > 0.9 && Math.abs(off) < s.half - 1.2) { assert.ok(g.normal[i + 1] > 0, 'the deck'); tops++; }
      if (Math.abs(Math.abs(off) - s.half) < 0.02 && Math.abs(g.normal[i + 1]) < 0.2 && c[1] < q.top) { assert.ok(out * Math.sign(off) > 0.9, `${kind}: a side at ${off} looks ${out}`); sides++; }
    }
    assert.ok(tops > 10 && sides > 10, `${kind} ${tops} ${sides}`);
  }
});

test('the railings of a stream\'s bridge stay away where the wide bridge has its own', () => {
  const r = road([[600, 500], [1500, 500]]), river = { kind: 'waterway', tags: { waterway: 'river' }, points: [[1050, 10], [1050, 1990]], bounds: [1050, 10, 1050, 1990] }, w = new Waters([lake, r, river]);
  const count = (open, span) => bankPieces(w.streams, 4, 1, undefined, open, span).rails.length; assert.ok(count() > 0);
  w.spans = make(r); assert.equal(count((p) => w.open(p), (x, y) => w.spans.topAt(x, y) !== null), 0);
});
