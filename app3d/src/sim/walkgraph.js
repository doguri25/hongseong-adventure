// The 2D's walking-road navigator (app2d/navigation.js), made several times sooner and in a third of the memory: the same
// graph, components and segments (tests/walkgraph.test.js), with typed arrays for what the 2D keeps in Maps and strings.
import { RoadNavigator, isWalkingRoad } from '#game/navigation.js';
import { Grid } from './grid.js';
import { PointIds } from './points.js';

export function createNavigator(features) {
  const roads = features.filter(isWalkingRoad), most = roads.reduce((n, f) => n + f.points.length, 0);
  const nav = Object.create(RoadNavigator.prototype), ids = new PointIds(most, 100), spots = [];   // to the centimetre, as the 2D
  const A = new Int32Array(most), B = new Int32Array(most), W = new Float64Array(most); let count = 0;   // every stretch of road: from, to, metres
  const index = (p) => { const i = ids.of(p); if (i === spots.length) spots.push(p); return i; };
  for (const f of roads) {
    let a = f.points.length ? index(f.points[0]) : 0;
    for (let i = 1; i < f.points.length; i++) {
      const b = index(f.points[i]); if (a === b) continue;
      const p = spots[a], q = spots[b];
      A[count] = a; B[count] = b; W[count++] = Math.hypot(p[0] - q[0], p[1] - q[1]); a = b;
    }
  }
  // the stretches at each node, in the order they were met: those of node i are list[from[i] .. from[i + 1]]
  const n = spots.length, from = new Int32Array(n + 1), at = new Int32Array(n), list = new Int32Array(count * 2);
  for (let k = 0; k < count; k++) { from[A[k] + 1]++; from[B[k] + 1]++; }
  for (let i = 0; i < n; i++) { from[i + 1] += from[i]; at[i] = from[i]; }
  for (let k = 0; k < count; k++) { list[at[A[k]]++] = k; list[at[B[k]]++] = k; }

  // a node's `edges` (neighbour -> metres) is a Map as in the 2D, made when a route first comes by: most never are
  class Node {
    constructor(i) { this.i = i; this.p = spots[i]; this.met = null; }
    get edges() {
      if (!this.met) { const m = this.met = new Map(), { i } = this; for (let j = from[i]; j < from[i + 1]; j++) { const k = list[j]; m.set(A[k] === i ? B[k] : A[k], W[k]); } }
      return this.met;
    }
  }
  nav.graph = { nodes: spots.map((p, i) => new Node(i)), get edges() { return Array.from({ length: count }, (_, k) => [A[k], B[k]]); } };

  const comp = nav.component = new Int32Array(n).fill(-1), stack = new Int32Array(n);
  for (let i = 0, c = 0; i < n; i++) {
    if (comp[i] >= 0) continue;
    let top = 0; comp[i] = c; stack[top++] = i;
    while (top) { const u = stack[--top]; for (let j = from[u]; j < from[u + 1]; j++) { const k = list[j], v = A[k] === u ? B[k] : A[k]; if (comp[v] < 0) { comp[v] = c; stack[top++] = v; } } }
    c++;
  }
  nav.segments = [];
  for (let k = 0; k < count; k++) { const x = spots[A[k]], y = spots[B[k]]; nav.segments.push({ a: A[k], b: B[k], bounds: [Math.min(x[0], y[0]), Math.min(x[1], y[1]), Math.max(x[0], y[0]), Math.max(x[1], y[1])] }); }
  nav.index = new Grid(nav.segments, 256);
  // The 2D's search (core.js findRoute), step for step, over the lists above: no Map is made and no node of the county is
  // touched that the search does not come by, so a press on 길 안내 no longer holds a frame up.
  const cost = new Float64Array(n), prev = new Int32Array(n), mark = new Int32Array(n), done = new Int32Array(n); let run = 0, size = 0, F = new Float64Array(1024), U = new Int32Array(1024);
  const push = (u, f) => {
    if (size === F.length) { const f2 = new Float64Array(size * 2), u2 = new Int32Array(size * 2); f2.set(F); u2.set(U); F = f2; U = u2; }
    let i = size++; while (i) { const j = (i - 1) >> 1; if (F[j] <= f) break; F[i] = F[j]; U[i] = U[j]; i = j; } F[i] = f; U[i] = u;
  };
  const drop = () => {   // takes the head away
    const f = F[--size], u = U[size]; if (!size) return;
    let i = 0; for (;;) { let j = i * 2 + 1; if (j >= size) break; if (j + 1 < size && F[j + 1] < F[j]) j++; if (F[j] >= f) break; F[i] = F[j]; U[i] = U[j]; i = j; } F[i] = f; U[i] = u;
  };
  const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  // The two carriageways of a big road, two lines of the map drawn as one road, are one road to a route as well: `list`
  // (sim/roadgraph.js across) says where one gets from one line to the other, dry(p, q) whether no water lies between.
  // Only routes know of these ways over: the graph, what is nearest and the components stay the 2D's.
  let head = null, next, to, state, dryWay;   // the ways over from node u: head[u], next[..] ..., to where; state: 0 not looked at, 1 dry, 2 wet
  nav.join = (list, dry = () => true) => {
    const most = list.length * 4; let k = 0; head = new Int32Array(n).fill(-1); next = new Int32Array(most); to = new Int32Array(most); state = new Uint8Array(most); dryWay = dry;
    const way = (u, v) => { to[k] = v; next[k] = head[u]; head[u] = k++; };
    for (const [p, ...ends] of list) { const u = ids.get(p); if (u >= 0) for (const q of ends) { const v = ids.get(q); if (v >= 0 && v !== u && comp[u] === comp[v]) { way(u, v); way(v, u); } } }
  };
  function find(a, b) {
    if ((a.a === b.a && a.b === b.b) || (a.a === b.b && a.b === b.a)) return [a.p, b.p];
    run++; size = 0; let dest = -1, best = Infinity; const goal = b.p;
    for (const i of [a.a, a.b]) { mark[i] = run; prev[i] = -1; cost[i] = far(a.p, spots[i]); push(i, cost[i] + far(spots[i], goal)); }
    while (size) {
      const u = U[0], f = F[0]; drop(); if (f >= best) break; if (done[u] === run) continue; done[u] = run; const g = cost[u];
      if (u === b.a || u === b.b) { const c = g + far(spots[u], goal); if (c < best) { best = c; dest = u; } }
      for (let j = from[u]; j < from[u + 1]; j++) { const k = list[j], v = A[k] === u ? B[k] : A[k], d = g + W[k]; if (mark[v] !== run || d < cost[v]) { mark[v] = run; cost[v] = d; prev[v] = u; push(v, d + far(spots[v], goal)); } }
      if (head) for (let k = head[u]; k >= 0; k = next[k]) {
        const v = to[k], d = g + far(spots[u], spots[v]); if (mark[v] === run && d >= cost[v]) continue;
        if (!state[k]) state[k] = dryWay(spots[u], spots[v]) ? 1 : 2;
        if (state[k] === 1) { mark[v] = run; cost[v] = d; prev[v] = u; push(v, d + far(spots[v], goal)); }
      }
    }
    if (dest < 0) return null;
    const path = [goal]; for (let u = dest; u !== -1; u = prev[u]) path.push(spots[u]); path.push(a.p); return path.reverse();
  }
  nav.route = (start, goal, maxAccess = 300) => {
    const a = nav.nearest(start), b = a && nav.nearest(goal, comp[a.a], maxAccess), points = b && find(a, b);
    return points ? { points: points.filter((p, i) => i === 0 || far(p, points[i - 1]) > 0.01), access: b.p, gap: b.d } : null;
  };
  // whether route(start, goal, maxAccess) would find a way, without looking for it
  nav.reaches = (start, goal, maxAccess = 300) => { const a = nav.nearest(start); return !!a && !!nav.nearest(goal, comp[a.a], maxAccess); };
  return nav;
}
