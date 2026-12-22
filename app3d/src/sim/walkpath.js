// A way on foot across open ground, round the buildings and the water (pure, game frame). Roads do not matter here: a tap
// a few hundred metres off is walked straight to, and a long trip along the roads uses this for its two ends.
const CELL = 8, MARGIN = 200, MAX_CELLS = 6000, HASTE = 1.25;   // HASTE > 1: straight for the goal, a little less than the shortest way
const SHORE = 2, END = 12;            // m to stay off the water's edge, except this near the two ends of the way
const LAND = 360;                    // m to look for a shore round a goal out in the water
const PAD = 4.9;                     // just under the walker's 5 m radius, so that one standing against a wall is on free ground
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Is p on dry land, SHORE m off the water? One of the ends of the way may lie right on the shore.
function dry(s, p, ends) {
  if (s.water.blocked(p)) return false;
  if (ends.some((e) => dist(e, p) < END)) return true;
  return !s.water.blocked([p[0] - SHORE, p[1]]) && !s.water.blocked([p[0] + SHORE, p[1]]) && !s.water.blocked([p[0], p[1] - SHORE]) && !s.water.blocked([p[0], p[1] + SHORE]);
}

/** Can one walk straight from a to b? s: {collider, water} (sim/collider.js, #game/water.js); ends: of the whole way. */
export function clearLine(s, a, b, ends = [a, b]) {
  for (let k = 1, n = Math.ceil(dist(a, b) / 1.25); k <= n; k++) {
    const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n];
    if ((k % 2 === 0 || k === n) && s.collider.blocked(p[0], p[1], PAD) || (k % 4 ? s.water.blocked(p) : !dry(s, p, ends))) return false;
  }
  return true;
}

/**
 * A road way (points) with the stretches that run through a building led round it. A stretch with no way round stays as
 * it is: the road is there.
 */
export function roundBuildings(s, pts) {
  const OFF = 30, out = [pts[0]];   // OFF: m before and after the building where the way leaves and rejoins the road
  for (let i = 1; i < pts.length; i++) {
    let a = out.at(-1), b = pts[i], d = dist(a, b), d0 = -1, d1 = 0;
    const on = (m) => [a[0] + (b[0] - a[0]) * m / d, a[1] + (b[1] - a[1]) * m / d];
    for (let k = 0, n = Math.ceil(d / 4) || 1; d && k <= n; k++) { const q = on(d * k / n); if (s.collider.blocked(q[0], q[1], 1)) { if (d0 < 0) d0 = d * k / n; d1 = d * k / n; } }
    if (d0 < 0) { out.push(b); continue; }
    const from = d0 > OFF ? on(d0 - OFF) : a, rest = d - d1 > OFF;
    let j = i, to = rest ? on(d1 + OFF) : b;
    while (!rest && j < pts.length - 1 && s.collider.blocked(to[0], to[1], PAD)) to = pts[++j];
    const way = dist(from, to) < 900 ? walkPath(s, from, to) : null;
    if (from !== a) out.push(from);
    if (way) { out.push(...way); if (rest) out.push(b); i = j; } else out.push(b);
  }
  return out;
}

/** The nearest spot one can stand on: outside a building's wall, on the shore for a point in the water; or null. */
export function standable(s, p) {
  let q = [p[0], p[1]];
  if (s.water.blocked(q)) { q = s.water.nearestLand?.(q, LAND); if (!q) return null; }
  const r = s.collider.resolve(q[0], q[1], PAD + 0.1);
  return s.water.blocked([r.x, r.y]) ? null : [r.x, r.y];
}

const AHEAD = [1 / 6, 1 / 3, 1 / 2, 2 / 3, 5 / 6];
// The 8 m squares counted from `from`, inside a box: which are free to stand on, and whether water lies between two of them.
function squares(s, from, box, ends) {
  const at = (i, j) => [from[0] + i * CELL, from[1] + j * CELL], key = (i, j) => (i + 2048) * 4096 + j + 2048;
  const free = new Map(), wets = new Map();   // the water's outline is long: each cell is looked up once, and the edge only beside a wet one
  const wet = (i, j) => { const k = key(i, j); let v = wets.get(k); if (v === undefined) wets.set(k, v = s.water.blocked(at(i, j))); return v; };
  const ok = (i, j) => {
    const k = key(i, j); let v = free.get(k);
    if (v === undefined) {
      const p = at(i, j);
      v = p[0] >= box[0] && p[1] >= box[1] && p[0] <= box[2] && p[1] <= box[3] && !wet(i, j) && !s.collider.blocked(p[0], p[1], PAD);
      if (v && (wet(i - 1, j) || wet(i + 1, j) || wet(i, j - 1) || wet(i, j + 1))) v = dry(s, p, ends);
      free.set(k, v);
    }
    return v;
  };
  // a stream may run between two dry cells: look at the way from one to the next
  const over = (i, j, di, dj) => { const a = at(i, j); return !!s.water.streamy?.(a) && AHEAD.some((t) => s.water.blocked([a[0] + di * CELL * t, a[1] + dj * CELL * t])); };
  const step = (i, j, di, dj) => ok(i + di, j + dj) && (!di || !dj || (ok(i + di, j) && ok(i, j + dj))) && !over(i, j, di, dj);
  return { at, key, step };
}

/** Everywhere one can walk to from `from` without going more than R m away: (point) -> true when a spot beside it is. */
export function reachFrom(s, from, R) {
  const { key, step } = squares(s, from, [from[0] - R, from[1] - R, from[0] + R, from[1] + R], [from, from]), seen = new Set([key(0, 0)]), list = [[0, 0]];
  for (let n = 0; n < list.length && n < MAX_CELLS; n++) { const [i, j] = list[n]; for (const [di, dj] of STEPS) { const k = key(i + di, j + dj); if (!seen.has(k) && step(i, j, di, dj)) { seen.add(k); list.push([i + di, j + dj]); } } }
  return (p) => { const i = Math.round((p[0] - from[0]) / CELL), j = Math.round((p[1] - from[1]) / CELL); return seen.has(key(i, j)); };
}

/**
 * walkPath(s, from, to) -> the points to walk through after `from`, the last one `to` (or the spot beside it, when `to`
 * lies in a building or in the water); null when there is no way within `margin` m round the two. A* over 8 m cells, then the
 * corners that a straight walk can leave out go.
 */
export function walkPath(s, from, to, margin = MARGIN) {
  const goal = standable(s, to);
  if (!goal) return null;
  const ends = [from, goal];
  if (clearLine(s, from, goal)) return [goal];
  const box = [Math.min(from[0], goal[0]) - margin, Math.min(from[1], goal[1]) - margin, Math.max(from[0], goal[0]) + margin, Math.max(from[1], goal[1]) + margin];
  const { at, key, step } = squares(s, from, box, ends), open = [], best = new Map();
  const push = (n) => { let i = open.length; open.push(n); while (i) { const j = (i - 1) >> 1; if (open[j].f <= n.f) break; open[i] = open[j]; i = j; } open[i] = n; };
  const pop = () => {
    const head = open[0], n = open.pop();
    if (open.length) { let i = 0; for (;;) { let j = 2 * i + 1; if (j >= open.length) break; if (j + 1 < open.length && open[j + 1].f < open[j].f) j++; if (open[j].f >= n.f) break; open[i] = open[j]; i = j; } open[i] = n; }
    return head;
  };
  const start = { i: 0, j: 0, g: 0, f: HASTE * dist(from, goal), prev: null };
  push(start); best.set(key(0, 0), 0);
  let end = null;
  for (let n = 0; open.length && n < MAX_CELLS; n++) {
    const c = pop();
    if (c.g > best.get(key(c.i, c.j))) continue;
    const p = at(c.i, c.j);
    if (dist(p, goal) <= CELL * 1.5 && clearLine(s, p, goal, ends)) { end = c; break; }
    for (const [di, dj] of STEPS) {
      const i = c.i + di, j = c.j + dj;
      const g = c.g + CELL * (di && dj ? Math.SQRT2 : 1), k = key(i, j);
      if (g >= (best.get(k) ?? Infinity) || !step(c.i, c.j, di, dj)) continue;
      best.set(k, g); push({ i, j, g, f: g + HASTE * dist(at(i, j), goal), prev: c });
    }
  }
  if (!end) return null;
  const pts = [goal];
  for (let c = end; c.prev; c = c.prev) pts.unshift(at(c.i, c.j));
  const out = [];
  for (let a = from, k = 0; k < pts.length;) {   // from each corner to a far point in plain sight: leaps, then halvings
    let m = k, leap = 1;
    for (; m + leap < pts.length && clearLine(s, a, pts[m + leap], ends); leap *= 2) m += leap;
    for (; leap >= 1; leap /= 2) if (m + leap < pts.length && clearLine(s, a, pts[m + leap], ends)) m += leap;
    out.push(a = pts[m]); k = m + 1;
  }
  return out;
}
