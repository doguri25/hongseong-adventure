// Models that stand for some of the places: the gates of 홍주읍성, a shrine with its red gate, a thatched birthplace, a
// lighthouse. They are symbols to the scale of the explorer (24 m tall), not surveys of the real thing, and stand beside
// their place where the land is free: data/landmarks.js, made by tools/3d/place_landmarks.mjs.
import { LAYER, MISC } from './facades.js';
import { toRender } from '../frame.js';
import { tint, wall, lid, gable, hanokRoof, tunnel, box, drum, pyramid, plate } from './mesher.js';
import { SIGNS } from './architecture.js';

const STONE = '#d9d2c2', WOOD = '#8a4b32', TILES = '#737d8a', WHITE = '#f6f3ec', RED = '#d8432f';
// a kit stands on a rectangle w x d (m); its front looks along +v
export const SIZE = {
  gate2: [58, 26], gate1: [52, 24], hexpond: [34, 34], hall: [44, 34], shrine: [44, 50], temple: [50, 48], cottage: [40, 34], stele: [18, 16], obelisk: [22, 22],
  poles: [18, 12], rampart: [70, 16], tower: [30, 30], deck: [30, 34], lighthouse: [18, 18], arcade: [34, 26], fountain: [32, 32], gazebo: [22, 22], buddha: [18, 16],
};

/** The outline of a kit in the game frame; turn: degrees its front is turned from the south, clockwise from above. */
export function outline(kind, x, y, turn) {
  const [w, d] = SIZE[kind], c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180);
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
}

// a kit's own frame: u to the right of who looks at its front, v towards them
function place(x, z, turn, y) {
  const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180);
  const at = (u, v) => [x + u * c - v * s, z + u * s + v * c];
  return { y, at, ax: [c, s], front: [-s, c], rect: (u, v, w, d) => [at(u - w / 2, v - d / 2), at(u + w / 2, v - d / 2), at(u + w / 2, v + d / 2), at(u - w / 2, v + d / 2)] };
}
const BAY = 5.6;
// walls of posts and papered doors over a rectangle, `h` m high
function timber(out, R, y, h, color = '#ffffff') { out.use(LAYER.HANOK); for (let i = 0; i < 4; i++) { const a = R[i], b = R[(i + 1) % 4], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / BAY)); wall(out, a, b, y, y + h, tint(color), 0, n / 4, 0, 1, y, y); } }
const block = (out, P, u, v, w, d, y0, y1, color, o) => { const q = P.at(u, v); box(out, q[0], q[1], P.ax, w, d, P.y + y0, P.y + y1, tint(color), o); };
const post = (out, P, u, v, r, y0, y1, color, o) => { const q = P.at(u, v); drum(out, q[0], q[1], r, r, P.y + y0, P.y + y1, tint(color), { n: 8, cap: false, ...o }); };
const paint = (out, R, y, h) => { out.use(LAYER.DANCHEONG); for (let i = 0; i < 4; i++) { const a = R[i], b = R[(i + 1) % 4]; wall(out, a, b, y, y + h, tint('#ffffff'), 0, Math.hypot(b[0] - a[0], b[1] - a[1]) / 12, 0, 0.25); } };
const roof = (out, P, u, v, w, d, y, rise, eave = 2.8) => { const R = P.rect(u, v, w, d); paint(out, P.rect(u, v, w + 1.2, d + 1.2), P.y + y - 1.2, 1.4); out.use(LAYER.TILE, { gloss: 70 }); hanokRoof(out, R, P.y + y + 0.2, rise, eave, tint(TILES), tint(WHITE)); };
// a hall: a stone platform with steps, walls, a roof with turned-up corners
function hall(out, P, u, v, w, d, h, { steps = true, open = false } = {}) {
  out.use(LAYER.RAMPART); block(out, P, u, v, w + 5, d + 5, 0, 1.6, STONE); if (steps) for (let k = 0; k < 3; k++) block(out, P, u, v + d / 2 + 3 + k * 0.9, 6, 1, 0, 1.3 - k * 0.42, '#efe9dc');
  if (open) { out.use(LAYER.PLAIN); for (let i = 0; i <= 3; i++) for (const s of [-1, 1]) post(out, P, u + (i / 3 - 0.5) * (w - 1), v + s * (d / 2 - 0.5), 0.55, 1.6, 1.6 + h, WOOD); } else timber(out, P.rect(u, v, w, d), P.y + 1.6, h);
  roof(out, P, u, v, w, d, 1.6 + h, d * 0.44);
}
// the wall round a yard, tiled; a gap of `gap` m in its front
function yard(out, P, w, d, gap, h = 3) {
  const run = (u, v, l, along) => { out.use(LAYER.RAMPART); block(out, P, u, v, along ? l : 1, along ? 1 : l, 0, h, '#e6dcc6'); out.use(LAYER.TILE, { gloss: 60 }); const R = along ? P.rect(u, v, l, 1.2) : [P.at(u + 0.6, v - l / 2), P.at(u + 0.6, v + l / 2), P.at(u - 0.6, v + l / 2), P.at(u - 0.6, v - l / 2)]; gable(out, R, P.y + h, 0.9, 0.5, tint(TILES), tint(WHITE)); };
  run(0, -d / 2 + 0.6, w, true); for (const s of [-1, 1]) { run(s * (w / 2 - 0.6), 0, d - 1.4, false); run(s * (w + gap) / 4, d / 2 - 0.6, (w - gap) / 2, true); }
}
// the red gate that stands before a shrine or a school of old
function redGate(out, P, v, w = 11, h = 17) { out.use(LAYER.PLAIN); for (const s of [-1, 1]) post(out, P, s * w / 2, v, 0.6, 0, h, RED, { cap: true }); for (const y of [h - 4.6, h - 2]) block(out, P, 0, v, w + 1.6, 0.5, y, y + 0.55, RED); for (let i = 0; i <= 12; i++) block(out, P, (i / 12 - 0.5) * w, v, 0.28, 0.28, h - 5.2, h + (i === 6 ? 2.4 : 0.9), RED); }
function battlement(out, P, u, v, w, y) { out.use(LAYER.RAMPART); const n = Math.max(1, Math.round(w / 5)); for (let i = 0; i < n; i++) block(out, P, u + ((i + 0.5) / n - 0.5) * w, v, w / n - 1, 1.1, y, y + 2.2, '#e8e0d0'); }
function gateBase(out, P, w, d, h, hole) {
  out.use(LAYER.RAMPART); const side = (w - hole) / 2, top = h * 0.72; for (const s of [-1, 1]) block(out, P, s * (hole + side) / 2, 0, side, d, -3, h, STONE); block(out, P, 0, 0, hole, d, top + hole * 0.22, h, STONE);
  // the arch: wedges from the walls up to the crown, and the door leaves within
  const N = 7, arc = (i) => { const a = Math.PI * i / N; return [-Math.cos(a) * hole / 2, top - hole * 0.28 + Math.sin(a) * hole * 0.5]; };
  for (const s of [-1, 1]) { for (let i = 0; i < N; i++) { const [u0, y0] = arc(i), [u1, y1] = arc(i + 1), q = (u, y) => { const p = P.at(u, s * d / 2); return [p[0], P.y + y, p[1]]; }; out.face([q(u0, y0), q(u1, y1), q(u1, top + hole * 0.23), q(u0, top + hole * 0.23)], [[u0 / 8, y0 / 8], [u1 / 8, y1 / 8], [u1 / 8, top / 8 + 0.2], [u0 / 8, top / 8 + 0.2]], tint('#c9c1b0'), [P.front[0] * s, 0, P.front[1] * s]); } }
  out.use(LAYER.PLAIN); for (const s of [-1, 1]) block(out, P, s * (hole / 2 - 0.4), -2, 0.5, hole * 0.45, -1, top - hole * 0.1, WOOD);
  for (const s of [-1, 1]) battlement(out, P, 0, s * (d / 2 - 0.6), w, h);
}

const KIT = {
  gate2(out, P) { gateBase(out, P, 44, 20, 13, 10); wings(out, P, 44, 58, 9); storey(out, P, 30, 12, 13, 6.4, 3.4); storey(out, P, 23, 8.5, 21.4, 4.6, 5); },
  gate1(out, P) { gateBase(out, P, 38, 18, 11.5, 9); wings(out, P, 38, 52, 8); storey(out, P, 26, 11, 11.5, 6.2, 5.2); },
  hexpond(out, P) {
    const c = P.at(0, 0); out.use(LAYER.RAMPART); drum(out, c[0], c[1], 16.5, 16.5, P.y - 3, P.y + 0.8, tint(STONE), { n: 14 }); out.use(LAYER.PLAIN, { gloss: 235 }); drum(out, c[0], c[1], 14.6, 14.6, P.y + 0.7, P.y + 0.95, tint('#4f9fc0'), { n: 14, top: tint('#4f9fc0') });
    out.use(LAYER.RAMPART); drum(out, c[0], c[1], 7.4, 6.8, P.y, P.y + 2.2, tint('#c7c0ae'), { n: 9 }); hexa(out, P, 0, 0, 5.4, 2.2, 7.4); out.use(LAYER.PLAIN); block(out, P, 0, 11, 2.6, 9.4, 1.9, 2.3, '#b07a4e'); for (const s of [-1, 1]) block(out, P, s * 1.2, 11, 0.24, 9.4, 3.2, 3.5, '#8a5a3a');
  },
  hall(out, P) { plinth(out, P, 44, 34); yard(out, P, 42, 32, 12); hall(out, P, 0, -5, 26, 11, 7); },
  shrine(out, P) { plinth(out, P, 44, 50); hall(out, P, 0, -14, 24, 11, 7); const w = place2(P, 0, -13); yard(out, w, 40, 24, 10); redGate(out, P, 16); },
  temple(out, P) { plinth(out, P, 50, 48); hall(out, P, 0, -11, 30, 13, 8); hall(out, P, -16, 9, 12, 7, 5, { steps: false }); pagoda(out, P, 10, 12); },
  cottage(out, P) {
    plinth(out, P, 40, 34); const y = P.y + 0.9, R = P.rect(-3, -7, 24, 9.5); timber(out, R, y, 5.4, '#ffffff'); out.use(LAYER.THATCH, { gloss: 10 }); hanokRoof(out, R, y + 5.4, 5.4, 2.2, tint('#e3cf9f'), tint(WHITE), { lift: 0, thatch: true });
    const S = P.rect(11, 6, 8, 12), T = [S[1], S[2], S[3], S[0]]; timber(out, T, y, 4.2, '#ffffff'); out.use(LAYER.THATCH, { gloss: 10 }); hanokRoof(out, T, y + 4.2, 4, 1.8, tint('#e3cf9f'), tint(WHITE), { lift: 0, thatch: true });
    out.use(LAYER.PLAIN, { gloss: 120 }); for (const [u, v, r] of [[-13, 5, 1.3], [-10.4, 5.6, 1.1], [-12, 7.8, 1.5], [-9, 8.2, 1.2], [-14.4, 8, 1]]) { const q = P.at(u, v); drum(out, q[0], q[1], r * 0.7, r, y - 0.2, y + r, tint('#7a4a34'), { n: 9, cap: false }); drum(out, q[0], q[1], r, r * 0.6, y + r, y + r * 1.8, tint('#8a563d'), { n: 9 }); }
    out.use(LAYER.RAMPART); for (const [u, v, w, d] of [[0, -16, 38, 1], [-18.6, 0, 1, 31], [18.6, 0, 1, 31], [-11, 16, 16, 1], [13, 16, 11, 1]]) block(out, P, u, v, w, d, 0, 2.4, '#d9c39c');
  },
  stele(out, P) { plinth(out, P, 18, 16); out.use(LAYER.RAMPART); block(out, P, 0, 0, 9, 6, 0, 2, '#cfc8ba'); out.use(LAYER.PLAIN, { gloss: 90 }); block(out, P, 0, 0, 5, 1.6, 2, 12, '#6b7078'); block(out, P, 0, 0.82, 3.6, 0.05, 3, 11, '#8b9098'); roof(out, P, 0, 0, 6, 3, 12.6, 2, 1.3); },
  obelisk(out, P) { const c = P.at(0, 0); plinth(out, P, 22, 22); out.use(LAYER.RAMPART); block(out, P, 0, 0, 14, 14, 0, 1.4, '#f2eee4'); block(out, P, 0, 0, 10, 10, 1.4, 2.8, '#e6e0d2'); out.use(LAYER.PLAIN, { gloss: 90 }); drum(out, c[0], c[1], 3.4, 1.9, P.y + 2.8, P.y + 30, tint('#f7f5ef'), { n: 4, turn: Math.PI / 4 + Math.atan2(P.ax[1], P.ax[0]), cap: false }); pyramid(out, c[0], c[1], P.ax, 2.7, 2.7, P.y + 30, P.y + 34, tint('#e2b64a')); for (const s of [-1, 1]) block(out, P, s * 5.6, 1, 0.9, 0.9, 2.8, 9, '#c8a25a'); block(out, P, 0, 2.7, 3, 0.4, 5, 10, '#b98a3e'); },
  buddha(out, P) { plinth(out, P, 18, 16); const c = P.at(0, 1), d = (r0, r1, y0, y1, col, o) => drum(out, c[0], c[1], r0, r1, P.y + y0, P.y + y1, tint(col), { n: 10, ...o }); out.use(LAYER.RAMPART); block(out, P, 0, -3, 10, 3.4, 0, 16, '#b9b3a4'); block(out, P, -2, -3.4, 7, 3, 16, 18.4, '#aaa496'); out.use(LAYER.PLAIN); d(3.4, 2.9, 0, 1.2, '#cfc9ba'); d(2.2, 1.7, 1.2, 9, '#ddd7c8', { cap: false }); d(1.7, 2.1, 9, 11, '#ddd7c8', { cap: false }); d(2.1, 0.9, 11, 11.8, '#ddd7c8', { cap: false }); d(1, 1.35, 11.8, 13, '#e6e0d2', { cap: false }); d(1.35, 0.9, 13, 14.6, '#e6e0d2', { cap: false }); d(0.7, 0.5, 14.6, 15.4, '#cfc9ba'); },
  poles(out, P) { plinth(out, P, 18, 12); out.use(LAYER.RAMPART); block(out, P, 0, 0, 10, 5, 0, 1.4, '#d3ccbd'); out.use(LAYER.PLAIN); for (const s of [-1, 1]) { block(out, P, s * 2.6, 0, 1.9, 3, 1.4, 17, '#cdc6b6'); block(out, P, s * 2.4, 0, 1.5, 2.2, 17, 18.6, '#c2bbab'); } },
  rampart(out, P) { out.use(LAYER.RAMPART); for (const [u, v, w] of [[-24, 1.5, 22], [0, 0, 28], [24, 1.5, 22]]) { block(out, P, u, v, w, 9, -P.deep, 9, STONE); block(out, P, u, v - 1.5, w, 5, 9, 9.4, '#c9d3a6'); battlement(out, P, u, v + 3.8, w, 9); } out.use(LAYER.RAMPART); block(out, P, 0, 2, 12, 13, -P.deep, 11, '#d3cbb9'); battlement(out, P, 0, 8, 12, 11); const F = [[-30, RED], [30, '#2f86dc'], [0, '#ffb524']]; for (const [u, c] of F) { post(out, P, u, 0, 0.22, 9, 21, '#7a5a42'); block(out, P, u + 2.4, 0, 4.4, 0.14, 16.5, 20.5, c); } },
  tower(out, P) {
    const c = P.at(0, 0), d = (r0, r1, y0, y1, col, o) => drum(out, c[0], c[1], r0, r1, P.y + y0, P.y + y1, tint(col), { n: 14, ...o }); out.use(LAYER.PLAIN); d(14, 14, -3, 0.8, '#d9dde0'); d(8, 8, 0.8, 6, '#f3f6f8'); out.use(LAYER.GLASS); d(7.2, 7.2, 1.4, 5.4, '#ffffff', { cap: false });
    out.use(LAYER.PLAIN, { gloss: 110 }); d(3.4, 2.4, 6, 62, '#f4f7f9', { cap: false }); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = 7, q = [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r], t = [c[0] + Math.cos(a + 0.9) * 3.4, c[1] + Math.sin(a + 0.9) * 3.4], w = 0.35; out.face([[q[0] - w, P.y + 6, q[1]], [q[0] + w, P.y + 6, q[1]], [t[0] + w, P.y + 58, t[1]], [t[0] - w, P.y + 58, t[1]]], [[0, 0], [0.1, 0], [0.1, 1], [0, 1]], tint('#dfe6ea'), [Math.cos(a), 0, Math.sin(a)]); }
    d(3, 11, 56, 60, '#e9eef1', { cap: false }); out.use(LAYER.GLASS); d(11, 11.6, 60, 65, '#ffffff', { cap: false }); out.use(LAYER.PLAIN, { glow: 90 }); d(12.6, 12.6, 59.4, 60.3, '#37b6e8'); d(12.6, 12.6, 65, 66, '#f0563f'); out.use(LAYER.PLAIN); d(12, 3, 66, 69, '#f7f9fa'); d(0.5, 0.2, 69, 80, '#d8432f');
  },
  deck(out, Q) { const P = place2(Q, 0, -6); out.use(LAYER.PLAIN); for (const u of [-12, -4, 4, 12]) for (const v of [-9, 0, 9]) post(out, P, u, v, 0.55, -P.deep, 8, '#8a5a3a'); block(out, P, 0, 0, 28, 22, 8, 8.9, '#b98557'); for (let i = 0; i < 14; i++) block(out, P, i * 2 - 13, 0, 0.16, 22, 8.9, 8.94, '#8f623c'); for (const [u, v, w, d] of [[0, -10.8, 28, 0.3], [-13.8, 0, 0.3, 22], [13.8, 0, 0.3, 22], [0, 10.8, 28, 0.3]]) { block(out, P, u, v, w, d, 11.6, 12, '#fdfbf5'); block(out, P, u, v, w, d, 10.1, 10.3, '#fdfbf5'); } for (const u of [-13.8, -7, 0, 7, 13.8]) for (const v of [-10.8, 10.8]) block(out, P, u, v, 0.4, 0.4, 8.9, 12.2, '#fdfbf5'); for (let k = 0; k < 8; k++) block(out, P, 0, 12 + k * 1.1 - 4.4 + 4, 5, 1.2, 0 + (7 - k) * 1 - 0.2, 1 + (7 - k) * 1, '#a8764a'); post(out, P, 9, -7, 0.25, 8.9, 12.4, '#4b5560'); { const q = P.at(9, -7); box(out, q[0], q[1], P.ax, 1, 3, P.y + 12.4, P.y + 13.6, tint('#37a0d8')); } hexa(out, P, -6, 0, 5, 8.9, 6.4); },
  lighthouse(out, P) { const c = P.at(0, 0), d = (r0, r1, y0, y1, col, o) => drum(out, c[0], c[1], r0, r1, P.y + y0, P.y + y1, tint(col), { n: 12, ...o }); out.use(LAYER.RAMPART); d(8.6, 8.2, -4, 1.6, '#e3dccd'); out.use(LAYER.PLAIN, { gloss: 110 }); for (let k = 0; k < 5; k++) d(4.6 - k * 0.42, 4.6 - (k + 1) * 0.42, 1.6 + k * 5, 1.6 + (k + 1) * 5, k % 2 ? '#ffffff' : '#e5412f', { cap: false }); d(4.2, 4.2, 26.6, 27.4, '#ffffff'); out.use(LAYER.PLAIN, { glow: 255 }); d(1.7, 1.7, 27.4, 31, '#fff2c0', { cap: false }); out.use(LAYER.PLAIN); d(2.8, 0, 31, 34, '#e5412f'); d(0.2, 0.2, 33.6, 36.5, '#ffffff'); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; box(out, c[0] + Math.cos(a) * 3.8, c[1] + Math.sin(a) * 3.8, [1, 0], 0.2, 0.2, P.y + 27.4, P.y + 29.2, tint('#ffffff')); } block(out, P, 0, 4.4, 2, 0.6, 1.6, 5.6, '#2f5f8f'); },
  arcade(out, P) {
    plinth(out, P, 34, 26); out.use(LAYER.PLAIN); for (let i = 0; i <= 3; i++) for (const s of [-1, 1]) block(out, P, i * 10 - 15, s * 8, 0.8, 0.8, 0, 9, '#e9eef0'); const R = P.rect(0, 0, 33, 17); out.use(LAYER.FILM, { gloss: 170 }); tunnel(out, R, P.y + 9, 6, tint('#d7ecf5'), { foot: 0, n: 8, ends: false });
    out.use(LAYER.SIGN, { glow: 170 }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const q = P.at(i * 10 - 10, s * 8.5); plate(out, q[0], P.y + 6.2, q[1], [P.front[0] * s, P.front[1] * s], 4.4, 2.8, (i * 5 + (s > 0 ? 3 : 0)) % 16, tint(SIGNS[(i * 3 + (s > 0 ? 1 : 4)) % SIGNS.length]), LAYER.SIGN); }
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const u = i * 10 - 10; out.use(LAYER.PLAIN); block(out, P, u, s * 5.6, 7.4, 3, 0, 2.6, ['#d79a5f', '#c9b18a', '#b98a5a'][i % 3]); for (let k = 0; k < 4; k++) block(out, P, u - 2.7 + k * 1.8, s * 5.6, 1.4, 2.2, 2.6, 3.3, ['#e0503f', '#f2b134', '#6fae4a', '#f3efe2', '#d86a9a'][(i + k) % 5]); const q = P.at(u, s * 7.4); stripes(out, q, P, s, 8, 5.6, SIGNS[(i + (s > 0 ? 2 : 5)) % SIGNS.length]); }
  },
  fountain(out, P) { const c = P.at(0, 0), d = (r0, r1, y0, y1, col, o) => drum(out, c[0], c[1], r0, r1, P.y + y0, P.y + y1, tint(col), { n: 16, ...o }); out.use(LAYER.RAMPART); d(15, 15, -4, 1.8, '#f1ebde'); out.use(LAYER.PLAIN, { gloss: 235 }); d(13.6, 13.6, 1.7, 1.95, '#58b4dc'); out.use(LAYER.PLAIN); d(1.6, 1.2, 1.9, 7, '#f7f4ec', { cap: false }); d(1.4, 6, 6.4, 8, '#f7f4ec', { cap: false }); out.use(LAYER.PLAIN, { gloss: 235 }); d(5.6, 5.6, 7.8, 8.05, '#7cc8e8'); out.use(LAYER.PLAIN); d(1, 0.8, 8, 12, '#f7f4ec', { cap: false }); d(0.9, 3.2, 11.4, 12.4, '#f7f4ec', { cap: false }); out.use(LAYER.PLAIN, { gloss: 220, glow: 60 }); d(0.7, 0.1, 12.2, 19, '#d9f1fb'); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, x = c[0] + Math.cos(a) * 10, z = c[1] + Math.sin(a) * 10; drum(out, x, z, 0.4, 0.08, P.y + 1.9, P.y + 7.5, tint('#d9f1fb'), { n: 6 }); } },
  gazebo(out, P) { const c = P.at(0, 0); out.use(LAYER.RAMPART); drum(out, c[0], c[1], 9.6, 9.2, P.y - 4, P.y + 1, tint(STONE), { n: 8 }); hexa(out, P, 0, 0, 6.4, 1, 8); },
};
const place2 = (P, u, v) => ({ ...P, at: (a, b) => P.at(a + u, b + v), rect: (a, b, w, d) => P.rect(a + u, b + v, w, d) });
function plinth(out, P, w, d) { out.use(LAYER.RAMPART); block(out, P, 0, 0, w, d, -P.deep, 0, '#cfc7b6', { top: tint('#cfc7b6') }); out.use(LAYER.FLAT); lid(out, P.rect(0, 0, w - 0.6, d - 0.6), P.y + 0.06, tint('#d9cba8')); }
function wings(out, P, a, b, h) { out.use(LAYER.RAMPART); for (const s of [-1, 1]) { block(out, P, s * (a + b) / 4, 0, (b - a) / 2, 11, -4, h, STONE); battlement(out, P, s * (a + b) / 4, 5, (b - a) / 2, h); } }
function storey(out, P, w, d, y, h, rise) { out.use(LAYER.PLAIN); for (let i = 0; i <= 3; i++) for (const s of [-1, 1]) post(out, P, (i / 3 - 0.5) * (w - 1), s * (d / 2 - 0.5), 0.6, y, y + h, '#a8442f'); block(out, P, 0, 0, w, d, y, y + 0.5, '#8a5a3a'); for (const s of [-1, 1]) { block(out, P, 0, s * (d / 2), w, 0.25, y + 1.8, y + 2.2, '#2f7d68'); block(out, P, 0, s * (d / 2), w, 0.18, y + 0.5, y + 1.8, '#c8473a'); } timber(out, P.rect(0, 0, w * 0.72, d * 0.55), P.y + y + 0.5, h - 0.5); roof(out, P, 0, 0, w, d, y + h, rise, 3); }
function hexa(out, P, u, v, r, y, h) {   // an open pavilion with six posts
  const c = P.at(u, v), y0 = P.y + y; out.use(LAYER.PLAIN); drum(out, c[0], c[1], r + 0.7, r + 0.7, y0, y0 + 0.6, tint('#a06a45'), { n: 6 }); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; drum(out, c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, 0.42, 0.42, y0, y0 + h, tint('#a8442f'), { n: 7, cap: false }); }
  out.use(LAYER.DANCHEONG); drum(out, c[0], c[1], r + 0.5, r + 0.5, y0 + h - 1.1, y0 + h, tint('#ffffff'), { n: 6, cap: false }); out.use(LAYER.TILE, { gloss: 70 }); drum(out, c[0], c[1], r + 2.8, r * 0.5, y0 + h - 0.3, y0 + h + r * 0.42, tint(TILES), { n: 6, cap: false }); drum(out, c[0], c[1], r * 0.5, 0.3, y0 + h + r * 0.42, y0 + h + r * 0.95, tint(TILES), { n: 6, cap: false }); out.use(LAYER.PLAIN); drum(out, c[0], c[1], 0.7, 0.2, y0 + h + r * 0.9, y0 + h + r * 0.9 + 1.8, tint('#e2b64a'), { n: 7 });
}
function pagoda(out, P, u, v) { out.use(LAYER.RAMPART); block(out, P, u, v, 7, 7, 0, 1.4, '#d9d3c6'); out.use(LAYER.PLAIN); let y = 1.4; for (let k = 0; k < 3; k++) { const w = 4.4 - k * 0.9, h = 3 - k * 0.6; block(out, P, u, v, w, w, y, y + h, '#d3cdbf'); block(out, P, u, v, w + 2, w + 2, y + h, y + h + 0.6, '#c2bbab'); const q = P.at(u, v); pyramid(out, q[0], q[1], P.ax, w + 1.8, w + 1.8, P.y + y + h + 0.6, P.y + y + h + 1.6, tint('#cbc4b5')); y += h + 0.9; } post(out, P, u, v, 0.3, y, y + 2.6, '#b9b2a2', { cap: true }); }
function stripes(out, q, P, s, w, y, color) { const c0 = (MISC.STRIPES % 4) / 4 + 0.012, v0 = Math.floor(MISC.STRIPES / 4) / 4 + 0.012, f = P.front, a = (e, k, h) => [q[0] + P.ax[0] * w / 2 * e + f[0] * s * k, P.y + y + h, q[1] + P.ax[1] * w / 2 * e + f[1] * s * k]; out.use(LAYER.MISC); out.face([a(-1, 3, -1.3), a(1, 3, -1.3), a(1, 0, 0), a(-1, 0, 0)], [[c0, v0], [c0 + 0.226, v0], [c0 + 0.226, v0 + 0.226], [c0, v0 + 0.226]], tint(color), [f[0] * s, 1.6, f[1] * s]); }

/** One landmark: {kind, x, y, turn} of data/landmarks.js, on the land under its outline. */
export function raise(out, field, { kind, x, y, turn }) {
  const ring = outline(kind, x, y, turn), hs = [...ring, [x, y]].map((p) => field.renderY(p[0], p[1])), [X, Z] = toRender(x, y); out.seed = Math.round(Math.abs(x * 3 + y)) & 255;
  const top = Math.max(...hs), P = place(X, Z, turn, top + 0.3); P.deep = top - Math.min(...hs) + 3;
  KIT[kind](out, P);
}
