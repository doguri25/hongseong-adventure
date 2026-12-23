// Where one cannot walk for water (pure, game frame): the sea and the lakes of #game/water.js, and here also every river,
// stream, ditch and pond, as wide as the ground shows it. One gets over where a road or a path does: on its bridge.
// Nothing is worked out for the whole county: each square of SQUARE m is, the first time someone comes near.
import { WaterGuard, blocksWater } from '#game/water.js';
import { ROAD_WIDTH } from './roads.js';

// m of open water from bank to bank; BANK: of gravel and reeds beside it, on either side
export const STREAM_WIDTH = { river: 22, canal: 9, stream: 9, drain: 4.5, ditch: 4.5 };
export const BANK = 3;
const FEET = 1.4;            // m from the water's edge at which the explorer's feet stop
const DECK = 13, REST = 5;   // a bridge is at least DECK m wide and rests REST m on the land at either end
export const SQUARE = 256;   // m a side
const FAR = 60, WIDE = 1024, NONE = [];   // FAR: m a bridge or a road reaches out of its square at most
const key = (i, j) => i * 100003 + j;

export const isStream = (f) => !!STREAM_WIDTH[f.tags.waterway] && f.kind !== 'water' && f.points.length > 1;
/** Ponds too small to have a surface of their own: they are painted on the ground, as the streams are. */
export const isPond = (f) => (f.kind === 'water' || f.tags.natural === 'water' || f.tags.landuse === 'reservoir' || f.tags.landuse === 'basin') && f.points.length > 3 && !blocksWater(f);
const roadWidth = (f) => (f.kind === 'road' && ROAD_WIDTH[f.tags.highway]) || 0;

const beside = (s, x, y, w) => x >= Math.min(s[0], s[2]) - w && x <= Math.max(s[0], s[2]) + w && y >= Math.min(s[1], s[3]) - w && y <= Math.max(s[1], s[3]) + w;   // quick: may it be within w m of s at all?
const off = (s, x, y) => { const dx = s[2] - s[0], dy = s[3] - s[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / l)) : 0; return Math.hypot(x - s[0] - dx * t, y - s[1] - dy * t); };
const inside = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

export class Streams {
  constructor(features) {
    this.wide = new Map(); this.squares = new Map(); this.spans = new Map();
    for (const f of features) {
      const type = roadWidth(f) ? 'roads' : isStream(f) ? 'streams' : isPond(f) ? 'ponds' : null; if (!type) continue;
      const b = f.bounds;
      for (let i = Math.floor((b[0] - FAR) / WIDE), i1 = Math.floor((b[2] + FAR) / WIDE); i <= i1; i++) for (let j = Math.floor((b[1] - FAR) / WIDE), j1 = Math.floor((b[3] + FAR) / WIDE); j <= j1; j++) {
        const k = key(i, j); let c = this.wide.get(k); if (!c) this.wide.set(k, c = { roads: [], streams: [], ponds: [] }); c[type].push(f);
      }
    }
  }

  // the pieces [ax, ay, bx, by, width, feature] of the lines that come within `pad` m of a square
  _pieces(type, i, j, pad, width) {
    const c = this.wide.get(key(Math.floor((i + 0.5) * SQUARE / WIDE), Math.floor((j + 0.5) * SQUARE / WIDE))), out = []; if (!c) return out;
    const x0 = i * SQUARE - pad, y0 = j * SQUARE - pad, x1 = x0 + SQUARE + 2 * pad, y1 = y0 + SQUARE + 2 * pad;
    for (const f of c[type]) {
      const b = f.bounds; if (b[0] > x1 || b[2] < x0 || b[1] > y1 || b[3] < y0) continue;
      for (let k = 1, p = f.points, w = width(f); k < p.length; k++) {
        const a = p[k - 1], q = p[k];
        if (Math.min(a[0], q[0]) <= x1 && Math.max(a[0], q[0]) >= x0 && Math.min(a[1], q[1]) <= y1 && Math.max(a[1], q[1]) >= y0) out.push([a[0], a[1], q[0], q[1], w, f]);
      }
    }
    return out;
  }

  /**
   * The bridges of square (i, j): where a road or a path crosses a river, a stream or a ditch.
   * -> [{x, y, ux, uy: the way the road runs, half: half the width, len: half the length, water: m of it, kind: the road's}]
   */
  bridges(i, j) {
    const k = key(i, j), had = this.spans.get(k); if (had) return had;
    const out = [], water = this._pieces('streams', i, j, 0, (f) => STREAM_WIDTH[f.tags.waterway]);
    if (water.length) for (const [ax, ay, bx, by, w, f] of this._pieces('roads', i, j, 0, roadWidth)) {
      const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy); if (l < 0.01 || f.tags.area === 'yes') continue;
      for (const s of water) {
        const ex = s[2] - s[0], ey = s[3] - s[1], d = dx * ey - dy * ex; if (Math.abs(d) < 1e-9) continue;
        const t = ((s[0] - ax) * ey - (s[1] - ay) * ex) / d, u = ((s[0] - ax) * dy - (s[1] - ay) * dx) / d; if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const x = ax + dx * t, y = ay + dy * t; if (Math.floor(x / SQUARE) !== i || Math.floor(y / SQUARE) !== j) continue;
        if (out.some((o) => o.f === f && Math.hypot(o.x - x, o.y - y) < o.len)) continue;   // the same road over the same water, at a bend
        const sin = Math.max(0.35, Math.abs(d) / (l * (Math.hypot(ex, ey) || 1))), half = Math.max(DECK, w + 2.4) / 2, slant = Math.sqrt(1 - Math.min(1, sin * sin)) / sin;
        out.push({ x, y, ux: dx / l, uy: dy / l, half, len: Math.min(FAR - half, s[4] / 2 / sin + half * slant * 0.6 + REST), water: s[4], kind: f.tags.highway, f });
      }
    }
    this.spans.set(k, out); return out;
  }

  // what a square holds: its water, and the bridges and roads over it
  _square(i, j) {
    const k = key(i, j); let c = this.squares.get(k); if (c) return c;
    c = { streams: this._pieces('streams', i, j, 14, (f) => STREAM_WIDTH[f.tags.waterway] / 2 + FEET), ponds: (this.wide.get(key(Math.floor((i + 0.5) * SQUARE / WIDE), Math.floor((j + 0.5) * SQUARE / WIDE)))?.ponds || NONE).filter((f) => f.bounds[0] < (i + 1) * SQUARE + FEET && f.bounds[2] > i * SQUARE - FEET && f.bounds[1] < (j + 1) * SQUARE + FEET && f.bounds[3] > j * SQUARE - FEET), roads: NONE, decks: NONE };
    if (c.streams.length || c.ponds.length) {
      c.roads = this._pieces('roads', i, j, 20, (f) => roadWidth(f) / 2 + 0.6); c.decks = [];
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const d of this.bridges(i + a, j + b)) if (Math.abs(d.x - (i + 0.5) * SQUARE) < SQUARE / 2 + FAR && Math.abs(d.y - (j + 0.5) * SQUARE) < SQUARE / 2 + FAR) c.decks.push(d);
    }
    this.squares.set(k, c); return c;
  }

  /** The bridge at (x, y), if any. */
  deckAt(x, y) { return this._deck(this._square(Math.floor(x / SQUARE), Math.floor(y / SQUARE)), x, y); }
  _deck(c, x, y) { for (const d of c.decks) { const ex = x - d.x, ey = y - d.y; if (Math.abs(ex * d.ux + ey * d.uy) <= d.len && Math.abs(ex * d.uy - ey * d.ux) <= d.half) return d; } return null; }

  /** The rivers, streams and ditches in and beside square (i, j): [ax, ay, bx, by, m wide, feature]. */
  pieces(i, j) { return this._pieces('streams', i, j, 0, (f) => STREAM_WIDTH[f.tags.waterway]); }
  /** A road's surface (+ pad m) at (x, y), other than that of the road `but`? Beside the water only. */
  roadAt(x, y, but = null, pad = 0) { for (const s of this._square(Math.floor(x / SQUARE), Math.floor(y / SQUARE)).roads) if (s[5] !== but && off(s, x, y) <= s[4] + pad) return true; return false; }
  /** m from the nearer bank of the stream at (x, y), below 0 on land. */
  depthAt(x, y) { let d = -Infinity; for (const s of this._square(Math.floor(x / SQUARE), Math.floor(y / SQUARE)).streams) d = Math.max(d, s[4] - FEET - off(s, x, y)); return d; }

  /** The river, stream, ditch or pond at (x, y), or null: also on its bridges and on every road. */
  at(x, y) {
    const c = this._square(Math.floor(x / SQUARE), Math.floor(y / SQUARE)); let f = null; if (!c.streams.length && !c.ponds.length) return null;
    for (const s of c.streams) if (beside(s, x, y, s[4]) && off(s, x, y) <= s[4]) { f = s[5]; break; }
    if (!f) for (const p of c.ponds) if (x >= p.bounds[0] && x <= p.bounds[2] && y >= p.bounds[1] && y <= p.bounds[3] && inside(x, y, p.points)) { f = p; break; }
    if (!f || this._deck(c, x, y)) return null;
    for (const s of c.roads) if (beside(s, x, y, s[4]) && off(s, x, y) <= s[4]) return null;
    return f;
  }
}

export class Waters extends WaterGuard {
  constructor(features) { super(features); this.streams = new Streams(features); this.near = new Map(); this.spans = null; }   // spans: sim/spans.js Spans, once there are some
  // does the sea or a lake reach into p's square? Asked once for each: most have none, and a way across country asks of thousands of spots
  _wide(p) { const i = Math.floor(p[0] / SQUARE), j = Math.floor(p[1] / SQUARE), k = key(i, j); let v = this.near.get(k); if (v === undefined) this.near.set(k, v = this.index.query([i * SQUARE, j * SQUARE, (i + 1) * SQUARE, (j + 1) * SQUARE]).length > 0); return v; }
  /** Is there a stream or a pond within some 14 m of the square round p? (if not, there is no need to look closely) */
  streamy(p) { const c = this.streams._square(Math.floor(p[0] / SQUARE), Math.floor(p[1] / SQUARE)); return c.streams.length > 0 || c.ponds.length > 0; }
  /** On the open sea or a lake: a plane can land beside a stream, not out there. */
  open(p) {
    if (!this._wide(p)) return false;
    const s = this.spans; if (!s) return super.blocked(p);
    return s.topAt(p[0], p[1]) === null && (super.blocked(p) || (s.beside(p[0], p[1]) && !!this.waterAt(p)));   // over the water on the deck, and nowhere beside it
  }
  blocked(p) { if (this.spans && this.spans.topAt(p[0], p[1]) !== null) return false; return this.open(p) || !!this.streams.at(p[0], p[1]); }
}
