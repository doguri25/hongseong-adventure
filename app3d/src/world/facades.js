// The walls and roofs of every building: one texture array painted here, a picture per kind of surface, and the material
// that draws it. A picture's colour is multiplied by the building's own; its alpha says what a dot is: 0 takes the
// building's colour, 0.5 keeps its own (frames, doors), 1 is glass, which mirrors the sky by day and lights up at night.
import * as THREE from 'three';
import { clouded, airUniforms } from '../render/air.js';

// WINDOWED pictures hold 4 bays x 4 floors, WHOLE ones 4 bays x the whole height of a wall, the rest a patch of METRES m
export const LAYER = {
  PLAIN: 0, HOUSE: 1, APT: 2, APTBACK: 3, APTSIDE: 4, GLASS: 5, BRICK: 6, STONE: 7, SCHOOL: 8, PANEL: 9, BARN: 10, HANOK: 11, SHOP: 12,
  TILE: 13, RIB: 14, FLAT: 15, FILM: 16, THATCH: 17, SIGN: 18, MISC: 19, RAMPART: 20, DANCHEONG: 21,
};
export const LAYERS = 22;
export const METRES = 8;
// the MISC picture's 4 x 4 cells, from the lower left: the digits 0-9, then
export const MISC = { SOLAR: 10, LOUVRE: 11, FAN: 12, SHUTTER: 13, CLOCK: 14, STRIPES: 15 };
export const cellUv = (k) => { const x = (k % 4) / 4, y = Math.floor(k / 4) / 4, e = 0.012; return [[x + e, y + e], [x + 0.25 - e, y + e], [x + 0.25 - e, y + 0.25 - e], [x + e, y + 0.25 - e]]; };

const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------- the painter: g draws the colours, m the alpha
function painter(S) {
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c.getContext('2d', { willReadFrequently: true }); };
  const g = make(), m = make(), W = S / 4, q = { g, m, S, W };
  const grey = (a) => { const v = Math.round(a * 255); return `rgb(${v},${v},${v})`; };
  // x, y, w, h in bays from the upper left
  q.box = (x, y, w, h, color, a = 0) => { g.fillStyle = color; g.fillRect(x * W, y * W, w * W, h * W); m.fillStyle = grey(a); m.fillRect(x * W, y * W, w * W, h * W); };
  q.fill = (color, a = 0) => q.box(0, 0, 4, 4, color, a);
  q.glass = (x, y, w, h, top = '#93b4c8', low = '#4d6d86') => {
    const k = g.createLinearGradient(0, y * W, 0, (y + h) * W); k.addColorStop(0, top); k.addColorStop(1, low); q.box(x, y, w, h, k, 1);
    g.save(); g.beginPath(); g.rect(x * W, y * W, w * W, h * W); g.clip(); g.fillStyle = 'rgba(255,255,255,.16)';
    g.beginPath(); g.moveTo((x + w * 0.15) * W, y * W); g.lineTo((x + w * 0.42) * W, y * W); g.lineTo((x + w * 0.12) * W, (y + h) * W); g.lineTo((x - w * 0.15) * W, (y + h) * W); g.fill(); g.restore();
  };
  // a window: its frame, `n` panes, a sill
  q.win = (x, y, w, h, { frame = '#f7f6f1', n = 2, t = 0.022, sill = true, rows = 1 } = {}) => {
    q.box(x - t * 1.6, y - t * 1.6, w + t * 3.2, h + t * 3.2, frame, 0.5); q.glass(x, y, w, h);
    for (let i = 1; i < n; i++) q.box(x + w * i / n - t / 2, y, t, h, frame, 0.5);
    for (let i = 1; i < rows; i++) q.box(x, y + h * i / rows - t / 2, w, t, frame, 0.5);
    q.box(x - t * 1.6, y - t * 1.6 - 0.012, w + t * 3.2, 0.02, '#8d8b88', 0);   // the shade of the lintel
    if (sill) q.box(x - 0.05, y + h + t, w + 0.1, 0.04, '#ffffff', 0.5), q.box(x - 0.05, y + h + t + 0.04, w + 0.1, 0.025, '#a8a49c', 0);
  };
  q.speck = (n, seed, amount, w = 3, h = 3) => { for (let i = 0; i < n; i++) { const v = hash(seed + i * 1.7); g.fillStyle = v < 0.5 ? `rgba(40,34,28,${amount * hash(seed + i * 3.1)})` : `rgba(255,255,255,${amount * hash(seed + i * 3.1)})`; const k = S / 256; g.fillRect(Math.floor(hash(seed + i * 5.3) * S), Math.floor(hash(seed + i * 7.9) * S), Math.ceil(w * k * (0.4 + hash(seed + i))), Math.ceil(h * k * (0.4 + hash(seed + i * 2)))); } };
  q.each = (f) => { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) f(i, j, hash(i * 3.7 + j * 11.3)); };   // j counts from the top: the ground floor is j = 3
  return q;
}

const PAINT = {
  PLAIN(q) { q.fill('#f6f4ef'); q.speck(500, 1, 0.05, 5, 5); q.speck(60, 9, 0.05, 2, 40); },
  HOUSE(q) {
    q.fill('#f7f5f0'); q.speck(260, 2, 0.05, 4, 4);
    q.each((i, j) => {
      if (j === 3) {
        if (i === 0) q.win(i + 0.12, j + 0.24, 0.76, 0.56, { n: 3 });
        else if (i === 1) { q.box(i + 0.26, j + 0.2, 0.48, 0.8, '#e9e4d8', 0.5); q.box(i + 0.31, j + 0.25, 0.38, 0.75, '#8a5a3a', 0.5); q.glass(i + 0.37, j + 0.32, 0.26, 0.28); q.box(i + 0.63, j + 0.66, 0.03, 0.08, '#f2d58a', 0.5); q.box(i + 0.18, j + 0.12, 0.64, 0.05, '#d9d2c2', 0.5); }
        else if (i === 2) q.win(i + 0.28, j + 0.28, 0.44, 0.34); else q.win(i + 0.2, j + 0.26, 0.6, 0.44);
        q.box(i, j + 0.9, i === 1 ? 0.26 : 1, 0.1, '#b9b2a6'); if (i === 1) q.box(i + 0.74, j + 0.9, 0.26, 0.1, '#b9b2a6');
      } else { q.win(i + (i % 2 ? 0.26 : 0.16), j + 0.26, i % 2 ? 0.48 : 0.68, 0.42, { n: i % 2 ? 2 : 3 }); q.box(i, j + 0.96, 1, 0.04, '#e2ddd2'); }
    });
  },
  APT(q) {   // balconies: a white slab under each floor, glass from wall to wall, a rail; a party wall every second bay
    q.fill('#f3f1ec');
    q.each((i, j, r) => {
      const l = i % 2 ? 0.02 : 0.1, w = 0.88; q.glass(i + l, j + 0.16, w, 0.64, r < 0.5 ? '#9fbccd' : '#8fb0c4', '#4a677e');
      for (const k of [0.25, 0.5, 0.75]) q.box(i + l + w * k - 0.012, j + 0.16, 0.024, 0.64, '#f4f4f1', 0.5);
      q.box(i + l, j + 0.52, w, 0.022, '#fbfbf8', 0.5); for (let k = 0; k < 9; k++) q.box(i + l + w * (k + 0.5) / 9 - 0.006, j + 0.53, 0.012, 0.27, 'rgba(250,250,247,.85)', 0.5);
      q.box(i, j + 0.8, 1, 0.12, '#ffffff', 0.35); q.box(i, j + 0.92, 1, 0.035, '#aba79e'); q.box(i, j + 0.12, 1, 0.04, '#c4c0b6');
    });
  },
  APTBACK(q) {
    q.fill('#f3f1ec'); q.speck(120, 4, 0.04, 4, 4);
    q.each((i, j) => { if (i === 2) { q.glass(i + 0.3, j, 0.4, 1, '#86a7bb', '#6a8aa0'); q.box(i + 0.3, j + 0.94, 0.4, 0.06, '#e9e7e2', 0.5); q.box(i + 0.49, j, 0.02, 1, '#e9e7e2', 0.5); q.box(i + 0.26, j, 0.04, 1, '#d6d2c8'); q.box(i + 0.7, j, 0.04, 1, '#bbb6aa'); } else { q.win(i + 0.14, j + 0.24, 0.32, 0.36); q.win(i + 0.58, j + 0.3, 0.26, 0.26, { n: 1 }); } q.box(i, j + 0.975, 1, 0.025, '#dcd8ce'); });
  },
  APTSIDE(q) { q.fill('#f3f1ec'); q.speck(200, 5, 0.04, 5, 5); q.each((i, j) => { q.box(i, j + 0.97, 1, 0.03, '#d9d5cb'); if (i === 1) q.win(i + 0.36, j + 0.3, 0.26, 0.34, { n: 1 }); }); },
  GLASS(q) {
    q.fill('#dfe6ea');
    q.each((i, j, r) => { q.glass(i + 0.015, j + 0.02, 0.97, 0.7, ['#9cc3d8', '#8fb8d0', '#a9cbdc', '#86b1ca'][Math.floor(r * 4)], '#5c8aa6'); q.glass(i + 0.015, j + 0.74, 0.97, 0.24, '#48687e', '#3c5a70'); q.box(i + 0.49, j, 0.02, 1, '#e8eef0', 0.5); q.box(i - 0.012, j, 0.024, 1, '#f4f7f8', 0.5); q.box(i, j + 0.71, 1, 0.03, '#eef2f3', 0.5); });
  },
  BRICK(q) {
    q.fill('#f1ece6'); const { g, S } = q, n = 64, h = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < 32; i++) { const v = 205 + hash(i * 3.1 + j * 7.7) * 50; g.fillStyle = `rgb(${v},${v * 0.985},${v * 0.97})`; g.fillRect(((i + (j % 2) / 2) * S / 32) % S, j * h, S / 32 - Math.max(1, S / 512), h - Math.max(1, S / 512)); }
    q.each((i, j) => { if (i === 2 && j === 3) { q.box(i + 0.2, j + 0.14, 0.6, 0.86, '#ece8e0', 0.5); q.glass(i + 0.27, j + 0.22, 0.46, 0.78); q.box(i + 0.49, j + 0.2, 0.025, 0.8, '#3f4750', 0.5); } else q.win(i + 0.2, j + 0.25, 0.6, 0.44); q.box(i, j + 0.955, 1, 0.045, '#d9cfc2'); });
  },
  STONE(q) {
    q.fill('#f4f2ed'); q.speck(900, 7, 0.06, 2, 2);
    for (let k = 0; k <= 8; k++) q.box(0, k / 2 - 0.008, 4, 0.016, '#cfcac0'); for (let k = 0; k < 8; k++) q.box(k / 2 - 0.006, 0, 0.012, 4, '#d6d1c7');
    q.each((i, j) => { q.box(i + 0.16, j + 0.1, 0.68, 0.8, '#d9d3c7'); q.win(i + 0.22, j + 0.16, 0.56, 0.68, { n: 2, rows: 2, frame: '#4b5660', sill: false }); });
  },
  SCHOOL(q) {
    q.fill('#f7f3ea'); q.speck(160, 8, 0.04, 4, 4);
    q.each((i, j) => { q.win(i + 0.05, j + 0.2, 0.9, 0.46, { n: 4, rows: 1 }); q.box(i + 0.05, j + 0.34, 0.9, 0.018, '#f7f6f1', 0.5); q.box(i, j + 0.76, 1, 0.16, '#ffffff', 0.4); q.box(i, j + 0.92, 1, 0.03, '#b6ae9d'); q.box(i - 0.04, j, 0.08, 1, '#fffdf6', 0.4); });
  },
  PANEL(q) {
    q.fill('#f3f4f4'); for (let i = 0; i < 32; i++) { q.box(i / 8, 0, 0.012, 4, '#c3c8ca'); q.box(i / 8 + 0.012, 0, 0.02, 4, '#ffffff'); }
    q.box(0, 3.7, 4, 0.3, '#b7b7b2', 0.3);
    q.each((i, j) => { if (j === 0) { q.win(i + 0.08, j + 0.36, 0.84, 0.34, { n: 4, sill: false, frame: '#dfe4e6' }); } if (j === 3) { if (i === 1) { q.box(i + 0.04, j - 0.9, 1.4, 1.9, '#8f9aa1', 0.5); for (let k = 0; k < 14; k++) q.box(i + 0.09, j - 0.84 + k * 0.13, 1.3, 0.1, k % 2 ? '#c4ccd0' : '#d3dade', 0.5); } } });
  },
  BARN(q) {
    q.fill('#eef0ef'); for (let i = 0; i < 40; i++) { q.box(i / 10, 0, 0.03, 4, '#c2c8c7'); q.box(i / 10 + 0.03, 0, 0.03, 4, '#ffffff'); }
    q.box(0, 1.1, 4, 1.35, '#4a4640', 0.5); for (let i = 0; i < 4; i++) { q.box(i, 1.1, 1, 0.5 + 0.12 * hash(i * 3.3), i % 2 ? '#e8ecea' : '#d7dedb', 0.5); q.box(i - 0.035, 1.05, 0.07, 1.45, '#8d959a', 0.5); q.box(i + 0.06, 2.1, 0.88, 0.05, '#b9bfc0', 0.5); q.box(i + 0.06, 2.3, 0.88, 0.05, '#b9bfc0', 0.5); }
    q.box(0, 2.45, 4, 1.55, '#c9c6bd', 0.35); q.box(0, 2.45, 4, 0.06, '#8f8d85', 0.35); q.speck(120, 3, 0.1, 3, 14);
  },
  HANOK(q) {   // posts, beams, white plaster, papered lattice doors on a stone base
    q.fill('#fbf8f0'); q.speck(160, 6, 0.05, 5, 5); const wood = '#6b4029', dark = '#4e2d1c';
    for (let i = 0; i < 4; i++) {
      const door = i !== 3; if (door) {
        q.box(i + 0.12, 0.95, 0.76, 2.35, dark, 0.5); for (const k of [0, 1]) { q.box(i + 0.16 + k * 0.36, 1.05, 0.32, 1.7, '#f6ead0', 0.93); for (let a = 1; a < 5; a++) q.box(i + 0.16 + k * 0.36 + a * 0.064 - 0.006, 1.05, 0.012, 1.7, wood, 0.5); for (let a = 1; a < 9; a++) q.box(i + 0.16 + k * 0.36, 1.05 + a * 0.19, 0.32, 0.03, wood, 0.5); q.box(i + 0.16 + k * 0.36, 2.8, 0.32, 0.42, '#7d4b30', 0.5); }
      } else { q.box(i, 2.1, 1, 0.14, wood, 0.5); q.box(i + 0.3, 1.1, 0.4, 0.6, dark, 0.5); q.box(i + 0.34, 1.16, 0.32, 0.48, '#f6ead0', 0.93); for (let a = 1; a < 4; a++) q.box(i + 0.34 + a * 0.08 - 0.006, 1.16, 0.012, 0.48, wood, 0.5); }
      q.box(i - 0.055, 0, 0.11, 3.5, wood, 0.5); q.box(i + 0.03, 0, 0.025, 3.5, dark, 0.5);
    }
    q.box(0, 0.42, 4, 0.3, wood, 0.5); q.box(0, 0.72, 4, 0.06, dark, 0.5); q.box(0, 0, 4, 0.42, '#8a5a3c', 0.5); for (let i = 0; i < 24; i++) q.box(i / 6 + 0.03, 0.08, 0.09, 0.3, '#5c3521', 0.5); q.box(0, 3.3, 4, 0.12, wood, 0.5);
    q.box(0, 3.42, 4, 0.58, '#b8b3a9', 0.5); for (let i = 0; i < 9; i++) q.box(i * 0.47 + 0.1, 3.42, 0.03, 0.58, '#8f8a80', 0.5);
  },
  SHOP(q) {   // one tall ground floor: the board over the glass takes the sign's colour
    q.fill('#ffffff'); q.box(0, 0.98, 4, 0.1, '#8b8b88'); q.box(0, 1.08, 4, 2.92, '#4a4d52', 0.5);
    for (let i = 0; i < 4; i++) { const door = i === 1; q.glass(i + 0.05, 1.14, 0.9, door ? 2.8 : 2.36, '#b7cdd6', '#6b8696'); if (door) { q.box(i + 0.48, 1.7, 0.04, 2.24, '#e8e8e4', 0.5); q.box(i + 0.05, 1.66, 0.9, 0.08, '#e8e8e4', 0.5); q.box(i + 0.42, 2.7, 0.035, 0.4, '#f0f0ec', 0.5); q.box(i + 0.545, 2.7, 0.035, 0.4, '#f0f0ec', 0.5); } else { q.box(i + 0.5, 1.14, 0.025, 2.36, '#e8e8e4', 0.5); q.box(i + 0.05, 3.5, 0.9, 0.42, '#d9d4ca', 0.5); } q.box(i - 0.04, 1, 0.08, 3, '#e4e1da', 0.5); }
  },
  TILE(q) {   // rows of rounded tiles: the light catches their lower lips
    q.fill('#d9d6d2'); const { g, S } = q, rows = 14, cols = 20, h = S / rows, w = S / cols;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const v = 214 + hash(i * 5.1 + j * 9.7) * 34, x = i * w, y = j * h; const k = g.createLinearGradient(x, 0, x + w, 0); k.addColorStop(0, `rgb(${v - 62},${v - 64},${v - 64})`); k.addColorStop(0.35, `rgb(${v},${v},${v})`); k.addColorStop(0.75, `rgb(${v - 16},${v - 17},${v - 18})`); k.addColorStop(1, `rgb(${v - 70},${v - 72},${v - 72})`); g.fillStyle = k; g.fillRect(x, y, w + 1, h); g.fillStyle = 'rgba(30,24,22,.38)'; g.fillRect(x, y + h * 0.84, w + 1, h * 0.16); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + w * 0.2, y + h * 0.68, w * 0.5, h * 0.12); }
  },
  RIB(q) { q.fill('#e9eaea'); for (let i = 0; i < 16; i++) { q.box(i / 4, 0, 0.035, 4, '#a9adb0'); q.box(i / 4 + 0.035, 0, 0.05, 4, '#ffffff'); } for (let j = 0; j < 2; j++) q.box(0, j * 2 + 1.96, 4, 0.03, '#b9bdbf'); q.speck(110, 11, 0.09, 2, 26); },
  FLAT(q) {   // painted waterproofing on concrete: joints, a drain, dry puddles
    q.fill('#eceeec'); const { g, S } = q; for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(${i % 2 ? '70,74,70' : '255,255,255'},.07)`; g.beginPath(); g.ellipse(hash(i * 2.3) * S, hash(i * 4.7) * S, S * (0.05 + 0.12 * hash(i)), S * (0.03 + 0.08 * hash(i * 3)), hash(i * 5) * 3, 0, 7); g.fill(); }
    q.speck(320, 12, 0.09, 4, 4); for (const k of [0, 2]) { q.box(k, 0, 0.03, 4, '#bfc4c0'); q.box(0, k, 4, 0.03, '#bfc4c0'); }
  },
  FILM(q) { q.fill('#f4f8f6'); for (let i = 0; i < 8; i++) { q.box(i / 2, 0, 0.05, 4, '#b8c6c2'); q.box(i / 2 + 0.05, 0, 0.07, 4, '#ffffff'); q.box(i / 2 + 0.3, 0, 0.1, 4, '#e6eeea'); } q.box(0, 1.3, 4, 0.03, '#c6d2ce'); q.box(0, 2.7, 4, 0.03, '#c6d2ce'); },
  THATCH(q) { q.fill('#e6d9b8'); const { g, S } = q; for (let i = 0; i < 2600; i++) { const v = hash(i * 1.3); g.strokeStyle = v < 0.5 ? `rgba(112,84,44,${0.1 + v * 0.4})` : `rgba(255,246,214,${v * 0.45})`; g.lineWidth = S / 256; const x = hash(i * 3.7) * S, y = hash(i * 7.1) * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (hash(i) - 0.5) * S * 0.02, y + S * 0.07); g.stroke(); } for (let j = 0; j < 3; j++) q.box(0, j * 1.33 + 0.4, 4, 0.05, '#a98f5c', 0.3); for (let i = 0; i < 4; i++) q.box(i + 0.4, 0, 0.04, 4, '#b39a66', 0.3); },
  SIGN(q) {   // sixteen boards with a plain motif each: they name no real shop
    q.fill('#ffffff'); const { g, m, W } = q;
    q.each((i, j) => {
      const k = j * 4 + i, x = (i + 0.5) * W, y = (j + 0.5) * W; q.box(i, j, 1, 1, '#ffffff'); q.box(i + 0.04, j + 0.04, 0.92, 0.035, '#ffffff', 0.5); q.box(i + 0.04, j + 0.925, 0.92, 0.035, '#ffffff', 0.5);
      for (const [c, col] of [[g, '#ffffff'], [m, '#808080']]) {
        c.save(); c.translate(x, y); c.scale(W / 100, W / 100); c.fillStyle = c.strokeStyle = col; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath();
        if (k % 8 === 0) { for (let a = 0; a < 10; a++) { const r = a % 2 ? 13 : 30, t = a * Math.PI / 5; c[a ? 'lineTo' : 'moveTo'](Math.sin(t) * r, -Math.cos(t) * r); } c.fill(); }
        else if (k % 8 === 1) { c.arc(0, 0, 26, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, 10, 0, 7); c.fill(); }
        else if (k % 8 === 2) { for (const d of [-20, 0, 20]) { c.moveTo(-28, d); c.quadraticCurveTo(-14, d - 14, 0, d); c.quadraticCurveTo(14, d + 14, 28, d); } c.stroke(); }
        else if (k % 8 === 3) { c.ellipse(-10, 0, 13, 28, 0.6, 0, 7); c.ellipse(12, 4, 11, 22, -0.6, 0, 7); c.fill(); }
        else if (k % 8 === 4) { for (const [a, b] of [[-20, -16], [4, -16], [-20, 8], [4, 8]]) c.rect(a, b, 17, 17); c.fill(); }
        else if (k % 8 === 5) { c.moveTo(0, 26); c.bezierCurveTo(-46, -6, -22, -36, 0, -14); c.bezierCurveTo(22, -36, 46, -6, 0, 26); c.fill(); }
        else if (k % 8 === 6) { c.arc(0, 0, 14, 0, 7); c.fill(); c.beginPath(); for (let a = 0; a < 8; a++) { const t = a * Math.PI / 4; c.moveTo(Math.cos(t) * 21, Math.sin(t) * 21); c.lineTo(Math.cos(t) * 30, Math.sin(t) * 30); } c.stroke(); }
        else { for (const d of [-22, 0, 22]) { c.moveTo(-30, d); c.lineTo(d === 0 ? 30 : 12, d); } c.stroke(); }
        c.restore();
      }
    });
  },
  MISC(q) {
    q.fill('#ffffff'); const { g, m, W } = q, at = (k) => [k % 4, 3 - Math.floor(k / 4)];
    for (let k = 0; k < 10; k++) { const [i, j] = at(k); for (const [c, col] of [[g, '#4a5560'], [m, '#808080']]) { c.fillStyle = col; c.font = `800 ${W * 0.86}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(k), (i + 0.5) * W, (j + 0.54) * W); } }
    let [i, j] = at(MISC.SOLAR); q.box(i, j, 1, 1, '#dfe6ea', 0.5); for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) { q.box(i + 0.03 + a * 0.24, j + 0.03 + b * 0.32, 0.225, 0.3, a + b & 1 ? '#1f3d6b' : '#24467a', 0.7); q.box(i + 0.14 + a * 0.24, j + 0.03 + b * 0.32, 0.008, 0.3, '#6f8cb4', 0.5); }
    [i, j] = at(MISC.LOUVRE); q.box(i, j, 1, 1, '#c9cdcf', 0.4); for (let a = 0; a < 8; a++) q.box(i + 0.06, j + 0.06 + a * 0.115, 0.88, 0.06, '#6d757a', 0.5);
    [i, j] = at(MISC.FAN); q.box(i, j, 1, 1, '#eceeed', 0.4); for (const [c, a, b] of [[g, '#4b5257', '#aab1b5'], [m, '#808080', '#808080']]) { c.fillStyle = a; c.beginPath(); c.arc((i + 0.5) * W, (j + 0.5) * W, W * 0.38, 0, 7); c.fill(); c.fillStyle = b; for (let s = 0; s < 5; s++) { c.beginPath(); c.ellipse((i + 0.5 + 0.19 * Math.cos(s * 1.257)) * W, (j + 0.5 + 0.19 * Math.sin(s * 1.257)) * W, W * 0.17, W * 0.075, s * 1.257 + 0.5, 0, 7); c.fill(); } }
    [i, j] = at(MISC.SHUTTER); q.box(i, j, 1, 1, '#8f999f', 0.5); for (let a = 0; a < 10; a++) q.box(i + 0.05, j + 0.05 + a * 0.095, 0.9, 0.07, a % 2 ? '#cfd6d9' : '#dde2e4', 0.4);
    [i, j] = at(MISC.CLOCK); q.box(i, j, 1, 1, '#ffffff', 0.4); for (const [c, a, b] of [[g, '#fffdf4', '#2c3640'], [m, '#808080', '#808080']]) { c.fillStyle = b; c.beginPath(); c.arc((i + 0.5) * W, (j + 0.5) * W, W * 0.46, 0, 7); c.fill(); c.fillStyle = a; c.beginPath(); c.arc((i + 0.5) * W, (j + 0.5) * W, W * 0.4, 0, 7); c.fill(); c.strokeStyle = b; c.lineWidth = W * 0.05; c.beginPath(); c.moveTo((i + 0.5) * W, (j + 0.22) * W); c.lineTo((i + 0.5) * W, (j + 0.5) * W); c.lineTo((i + 0.7) * W, (j + 0.6) * W); c.stroke(); }
    [i, j] = at(MISC.STRIPES); for (let a = 0; a < 6; a++) q.box(i + a / 6, j, 1 / 6, 1, '#ffffff', a % 2 ? 0.5 : 0);
  },
  RAMPART(q) {   // the wall of a fortress: courses of rough blocks, smaller towards the top
    q.fill('#8d877c'); const { g, S } = q; let y = S, j = 0; while (y > 0) { const h = Math.max(S * 0.055, S * (0.13 - 0.018 * (j % 5))); let x = -hash(j * 3.1) * S * 0.12; let i = 0; while (x < S) { const w = S * (0.09 + 0.09 * hash(i * 2.7 + j * 5.9)), v = 196 + hash(i * 7.3 + j * 3.3) * 52; g.fillStyle = `rgb(${v},${v * 0.975},${v * 0.93})`; g.fillRect(x + 1, y - h + 1, w - 2, h - 2); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 1, y - h + 1, w - 2, h * 0.18); g.fillStyle = 'rgba(40,32,24,.16)'; g.fillRect(x + 1, y - h * 0.2, w - 2, h * 0.2 - 1); x += w; i++; } y -= h; j++; }
    q.speck(500, 13, 0.12, 3, 3);
  },
  DANCHEONG(q) {   // the painted beams under a palace eave
    q.fill('#2f7d68', 0.5); for (let j = 0; j < 4; j++) { q.box(0, j, 4, 0.1, '#1f5a4b', 0.5); q.box(0, j + 0.1, 4, 0.05, '#f3e9cf', 0.5); q.box(0, j + 0.85, 4, 0.06, '#c8473a', 0.5); for (let i = 0; i < 8; i++) { q.box(i / 2 + 0.06, j + 0.24, 0.16, 0.5, i % 2 ? '#c8473a' : '#e0a33c', 0.5); q.box(i / 2 + 0.1, j + 0.34, 0.08, 0.3, '#f3e9cf', 0.5); q.box(i / 2 + 0.3, j + 0.3, 0.1, 0.38, '#3f6fa8', 0.5); } }
  },
};

/** The texture array: `size` dots a side. */
export function facadeArray(size = 256) {
  const data = new Uint8Array(size * size * 4 * LAYERS), q = painter(size), row = size * 4;
  for (const [name, k] of Object.entries(LAYER)) {
    PAINT[name](q);
    const c = q.g.getImageData(0, 0, size, size).data, a = q.m.getImageData(0, 0, size, size).data, at = k * row * size;
    for (let i = 0; i < a.length; i += 4) c[i + 3] = a[i];
    for (let y = 0; y < size; y++) data.set(c.subarray(y * row, y * row + row), at + (size - 1 - y) * row);   // v counts up
  }
  const t = new THREE.DataArrayTexture(data, size, size, LAYERS);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = size > 256 ? 8 : 4; t.needsUpdate = true;
  return t;
}

// ---------- the material
export const UV = 256;        // a uv is a whole number of 1/UV pictures
export const RISE = 0.4, SUNK = 10;   // kind.z: metres over the ground, in steps of RISE from SUNK below it (255: high over it)
const VS = `attribute vec4 tone; attribute vec4 kind;
varying vec2 vFuv; varying vec4 vTone; varying vec2 vRise; flat varying vec2 vKind;
`;
const FS = `uniform mediump sampler2DArray uFacade; uniform float uLit;
varying vec2 vFuv; varying vec4 vTone; varying vec2 vRise; flat varying vec2 vKind;
float fHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float fGlass; float fLight; vec3 fGlow;
`;
const COLOR = `
  { vec4 T = texture(uFacade, vec3(vFuv, vKind.x)); float own = smoothstep(0.02, 0.4, T.a); fGlass = smoothstep(0.55, 0.95, T.a);
    vec3 k = T.rgb * mix(vTone.rgb, vec3(1.0), own);
    // every window is its own: a curtain here, a lamp there; far off, where they are smaller than a dot, their mean
    float r = fHash(vec3(floor(vFuv * 4.0), vKind.y)), r2 = fract(r * 57.31), far = smoothstep(0.3, 1.0, 4.0 * max(fwidth(vFuv.x), fwidth(vFuv.y)));
    k = mix(k, k * mix(mix(0.72, 1.25, r), 1.0, far) + vec3(0.2, 0.19, 0.17) * mix(step(0.8, r2), 0.2, far), fGlass);
    // offices leave few lamps on, shops all of theirs; brighter near the ceiling
    float part = vKind.x == 5.0 ? 0.24 : vKind.x == 12.0 ? 0.85 : vKind.x > 6.5 && vKind.x < 8.5 ? 0.2 : 0.42, r3 = fract(r * 191.7), sky = fract(vFuv.y * 4.0);
    float on = mix(step(r2, part) * (0.3 + 0.7 * r3) * (0.65 + 0.5 * sky), part * 0.65, far);
    fGlow = (fGlass * on * mix(vec3(1.0, 0.56, 0.2), vec3(1.0, 0.82, 0.55), r3) * 0.85 + k * vTone.a * 1.7) * uLit;
    float h = vRise.x * ${RISE.toFixed(1)} - ${SUNK.toFixed(1)};
    k *= 1.0 - 0.45 * exp(-max(h, 0.0) * 0.5);          // the foot of a wall sees less of the sky
    diffuseColor.rgb = k * 0.8; }
`;

/** The buildings' material; lit: {value} how bright the windows burn, inject(sh): more to change in its shader. */
export function facadeMaterial(texture, lit, inject) {
  const m = clouded(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 }));
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFacade = { value: texture }; sh.uniforms.uLit = lit;
    sh.vertexShader = VS + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vFuv = uv / ${UV.toFixed(1)}; vTone = tone / 255.0; vRise = kind.zw; vKind = kind.xy;`);
    sh.fragmentShader = FS + sh.fragmentShader.replace('#include <map_fragment>', COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(1.0 - vRise.y / 255.0, 0.1, fGlass);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.55 * fGlass;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += fGlow;');
    airUniforms(sh); inject?.(sh);
  };
  return m;
}
