// The villagers near the player, after the twelve drawings of the 2D game (app2d/npcs.js: the eight resident roles and
// the four atlas guides). Made of the same parts as the explorers (figure/looks.js) with fewer faces; each look is built
// once and shared by everyone who wears it.
import * as THREE from 'three';
import { Sculpt, ball, revolve, tube, lock, pillow, hoop, put, coarser } from './sculpt.js';
import { BONE_NAMES, OCC, SKIN, TORSO, DEPTH, HEAD_Y, HAIR, X, sm, grow, onTorso, kidHead, sculptHead, legs, arms, vest, scarf, backpack, ears, hairCap, hem, onHat } from './looks.js';

/* ---- clothes ---- */
const across = (y0, y1) => (p) => ['hips', 'chest', sm(y0, y1, p.y)];
// a closed jacket or coat with lapels, a shirt front, buttons and maybe a tie
function jacket(s, { color = 'top', trim = 'topDark', hem: low = 5.7, buttons = 'button', tie = null, lapel = true } = {}) {
  s.add(revolve(grow([[1.5, 10.75], [2.2, 10.25], [2.6, 9.4], [2.68, 8.2], [2.78, 7.0], [2.95, low + 0.25], [2.75, low]], 0.24), { seg: 32, sz: DEPTH }), color, null, { skin: across(5.6, 7.2) });
  if (lapel) {
    s.add(put(tube([0, 10.9, -2.0], [0, 9.9, -2.62], [0, 8.7, -2.72], (u) => 1.05 * (1 - u) + 0.05, { flat: 0.22, out: [0, 0, -1], seg: 10, rows: 6 })), 'shirt', 'chest', { ink: 0.4 });
    for (const k of [1, -1]) s.add(tube([k * 1.05, 10.75, -1.75], [k * 1.0, 9.8, -2.75], [k * 0.12, 8.5, -2.86], (u) => 0.52 - 0.3 * u, { flat: 0.32, out: [0, 0, -1], seg: 8, rows: 7, tip: false }), trim, 'chest', { ink: 0.7 });
  }
  if (tie) { s.add(put(ball(0.34, 0.32, 0.26, { seg: 10, rings: 7 }), [0, 10.05, -2.55]), tie, 'chest', { ink: 0.6 }); s.add(tube([0, 9.95, -2.6], [0, 9.3, -2.92], [0, 8.3, -2.95], (u) => 0.22 + 0.24 * u, { flat: 0.3, out: [0, 0, -1], seg: 8, rows: 6, tip: false }), tie, 'chest', { ink: 0.6 }); }
  if (buttons) for (const y of tie || lapel ? [8.0, 6.9] : [9.4, 8.3, 7.2]) { const q = onTorso(0.02, y, 0.42); s.add(put(ball(0.2, 0.2, 0.12, { seg: 8, rings: 6 }), q.at, q.rot), buttons, 'chest', { ink: 0.3 }); }
}
function collar(s, color = 'shirt') { for (const k of [1, -1]) s.add(put(pillow(1.35, 0.5, 0.85, { k: 3.5, seg: 14, rings: 6 }), [k * 0.8, 10.5, -1.75], [0.5, k * 0.35, k * -0.5]), color, 'chest', { ink: 0.7 }); }
function shirt(s, color = 'shirt') { s.add(revolve(TORSO, { seg: 28, sz: DEPTH }), color, 'chest'); collar(s, color); }
function belt(s, { color = 'belt', pouches = false, over = 0 } = {}) {   // over: how much wider, to go round a coat
  s.add(revolve(grow([[2.62, 6.72], [2.98, 6.62], [2.98, 6.02], [2.62, 5.92]], over), { seg: 28, sz: DEPTH }), color, 'hips');
  s.add(put(pillow(0.95, 0.72, 0.3, { k: 5, seg: 12, rings: 6 }), [0, 6.32, -2.55 - over]), 'metal', 'hips', { ink: 0.5 });
  if (pouches) for (const a of [0.85, 1.35, -0.85, -1.35]) s.add(put(pillow(0.85, 1.15, 0.7, { k: 4.5, seg: 12, rings: 6 }), [Math.sin(a) * (3.05 + over), 6.1, -Math.cos(a) * (2.7 + over)], [0, -a, 0]), color, 'hips', { ink: 0.8 });
}
// a strap from the front `from`, over the shoulder and down the back
function braces(s, k, color, from) {
  s.add(tube(from, [k * 1.65, 11.0, -2.5], [k * 1.75, 10.85, -0.1], 0.36, { flat: 0.4, out: [0, 0.5, -1], seg: 8, rows: 8, tip: false }), color, 'chest', { ink: 0.7 });
  s.add(tube([k * 1.75, 10.85, -0.2], [k * 1.65, 11.0, 2.75], [k * 1.2, 7.4, 2.75], 0.36, { flat: 0.4, out: [0, 0.5, 1], seg: 8, rows: 9, tip: false }), color, 'chest', { ink: 0.7 });
}
// dungarees: the bib in front and the braces over the shoulders (the trousers come from `legs`)
function bib(s, { color = 'bottom', top = 9.1 } = {}) {
  s.add(revolve(grow([[2.62, 7.6], [2.76, 7.0], [2.78, 6.2], [2.6, 5.9]], 0.2), { seg: 28, sz: DEPTH }), color, 'hips');
  s.add(put(revolve(grow([[2.5, top], [2.66, top - 0.12], [2.72, 7.6], [2.76, 6.6], [2.6, 6.5]], 0.22), { seg: 14, sz: DEPTH, arc: 1.75 }), [0, 0, 0], [0, Math.PI, 0]), color, 'chest');
  s.add(put(pillow(1.7, 1.15, 0.3, { k: 5, seg: 14, rings: 6 }), onTorso(0, 8.0, 0.32).at), 'bottomDark', 'chest', { ink: 0.6 });
  for (const k of [1, -1]) {
    braces(s, k, color, [k * 1.45, top - 0.1, -2.45]);
    s.add(put(ball(0.3, 0.3, 0.2, { seg: 8, rings: 6 }), [k * 1.45, top - 0.3, -2.62]), 'metal', 'chest', { ink: 0.5 });
  }
}
function skirt(s, { color = 'bottom', apron = null } = {}) {
  s.add(revolve([[0, 7.1], [2.6, 7.0], [2.85, 6.3], [3.3, 4.6], [3.75, 2.75], [3.7, 2.45], [3.3, 2.5], [2.4, 3.6], [0, 4.2]], { seg: 32, sz: 0.9, warp: (p) => { const a = Math.atan2(p.x, p.z), f = 1 + 0.045 * sm(6, 3, p.y) * Math.cos(a * 9); p.x *= f; p.z *= f; } }), color, 'hips');
  if (apron) {
    s.add(put(revolve([[2.8, 7.0], [3.05, 6.3], [3.5, 4.6], [3.85, 3.3], [3.65, 3.2]], { seg: 16, sz: 0.9, arc: 1.9 }), [0, 0, -0.08], [0, Math.PI, 0]), apron, 'hips');
    s.add(revolve([[2.8, 7.15], [3.0, 7.0], [3.0, 6.6], [2.8, 6.45]], { seg: 24, sz: 0.88 }), apron, 'hips', { ink: 0.6 });
    for (const k of [1, -1]) s.add(tube([0, 6.8, 2.7], [k * 1.2, 7.7, 3.2], [k * 1.6, 6.3, 3.0], (u) => 0.2 + 0.5 * Math.sin(u * Math.PI), { flat: 0.35, seg: 8, rows: 7 }), apron, 'hips', { ink: 0.7 });
  }
}
// a cardigan or open shirt over the torso
function openTop(s, { color = 'top', trim = 'topDark', low = 5.5 } = {}) {
  s.add(revolve(grow([[1.5, 10.75], [2.2, 10.3], [2.62, 9.4], [2.7, 8.2], [2.82, 7.0], [3.05, low + 0.3], [2.85, low]], 0.3), { seg: 32, sz: DEPTH, arc: Math.PI * 2 - 0.62 }), color, null, { skin: across(5.6, 7.2) });
  for (const k of [1, -1]) s.add(tube(onTorso(k * 0.31, 10.5, 0.2).at, onTorso(k * 0.31, 8.3, 0.5).at, onTorso(k * 0.31, low + 0.15, 0.68).at, 0.24, { seg: 6, rows: 8, tip: false }), trim, 'chest', { ink: 0.5 });
}
// reflective bands: two on the coat, one on each arm and leg
function stripes(s, color = 'stripe') {
  for (const [y, r] of [[8.75, 2.98], [7.45, 3.06]]) s.add(revolve([[r - 0.12, y + 0.24], [r + 0.06, y + 0.2], [r + 0.08, y - 0.2], [r - 0.1, y - 0.24]], { seg: 28, sz: DEPTH }), color, 'chest', { ink: 0.3 });
  for (const k of ['R', 'L']) {
    s.add(put(revolve([[1.28, 0.24], [1.44, 0.2], [1.44, -0.2], [1.28, -0.24]], { seg: 14 }), [X[k] * 2.75, 8.75, 0]), color, 'arm' + k, { ink: 0.3 });
    s.add(put(revolve([[1.38, 0.22], [1.54, 0.18], [1.54, -0.18], [1.38, -0.22]], { seg: 14 }), [X[k] * 1.5, 2.55, 0]), color, 'shin' + k, { ink: 0.3 });
  }
}

/* ---- hats, set on the head as the explorers' ---- */
const NAPE = [[5.3, -0.6], [4.4, -0.4], [0, -0.2]];
function brimHat(s, crown, brim, { color = 'hat', wave = 0.3, band = true, shade = null } = {}) {
  const w = (p) => { const r = Math.hypot(p.x, p.z), a = Math.atan2(p.x, -p.z); p.y += sm(5.8, 8.6, r) * wave * Math.cos(2 * a); };
  onHat(s, revolve([...crown, ...brim, ...NAPE], { seg: 40, smooth: 2, warp: w }), color, { shade });
  if (band) onHat(s, revolve([[5.42, 1.7], [5.86, 1.5], [5.98, 0.85], [6.0, 0.3], [5.7, 0.1]], { seg: 32 }), 'band');
}
const HATS = {
  straw: (s) => brimHat(s, [[0, 5.2], [2.6, 5.1], [4.5, 4.3], [5.4, 2.4], [5.7, 0.4]], [[7.2, -0.35], [9.2, -0.95], [9.5, -1.2], [9.1, -1.35], [7.2, -0.95]], { wave: 0.45, shade: (p) => 0.9 + 0.1 * Math.sign(Math.sin((p.y < 0.2 ? Math.hypot(p.x, p.z) * 5 : p.y * 7))) }),
  field: (s) => brimHat(s, [[0, 4.9], [2.0, 5.15], [4.2, 4.7], [5.25, 3.0], [5.7, 0.4]], [[6.7, -0.35], [7.9, -0.75], [8.1, -1.0], [7.8, -1.12], [6.6, -0.85]]),
  fire: (s) => {
    brimHat(s, [[0, 5.9], [2.4, 5.6], [4.5, 4.4], [5.6, 2.4], [5.9, 0.4]], [[6.9, -0.45], [8.0, -0.95], [8.1, -1.25], [7.6, -1.3], [6.4, -0.9]], { wave: 0.15 });
    onHat(s, revolve([[0, 6.35], [2.5, 6.0], [4.8, 4.75], [6.0, 2.6], [6.3, 0.9], [5.6, 0.6], [0, 0.5]], { seg: 36, smooth: 2, warp: (p) => { p.x = Math.max(-0.5, Math.min(0.5, p.x)); } }), 'hat', { ink: 0.6 });
    onHat(s, put(revolve([[0, 0.5], [1.35, 0.42], [1.5, 0], [1.4, -0.3], [0, -0.4]], { seg: 18 }), [0, 1.9, -6.35], [-Math.PI / 2, 0, 0]), 'band'); onHat(s, put(ball(1.02, 1.02, 0.42, { seg: 14, rings: 8 }), [0, 1.9, -6.75]), 'lamp', { ink: 0 });
  },
  cap: (s) => {
    onHat(s, revolve([[0, 3.7], [3.4, 3.6], [6.0, 3.05], [6.75, 2.35], [6.3, 1.5], [5.85, 1.0], [5.8, -0.7], [5.3, -0.9], [0, -0.5]], { seg: 36, smooth: 2, warp: (p) => { p.y += sm(0.5, 2.6, p.y) * (-p.z * 0.11); } }), 'hat');
    onHat(s, revolve([[5.8, 0.85], [6.05, 0.65], [6.05, -0.35], [5.8, -0.55]], { seg: 32 }), 'band');
    onHat(s, put(ball(4.7, 0.34, 2.5, { seg: 24, rings: 8 }), [0, -0.85, -5.7], [-0.32, 0, 0]), 'visor');
    onHat(s, put(ball(0.95, 1.05, 0.4, { seg: 12, rings: 8 }), [0, 2.05, -6.5], [0.12, 0, 0]), 'gold', { ink: 0.7 });
  },
  beanie: (s) => {
    onHat(s, revolve([[0, 5.9], [2.4, 5.6], [4.7, 4.3], [5.9, 2.2], [6.2, 0], [5.4, -0.6], [0, -0.4]], { seg: 36, smooth: 2, warp: (p) => { const a = Math.atan2(p.x, p.z), f = 1 + 0.018 * Math.cos(a * 18); p.x *= f; p.z *= f; } }), 'hat');
    onHat(s, revolve([[5.7, 1.0], [6.45, 0.85], [6.7, 0.1], [6.65, -0.9], [6.3, -1.5], [5.6, -1.5]], { seg: 36, warp: (p) => { const a = Math.atan2(p.x, p.z), f = 1 + 0.022 * Math.cos(a * 18); p.x *= f; p.z *= f; } }), 'hatFold');
  },
};

/* ---- hair ---- */
// thick locks from the crown down to the hem: a bare head
function mop(s, { n = 12, w = 2.1, len = 1, part = 0 } = {}) {
  for (let i = 0; i < n; i++) {
    const az = (i / n) * Math.PI * 2 + 0.26, c = Math.cos(az), sn = Math.sin(az), front = sm(0.55, 0.95, c), r = 6.75, low = HEAD_Y + (front ? 1.5 + 0.9 * front : -1.0 - 1.2 * len * (1 - front));
    s.add(lock([part + sn * 0.7, HEAD_Y + 6.1, -c * 0.7 + 0.3], [part * 0.4 + sn * 6.5, HEAD_Y + 6.9, -c * 6.2 + 0.3], [sn * r, low, -c * (r - 0.35)], w, { flat: 0.42, out: [sn, 0.8, -c], seg: 8, rows: 9 }), 'hair', 'head', { ink: 0.8, shade: () => 0.94 + 0.1 * (i % 2) });
  }
}
const side = (s, gear, len = 4.2) => { for (const k of [1, -1]) hem(s, [{ az: k * 1.12, y: 1.6, len, w: 0.8, out: 1.0, sway: k * 0.3 }], gear); };
const FRINGE = [{ az: 0.2, y: 2.5, len: 1.9, w: 1.3, sway: 1.3 }, { az: 0.55, y: 2.5, len: 2.4, w: 1.3, sway: 1.3 }, { az: -0.18, y: 2.5, len: 1.9, w: 1.3, sway: -1.2 }, { az: -0.55, y: 2.5, len: 2.6, w: 1.3, sway: -1.4 }, { az: 0.92, y: 2.2, len: 3.0, w: 1.2, sway: 0.8 }, { az: -0.92, y: 2.2, len: 3.0, w: 1.2, sway: -0.8 }];
const HAIRS = {
  ...HAIR,
  tidy: (s, gear) => { HAIR.short(s, gear); if (!gear) mop(s, { n: 11, w: 1.9, len: 0.4, part: -1 }); },
  bob: (s, gear) => { HAIR.messy(s, gear); mop(s, { n: 12, w: 2.3, len: 1.3, part: 0.4 }); },
  // combed back into a bun: high on a bare head, low under a hat
  bun: (s, gear) => {
    hairCap(s, gear, { line: 0.32, back: -0.5, puff: 1.09 }); side(s, gear); hem(s, FRINGE, gear);
    const at = gear ? [0, HEAD_Y - 2.6, 6.7] : [0, HEAD_Y + 6.9, 2.2], r = gear ? 1.9 : 2.5;
    s.add(put(ball(r, r * 0.9, r, { seg: 18, rings: 12 }), at), 'hair', 'head'); s.add(put(hoop(r * 0.72, 0.34, 20), [at[0], at[1] + (gear ? 0.1 : -r * 0.62), at[2] - (gear ? r * 0.6 : 0)], [gear ? Math.PI / 2 : 0.2, 0, 0]), 'hair', 'head', { ink: 0.7, shade: () => 0.8 });
    if (!gear) for (let i = 0; i < 9; i++) { const az = (i / 9) * Math.PI * 2 + 0.35, sn = Math.sin(az), c = Math.cos(az); s.add(lock([sn * 6.35, HEAD_Y + 0.7 + 1.8 * sm(0.3, 0.9, c), -c * 6.0], [sn * 5.7, HEAD_Y + 5.6, -c * 5.5], [sn * 1.0, HEAD_Y + 6.6, 1.9 - c], 1.5, { flat: 0.34, out: [sn, 0.5, -c], seg: 8, rows: 8 }), 'hair', 'head', { ink: 0.6, shade: () => 0.92 + 0.12 * (i % 2) }); }
  },
  tail: (s, gear) => {
    hairCap(s, gear, { line: 0.24, back: -0.55, puff: 1.09 }); side(s, gear, 4.6); hem(s, FRINGE, gear);
    s.add(put(ball(0.75, 0.75, 0.75, { seg: 10, rings: 8 }), [0, HEAD_Y - 2.4, 6.2]), 'band', 'head', { ink: 0.6 });
    for (const [x, l, w] of [[0, 5.4, 1.6], [1.0, 4.6, 1.2], [-1.0, 4.6, 1.2]]) s.add(lock([x * 0.4, HEAD_Y - 2.4, 6.3], [x * 1.3, HEAD_Y - 3.2, 8.8], [x, HEAD_Y - 2.4 - l, 7.8], w, { flat: 0.7 }), 'hair', 'head');
  },
};

/* ---- what they carry: on a forearm at rest -Z is up once the arm is raised in front ---- */
const veg = (s, at, bone, k = 1) => {
  for (const [x, y, z, r, c] of [[-0.8, 0.5, -0.5, 0.85, 'red'], [0.75, 0.45, -0.6, 0.8, 'orange'], [0.1, 0.55, 0.65, 0.85, 'red'], [-0.95, 0.4, 0.7, 0.65, 'orange']]) s.add(put(ball(r * k, r * k * 0.9, r * k, { seg: 12, rings: 8 }), [at[0] + x * k, at[1] + y * k, at[2] + z * k]), c, bone, { ink: 0.7 });
  for (const [x, z, a] of [[0.9, 0.5, 0.5], [0.2, 0.2, 0], [-0.3, 0.9, -0.5]]) s.add(put(ball(0.7 * k, 1.2 * k, 0.45 * k, { seg: 10, rings: 8 }), [at[0] + x * k, at[1] + 1.35 * k, at[2] + z * k], [0, a * 2, a]), 'leaf', bone, { ink: 0.7 });
};
function basket(s, at, bone, k = 1) {
  s.add(put(revolve([[2.0, 0.55], [2.25, 0.45], [2.05, -0.4], [1.6, -1.35], [0, -1.45]], { seg: 24, sz: 0.82 }), at, [0, 0, 0], k), 'wicker', bone, { shade: (p) => 0.88 + 0.12 * Math.sign(Math.sin(p.y * 8)) });
  s.add(put(hoop(2.12, 0.26, 24), [at[0], at[1] + 0.5 * k, at[2]], [0, 0, 0], [k, k, k * 0.82]), 'wickerDark', bone, { ink: 0.7 });
  veg(s, [at[0], at[1] + 0.15 * k, at[2]], bone, k);
}
const PROPS = {
  scroll: (s) => { s.add(put(revolve([[0, 2.3], [0.72, 2.3], [0.78, 2.1], [0.7, 0], [0.78, -2.1], [0.72, -2.3], [0, -2.3]], { seg: 14 }), [2.75, 5.0, -1.4], [Math.PI / 2, 0, 0]), 'paper', 'foreR'); s.add(put(revolve([[0.72, 0.3], [0.86, 0.2], [0.86, -0.2], [0.72, -0.3]], { seg: 12 }), [2.75, 5.0, -1.4], [Math.PI / 2, 0, 0]), 'band', 'foreR', { ink: 0.5 }); },
  book: (s) => { s.add(put(pillow(3.0, 3.6, 0.95, { k: 9, seg: 16, rings: 8 }), [0, 7.9, -3.7], [-0.35, 0, 0.06]), 'book', 'chest'); s.add(put(pillow(2.7, 3.3, 0.7, { k: 9, seg: 16, rings: 8 }), [0.22, 7.95, -3.66], [-0.35, 0, 0.06]), 'paper', 'chest', { ink: 0.3 }); },
  folder: (s) => { s.add(put(pillow(0.7, 3.0, 3.8, { k: 9, seg: 16, rings: 8 }), [2.35, 5.5, -1.9], [0, 0, 0.1]), 'paper', 'foreR'); },
  board: (s) => { s.add(put(pillow(3.3, 0.36, 4.2, { k: 9, seg: 16, rings: 6 }), [-2.9, 4.9, -1.9]), 'book', 'foreL'); s.add(put(pillow(2.7, 0.2, 3.5, { k: 9, seg: 16, rings: 6 }), [-2.9, 4.68, -2.0]), 'paper', 'foreL', { ink: 0.3 }); },
  basketArm: (s) => { basket(s, [-3.9, 3.7, -0.3], 'foreL', 0.95); s.add(put(tube([-1.7, 0, 0], [0, 4.6, 0], [1.7, 0, 0], 0.22, { seg: 6, rows: 10, tip: false }), [-3.9, 4.0, -0.3]), 'wickerDark', 'foreL', { ink: 0.7 }); },
  basketHug: (s) => { basket(s, [0, 7.3, -4.3], 'chest', 1.05); },
  glasses: (s) => { for (const k of [1, -1]) s.add(put(ball(0.85, 1.35, 0.8, { seg: 12, rings: 8 }), [k * 0.95, 8.3, -3.35], [0.3, 0, 0]), 'dark', 'chest'); s.add(put(pillow(1.2, 0.6, 0.5, { seg: 12, rings: 6 }), [0, 8.4, -3.3]), 'dark', 'chest', { ink: 0.5 }); for (const k of [1, -1]) s.add(tube([k * 0.95, 9.3, -3.0], [k * 1.8, 11.2, -1.8], [k * 1.6, 10.9, 0.6], 0.2, { seg: 6, rows: 8, tip: false }), 'dark', 'chest', { ink: 0.4 }); },
  rope: (s) => { for (const [r, x, a] of [[1.75, 0, 0], [1.6, 0.35, 0.12], [1.9, -0.35, -0.1]]) s.add(put(hoop(r, 0.34, 24), [3.9 + x, 6.2, -0.3], [0, 0, Math.PI / 2 + a]), 'paper', 'foreR', { ink: 0.7 }); },
};
// spectacles: rims before the eyes, a bridge and the arms
function spectacles(s, color = 'frame') {
  const y = HEAD_Y - 0.95, r = 1.5;
  for (const k of [1, -1]) {
    s.add(put(hoop(r, 0.15, 24), [k * 2.35, y, -5.5], [Math.PI / 2 - 0.05, 0, k * -0.24]), color, 'head', { ink: 0.35, ao: 0 });
    s.add(tube([k * 3.8, y + 0.2, -5.05], [k * 5.4, y + 0.4, -4.4], [k * 5.9, y, 0], 0.13, { seg: 6, rows: 7, tip: false }), color, 'head', { ink: 0.35, ao: 0 });
  }
  s.add(tube([-0.9, y, -5.7], [0, y + 0.45, -5.85], [0.9, y, -5.7], 0.14, { seg: 6, rows: 5, tip: false }), color, 'head', { ink: 0.35, ao: 0 });
}

/* ---- faces: what is drawn over the shared one ---- */
const BROWN = '#3b2a20', GREY = '#8d8580';
const adult = { eyeX: 104, eyeY: 296, eyeW: 29, eyeH: 40, browUp: 24, browW: 11, brow: BROWN, line: '#33201a', iris: ['#23130c', '#4e2d1b', '#8f5e38'], mouthY: 372, mouthW: 26, smile: 0, blush: 'rgba(255,140,120,.38)' };
const guide = { eyeX: 110, eyeY: 298, eyeW: 40, eyeH: 54, brow: BROWN, iris: ['#23130c', '#54301c', '#9a6438'], smile: 1 };
const moustache = (color) => (g) => { g.fillStyle = color; for (const k of [1, -1]) { g.beginPath(); g.moveTo(256, 350); g.quadraticCurveTo(256 + k * 34, 338, 256 + k * 60, 368); g.quadraticCurveTo(256 + k * 30, 374, 256, 364); g.closePath(); g.fill(); } };
const stubble = (color, alpha) => (g) => {
  const fade = g.createLinearGradient(96, 0, 416, 0);   // gone before the drawing's edge at the cheeks
  for (const [k, a] of [[0, '00'], [0.22, 'ff'], [0.78, 'ff'], [1, '00']]) fade.addColorStop(k, color + a);
  g.save(); g.globalAlpha = alpha; g.fillStyle = fade; g.beginPath(); g.moveTo(92, 330); g.quadraticCurveTo(150, 372, 200, 356); g.quadraticCurveTo(256, 338, 312, 356); g.quadraticCurveTo(362, 372, 420, 330); g.quadraticCurveTo(400, 470, 256, 476); g.quadraticCurveTo(112, 470, 92, 330); g.closePath(); g.fill();
  g.globalAlpha = 1; g.restore(); g.fillStyle = '#f3c09b'; g.beginPath(); g.ellipse(256, 378, 40, 18, 0, 0, Math.PI * 2); g.fill();
};

/* ---- the twelve ---- */
function build(o) {
  return coarser(0.62, () => {
    const s = new Sculpt(BONE_NAMES, { occluders: OCC }), gear = o.hat ? (o.hat === 'cap' || o.hat === 'beanie' ? o.hat : 'hat') : null;
    legs(s, { shorts: 'bottom', boot: 'boot', bootTop: 2.5, bootTrim: null, ...o.legs });
    o.wear(s);
    arms(s, { sleeve: 'long', color: 'top', cuff: 'topDark', ...o.arms });
    s.add(put(revolve([[1.3, 0.9], [1.35, 0], [1.4, -0.9]], { seg: 14 }), [0, 10.9, 0.1]), 'skin', 'chest');
    s.add(put(sculptHead(kidHead), [0, HEAD_Y, 0]), 'skin', 'head', { shade: (p) => 1 - (o.hat ? 0.16 : 0.04) * sm(HEAD_Y + 1.2, HEAD_Y + 3, p.y) });
    ears(s);
    HAIRS[o.hair](s, gear);
    if (o.hat) HATS[o.hat](s);
    if (o.spectacles) spectacles(s);
    if (o.prop) PROPS[o.prop](s);
    return s.build();
  });
}
const BASE = { ...SKIN, earInner: 0xf5b293, hair: 0x4a372b, shirt: 0xfff3dc, top: 0xfff3dc, topDark: 0xe6d3b0, bottom: 0xcaa877, bottomDark: 0x9c7d50, sock: 0xfff6e6, boot: 0x7a4e32, bootTrim: 0x553520, sole: 0x3a2820, belt: 0x3a2f2a, metal: 0xc9ced4, gold: 0xf0bd45, button: 0xf0bd45, band: 0x7a4f30, hat: 0xe8c987, dark: 0x3a3634, visor: 0x23262f, paper: 0xf4e6c3, book: 0x8a5a38, wicker: 0xd09a55, wickerDark: 0xa8733a, red: 0xdb4a3c, orange: 0xf39a2f, leaf: 0x63ab45, frame: 0x7a5230, lamp: 0xfff6d8, stripe: 0xf3f0dc, bag: 0x7a6248, bagDark: 0x5c4936, vest: 0x5f8a52, vestDark: 0x446a3c, scarf: 0x63b45a, scarfDark: 0x4a9445 };
const look = (id, o) => ({ id, gear: 'own', build: () => build(o), palette: { ...BASE, ...o.palette }, face: o.face, faceSize: 256, surface: kidHead, headY: HEAD_Y, hold: o.hold || null });

const FRONT = { armR: [0.55, 0, 0.12], foreR: [1.15, 0, 0] }, FRONT_L = { armL: [0.55, 0, -0.12], foreL: [1.15, 0, 0] }, HUG = { armR: [0.75, 0, -0.1], foreR: [0.75, 0.75, 0], armL: [0.75, 0, 0.1], foreL: [0.75, -0.75, 0] };
export const FOLK = {
  'resident-police': look('resident-police', {
    hat: 'cap', hair: 'bun', face: { ...adult, lashes: true }, arms: { sleeve: 'short', cuff: 'top' }, legs: { long: true, bootTop: 2.0 },
    wear: (s) => { shirt(s, 'top'); s.add(tube([0, 10.1, -2.4], [0, 9.0, -2.95], [0, 7.4, -2.75], (u) => 0.26 + 0.2 * u, { flat: 0.3, out: [0, 0, -1], tip: false }), 'bottom', 'chest', { ink: 0.6 }); for (const k of [1, -1]) { const q = onTorso(k * 0.62, 9.0, 0.16); s.add(put(pillow(1.25, 1.0, 0.3, { seg: 12, rings: 6 }), q.at, q.rot), 'topDark', 'chest', { ink: 0.6 }); s.add(put(pillow(1.5, 0.35, 1.3, { seg: 12, rings: 6 }), [k * 2.1, 10.45, 0], [0, 0, k * -0.35]), 'bottom', 'chest', { ink: 0.6 }); } belt(s, { pouches: true }); },
    palette: { top: 0x9cc4ea, topDark: 0x6f9fd0, bottom: 0x35436b, bottomDark: 0x28345a, hat: 0x2f3d66, band: 0x1f2947, boot: 0x33302f } }),
  'resident-firefighter': look('resident-firefighter', {
    hat: 'fire', hair: 'short', face: { ...adult }, arms: { hand: 'dark' }, legs: { long: true, bootTop: 2.2 },
    wear: (s) => { jacket(s, { lapel: false, buttons: null }); stripes(s); belt(s, { pouches: true, over: 0.22 }); s.add(put(revolve([[1.6, 0.7], [2.1, 0.5], [2.2, -0.5], [1.7, -0.7]], { seg: 20, sz: 0.95 }), [0, 10.75, 0]), 'topDark', 'chest'); for (const k of [1, -1]) braces(s, k, 'dark', [k * 1.5, 6.9, -3.0]); },
    palette: { top: 0xeab32f, topDark: 0xc48d1e, bottom: 0xe0a82a, hat: 0xf5c431, band: 0x3b3a3c, boot: 0x3a3432 } }),
  'resident-storyteller': look('resident-storyteller', {
    hair: 'bun', spectacles: true, prop: 'book', hold: HUG, face: { ...adult, brow: GREY, wrinkles: true, eyeW: 27, eyeH: 34 }, legs: { bootTop: 2.0 },
    wear: (s) => { shirt(s); openTop(s); skirt(s); },
    palette: { hair: 0xc4c0bd, top: 0x9a6aa8, topDark: 0x7c5189, bottom: 0x6b4a78, sock: 0xa98f7c, boot: 0x5c4034, frame: 0xb98a4e } }),
  'resident-forest': look('resident-forest', {
    hat: 'field', hair: 'short', prop: 'scroll', hold: FRONT, face: { ...adult, beard: stubble('#4a372b', 0.45) }, legs: { long: true, bootTop: 2.8 }, arms: { color: 'shirt', cuff: 'shirt' },
    wear: (s) => { shirt(s); vest(s); backpack(s); },
    palette: { hat: 0x66803f, band: 0xa9804f, vest: 0x5b7d3e, vestDark: 0x456130, bottom: 0xc2a375, boot: 0x855632 } }),
  'resident-birds': look('resident-birds', {
    hat: 'field', hair: 'tail', prop: 'glasses', hold: { armR: [0.55, 0, 0], foreR: [1.35, 0.5, 0], armL: [0.55, 0, 0], foreL: [1.35, -0.5, 0] }, face: { ...adult, lashes: true }, legs: { long: true, bootTop: 2.8 }, arms: { color: 'shirt', cuff: 'shirt' },
    wear: (s) => { shirt(s); vest(s); scarf(s); },
    palette: { hat: 0xdcc193, band: 0x86603c, vest: 0x4f9c93, vestDark: 0x3a7d75, scarf: 0x5fae86, scarfDark: 0x478f6b, bottom: 0x8d8056, boot: 0x855632 } }),
  'resident-farmer': look('resident-farmer', {
    hat: 'straw', hair: 'short', prop: 'basketArm', hold: { armL: [0.05, 0, -0.42], foreL: [0.12, 0, 0] }, face: { ...adult, beard: moustache('#4a3a30') }, legs: { long: true, bootTop: 3.3 }, arms: { color: 'shirt', cuff: 'shirt' },
    wear: (s) => { shirt(s); bib(s); },
    palette: { bottom: 0x4a78b4, bottomDark: 0x3a6299, boot: 0x84522f } }),
  'resident-vendor': look('resident-vendor', {
    hair: 'bun', prop: 'basketHug', hold: { armR: [0.85, 0, 0.05], foreR: [0.6, 0.55, 0], armL: [0.85, 0, -0.05], foreL: [0.6, -0.55, 0] }, face: { ...adult, lashes: true }, legs: { bootTop: 2.0 }, arms: { cuff: 'top' },
    wear: (s) => { shirt(s, 'top'); collar(s); skirt(s, { apron: 'paper' }); },
    palette: { top: 0xe88a7c, topDark: 0xc96d60, bottom: 0xa84a4a, paper: 0xf9ecd2, hair: 0x4b3a30 } }),
  'resident-station': look('resident-station', {
    hat: 'cap', hair: 'short', prop: 'board', hold: FRONT_L, face: { ...adult, brow: GREY }, legs: { long: true, bootTop: 2.0 }, arms: { cuff: 'top' },
    wear: (s) => jacket(s, { tie: 'bottom' }),
    palette: { hair: 0xa39d98, top: 0x35456f, topDark: 0x2a3758, bottom: 0x2e3c62, hat: 0x2f3d66, band: 0xe3b244, boot: 0x33302f } }),
  'local-guide': look('local-guide', {
    hair: 'bob', prop: 'scroll', hold: FRONT, face: { ...guide }, legs: { long: false, bootTop: 2.8 }, arms: { color: 'shirt', cuff: 'shirt' },
    wear: (s) => { shirt(s); vest(s); scarf(s); },
    palette: { hair: 0x6f4a33, vest: 0x5a9c45, vestDark: 0x437a33, bottom: 0xae8456 } }),
  'museum-guide': look('museum-guide', {
    hair: 'tidy', spectacles: true, prop: 'folder', hold: FRONT, face: { ...guide }, legs: { long: false, bootTop: 2.8 },
    wear: (s) => { shirt(s); openTop(s, { low: 6.0 }); for (const k of [1, -1]) s.add(tube([k * 0.9, 10.5, -2.0], [k * 0.7, 9.2, -2.95], [0, 8.1, -2.95], 0.13, { seg: 6, rows: 6, tip: false }), 'lanyard', 'chest', { ink: 0.3 }); s.add(put(pillow(0.8, 1.1, 0.2, { seg: 12, rings: 6 }), [0, 7.6, -2.95]), 'paper', 'chest', { ink: 0.5 }); },
    palette: { hair: 0x4d4747, top: 0x3d568c, topDark: 0x304472, bottom: 0xe5d3b0, lanyard: 0x5a8fd0, frame: 0x8a5a34 } }),
  farmer: look('farmer', {
    hat: 'straw', hair: 'tail', prop: 'basketArm', hold: { armL: [0.05, 0, -0.42], foreL: [0.12, 0, 0] }, face: { ...guide, lashes: true }, legs: { long: false, bootTop: 2.8 },
    wear: (s) => { shirt(s, 'top'); bib(s); },
    palette: { hair: 0x6f4a33, top: 0xf0813a, topDark: 0xcf662a, bottom: 0x4a78b4, bottomDark: 0x3a6299 } }),
  'harbor-worker': look('harbor-worker', {
    hat: 'beanie', hair: 'short', prop: 'rope', hold: { armR: [0.35, 0, 0.25], foreR: [0.7, 0, 0] }, face: { ...guide, beard: stubble('#4a372b', 0.12) }, legs: { long: false, bootTop: 3.3 },
    wear: (s) => { shirt(s, 'top'); bib(s, { top: 8.6 }); },
    palette: { hair: 0x4a372b, hat: 0x2f4c86, hatFold: 0x3a5a9a, top: 0x6f9fd2, topDark: 0x5a86b6, bottom: 0x4d4f58, bottomDark: 0x3c3e46, boot: 0xf2c52e, sole: 0xb88f1c } }),
};
