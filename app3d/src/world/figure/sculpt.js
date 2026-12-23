// Building blocks for the figures (figure/looks.js): smooth primitives, and a Sculpt that merges them into one skinned
// geometry with a colour per vertex. Metres, +Y up, the figure faces -Z, its right hand is +X. Every primitive is
// indexed and closed around its seams, so the ink outline (figure/materials.js) has no gaps.
import * as THREE from 'three';

const TAU = Math.PI * 2;
// the villagers are made of fewer faces than the player (detail < 1 while `coarser` runs)
let detail = 1, floor = 1;   // floor: how far below its own least a part may go (the friends of a class, a crowd)
const cut = (n, least) => Math.max(Math.min(n, Math.max(4, Math.round(least * floor))), Math.round(n * detail));
export function coarser(k, make, least = 1) { detail = k; floor = least; try { return make(); } finally { detail = floor = 1; } }
const v3 = (a) => (a.isVector3 ? a : new THREE.Vector3(a[0], a[1], a[2]));

function fromGrid(rows, cols, point, wrap, poles = [false, false]) {
  const pos = [], idx = [], w = wrap ? cols : cols + 1;
  for (let r = 0; r <= rows; r++) for (let c = 0; c < w; c++) { const p = point(r / rows, c / cols); pos.push(p.x, p.y, p.z); }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = r * w + c, b = r * w + ((c + 1) % w), d = (r + 1) * w + c, e = (r + 1) * w + ((c + 1) % w);
    if (!(r === 0 && poles[0])) idx.push(a, d, b);
    if (!(r === rows - 1 && poles[1])) idx.push(b, d, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(facingOut(pos, idx)); g.computeVertexNormals();
  return g;
}
// The faces turned outward, whichever way the grid was walked: the volume they enclose, seen from their middle, is positive.
export function facingOut(pos, idx) {
  let cx = 0, cy = 0, cz = 0, vol = 0; const n = pos.length / 3;
  for (let i = 0; i < pos.length; i += 3) { cx += pos[i] / n; cy += pos[i + 1] / n; cz += pos[i + 2] / n; }
  for (let k = 0; k < idx.length; k += 3) {
    const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3;
    const ax = pos[a] - cx, ay = pos[a + 1] - cy, az = pos[a + 2] - cz, bx = pos[b] - cx, by = pos[b + 1] - cy, bz = pos[b + 2] - cz, dx = pos[c] - cx, dy = pos[c + 1] - cy, dz = pos[c + 2] - cz;
    vol += ax * (by * dz - bz * dy) + ay * (bz * dx - bx * dz) + az * (bx * dy - by * dx);
  }
  if (vol < 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k]; idx[k] = idx[k + 1]; idx[k + 1] = t; }
  return idx;
}
// one normal at a pole, where every column meets
function capNormals(g, rows, w, up) {
  const n = g.attributes.normal;
  for (const [r, s] of [[0, 1], [rows, -1]]) for (let c = 0; c < w; c++) n.setXYZ(r * w + c, 0, s * up, 0);
  return g;
}

/** An ellipsoid; `warp(p)` (unit direction in, moved in place after scaling) sculpts it. */
export function ball(rx, ry = rx, rz = rx, { seg = 20, rings = 14, warp = null } = {}) {
  seg = cut(seg, 8); rings = cut(rings, 6);
  const p = new THREE.Vector3();
  return capNormals(fromGrid(rings, seg, (u, v) => {
    const th = u * Math.PI, ph = v * TAU, s = Math.sin(th);
    p.set(-Math.cos(ph) * s * rx, Math.cos(th) * ry, Math.sin(ph) * s * rz);
    if (warp) warp(p, rx, ry, rz);
    return p;
  }, true, [true, true]), rings, seg, 1);
}

/** A surface of revolution about Y from [[r, y], ...], top to bottom or bottom to top. sx, sz squash it; arc < TAU leaves a gap centred on -Z (the front). */
export function revolve(profile, { seg = 24, sx = 1, sz = 1, arc = TAU, warp = null, smooth = 0 } = {}) {
  seg = cut(seg, 10); if (detail < 1 && smooth > 1) smooth = 1;
  let pts = profile[0][1] < profile[profile.length - 1][1] ? [...profile].reverse() : profile;
  if (smooth) pts = new THREE.CatmullRomCurve3(pts.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal').getPoints((pts.length - 1) * smooth).map((q, i, a) => [i === 0 || i === a.length - 1 ? pts[i && pts.length - 1][0] : Math.max(0.01, q.x), q.y]);
  const full = arc >= TAU - 1e-6;
  const p = new THREE.Vector3(), n = pts.length - 1, from = Math.PI * 1.5 + (TAU - arc) / 2;   // angle 3π/2 = -Z
  return fromGrid(n, seg, (u, v) => {
    const [r, y] = pts[Math.round(u * n)], a = from - (full ? Math.PI : 0) + v * arc;
    p.set(Math.cos(a) * r * sx, y, Math.sin(a) * r * sz);
    if (warp) warp(p);
    return p;
  }, full, [pts[0][0] === 0, pts[n][0] === 0]);
}

/** A tapered tube along a quadratic curve p0 → p2 bent toward p1. widths: r(u); flat: thickness / width; out: the direction its thin side faces. */
export function tube(p0, p1, p2, radius, { flat = 1, out = [0, 0, 1], seg = 8, rows = 8, tip = true, square = 0 } = {}) {
  seg = cut(seg, 6); rows = cut(rows, Math.min(rows, 6));
  const a = v3(p0), b = v3(p1), c = v3(p2), curve = new THREE.QuadraticBezierCurve3(a, b, c);
  const o = v3(out).clone().normalize(), P = new THREE.Vector3(), T = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), q = new THREE.Vector3();
  const r = typeof radius === 'function' ? radius : () => radius;
  const g = fromGrid(rows, seg, (u, v) => {
    curve.getPoint(u, P); curve.getTangent(u, T);
    S.crossVectors(T, o); if (S.lengthSq() < 1e-6) S.set(1, 0, 0); S.normalize(); N.crossVectors(S, T).normalize();
    const w = r(u), t = v * TAU, k = square ? 1 / Math.pow(Math.pow(Math.abs(Math.cos(t)), 2 + square * 6) + Math.pow(Math.abs(Math.sin(t)), 2 + square * 6), 1 / (2 + square * 6)) : 1;
    return q.copy(P).addScaledVector(S, -Math.cos(t) * w * k).addScaledVector(N, Math.sin(t) * w * flat * k);
  }, true);
  if (!tip) return capped(g, rows, seg);
  return g;
}
// close both ends of a tube with a fan
function capped(g, rows, seg) {
  // the side faces' edge along each end ring is walked backwards by the cap, so both turn the same way
  const pos = Array.from(g.attributes.position.array), idx = Array.from(g.index.array), forward = idx.slice(0, 3).includes(0) && (idx.indexOf(1) - idx.indexOf(0) + 3) % 3 === 1;
  for (const [r, flip] of [[0, forward], [rows, !forward]]) {
    const base = pos.length / 3; let x = 0, y = 0, z = 0;
    for (let c = 0; c < seg; c++) { const i = (r * seg + c) * 3; pos.push(pos[i], pos[i + 1], pos[i + 2]); x += pos[i]; y += pos[i + 1]; z += pos[i + 2]; }
    pos.push(x / seg, y / seg, z / seg);
    for (let c = 0; c < seg; c++) { const d = (c + 1) % seg; idx.push(...(flip ? [base + c, base + seg, base + d] : [base + d, base + seg, base + c])); }
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(facingOut(pos, idx)); o.computeVertexNormals();
  return o;
}

/** A hair lock: full near the root, drawn to a point. */
export const lock = (p0, p1, p2, w, { flat = 0.6, out = [0, 0, 1], seg = 7, rows = 7 } = {}) =>
  tube(p0, p1, p2, (u) => w * Math.pow(Math.max(0, 1 - u), 0.72) * (0.8 + 0.75 * u), { flat, out, seg, rows });

/** A box with soft edges: a superellipsoid, smooth all over (so its outline is closed). k 2 = ellipsoid, 8 = nearly a box. */
export function pillow(w, h, d, { k = 5, seg = 24, rings = 12 } = {}) {
  seg = cut(seg, 12); rings = cut(rings, 6);
  const p = new THREE.Vector3(), se = (c, e) => Math.sign(c) * Math.pow(Math.abs(c), e), e = 2 / k;
  return capNormals(fromGrid(rings, seg, (u, v) => {
    const th = u * Math.PI, ph = v * TAU + Math.PI / 4, s = se(Math.sin(th), e);
    return p.set(-se(Math.cos(ph), e) * s * w / 2, se(Math.cos(th), e) * h / 2, se(Math.sin(ph), e) * s * d / 2);
  }, true, [true, true]), rings, seg, 1);
}

/** A ring of radius r and thickness t about Y, closed all round. */
export function hoop(r, t, seg = 32) {
  seg = cut(seg, 14);
  const n = 8, g = new THREE.TorusGeometry(r, t, n, seg).rotateX(Math.PI / 2);
  g.deleteAttribute('uv');
  // weld the seams, so the outline closes
  const P = g.attributes.position, w = seg, pos = [], idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < w; i++) { const k = j * (seg + 1) + i; pos.push(P.getX(k), P.getY(k), P.getZ(k)); }
  for (let j = 0; j < n; j++) for (let i = 0; i < w; i++) { const a = j * w + i, b = j * w + (i + 1) % w, c = ((j + 1) % n) * w + i, d = ((j + 1) % n) * w + (i + 1) % w; idx.push(a, b, c, b, d, c); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); o.computeVertexNormals();
  const N = o.attributes.normal, x = pos[0], out = Math.sign(N.getX(0) * x) || 1;   // the first ring point is the outermost: its normal looks outward
  if (out < 0) { for (let k = 0; k < idx.length; k += 3) { const q = idx[k]; idx[k] = idx[k + 1]; idx[k + 1] = q; } o.setIndex(idx); o.computeVertexNormals(); }
  return o;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), PV = new THREE.Vector3(), SV = new THREE.Vector3();
/** Move a geometry in place; a mirrored one (negative scale) keeps its faces outward. */
export function put(g, at = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
  const s = Array.isArray(scale) ? scale : [scale, scale, scale];
  g.applyMatrix4(M.compose(PV.set(...at), Q.setFromEuler(E.set(...rot)), SV.set(...s)));
  if (s[0] * s[1] * s[2] < 0) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } }
  return g;
}

/**
 * Collects parts into one skinned geometry. bones: names in skeleton order. A part's colour is a slot name of the
 * palette (so 꾸미기 can repaint it) or a hex number. bone: a name, or skin(p) -> [bone, bone, weight of the second].
 * shade(p, n): a factor on the colour. occluders [{c, r}] darken whatever faces them closely (head over chest, chest
 * beside arm): the soft contact shade the drawings have.
 */
export class Sculpt {
  constructor(bones, { occluders = [] } = {}) {
    this.bones = new Map(bones.map((b, i) => [b, i])); this.occ = occluders;
    this.pos = []; this.nor = []; this.idx = []; this.si = []; this.sw = []; this.shade = []; this.parts = []; this.ink = [];
  }

  add(g, color, bone, { skin = null, shade = null, ao = 1, ink = 1 } = {}) {
    const P = g.attributes.position, N = g.attributes.normal, start = this.pos.length / 3, p = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
      if (n.lengthSq() < 0.25) n.set(0, 1, 0);   // a vertex of nothing but flat triangles: shaders may not normalize a zero
      this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z);
      const [a, b, w] = skin ? skin(p) : [bone, bone, 0];
      this.si.push(this._bone(a), this._bone(b), 0, 0); this.sw.push(1 - w, w, 0, 0);
      let dark = 0;
      for (const o of this.occ) {
        d.set(o.c[0], o.c[1], o.c[2]).sub(p); const l = d.length();
        if (l <= o.r * 1.02 || o.not === (skin ? a : bone)) continue;
        dark += Math.max(0, n.dot(d) / l) * (o.r * o.r) / (l * l);
      }
      this.shade.push((shade ? shade(p, n) : 1) * (1 - Math.min(0.42, dark * 0.62) * ao));
      this.ink.push(ink);
    }
    for (const i of g.index.array) this.idx.push(i + start);
    this.parts.push({ color, start, count: P.count });
    g.dispose();
    return this;
  }
  _bone(name) { const i = this.bones.get(name); if (i === undefined) throw new Error('no bone ' + name); return i; }

  build() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3));
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', f(this.sw, 4));
    g.setAttribute('ink', f(this.ink, 1));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.pos.length), 3)); g.setIndex(this.idx);
    g.userData = { parts: this.parts, shade: Float32Array.from(this.shade) };
    return g;
  }
}

const C = new THREE.Color();
/** Paint a built geometry from a palette {slot: hex}; slots that are plain numbers paint themselves. */
export function paint(g, palette) {
  const { parts, shade } = g.userData, c = g.attributes.color;
  for (const { color, start, count } of parts) {
    const hex = typeof color === 'number' ? color : palette[color];
    if (hex === undefined) throw new Error('no colour for ' + color);
    C.set(hex);
    for (let i = start; i < start + count; i++) { const s = shade[i]; c.setXYZ(i, C.r * s, C.g * s, C.b * s); }
  }
  c.needsUpdate = true;
  return g;
}
