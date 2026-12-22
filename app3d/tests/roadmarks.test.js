import test from 'node:test';
import assert from 'node:assert/strict';
import { roadMarks, ROAD_WIDTH, CROSSWALK } from '../src/sim/roads.js';

const road = (highway, ...points) => ({ kind: 'road', tags: { highway }, points });
const span = (l) => [l[0], l[l.length - 1]];

test('a road that meets no other is marked from end to end', () => {
  const [a] = roadMarks([road('residential', [0, 0], [100, 0], [200, 40])]);
  assert.deepEqual(a.marks, { lines: [[[0, 0], [100, 0], [200, 40]]], cross: [] });
});
test('at a crossing every line stops outside the other road, and a road made of two pieces is no crossing', () => {
  const [a, b, c] = roadMarks([road('residential', [-200, 0], [0, 0], [200, 0]), road('residential', [0, -200], [0, 0], [0, 200]), road('residential', [200, 0], [400, 0])]), hw = ROAD_WIDTH.residential / 2;
  assert.equal(a.marks.lines.length, 2); assert.equal(b.marks.lines.length, 2);
  for (const l of [...a.marks.lines, ...b.marks.lines]) for (const p of l) assert.ok(Math.hypot(...p) >= hw + 2, `${p}`);
  assert.deepEqual(span(a.marks.lines[1])[1], [200, 0]); assert.deepEqual(span(c.marks.lines[0]), [[200, 0], [400, 0]]);
  assert.equal(a.marks.cross.length, 0, 'side streets have no crosswalk');
});
test('a bigger street has a crosswalk on either side of the crossing, outside the other road and before its own line', () => {
  const [a] = roadMarks([road('secondary', [-200, 0], [0, 0], [200, 0]), road('residential', [0, 0], [0, 200])]), hw = ROAD_WIDTH.residential / 2;
  assert.deepEqual(a.marks.cross.map((c) => Math.sign(c[0])).sort(), [-1, 1]);
  for (const [x, y] of a.marks.cross) { assert.ok(Math.abs(x) - CROSSWALK / 2 >= hw + 2 && Math.abs(x) < 40 && Math.abs(y) < 1e-9, `${x}`); assert.ok(a.marks.lines.every((l) => l.every((p) => Math.abs(p[0]) > Math.abs(x) + CROSSWALK / 2))); }
});
test('the short stretches of a roundabout stay bare', () => {
  const ring = Array.from({ length: 9 }, (_, i) => [Math.cos(i * Math.PI / 4) * 22, Math.sin(i * Math.PI / 4) * 22]);
  ring[8] = ring[0].slice();
  const roads = roadMarks([road('tertiary', ...ring), ...[0, 2, 4, 6].map((i) => road('residential', ring[i], [ring[i][0] * 8, ring[i][1] * 8]))]);
  assert.equal(roads[0].marks.lines.length, 0); assert.equal(roads[0].marks.cross.length, 0);
  assert.equal(roads[1].marks.lines.length, 1);
});
