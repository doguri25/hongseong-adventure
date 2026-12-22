// Items with `bounds` in square cells, for "what is near here": the answers of the 2D's SpatialIndex
// (app2d/geography.js), in the same order, several times sooner (numbers for keys, not strings).
const KEY = (x, y) => (x + 5000) * 100000 + y + 5000;
export class Grid {
  constructor(items, cell = 512) {
    this.cell = cell; this.buckets = new Map(); this.seen = new Map(); this.stamp = 0;
    for (const f of items) {
      const b = f.bounds, x1 = Math.floor(b[2] / cell), y0 = Math.floor(b[1] / cell), y1 = Math.floor(b[3] / cell);
      for (let x = Math.floor(b[0] / cell); x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const k = KEY(x, y), l = this.buckets.get(k); if (l) l.push(f); else this.buckets.set(k, [f]);
      }
    }
  }
  query(b) {
    const c = this.cell, x0 = Math.floor(b[0] / c), x1 = Math.floor(b[2] / c), y0 = Math.floor(b[1] / c), y1 = Math.floor(b[3] / c), out = [], one = x0 === x1 && y0 === y1;
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const l = this.buckets.get(KEY(x, y)); if (!l) continue;
      for (const f of l) { const r = f.bounds; if (r[0] <= b[2] && r[2] >= b[0] && r[1] <= b[3] && r[3] >= b[1] && (one || !out.includes(f))) out.push(f); }
    }
    return out;
  }
  /** The first item whose bounds hold (x, y) and that `test` accepts, else null. */
  find(x, y, test) {
    const l = this.buckets.get(KEY(Math.floor(x / this.cell), Math.floor(y / this.cell))); if (!l) return null;
    for (const f of l) { const r = f.bounds; if (r[0] <= x && r[2] >= x && r[1] <= y && r[3] >= y && test(f)) return f; }
    return null;
  }
}
