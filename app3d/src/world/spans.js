// The bridges over wide water (sim/spans.js) as meshes: the deck with the road's own colours and marks, its sides, the
// railings and the piers. One mesh for each, so that those out of sight cost nothing. Meshes are in render space.
import * as THREE from 'three';
import { clouded, airUniforms } from '../render/air.js';
import { CX, CY } from '../frame.js';
import { ROAD } from './paint.js';

const THICK = 1.5, PANEL = 6, PIER = 26, DEEP = 9;   // THICK: m of deck; PANEL: from post to post; PIER: from pier to pier; DEEP: m they go under the water
const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary']), LINED = new Set([...MAJOR, 'tertiary']), DASHED = new Set(['tertiary', 'unclassified', 'residential']);
const COLOURS = new Map(), colour = (c) => { let v = COLOURS.get(c); if (!v) COLOURS.set(c, v = new THREE.Color(c)); return v; };

/** The strips of a deck from its left edge to its right: [from, to, colour, the colour between two dashes]. */
function strips({ kind, width, half, wood }) {
  if (wood) return [[-half, -half + 0.8, '#7c6243'], [-half + 0.8, half - 0.8, '#b08c5e', '#a07c50'], [half - 0.8, half, '#7c6243']];
  const w = width / 2, road = ROAD[kind][1], out = [[-half, -w, '#bdb8ac']], line = LINED.has(kind) ? w - 1.35 : 0;
  const mid = MAJOR.has(kind) ? [-0.4, 0.4, '#eac84a'] : DASHED.has(kind) ? [-0.35, 0.35, '#f0efe8', road] : null;
  const right = [[mid ? mid[1] : 0, line ? line - 0.25 : w, road], ...(line ? [[line - 0.25, line + 0.25, '#dfe0da'], [line + 0.25, w, road]] : [])];
  out.push(...right.map(([a, b, c]) => [-b, -a, c]).reverse(), ...(mid ? [mid] : []), ...right, [w, half, '#bdb8ac']);
  return out.filter(([a, b]) => b - a > 0.01);
}

/** One bridge's triangles -> {position, normal, color} (render space). over(x, y): another deck or road there, so no railing. */
export function spanShape(span, over = () => false) {
  const pos = [], nor = [], col = [], u = new THREE.Vector3(), v = new THREE.Vector3();
  const quad = (a, b, c, d, tint) => {   // seen from where a, b, c, d run anticlockwise
    u.subVectors(b, a); v.subVectors(d, a); u.cross(v); if (u.lengthSq() < 1e-9) { u.subVectors(c, b); v.subVectors(d, c); u.cross(v); } u.normalize(); const t = colour(tint);
    for (const p of [a, b, c, a, c, d]) { pos.push(p.x, p.y, p.z); nor.push(u.x, u.y, u.z); col.push(t.r, t.g, t.b); }
  };
  const P = span.pts, at = (s, o, y) => new THREE.Vector3(s.x + s.nx * o - CX, y, s.y + s.ny * o - CY), under = (s) => (s.water === null ? Math.min(s.top - THICK, s.low - 0.6) : s.top - THICK);
  // a beam from station a to station b, w m wide round `o` across, from lo to hi over the deck
  const beam = (a, b, o, w, lo, hi, tint) => {
    const [A, B] = [a, b].map((s) => [at(s, o - w / 2, s.top + lo), at(s, o + w / 2, s.top + lo), at(s, o + w / 2, s.top + hi), at(s, o - w / 2, s.top + hi)]);
    quad(A[3], A[2], B[2], B[3], tint); quad(A[2], A[1], B[1], B[2], tint); quad(A[0], A[3], B[3], B[0], tint);
  };
  const box = (s, o, along, w, lo, hi, tint) => {   // upright, square to the road
    const f = [s.ny, -s.nx], l = Math.hypot(...f) || 1, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [s.x + s.nx * o + f[0] / l * along / 2 * i + s.nx / l * w / 2 * j - CX, s.y + s.ny * o + f[1] / l * along / 2 * i + s.ny / l * w / 2 * j - CY]);
    const q = (y) => c.map(([x, z]) => new THREE.Vector3(x, y, z)), L = q(lo), H = q(hi);
    quad(H[0], H[3], H[2], H[1], tint); for (let k = 0; k < 4; k++) quad(L[k], H[k], H[(k + 1) % 4], L[(k + 1) % 4], tint);
  };
  const lanes = strips(span), side = span.wood ? '#6f573a' : '#a8a396';
  for (let k = 1; k < P.length; k++) {
    const a = P[k - 1], b = P[k], mid = (a.d + b.d) / 2 - span.from, dash = span.wood ? Math.floor(mid / 2.5) % 2 === 0 : mid % 13 < 5;
    const hid = [-1, 1].map((s) => over((a.x + b.x) / 2 + (a.nx + b.nx) / 2 * s * (span.half - 0.4), (a.y + b.y) / 2 + (a.ny + b.ny) / 2 * s * (span.half - 0.4)));   // this edge lies in the middle of another deck
    lanes.forEach(([l, r, c, gap], i) => quad(at(a, l, a.top), at(a, r, a.top), at(b, r, b.top), at(b, l, b.top), (i === 0 && hid[0]) || (i === lanes.length - 1 && hid[1]) ? lanes[1][2] : gap && !dash ? gap : c));
    for (const s of [-1, 1]) { const h = span.half * s, q = [at(a, h, a.top), at(b, h, b.top), at(b, h, under(b)), at(a, h, under(a))]; quad(...(s > 0 ? [q[0], q[3], q[2], q[1]] : q), side); }
    quad(at(a, span.half, under(a)), at(a, -span.half, under(a)), at(b, -span.half, under(b)), at(b, span.half, under(b)), side);
  }
  for (const [s, turn] of [[P[0], false], [P[P.length - 1], true]]) { const q = [at(s, -span.half, s.top), at(s, -span.half, under(s)), at(s, span.half, under(s)), at(s, span.half, s.top)]; quad(...(turn ? [q[0], q[1], q[2], q[3]] : [q[3], q[2], q[1], q[0]]), side); }
  // between the stations: whatever lies `d` m along
  const on = (d) => { let k = 1; while (k < P.length - 1 && P[k].d < d) k++; const a = P[k - 1], b = P[k], t = Math.max(0, Math.min(1, (d - a.d) / (b.d - a.d || 1))), m = (i) => a[i] + (b[i] - a[i]) * t; return { x: m('x'), y: m('y'), nx: m('nx'), ny: m('ny'), top: m('top'), water: a.water ?? b.water, d }; };
  const from = P[0].d, long = P[P.length - 1].d - from, n = Math.max(1, Math.round(long / PANEL)), rail = span.wood ? '#a87443' : '#dcd8cd', post = span.wood ? '#946336' : '#d2cec2';
  for (const s of [-1, 1]) {
    const o = s * (span.half - 0.45), clear = Array.from({ length: n + 1 }, (_, i) => { const q = on(from + long * i / n); return over(q.x + q.nx * o, q.y + q.ny * o) ? null : q; });
    for (let i = 0; i <= n; i++) {
      const a = clear[i], b = clear[i + 1]; if (!a) continue;
      box(a, o, 0.62, 0.62, a.top - 0.1, a.top + 3.7, post);
      if (b) { beam(a, b, o, 0.8, 0, 0.75, rail); beam(a, b, o, 0.3, 1.97, 2.23, rail); beam(a, b, o, 0.42, 3.18, 3.52, rail); }
    }
  }
  for (let i = 1, m = Math.max(2, Math.round(long / PIER)); i < m; i++) { const q = on(from + long * i / m); if (q.water !== null) box(q, 0, span.wood ? 0.9 : 2.4, span.half * (span.wood ? 1.9 : 1.5), q.water - DEEP, q.top - THICK + 0.05, span.wood ? '#6f573a' : '#9c978a'); }
  return { position: new Float32Array(pos), normal: new Float32Array(nor), color: new Float32Array(col) };
}

export class SpanLayer {
  // spans: sim/spans.js Spans
  constructor(scene, spans) {
    this.scene = scene; this.group = new THREE.Group(); this.group.name = 'spans';
    this.material = clouded(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 })); this.material.onBeforeCompile = airUniforms;
    this.spans = spans; this.left = [...spans.list].sort((a, b) => b.pts.length - a.pts.length);
    scene.add(this.group); if (this.left.length) this._build(this.left.length - 1);   // the smallest at once, for the shaders; the rest between the frames
  }
  _build(i) {
    const [s] = this.left.splice(i, 1), { position, normal, color } = spanShape(s, (x, y) => this.spans.topAt(x, y, s) !== null), g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries({ position, normal, color })) g.setAttribute(n, new THREE.BufferAttribute(a, 3));
    const m = new THREE.Mesh(g, this.material); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.span = s; this.group.add(m);
  }
  /** One more bridge, the nearest to (x, y) (game frame) first. */
  update(x, y) {
    if (!this.left.length) return; let best = 0, d = Infinity;
    this.left.forEach((s, i) => { const p = s.pts[s.pts.length >> 1], e = Math.hypot(p.x - x, p.y - y); if (e < d) { d = e; best = i; } }); this._build(best);
  }
  dispose() { this.scene.remove(this.group); for (const m of this.group.children) m.geometry.dispose(); this.material.dispose(); }
}
