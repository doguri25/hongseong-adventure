// Ground painter shared by the worker and the main-thread fallback. No Three.js, no DOM globals:
// every canvas comes from the `mk(w, h)` factory the caller supplies. Coordinates are game-frame metres
// (x east, y south); canvas row 0 is the smallest y (north). Ported from spike/3d-naepo/src/main.js.

import { ROAD_WIDTH as W, CROSSWALK, roadMarks } from '../sim/roads.js';
import { Streams, isStream, isPond, STREAM_WIDTH, BANK } from '../sim/water.js';
import { TILE, ANGLE, LEVEE, PATCHES, fieldWeight } from '../sim/fields.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export const ROAD = {
  motorway: [W.motorway, '#585b60', 1], trunk: [W.trunk, '#5a5d62', 1], primary: [W.primary, '#5c5f64', 1], secondary: [W.secondary, '#5f6267', 1], tertiary: [W.tertiary, '#64676b', 1],
  motorway_link: [W.motorway_link, '#5c5f64', 1], trunk_link: [W.trunk_link, '#5c5f64', 1], primary_link: [W.primary_link, '#5f6267', 1], secondary_link: [W.secondary_link, '#5f6267', 1], tertiary_link: [W.tertiary_link, '#64676b', 1],
  unclassified: [W.unclassified, '#6a6c70', 1], residential: [W.residential, '#6b6d71', 1], living_street: [W.living_street, '#7a7a78', 1], service: [W.service, '#76787a', 1], pedestrian: [W.pedestrian, '#d9cdb4', 0],
  track: [W.track, '#b7a27a', 0], path: [W.path, '#d8cba9', 0], footway: [W.footway, '#ddd0b2', 0], cycleway: [W.cycleway, '#c58d7a', 0], steps: [W.steps, '#cbbfa8', 0], construction: [W.construction, '#b9ad94', 0],
};
export const LANDUSE = {
  residential: '#d5d0c3', commercial: '#d9cbc2', retail: '#d9cbc2', industrial: '#cbc7c1', construction: '#cbb894', greenfield: '#b4c784', brownfield: '#bdb197',
  park: '#8ec266', garden: '#93c46c', pitch: '#6fb257', playground: '#c9bf92', wood: '#4d773b', forest: '#4d773b', scrub: '#6f8f4a', farmland: '#a7c564',
  farmyard: '#c7bc90', bare_rock: '#a49e90', cemetery: '#9dbb74', religious: '#d6ccbc', grass: '#9cc56a', meadow: '#a8c86e', landfill: '#b2a78a', school: '#d8cfbd',
};
// What the bed of the water looks like: the water itself is drawn over it (world/water.js) or, for the streams and ponds,
// in the ground's own shader, which reads from the picture's alpha how deep it is there: 1 is land, SHALE the deepest.
export const SHALE = 0.45;
const BEDS = { sea: ['#5d7568', [[70, '#76876f'], [44, '#93987a'], [24, '#ada583'], [10, '#bdb08a']], [[16, '#cfc19a'], [6, '#b9a980']]], lake: ['#4f5f49', [[20, '#5f6d4f'], [8, '#747a55']], [[4, '#a3a474'], [1.5, '#8d8a60']]] };
const STREAMS = [['river', 6], ['canal', 4], ['stream', 4], ['drain', 3], ['ditch', 3]].map(([kind, steps]) => ({ kind, w: STREAM_WIDTH[kind], steps, fade: 1 - Math.pow(SHALE, 1 / steps) }));
const DECK = { concrete: ['#8f8a80', '#bdb8ac'], wood: ['#7c6243', '#b08c5e'] };
export const MEADOW_COLOR = '#93b65e';

export function landuseColor(t) { return LANDUSE[t.landuse] || LANDUSE[t.leisure] || LANDUSE[t.natural] || LANDUSE[t.amenity] || null; }
export const isWater = (t) => t.natural === 'water' || t.landuse === 'reservoir' || t.landuse === 'basin' || t.waterway === 'riverbank';

const TAG_KEYS = ['highway', 'area', 'landuse', 'leisure', 'natural', 'amenity', 'waterway', 'railway', 'water'];
// Only the fields the painter reads, so the worker message stays small.
export function slimFeatures(features) {
  return features.map((f) => {
    const tags = {};
    for (const k of TAG_KEYS) if (f.tags[k] !== undefined) tags[k] = f.tags[k];
    return { kind: f.kind, tags, points: f.points, holes: f.holes, bounds: f.bounds };
  });
}
// kind: a building of homes.json has one, the map's own have none
export function slimBuildings(buildings) { return buildings.map((b) => ({ ring: b.ring, bounds: b.bounds, kind: b.kind })); }
// the yard round a building: [m, colour]; where they stand close the yards run together into a town's bare ground
const YARD = { map: [5, '#d2ccbd'], house: [6.5, '#d8cfb6'], shop: [7, '#cfcac0'], barn: [7, '#c8bd9f'], factory: [12, '#cbc7c1'], greenhouse: [1.6, '#b3a37d'] };

// What lies where: the features and buildings of each 512 m square, so painting a tile looks at its own few.
const SQUARE = 512, PAD = 30;
export function makeIndex(features, buildings) {
  const grid = new Map(), put = (list, key) => list.forEach((f, n) => {
    const b = f.bounds;
    for (let j = Math.floor((b[1] - PAD) / SQUARE); j <= Math.floor((b[3] + PAD) / SQUARE); j++) for (let i = Math.floor((b[0] - PAD) / SQUARE); i <= Math.floor((b[2] + PAD) / SQUARE); i++) {
      const k = `${i},${j}`; let c = grid.get(k); if (!c) grid.set(k, c = { features: [], buildings: [] });
      c[key].push(n);
    }
  });
  put(features, 'features'); put(buildings, 'buildings');
  roadMarks(features.filter((f) => f.kind === 'road'));   // each road's own `marks`
  return { grid, features, buildings, streams: new Streams(features) };
}
// {features, buildings} of a rectangle, in the map's own order (what is drawn over what)
export function pickIndex(ix, x0, y0, x1, y1) {
  const got = { features: new Set(), buildings: new Set() };
  for (let j = Math.floor(y0 / SQUARE); j <= Math.floor(y1 / SQUARE); j++) for (let i = Math.floor(x0 / SQUARE); i <= Math.floor(x1 / SQUARE); i++) {
    const c = ix.grid.get(`${i},${j}`); if (!c) continue;
    for (const n of c.features) got.features.add(n); for (const n of c.buildings) got.buildings.add(n);
  }
  const list = (key) => [...got[key]].sort((a, b) => a - b).map((n) => ix[key][n]);
  const bridges = [], S = 256;
  for (let j = Math.floor((y0 - PAD * 2) / S); j <= Math.floor((y1 + PAD * 2) / S); j++) for (let i = Math.floor((x0 - PAD * 2) / S); i <= Math.floor((x1 + PAD * 2) / S); i++) bridges.push(...ix.streams.bridges(i, j));
  return { features: list('features'), buildings: list('buildings'), bridges };
}

// DEM masks, one pixel per height node. alpha = forest / paddy weight.
export function makeMasks(grid, data, mk) {
  const { w, h, cell } = grid;
  const forestM = mk(w, h), paddyM = mk(w, h);
  const fg = forestM.getContext('2d'), pg = paddyM.getContext('2d');
  const fi = fg.createImageData(w, h), pi = pg.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, ht = data[k];
    const dx = (data[j * w + Math.min(w - 1, i + 1)] - data[j * w + Math.max(0, i - 1)]) / (2 * cell);
    const dy = (data[Math.min(h - 1, j + 1) * w + i] - data[Math.max(0, j - 1) * w + i]) / (2 * cell);
    const s = Math.hypot(dx, dy);
    const forest = Math.max(smooth(0.09, 0.16, s) * smooth(24, 40, ht), smooth(55, 80, ht));
    const paddy = (1 - forest) * fieldWeight(s, ht);
    fi.data[k * 4 + 3] = forest * 255; pi.data[k * 4 + 3] = paddy * 255;
  }
  fg.putImageData(fi, 0, 0); pg.putImageData(pi, 0, 0);
  return { forestM, paddyM, cell, w, h };
}

export function makePatterns(mk) {
  const tile = (px, paint) => { const c = mk(px, px); paint(c.getContext('2d'), px); return c; };
  const meadow = tile(512, (g, n) => {
    g.fillStyle = MEADOW_COLOR; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 900; i++) { const r = hash(i * 3.7); g.globalAlpha = 0.35; g.fillStyle = r < 0.5 ? '#86aa52' : '#a2c26b'; g.beginPath(); g.arc(hash(i * 1.3) * n, hash(i * 2.9) * n, 8 + r * 34, 0, 7); g.fill(); }
    g.globalAlpha = 0.5;
    for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? '#7fa24b' : '#a9c874'; g.fillRect(hash(i * 5.1) * n, hash(i * 6.7) * n, 1.4, 1.4); }
    g.globalAlpha = 1;
  });
  const forest = tile(512, (g, n) => {
    g.fillStyle = '#466e36'; g.fillRect(0, 0, n, n);
    const tones = ['#3b622e', '#557f40', '#436a33', '#4f7a3c', '#365a2b', '#5f8a46'];
    for (let i = 0; i < 2600; i++) {
      const x = hash(i * 4.1) * n, y = hash(i * 7.7) * n, r = 6 + hash(i * 9.3) * 12;
      g.fillStyle = '#2c4a24'; g.beginPath(); g.arc(x + 2, y + 2.5, r, 0, 7); g.fill();
      g.fillStyle = tones[i % tones.length]; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  });
  // the fields of sim/fields.js: banks between them, crops in rows (field: their own colour; flowers: for building land)
  const fields = (px, tone) => tile(px, (g, n) => {
    const m = n / TILE; g.fillStyle = '#b9b27c'; g.fillRect(0, 0, n, n); g.fillStyle = '#93ad58';
    for (let i = 0; i < 700; i++) { g.globalAlpha = 0.5; g.fillRect(hash(i * 2.3) * n, hash(i * 3.9) * n, 26 * m * hash(i * 5.3), 1.2 * m); }
    g.globalAlpha = 1;
    for (const p of PATCHES) {
      const x = (p.u + LEVEE / 2) * m, y = (p.v + LEVEE / 2) * m, w = (p.w - LEVEE) * m, h = (p.h - LEVEE) * m;
      g.fillStyle = tone(p); g.fillRect(x, y, w, h); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      for (let k = 0; k < 7; k++) { g.globalAlpha = 0.07; g.fillStyle = k % 2 ? '#fff6cf' : '#3f6a2a'; g.beginPath(); g.ellipse(x + hash(p.seed + k) * w, y + hash(p.seed + k * 2.7) * h, (6 + 9 * hash(k + p.seed * 2)) * m, (4 + 5 * hash(k * 3 + p.seed)) * m, 0, 0, 7); g.fill(); }
      const soil = p.kind === 'cabbage', gap = soil ? 4 : 2.2; g.globalAlpha = soil ? 0.3 : 0.16; g.fillStyle = soil ? '#6d5236' : '#4d6b2c';
      if (p.kind !== 'orchard') for (let d = gap / 2; d < p.h; d += gap) g.fillRect(x, y + d * m, w, (soil ? 1.5 : 0.7) * m);
      g.restore(); g.globalAlpha = 1;
    }
  });
  const paddy = fields(2048, (p) => p.tone), flowers = fields(1024, (p) => p.flower);
  return { meadow: [meadow, 160], forest: [forest, 96], paddy: [paddy, TILE], flowers: [flowers, TILE] };
}

// ctx: 2D context of a canvas covering [x0, x0+wx] x [y0, y0+wy] (game-frame metres).
// a line drawn d m further at both ends (the asphalt over the edge lines: ending with them it would leave a hairline)
const longer = (l, d) => { const on = (a, b) => { const n = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [a[0] + (a[0] - b[0]) / n * d, a[1] + (a[1] - b[1]) / n * d]; }; return [on(l[0], l[1]), ...l.slice(1, -1), on(l[l.length - 1], l[l.length - 2])]; };
// opts: {features, buildings, masks, patterns, fine (every detail), lines (the road marks without the rest), mk}
export function paintRegion(ctx, x0, y0, wx, wy, opts) {
  const { features: F, buildings = [], bridges = [], masks, patterns: P, fine, lines, mk } = opts;
  const g = ctx, cw = g.canvas.width, ch = g.canvas.height, sx = cw / wx, sy = ch / wy;
  const x1 = x0 + wx, y1 = y0 + wy;
  const near = (b, pad = PAD) => b[2] >= x0 - pad && b[0] <= x1 + pad && b[3] >= y0 - pad && b[1] <= y1 + pad;
  const world = () => g.setTransform(sx, 0, 0, sy, -x0 * sx, -y0 * sy);
  const pattern = (target, [tile, metres], angle = 0) => {
    const p = target.createPattern(tile, 'repeat');
    p.setTransform(new DOMMatrix().translateSelf(-x0 * sx, -y0 * sy).scaleSelf(sx, sy).rotateSelf(angle).scaleSelf(metres / tile.width));
    return p;
  };
  const spare = P._scratch || (P._scratch = new Map()), size = `${cw}x${ch}`;
  const scratch = spare.get(size) || (spare.set(size, mk(cw, ch)), spare.get(size));
  const masked = (mask, pat, angle) => {
    const lg = scratch.getContext('2d');
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = 'source-over'; lg.clearRect(0, 0, cw, ch);
    lg.fillStyle = pattern(lg, pat, angle); lg.fillRect(0, 0, cw, ch);
    lg.globalCompositeOperation = 'destination-in'; lg.imageSmoothingEnabled = true;
    // the whole mask, cut by the canvas: a source rectangle would stop the smoothing at its edge, a seam between tiles
    lg.setTransform(masks.cell * sx, 0, 0, masks.cell * sy, -(x0 + masks.cell / 2) * sx, -(y0 + masks.cell / 2) * sy); lg.drawImage(mask, 0, 0); lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.globalCompositeOperation = 'source-over';
    return scratch;
  };

  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.setLineDash([]);
  g.fillStyle = pattern(g, P.meadow); g.fillRect(0, 0, cw, ch);
  g.drawImage(masked(masks.paddyM, P.paddy, ANGLE), 0, 0);
  g.drawImage(masked(masks.forestM, P.forest), 0, 0);
  world();

  const ring = (pts) => { pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); };
  const path = (pts, close) => { g.beginPath(); ring(pts); if (close) g.closePath(); };
  const poly = (f) => { g.beginPath(); ring(f.points); g.closePath(); for (const h of f.holes) { ring(h); g.closePath(); } };
  const fillPoly = (f) => { poly(f); g.fill('evenodd'); };
  const strokePx = (w) => w * Math.min(sx, sy);

  // landuse, leisure, natural areas
  for (const f of F) {
    if (f.kind !== 'landuse' || !near(f.bounds)) continue;
    const t = f.tags; if (t.highway || isWater(t)) continue;
    const col = landuseColor(t); if (!col) continue;
    g.fillStyle = ['wood', 'forest'].includes(t.landuse) || ['wood', 'scrub'].includes(t.natural) ? pattern(g, P.forest) : t.landuse === 'farmland' ? pattern(g, P.paddy, ANGLE) : t.landuse === 'greenfield' ? pattern(g, P.flowers, ANGLE) : col;
    fillPoly(f);
    if (t.leisure === 'pitch') { g.strokeStyle = '#e8f2dc'; g.lineWidth = 1.2; g.stroke(); }
  }
  world();
  // grass, then the yard, round every building: in a town they run together, so no field shows between the houses
  g.lineCap = g.lineJoin = 'round';
  const around = (kinds, m, col) => { g.strokeStyle = g.fillStyle = col; g.lineWidth = m * 2; for (const b of buildings) { if (!kinds.includes(b.kind || 'map') || !near(b.bounds)) continue; path(b.ring, true); g.fill(); g.stroke(); } };
  around(['map', 'house', 'shop'], 24, '#a3bf69');
  for (const [kind, [m, col]] of Object.entries(YARD)) around([kind], m, col);
  // the beds of the sea (it carries holes for land and islands, so fill evenodd) and the lakes, paler up to the shore, with the beach round them
  g.lineCap = g.lineJoin = 'round';
  for (const f of F) {
    if (f.kind !== 'water' && !(f.kind === 'landuse' && isWater(f.tags))) continue;
    if (!near(f.bounds) || isPond(f)) continue;
    const [bed, shoal, beach] = BEDS[f.tags.water === 'sea' ? 'sea' : 'lake'];
    poly(f); for (const [m, col] of beach) { if (strokePx(m) < 0.4) continue; g.strokeStyle = col; g.lineWidth = m * 2; g.stroke(); }
    g.fillStyle = bed; g.fill('evenodd');
    g.save(); g.clip('evenodd'); for (const [m, col] of shoal) { if (strokePx(m) < 0.8) continue; g.strokeStyle = col; g.lineWidth = m * 2; g.stroke(); } g.restore();
  }
  // streams and ponds: grass worn thin, gravel, the bed, and then how deep they are
  const runs = STREAMS.map((s) => ({ ...s, list: F.filter((f) => f.tags.waterway === s.kind && isStream(f) && near(f.bounds)) })).filter((s) => s.list.length), ponds = F.filter((f) => isPond(f) && near(f.bounds));
  const along = (s, w) => { g.beginPath(); for (const f of s.list) ring(f.points); g.lineWidth = w; g.stroke(); };
  for (const [out, col] of [[BANK * 2 + 2, '#9fa673'], [BANK * 0.9, '#b8ad87'], [0, '#8b8566']]) {
    g.strokeStyle = g.fillStyle = col;
    for (const s of runs) along(s, s.w + out * (s.w > 5 ? 1 : 0.6));
    for (const f of ponds) { poly(f); g.lineWidth = Math.max(0.1, out); g.stroke(); g.fill('evenodd'); }
  }
  g.globalCompositeOperation = 'destination-out';
  for (const s of runs) { g.strokeStyle = `rgba(0,0,0,${s.fade})`; for (let k = 0; k < s.steps; k++) along(s, s.w * (1 - k / (s.steps + 0.5))); }
  g.fillStyle = 'rgba(0,0,0,0.48)'; for (const f of ponds) fillPoly(f);
  g.globalCompositeOperation = 'source-over';
  // the bridges' decks, wider than the lanes that cross on them
  if (strokePx(10) > 1) for (const b of bridges) {
    const [edge, top] = DECK[['path', 'footway', 'steps', 'track'].includes(b.kind) ? 'wood' : 'concrete'], len = b.len - 1.5;
    if (b.x < x0 - PAD * 2 || b.x > x1 + PAD * 2 || b.y < y0 - PAD * 2 || b.y > y1 + PAD * 2) continue;
    for (const [col, m] of [[edge, 0], [top, 0.9]]) { const u = len, v = b.half - m; g.fillStyle = col; g.beginPath(); for (const [a, c] of [[-u, -v], [u, -v], [u, v], [-u, v]]) g.lineTo(b.x + b.ux * a - b.uy * c, b.y + b.uy * a + b.ux * c); g.closePath(); g.fill(); }
    if (fine && top === DECK.wood[1]) { g.strokeStyle = 'rgba(70,50,30,0.35)'; g.lineWidth = 0.35; g.beginPath(); for (let a = -len + 1.6; a < len; a += 1.6) { const v = b.half - 0.9; g.moveTo(b.x + b.ux * a + b.uy * v, b.y + b.uy * a - b.ux * v); g.lineTo(b.x + b.ux * a - b.uy * v, b.y + b.uy * a + b.ux * v); } g.stroke(); }
  }
  // building footprints (their ambient shadow)
  g.fillStyle = '#9d978c'; g.strokeStyle = '#b8b1a4'; g.lineWidth = 3;
  for (const b of buildings) { if (!near(b.bounds)) continue; path(b.ring, true); g.fill(); g.stroke(); }

  // roads: casing, kerb (fine only), fill, markings (fine only)
  const roads = [];
  for (const f of F) {
    if (f.kind !== 'road') continue;
    const r = ROAD[f.tags.highway]; if (!r || !near(f.bounds)) continue;
    if (strokePx(r[0]) < 0.18) continue;   // sub-pixel tracks add cost, not detail, at coarse levels
    roads.push(f);
  }
  roads.sort((a, b) => ROAD[a.tags.highway][0] - ROAD[b.tags.highway][0]);
  for (const f of roads) { const [w, , cased] = ROAD[f.tags.highway]; if (!cased) continue; path(f.points, f.tags.area === 'yes'); g.strokeStyle = '#cfc8b4'; g.lineWidth = w + 3.4; g.stroke(); }
  if (fine) for (const f of roads) { const [w, , cased] = ROAD[f.tags.highway]; if (!cased) continue; path(f.points); g.strokeStyle = '#a9a394'; g.lineWidth = w + 0.5; g.stroke(); }
  for (const f of roads) { const [w, col] = ROAD[f.tags.highway]; path(f.points, f.tags.area === 'yes'); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
  if (fine || lines) {   // the marks on the asphalt (sim/roads.js roadMarks)
    g.lineCap = 'butt';
    for (const f of roads) {
      const m = f.marks; if (!m) continue;
      const h = f.tags.highway, major = ['primary', 'secondary', 'trunk', 'motorway'].includes(h), [w, col] = ROAD[h];
      if (fine && (major || h === 'tertiary')) for (const l of m.lines) for (const [k, c, out] of [[w - 2.2, '#dfe0da', 0], [w - 3.2, col, 0.8]]) { path(out ? longer(l, out) : l); g.strokeStyle = c; g.lineWidth = k; g.stroke(); }
      g.setLineDash(major ? [] : [5, 8]); g.strokeStyle = major ? '#eac84a' : '#f0efe8'; g.lineWidth = major ? 0.8 : fine ? 0.6 : 0.9;
      for (const l of m.lines) { path(l); g.stroke(); }
      g.setLineDash([]); g.fillStyle = '#eceae2';
      for (const [x, y, ux, uy] of m.cross) {
        if (x < x0 - w || x > x0 + wx + w || y < y0 - w || y > y0 + wy + w) continue;
        const L = CROSSWALK / 2; g.beginPath();
        for (let e = -w / 2 + 1.6; e < w / 2 - 1.8; e += 2.4) { [[-L, e], [L, e], [L, e + 1.25], [-L, e + 1.25]].forEach(([a, c], i) => { const q = [x + ux * a - uy * c, y + uy * a + ux * c]; if (i) g.lineTo(...q); else g.moveTo(...q); }); g.closePath(); }
        g.fill();
      }
    }
    g.lineCap = 'round';
  }
  if (fine) {
    const rnd = (k) => hash(k + x0 * 0.013 + y0 * 0.007);
    g.globalAlpha = 0.08;
    for (let k = 0, specks = Math.round(2200 * wx * wy / 1.69e6); k < specks; k++) { g.fillStyle = k % 2 ? '#2d2f33' : '#9a9a96'; g.fillRect(x0 + rnd(k * 1.7) * wx, y0 + rnd(k * 2.3) * wy, 0.6 + rnd(k * 3.1) * 2.4, 0.3 + rnd(k * 4.9) * 0.8); }
    g.globalAlpha = 1;
  }
  // railways
  for (const f of F) {
    if (f.tags.railway !== 'rail' || !near(f.bounds)) continue;
    path(f.points); g.strokeStyle = '#8b8a8d'; g.lineWidth = 5; g.stroke();
    g.setLineDash([0.5, 1.6]); g.strokeStyle = '#5b4a3b'; g.lineWidth = 3.8; g.stroke();
    g.setLineDash([]); g.strokeStyle = '#c8c8cc'; g.lineWidth = 0.35; g.stroke();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}

// Deterministic tiling noise for the terrain detail multiply (spike noiseCanvas), via the canvas factory.
export function noiseCanvas(mk, size, scale, seed) {
  const c = mk(size, size), g = c.getContext('2d'), img = g.createImageData(size, size);
  const n = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453; return s - Math.floor(s); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const val = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, w = (v) => ((v % (size / scale)) + size / scale) % (size / scale);
    const a = n(w(xi), w(yi)), b = n(w(xi + 1), w(yi)), c2 = n(w(xi), w(yi + 1)), d = n(w(xi + 1), w(yi + 1)), u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return lerp(lerp(a, b, u), lerp(c2, d, u), v);
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0, amp = 0.5, f = 1 / scale;
    for (let o = 0; o < 4; o++) { v += val(x * f, y * f) * amp; amp *= 0.5; f *= 2; }
    const k = (y * size + x) * 4, b = Math.round(v * 255); img.data[k] = img.data[k + 1] = img.data[k + 2] = b; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
