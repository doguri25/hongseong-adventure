// The railings of the bridges, the reeds and the stones along the streams (sim/banks.js), near the explorer only: one
// instanced mesh each, filled anew from the squares round the focus as it moves on. Meshes are in render space.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clouded, airUniforms } from '../render/air.js';
import { CX, CY } from '../frame.js';
import { SQUARE } from '../sim/water.js';
import { bankPieces, PANEL } from '../sim/banks.js';
import { colorize, injectWind, injectLeaves } from './props.js';
import { INJECT_NEAR } from './greenery.js';

const MOVE = 48, MOST = { rails: 420, reeds: 1500, stones: 420 }, FLY = [90, 260];   // MOVE: m the focus goes before the meshes are filled again
const REEDS = ['#9db25c', '#b6b567', '#c9b672', '#86a350'].map((c) => new THREE.Color(c)), STONES = ['#8f8b80', '#77756d', '#a49d8c'].map((c) => new THREE.Color(c)), RAIL = new THREE.Color('#dcd8cd'), WOOD = new THREE.Color('#a87443');

// a panel of railing PANEL m long along x with the post at its start (60 triangles), a clump of reeds with two plumes (31), a stone (20)
export function bankShapes() {
  const box = (w, h, d, x, y, z, c = '#ffffff') => colorize(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
  const blade = (a, l, lean) => colorize(new THREE.ConeGeometry(0.2, l, 3, 1, true).translate(0, l / 2, 0).rotateX(lean).rotateY(a).translate(Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5), '#ffffff');
  const plume = (a, l, lean) => colorize(new THREE.OctahedronGeometry(0.34).scale(1, 2.6, 1).translate(0, l, 0).rotateX(lean).rotateY(a), '#f0dcb4');
  return {
    rails: mergeGeometries([box(PANEL, 0.9, 0.8, PANEL / 2, 0.3, 0, '#e6e2d8'), box(0.62, 3.7, 0.62, 0, 1.85, 0), box(PANEL, 0.34, 0.42, PANEL / 2, 3.35, 0), box(PANEL, 0.26, 0.3, PANEL / 2, 2.1, 0)]),
    reeds: mergeGeometries([blade(0.3, 5.6, 0.10), blade(1.5, 4.4, 0.24), blade(2.8, 5.0, 0.16), blade(4.0, 3.8, 0.32), blade(5.1, 4.8, 0.2), plume(0.3, 5.9, 0.10), plume(2.8, 5.3, 0.16)]),
    stones: colorize(new THREE.IcosahedronGeometry(1.5, 0).scale(1.25, 0.72, 0.95), '#ffffff'),
  };
}

export class Banks {
  // waters: sim/water.js Waters; wind: Props#wind
  constructor(scene, field, waters, collider, wind) {
    Object.assign(this, { scene, field, waters, collider, squares: new Map(), at: null, near: { uNear: { value: new THREE.Vector3(0, 0, 1) } } });
    this.shapes = bankShapes(); this.mats = []; this.meshes = {};
    const mat = (name, sway, roughness) => { const m = clouded(new THREE.MeshStandardMaterial({ vertexColors: true, roughness, flatShading: true })); m.onBeforeCompile = (sh) => { airUniforms(sh); if (sway) { injectWind(sh, { ...wind, uTreeH: { value: 8 } }); injectLeaves(sh); } INJECT_NEAR(sh, this.near); }; m.customProgramCacheKey = () => 'bank-' + name; this.mats.push(m); return m; };
    for (const [kind, m] of [['rails', mat('rails', false, 0.75)], ['reeds', mat('reeds', true, 0.9)], ['stones', mat('stones', false, 0.55)]]) {
      const im = this.meshes[kind] = new THREE.InstancedMesh(this.shapes[kind], m, MOST[kind]); im.setColorAt(0, RAIL);
      im.count = 0; im.visible = false; im.frustumCulled = false; im.matrixAutoUpdate = false; im.castShadow = kind === 'rails'; im.receiveShadow = true; scene.add(im);
    }
  }

  // one square's pieces as rows of numbers, worked out once: 16 of the matrix and 3 of the colour for each
  _square(i, j) {
    const k = i + ',' + j, had = this.squares.get(k); if (had) return had;
    const got = bankPieces(this.waters.streams, i, j, (x, y, pad) => this.collider.blocked(x, y, pad), (p) => this.waters.open(p), (x, y) => this.waters.spans?.topAt(x, y) != null), y = (a, b) => this.field.renderY(a, b), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3(), c = {};
    const rows = (list, put) => { const a = new Float32Array(list.length * 16), t = new Float32Array(list.length * 3); list.forEach((o, n) => { put(o).toArray(t, n * 3); m.toArray(a, n * 16); }); return { n: list.length, a, t }; };
    c.rails = rows(got.rails, ([ax, ay, bx, by, wood]) => { const h = y(ax, ay), g = y(bx, by), l = Math.hypot(bx - ax, by - ay) || 1; m.set((bx - ax) / PANEL, 0, -(by - ay) / l, ax - CX, (g - h) / PANEL, 1, 0, h, (by - ay) / PANEL, 0, (bx - ax) / l, ay - CY, 0, 0, 0, 1); return wood ? WOOD : RAIL; });
    c.reeds = rows(got.reeds, ([x, z, size, turn, tone]) => { m.compose(p.set(x - CX, y(x, z) - 0.3, z - CY), q.setFromAxisAngle(up, turn), s.set(size, size, size)); return REEDS[Math.floor(tone * REEDS.length)]; });
    c.stones = rows(got.stones, ([x, z, size, turn, tone]) => { m.compose(p.set(x - CX, y(x, z) + 0.1 * size, z - CY), q.setFromAxisAngle(up, turn), s.set(size, size * (0.8 + tone * 0.5), size)); return STONES[Math.floor(tone * STONES.length)]; });
    this.squares.set(k, c); return c;
  }

  // focus: what the camera looks at (render space); near: how far to go, m; fly: m above the ground; until: performance.now() at which to stop
  update(focus, near, fly = 0, until = Infinity) {
    const R = near * Math.max(0, Math.min(1, (FLY[1] - fly) / (FLY[1] - FLY[0]))), X = focus.x + CX, Y = focus.z + CY;
    this.near.uNear.value.set(focus.x, focus.z, Math.max(1, R));
    if (R < 1) { for (const m of Object.values(this.meshes)) m.visible = false; this.at = null; return; }
    if (this.at && Math.hypot(this.at[0] - X, this.at[1] - Y) < MOVE && this.at[2] === near) { for (const m of Object.values(this.meshes)) m.visible = m.count > 0; return; }
    const list = [], S = SQUARE, reach = near + MOVE;
    for (let i = Math.floor((X - reach) / S); i <= Math.floor((X + reach) / S); i++) for (let j = Math.floor((Y - reach) / S); j <= Math.floor((Y + reach) / S); j++) { const d = Math.hypot(Math.max(i * S - X, 0, X - (i + 1) * S), Math.max(j * S - Y, 0, Y - (j + 1) * S)); if (d < reach) list.push([d, i, j]); }
    list.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of list) { if (!this.squares.has(i + ',' + j)) { this._square(i, j); if (performance.now() >= until) return; } }   // the rest with the next frame
    for (const [kind, mesh] of Object.entries(this.meshes)) {
      let n = 0;
      for (const [, i, j] of list) { const c = this._square(i, j)[kind], k = Math.min(c.n, MOST[kind] - n); if (k > 0) { mesh.instanceMatrix.array.set(c.a.subarray(0, k * 16), n * 16); mesh.instanceColor.array.set(c.t.subarray(0, k * 3), n * 3); n += k; } }
      mesh.count = n; mesh.visible = n > 0;
      for (const [a, w] of [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; }
    }
    this.at = [X, Y, near];
    if (this.squares.size > 260) for (const k of this.squares.keys()) { if (this.squares.size <= 160) break; const [i, j] = k.split(',').map(Number); if (Math.hypot((i + 0.5) * S - X, (j + 0.5) * S - Y) > reach + S) this.squares.delete(k); }
  }

  dispose() { for (const m of Object.values(this.meshes)) { this.scene.remove(m); m.dispose(); } for (const g of Object.values(this.shapes)) g.dispose(); for (const m of this.mats) m.dispose(); }
}
