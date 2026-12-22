// A growing buffer of flat-shaded faces for the buildings' material (world/facades.js), and the shapes built from them.
// Render space: X east, Y up, Z south. An outline R is a list of [X, Z] corners.
import * as THREE from 'three';
import { UV, RISE, SUNK, LAYER, METRES, cellUv } from './facades.js';

const byte = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
export const tint = (() => { const seen = new Map(), c = new THREE.Color(); return (hex) => { let v = seen.get(hex); if (!v) { c.set(hex); seen.set(hex, v = [c.r, c.g, c.b].map((q) => Math.round(q * 255))); } return v; }; })();
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const UP = [0, 1, 0];

export class Mesher {
  constructor(cap = 1024) { this.n = this.m = 0; this.layer = this.seed = this.glow = 0; this.gloss = 36; this.size(cap); this.index(cap * 2); }
  size(cap) {
    const grow = (T, k, old) => { const a = new T(cap * k); if (old) a.set(old.subarray(0, this.n * k)); return a; };
    this.pos = grow(Float32Array, 3, this.pos); this.uv = grow(Int16Array, 2, this.uv); this.nor = grow(Int8Array, 4, this.nor); this.tone = grow(Uint8Array, 4, this.tone); this.kind = grow(Uint8Array, 4, this.kind); this.cap = cap;
  }
  index(cap) { const a = new Uint32Array(cap); if (this.idx) a.set(this.idx.subarray(0, this.m)); this.idx = a; this.icap = cap; }
  /** What the next faces are made of. */
  use(layer, { gloss = 36, glow = 0 } = {}) { this.layer = layer; this.gloss = gloss; this.glow = glow; return this; }
  /** A convex face: corners [X, Y, Z] in order, uvs [[u, v]...] in pictures, turned to look along `out`; ground: the land's
   *  height under each corner, where the face stands on it. */
  face(pts, uvs, color, out, ground = null) {
    const [a, b, c] = pts, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], k = pts.length;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-6) return;
    const flip = nx * out[0] + ny * out[1] + nz * out[2] < 0, s = (flip ? -127 : 127) / l; nx *= s; ny *= s; nz *= s;
    if (this.n + k > this.cap) this.size(this.cap * 2);
    if (this.m + (k - 2) * 3 > this.icap) this.index(this.icap * 2);
    const n0 = this.n;
    for (let i = 0; i < k; i++) {
      const p = pts[i], t = uvs[i], n = this.n++, n3 = n * 3, n4 = n * 4;
      this.pos[n3] = p[0]; this.pos[n3 + 1] = p[1]; this.pos[n3 + 2] = p[2]; this.uv[n * 2] = Math.round(t[0] * UV); this.uv[n * 2 + 1] = Math.round(t[1] * UV);
      this.nor[n4] = nx; this.nor[n4 + 1] = ny; this.nor[n4 + 2] = nz;
      this.tone[n4] = byte(color[0]); this.tone[n4 + 1] = byte(color[1]); this.tone[n4 + 2] = byte(color[2]); this.tone[n4 + 3] = this.glow;
      this.kind[n4] = this.layer; this.kind[n4 + 1] = this.seed; this.kind[n4 + 2] = ground ? byte((p[1] - ground[i] + SUNK) / RISE) : 255; this.kind[n4 + 3] = this.gloss;
    }
    for (let i = 1; i < k - 1; i++) { this.idx[this.m++] = n0; this.idx[this.m++] = n0 + (flip ? i + 1 : i); this.idx[this.m++] = n0 + (flip ? i : i + 1); }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), A = (a, k, norm = false) => new THREE.BufferAttribute(a.slice(0, this.n * k), k, norm);
    g.setAttribute('position', A(this.pos, 3)); g.setAttribute('uv', A(this.uv, 2)); g.setAttribute('normal', A(this.nor, 4, true)); g.setAttribute('tone', A(this.tone, 4)); g.setAttribute('kind', A(this.kind, 4));
    g.setIndex(new THREE.BufferAttribute(this.n > 65535 ? this.idx.slice(0, this.m) : Uint16Array.from(this.idx.subarray(0, this.m)), 1));
    return g;
  }
}

const M = 1 / METRES, SQUARE = [[0, 0], [1, 0], [1, 1], [0, 1]];
const len2 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const longFirst = (R) => (len2(R[0], R[1]) >= len2(R[1], R[2]) ? R : [R[1], R[2], R[3], R[0]]);
export const shortSide = (R) => len2(R[1], R[2]);
export const centre = (R) => { let x = 0, z = 0; for (const p of R) { x += p[0]; z += p[1]; } return [x / R.length, z / R.length]; };
/** The direction of the longest side, [x, z] of length 1. */
export function axis(R) { let best = 0, ax = [1, 0]; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], l = len2(a, b); if (l > best) { best = l; ax = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; } } return ax; }

/** A piece of wall a -> b, its picture from (u0, v0) to (u1, v1); it looks to the left of a -> b seen from above. */
export function wall(out, a, b, y0, y1, color, u0, u1, v0, v1, ga, gb) {
  out.face([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], color, [a[1] - b[1], 0, b[0] - a[0]], ga === undefined ? null : [ga, gb, gb, ga]);
}
/** A flat roof over any outline; its picture lies along the longest side. */
export function lid(out, R, y, color) {
  const [ax, az] = axis(R), o = R[0], uv = (p) => { const x = p[0] - o[0], z = p[1] - o[1]; return [(x * ax + z * az) * M, (z * ax - x * az) * M]; };
  if (R.length === 4) { out.face(R.map((p) => [p[0], y, p[1]]), R.map(uv), color, UP); return; }
  for (const t of THREE.ShapeUtils.triangulateShape(R.map((p) => new THREE.Vector2(p[0], p[1])), [])) out.face(t.map((k) => [R[k][0], y, R[k][1]]), t.map((k) => uv(R[k])), color, UP);
}
/** The outline `d` m further in, corner by corner; null when it folds over. */
export function inset(R, d) {
  const n = R.length, r = [];
  for (let i = 0; i < n; i++) {
    const a = R[(i + n - 1) % n], b = R[i], c = R[(i + 1) % n], l1 = len2(a, b) || 1, l2 = len2(b, c) || 1;
    const n1 = [(a[1] - b[1]) / l1, (b[0] - a[0]) / l1], n2 = [(b[1] - c[1]) / l2, (c[0] - b[0]) / l2], k = 1 + n1[0] * n2[0] + n1[1] * n2[1]; if (k < 0.25) return null;
    r.push([b[0] - (n1[0] + n2[0]) * d / k, b[1] - (n1[1] + n2[1]) * d / k]);
  }
  for (let i = 0; i < n; i++) { const a = R[i], b = R[(i + 1) % n], p = r[i], q = r[(i + 1) % n]; if ((b[0] - a[0]) * (q[0] - p[0]) + (b[1] - a[1]) * (q[1] - p[1]) <= 0) return null; }
  return r;
}
/** A low wall round a flat roof: its outside, its top and its inside. */
export function parapet(out, R, y, h, w, color, top = color) {
  const I = inset(R, w); if (!I) return;
  for (let i = 0; i < R.length; i++) {
    const j = (i + 1) % R.length, a = R[i], b = R[j], l = len2(a, b); if (l < 0.3) continue; const u = l * M;
    wall(out, a, b, y, y + h, color, 0, u, 0, h * M);
    wall(out, I[j], I[i], y, y + h, shade(color, 0.86), 0, u, 0, h * M);
    out.face([[a[0], y + h, a[1]], [b[0], y + h, b[1]], [I[j][0], y + h, I[j][1]], [I[i][0], y + h, I[i][1]]], [[0, 0], [u, 0], [u, w * M], [0, w * M]], top, UP);
  }
}

// ---------- roofs over four corners, R[0] -> R[1] a long side; the ridge `rise` m over the walls, `eave` m of overhang
const roofFrame = (R, eave) => {
  const [a, b, , d] = R, L = len2(a, b) || 1, S = len2(a, d) || 1, ex = (b[0] - a[0]) / L, ez = (b[1] - a[1]) / L, fx = (d[0] - a[0]) / S, fz = (d[1] - a[1]) / S;
  // at(s, t): s along the ridge from -1 to 1, t across from -1 to 1, over the outline and its overhang
  const cx = (R[0][0] + R[1][0] + R[2][0] + R[3][0]) / 4, cz = (R[0][1] + R[1][1] + R[2][1] + R[3][1]) / 4, hl = L / 2 + eave, hs = S / 2 + eave;
  return { L, S, hl, hs, e: [ex, ez], f: [fx, fz], at: (s, t, y) => [cx + ex * hl * s + fx * hs * t, y, cz + ez * hl * s + fz * hs * t] };
};
export function gable(out, R, top, rise, eave, color, gableColor, gableLayer = LAYER.PLAIN) {
  const F = roofFrame(R, eave), low = top - rise * eave / (F.S / 2), y = top + rise, run = Math.hypot(F.hs, y - low) * M, u = 2 * F.hl * M, layer = out.layer, gloss = out.gloss;
  out.face([F.at(-1, -1, low), F.at(1, -1, low), F.at(1, 0, y), F.at(-1, 0, y)], [[0, 0], [u, 0], [u, run], [0, run]], color, UP);
  out.face([F.at(1, 1, low), F.at(-1, 1, low), F.at(-1, 0, y), F.at(1, 0, y)], [[0, 0], [u, 0], [u, run], [0, run]], shade(color, 0.94), UP);
  out.use(gableLayer); const [a, b, c, d] = R, w = F.S * M, h = rise * M, mid = (p, q) => [(p[0] + q[0]) / 2, y - 0.05, (p[1] + q[1]) / 2];
  out.face([[b[0], top, b[1]], [c[0], top, c[1]], mid(b, c)], [[0, 0], [w, 0], [w / 2, h]], gableColor, [F.e[0], 0, F.e[1]]);
  out.face([[d[0], top, d[1]], [a[0], top, a[1]], mid(a, d)], [[0, 0], [w, 0], [w / 2, h]], gableColor, [-F.e[0], 0, -F.e[1]]);
  out.use(layer, { gloss });
}
export function hip(out, R, top, rise, eave, color) {
  const F = roofFrame(R, eave), low = top - rise * eave / (F.S / 2), y = top + rise, k = Math.max(0, 1 - F.hs / F.hl), run = Math.hypot(F.hs, y - low) * M, u = F.hl * M, w = F.hs * M;
  for (const t of [-1, 1]) out.face([F.at(-1, t, low), F.at(1, t, low), F.at(k, 0, y), F.at(-k, 0, y)], [[-u, 0], [u, 0], [u * k, run], [-u * k, run]], t < 0 ? color : shade(color, 0.94), UP);
  for (const s of [-1, 1]) out.face([F.at(s, -1, low), F.at(s, 1, low), F.at(s * k, 0, y)], [[-w, 0], [w, 0], [0, run]], shade(color, 0.97), UP);
}
/** The roof of a hanok: its slopes sag, its corners turn up, a small gable stands at either end of the ridge. */
export function hanokRoof(out, R, top, rise, eave, color, white, { lift = 0.3, ridgeH = 0.09, thatch = false } = {}) {
  const F = roofFrame(R, eave), N = 6, Q = thatch ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.28, 0.55, 0.78, 1], T = 4, low = top - rise * 0.16, k = thatch ? Math.max(0.2, 1 - F.hs / F.hl) : Math.max(0.4, 1 - 0.62 * F.hs / F.hl), up = rise * lift;
  // the height at a share q (0 the eave, 1 the ridge) of the slope, s of the way along
  const Y = (q, s) => low + (top + rise - low) * (thatch ? Math.sin(q * Math.PI / 2) ** 0.9 : 0.62 * q + 0.38 * q * q) + up * Math.abs(s) ** 3 * (1 - q) ** 2, half = (q) => (q >= 0.549 && !thatch ? k : 1 - (1 - k) * (thatch ? q : q / 0.55));
  const layer = out.layer, gloss = out.gloss, U = F.hl * M, V = Math.hypot(F.hs, rise) * M;
  for (const t of [-1, 1]) for (let j = 0; j < T; j++) for (let i = 0; i < N; i++) {
    const q0 = Q[j], q1 = Q[j + 1], s0 = i / N * 2 - 1, s1 = (i + 1) / N * 2 - 1, P = (q, s) => F.at(s * half(q), t * (1 - q), Y(q, s)), uv = (q, s) => [s * half(q) * U, q * V];
    out.face([P(q0, s0), P(q0, s1), P(q1, s1), P(q1, s0)], [uv(q0, s0), uv(q0, s1), uv(q1, s1), uv(q1, s0)], t < 0 ? color : shade(color, 0.95), UP);
  }
  const W = F.hs * M, end = thatch ? 1 : 0.55, H = thatch ? 4 : 2;
  for (const s of [-1, 1]) {
    for (let j = 0; j < H; j++) for (let i = 0; i < 4; i++) {
      const q0 = Q[j], q1 = Q[j + 1], t0 = i / 2 - 1, t1 = (i + 1) / 2 - 1, P = (q, t) => F.at(s * half(q), t * (1 - q), Y(q, thatch ? 0 : t)), uv = (q, t) => [t * (1 - q) * W, q * V];
      out.face([P(q0, t0), P(q0, t1), P(q1, t1), P(q1, t0)], [uv(q0, t0), uv(q0, t1), uv(q1, t1), uv(q1, t0)], shade(color, 0.98), UP);
    }
    if (!thatch) { out.use(LAYER.PLAIN); const c = 1 - end, g = k * 0.97; out.face([F.at(s * g, -c, Y(end, 0)), F.at(s * g, c, Y(end, 0)), F.at(s * g, 0, top + rise)], [[0, 0], [1, 0], [0.5, 0.5]], white, [F.e[0] * s, 0, F.e[1] * s]); out.use(layer, { gloss }); }
  }
  if (!thatch) {   // the ridge, white plaster under dark tiles, and the four that run down to the corners
    const c = F.at(0, 0, 0), w = Math.max(0.5, F.S * 0.045), h = Math.max(0.5, F.S * ridgeH); out.use(LAYER.PLAIN);
    box(out, c[0], c[2], F.e, 2 * F.hl * k, w, top + rise - 0.1, top + rise + h * 0.62, white); box(out, c[0], c[2], F.e, 2 * F.hl * k + w, w * 1.5, top + rise + h * 0.62, top + rise + h, shade(color, 0.6));
    for (const s of [-1, 1]) for (const t of [-1, 1]) { const p = (q) => F.at(s * half(q), t * (1 - q), Y(q, 1) + 0.05), a = p(0.02), b = p(0.55), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, ox = -dz / l * w * 0.5, oz = dx / l * w * 0.5, e = h * 0.7;
      for (const g of [-1, 1]) out.face([[a[0] + ox * g, a[1] - 0.2, a[2] + oz * g], [b[0] + ox * g, b[1] - 0.2, b[2] + oz * g], [b[0] + ox * g, b[1] + e, b[2] + oz * g], [a[0] + ox * g, a[1] + e, a[2] + oz * g]], SQUARE, white, [ox * g, 0, oz * g]);
      out.face([[a[0] - ox, a[1] + e, a[2] - oz], [b[0] - ox, b[1] + e, b[2] - oz], [b[0] + ox, b[1] + e, b[2] + oz], [a[0] + ox, a[1] + e, a[2] + oz]], SQUARE, shade(color, 0.6), UP); }
    out.use(layer, { gloss });
  }
}
/** A tunnel of plastic along R[0] -> R[1], or (h over a base) any barrel roof. */
export function tunnel(out, R, base, h, color, { foot = 1.2, n = 7, ends = true } = {}) {
  const [a, b, c, d] = R, at = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], arc = [], L = len2(a, b) * M, S = len2(a, d); let run = 0;
  for (let k = 0; k <= n; k++) { const w = Math.PI * k / n; arc.push([(1 - Math.cos(w)) / 2, base + foot + h * Math.sin(w)]); }
  for (let k = 0; k < n; k++) {
    const [t0, y0] = arc[k], [t1, y1] = arc[k + 1], p0 = at(a, d, t0), p1 = at(a, d, t1), q0 = at(b, c, t0), q1 = at(b, c, t1), m = (t0 + t1) / 2 - 0.5, r1 = run + Math.hypot((t1 - t0) * S, y1 - y0) * M;
    out.face([[p0[0], y0, p0[1]], [q0[0], y0, q0[1]], [q1[0], y1, q1[1]], [p1[0], y1, p1[1]]], [[0, run], [L, run], [L, r1], [0, r1]], color, [(d[0] - a[0]) * m, 1, (d[1] - a[1]) * m]); run = r1;
  }
  if (!ends) return;
  const end = (p, q, dir) => { const v = [[0, base], ...arc, [1, base]]; out.face(v.map(([t, y]) => { const g = at(p, q, t); return [g[0], y, g[1]]; }), v.map(([t, y]) => [t * S * M, (y - base) * M]), shade(color, 0.94), dir); };
  end(a, d, [a[0] - b[0], 0, a[1] - b[1]]); end(b, c, [b[0] - a[0], 0, b[1] - a[1]]);
}

// ---------- solids: centred on (x, z), the first side along ax = [x, z]
export function box(out, x, z, ax, w, d, y0, y1, color, { top = color, cell = null, cells = 15, ground, tilt = 0 } = {}) {
  const [ex, ez] = ax, fx = -ez, fz = ex, p = (s, t) => [x + ex * w / 2 * s + fx * d / 2 * t, z + ez * w / 2 * s + fz * d / 2 * t], C = [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)], N = [[-fx, -fz], [ex, ez], [fx, fz], [-ex, -ez]], h = y1 - y0, ys = [y1, y1, y1 + tilt, y1 + tilt];
  for (let i = 0; i < 4; i++) {
    const a = C[i], b = C[(i + 1) % 4], l = i % 2 ? d : w, on = cell !== null && cells & (1 << i), was = out.layer; if (on) out.use(LAYER.MISC, { gloss: out.gloss, glow: out.glow });
    out.face([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], ys[(i + 1) % 4], b[1]], [a[0], ys[i], a[1]]], on ? cellUv(cell) : [[0, 0], [l * M, 0], [l * M, h * M], [0, h * M]], color, [N[i][0], 0, N[i][1]], ground === undefined ? null : [ground, ground, ground, ground]);
    if (on) out.layer = was;
  }
  out.face(C.map((q, i) => [q[0], ys[i], q[1]]), [[0, 0], [w * M, 0], [w * M, d * M], [0, d * M]], top, UP);
}
export function drum(out, x, z, r0, r1, y0, y1, color, { n = 10, top = color, cap = true, ground, turn = 0 } = {}) {
  const p = (r, k) => [x + Math.cos(turn + k / n * Math.PI * 2) * r, z + Math.sin(turn + k / n * Math.PI * 2) * r], u = 2 * Math.PI * Math.max(r0, r1) / n * M, v = Math.hypot(y1 - y0, r1 - r0) * M;
  for (let k = 0; k < n; k++) { const a = p(r0, k), b = p(r0, k + 1), c = p(r1, k + 1), d = p(r1, k), m = p(1, k + 0.5), up = (r0 - r1) / (Math.abs(y1 - y0) || 1); out.face(r1 > 1e-3 ? [[a[0], y0, a[1]], [b[0], y0, b[1]], [c[0], y1, c[1]], [d[0], y1, d[1]]] : [[a[0], y0, a[1]], [b[0], y0, b[1]], [x, y1, z]], [[k * u, 0], [(k + 1) * u, 0], [(k + 1) * u, v], [k * u, v]], color, [m[0] - x, up, m[1] - z], ground === undefined ? null : [ground, ground, ground, ground]); }
  if (cap && r1 > 1e-3) { const q = Array.from({ length: n }, (_, k) => p(r1, k)); out.face(q.map((s) => [s[0], y1, s[1]]), q.map((s) => [(s[0] - x) * M, (s[1] - z) * M]), top, UP); }
}
export function pyramid(out, x, z, ax, w, d, y0, y1, color) {
  const [ex, ez] = ax, fx = -ez, fz = ex, p = (s, t) => [x + ex * w / 2 * s + fx * d / 2 * t, y0, z + ez * w / 2 * s + fz * d / 2 * t], C = [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)], N = [[-fx, -fz], [ex, ez], [fx, fz], [-ex, -ez]], h = Math.hypot(y1 - y0, w / 2) * M;
  for (let i = 0; i < 4; i++) { const l = (i % 2 ? d : w) * M; out.face([C[i], C[(i + 1) % 4], [x, y1, z]], [[0, 0], [l, 0], [l / 2, h]], color, [N[i][0], 0.5, N[i][1]]); }
}
/** A flat picture of the MISC sheet (or, with `layer`, a cell of another 4 x 4 one) standing at a point, looking along n. */
export function plate(out, x, y, z, n, w, h, cell, color, layer = LAYER.MISC) {
  const l = Math.hypot(n[0], n[1]) || 1, rx = n[1] / l, rz = -n[0] / l, was = out.layer; out.use(layer, { gloss: out.gloss, glow: out.glow });
  out.face([[x - rx * w / 2, y, z - rz * w / 2], [x + rx * w / 2, y, z + rz * w / 2], [x + rx * w / 2, y + h, z + rz * w / 2], [x - rx * w / 2, y + h, z - rz * w / 2]], cellUv(cell), color, [n[0], 0, n[1]]); out.layer = was;
}
