// Road clearance index (pure, game frame). Clearance = distance to the nearest drivable road edge (centreline minus half width).
// The widths are the real ones (m) made roomier: the explorer is 24 m tall and a car 39 m long, so that at its real 7 m a
// village street was half as wide as the car. Small streets grow about twofold, big roads half as much again.
const REAL = {
  motorway: 24, trunk: 20, primary: 16, secondary: 13, tertiary: 10,
  motorway_link: 9, trunk_link: 9, primary_link: 8, secondary_link: 8, tertiary_link: 7,
  unclassified: 7, residential: 7, living_street: 6, service: 4.5, pedestrian: 6, construction: 6,
  track: 3.2, path: 2, footway: 2.2, cycleway: 2.4, steps: 2,
};
const SKIP = new Set(['track', 'path', 'footway', 'cycleway', 'steps']);
export const ROAD_WIDTH = Object.fromEntries(Object.entries(REAL).map(([k, w]) => [k, Math.round((SKIP.has(k) ? w * 1.5 + 1.5 : w * 1.35 + 4.5) * 10) / 10]));

// all: also the farm lanes and footpaths, the streams and the railway, as wide as the ground shows them
const LINES = { river: 20, canal: 10, stream: 10, drain: 7.5, ditch: 7.5, rail: 7 };
export function roadClearance(features, { all = false } = {}) {
  const C = 60, grid = new Map(), key = (i, j) => i * 100000 + j, seg = [];   // seg: x, y, x, y, half the width; grid: cell -> where in seg its stretches begin
  for (const f of features) {
    const road = f.kind === 'road';
    if (!road && !all) continue;
    const hw = road ? ROAD_WIDTH[f.tags.highway] : LINES[f.tags.waterway] || LINES[f.tags.railway];
    if (!hw || (!all && SKIP.has(f.tags.highway))) continue;
    const p = f.points;
    for (let k = 1; k < p.length; k++) {
      const a = p[k - 1], b = p[k], at = seg.length;
      seg.push(a[0], a[1], b[0], b[1], hw / 2);
      const i0 = Math.floor(Math.min(a[0], b[0]) / C), i1 = Math.floor(Math.max(a[0], b[0]) / C);
      const j0 = Math.floor(Math.min(a[1], b[1]) / C), j1 = Math.floor(Math.max(a[1], b[1]) / C);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const kk = key(i, j), l = grid.get(kk);
        if (l) l.push(at); else grid.set(kk, [at]);
      }
    }
  }
  // the stretches in a cell and the eight round it, each once. Whoever asks goes over the land spot by spot, so the last
  // few cells asked about are kept
  const KEPT = 256, keys = new Float64Array(KEPT).fill(NaN), kept = new Array(KEPT);
  const around = (i, j) => {
    const k = key(i, j), slot = (i * 31 + j) & (KEPT - 1);
    if (keys[slot] === k) return kept[slot];
    const out = new Set();
    for (let ii = i - 1; ii <= i + 1; ii++) for (let jj = j - 1; jj <= j + 1; jj++) { const l = grid.get(key(ii, jj)); if (l) for (const at of l) out.add(at); }
    keys[slot] = k;
    return kept[slot] = [...out];
  };
  return {
    clearance(x, y) {
      let best = 1e9;
      for (const at of around(Math.floor(x / C), Math.floor(y / C))) {
        const ax = seg[at], ay = seg[at + 1], dx = seg[at + 2] - ax, dy = seg[at + 3] - ay, l = dx * dx + dy * dy;
        const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0, ex = x - ax - dx * t, ey = y - ay - dy * t;
        const d = Math.sqrt(ex * ex + ey * ey) - seg[at + 4]; if (d < best) best = d;
      }
      return best;
    },
  };
}

// Where a road's painted marks go (pure, game frame): the lines stop short of every junction, so that none cross in the
// middle of it, and the bigger streets have a crosswalk there. features: decoded; a marked road gets `marks`:
//   lines: [[[x, y], ...], ...]      the pieces of its centre line between the junctions
//   cross: [[x, y, ux, uy], ...]     crosswalks: the middle, and the way the road runs
const MARKED = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential']), CROSSED = new Set(['primary', 'secondary', 'tertiary']);
const JOINS = new Set([...MARKED, 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'living_street']);
export const CROSSWALK = 6;   // m along the road
export function roadMarks(features) {
  const nodes = new Map(), key = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`, roads = features.filter((f) => f.kind === 'road' && JOINS.has(f.tags.highway) && f.tags.area !== 'yes');
  const leg = (f, i, k) => {   // out of point i toward point k
    const a = f.points[i], b = f.points[k], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 0.01) return;
    const at = key(a); if (!nodes.has(at)) nodes.set(at, []);
    nodes.get(at).push({ f, i, k, ux: (b[0] - a[0]) / d, uy: (b[1] - a[1]) / d, hw: ROAD_WIDTH[f.tags.highway] / 2 });
  };
  for (const f of roads) for (let i = 0; i < f.points.length; i++) { if (i) leg(f, i, i - 1); if (i < f.points.length - 1) leg(f, i, i + 1); }
  // how far out of the junction at point i the way toward point k is still inside the roads that cross it
  const inside = (f, i, k) => {
    const legs = nodes.get(key(f.points[i])); if (!legs || legs.length < 3) return 0;
    const me = legs.find((l) => l.f === f && l.i === i && l.k === k); if (!me) return 0;
    let r = 0;
    for (const o of legs) {
      const dot = me.ux * o.ux + me.uy * o.uy; if (o === me || dot < -0.75) continue;   // the road going on ahead is no crossing
      const sin = Math.max(0.2, Math.abs(me.ux * o.uy - me.uy * o.ux));
      r = Math.max(r, Math.min(2.2 * (o.hw + me.hw), (o.hw + me.hw * Math.abs(dot)) / sin));
    }
    return r + 2.5;
  };
  for (const f of roads) {
    if (!MARKED.has(f.tags.highway)) continue;
    const p = f.points, s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const at = (d) => { let i = 1; while (i < p.length - 1 && s[i] < d) i++; const t = (d - s[i - 1]) / Math.max(1e-6, s[i] - s[i - 1]); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t, i]; };
    const marks = { lines: [], cross: [] }; let from = 0, out = inside(f, 0, 1);
    for (let i = 1; i < p.length; i++) {
      const back = inside(f, i, i - 1); if (!back && i < p.length - 1) continue;
      const crossed = CROSSED.has(f.tags.highway), room = s[i] - s[from] - out - back;   // of the stretch between two junctions
      let a = s[from] + out, b = s[i] - back;
      if (crossed && room > CROSSWALK * 2 + 24) for (const [end, sign] of [[out, 1], [back, -1]]) if (end) {
        const d = sign > 0 ? a + CROSSWALK / 2 : b - CROSSWALK / 2, q = at(d), u = [p[q[2]][0] - p[q[2] - 1][0], p[q[2]][1] - p[q[2] - 1][1]], n = Math.hypot(...u) || 1;
        marks.cross.push([q[0], q[1], u[0] / n, u[1] / n]);
        if (sign > 0) a += CROSSWALK + 4; else b -= CROSSWALK + 4;
      }
      if (b - a > 8) { const A = at(a), B = at(b); marks.lines.push([[A[0], A[1]], ...p.slice(A[2], B[2]), [B[0], B[1]]]); }
      from = i; out = i < p.length - 1 ? inside(f, i, i + 1) : 0;
    }
    f.marks = marks;
  }
  return features;
}
