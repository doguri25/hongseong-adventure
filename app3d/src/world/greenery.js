// The dense greenery round the explorer (sim/greenery.js), in cells of CELL m: built one per frame as the explorer nears,
// grown in and out at the edge by the shader so that nothing pops, and gone at flying height, where the painted ground
// and the sparse far trees of world/props.js do. Meshes are in render space.
import * as THREE from 'three';
import { clouded, airUniforms } from '../render/air.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CX, CY } from '../frame.js';
import { CELL, KINDS } from '../sim/greenery.js';
import { colorize, injectWind, injectLeaves, PINE_TONES } from './props.js';
import { injectHole } from './buildings.js';
import { advance } from './slices.js';

const tones = (o) => Object.fromEntries(Object.entries(o).map(([k, l]) => [k, l.map((c) => new THREE.Color(c))]));
const FLY = [60, 170];   // m above the ground: from full reach to none
const TONES = tones({ pine: PINE_TONES, broad: ['#5f9a44', '#74a84a', '#5a8f42', '#86ab49', '#d3a93a', '#d9803c'], tuft: ['#8db257', '#a3bd63', '#cbbd6a', '#7ea34e'], bale: ['#f1f3ee', '#e6ebe6'], cabbage: ['#8fbf62', '#a3cc74', '#7fb158'], cow: ['#b5703a', '#a8632f', '#c07d46'] });
export const INJECT_NEAR = (sh, uniforms) => {
  Object.assign(sh.uniforms, uniforms);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uNear;')
    .replace('#include <project_vertex>', `{ vec2 nearP = (modelMatrix * instanceMatrix)[3].xz; transformed *= 1.0 - smoothstep(uNear.z * 0.8, uNear.z, distance(nearP, uNear.xy)); }\n#include <project_vertex>`);
};

// low-poly shapes, about 11 m tall trees at size 1: pine 27 triangles, broadleaf 50, tuft 9, bale 24, cabbage 20, cow 84
export function greeneryShapes() {
  const trunk = (r0, r1, h) => colorize(new THREE.CylinderGeometry(r0, r1, h, 5, 1, true).translate(0, h / 2, 0), '#7a5a3c');
  const blob = (r, x, y, z, sy = 0.9) => colorize(new THREE.IcosahedronGeometry(r, 0).rotateY(x + y).scale(1, sy, 1).translate(x, y, z), '#ffffff');
  const box = (w, h, d, x, y, z, c) => colorize(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
  const blade = (a, l) => { const g = new THREE.ConeGeometry(0.42, l, 3, 1, true); g.translate(0, l / 2, 0).rotateX(0.32).rotateY(a); return colorize(g, '#ffffff'); };
  const bale = new THREE.CylinderGeometry(1.7, 1.7, 2.6, 8, 1).rotateZ(Math.PI / 2).translate(0, 1.6, 0);
  return {
    pine: mergeGeometries([trunk(0.35, 0.5, 3), colorize(new THREE.ConeGeometry(3.1, 5.6, 7, 1, true).translate(0, 5.2, 0), '#e9efe2'), colorize(new THREE.ConeGeometry(2.2, 5, 7, 1, true).translate(0, 8.6, 0), '#ffffff')]),
    broad: mergeGeometries([trunk(0.35, 0.55, 3.4), blob(3.2, 0.5, 5.7, 0.2), blob(2.2, -1.5, 7.3, -0.6)]),
    tuft: mergeGeometries([blade(0, 2.3), blade(2.1, 1.9), blade(4.2, 2.1)]),
    bale: colorize(bale, '#ffffff'),
    cabbage: colorize(new THREE.IcosahedronGeometry(1.1, 0).scale(1, 0.75, 1).translate(0, 0.5, 0), '#ffffff'),
    cow: mergeGeometries([box(1.7, 1.7, 3.6, 0, 2.3, 0, '#ffffff'), box(1.1, 1.2, 1.3, 0, 3.1, 2.3, '#ffffff'), box(0.8, 0.6, 0.5, 0, 2.8, 3.05, '#e9d2b8'), ...[[-0.55, -1.3], [0.55, -1.3], [-0.55, 1.3], [0.55, 1.3]].map(([x, z]) => box(0.45, 1.5, 0.45, x, 0.75, z, '#d9d2ca'))]),
  };
}

export class Greenery {
  // sim: createGreenery(...); wind: Props#wind; hole: Buildings#hole; budget: {near, step, nearShadow} (QUALITY[*].props)
  constructor(scene, field, sim, { wind, hole, budget }) {
    Object.assign(this, { scene, field, sim, budget: { near: 0, step: 14, nearShadow: false, ...budget }, cells: new Map(), near: { uNear: { value: new THREE.Vector3(0, 0, 1) } } });
    this.shapes = greeneryShapes();
    const mat = (name, sway) => { const m = clouded(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true })); m.onBeforeCompile = (sh) => { airUniforms(sh); if (sway) { injectWind(sh, wind); injectLeaves(sh); } INJECT_NEAR(sh, this.near); injectHole(sh, hole); }; m.customProgramCacheKey = () => 'near-' + name; return m; };
    this.mats = { sway: mat('sway', true), still: mat('still', false) };
    this.depth = new THREE.MeshDepthMaterial(); this.depth.onBeforeCompile = (sh) => { injectWind(sh, wind); INJECT_NEAR(sh, this.near); }; this.depth.customProgramCacheKey = () => 'near-depth';
  }

  setBudget(b) {
    if (b.near === this.budget.near && b.step === this.budget.step && b.nearShadow === this.budget.nearShadow) return;
    if (b.step !== this.budget.step) this.clear(); else for (const c of this.cells.values()) for (const m of c) m.castShadow = b.nearShadow && m.userData.tree;
    this.budget = { ...this.budget, near: b.near, step: b.step, nearShadow: b.nearShadow };
  }

  // cam, focus: render-space points (the camera and what it looks at); fly: m above the ground
  // until: performance.now() at which this frame's building stops
  update(cam, focus, fly = 0, budget = null, until = Infinity) {
    if (budget && budget !== this._ref) { this._ref = budget; this.setBudget(budget); }
    const R = this.budget.near * Math.max(0, Math.min(1, (FLY[1] - fly) / (FLY[1] - FLY[0]))), dx = focus.x - cam.x, dz = focus.z - cam.z, l = Math.hypot(dx, dz) || 1;
    const X = focus.x + dx / l * R * 0.3, Z = focus.z + dz / l * R * 0.3, gx = X + CX, gy = Z + CY, reach = CELL * 0.71;   // a little ahead: that is where the camera looks
    this.near.uNear.value.set(X, Z, Math.max(1, R));
    const far = (i, j) => Math.hypot((i + 0.5) * CELL - gx, (j + 0.5) * CELL - gy) - reach;
    for (const [k, c] of this.cells) { const d = far(c.i, c.j); if (d > this.budget.near * 0.7 + R || R < 1) { this._drop(k, c); continue; } for (const m of c) m.visible = d < R; }
    this.bare = false; if (R < 1) return;
    let best = null, bd = R;
    for (let i = Math.floor((gx - R) / CELL); i <= Math.floor((gx + R) / CELL); i++) for (let j = Math.floor((gy - R) / CELL); j <= Math.floor((gy + R) / CELL); j++) { const d = far(i, j); if (d < bd && !this.cells.has(i + ',' + j)) { bd = d; best = [i, j]; } }
    this.bare = bd < R * 0.5;   // the land close by still has nothing on it (just after a start or a jump)
    if (!this.job && best) this.job = { k: best[0] + ',' + best[1], gen: this._build(...best) };   // the nearest one missing; one at a time
    if (this.job && performance.now() < until && advance(this.job.gen, until).done) this.job = null;
  }

  * _build(i, j) {
    const got = yield* this.sim.pieces(i, j, this.budget.step), meshes = []; meshes.i = i; meshes.j = j;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const kind of KINDS) {
      const list = got[kind]; if (!list.length) continue;
      const tree = kind === 'pine' || kind === 'broad', im = new THREE.InstancedMesh(this.shapes[kind], tree || kind === 'tuft' ? this.mats.sway : this.mats.still, list.length), tones = TONES[kind];
      for (let n = 0; n < list.length; n++) {
        const [x, y, size, turn, tone] = list[n]; if (n % 60 === 59) yield;
        s.set(size, size * (0.92 + (tone * 7 % 1) * 0.2), size); q.setFromAxisAngle(up, turn); p.set(x - CX, this.field.renderY(x, y) - 0.25 * size, y - CY);
        im.setMatrixAt(n, m4.compose(p, q, s)); im.setColorAt(n, tones[Math.floor(tone * tones.length) % tones.length]);
      }
      im.userData.tree = tree; im.matrixAutoUpdate = false; im.castShadow = tree && this.budget.nearShadow; im.receiveShadow = true; if (tree) im.customDepthMaterial = this.depth;
      meshes.push(im);
    }
    if (meshes.length) this.scene.add(...meshes);   // all at once: a job given up half way leaves nothing behind
    this.cells.set(i + ',' + j, meshes);
  }

  _drop(k, c) { for (const m of c) { this.scene.remove(m); m.dispose(); } this.cells.delete(k); }
  clear() { this.job = null; for (const [k, c] of this.cells) this._drop(k, c); }
  get count() { let n = 0; for (const c of this.cells.values()) for (const m of c) n += m.count; return n; }
  dispose() { this.clear(); for (const g of Object.values(this.shapes)) g.dispose(); for (const m of [this.mats.sway, this.mats.still, this.depth]) m.dispose(); }
}
