// Road graph for the car (pure, game frame: x east, y south, metres).
// Ways are split at shared vertices into edges; edges carry cumulative lengths. Which way the traffic runs does not matter
// (owner, 2026-12-23): the two carriageways of a big road, two lines of the map a few metres apart that are drawn as one
// wide road, are one road to the car too. `abreast` finds the other line, `crossings` leads each side road over to it.
import { ROAD_WIDTH } from './roads.js';
import { PointIds } from './points.js';

const SKIP = new Set(['path', 'footway', 'cycleway', 'steps', 'pedestrian']);
const LONE = 1000;   // m of road
const BIG = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);   // roads that come as two lines
const FAST = new Set(['motorway', 'trunk']);   // nobody walks there
const WIDEST = Math.max(...Object.values(ROAD_WIDTH)) / 2;
const TURN = 250;   // m: what turning the car round counts for
const DETOUR = 60, NODE = 8, EVERY = 100;   // m: a side road with a shorter way to the other line needs no crossing; a junction this near is used for one
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function buildRoadGraph(features) {
  const ways = features.filter(f => f.kind === 'road' && ROAD_WIDTH[f.tags.highway] && !SKIP.has(f.tags.highway) && f.points.length > 1);
  const most = ways.reduce((n, f) => n + f.points.length, 0), ids = new PointIds(most, 2), key = p => ids.of(p);   // points within half a metre are one
  const uses = new Int32Array(most);   // by key: more than 1 where ways meet or end
  for (const f of ways) for (let i = 0, last = f.points.length - 1; i <= last; i++) uses[key(f.points[i])] += i === 0 || i === last ? 2 : 1;
  const edges = [], nodes = new Map();
  const node = p => { const k = key(p); if (!nodes.has(k)) nodes.set(k, { key: k, x: p[0], y: p[1], links: [] }); return nodes.get(k); };
  for (const f of ways) {
    let start = 0;
    for (let i = 1; i < f.points.length; i++) {
      if (i !== f.points.length - 1 && !(uses[key(f.points[i])] > 1)) continue;
      const pts = f.points.slice(start, i + 1), L = [0];
      for (let k = 1; k < pts.length; k++) L.push(L[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
      if (L.at(-1) > 0.5) {
        const a = node(pts[0]), b = node(pts.at(-1));
        const e = { id: edges.length, pts, L, len: L.at(-1), hw: f.tags.highway, half: ROAD_WIDTH[f.tags.highway] / 2, big: BIG.has(f.tags.highway), a, b };
        edges.push(e); a.links.push({ e, end: 0 }); b.links.push({ e, end: 1 });
      }
      start = i;
    }
  }
  const lone = new Set(), C = 60, grid = new Map(),   // cell -> [edge, its stretch, edge, its stretch, ...]
    gk = (i, j) => i * 100000 + j;
  for (const e of edges) for (let k = 1; k < e.pts.length; k++) {
    const a = e.pts[k - 1], b = e.pts[k];
    for (let i = Math.floor(Math.min(a[0], b[0]) / C); i <= Math.floor(Math.max(a[0], b[0]) / C); i++)
      for (let j = Math.floor(Math.min(a[1], b[1]) / C); j <= Math.floor(Math.max(a[1], b[1]) / C); j++) {
        const q = gk(i, j), l = grid.get(q); if (l) l.push(e.id, k); else grid.set(q, [e.id, k]);
      }
  }
  function at(e, s) {
    s = clamp(s, 0, e.len); let lo = 0, hi = e.L.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (e.L[m] <= s) lo = m; else hi = m; }
    const a = e.pts[lo], b = e.pts[hi], t = (s - e.L[lo]) / ((e.L[hi] - e.L[lo]) || 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  // travel direction, smoothed over a few metres so corners turn gently
  function tangent(e, s, dir) {
    const w = Math.min(10, e.len / 2), p = at(e, s - w), q = at(e, s + w);
    const dx = (q[0] - p[0]) * dir, dy = (q[1] - p[1]) * dir, l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  }
  function departure(l) {
    const w = Math.min(18, l.e.len), p = at(l.e, l.end === 0 ? 0 : l.e.len), q = at(l.e, l.end === 0 ? w : l.e.len - w);
    const dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1;
    return [dx / n, dy / n];
  }
  // A point `s` along an edge as it is in the map, on the piece of it that a car runs on (crossings cuts some in two).
  const place = (e, s) => { if (!e.pieces) return { edge: e, s }; let i = e.pieces.length - 1; while (i && e.pieces[i].from > s) i--; return { edge: e.pieces[i].e, s: clamp(s - e.pieces[i].from, 0, e.pieces[i].e.len) }; };
  // The nearest other road that runs beside (x, y) along t = [tx, ty], so close that the two are drawn as one (half: half
  // the width of the road at x, y). side: 1 only to the right of t, -1 to the left. -> {e, k, s, q, off: m to the right} | null
  function abreast(x, y, t, half, own, side = 0, big = false) {
    const R = half + WIDEST; let best = null;
    for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) for (let j = Math.floor((y - R) / C); j <= Math.floor((y + R) / C); j++) {
      const cell = grid.get(gk(i, j)); if (!cell) continue;
      for (let m = 0; m < cell.length; m += 2) {
        const e = edges[cell[m]], k = cell[m + 1]; if (e === own || (big && !e.big) || lone.has(e)) continue;
        const a = e.pts[k - 1], b = e.pts[k], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
        if (!l || Math.abs(dx * t[0] + dy * t[1]) < 0.9 * l) continue;
        const u = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (l * l), 0, 1), q = [a[0] + dx * u, a[1] + dy * u], ex = q[0] - x, ey = q[1] - y;
        const off = -ex * t[1] + ey * t[0], d = Math.abs(off);
        if (d < 1 || d > half + e.half || off * side < 0 || Math.abs(ex * t[0] + ey * t[1]) > 2 + d * 0.35 || (best && d >= Math.abs(best.off))) continue;
        best = { e, k, s: e.L[k - 1] + (e.L[k] - e.L[k - 1]) * u, q, off };
      }
    }
    return best;
  }
  /** The other line of the road at `s` on `edge`, seen in the direction `dir` (side as in abreast): {edge, s, off} | null. */
  function beside(edge, s, dir, side) {
    const p = at(edge, s), o = abreast(p[0], p[1], tangent(edge, s, dir), edge.half, edge.whole || edge, side);
    return o && { ...place(o.e, o.s), off: o.off };
  }
  // is there a way of at most DETOUR m from node n to the point s on e?
  function near(n, e, s) {
    const list = [[n, 0]];
    for (let i = 0; i < list.length; i++) {
      const [u, g] = list[i]; if ((u === e.a && g + s <= DETOUR) || (u === e.b && g + e.len - s <= DETOUR)) return true;
      for (const l of u.links) { const v = l.end === 0 ? l.e.b : l.e.a, d = g + l.e.len, was = d <= DETOUR && list.find((o) => o[0] === v); if (d <= DETOUR && (!was || d < was[1])) list.push([v, d]); }
    }
    return false;
  }
  // Where a side road meets one line of a big road and there is no way over to the other near by, there is one now: the
  // car can turn in from either side. The map's edges stay as they are (`edges`, what is drawn); the cut line's nodes lead
  // on to its pieces.
  function crossings() {
    const cuts = new Map(); let id = edges.length;
    const edge = (pts, like, a, b) => { const L = [0]; for (let k = 1; k < pts.length; k++) L.push(L[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])); return { ...like, id: id++, pts, L, len: L.at(-1), a, b }; };
    for (const n of nodes.values()) {
      if (n.links.length < 3 || n.links.reduce((m, l) => m + l.e.big, 0) < 2) continue;
      const legs = n.links.map((l) => ({ e: l.e, d: departure(l) })), dot = (g, h) => g.d[0] * h.d[0] + g.d[1] * h.d[1];
      const line = legs.find((g) => g.e.big && legs.some((h) => h !== g && h.e.big && dot(g, h) < -0.8));
      if (!line || legs.every((g) => Math.abs(dot(g, line)) >= 0.85)) continue;
      const o = abreast(n.x, n.y, line.d, line.e.half, line.e, 0, true); if (!o || Math.abs(o.off) < 2 || n.links.some((l) => l.e === o.e) || near(n, o.e, o.s)) continue;
      const list = cuts.get(o.e) || cuts.set(o.e, []).get(o.e);
      let m = o.s < NODE ? o.e.a : o.e.len - o.s < NODE ? o.e.b : list.find((c) => Math.abs(c.s - o.s) < NODE)?.n;
      if (!m) list.push({ s: o.s, k: o.k, p: o.q, n: m = { key: -id - 1, x: o.q[0], y: o.q[1], links: [] } });
      const over = edge([[n.x, n.y], [m.x, m.y]], { hw: line.e.hw, half: 4.5, over: true }, n, m); n.links.push({ e: over, end: 0 }); m.links.push({ e: over, end: 1 });
    }
    for (const [e, list] of cuts) if (list.length) {
      const first = e.a.links.find((l) => l.e === e && l.end === 0), last = e.b.links.find((l) => l.e === e && l.end === 1), end = { s: e.len, k: e.pts.length - 1, n: e.b, p: e.pts.at(-1) };
      let a = { s: 0, k: 1, n: e.a, p: e.pts[0] }; e.pieces = [];
      for (const b of [...list.sort((x, y) => x.s - y.s), end]) {   // from cut a to cut b, k: the first point of the edge after the cut
        const piece = edge([a.p, ...e.pts.slice(a.k, b.k), b.p], { hw: e.hw, half: e.half, whole: e }, a.n, b.n);
        if (e.pieces.length) a.n.links.push({ e: piece, end: 0 }); else first.e = piece;
        if (b === end) last.e = piece; else b.n.links.push({ e: piece, end: 1 });
        e.pieces.push({ from: a.s, e: piece }); a = b;
      }
    }
  }
  // part: only on roads joined to this one (an edge's a.part)
  function nearest(x, y, maxR = 200, part) {
    const i0 = Math.floor(x / C), j0 = Math.floor(y / C); let best = null;
    for (let ring = 0; ring * C <= maxR + C; ring++) {
      for (let i = i0 - ring; i <= i0 + ring; i++) for (let j = j0 - ring; j <= j0 + ring; j++) {
        if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== ring) continue;
        const cell = grid.get(gk(i, j)); if (!cell) continue;
        for (let m = 0; m < cell.length; m += 2) {
          const e = edges[cell[m]], k = cell[m + 1]; if (lone.has(e) || (part !== undefined && e.a.part !== part)) continue;
          const a = e.pts[k - 1], b = e.pts[k], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
          const t = l ? clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l, 0, 1) : 0;
          const d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
          if (!best || d < best.d) best = { edge: e, s: e.L[k - 1] + (e.L[k] - e.L[k - 1]) * t, d };
        }
      }
      if (best && best.d < ring * C) break;
    }
    return best && best.d <= maxR ? { ...place(best.edge, best.s), d: best.d } : null;
  }
  // A* over junctions from the node ahead (and, with a penalty, the node behind) to the edge nearest the goal.
  // state = {edge, s, dir}; goal = nearest() result.
  function route(state, goal, tx, ty) {
    const se = state.edge;
    const starts = [
      { n: state.dir > 0 ? se.b : se.a, cost: state.dir > 0 ? se.len - state.s : state.s, turn: false },
      { n: state.dir > 0 ? se.a : se.b, cost: (state.dir > 0 ? state.s : se.len - state.s) + TURN, turn: true },
    ];
    if (se === goal.edge) { const ahead = state.dir > 0 ? goal.s >= state.s : goal.s <= state.s; return { turn: !ahead, edges: [], cost: Math.abs(goal.s - state.s) + (ahead ? 0 : TURN) }; }
    const h = n => Math.hypot(n.x - tx, n.y - ty), best = new Map(), open = [];
    for (const s of starts) { best.set(s.n.key, { g: s.cost, prev: null, via: null, turn: s.turn }); open.push({ n: s.n, f: s.cost + h(s.n) }); }
    let found = null, guard = 0;
    while (open.length && guard++ < 20000) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
      const { n } = open.splice(bi, 1)[0], cur = best.get(n.key);
      if (n === goal.edge.a || n === goal.edge.b) {
        const total = cur.g + (n === goal.edge.a ? goal.s : goal.edge.len - goal.s);
        if (!found || total < found.total) found = { n, total };
        if (open.every(o => o.f >= found.total)) break;
        continue;
      }
      for (const l of n.links) {
        if (l.e === se && cur.prev === null) continue;
        const m = l.end === 0 ? l.e.b : l.e.a;
        const g = cur.g + l.e.len, old = best.get(m.key);
        if (!old || g < old.g) { best.set(m.key, { g, prev: n, via: l.e, turn: cur.turn }); open.push({ n: m, f: g + h(m) }); }
      }
    }
    if (!found) return null;
    const list = []; let k = found.n.key;
    while (best.get(k).prev) { const b = best.get(k); list.unshift(b.via.id); k = b.prev.key; }
    list.push(goal.edge.id);
    return { turn: best.get(found.n.key).turn, edges: list, cost: found.total };
  }
  /** The way of a car (state as in route) to the road nearest (x, y), whichever of its two lines is sooner reached: {goal, turn, edges} | null. */
  function trip(state, x, y, maxR) {
    const part = state.edge.a.part, goal = nearest(x, y, maxR, part), plan = goal && route(state, goal, x, y), o = plan && beside(goal.edge, goal.s, 1);
    const other = o && o.edge.a.part === part && route(state, o, x, y);
    return other && other.cost < plan.cost ? { goal: o, ...other } : plan && { goal, ...plan };
  }
  /** Where one gets from one line of a big road to the other, for the walking graph: [[a point of the one, the two of the other that it lies between], ...]. */
  function across() {
    const out = [];
    for (const e of edges) if (e.big && !FAST.has(e.hw)) for (let k = 0, last = -EVERY; k < e.pts.length; k++) {
      if (k < e.pts.length - 1 && k > 0 && e.L[k] - last < EVERY) continue;
      last = e.L[k];
      const p = e.pts[k], o = abreast(p[0], p[1], tangent(e, e.L[k], 1), e.half, e, 0, true); if (o) out.push([p, o.e.pts[o.k - 1], o.e.pts[o.k]]);
    }
    return out;
  }
  crossings();
  // The roads fall into pieces. A small one (a station's own loop, a yard) is a trap for a car: it is drawn and lit, but
  // no car is put on it or sent to it.
  const pieces = [];
  for (const n of nodes.values()) {
    if (n.part !== undefined) continue;
    const stack = [n], part = []; let m = 0; n.part = n.key;
    while (stack.length) for (const l of stack.pop().links) { if (l.end === 0) { part.push(l.e); m += l.e.len; } const o = l.end === 0 ? l.e.b : l.e.a; if (o.part === undefined) { o.part = n.key; stack.push(o); } }
    pieces.push({ m, part });
  }
  pieces.sort((a, b) => b.m - a.m).slice(1).forEach(({ m, part }) => { if (m < LONE) for (const e of part) lone.add(e.whole || e); });
  return { edges, nodes, at, tangent, departure, nearest, route, trip, beside, across };
}
