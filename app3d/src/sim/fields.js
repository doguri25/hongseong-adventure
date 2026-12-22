// The patchwork of fields on the flat land (pure, game frame, metres). One tile of TILE m, turned by ANGLE and repeated
// from the origin: world/paint.js draws it on the ground, sim/greenery.js sets trees, bales and cabbages on the same fields.
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 0..1: how much of the land is under the plough at this slope and height (m); the woods go over it. */
export const fieldWeight = (slope, height) => smooth(0.08, 0.045, slope) * smooth(62, 42, height);

export const TILE = 960, ANGLE = 12, LEVEE = 1.6;   // LEVEE: m of bank between two fields
const COS = Math.cos(ANGLE * Math.PI / 180), SIN = Math.sin(ANGLE * Math.PI / 180);

// share: of the fields; tones: their colours; FLOWERS: the colours on empty building land
export const CROPS = {
  rice: { share: 0.4, tones: ['#8cb84e', '#99c258', '#7fab48', '#a4c765'] },
  ripe: { share: 0.2, tones: ['#dcc163', '#d3b657', '#e3cb77'] },
  beans: { share: 0.12, tones: ['#74a64e', '#7fb158'] },
  cabbage: { share: 0.1, tones: ['#b39468', '#a98a61', '#bb9e74'] },
  stubble: { share: 0.09, tones: ['#d6c790', '#ccbc84'] },
  orchard: { share: 0.09, tones: ['#9cc46a', '#93bb62'] },
};
export const FLOWERS = ['#e88fb0', '#f3cf55', '#f2efe6', '#c79be0', '#ef9a5f'];

/** The fields of one tile: {u, v (corner), w, h (size), kind, tone, flower, seed}. */
export const PATCHES = (() => {
  const out = []; let v = 0, row = 0;
  while (v < TILE) {
    let h = 27 + hash(row * 5.7) * 15; if (TILE - v - h < 27) h = TILE - v;
    let u = 0, col = 0;
    while (u < TILE) {
      let w = 38 + hash(row * 31 + col * 7.3) * 50; if (TILE - u - w < 38) w = TILE - u;
      const seed = row * 97 + col * 13.7; let r = hash(seed), kind = 'rice';
      for (const k of Object.keys(CROPS)) { if (r < CROPS[k].share) { kind = k; break; } r -= CROPS[k].share; }
      const { tones } = CROPS[kind];
      out.push({ u, v, w, h, kind, tone: tones[Math.floor(hash(seed + 3.1) * tones.length)], flower: FLOWERS[Math.floor(hash(seed + 8.3) * FLOWERS.length)], seed });
      u += w; col++;
    }
    v += h; row++;
  }
  return out;
})();

export const toWorld = (u, v) => [u * COS - v * SIN, u * SIN + v * COS];
export const toTile = (x, y) => [x * COS + y * SIN, -x * SIN + y * COS];

/** The fields whose middle lies in the box: {u0, v0, u1, v1 (inside the banks, m from the origin), patch}. */
export function fieldsIn(x0, y0, x1, y1) {
  const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => toTile(x, y)), us = c.map((p) => p[0]), vs = c.map((p) => p[1]), out = [];
  const a = Math.min(...us), b = Math.max(...us), d = Math.min(...vs), e = Math.max(...vs);
  for (let i = Math.floor(a / TILE); i <= Math.floor(b / TILE); i++) for (let j = Math.floor(d / TILE); j <= Math.floor(e / TILE); j++) for (const p of PATCHES) {
    const mu = i * TILE + p.u + p.w / 2, mv = j * TILE + p.v + p.h / 2; if (mu < a || mu > b || mv < d || mv > e) continue;
    const [x, y] = toWorld(mu, mv); if (x < x0 || x >= x1 || y < y0 || y >= y1) continue;
    out.push({ u0: mu - p.w / 2 + LEVEE / 2, v0: mv - p.h / 2 + LEVEE / 2, u1: mu + p.w / 2 - LEVEE / 2, v1: mv + p.h / 2 - LEVEE / 2, patch: p });
  }
  return out;
}
