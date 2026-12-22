// The buildings of the county (the map's own, homes.json and filler): what stands where, and its meshes. The buildings
// themselves are drawn in chunks of 2 km, the nearest first and the rest between frames once the game runs; what is only
// seen from near by (world/architecture.js adorn) comes and goes in cells of 500 m round the explorer. All of them share
// one material (world/facades.js), so a chunk is one draw.
// Footprints are game frame (x east, y south); meshes are built in render space via toRender / field.renderY.
import * as THREE from 'three';
import { toRender, fromRender } from '../frame.js';
import { createCollider, inRing, ringArea, bboxOf } from '../sim/collider.js';
import { roadClearance } from '../sim/roads.js';
import { describe, draw, adorn, hash } from './architecture.js';
import { facadeArray, facadeMaterial, LAYER } from './facades.js';
import { Mesher } from './mesher.js';
import { raise, outline } from './landmarks.js';
import { advance } from './slices.js';

const CHUNK = 2000, FAR = 12000, CELL = 500, NEAR = 3000;
export const DETAIL = { high: 1100, medium: 850, low: 480 };   // m round the explorer that get the near-by parts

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
      push({ ring: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], h, kind: commercial ? (h > 22 ? 'office' : 'shop') : urban ? 'apt' : 'house', name: '', bb: [x0, y0, x1, y1], seed: s });
    }
  }
  return out;
}

// Opens a dithered hole round the line from the camera to the explorer; hole: Buildings#hole.
export function injectHole(sh, hole) {
  Object.assign(sh.uniforms, { uHoleCam: hole.cam, uHolePlayer: hole.player, uHoleR: hole.radius });
  sh.vertexShader = 'varying vec3 vHoleW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  #ifdef USE_INSTANCING\n  vHoleW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\n  vHoleW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
  sh.fragmentShader = 'varying vec3 vHoleW; uniform vec3 uHoleCam; uniform vec3 uHolePlayer; uniform float uHoleR;\n' + sh.fragmentShader.replace('void main() {', `void main() {
  { vec3 seg = uHolePlayer - uHoleCam; float L = length(seg); vec3 dir = seg / max(L, 1e-3); float t = dot(vHoleW - uHoleCam, dir);
    if (t > 0.0 && t < L - 1.5) { float r = length(vHoleW - (uHoleCam + dir * t)), k = smoothstep(uHoleR, uHoleR * .55, r);
      float n = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453); if (k > n * .72) discard; } }`);
}

const chunkKey = (ring, size) => Math.floor(ring[0][0] / size) * 1000 + Math.floor(ring[0][1] / size);
const LIST = 10;   // buildings a slice of work draws

export class Buildings {
  // homes: homes.json decoded (data/decode.js decodeHomes): more real footprints, then hamlets and farm buildings as
  // decoration; landmarks: data/landmarks.js, the symbolic models beside some places; quality: how fine the facade pictures are and how far the near-by parts reach
  constructor(scene, field, buildings, features, places = [], { quality = 'high', homes = [], landmarks = [], roads = roadClearance(features) } = {}) {
    this.field = field; this.quality = quality;
    const real = buildings.filter((b) => b.ring && b.ring.length >= 4);
    const realRings = [...real, ...homes].map((b) => b.ring);
    this.filler = fillerBuildings(features, realRings, places, roads);
    const marks = landmarks.map((mark) => ({ ring: outline(mark.kind, mark.x, mark.y, mark.turn), mark }));
    this.rings = [...realRings, ...this.filler.map((b) => b.ring), ...marks.map((m) => m.ring)];
    this.collider = createCollider(this.rings);
    this.realCount = real.length + homes.filter((h) => !h.deco).length;
    this.townRings = [...real, ...this.filler].map((b) => b.ring);   // what counts as town (street lamps): farmhouses and barns do not

    // every building, by chunk and by cell; `far` items are described when they are drawn
    this.chunks = []; this.cells = new Map();
    const chunks = new Map(), add = (o) => {
      const k = chunkKey(o.ring, CHUNK); let c = chunks.get(k);
      if (!c) { const [X, Z] = toRender((Math.floor(o.ring[0][0] / CHUNK) + 0.5) * CHUNK, (Math.floor(o.ring[0][1] / CHUNK) + 0.5) * CHUNK); chunks.set(k, c = { items: [], X, Z, mesh: null }); this.chunks.push(c); }
      c.items.push(o); const n = chunkKey(o.ring, CELL), l = this.cells.get(n); if (l) l.items.push(o); else this.cells.set(n, { items: [o], mesh: null });
    };
    real.forEach((b, i) => add({ ring: b.ring, tags: b.tags, i }));
    homes.forEach((o, i) => { add(o); o.seed = i * 9.1 + 5; o.name = ''; });
    for (const b of this.filler) add(b);
    for (const m of marks) add(m);

    this.lit = { value: 0 };
    this.hole = { cam: { value: new THREE.Vector3() }, player: { value: new THREE.Vector3(1e9, 1e9, 1e9) }, radius: { value: 20 } };
    this.facades = facadeArray(quality === 'high' ? 512 : 256);
    this.material = facadeMaterial(this.facades, this.lit, (sh) => injectHole(sh, this.hole));
    this.group = new THREE.Group(); this.group.name = 'buildings';
    // one small face under the ground: with it the shader is made while the rest still loads
    const first = new Mesher(4); first.use(LAYER.PLAIN).face([[0, -900, 0], [1, -900, 0], [1, -900, 1]], [[0, 0], [1, 0], [1, 1]], [255, 255, 255], [0, 1, 0]);
    this.group.add(this._mesh(first, true));
    this.near = new Map(); this.job = null; this.nearJob = null; this.waiting = this.chunks.slice();
    scene.add(this.group);
  }

  _mesh(out, cast) {
    const g = out.geometry(); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, this.material); mesh.castShadow = cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    return mesh;
  }

  /** What an item is (the map's own are described once, when first needed). */
  what(o) { return o.tags ? (o.as ||= describe(o, o.i)) : o; }

  *_build(items, how) {
    const out = new Mesher(Math.max(64, items.length * 40)); let n = 0;
    for (const o of items) { if (o.mark) { if (how === draw) raise(out, this.field, o.mark); } else how(out, this.field, this.what(o)); if (++n % LIST === 0) yield; }
    return out;
  }

  /** Everything within `radius` m of (x, y) at once: the first picture has its town. */
  settle(x, y, radius = 2400) {
    const [X, Z] = toRender(x, y), reach = radius + CHUNK * 0.71;
    this.waiting = this.waiting.filter((c) => { if (Math.hypot(c.X - X, c.Z - Z) > reach) return true; this._show(c, advance(this._build(c.items, draw)).value); return false; });
  }
  _show(c, out) { if (out.n) this.group.add(c.mesh = this._mesh(out, true)); }

  // cam, focus: render space; high: the explorer flies too high to see the near-by parts; until: performance.now() to stop building at
  update(cam, focus = cam, high = false, until = Infinity) {
    for (const c of this.chunks) if (c.mesh) c.mesh.visible = Math.hypot(c.X - cam.x, c.Z - cam.z) < FAR;
    let next = -1, bd = Infinity; if (!this.job) this.waiting.forEach((c, i) => { const d = Math.hypot(c.X - focus.x, c.Z - focus.z); if (d < bd) { bd = d; next = i; } });
    if (!this.job || !this.job.near) this._details(focus, high, bd < NEAR ? 0 : until);   // walls before their trimmings
    if (performance.now() >= until) return;
    if (next >= 0) { const c = this.waiting.splice(next, 1)[0]; this.job = { c, near: bd < NEAR, gen: this._build(c.items, draw) }; }
    if (this.job) { const r = advance(this.job.gen, until); if (r.done) { this._show(this.job.c, r.value); this.job = null; } }
  }

  _details(focus, high, until) {
    const [x, y] = fromRender(focus.x, focus.z), R = high ? 0 : DETAIL[this.quality], keep = high ? 0 : R + 350, at = (k) => { const j = ((k % 1000) + 1000) % 1000, i = (k - j) / 1000; return Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - y); };
    for (const [k, mesh] of this.near) if (at(k) > keep) { if (mesh) { this.group.remove(mesh); mesh.geometry.dispose(); } this.near.delete(k); }
    if (this.nearJob && at(this.nearJob.k) > keep) this.nearJob = null;
    if (!this.nearJob && R) {
      let best = null, bd = R; const i0 = Math.floor(x / CELL), j0 = Math.floor(y / CELL), n = Math.ceil(R / CELL);
      for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) { const k = i * 1000 + j; if (this.near.has(k) || !this.cells.has(k)) continue; const d = at(k); if (d < bd) { bd = d; best = k; } }
      if (best !== null) this.nearJob = { k: best, gen: this._build(this.cells.get(best).items, adorn) };
    }
    if (!this.nearJob) return;
    const r = advance(this.nearJob.gen, until); if (!r.done) return;
    const mesh = r.value.n ? this._mesh(r.value, this.quality !== 'low') : null; this.near.set(this.nearJob.k, mesh); if (mesh) this.group.add(mesh); this.nearJob = null;
  }
  setQuality(key) { this.quality = key; }

  setNight(intensity) { this.lit.value = intensity; }

  setHole(cam, player, radius) {
    this.hole.cam.value.copy(cam);
    this.hole.player.value.copy(player);
    this.hole.radius.value = radius;
  }
}
