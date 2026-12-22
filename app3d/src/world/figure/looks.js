// What each figure is made of: the bones, and the parts sculpted onto them, after the 2D character sheets. Metres, feet
// at y 0, facing -Z, the explorer 24 m to the top of the hat. A part's colour is a palette slot, so 꾸미기's 탐험복 can
// repaint the clothes without touching skin or hair.
import * as THREE from 'three';
import { Sculpt, ball, revolve, tube, lock, pillow, put, facingOut } from './sculpt.js';
import { faceGeometry } from './face.js';

/* bones: [name, parent, x, y, z] at rest (absolute) */
export const BONES = [
  ['root', null, 0, 0, 0], ['hips', 'root', 0, 5.9, 0], ['chest', 'hips', 0, 7.3, 0], ['head', 'chest', 0, 11.0, 0.2],
  ['armR', 'chest', 2.75, 9.9, 0], ['foreR', 'armR', 2.75, 7.75, 0], ['armL', 'chest', -2.75, 9.9, 0], ['foreL', 'armL', -2.75, 7.75, 0],
  ['legR', 'hips', 1.5, 5.6, 0], ['shinR', 'legR', 1.5, 3.4, 0], ['footR', 'shinR', 1.5, 1.3, 0.15],
  ['legL', 'hips', -1.5, 5.6, 0], ['shinL', 'legL', -1.5, 3.4, 0], ['footL', 'shinL', -1.5, 1.3, 0.15],
  ['pack', 'chest', 0, 8.6, 2.3], ['gear', 'head', 0, 17.2, 0.3], ['scarf', 'chest', 0, 10.2, -2.0], ['cape', 'chest', 0, 10.4, 1.6],
  ['tail1', 'hips', 0, 6.2, 2.0], ['tail2', 'tail1', 0, 6.6, 4.6], ['tail3', 'tail2', 0, 8.0, 7.0], ['earR', 'head', 3.9, 20.2, 0], ['earL', 'head', -3.9, 20.2, 0],
];
export const BONE_NAMES = BONES.map((b) => b[0]);

export const SKIN = { skin: 0xffd3b0 };
export const HEAD_Y = 15.6;
export const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---- heads ---- */
// a child's head: round on top, full cheeks, a small chin, flat in front
export function kidHead(d, out) {
  const rx = 6.0, ry = d.y > 0 ? 5.9 : 4.75, rz = 5.55, low = sm(0.05, -0.95, d.y);
  out.set(d.x * rx * (1 - 0.1 * low), d.y * ry, d.z * rz * (1 - 0.05 * low));
  if (d.z < 0) out.z *= 1 - 0.07 * (1 - Math.abs(d.x));
  if (d.y < -0.1) out.z -= 0.25 * low * (d.z < 0 ? 1 : 0);
  return out;
}
export const sculptHead = (surface, seg = 32, rings = 22) => {
  const d = new THREE.Vector3(), o = new THREE.Vector3();
  return ball(1, 1, 1, { seg, rings, warp: (p) => { surface(d.copy(p).normalize(), o); p.copy(o); } });
};

/* ---- limbs: a tube through the joint, its weights blended across it ---- */
export const jointSkin = (upper, lower, y, soft = 0.55) => (p) => [upper, lower, sm(y + soft, y - soft, p.y)];
export const X = { R: 1, L: -1 };

export function legs(s, { bare = true, shorts = 'shorts', long = false, sock = 'sock', boot = 'boot', sole = 'sole', bootTop = 3.0, bootTrim = null } = {}) {
  const tucked = bootTop > 2.5;
  for (const k of ['R', 'L']) {
    const x = X[k] * 1.5, sk = jointSkin('leg' + k, 'shin' + k, 3.4), slim = long && !tucked ? 0.84 : 1;
    // long trousers go into tall boots, over low ones
    if (long) s.add(put(revolve(tucked ? [[0, 6.4], [1.35, 6.3], [1.62, 5.6], [1.55, 4.4], [1.5, 3.4], [1.3, bootTop - 0.1], [1.1, bootTop - 0.7], [0, bootTop - 0.8]] : [[0, 6.4], [1.35, 6.3], [1.62, 5.6], [1.5, 4.2], [1.4, 3.2], [1.46, 2.1], [1.54, 1.65], [1.3, 1.6], [0, 1.62]], { seg: 16 }), [x, 0, 0]), shorts, null, { skin: sk });
    else {
      s.add(put(revolve([[0, 6.0], [1.0, 5.6], [1.02, 4.2], [0.98, 3.2], [0.95, 2.2], [0, 2.0]], { seg: 14 }), [x, 0, 0]), bare ? 'skin' : 'sock', null, { skin: sk });
      s.add(put(revolve([[0, 6.5], [1.4, 6.35], [1.68, 5.7], [1.72, 4.55], [1.72, 4.3], [1.5, 4.24], [1.0, 4.3]], { seg: 18 }), [x * 1.04, 0, 0]), shorts, 'leg' + k);
      if (sock) s.add(put(revolve([[0.9, 3.55], [1.16, 3.5], [1.22, 3.3], [1.1, 3.1], [1.08, 2.4], [0, 2.3]], { seg: 14 }), [x, 0, 0]), sock, 'shin' + k);
    }
    // the boot: shaft, round toe, sole and heel; the shaft rides the shin, the rest the foot
    const bs = jointSkin('shin' + k, 'foot' + k, 1.7, 0.5);
    if (boot) {
      s.add(put(revolve([[0.85, bootTop + 0.1], [1.25, bootTop], [1.36, bootTop - 0.25], [1.2, bootTop - 0.6], [1.22, 1.5], [1.35 / slim, 0.7], [1.2, 0.4], [0, 0.4]], { seg: 16, sz: 1.08 }), [x, 0, 0.1 * slim], [0, 0, 0], [slim, 1, slim]), boot, null, { skin: bs });
      s.add(put(ball(1.42, 1.18, 2.0, { seg: 18, rings: 12, warp: (p) => { if (p.y < 0) p.y *= 0.55; if (p.z < 0) p.y *= 1.04; } }), [x, 1.0, -0.72]), boot, 'foot' + k);
      s.add(put(pillow(2.85, 0.62, 4.3, { k: 4, seg: 22, rings: 6 }), [x, 0.33, -0.55]), sole, 'foot' + k, { ao: 0 });
      if (bootTrim) {
        s.add(put(revolve([[1.32, 0.16], [1.42, 0.02], [1.32, -0.14]], { seg: 16, sz: 1.08 }), [x, bootTop - 0.18, 0.1]), bootTrim, 'shin' + k);
        for (const y of [1.98, 1.5]) s.add(put(tube([-0.62, 0.05, 0], [0, 0.22, -0.18], [0.62, 0.05, 0], 0.13, { seg: 6, rows: 5, tip: false }), [x, y, -1.18 - (2 - y) * 0.55]), bootTrim, y > 1.7 ? 'shin' + k : 'foot' + k, { ink: 0.4 });
      }
    }
  }
  // the seat joining the two legs
  s.add(revolve([[0, 7.0], [2.35, 6.9], [2.68, 6.3], [2.66, 5.7], [1.9, 5.1], [0, 4.9]], { seg: 24, sz: 0.84 }), shorts, 'hips');
}

// sleeve 'long' runs to the wrist with a rolled cuff, 'short' ends above the elbow; the hand is a mitten with a thumb
export function arms(s, { sleeve = 'long', color = 'shirt', cuff = 'shirt', hand = 'skin', girth = 1 } = {}) {
  for (const k of ['R', 'L']) {
    const x = X[k] * 2.75, sk = jointSkin('arm' + k, 'fore' + k, 7.75, 0.7), g = girth;
    if (sleeve === 'short') {
      s.add(put(revolve([[0, 10.3], [0.75, 10.1], [0.86, 9.2], [0.82, 7.8], [0.76, 6.6], [0, 6.3]], { seg: 14 }), [x, 0, 0]), hand, null, { skin: sk });
      s.add(put(revolve([[0, 10.75], [0.9 * g, 10.55], [1.3 * g, 9.8], [1.42 * g, 8.75], [1.44 * g, 8.4], [1.2 * g, 8.34], [0.8, 8.42]], { seg: 16 }), [x, 0, 0]), color, 'arm' + k);
      s.add(put(revolve([[1.4 * g, 0.16], [1.54 * g, 0], [1.4 * g, -0.16]], { seg: 16 }), [x, 8.5, 0]), cuff, 'arm' + k);
    } else {
      s.add(put(revolve([[0, 10.75], [0.9 * g, 10.55], [1.25 * g, 9.8], [1.3 * g, 8.6], [1.26 * g, 7.6], [1.36 * g, 6.9], [1.2 * g, 6.55], [0, 6.6]], { seg: 16 }), [x, 0, 0]), color, null, { skin: sk });
      s.add(put(revolve([[1.12 * g, 0.36], [1.42 * g, 0.24], [1.46 * g, -0.12], [1.2 * g, -0.32], [0.8, -0.28]], { seg: 16 }), [x, 6.68, 0]), cuff, 'fore' + k);
    }
    s.add(put(ball(1.12, 1.18, 1.16, { seg: 16, rings: 11 }), [x, 5.75, -0.05]), hand, 'fore' + k);
    s.add(put(ball(0.42, 0.62, 0.42, { seg: 10, rings: 8 }), [x - X[k] * 0.72, 5.95, -0.78], [0.5, 0, X[k] * 0.35]), hand, 'fore' + k, { ink: 0.6 });
  }
}

export const TORSO = [[0, 10.9], [1.2, 10.8], [2.15, 10.3], [2.6, 9.4], [2.68, 8.2], [2.72, 7.0], [2.6, 6.4], [0, 6.3]];
export const grow = (profile, by) => profile.map(([r, y]) => [r ? r + by : 0, y]);
const torsoAt = (y) => { for (let i = 1; i < TORSO.length; i++) if (y >= TORSO[i][1]) { const [r0, y0] = TORSO[i - 1], [r1, y1] = TORSO[i], f = (y0 - y) / (y0 - y1 || 1); return r0 + (r1 - r0) * f; } return 2.6; };
export const DEPTH = 0.84;
// a spot on the front of the torso: az from straight ahead toward the right hand, `off` metres proud of it
export const onTorso = (az, y, off = 0) => { const r = torsoAt(y) + off; return { at: [Math.sin(az) * r, y, -Math.cos(az) * r * DEPTH], rot: [0, -az, 0] }; };

export function vest(s, { color = 'vest', trim = 'vestDark', button = 'gold', pockets = true } = {}) {
  const prof = grow([[1.55, 10.72], [2.2, 10.25], [2.62, 9.4], [2.7, 8.2], [2.78, 7.0], [2.82, 6.25], [2.62, 6.12]], 0.26);
  s.add(revolve(prof, { seg: 34, sz: DEPTH, arc: Math.PI * 2 - 0.95 }), color, 'chest');
  // the open front's edges and the hem
  for (const k of [1, -1]) {
    const e = (y, o = 0.3) => { const q = onTorso(k * 0.475, y, o); return q.at; };
    s.add(tube(e(10.45, 0.2), e(8.4, 0.42), e(6.2, 0.36), 0.2, { seg: 6, rows: 9, tip: false }), trim, 'chest', { ink: 0.5 });
    if (pockets) for (const [y, h, w] of [[9.0, 1.15, 1.25], [7.15, 1.35, 1.5]]) {
      const q = onTorso(k * 1.0, y, 0.34), f = onTorso(k * 1.0, y + h * 0.4, 0.42);
      s.add(put(pillow(w, h, 0.34, { k: 6, seg: 16, rings: 8 }), q.at, q.rot), color, 'chest', { ink: 0.7 });
      s.add(put(pillow(w * 1.08, h * 0.42, 0.4, { k: 6, seg: 16, rings: 6 }), f.at, f.rot), trim, 'chest', { ink: 0.6 });
      const b = onTorso(k * 1.0, y + h * 0.3, 0.68); s.add(put(ball(0.15, 0.15, 0.1, { seg: 8, rings: 6 }), b.at, b.rot), button, 'chest', { ink: 0 });
    }
  }
}

export function scarf(s, { color = 'scarf', dark = 'scarfDark' } = {}) {
  // the roll round the neck, the knot, two tails in front and the kerchief behind
  s.add(put(revolve([[1.5, 0.62], [2.35, 0.55], [2.75, 0], [2.4, -0.55], [1.6, -0.6]], { seg: 26, sz: 0.92 }), [0, 10.72, -0.05], [0.1, 0, 0]), color, 'chest');
  s.add(put(ball(0.62, 0.55, 0.5, { seg: 12, rings: 9 }), [0, 10.15, -2.5]), dark, 'scarf');
  for (const k of [1, -1]) s.add(tube([k * 0.2, 10.1, -2.55], [k * 0.95, 9.3, -3.0], [k * 1.45, 8.0, -2.85], (u) => (0.26 + 0.5 * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.62)) * (u > 0.93 ? 0.25 : 1), { flat: 0.26, out: [0, 0, -1], seg: 8, rows: 9 }), color, 'scarf');
  s.add(put(pillow(4.6, 2.9, 0.42, { k: 3, seg: 24, rings: 10 }), [0, 9.75, 2.28], [-0.18, 0, 0]), color, 'cape');
}

export function backpack(s, { color = 'bag', dark = 'bagDark', trim = 'gold', strap = 'bagDark', piping = null } = {}) {
  s.add(put(pillow(4.3, 4.3, 2.3, { k: 4.5, seg: 28, rings: 14 }), [0, 7.9, 3.55]), color, 'pack');
  s.add(put(pillow(4.5, 2.2, 2.55, { k: 4, seg: 28, rings: 10 }), [0, 9.35, 3.6]), dark, 'pack');
  s.add(put(pillow(2.7, 1.7, 0.8, { k: 4.5, seg: 22, rings: 10 }), [0, 6.95, 4.75]), dark, 'pack', { ink: 0.8 });
  for (const k of [1, -1]) {
    s.add(put(pillow(0.42, 2.0, 0.24, { k: 5, seg: 12, rings: 8 }), [k * 1.2, 8.2, 4.86]), piping || dark, 'pack', { ink: 0.6 });
    s.add(put(pillow(0.72, 0.66, 0.26, { k: 5, seg: 12, rings: 6 }), [k * 1.2, 7.95, 4.98]), trim, 'pack', { ink: 0.6 });
    s.add(put(pillow(0.9, 2.3, 1.6, { k: 4, seg: 14, rings: 8 }), [k * 2.35, 7.35, 3.5]), dark, 'pack', { ink: 0.8 });
    // the strap over the shoulder, down the front, under the arm
    s.add(tube([k * 1.7, 10.35, 1.5], [k * 1.95, 11.7, -1.0], [k * 2.05, 8.9, -2.45], 0.42, { flat: 0.42, out: [0, 0, -1], seg: 8, rows: 12, tip: false }), strap, 'chest', { ink: 0.7 });
    s.add(tube([k * 2.05, 8.95, -2.42], [k * 2.9, 7.4, -2.2], [k * 2.5, 6.9, 1.4], 0.38, { flat: 0.42, out: [k, 0, -0.6], seg: 8, rows: 10, tip: false }), strap, 'chest', { ink: 0.7 });
  }
  s.add(put(tube([-0.7, 0, 0], [0, 1.25, 0], [0.7, 0, 0], 0.2, { seg: 6, rows: 8, tip: false }), [0, 10.2, 3.3]), dark, 'pack', { ink: 0.6 });
}

/* ---- hats ---- */
// everything of a hat is made at its own origin (the band's middle), then set on the head, tipped back so the face shows
const HAT = { at: [0, 17.75, 0.55], tip: 0.2 };
// Hair stays under the headgear: whatever of it would stand above the brim (or the helmet's rim) is pressed down to it.
const under = (r) => (r < 5.4 ? 9 : -0.95 - 0.38 * Math.max(0, r - 6)), close = (r) => (r < 5.9 ? 9 : -0.95);
const BRIM = { pith: under, helmet: close, hat: under, cap: close, beanie: (r) => (r < 5.6 ? 9 : -1.5) };
function tuck(g, gear) {
  const rim = BRIM[gear], P = g.attributes.position, c = Math.cos(HAT.tip), n = Math.sin(HAT.tip);
  if (!rim) return g;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i) - HAT.at[1], z = P.getZ(i) - HAT.at[2], hy = y * c + z * n, hz = z * c - y * n, top = rim(Math.hypot(x, hz)) - 0.12;   // hat space: undo the tip about X
    if (hy > top) P.setXYZ(i, x, top * c - hz * n + HAT.at[1], hz * c + top * n + HAT.at[2]);
  }
  g.computeVertexNormals();
  return g;
}
export function onHat(s, g, color, opt = {}) { s.add(put(g, HAT.at, [HAT.tip, 0, 0]), color, 'gear', opt); }

export function pithHat(s, { leaf = 1, seams = true } = {}) {
  const wave = (p) => { const r = Math.hypot(p.x, p.z), a = Math.atan2(p.x, -p.z), k = sm(5.6, 8.6, r); p.y += k * (0.42 * Math.cos(2 * a) - 0.12); p.z *= 1.03; };
  onHat(s, revolve([[0, 6.35], [1.2, 6.25], [2.7, 5.75], [4.1, 4.65], [5.1, 3.1], [5.62, 1.35], [5.72, 0.25], [6.6, -0.35], [7.7, -0.98], [8.45, -1.42], [8.6, -1.68], [8.3, -1.82], [7.4, -1.5], [6.2, -0.9], [5.3, -0.6], [4.4, -0.4], [0, -0.2]], { seg: 48, warp: wave, smooth: 2 }), 'hat', { shade: (p, n) => (n.y < -0.35 ? 0.74 : 1) });
  onHat(s, revolve([[5.5, 1.62], [5.86, 1.5], [5.96, 0.85], [5.98, 0.3], [5.7, 0.12]], { seg: 40 }), 'band');
  onHat(s, put(ball(0.95, 0.42, 0.95, { seg: 14, rings: 8 }), [0, 6.4, 0]), 'hat');
  if (seams) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6, c = Math.cos(a), z = Math.sin(a), at = (r, y) => [c * r, y, z * r];
    onHat(s, tube(at(0.9, 6.36), at(5.0, 5.3), at(5.68, 1.5), 0.085, { seg: 5, rows: 12, tip: false }), 'hatSeam', { ink: 0 });
  }
  // the buckle and the leaf tucked under the band
  const side = leaf, az = side * 0.95, r = 6.05, put2 = (g, y, off, rot = [0, 0, 0]) => put(put(g, [0, 0, 0], rot), [Math.sin(az) * (r + off), y, -Math.cos(az) * (r + off)], [0, -az, 0]);
  onHat(s, put2(pillow(1.5, 1.25, 0.36, { k: 6, seg: 16, rings: 8 }), 0.86, 0), 'gold', { ink: 0.7 });
  onHat(s, put2(pillow(0.86, 0.62, 0.42, { k: 6, seg: 12, rings: 6 }), 0.86, 0.02), 'band', { ink: 0 });
  for (const [lx, ly, len, w] of [[side * 1.75, 1.2, 3.3, 1.0], [side * 0.85, 1.1, 2.3, 0.72]]) {
    const b = [Math.sin(az) * r + lx * 0.3, ly, -Math.cos(az) * r], t = [Math.sin(az) * (r + 1.2) + lx * 0.75, ly + len, -Math.cos(az) * (r + 0.7)], m = [(b[0] + t[0]) / 2 + side * 0.7, (b[1] + t[1]) / 2 - 0.2, (b[2] + t[2]) / 2 - 0.7];
    onHat(s, tube(b, m, t, (u) => w * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + u * 0.94)), 0.8), { flat: 0.16, out: [0.2, 0.3, -1], seg: 8, rows: 9 }), 'leaf');
    onHat(s, tube(b, m, t, () => 0.09, { seg: 5, rows: 8, tip: false }), 'leafDark', { ink: 0 });
  }
}

export function helmet(s) {
  const egg = (p) => { p.z *= 1.14; if (p.z > 0) p.y -= 0.35 * (p.z / 7); };
  onHat(s, revolve([[0, 6.2], [2.0, 5.95], [4.0, 4.9], [5.6, 2.9], [6.25, 0.8], [6.4, -0.4], [6.1, -0.95], [5.4, -0.9], [0, -0.5]], { seg: 36, warp: egg }), 'helmet');
  onHat(s, revolve([[6.2, 0.2], [6.62, 0.05], [6.62, -0.6], [6.2, -0.85]], { seg: 36, warp: egg }), 'boot');
  // the green stripe over the top: the same shell a little larger, cut to a slab down the middle
  onHat(s, revolve([[0, 6.42], [2.0, 6.17], [4.12, 5.05], [5.8, 2.95], [6.45, 0.8], [6.4, 0.3], [0, 0.2]], { seg: 48, smooth: 2, warp: (p) => { egg(p); p.x = Math.max(-1.55, Math.min(1.55, p.x)); } }), 'helmetStripe', { ink: 0.5 });
  // and the dark vents beside it
  for (const k of [1, -1]) for (const [az, y, r, l] of [[0.62, 3.1, 5.35, 1.35], [1.25, 3.4, 5.1, 1.5], [1.95, 3.1, 5.45, 1.5]]) onHat(s, put(pillow(0.95, l * 1.5, 0.5, { k: 2.4, seg: 14, rings: 8 }), [k * Math.sin(az) * r, y, -Math.cos(az) * r * 1.13], [0.5 * Math.cos(az), -k * az, k * 0.3]), 'vent', { ink: 0 });
}

/* ---- hair ---- */
// the cap of hair over the skull, open at the face, then locks: a fringe, the sides, and a ruffled hem all round
export function hairCap(s, gear, { line = 0.34, back = -0.42, puff = 1.07, color = 'hair' } = {}) {
  const d = new THREE.Vector3(), o = new THREE.Vector3();
  const g = ball(1, 1, 1, { seg: 32, rings: 20, warp: (p) => {
    d.copy(p).normalize(); kidHead(d, o);
    const front = sm(0.1, -0.35, d.z), low = line * front + back * (1 - front);   // the lowest it reaches at this azimuth
    p.copy(o).multiplyScalar(d.y >= low ? puff - (gear ? (puff - 0.93) * sm(0.28, 0.5, d.y) : 0) : 0.9);
  } });
  s.add(tuck(put(g, [0, HEAD_Y, 0.12]), gear), color, 'head');
}
export function hem(s, locks, gear, color = 'hair') {
  for (const { az, y = 0, len = 3, w = 1.3, out = 1, sway = 0, drop = 1, flat = 0.55, flick = 0, bone = 'head' } of locks) {
    const dx = Math.sin(az), dz = -Math.cos(az), tx = Math.cos(az), tz = Math.sin(az), r = 5.7, y0 = HEAD_Y + y;
    const f = flick, a = [dx * (r - 0.2), y0, dz * (r - 0.5)], b = [dx * (r + 1.3 * out) + tx * sway * 0.2, y0 - len * 0.62 * drop, dz * (r + 0.95 * out) + tz * sway * 0.2], c = [dx * (r + 0.55 * out + f) + tx * sway, y0 - len * drop, dz * (r + 0.3 * out + f) + tz * sway];
    s.add(tuck(lock(a, b, c, w, { flat, out: [dx, 0.15, dz], rows: 9 }), gear), color, bone, { shade: (p) => 0.9 + 0.16 * sm(y0, y0 - len, p.y) });
  }
}

export const HAIR = {
  // the explorer's: thick, ruffled, flicking out under the brim
  messy: (s, gear) => {
    hairCap(s, gear, { line: 0.24, back: -0.62, puff: 1.12 });
    hem(s, [
      { az: 0.02, y: 2.4, len: 2.1, w: 1.25, sway: 0.7 }, { az: 0.33, y: 2.5, len: 2.0, w: 1.2, sway: 1.0 }, { az: -0.3, y: 2.4, len: 2.3, w: 1.3, sway: -0.6 }, { az: 0.64, y: 2.4, len: 2.7, w: 1.2, sway: 1.1 }, { az: -0.64, y: 2.4, len: 2.6, w: 1.25, sway: -1.15 },
    ], gear);
    // three heights of wide clumps from the temples round the back, every other one flicked outward
    for (const k of [1, -1]) hem(s, [
      { az: k * 0.96, y: 1.7, len: 4.6, w: 1.35, out: 1.2, sway: k * 0.5, flick: 0.2 }, { az: k * 1.28, y: 1.3, len: 4.3, w: 1.75, out: 1.5, sway: k * 1.1, flick: 1.5 }, { az: k * 1.42, y: 0.3, len: 5.0, w: 1.7, out: 1.3, sway: -k * 0.3, flick: 0.2 },
      { az: k * 1.72, y: 1.0, len: 4.6, w: 1.95, out: 1.6, sway: k * 1.0, flick: 1.9 }, { az: k * 2.02, y: -0.2, len: 4.9, w: 1.8, out: 1.4, sway: k * 0.4, flick: 0.5 }, { az: k * 2.3, y: 0.7, len: 4.9, w: 2.0, out: 1.5, sway: k * 0.9, flick: 1.7 },
      { az: k * 2.62, y: -0.4, len: 5.1, w: 1.8, out: 1.3, sway: k * 0.4, flick: 0.4 }, { az: k * 2.9, y: 0.4, len: 5.3, w: 1.9, out: 1.4, sway: k * 0.5, flick: 1.2 },
    ], gear);
    hem(s, [{ az: Math.PI, y: -0.6, len: 5.0, w: 1.7, out: 1.2, sway: 0.4, flick: 0.5 }], gear);
  },
  // the boy's: shorter and closer
  short: (s, gear) => {
    hairCap(s, gear, { line: 0.24, back: -0.4, puff: 1.08 });
    hem(s, [{ az: 0.05, y: 2.4, len: 2.2, w: 1.1, sway: -0.8 }, { az: 0.36, y: 2.5, len: 2.3, w: 1.1, sway: 0.7 }, { az: -0.26, y: 2.5, len: 2.5, w: 1.15, sway: -0.8 }, { az: 0.68, y: 2.3, len: 2.7, w: 1.05, sway: 0.8 }, { az: -0.6, y: 2.4, len: 2.6, w: 1.05, sway: -0.7 }], gear);
    for (const k of [1, -1]) hem(s, [
      { az: k * 1.02, y: 1.7, len: 3.5, w: 1.1, out: 1.1, sway: k * 0.4 }, { az: k * 1.75, y: 0.9, len: 3.5, w: 1.4, out: 1.5, sway: k * 0.7 }, { az: k * 2.1, y: 0.5, len: 3.8, w: 1.45, out: 1.35, sway: k * 0.5 }, { az: k * 2.5, y: 0.3, len: 4.0, w: 1.5, out: 1.25, sway: k * 0.4 }, { az: k * 2.9, y: 0.2, len: 4.1, w: 1.5, out: 1.2, sway: k * 0.3 },
    ], gear);
  },
};

export function ears(s, color = 'skin') {
  for (const k of [1, -1]) {
    s.add(put(ball(0.62, 1.25, 0.95, { seg: 12, rings: 9 }), [k * 5.85, HEAD_Y - 1.5, 0.35], [0, k * 0.25, 0]), color, 'head');
    s.add(put(ball(0.3, 0.72, 0.5, { seg: 10, rings: 7 }), [k * 6.3, HEAD_Y - 1.45, 0.02], [0, k * 0.25, 0]), 'earInner', 'head', { ink: 0 });
  }
}

/* ---- the raccoon ---- */
export function raccoonHead(d, out) {
  const rx = 6.6, ry = d.y > 0 ? 5.6 : 4.5, rz = 5.6, low = sm(0.1, -0.9, d.y);
  // full cheeks out to the sides, a flat brow, and the muzzle pushed forward low in the middle
  out.set(d.x * rx * (1 + 0.06 * Math.exp(-Math.pow((d.y + 0.25) / 0.35, 2)) - 0.12 * low), d.y * ry, d.z * rz);
  if (d.z < 0) { const m = Math.exp(-(Math.pow(d.x / 0.36, 2) + Math.pow((d.y + 0.36) / 0.3, 2))); out.z -= 1.9 * m; out.y += 0.12 * m; }
  return out;
}

function raccoon({ gear = null, vested = false } = {}) {
  const s = new Sculpt(BONE_NAMES, { occluders: OCC }), Y = RACCOON_Y;
  // legs with dark socks of fur and round paws
  for (const k of ['R', 'L']) {
    const x = X[k] * 1.55, sk = jointSkin('leg' + k, 'shin' + k, 3.3);
    s.add(put(revolve([[0, 6.6], [1.5, 6.3], [1.85, 5.4], [1.5, 4.1], [1.18, 3.0], [1.08, 2.0], [0, 1.7]], { seg: 18, smooth: 2 }), [x, 0, 0]), 'fur', null, { skin: sk });
    s.add(put(revolve([[1.1, 3.2], [1.3, 2.9], [1.24, 2.2], [1.2, 1.3], [0, 1.0]], { seg: 18, smooth: 2 }), [x, 0, 0.05]), 'furDark', 'shin' + k);
    s.add(put(ball(1.38, 0.98, 1.95, { seg: 18, rings: 12, warp: (p) => { if (p.y < 0) p.y *= 0.8; } }), [x, 0.8, -0.72]), 'furDark', 'foot' + k);
    for (const t of [-0.5, 0, 0.5]) s.add(put(ball(0.34, 0.42, 0.42, { seg: 8, rings: 6 }), [x + t, 0.62, -2.42 + Math.abs(t) * 0.4]), 'furDark', 'foot' + k, { ink: 0.5 });
  }
  s.add(revolve([[0, 11.2], [1.5, 11.0], [2.45, 10.2], [2.95, 8.7], [3.2, 7.2], [3.0, 5.9], [2.1, 5.1], [0, 4.9]], { seg: 30, sz: 0.88, smooth: 2 }), 'fur', null, { skin: (p) => ['hips', 'chest', sm(5.9, 7.6, p.y)] });
  if (!vested) s.add(put(ball(2.15, 3.1, 0.9, { seg: 22, rings: 14 }), [0, 7.75, -2.12], [0.06, 0, 0]), 'cream', null, { skin: (p) => ['hips', 'chest', sm(5.9, 7.6, p.y)], ink: 0 });
  arms(s, { sleeve: 'short', color: 'fur', cuff: 'fur', hand: 'furDark', girth: 0.92 });
  scarf(s); backpack(s, { piping: 'scarf' });
  if (vested) vest(s);
  // the head: grey-brown on top, cream below, painted by the face decal in front
  s.add(put(sculptHead(raccoonHead, 36, 24), [0, Y, 0]), 'fur', 'head');
  for (const k of [1, -1]) {
    // cheek ruffs, in cream with a dark one behind
    for (const [y, len, w, z, c] of [[-0.2, 2.7, 1.25, -0.6, 'cream'], [-1.5, 2.6, 1.3, -0.9, 'cream'], [-2.7, 2.2, 1.2, -1.2, 'cream'], [0.9, 2.2, 1.1, 0.5, 'fur'], [-0.7, 2.5, 1.3, 1.0, 'fur'], [-2.1, 2.4, 1.3, 1.0, 'fur']])
      s.add(lock([k * 5.3, Y + y + 0.7, z], [k * 7.0, Y + y + 0.35, z], [k * (6.1 + len * 0.5), Y + y - 0.75, z + 0.2], w, { flat: 0.7, out: [0, 0, 1] }), c, 'head');
    // ears: dark rim, cream inside
    const at = gear ? [k * 4.7, Y + 7.6, 0.9] : [k * 3.95, Y + 4.6, 0.2], rot = [0.05, k * -0.25, k * -0.42];   // through the helmet's sides
    const ear = (r, h, t) => ball(r, h, t, { seg: 18, rings: 12, warp: (p) => { if (p.y > 0) p.x *= 1 - 0.32 * p.y / h; } });
    s.add(put(ear(1.95, 2.75, 0.85), at, rot), 'furDark', 'ear' + (k > 0 ? 'R' : 'L'));
    s.add(put(ear(1.3, 2.0, 0.42), [at[0] - k * 0.02, at[1] + 0.05, at[2] - 0.66], rot), 'cream', 'ear' + (k > 0 ? 'R' : 'L'), { ink: 0 });
  }
  if (!gear) for (const [x, l, sw] of [[0, 2.0, 0.3], [0.9, 1.7, 0.9], [-0.9, 1.7, -0.7], [1.8, 1.3, 1.2], [-1.8, 1.3, -1.1]]) s.add(lock([x, Y + 4.7, -0.6], [x + sw * 0.2, Y + 5.6, -1.0], [x + sw, Y + 4.9 + l, -0.4], 0.75, { flat: 0.7 }), 'fur', 'head');
  s.add(put(ball(0.78, 0.55, 0.5, { seg: 14, rings: 10 }), [0, Y - 1.05, -7.35]), 'nose', 'head', { ink: 0.6 });
  // the ringed tail: seven bands along a curve up and back, blended over its three bones
  const c = new THREE.CatmullRomCurve3([[0, 6.0, 1.6], [0, 5.9, 4.2], [0, 7.3, 6.7], [0, 10.0, 8.0], [0, 12.6, 7.9]].map((q) => new THREE.Vector3(...q))), P = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3();
  const bands = 7, fat = (u) => (0.7 + 1.85 * Math.sin(Math.PI * Math.pow(u, 0.72) * 0.92)) * (u > 0.8 ? Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.8) / 0.2, 2))) : 1);
  for (let b = 0; b < bands; b++) {
    const g = revolve([0, 0.03, 0.2, 0.4, 0.6, 0.8, 0.97, 1].map((f, i, a) => [i === 0 || i === a.length - 1 ? 0 : 1, -f]), { seg: 18 }), A = g.attributes.position;
    for (let i = 0; i < A.count; i++) {
      const u = (b - A.getY(i) * 1.04) / bands, r = fat(Math.min(1, u)), x = A.getX(i) * r, z = A.getZ(i) * r;
      c.getPoint(Math.min(1, u), P); c.getTangent(Math.min(1, u), T); N.set(0, -T.z, T.y);
      A.setXYZ(i, P.x + x, P.y + N.y * z, P.z + N.z * z);
    }
    facingOut(A.array, g.index.array); g.computeVertexNormals();
    s.add(g, b % 2 ? 'cream' : 'furDark', null, { skin: (p) => (p.z < 5.6 ? ['tail1', 'tail2', sm(3.4, 5.4, p.z)] : ['tail2', 'tail3', sm(7.0, 9.2, p.y)]) });
  }
  if (gear === 'helmet') helmet(s);
  return s.build();
}
const RACCOON_Y = 15.6;
// the mask, painted on the decal: cream brows and muzzle, the dark patches round the eyes
function raccoonMask(g) {
  const el = (x, y, rx, ry, fill, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); };
  g.save(); g.beginPath(); g.ellipse(256, 292, 236, 168, 0, 0, Math.PI * 2); g.clip();
  for (const k of [1, -1]) { el(256 + k * 118, 252, 126, 62, '#f6e8cd', k * 0.34); el(256 + k * 170, 356, 92, 62, '#f6e8cd', -k * 0.35); }
  el(256, 372, 104, 74, '#f6e8cd'); el(256, 440, 170, 60, '#f6e8cd');
  for (const k of [1, -1]) el(256 + k * 124, 303, 90, 62, '#4f4038', k * 0.42);
  g.restore();
  const st = g.createLinearGradient(0, 185, 0, 345); st.addColorStop(0, 'rgba(110,90,72,0)'); st.addColorStop(0.45, 'rgba(110,90,72,.95)'); st.addColorStop(1, 'rgba(110,90,72,.5)');
  g.beginPath(); g.moveTo(236, 180); g.quadraticCurveTo(250, 270, 238, 345); g.lineTo(274, 345); g.quadraticCurveTo(262, 270, 276, 180); g.closePath(); g.fillStyle = st; g.fill();
}

/* ---- people ---- */
export const OCC = [{ c: [0, 15.4, 0.1], r: 5.6, not: 'head' }, { c: [0, 8.4, 0], r: 2.4, not: 'chest' }, { c: [0, 8.2, 3.5], r: 2.0, not: 'pack' }];

function person({ hair = 'messy', gear = 'pith', sleeve = 'long', leaf = 1 } = {}) {
  const s = new Sculpt(BONE_NAMES, { occluders: OCC });
  legs(s, { bootTrim: 'bootTrim' });
  s.add(revolve(TORSO, { seg: 28, sz: DEPTH }), 'shirt', 'chest');
  vest(s); scarf(s); backpack(s);
  arms(s, { sleeve });
  s.add(put(revolve([[1.3, 0.9], [1.35, 0], [1.4, -0.9]], { seg: 14 }), [0, 10.9, 0.1]), 'skin', 'chest');
  s.add(put(sculptHead(kidHead), [0, HEAD_Y, 0]), 'skin', 'head', { shade: (p) => 1 - 0.16 * sm(HEAD_Y + 1.2, HEAD_Y + 3, p.y) });
  ears(s);
  HAIR[hair](s, gear);
  if (gear === 'pith') pithHat(s, { leaf }); else if (gear === 'helmet') helmet(s);
  return s.build();
}

const CLOTHES = { hat: 0xf6e2b4, hatSeam: 0xc9ab78, band: 0x80502d, gold: 0xe9b949, leaf: 0x7cc04a, leafDark: 0x4c8a34, shirt: 0xffefcf, sock: 0xfffaf0, shorts: 0xd9b57f, boot: 0x835434, bootTrim: 0x553520, sole: 0x3f2a20, bag: 0xa36a3c, bagDark: 0x7f4f2a, helmet: 0xf7ecd2, helmetStripe: 0x79c65a, vent: 0x4a3324, earInner: 0xf5b293 };

export const LOOKS = {
  explorer: { id: 'explorer', build: (gear) => person({ hair: 'messy', gear }), palette: { ...SKIN, ...CLOTHES, hair: 0x8b5b38, vest: 0x6a9a45, vestDark: 0x4b7a33, scarf: 0x5fb457, scarfDark: 0x479444 }, face: {}, surface: kidHead, headY: HEAD_Y },
  boy: { id: 'boy', build: (gear) => person({ hair: 'short', gear, sleeve: 'short', leaf: -1 }), palette: { ...SKIN, ...CLOTHES, hair: 0x4a3527, vest: 0x2f7567, vestDark: 0x245c52, scarf: 0x2f8a72, scarfDark: 0x246e5b, bag: 0x9b6238 }, face: { smile: 0.55, brow: '#3f2b1f', iris: ['#2c1710', '#5f341c', '#a96c36'] }, surface: kidHead, headY: HEAD_Y },
  raccoon: { id: 'raccoon', vests: true, build: (gear, vested) => raccoon({ gear: gear === 'helmet' ? 'helmet' : null, vested }), palette: { ...CLOTHES, fur: 0x9a8468, furDark: 0x574639, cream: 0xf6e8cd, nose: 0x2c211d, scarf: 0x3c9aa0, scarfDark: 0x2b7b82, vest: 0x3c9aa0, vestDark: 0x2b7b82, bag: 0x9a6438 }, surface: raccoonHead, headY: RACCOON_Y,
    face: { mask: raccoonMask, eyeX: 116, eyeY: 298, eyeW: 38, eyeH: 44, white: false, line: '#1d120d', iris: ['#2a130b', '#7d3a1a', '#cf7f3a'], brow: null, nose: null, blush: null, snout: true, mouthY: 388, mouthW: 32, smile: 0 } },
};
export const lookFace = (look) => faceGeometry(look.surface, look.headY);
