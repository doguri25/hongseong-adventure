// What fills the land between the roads (pure; game frame: x east, y south, metres): real building footprints that
// OpenStreetMap lacks, made to fit beside the game's wider roads, and, where no source has any, decoration: hamlets,
// greenhouses, barns and factory halls. prepare_homes.mjs runs it and writes app3d/public/data/homes.json.
import { inRing, ringArea, bboxOf } from '../../app3d/src/sim/collider.js';
import { ROAD_WIDTH } from '../../app3d/src/sim/roads.js';
import { fieldWeight } from '../../app3d/src/sim/fields.js';

export const KINDS = ['house', 'shop', 'barn', 'greenhouse', 'factory'];
export const ROAD_GAP = 2.5;   // m kept free between a wall and the edge of the drawn road
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const centre = (r) => { let x = 0, y = 0; for (const p of r) { x += p[0]; y += p[1]; } return [x / r.length, y / r.length]; };

/** The corners of a w x d rectangle about (x, y), its w side along the angle a. */
export function rect(x, y, w, d, a) {
  const c = Math.cos(a), s = Math.sin(a), hw = w / 2, hd = d / 2;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
}

/** The smallest rectangle round a ring: {ring, w, d, a} with w >= d. */
export function minRect(ring) {
  let best = null;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.3) continue;
    const a = Math.atan2(q[1] - p[1], q[0] - p[0]), c = Math.cos(a), s = Math.sin(a);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, y] of ring) { const u = x * c + y * s, v = -x * s + y * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const w = u1 - u0, d = v1 - v0; if (best && w * d >= best.w * best.d) continue;
    const u = (u0 + u1) / 2, v = (v0 + v1) / 2; best = { x: u * c - v * s, y: u * s + v * c, w, d, a };
  }
  if (!best) return null;
  if (best.w < best.d) best = { ...best, w: best.d, d: best.w, a: best.a + Math.PI / 2 };
  return { ...best, ring: rect(best.x, best.y, best.w, best.d, best.a) };
}

/** Drops the corners that stand less than `tol` m off the line of their neighbours (closed ring, no repeated end). */
export function simplify(ring, tol) {
  const r = ring.slice();
  for (;;) {
    let at = -1, min = tol;
    for (let i = 0; i < r.length && r.length > 4; i++) {
      const a = r[(i + r.length - 1) % r.length], p = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
      const h = Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l; if (h < min) { min = h; at = i; }
    }
    if (at < 0) return r;
    r.splice(at, 1);
  }
}

/** Every road's edge: edge(x, y) -> {c: m to the nearest drawn edge (negative on it), nx, ny: away from it, seg}. */
export function roadEdges(features) {
  const C = 60, grid = new Map(), key = (i, j) => i * 100000 + j;
  for (const f of features) {
    const w = f.kind === 'road' && ROAD_WIDTH[f.tags.highway]; if (!w) continue;
    for (let k = 1; k < f.points.length; k++) {
      const a = f.points[k - 1], b = f.points[k], s = { a, b, half: w / 2, hw: f.tags.highway };
      for (let i = Math.floor(Math.min(a[0], b[0]) / C); i <= Math.floor(Math.max(a[0], b[0]) / C); i++)
        for (let j = Math.floor(Math.min(a[1], b[1]) / C); j <= Math.floor(Math.max(a[1], b[1]) / C); j++) { const q = key(i, j); if (!grid.has(q)) grid.set(q, []); grid.get(q).push(s); }
    }
  }
  return (x, y) => {
    let best = { c: 60, nx: 0, ny: 0, seg: null }; const i = Math.floor(x / C), j = Math.floor(y / C);
    for (let u = i - 1; u <= i + 1; u++) for (let v = j - 1; v <= j + 1; v++) for (const s of grid.get(key(u, v)) || []) {
      const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], l = dx * dx + dy * dy, t = l ? clamp(((x - s.a[0]) * dx + (y - s.a[1]) * dy) / l, 0, 1) : 0;
      const ex = x - s.a[0] - dx * t, ey = y - s.a[1] - dy * t, d = Math.hypot(ex, ey), c = d - s.half;
      if (c < best.c) best = { c, nx: d ? ex / d : 0, ny: d ? ey / d : 0, seg: s };
    }
    return best;
  };
}

const outline = (ring, step = 4) => { const out = []; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }); return out; };
/** The least gap between a ring and the drawn roads (negative when it lies on one, or one runs through it). */
export function roadGap(edge, ring) {
  let worst = { c: 60 }; for (const [x, y] of outline(ring)) { const e = edge(x, y); if (e.c < worst.c) worst = e; }
  const m = centre(ring), e = edge(m[0], m[1]); return e.c < worst.c ? e : worst;
}

/** A ring moved (up to `far` m) and, if need be, shrunk (to 60 %) until it stands ROAD_GAP off every road; null if it cannot. */
export function clearOfRoads(edge, ring, far = 14) {
  const [cx, cy] = centre(ring);
  for (const k of [1, 0.85, 0.72, 0.6]) {
    let dx = 0, dy = 0; const at = () => ring.map(([x, y]) => [cx + (x - cx) * k + dx, cy + (y - cy) * k + dy]);
    for (let i = 0; i < 16; i++) {
      const r = at(), e = roadGap(edge, r); if (e.c >= ROAD_GAP) return r;
      const m = centre(r), out = edge(m[0], m[1]), nx = out.seg === e.seg ? out.nx : e.nx, ny = out.seg === e.seg ? out.ny : e.ny;   // away from it as seen from the middle: a corner over the line still backs out
      dx += nx * (ROAD_GAP - e.c + 0.05); dy += ny * (ROAD_GAP - e.c + 0.05); if (Math.hypot(dx, dy) > far) break;
    }
  }
  return null;
}

/** What is taken: rings in a grid. free(ring, pad) is false when one stands within pad m. */
export function occupancy() {
  const C = 60, grid = new Map(), key = (i, j) => i * 100000 + j;
  const cells = (b, fn) => { for (let i = Math.floor(b[0] / C); i <= Math.floor(b[2] / C); i++) for (let j = Math.floor(b[1] / C); j <= Math.floor(b[3] / C); j++) if (fn(key(i, j)) === false) return false; return true; };
  const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l, 0, 1) : 0; return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
  const cross = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
  const meet = (r, q, pad) => {
    if (inRing(r[0][0], r[0][1], q) || inRing(q[0][0], q[0][1], r)) return true;
    for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; for (let j = 0; j < q.length; j++) { const c = q[j], d = q[(j + 1) % q.length]; if (cross(a, b, c, d) || segDist(a, c, d) < pad || segDist(c, a, b) < pad) return true; } }
    return false;
  };
  return {
    add(ring) { const o = { ring, b: bboxOf(ring) }; cells(o.b, (k) => { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); }); },
    free(ring, pad = 0) { const b = bboxOf(ring), B = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]; return cells(B, (k) => !(grid.get(k) || []).some((o) => o.b[0] <= B[2] && o.b[2] >= B[0] && o.b[1] <= B[3] && o.b[3] >= B[1] && meet(ring, o.ring, pad))); },
  };
}

const use = (t) => t.landuse || t.leisure || t.natural || t.amenity;
/** Shared look-ups: ctx = {features, field, places, spots, isWater, forest} -> the world a building has to fit into. */
export function createSite({ features, field, places, spots = [], isWater, forest }) {
  const edge = roadEdges(features), taken = occupancy(), areas = features.filter((f) => f.kind === 'landuse' && f.points.length >= 4 && use(f.tags));
  const lines = features.filter((f) => f.kind !== 'road' && (f.tags.waterway || f.tags.railway === 'rail') && f.points.length > 1), G = 100, wet = new Set();
  for (const f of lines) { const pad = f.tags.waterway === 'river' ? 14 : 9; for (let k = 1; k < f.points.length; k++) { const a = f.points[k - 1], b = f.points[k], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6) || 1; for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n; for (let u = -pad; u <= pad; u += 6) for (let v = -pad; v <= pad; v += 6) wet.add(Math.floor((x + u) / 6) + ':' + Math.floor((y + v) / 6)); } } }
  const near = new Map(), put = (p, r) => { const k = Math.floor(p[0] / G) + ':' + Math.floor(p[1] / G); if (!near.has(k)) near.set(k, []); near.get(k).push([p[0], p[1], r]); };
  for (const p of places) put([p.x, p.y], 0); for (const p of spots) put(p, 12);
  return {
    edge, taken, field, places,
    landuse: (x, y) => areas.filter((f) => x >= f.bounds[0] && x <= f.bounds[2] && y >= f.bounds[1] && y <= f.bounds[3] && inRing(x, y, f.points)).map((f) => use(f.tags)),
    wet: (ring) => [...outline(ring, 5), centre(ring)].some(([x, y]) => wet.has(Math.floor(x / 6) + ':' + Math.floor(y / 6)) || isWater(x, y)),
    /** m from the ring to the nearest place (r 0) or villager (r 12), less r */
    guests(ring) { const [x, y] = centre(ring); let d = 1e9; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of near.get((Math.floor(x / G) + i) + ':' + (Math.floor(y / G) + j)) || []) { const e = inRing(p[0], p[1], ring) ? 0 : Math.min(...ring.map((a, k) => { const b = ring[(k + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); })); d = Math.min(d, e - p[2]); } return d; },
    /** 0..1: how much of the land is fields, 0 in the woods */
    plain: (x, y) => (forest(x, y) > 0.05 ? 0 : fieldWeight(field.slopeAt(x, y), field.heightAt(x, y))),
    slope: (x, y) => field.slopeAt(x, y), forest,
  };
}

/** Real footprints -> buildings that fit: [{ring, kind, h}]; `stats` counts what became of the rest. */
export function realHomes(rings, site, { major, stats = {} }) {
  const count = (k) => { stats[k] = (stats[k] || 0) + 1; }, out = [];
  const list = rings.map((r) => { const o = r.slice(); if (Math.hypot(o[0][0] - o.at(-1)[0], o[0][1] - o.at(-1)[1]) < 0.05) o.pop(); return { ring: o, area: Math.abs(ringArea(o)) }; }).sort((a, b) => b.area - a.area || a.ring[0][0] - b.ring[0][0]);
  for (const o of list) {
    if (o.area < 30) { count('small'); continue; }
    const box = minRect(o.ring), square = box && o.area > box.w * box.d * 0.78, shape = square ? box.ring : simplify(o.ring, 1.5);
    let ring = clearOfRoads(site.edge, shape); if (!ring) { count('on a road'); continue; }
    if (site.wet(ring)) { count('in water'); continue; }
    if (!site.taken.free(ring, 1)) { const c = centre(ring); ring = ring.map(([x, y]) => [c[0] + (x - c[0]) * 0.8, c[1] + (y - c[1]) * 0.8]); if (!site.taken.free(ring, 0.6)) { count('no room'); continue; } count('shrunk'); }
    if (site.guests(ring) < -4) { count('on a villager'); continue; }
    const area = Math.abs(ringArea(ring)), [x, y] = centre(ring), r = rng(Math.round(x * 7 + y * 131))(), busy = major(x, y), b = minRect(ring), long = b.w / b.d;
    const kind = site.landuse(x, y).includes('industrial') && area > 250 ? 'factory' : busy < 0.35 && area > 260 && square ? 'barn' : area > 420 || (busy > 0.55 && area > 110) ? 'shop' : square && long < 3.2 ? 'house' : 'shop';
    const h = kind === 'factory' ? 9 + r * 5 : kind === 'barn' ? 5 + r * 1.6 : kind === 'house' ? 4.6 + r * 2.2 : busy > 0.55 ? 8 + r * (area > 260 ? 14 : 8) : 5.5 + r * 4;
    site.taken.add(ring); out.push({ ring, kind, h }); count(kind);
  }
  return out;
}

/** Street density 0..1 round a point (m of street within ~150 m; 1 in the middle of a town). */
export function streetDensity(features) {
  const C = 50, cells = new Map(), key = (i, j) => i * 100000 + j, STREET = new Set(['residential', 'living_street', 'unclassified', 'tertiary', 'secondary', 'primary', 'service', 'pedestrian']);
  for (const f of features) { if (f.kind !== 'road' || !STREET.has(f.tags.highway)) continue; for (let k = 1; k < f.points.length; k++) { const a = f.points[k - 1], b = f.points[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 10) || 1; for (let i = 0; i < n; i++) { const q = key(Math.floor((a[0] + (b[0] - a[0]) * (i + 0.5) / n) / C), Math.floor((a[1] + (b[1] - a[1]) * (i + 0.5) / n) / C)); cells.set(q, (cells.get(q) || 0) + l / n); } } }
  return (x, y) => { let s = 0; const i = Math.floor(x / C), j = Math.floor(y / C); for (let u = -3; u <= 3; u++) for (let v = -3; v <= 3; v++) s += cells.get(key(i + u, j + v)) || 0; return smooth(700, 2300, s); };   // 350 m square
}

const LANE = new Set(['residential', 'unclassified', 'service', 'living_street', 'tertiary', 'track', 'secondary']);
/** Points along the lanes every `step` m: [{x, y, tx, ty, half, hw}] */
export function lanePoints(features, step, kinds = LANE) {
  const out = [];
  for (const f of features) {
    if (f.kind !== 'road' || !kinds.has(f.tags.highway)) continue; let carry = step / 2;
    for (let k = 1; k < f.points.length; k++) { const a = f.points[k - 1], b = f.points[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.1) continue; const tx = (b[0] - a[0]) / l, ty = (b[1] - a[1]) / l; let d = step - carry; for (; d < l; d += step) out.push({ x: a[0] + tx * d, y: a[1] + ty * d, tx, ty, half: ROAD_WIDTH[f.tags.highway] / 2, hw: f.tags.highway }); carry = l - (d - step); }
  }
  return out;
}

const NO_BUILD = ['park', 'garden', 'pitch', 'cemetery', 'wood', 'forest', 'military', 'religious', 'playground', 'golf_course', 'beach', 'wetland', 'sand', 'railway', 'industrial', 'construction', 'greenfield', 'bare_rock', 'swimming_pool', 'reservoir'];
/** Puts a building down if it fits; `gap` m to its neighbours, `away` m to places. */
function place(site, out, ring, kind, h, { gap = 5, away = 26, slope = 0.16, allow = [] } = {}) {
  const [x, y] = centre(ring);
  if (ring.some(([a, b]) => site.slope(a, b) > slope || site.forest(a, b) > 0.3) || roadGap(site.edge, ring).c < ROAD_GAP || site.guests(ring) < away || !site.taken.free(ring, gap) || site.wet(ring)) return false;
  if (site.landuse(x, y).some((u) => NO_BUILD.includes(u) && !allow.includes(u))) return false;
  site.taken.add(ring); out.push({ ring, kind, h, deco: true }); return true;
}

/** Hamlets by the lanes where no source has buildings: round the mapped places first, then at the foot of the hills. */
export function hamlets(features, site, { bare, stats = {} }) {
  const rand = rng(20261222), lanes = lanePoints(features, 24, new Set([...LANE].filter((k) => k !== 'track'))).filter((p) => bare(p.x, p.y)), out = [], centres = [];
  const far = (x, y, d) => centres.every((c) => Math.hypot(c.x - x, c.y - y) > d);
  for (const p of site.places) if (bare(p.x, p.y)) { const c = centres.find((q) => q.place && Math.hypot(q.x - p.x, q.y - p.y) < 420); if (c) { c.x += (p.x - c.x) / 3; c.y += (p.y - c.y) / 3; c.r = Math.min(330, c.r + 45); c.k = Math.min(1, c.k + 0.12); } else centres.push({ x: p.x, y: p.y, r: 190, k: 0.62, place: true }); }
  const foot = (p) => { let n = 0; for (let a = 0; a < 6.2; a += Math.PI / 4) if (site.forest(p.x + Math.cos(a) * 130, p.y + Math.sin(a) * 130) > 0.4) n++; return n >= 1 && n <= 5 ? 1 : n ? 0.4 : 0.25; };
  const seats = lanes.filter((_, i) => i % 3 === 0).map((p) => ({ p, s: foot(p) + rand() * 0.9 })).sort((a, b) => b.s - a.s);
  for (const { p } of seats) if (far(p.x, p.y, 430) && site.slope(p.x, p.y) < 0.12) centres.push({ x: p.x, y: p.y, r: 95 + rand() * 75, k: 0.5 + rand() * 0.3 });
  stats.hamlets = centres.length;
  const grid = new Map(); for (const p of lanes) { const k = Math.floor(p.x / 200) + ':' + Math.floor(p.y / 200); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); }
  for (const c of centres) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const p of grid.get((Math.floor(c.x / 200) + i) + ':' + (Math.floor(c.y / 200) + j)) || []) {
    const d = Math.hypot(p.x - c.x, p.y - c.y); if (d > c.r) continue;
    for (const side of [-1, 1]) for (const row of [0, 1]) {
      if (rand() > c.k * (1 - 0.5 * d / c.r) * (row ? 0.7 : 1)) continue;
      const town = c.place && !row && ['tertiary', 'secondary', 'primary'].includes(p.hw) && rand() < 0.6, w = town ? 15 + rand() * 7 : 11 + rand() * 5, dp = town ? 12 + rand() * 3 : 8 + rand() * 2.5, off = p.half + 4 + dp / 2 + row * 19 + rand() * 3;
      place(site, out, rect(p.x - p.ty * side * off + (rand() - 0.5) * 5 * p.tx, p.y + p.tx * side * off + (rand() - 0.5) * 5 * p.ty, w, dp, Math.atan2(p.ty, p.tx) + (rand() - 0.5) * 0.16), town ? 'shop' : 'house', town ? 6 + rand() * 6 : 4.6 + rand() * 1.8);
    }
  }
  stats.hamletHouses = out.length; return out;
}

/** Greenhouses and barns on the flat farmland, a group every `every` m or so, by a farm lane. */
export function farms(features, site, { town, every = 520, stats = {} }) {
  const rand = rng(861), out = [], put = new Map(), C = every, key = (x, y) => Math.floor(x / C) + ':' + Math.floor(y / C);
  const seats = lanePoints(features, 70, new Set(['track', 'unclassified', 'residential', 'service', 'tertiary'])).filter((p) => town(p.x, p.y) < 0.12 && site.plain(p.x, p.y) > 0.5).map((p) => ({ p, s: rand() })).sort((a, b) => a.s - b.s);
  const near = (x, y) => { const i = Math.floor(x / C), j = Math.floor(y / C); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const q of put.get((i + u) + ':' + (j + v)) || []) if (Math.hypot(q[0] - x, q[1] - y) < every) return true; return false; };
  let groups = 0;
  for (const { p } of seats) {
    if (near(p.x, p.y)) continue;
    const side = rand() < 0.5 ? -1 : 1, a = Math.atan2(p.ty, p.tx), kind = rand(), before = out.length, at = (u, v) => [p.x + p.tx * u - p.ty * side * v, p.y + p.ty * u + p.tx * side * v], opt = { gap: 2.4, slope: 0.07, away: 34 };
    if (kind < 0.62) {   // a row of tunnels, their ends to the lane or their sides along it
      const n = 3 + Math.floor(rand() * 5), L = 34 + rand() * 22, W = 7.5, along = rand() < 0.35;
      for (let k = 0; k < n; k++) { const q = along ? at(0, p.half + 8 + W / 2 + k * (W + 2.8)) : at((k - (n - 1) / 2) * (W + 2.8), p.half + 8 + L / 2); if (!place(site, out, rect(q[0], q[1], L, W, along ? a : a + Math.PI / 2), 'greenhouse', 3.6, opt) && k > 1) break; }
    } else {   // one to three long barns
      const n = 1 + Math.floor(rand() * 3), L = 36 + rand() * 24, W = 13 + rand() * 4;
      for (let k = 0; k < n; k++) { const q = at(rand() * 4, p.half + 10 + W / 2 + k * (W + 9)); if (!place(site, out, rect(q[0], q[1], L, W, a), 'barn', 5.2 + rand() * 1.4, { ...opt, gap: 6 })) break; }
      if (rand() < 0.6) { const q = at(L / 2 + 16, p.half + 12); place(site, out, rect(q[0], q[1], 13, 9, a), 'house', 5, { ...opt, gap: 5 }); }
    }
    if (out.length === before) continue;
    groups++; const k = key(p.x, p.y); if (!put.has(k)) put.set(k, []); put.get(k).push([p.x, p.y]);
  }
  stats.farmGroups = groups; stats.farmBuildings = out.length; return out;
}

/** Halls on the industrial land that has none, squared to its longest side. */
export function factories(features, site, { stats = {} } = {}) {
  const rand = rng(77), out = [];
  for (const f of features) {
    if (f.tags.landuse !== 'industrial' || f.points.length < 4) continue;
    let a = 0, l = 0; for (let i = 1; i < f.points.length; i++) { const p = f.points[i - 1], q = f.points[i], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > l) { l = d; a = Math.atan2(q[1] - p[1], q[0] - p[0]); } }
    const c = Math.cos(a), s = Math.sin(a), [x0, y0, x1, y1] = f.bounds, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2;
    for (let v = -R; v < R; v += 74) for (let u = -R; u < R; u += 104) {
      if (rand() < 0.16) continue; const w = 54 + rand() * 26, d = 30 + rand() * 16, x = mx + u * c - v * s, y = my + u * s + v * c, r = rect(x, y, w, d, a);
      if (r.every(([p, q]) => inRing(p, q, f.points))) place(site, out, r, 'factory', 10 + rand() * 6, { gap: 14, slope: 0.24, allow: ['industrial'] });
    }
  }
  stats.factories = out.length; return out;
}

/** homes -> the compact file: {q, kinds, n: real ones first, items: [[kind, h, x, y, dx, dy, ...]]}, all in units of q m. */
export function encodeHomes(real, deco, extra = {}) {
  const Q = 10, item = (o) => { const f = [KINDS.indexOf(o.kind), Math.round(o.h * Q)]; let X = 0, Y = 0; for (const [x, y] of o.ring) { const a = Math.round(x * Q), b = Math.round(y * Q); f.push(a - X, b - Y); X = a; Y = b; } return f; };
  return { q: 1 / Q, kinds: KINDS, real: real.length, ...extra, items: [...real, ...deco].map(item) };
}
