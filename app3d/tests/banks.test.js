// sim/banks.js: the railings of the bridges, the reeds and the stones along the water.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Streams, SQUARE } from '../src/sim/water.js';
import { bankPieces } from '../src/sim/banks.js';

const line = (points, tags) => ({ points, tags, kind: tags.highway ? 'road' : 'waterway', bounds: [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))] });
const river = line([[0, 128], [256, 128]], { waterway: 'river' }), road = line([[128, 0], [128, 256]], { highway: 'residential' });

test('a bridge has a railing on both sides, along its edge and clear of the road', () => {
  const s = new Streams([river, road]), { rails } = bankPieces(s, 0, 0), b = s.bridges(0, 0)[0];
  assert.ok(rails.length >= 6);
  for (const side of [-1, 1]) assert.ok(rails.some((r) => Math.sign(r[0] - 128) === side), 'side ' + side);
  for (const [ax, , bx] of rails) for (const x of [ax, bx]) assert.ok(Math.abs(Math.abs(x - 128) - (b.half - 0.45)) < 0.01);
  assert.ok(rails.every((r) => r[4] === false));
  assert.ok(bankPieces(new Streams([river, line([[128, 0], [128, 256]], { highway: 'path' })]), 0, 0).rails.every((r) => r[4] === true), 'a footbridge is of wood');
});

test('no railing where another road runs on beside the bridge', () => {
  const side = line([[140, 0], [140, 256]], { highway: 'residential' });
  for (const r of bankPieces(new Streams([river, road, side]), 0, 0).rails) assert.ok(r[0] < 128 || r[0] > 140, 'between the two roads: ' + r[0]);
});

test('reeds and stones stand at the water, off the roads, bridges, buildings and lakes', () => {
  const s = new Streams([river, road]), all = (g) => [...g.reeds, ...g.stones], got = all(bankPieces(s, 0, 0));
  assert.ok(got.length > 12);
  for (const [x, y, size] of got) {
    assert.ok(Math.floor(x / SQUARE) === 0 && size > 0.3 && size < 2);
    assert.ok(Math.abs(Math.abs(y - 128) - 11) < 3, 'at the bank: ' + y); assert.ok(!s.roadAt(x, y) && !s.deckAt(x, y));
  }
  assert.deepEqual(all(bankPieces(s, 0, 0)), got, 'the same every time');
  assert.equal(all(bankPieces(s, 0, 0, () => true)).length, 0); assert.equal(all(bankPieces(s, 0, 0, undefined, () => true)).length, 0);
});
