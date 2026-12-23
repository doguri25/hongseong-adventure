// What grows and stands on the open land near the explorer (pure, game frame, metres): the woods tree by tree, rows
// along the roads, a tree by the houses, orchards, bales and cabbages on their fields, cows by the barns, tufts of
// grass. All of it is decoration. cell(i, j) is worked out only when the explorer comes near (world/greenery.js).
import { fieldsIn, toWorld, fieldWeight } from './fields.js';

export const CELL = 350, KINDS = ['pine', 'broad', 'tuft', 'bale', 'cabbage', 'cow'];
const ROWS = { primary: 40, secondary: 36, tertiary: 34, residential: 46, unclassified: 44 };   // m between roadside trees
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const key = (i, j) => (i + 5000) * 100000 + j + 5000;

/** field: heightAt/slopeAt; density: the woods (sim/lampspots.js); clearance: m to any road, lane, stream or rail;
 *  collider: blocked(x, y, pad); isWater; shore(x, y): too near the water for a tree (sim/lampspots.js); edges: [{hw, pts, half?}]; homes: [{ring, kind}]; keep: points to leave open. */
export function createGreenery({ field, density, clearance, collider, isWater, shore = isWater, edges = [], homes = [], keep = [], widths = {} }) {
  const bucket = (map, x, y, v) => { const k = key(Math.floor(x / CELL), Math.floor(y / CELL)); if (!map.has(k)) map.set(k, []); map.get(k).push(v); };
  const segs = new Map(), byHome = new Map(), kept = new Map();
  edges.forEach((e, n) => {
    if (!ROWS[e.hw]) return; let at = 0;
    for (let k = 1; k < e.pts.length; k++) {
      const a = e.pts[k - 1], b = e.pts[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.1) continue;
      const s = { a, b, l, at, n, hw: e.hw }, seen = new Set();
      for (let d = 0; d <= l + 60; d += 60) { const t = Math.min(1, d / l), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, q = key(Math.floor(x / CELL), Math.floor(y / CELL)); if (!seen.has(q)) { seen.add(q); bucket(segs, x, y, s); } }
      at += l;
    }
  });
  for (const h of homes) { let x = 0, y = 0; for (const p of h.ring) { x += p[0]; y += p[1]; } bucket(byHome, x / h.ring.length, y / h.ring.length, { h, x: x / h.ring.length, y: y / h.ring.length }); }
  for (const p of keep) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = key(Math.floor(p[0] / CELL) + i, Math.floor(p[1] / CELL) + j); if (!kept.has(k)) kept.set(k, []); kept.get(k).push(p); }

  /** 0..1: how much of the field pattern the ground shows here (world/paint.js makeMasks) */
  const farmed = (x, y) => fieldWeight(field.slopeAt(x, y), field.heightAt(x, y));

  /** {pine, broad, ...: [[x, y, size, turn, tone 0..1]]}; step: m between the trees of a wood */
  function cell(i, j, step = 14) { const g = pieces(i, j, step); for (;;) { const r = g.next(); if (r.done) return r.value; } }
  /** The same, cut into pieces of well under a millisecond (world/slices.js). */
  function* pieces(i, j, step = 14) {
    const x0 = i * CELL, y0 = j * CELL, k = key(i, j), out = Object.fromEntries(KINDS.map((n) => [n, []])), near = kept.get(k) || [];
    const put = (kind, x, y, size, tone) => ((kind === 'pine' || kind === 'broad') && shore(x, y)) || out[kind].push([x, y, size, hash(x * 3.1 + y) * 6.283, tone ?? hash(x + y * 0.37)]);
    const inside = (x, y) => x >= x0 && x < x0 + CELL && y >= y0 && y < y0 + CELL;
    const open = (x, y, road, wall) => clearance(x, y) >= road && !collider.blocked(x, y, wall) && !isWater(x, y) && near.every((p) => Math.hypot(p[0] - x, p[1] - y) > 13);
    const N = Math.round(CELL / step), s = CELL / N;
    for (let a = 0; a < N; a++, yield) for (let b = 0; b < N; b++) {
      const h = (i * N + a) * 0.731 + (j * N + b) * 1.377, x = x0 + (a + 0.12 + hash(h) * 0.76) * s, y = y0 + (b + 0.12 + hash(h + 5.3) * 0.76) * s, r = hash(h + 9.1);
      const v = density(x, y);
      if (v > 0.12) { if (r < v * 1.15 && open(x, y, 5, 5)) put(hash(h + 2.2) < 0.5 ? 'pine' : 'broad', x, y, 1.55 + hash(h + 7.7) * 0.85); continue; }
      if (farmed(x, y) > 0.35) { if (r < 0.015 && open(x, y, 5, 9)) put('broad', x, y, 1.2 + hash(h + 7.7) * 0.7); continue; }
      if (r < 0.07) { if (open(x, y, 5, 6)) put(r < 0.02 ? 'pine' : 'broad', x, y, 1 + hash(h + 7.7) * 0.8); } else if (r < 0.62 && open(x, y, 2, 7)) put('tuft', x, y, 1.3 + hash(h + 7.7) * 1.1);
    }
    for (const g of segs.get(k) || []) {   // both sides of the road, at the same distance all along it
      const gap = ROWS[g.hw], off = (widths[g.hw] || 20) / 2 + 5.2, tx = (g.b[0] - g.a[0]) / g.l, ty = (g.b[1] - g.a[1]) / g.l; if (hash(g.n * 3.3) < 0.3) continue;   // some roads have none
      for (let d = Math.ceil(g.at / gap) * gap - g.at; d < g.l; d += gap) for (const side of [-1, 1]) {
        const x = g.a[0] + tx * d - ty * side * off, y = g.a[1] + ty * d + tx * side * off;
        if (inside(x, y) && open(x, y, 4.4, 3.5)) put(hash(g.n * 1.7) < 0.16 ? 'pine' : 'broad', x, y, 0.95 + hash(x + y) * 0.3, hash(g.n * 5.9));
      }
    }
    yield;
    for (const { h, x, y } of byHome.get(k) || []) {
      const barn = h.kind === 'barn', seed = x * 0.7 + y; if (h.kind === 'greenhouse' || h.kind === 'factory') continue;
      if (barn && hash(seed) < 0.75) for (let n = 0; n < 5; n++) { const w = hash(seed + n) * 6.283, d = 20 + hash(seed + n * 2.1) * 16, cx = x + Math.cos(w) * d, cy = y + Math.sin(w) * d; if (open(cx, cy, 5, 4)) put('cow', cx, cy, 0.9 + hash(seed + n * 3) * 0.3); }
      if (!barn) for (let n = 0; n < 2; n++) {
        const p = h.ring[Math.floor(hash(seed + n * 1.9) * h.ring.length)], l = Math.hypot(p[0] - x, p[1] - y) || 1, d = 4.5 + hash(seed + n * 4.7) * 3, gx = p[0] + (p[0] - x) / l * d, gy = p[1] + (p[1] - y) / l * d;
        if (hash(seed + n * 7.3) < 0.62 && open(gx, gy, 4, 3.4)) put('broad', gx, gy, 0.62 + hash(seed + n) * 0.42);
      }
    }
    for (const f of fieldsIn(x0, y0, x0 + CELL, y0 + CELL)) {
      yield;
      const kind = f.patch.kind, seed = f.u0 * 0.13 + f.v0; if (kind !== 'orchard' && kind !== 'stubble' && kind !== 'cabbage') continue;
      const [mx, my] = toWorld((f.u0 + f.u1) / 2, (f.v0 + f.v1) / 2); if (farmed(mx, my) < 0.4) continue;
      const add = (u, v, wall, name, size, tone) => { const [x, y] = toWorld(u, v); if (farmed(x, y) > 0.4 && density(x, y) < 0.05 && open(x, y, 3.4, wall)) put(name, x, y, size, tone); };
      if (kind === 'orchard') { for (let u = f.u0 + 5; u < f.u1 - 3; u += 9.5) for (let v = f.v0 + 5; v < f.v1 - 3; v += 9.5) add(u, v, 7, 'broad', 0.62 + hash(u + v) * 0.12, 0.05); }
      else if (kind === 'cabbage') { for (let v = f.v0 + 3; v < f.v1 - 2; v += 4) for (let u = f.u0 + 3; u < f.u1 - 2; u += 5) add(u, v, 6, 'cabbage', 0.9 + hash(u * 3 + v) * 0.3); }
      else for (let n = 0; n < 7; n++) add(f.u0 + 5 + hash(seed + n) * (f.u1 - f.u0 - 10), f.v0 + 5 + hash(seed + n * 2.3) * (f.v1 - f.v0 - 10), 7, 'bale', 1);
    }
    return out;
  }
  return { cell, pieces, farmed };
}
