// The bridges over wide water (pure, game frame, heights in render metres). A road that crosses the sea, a reservoir or a
// river with a surface of its own was only painted on the bed, under the water: here each crossing becomes a deck that
// stands over it. The streams' small bridges lie on the ground itself (sim/water.js).
import { ROAD_WIDTH } from './roads.js';

export const CLEAR = 2.4;           // m from the water to the top of a deck
const DECK = 13, BOARDS = 10;       // m a deck is wide at least: as over the streams; of planks
const RAMP = 0.12, REACH = 30;      // a deck climbs no steeper than this, up to REACH m out on the land
const CELL = 64, GAP = 24, LEAST = 6, BESIDE = 14, STEP = 9;   // STEP: m between two looks for water; GAP: m of land (an islet, a wharf) one bridge runs on over; LEAST: m of water worth a bridge
const PLANKS = new Set(['path', 'footway', 'steps', 'track']);
const SIDE = 250;                   // m a square of `wide` measures, just about
const key = (i, j) => i * 100003 + j;

// straight from one high bank to the other
function straight(p) { const A = p[0], B = p[p.length - 1]; for (const s of p) s.top = Math.max(s.top, A.top + (B.top - A.top) * (s.d - A.d) / (B.d - A.d || 1)); }

/**
 * features: decoded; waterY(x, y): the water's height there or null; groundY(x, y): the land's or the bed's;
 * wide(x, y): is there such water within the square of 256 m round it? (quick: most roads never come near any)
 */
export class Spans {
  constructor(features, waterY, groundY, wide = () => true) {
    this.list = []; this.cells = new Map();
    for (const f of features) {
      const width = f.kind === 'road' && f.tags.area !== 'yes' && ROAD_WIDTH[f.tags.highway]; if (!width || f.points.length < 2) continue;
      const [x0, y0, x1, y1] = f.bounds; let near = false;
      for (let x = x0; !near && x < x1 + SIDE; x += SIDE) for (let y = y0; !near && y < y1 + SIDE; y += SIDE) near = wide(Math.min(x, x1), Math.min(y, y1));
      if (near) this._cross(f, width, waterY, groundY, wide);
    }
    this._join();
    this.list.forEach((s) => { const [a, b, c, d] = s.bounds; for (let i = Math.floor((a - BESIDE) / CELL); i <= Math.floor((c + BESIDE) / CELL); i++) for (let j = Math.floor((b - BESIDE) / CELL); j <= Math.floor((d + BESIDE) / CELL); j++) { const k = key(i, j), l = this.cells.get(k); if (l) l.push(s); else this.cells.set(k, [s]); } });
  }

  _cross(f, width, waterY, groundY, wide) {
    const p = f.points, far = [0]; for (let k = 1; k < p.length; k++) far.push(far[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]));
    const len = far[far.length - 1]; if (len < 1) return;
    const at = (d) => { let k = 1; while (k < p.length - 1 && far[k] < d) k++; const t = Math.max(0, Math.min(1, (d - far[k - 1]) / (far[k] - far[k - 1] || 1))); return [p[k - 1][0] + (p[k][0] - p[k - 1][0]) * t, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * t, k]; };
    const runs = []; let was = null;
    for (let k = 1; k < p.length; k++) {
      const [ax, ay] = p[k - 1], [bx, by] = p[k], l = far[k] - far[k - 1]; let near = wide(bx, by); for (let d = 0; !near && d < l; d += 128) near = wide(ax + (bx - ax) * d / l, ay + (by - ay) * d / l);
      if (!near) { was = null; continue; }
      const wet = (d) => waterY(ax + (bx - ax) * d / l, ay + (by - ay) * d / l) !== null, n = Math.max(1, Math.ceil(l / STEP)); if (l < 0.01) continue;
      const from = (d) => { const r = runs[runs.length - 1]; if (!r || d - r[1] > GAP) runs.push([d, d]); };
      if (was === null) { was = wet(0); if (was) from(far[k - 1]); }
      for (let i = 1; i <= n; i++) {
        const now = wet(l * i / n);
        if (now !== was) { let lo = l * (i - 1) / n, hi = l * i / n; while (hi - lo > 0.5) { const m = (lo + hi) / 2; if (wet(m) === was) lo = m; else hi = m; } if (now) from(far[k - 1] + hi); else runs[runs.length - 1][1] = far[k - 1] + lo; }
        if (now) runs[runs.length - 1][1] = far[k - 1] + l * i / n;
        was = now;
      }
    }
    if (!runs.length) return;
    const wood = PLANKS.has(f.tags.highway), half = Math.max(wood ? BOARDS : DECK, width + 3.4) / 2;
    for (const [from, to] of runs) {
      if (to - from < LEAST && from > 1 && to < len - 1) continue;   // the road only brushes the shore
      const a = Math.max(0, from - REACH), b = Math.min(len, to + REACH), cuts = new Set([a, b]);
      for (const d of far) if (d > a && d < b) cuts.add(d);
      // where the dashes of the centre line begin and end, or the planks
      if (wood) for (let d = a + 2.5; d < b; d += 2.5) cuts.add(d); else for (let d = a; d < b; d += 13) { cuts.add(d); if (d + 5 < b) cuts.add(d + 5); }
      const ds = [...cuts].sort((x, y) => x - y).filter((d, i, l) => !i || d - l[i - 1] > 0.4 || d === b), st = ds.map((d) => {
        const [x, y, k] = at(d), e = Math.min(p.length - 1, far[k] - d < 0.01 && k < p.length - 1 ? k + 1 : k), u = [p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]], v = [p[e][0] - p[e - 1][0], p[e][1] - p[e - 1][1]];
        const lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1; let mx = u[0] / lu + v[0] / lv, my = u[1] / lu + v[1] / lv; const lm = Math.hypot(mx, my) || 1; mx /= lm; my /= lm;
        const wide = 1 / Math.max(0.7, mx * u[0] / lu + my * u[1] / lu), nx = -my * wide, ny = mx * wide;   // the way across, a little longer at a bend
        const wet = waterY(x, y), sides = [-1, 1].map((s) => [x + nx * half * s, y + ny * half * s]), edge = sides.map((q) => waterY(q[0], q[1])).filter((w) => w !== null), water = wet ?? (edge.length ? Math.max(...edge) : null), ground = groundY(x, y);
        return { x, y, nx, ny, d, water, ground, low: Math.min(ground, ...sides.map((q) => groundY(q[0], q[1]))), top: water === null ? ground + 0.12 : Math.max(water + CLEAR, wet === null ? ground + 0.12 : -Infinity) };
      });
      const need = st.map((s) => s.top);
      for (const s of st) for (let k = 0; k < st.length; k++) s.top = Math.max(s.top, need[k] - RAMP * Math.abs(st[k].d - s.d));
      // the ends lie where the deck has come down to the road
      const down = (s) => s.water === null && s.top - s.ground < 0.3;
      let i0 = 0, i1 = st.length - 1; while (i0 < i1 - 1 && down(st[i0]) && down(st[i0 + 1])) i0++; while (i1 > i0 + 1 && down(st[i1]) && down(st[i1 - 1])) i1--;
      const pts = st.slice(i0, i1 + 1);
      if (!pts.some((q) => q.water !== null)) continue;   // a trickle between two stations
      for (const l of [pts, [...pts].reverse()]) {   // the road ends before the deck is down (it goes on as another): steeper then
        const e = l[0], w = l.find((s) => s.water !== null), far = Math.abs(w.d - e.d), low = Math.max(e.ground + 0.12, w.water + 0.4);
        if (e.water === null && e.top > low + 0.2) for (const s of l) { const d = Math.abs(s.d - e.d); if (d < far) s.top = Math.min(s.top, low + (w.top - low) * d / far); }
      }
      straight(pts);
      const xs = pts.map((s) => s.x), ys = pts.map((s) => s.y);
      this.list.push({ f, from: a, kind: f.tags.highway, width, half, wood, pts, bounds: [Math.min(...xs) - half, Math.min(...ys) - half, Math.max(...xs) + half, Math.max(...ys) + half] });
    }
  }

  // one crossing drawn as two roads: they meet over the water at one height
  _join() {
    const ends = this.list.flatMap((s) => [s.pts[0], s.pts[s.pts.length - 1]].filter((e) => e.water !== null).map((e) => ({ s, e })));
    for (const { s, e } of ends) for (const o of ends) if (o.s !== s && Math.hypot(o.e.x - e.x, o.e.y - e.y) < 1.5 && o.e.top > e.top + 0.05) { e.top = o.e.top; straight(s.pts); }
    // the two sides of a big road overlap, as wide as they are drawn: one height for both, and the later one lies on the other
    const L = this.list, meet = (a, b) => a.bounds[0] < b.bounds[2] && b.bounds[0] < a.bounds[2] && a.bounds[1] < b.bounds[3] && b.bounds[1] < a.bounds[3];
    L.forEach((b, j) => {
      let on = false;
      for (const a of L.slice(0, j)) {
        if (!meet(a, b)) continue;
        for (const [s, o] of [[a, b], [b, a], [a, b]]) for (const q of s.pts) { const h = this._top(o, q.x, q.y, 0); if (h !== null) { on = true; if (h > q.top) q.top = h; } }
      }
      if (on) for (const q of b.pts) q.top += 0.04;
    });
  }

  _near(x, y) { return this.cells.get(key(Math.floor(x / CELL), Math.floor(y / CELL))); }
  // -> the height of span s's deck at (x, y), or null when that is more than `pad` m off it
  _top(s, x, y, pad) {
    let best = Infinity, top = null;
    for (let k = 1, p = s.pts; k < p.length; k++) {
      const a = p[k - 1], b = p[k], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1, t = ((x - a.x) * dx + (y - a.y) * dy) / l;
      if ((k === 1 && t < 0 && t * t * l > pad * pad) || (k === p.length - 1 && t > 1 && (t - 1) * (t - 1) * l > pad * pad)) continue;
      const c = Math.max(0, Math.min(1, t)), off = Math.hypot(x - a.x - dx * c, y - a.y - dy * c);
      if (off <= s.half + pad && off < best) { best = off; top = a.top + (b.top - a.top) * c; }
    }
    return top;
  }

  /** The height of the deck at (x, y), or null where there is none. but: a span not to count. */
  topAt(x, y, but = null) { const l = this._near(x, y); if (!l) return null; let top = null; for (const s of l) if (s !== but) { const h = this._top(s, x, y, 0.2); if (h !== null && (top === null || h > top)) top = h; } return top; }
  /** Is a deck so close that one gets over the water on it, and nowhere beside it? */
  beside(x, y) { const l = this._near(x, y); return !!l && l.some((s) => this._top(s, x, y, BESIDE) !== null); }

  /** What everybody stands on: the land, or the deck over it. field: world/heightfield.js HeightField. */
  footing(field) { return Object.create(field, { renderY: { value: (x, y) => { const h = field.renderY(x, y), top = this.topAt(x, y); return top === null || top < h ? h : top; } } }); }
}
