// The bicycle, after the 2D rider's: a mint step-through frame, spoked wheels, a wicker basket, mudguards and a red tail
// light. One skinned geometry on its own small skeleton; origin between the wheels on the ground, front toward -Z.
import * as THREE from 'three';
import { Sculpt, ball, revolve, tube, pillow, put, paint } from './sculpt.js';
import { makeSkeleton, inked } from './figure.js';
import { toonMaterial, inkMaterial } from './materials.js';
import { CRANK } from './motion.js';

export const SEAT = [0, 8.3, 1.9];            // the rider's hip joint
export const WHEEL_R = 24 / (Math.PI * 2);    // 24 m round: 1 1/4 turns to the 30 m of a stride phase, so the 8 spokes meet when it wraps
const AXLE_F = -6.4, AXLE_R = 6.2, HEAD = [0, 9.0, -4.5], CR = [0, SEAT[1] + CRANK.at[1], SEAT[2] - CRANK.at[0]];
const BONES = [
  ['frame', null, 0, 0, 0], ['steer', 'frame', ...HEAD], ['wheelF', 'steer', 0, WHEEL_R, AXLE_F], ['wheelR', 'frame', 0, WHEEL_R, AXLE_R],
  ['crank', 'frame', ...CR], ['pedalR', 'crank', 1.5, CR[1], CR[2] - CRANK.r], ['pedalL', 'crank', -1.5, CR[1], CR[2] + CRANK.r],
];
export const GRIP = [3.55, 10.3, -2.35];      // the right hand's grip (mirrored for the left)
const PAINT = { frame: 0x58b98a, frameDark: 0x3b8d69, tyre: 0x3a3634, metal: 0xd9dde0, leather: 0x7d4a2a, wicker: 0xd99a4e, wickerDark: 0xb0742f, grip: 0x4a3326, light: 0xe5483a, lamp: 0xffe9a8 };

function wheel(s, bone, z) {
  const side = (g) => put(g, [0, WHEEL_R, z], [0, 0, Math.PI / 2]), R = WHEEL_R;
  s.add(side(torus(R - 0.36, 0.36, 40)), 'tyre', bone, { ao: 0 });
  s.add(side(torus(R - 0.82, 0.15, 40)), 'metal', bone, { ao: 0, ink: 0.4 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2, c = Math.cos(a) * (R - 0.85), y = Math.sin(a) * (R - 0.85); s.add(tube([0, WHEEL_R, z], [0, WHEEL_R + y / 2, z + c / 2], [0, WHEEL_R + y, z + c], 0.075, { seg: 5, rows: 1, tip: false, out: [1, 0, 0] }), 'metal', bone, { ao: 0, ink: 0 }); }
  s.add(side(revolve([[0, 0.5], [0.42, 0.5], [0.5, 0], [0.42, -0.5], [0, -0.5]], { seg: 14 })), 'metal', bone, { ao: 0, ink: 0.6 });
}
// a ring about Y
function torus(r, t, seg) {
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
// a mudguard: a strip over the wheel from angle a0 to a1 (0 = forward, up positive)
function guard(s, bone, z, a0, a1) {
  const R = WHEEL_R + 0.55, at = (a, r = R) => [0, WHEEL_R + Math.sin(a) * r, z - Math.cos(a) * r], n = 5;
  for (let i = 0; i < n; i++) { const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n, m = (p + q) / 2, k = 1 / Math.cos((q - p) / 2); s.add(tube(at(p), at(m, R * (2 * k - 1) ** 0.5 * 1.0), at(q), 0.72, { flat: 0.2, out: [0, Math.sin(m), -Math.cos(m)], seg: 8, rows: 4, tip: false }), 'frame', bone, { ao: 0, ink: 0.8 }); }
}

function build() {
  const s = new Sculpt(BONES.map((b) => b[0])), bar = (a, b, r, color = 'frame', bone = 'frame', opt = {}) => s.add(tube(a, a.map((v, i) => (v + b[i]) / 2), b, r, { seg: 10, rows: 2, tip: false, out: [1, 0, 0] }), color, bone, opt);
  wheel(s, 'wheelF', AXLE_F); wheel(s, 'wheelR', AXLE_R);
  guard(s, 'steer', AXLE_F, 0.35, 2.5); guard(s, 'frame', AXLE_R, 0.7, 3.2);
  // the step-through frame: two down tubes in a curve, the seat tube, the stays
  const seat = [0, 7.1, 2.35], low = CR;
  s.add(tube([0, 8.2, -4.35], [0, 4.9, -1.9], low, 0.42, { seg: 10, rows: 10, tip: false, out: [1, 0, 0] }), 'frame', 'frame');
  s.add(tube([0, 7.1, -4.15], [0, 3.6, -2.2], [0, 3.75, 0.6], 0.36, { seg: 10, rows: 10, tip: false, out: [1, 0, 0] }), 'frame', 'frame');
  bar(low, seat, 0.4);
  for (const k of [1, -1]) { bar([0.0, 6.5, 2.2], [k * 0.75, WHEEL_R, AXLE_R], 0.24); bar([0, CR[1], CR[2] + 0.2], [k * 0.75, WHEEL_R, AXLE_R], 0.26); }
  // the saddle, the rack and the tail light
  s.add(put(ball(1.35, 0.55, 1.9, { seg: 18, rings: 10, warp: (p) => { if (p.z < 0) p.x *= 1 + 0.5 * p.z / 1.9; } }), [0, 7.45, 2.35]), 'leather', 'frame');
  s.add(put(pillow(2.0, 0.3, 4.0, { k: 5 }), [0, 8.35, 6.0]), 'frameDark', 'frame');
  s.add(put(ball(0.52, 0.52, 0.35), [0, 7.1, 9.6]), 'light', 'frame', { ink: 0.7 });
  // the cranks and pedals
  s.add(put(revolve([[0, 0.22], [0.95, 0.2], [1.02, 0], [0.95, -0.2], [0, -0.22]], { seg: 20 }), [0.62, CR[1], CR[2]], [0, 0, Math.PI / 2]), 'metal', 'crank', { ink: 0.7 });
  for (const k of [1, -1]) {
    const z = CR[2] - k * CRANK.r, b = k > 0 ? 'pedalR' : 'pedalL';
    bar([k * 0.85, CR[1], CR[2]], [k * 0.95, CR[1], z], 0.2, 'metal', 'crank', { ink: 0.6 });
    s.add(put(pillow(1.5, 0.34, 1.3, { k: 6 }), [k * 1.6, CR[1] - 0.05, z]), 'grip', b);
  }
  // the fork, the stem, the swept bars with their grips, the lamp and the basket: all of it turns with 'steer'
  for (const k of [1, -1]) bar([k * 0.62, 7.0, -4.95], [k * 0.62, WHEEL_R, AXLE_F], 0.26, 'frame', 'steer');
  bar([-0.62, 7.0, -4.95], [0.62, 7.0, -4.95], 0.3, 'frame', 'steer'); bar([0, 6.9, -4.95], [0, 10.1, -4.15], 0.34, 'frame', 'steer');
  for (const k of [1, -1]) {
    s.add(tube([0, 10.0, -4.2], [k * 3.4, 11.3, -5.4], [k * GRIP[0], GRIP[1], GRIP[2] - 0.7], 0.2, { seg: 8, rows: 10, tip: false }), 'metal', 'steer', { ink: 0.7 });
    bar([k * GRIP[0], GRIP[1] + 0.02, GRIP[2] - 0.9], [k * (GRIP[0] + 0.12), GRIP[1] - 0.12, GRIP[2] + 0.75], 0.34, 'grip', 'steer');
  }
  const wick = (p) => { p.x *= 1 + 0.13 * p.y / 1.6; p.z *= 1 + 0.13 * p.y / 1.6; };
  const box = pillow(4.2, 3.2, 3.2, { k: 6, seg: 28, rings: 14 }); { const P = box.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); wick(v); P.setXYZ(i, v.x, v.y > 1.2 ? 1.2 : v.y, v.z); } box.computeVertexNormals(); }
  s.add(put(box, [0, 8.55, -7.3]), 'wicker', 'steer', { shade: (p) => (p.y > 9.7 ? 0.42 : 0.86 + 0.14 * Math.sign(Math.sin(p.y * 7.5))) });
  for (const [y, k] of [[1.3, 1.2], [-0.1, 1.05]]) { const rim = ellipseRing(2.15 * k, 1.65 * k, 0.24, 5); s.add(put(rim, [0, 8.55 + y, -7.3]), 'wickerDark', 'steer', { ink: 0.7 }); }
  s.add(put(ball(0.62, 0.62, 0.5), [0, 6.6, -5.9]), 'lamp', 'steer', { ink: 0.7 });
  return paint(s.build(), PAINT);
}
// a rounded-rectangle hoop lying flat (the basket's rims)
function ellipseRing(rx, rz, t, k) {
  const g = torus(1, t, 32), P = g.attributes.position, e = 2 / k, se = (v) => Math.sign(v) * Math.pow(Math.abs(v), e);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), r = Math.hypot(x, z), c = se(x / r), n = se(z / r), d = r - 1; P.setXYZ(i, c * (rx + d), P.getY(i), n * (rz + d)); }
  g.computeVertexNormals();
  return g;
}

export class Bike {
  constructor() {
    const { bones, skeleton } = makeSkeleton(BONES);
    this.bones = bones; this.group = new THREE.Group(); this.group.name = 'bike';
    this.group.add(bones.frame, ...inked(build(), skeleton, toonMaterial({ vertexColors: true }), inkMaterial()));
  }
  /** phase: the simulation's riding phase (one crank turn, WHEEL turns 1 1/4 as far); steer: the bars' angle, + = right. */
  pose(phase, steer) {
    const B = this.bones;
    B.crank.rotation.x = -phase; B.pedalR.rotation.x = B.pedalL.rotation.x = phase;
    B.wheelF.rotation.x = B.wheelR.rotation.x = -phase * 1.25; B.steer.rotation.y = -steer;
  }
}
