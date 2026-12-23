// What stands at the water's edge (pure, game frame): the railings of the bridges, reeds in clumps and stones, for one
// square of SQUARE m at a time (the squares of sim/water.js).
import { SQUARE } from './water.js';

const hash = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };
const smooth = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
export const PANEL = 6;   // m of railing between two posts
const WOOD = new Set(['path', 'footway', 'steps', 'track', 'cycleway']);

/**
 * -> {rails: [x0, y0, x1, y1, wood], reeds: [x, y, size, turn, tone], stones: [x, y, size, turn, tone]}
 * streams: sim/water.js Streams; blocked(x, y, pad): a building there; open([x, y]): the sea or a lake;
 * span(x, y): a bridge over wide water, with railings of its own (sim/spans.js).
 */
export function bankPieces(streams, i, j, blocked = () => false, open = () => false, span = () => false) {
  const out = { rails: [], reeds: [], stones: [] };
  for (const b of streams.bridges(i, j)) {
    const wood = WOOD.has(b.kind), n = Math.max(1, Math.round((2 * b.len - 2) / PANEL)), v = b.half - 0.45;
    for (const side of [-1, 1]) for (let k = 0; k < n; k++) {
      const at = (t) => { const a = (t / n * 2 - 1) * (b.len - 1); return [b.x + b.ux * a - b.uy * v * side, b.y + b.uy * a + b.ux * v * side]; }, p = at(k), q = at(k + 1), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      if ([p, m, q].some((c) => open(c) || span(c[0], c[1]) || streams.roadAt(c[0], c[1], b.f) || blocked(c[0], c[1], 1))) continue;   // another road runs on beside this one or turns off here
      out.rails.push([...(side > 0 ? [...p, ...q] : [...q, ...p]), wood]);
    }
  }
  for (const [ax, ay, bx, by, w] of streams.pieces(i, j)) {
    const l = Math.hypot(bx - ax, by - ay); if (l < 0.5) continue;
    const ux = (bx - ax) / l, uy = (by - ay) / l;
    for (let t = hash(ax, ay) * 3; t < l; t += w > 6 ? 3.1 : 4.6) for (const side of [-1, 1]) {
      const X = ax + ux * t, Y = ay + uy * t; if (Math.floor(X / SQUARE) !== i || Math.floor(Y / SQUARE) !== j) continue;
      const r = hash(X * 1.7 + side, Y), r2 = hash(Y * 0.9, X + side * 3), clump = smooth(X / 34 + side * 9, Y / 34), stone = r < 0.13, off = side * (w / 2 + (stone ? r2 * 1.6 - 0.9 : r2 * 2.6 - 0.7)), x = X - uy * off, y = Y + ux * off;
      if (!stone && clump + r * 0.3 < 0.66) continue;
      if (streams.roadAt(x, y, null, 1.2) || streams.deckAt(x, y) || blocked(x, y, 1.5) || streams.depthAt(x, y) > 1.6 || open([x, y])) continue;
      const small = w > 6 ? 1 : 0.72;
      if (stone) out.stones.push([x, y, (0.5 + r2 * r2 * 0.9) * small, r * 90, r2]); else out.reeds.push([x, y, (0.75 + r2 * 0.6) * small, r * 60, hash(x, y)]);
    }
  }
  return out;
}
