// Building meshes (real, homes.json and filler), per-2 km chunks, facade/night textures, see-through hole shader.
// Footprints are game frame (x east, y south); meshes are built in render space via toRender / field.renderY.
import * as THREE from 'three';
import { toRender } from '../frame.js';
import { createCollider, inRing, ringArea, bboxOf } from '../sim/collider.js';
import { roadClearance } from '../sim/roads.js';

const CHUNK = 2000, FAR = 12000;
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function buildingHeight(t, area, seed) {
  const lv = parseFloat(t['building:levels'] ?? t.levels);
  if (lv) return lv * 3.2 + 1;
  const ht = parseFloat(t.height);
  if (ht) return ht;
  const r = hash(seed), b = t.building;
  if (b === 'apartments') return 42 + r * 30;
  if (['commercial', 'retail', 'office'].includes(b)) return 14 + r * 22;
  if (['public', 'civic', 'theatre', 'government'].includes(b)) return 16 + r * 12;
  if (['school', 'kindergarten', 'university'].includes(b)) return 10 + r * 6;
  if (['house', 'detached'].includes(b)) return 6 + r * 2;
  if (['industrial', 'hangar', 'warehouse', 'greenhouse'].includes(b)) return 7 + r * 4;
  return area > 3000 ? 16 + r * 14 : area > 800 ? 9 + r * 10 : 6 + r * 4;
}

function wallColor(b) {
  return b === 'apartments' ? '#f1ede4' : ['commercial', 'retail'].includes(b) ? '#d7dde2'
    : ['public', 'civic', 'government'].includes(b) ? '#e6e0d3' : b === 'school' ? '#e8d9c4' : '#e2ddd2';
}

// slab apartments facing south in large residential land, houses in small, commercial blocks
export function fillerBuildings(features, realRings, places, roads) {
  const out = [], grid = new Map(), key = (i, j) => i * 100000 + j, G = 100;
  // the real buildings' boxes, in cells of 200 m: near(x0, y0, x1, y1) -> those that may touch the box
  const B = 200, boxes = new Map(), each = (x0, y0, x1, y1, fn) => { for (let i = Math.floor(x0 / B); i <= Math.floor(x1 / B); i++) for (let j = Math.floor(y0 / B); j <= Math.floor(y1 / B); j++) if (fn(key(i, j))) return true; return false; };
  for (const r of realRings) { const b = bboxOf(r); each(...b, (k) => { if (!boxes.has(k)) boxes.set(k, []); boxes.get(k).push(b); }); }
  const freeOf = (x0, y0, x1, y1) => {
    if (each(x0 - 6, y0 - 6, x1 + 6, y1 + 6, (k) => (boxes.get(k) || []).some((b) => x0 < b[2] + 6 && x1 > b[0] - 6 && y0 < b[3] + 6 && y1 > b[1] - 6))) return false;
    for (let i = Math.floor((x0 - 4) / G); i <= Math.floor((x1 + 4) / G); i++)
      for (let j = Math.floor((y0 - 4) / G); j <= Math.floor((y1 + 4) / G); j++)
        for (const o of grid.get(key(i, j)) || [])
          if (x0 < o.bb[2] + 4 && x1 > o.bb[0] - 4 && y0 < o.bb[3] + 4 && y1 > o.bb[1] - 4) return false;
    return true;
  };
  const push = (o) => {
    out.push(o);
    for (let i = Math.floor(o.bb[0] / G); i <= Math.floor(o.bb[2] / G); i++)
      for (let j = Math.floor(o.bb[1] / G); j <= Math.floor(o.bb[3] / G); j++) {
        const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o);
      }
  };
  for (const f of features) {
    const t = f.tags;
    if (!['residential', 'commercial', 'retail'].includes(t.landuse)) continue;
    const p = f.points;
    if (p.length < 4 || Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) > 0.5) continue;
    const bb = f.bounds || bboxOf(p), area = Math.abs(ringArea(p));
    const urban = area > 40000 && t.landuse === 'residential', commercial = t.landuse !== 'residential';
    const inside = new Set(); each(...bb, (k) => { for (const b of boxes.get(k) || []) if (inRing((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, p)) inside.add(b); return inside.size >= 3; });
    if (inside.size >= 3) continue;
    const L = commercial ? 26 : urban ? 52 : 12, Wd = commercial ? 22 : urban ? 15 : 9;
    const gxs = commercial ? 40 : urban ? 74 : 24, gys = commercial ? 38 : urban ? 58 : 21;
    for (let y = bb[1] + gys / 2; y < bb[3]; y += gys) for (let x = bb[0] + gxs / 2; x < bb[2]; x += gxs) {
      const jx = x + (hash(x * 0.13 + y) - 0.5) * (urban ? 6 : 8), jy = y + (hash(y * 0.17 + x) - 0.5) * (urban ? 4 : 8);
      const x0 = jx - L / 2, x1 = jx + L / 2, y0 = jy - Wd / 2, y1 = jy + Wd / 2;
      if (![[x0, y0], [x1, y0], [x1, y1], [x0, y1], [jx, jy]].every((q) => inRing(q[0], q[1], p))) continue;
      if (roads.clearance(jx, jy) < (urban ? 22 : 9) || roads.clearance(x0, jy) < 6 || roads.clearance(x1, jy) < 6) continue;
      if (!freeOf(x0, y0, x1, y1)) continue;
      if (places.some((q) => q.x > x0 - 40 && q.x < x1 + 40 && q.y > y0 - 40 && q.y < y1 + 40)) continue;
      const s = jx * 1.3 + jy;
      const h = commercial ? 15 + hash(s) * 24 : urban ? 40 + hash(s) * 36 : 5.5 + hash(s) * 2.5;
      const color = urban ? ['#f2efe7', '#ebe6da', '#f4f0e6', '#e8e2d4'][Math.floor(hash(s * 3) * 4)]
        : commercial ? ['#d9dfe4', '#e3ddd1', '#cfd8de'][Math.floor(hash(s * 5) * 3)]
        : ['#e9dfcc', '#d9cdb8', '#efe7d6', '#d6dcdf'][Math.floor(hash(s * 7) * 4)];
      push({ ring: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], h, color, bb: [x0, y0, x1, y1], seed: s });
    }
  }
  return out;
}

// ---- meshes: a growing buffer of flat-shaded triangles (position, uv, normal and colour in bytes)
export class Mesher {
  constructor() { this.n = 0; this.size(1536); }
  size(cap) {
    const grow = (T, k, old) => { const a = new T(cap * k); if (old) a.set(old.subarray(0, this.n * k)); return a; };
    this.pos = grow(Float32Array, 3, this.pos); this.uv = grow(Float32Array, 2, this.uv); this.nor = grow(Int8Array, 3, this.nor); this.col = grow(Uint8Array, 3, this.col); this.cap = cap;
  }
  // a convex face given by its corners [X, Y, Z] in order, uvs [[u, v]...] or one [u, v] for all, turned to look along `out`
  face(pts, uvs, color, out) {
    const [a, b, c] = pts, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1, flip = nx * out[0] + ny * out[1] + nz * out[2] < 0;
    nx = nx / l * (flip ? -127 : 127); ny = ny / l * (flip ? -127 : 127); nz = nz / l * (flip ? -127 : 127);
    const one = typeof uvs[0] === 'number';
    if (this.n + (pts.length - 2) * 3 > this.cap) this.size(this.cap * 2);
    for (let k = 1; k < pts.length - 1; k++) for (const m of flip ? [0, k + 1, k] : [0, k, k + 1]) {
      const p = pts[m], t = one ? uvs : uvs[m], n = this.n++;
      this.pos[n * 3] = p[0]; this.pos[n * 3 + 1] = p[1]; this.pos[n * 3 + 2] = p[2]; this.uv[n * 2] = t[0]; this.uv[n * 2 + 1] = t[1];
      this.nor[n * 3] = nx; this.nor[n * 3 + 1] = ny; this.nor[n * 3 + 2] = nz; this.col[n * 3] = color[0]; this.col[n * 3 + 1] = color[1]; this.col[n * 3 + 2] = color[2];
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), A = (a, k, norm) => new THREE.BufferAttribute(a.slice(0, this.n * k), k, norm);
    g.setAttribute('position', A(this.pos, 3)); g.setAttribute('uv', A(this.uv, 2)); g.setAttribute('normal', A(this.nor, 3, true)); g.setAttribute('color', A(this.col, 3, true));
    return g;
  }
}

const tint = (() => { const seen = new Map(), c = new THREE.Color(); return (hex) => { let v = seen.get(hex); if (!v) { c.set(hex); seen.set(hex, v = [c.r, c.g, c.b].map((q) => Math.round(q * 255))); } return v; }; })();
const pick = (list, r) => list[Math.floor(r * list.length) % list.length];
const BLANK = [0.03, 0.97];   // a spot of the facade picture with no window: plain walls and roofs
const UP = [0, 1, 0];
const ROOFS = ['#a8553f', '#4f7299', '#5f8067', '#8b5a44', '#5c6b78', '#b8694c', '#3f6b9c'], FLAT = ['#8d949a', '#9aa09a', '#7f8a86', '#a09a90'], METAL = ['#4b7db0', '#4b7db0', '#5a9379', '#b0604f', '#98a2a8'];
const WALLS = { house: ['#f0e6d4', '#e6d9c3', '#f4efe4', '#dfe3dc', '#ead2c0', '#d9cbb5'], shop: ['#e4e2dc', '#d9dfe4', '#ecdfcd', '#cfd8de', '#e6d2c4', '#f0ece2'], barn: ['#c9cfd0', '#dcdfdc', '#b9c0bf'], factory: ['#e8ecee', '#dfe5e8', '#e9e4da'] };
const SIGNS = ['#e0503f', '#2f79c4', '#f0b02e', '#3f9b62', '#8a5fc0', '#ef7f39'];

// walls with windows (`bare`: without), from `base` up to `top`
function walls(out, R, base, top, color, seed, bare = false) {
  const BAY = 3.6 * 4, FLOOR = 3.1 * 4; let acc = hash(seed) * BAY;
  const v0 = Math.floor(hash(seed * 1.9) * 4) / 4, v1 = v0 + (top - base) / FLOOR;
  for (let i = 0; i < R.length; i++) {
    const a = R[i], b = R[(i + 1) % R.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.05) continue;
    const u0 = acc / BAY, u1 = (acc + len) / BAY; acc += len;
    out.face([[a[0], base, a[1]], [b[0], base, b[1]], [b[0], top, b[1]], [a[0], top, a[1]]], bare ? BLANK : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], color, [a[1] - b[1], 0, b[0] - a[0]]);
  }
}

// a flat roof over any outline
function lid(out, R, top, color) {
  for (const t of THREE.ShapeUtils.triangulateShape(R.map((p) => new THREE.Vector2(p[0], p[1])), [])) out.face(t.map((k) => [R[k][0], top, R[k][1]]), BLANK, color, UP);
}

// a ridged roof over four corners, R[0] -> R[1] a long side: the ridge `rise` m over the eaves, `eave` m of overhang
function ridge(out, R, top, rise, eave, roof, wall) {
  const [a, b, c, d] = R, lx = b[0] - a[0], lz = b[1] - a[1], L = Math.hypot(lx, lz) || 1, sx = d[0] - a[0], sz = d[1] - a[1], S = Math.hypot(sx, sz) || 1;
  const ex = lx / L * eave, ez = lz / L * eave, fx = sx / S * eave, fz = sz / S * eave, low = top - rise * eave / (S / 2), y = top + rise;
  const m0 = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], m1 = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], r0 = [m0[0] - ex, y, m0[1] - ez], r1 = [m1[0] + ex, y, m1[1] + ez];
  out.face([[a[0] - ex - fx, low, a[1] - ez - fz], [b[0] + ex - fx, low, b[1] + ez - fz], r1, r0], BLANK, roof, UP);
  out.face([[c[0] + ex + fx, low, c[1] + ez + fz], [d[0] - ex + fx, low, d[1] - ez + fz], r0, r1], BLANK, roof.map((v) => v * 0.93), UP);
  out.face([[b[0], top, b[1]], [c[0], top, c[1]], [m1[0], y - 0.05, m1[1]]], BLANK, wall, [lx, 0, lz]);
  out.face([[d[0], top, d[1]], [a[0], top, a[1]], [m0[0], y - 0.05, m0[1]]], BLANK, wall, [-lx, 0, -lz]);
}

// a plastic tunnel along R[0] -> R[1]
function tunnel(out, R, base, h, color) {
  const [a, b, c, d] = R, N = 6, at = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], arc = [];
  for (let k = 0; k <= N; k++) { const w = Math.PI * k / N; arc.push([(1 - Math.cos(w)) / 2, base + 1.2 + h * Math.sin(w)]); }
  const shade = color.map((v) => v * 0.94), end = (p, q, dir) => out.face([[p[0], base, p[1]], ...arc.map(([t, y]) => { const g = at(p, q, t); return [g[0], y, g[1]]; }), [q[0], base, q[1]]], BLANK, shade, dir);
  for (let k = 0; k < N; k++) {
    const [t0, y0] = arc[k], [t1, y1] = arc[k + 1], p0 = at(a, d, t0), p1 = at(a, d, t1), q0 = at(b, c, t0), q1 = at(b, c, t1), m = (t0 + t1) / 2 - 0.5;
    out.face([[p0[0], y0, p0[1]], [q0[0], y0, q0[1]], [q1[0], y1, q1[1]], [p1[0], y1, p1[1]]], BLANK, k % 2 ? color : shade, [(d[0] - a[0]) * m, 1, (d[1] - a[1]) * m]);
  }
  end(a, d, [a[0] - b[0], 0, a[1] - b[1]]); end(b, c, [b[0] - a[0], 0, b[1] - a[1]]);
}

// the outline in render space, wound so that every wall looks out, its open form; and the ground under it
function footing(field, ring) {
  const r = ring.slice();
  if (Math.hypot(r[0][0] - r.at(-1)[0], r[0][1] - r.at(-1)[1]) < 0.5) r.pop();
  if (r.length < 3) return null;
  if (ringArea(r) < 0) r.reverse();
  let lo = Infinity, hi = -Infinity;
  for (const p of r) { const y = field.renderY(p[0], p[1]); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  return { R: r.map((p) => toRender(p[0], p[1])), lo, hi };
}
const longFirst = (R) => (Math.hypot(R[1][0] - R[0][0], R[1][1] - R[0][1]) >= Math.hypot(R[2][0] - R[1][0], R[2][1] - R[1][1]) ? R : [R[1], R[2], R[3], R[0]]);
const shortSide = (R) => Math.hypot(R[2][0] - R[1][0], R[2][1] - R[1][1]);

function addBuilding(out, field, ring, height, color, seed, gable = false) {
  const F = footing(field, ring); if (!F) return;
  const base = F.lo - 1.2, top = F.lo + height, wall = tint(color), roof = tint(pick(height < 12 ? ROOFS : FLAT, hash(seed * 2.3)));
  const R = gable && F.R.length === 4 ? longFirst(F.R) : F.R;
  walls(out, R, base, top, wall, seed);
  if (gable && R.length === 4) ridge(out, R, top, Math.min(4.5, shortSide(R) * 0.32), 0.7, roof, wall); else lid(out, R, top, roof);
}

// a building of homes.json; on a slope its walls start at the lowest corner and rise h over the middle height
export function addHome(out, field, o, seed) {
  const F = footing(field, o.ring); if (!F) return;
  const base = F.lo - 1.2, top = (F.lo + F.hi) / 2 + o.h, four = F.R.length === 4, R = four ? longFirst(F.R) : F.R, r = hash(seed * 2.3);
  if (o.kind === 'greenhouse' && four) { tunnel(out, R, base, o.h, tint(r < 0.5 ? '#eef3f1' : '#e4ecea')); return; }
  const wall = tint(pick(WALLS[o.kind] || WALLS.house, hash(seed * 7.1))), bare = o.kind === 'barn' || o.kind === 'factory';
  walls(out, R, base, top, wall, seed, bare);
  if (!four || o.kind === 'shop') lid(out, R, top, tint(pick(FLAT, r)));
  else if (bare) ridge(out, R, top, shortSide(R) * (o.kind === 'barn' ? 0.2 : 0.11), 0.9, tint(pick(METAL, r)), wall);
  else ridge(out, R, top, Math.min(4.5, shortSide(R) * 0.32), 0.7, tint(pick(ROOFS, r)), wall);
  if (o.kind === 'shop' && o.h > 6.5) {   // a sign band over the ground floor
    const y = (F.lo + F.hi) / 2 + 3.1, sign = tint(pick(SIGNS, hash(seed * 3.7)));
    for (let i = 0; i < R.length; i++) {
      const a = R[i], b = R[(i + 1) % R.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 7) continue;
      const nx = (a[1] - b[1]) / l, nz = (b[0] - a[0]) / l, p = (t) => [a[0] + (b[0] - a[0]) * t + nx * 0.18, a[1] + (b[1] - a[1]) * t + nz * 0.18], u = p(0.06), v = p(0.94);
      out.face([[u[0], y, u[1]], [v[0], y, v[1]], [v[0], y + 1.5, v[1]], [u[0], y + 1.5, u[1]]], BLANK, sign, [nx, 0, nz]);
    }
  }
}

// window walls: 4 bays x 4 floors per repeat; emissive = lit windows
export function facadeTextures(low = false) {
  const S = low ? 256 : 512, c = document.createElement('canvas'), e = document.createElement('canvas');
  c.width = c.height = e.width = e.height = S;
  const g = c.getContext('2d'), ge = e.getContext('2d');
  g.fillStyle = '#eeeae1'; g.fillRect(0, 0, S, S); ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S);
  const bw = S / 4, fh = S / 4;
  for (let fy = 0; fy < 4; fy++) for (let bx = 0; bx < 4; bx++) {
    const x = bx * bw, y = fy * fh;
    g.fillStyle = '#d9d3c6'; g.fillRect(x, y + fh * 0.86, bw, fh * 0.14);
    g.fillStyle = '#5d7387'; g.fillRect(x + bw * 0.12, y + fh * 0.2, bw * 0.76, fh * 0.56);
    g.fillStyle = '#7f97ab'; g.fillRect(x + bw * 0.12, y + fh * 0.2, bw * 0.76, fh * 0.12);
    g.fillStyle = '#c8c1b2'; g.fillRect(x + bw * 0.49, y + fh * 0.2, bw * 0.03, fh * 0.56);
    g.fillStyle = '#cfc8b8'; g.fillRect(x + bw * 0.08, y + fh * 0.76, bw * 0.84, fh * 0.05);
    const r = hash(fy * 7.3 + bx * 3.1 + 1.7);
    if (r < 0.42) {
      ge.fillStyle = r < 0.2 ? '#ffd9a0' : r < 0.4 ? '#ffc070' : '#f7e6c4';
      ge.fillRect(x + bw * 0.13, y + fh * 0.21, bw * 0.74, fh * 0.54);
    }
  }
  const t = new THREE.CanvasTexture(c), te = new THREE.CanvasTexture(e);
  for (const x of [t, te]) { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = low ? 2 : 8; x.colorSpace = THREE.SRGBColorSpace; }
  return { map: t, emissive: te };
}

// Opens a dithered hole round the line from the camera to the explorer; hole: Buildings#hole.
export function injectHole(sh, hole) {
  Object.assign(sh.uniforms, { uHoleCam: hole.cam, uHolePlayer: hole.player, uHoleR: hole.radius });
  sh.vertexShader = 'varying vec3 vHoleW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  #ifdef USE_INSTANCING\n  vHoleW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\n  vHoleW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
  sh.fragmentShader = 'varying vec3 vHoleW; uniform vec3 uHoleCam; uniform vec3 uHolePlayer; uniform float uHoleR;\n' + sh.fragmentShader.replace('void main() {', `void main() {
  { vec3 seg = uHolePlayer - uHoleCam; float L = length(seg); vec3 dir = seg / max(L, 1e-3); float t = dot(vHoleW - uHoleCam, dir);
    if (t > 0.0 && t < L - 1.5) { float r = length(vHoleW - (uHoleCam + dir * t)), k = smoothstep(uHoleR, uHoleR * .55, r);
      float n = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453); if (k > n) discard; } }`);
}

export class Buildings {
  // homes: homes.json decoded (data/decode.js decodeHomes): more real footprints, then hamlets and farm buildings as decoration
  constructor(scene, field, buildings, features, places = [], { low = false, homes = [], roads = roadClearance(features) } = {}) {
    const real = buildings.filter((b) => b.ring && b.ring.length >= 4);
    const realRings = [...real, ...homes].map((b) => b.ring);
    this.filler = fillerBuildings(features, realRings, places, roads);
    this.rings = [...realRings, ...this.filler.map((b) => b.ring)];
    this.collider = createCollider(this.rings);
    this.realCount = real.length + homes.filter((h) => !h.deco).length;
    this.townRings = [...real, ...this.filler].map((b) => b.ring);   // what counts as town (street lamps): farmhouses and barns do not

    const chunks = new Map();
    const chunkOf = (ring) => {
      const k = Math.floor(ring[0][0] / CHUNK) + ',' + Math.floor(ring[0][1] / CHUNK);
      let c = chunks.get(k);
      if (!c) chunks.set(k, c = { out: new Mesher(), cx: (Math.floor(ring[0][0] / CHUNK) + 0.5) * CHUNK, cy: (Math.floor(ring[0][1] / CHUNK) + 0.5) * CHUNK });
      return c;
    };
    real.forEach((b, i) => {
      const area = Math.abs(ringArea(b.ring)), t = b.tags;
      const small = area < 260 && !t.levels && !t['building:levels'] && !t.height && [undefined, 'yes', 'house', 'detached', 'residential'].includes(t.building);
      addBuilding(chunkOf(b.ring).out, field, b.ring, buildingHeight(t, area, i + 1), wallColor(t.building), i * 9.1, small);
    });
    homes.forEach((o, i) => addHome(chunkOf(o.ring).out, field, o, i * 9.1 + 5));
    for (const b of this.filler) addBuilding(chunkOf(b.ring).out, field, b.ring, b.h, b.color, b.seed, b.h < 9);

    const facade = this.facade = facadeTextures(low);
    const m = this.material = new THREE.MeshStandardMaterial({
      map: facade.map, emissiveMap: facade.emissive, emissive: 0xffffff, emissiveIntensity: 0,
      vertexColors: true, roughness: 0.78, metalness: 0.02,
    });
    this.hole = { cam: { value: new THREE.Vector3() }, player: { value: new THREE.Vector3(1e9, 1e9, 1e9) }, radius: { value: 20 } };
    m.onBeforeCompile = (sh) => injectHole(sh, this.hole);

    this.group = new THREE.Group();
    this.group.name = 'buildings';
    this.chunks = [];
    for (const c of chunks.values()) {
      const g = c.out.geometry(); c.out = null;
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      const [X, Z] = toRender(c.cx, c.cy);
      this.chunks.push({ mesh, X, Z });
      this.group.add(mesh);
    }
    scene.add(this.group);
  }

  update(cam) {
    for (const c of this.chunks) c.mesh.visible = Math.hypot(c.X - cam.x, c.Z - cam.z) < FAR;
  }

  setNight(intensity) { this.material.emissiveIntensity = intensity; }

  setHole(cam, player, radius) {
    this.hole.cam.value.copy(cam);
    this.hole.player.value.copy(player);
    this.hole.radius.value = radius;
  }
}
