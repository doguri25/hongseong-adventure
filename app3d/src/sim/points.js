// Numbers for points: the same number for points that round to the same spot, counted from 0 in the order they are met.
// An open-addressed table of integers, as a Map with a key for each of 160 000 road points costs the start of the game dear.
export class PointIds {
  /** most: how many points may come at the most; scale: 1 / the size of a spot (m). */
  constructor(most, scale) {
    let n = 16; while (n < most * 2) n *= 2;
    this.scale = scale; this.mask = n - 1; this.size = 0;
    this.id = new Int32Array(n).fill(-1); this.x = new Int32Array(n); this.y = new Int32Array(n);
  }
  of(p) {
    const x = Math.round(p[0] * this.scale), y = Math.round(p[1] * this.scale), { id, mask } = this;
    let h = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca6b); h = (h ^ (h >>> 15)) & mask;
    while (id[h] >= 0) { if (this.x[h] === x && this.y[h] === y) return id[h]; h = (h + 1) & mask; }
    this.x[h] = x; this.y[h] = y;
    return id[h] = this.size++;
  }
  /** The number of a spot met before, or -1. */
  get(p) {
    const x = Math.round(p[0] * this.scale), y = Math.round(p[1] * this.scale), { id, mask } = this;
    let h = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca6b); h = (h ^ (h >>> 15)) & mask;
    while (id[h] >= 0) { if (this.x[h] === x && this.y[h] === y) return id[h]; h = (h + 1) & mask; }
    return -1;
  }
}
