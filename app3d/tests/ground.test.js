import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, N, REACH, W, H, levelStrength, windowOrigin, finishedRect } from '../src/world/ground.js';
import { makeIndex, pickIndex } from '../src/world/paint.js';

test('levels: each finer one covers less, and the near one shows a metre in two pixels', () => {
  assert.ok(LEVELS.mid.tile > LEVELS.road.tile && LEVELS.road.tile > LEVELS.near.tile);
  assert.equal(2048 / (LEVELS.near.tile * N), 2);
  assert.ok(LEVELS.mid.tile * REACH >= 3000);
  assert.ok(W > 30000 && H > 20000);
});

test('levels fade out with height; the jet uses the mid level alone', () => {
  assert.equal(levelStrength('near', 'walk', 0), 1); assert.equal(levelStrength('near', 'slowplane', 260), 0); assert.equal(levelStrength('near', 'slowplane', 100), 1);
  assert.equal(levelStrength('road', 'slowplane', 270), 1); assert.equal(levelStrength('road', 'slowplane', 900), 0);
  assert.equal(levelStrength('road', 'plane', 100), 0); assert.equal(levelStrength('near', 'plane', 0), 0); assert.equal(levelStrength('mid', 'plane', 1700), 1);
});

test('the window keeps the focus at least REACH tiles from its edges, all the way along a walk', () => {
  let o = null, moves = 0;
  for (let x = 0; x < 3000; x += 3) { const n = windowOrigin(x, 128, o); if (n !== o) moves++; o = n; assert.ok(x / 128 - o >= REACH + 0.29 && o + N - x / 128 >= REACH + 0.29, `at ${x}`); }
  assert.ok(moves <= 3000 / 128 + 2);
});

test('to and fro over a tile edge does not move the window', () => {
  let o = windowOrigin(1000, 128), moves = 0;
  for (let k = 0; k < 40; k++) { const n = windowOrigin(1000 + (k % 2 ? 60 : -60), 128, o); if (n !== o) moves++; o = n; }
  assert.ok(moves <= 1);
});

test('only finished tiles show: a missing column at the far side costs that column alone', () => {
  const o = [10, 20], at = [14.2, 24.1];
  assert.deepEqual(finishedRect(o, () => true, at), [10, 20, 18, 28]);
  assert.deepEqual(finishedRect(o, (i) => i !== 17, at), [10, 20, 17, 28]);
  assert.deepEqual(finishedRect(o, (i, j) => j !== 20, at), [10, 21, 18, 28]);
  assert.deepEqual(finishedRect(o, (i, j) => !(i === 10 && j === 27), at), [11, 20, 18, 28]);
  assert.equal(finishedRect(o, (i, j) => !(i === 14 && j === 24), at), null);
  assert.equal(finishedRect(o, () => false, at), null);
});

test('the index finds everything near a tile, in the map order', () => {
  const f = [[0, 0, 5000, 5000], [900, 900, 910, 910], [1020, 100, 1040, 120], [3000, 3000, 3010, 3010]].map((bounds, n) => ({ bounds, n, tags: {}, points: [] }));
  const ix = makeIndex(f, [{ bounds: [130, 10, 140, 20] }]);
  const at = pickIndex(ix, 896, 896, 1024, 1024);
  assert.deepEqual(at.features.map((x) => x.n), [0, 1]);
  assert.ok(pickIndex(ix, 896, 0, 1024, 128).features.some((x) => x.n === 2), 'a thing just over the edge reaches in with its verge');
  assert.equal(pickIndex(ix, 0, 0, 128, 128).buildings.length, 1);
  assert.equal(pickIndex(ix, 2000, 2000, 2128, 2128).buildings.length, 0);
});
