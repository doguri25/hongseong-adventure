// The 2D's walking-road navigator (app2d/navigation.js), made several times sooner: the same graph, components and
// segments (tests/walkgraph.test.js), with numbers for keys where the 2D uses strings.
import { RoadNavigator, isWalkingRoad } from '#game/navigation.js';
import { Grid } from './grid.js';

export function createNavigator(features) {
  const nav = Object.create(RoadNavigator.prototype), nodes = [], lookup = new Map(), edges = [];
  const index = (p) => {
    const k = Math.round(p[0] * 100 + 1e6) * 1e8 + Math.round(p[1] * 100 + 1e6); let i = lookup.get(k);   // to the centimetre, as the 2D
    if (i === undefined) { lookup.set(k, i = nodes.length); nodes.push({ p, edges: new Map() }); }
    return i;
  };
  for (const f of features) {
    if (!isWalkingRoad(f)) continue;
    let a = f.points.length ? index(f.points[0]) : 0;
    for (let i = 1; i < f.points.length; i++) {
      const b = index(f.points[i]); if (a === b) continue;
      const p = nodes[a].p, q = nodes[b].p, w = Math.hypot(p[0] - q[0], p[1] - q[1]);
      nodes[a].edges.set(b, w); nodes[b].edges.set(a, w); edges.push([a, b]); a = b;
    }
  }
  nav.graph = { nodes, edges };
  const comp = nav.component = new Int32Array(nodes.length).fill(-1), stack = [];
  for (let i = 0, c = 0; i < nodes.length; i++) {
    if (comp[i] >= 0) continue;
    comp[i] = c; stack.push(i);
    while (stack.length) for (const v of nodes[stack.pop()].edges.keys()) if (comp[v] < 0) { comp[v] = c; stack.push(v); }
    c++;
  }
  nav.segments = edges.map(([a, b]) => { const x = nodes[a].p, y = nodes[b].p; return { a, b, bounds: [Math.min(x[0], y[0]), Math.min(x[1], y[1]), Math.max(x[0], y[0]), Math.max(x[1], y[1])] }; });
  nav.index = new Grid(nav.segments, 256);
  // whether route(start, goal, maxAccess) would find a way, without looking for it
  nav.reaches = (start, goal, maxAccess = 300) => { const a = nav.nearest(start); return !!a && !!nav.nearest(goal, comp[a.a], maxAccess); };
  return nav;
}
