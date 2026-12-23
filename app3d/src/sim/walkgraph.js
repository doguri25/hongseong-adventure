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
  // whether route(start, goal, maxAccess) would find a way, without looking for it
  nav.reaches = (start, goal, maxAccess = 300) => { const a = nav.nearest(start); return !!a && !!nav.nearest(goal, comp[a.a], maxAccess); };
  return nav;
}
