// Finds where the symbolic models (app3d/src/world/landmarks.js) stand: beside their place, on free and even land, off
// every road, path, stream, building and place point. Writes app3d/src/data/landmarks.js.
//   node tools/3d/place_landmarks.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { loadField } from './field.mjs';
import { decodeFeatures, decodeBuildings, decodeHomes } from '../../app3d/src/data/decode.js';
import { project } from '../../app3d/src/frame.js';
import { roadClearance } from '../../app3d/src/sim/roads.js';
import { createCollider } from '../../app3d/src/sim/collider.js';
import { fillerBuildings } from '../../app3d/src/world/buildings.js';
import { SIZE, outline } from '../../app3d/src/world/landmarks.js';
import { mappedPlaces } from '../../app3d/src/world/places.js';
import { SpatialIndex, inRing } from '../../app2d/geography.js';
import { PLACES } from '../../app2d/content.js';

const WANT = {
  gate2: ['hongju'], gate1: ['culture-honghwamun'], obelisk: ['history-tower'], hexpond: ['culture-yeohajeong'], tower: ['culture-skytower'], fountain: ['tourmap-fountain'], poles: ['tourmap-danggan'],
  hall: ['culture-gyeolseong-office', 'tourmap-noeun'],
  shrine: ['culture-gyeolseong-school', 'culture-hongju-school', 'culture-choe', 'tourmap-yanggok', 'tourmap-im-deugeui'],
  temple: ['culture-yongbongsa', 'culture-gosansa', 'tourmap-jeongam', 'tourmap-naewon', 'tourmap-gujeol'],
  cottage: ['culture-kim', 'culture-han', 'tourmap-turtle'],
  stele: ['culture-seong', 'culture-uisachong', 'tourmap-kim-statue'],
  buddha: ['tourmap-sangha', 'tourmap-singyeong', 'tourmap-gwanggyeong'], rampart: ['tourmap-gyeolseong-wall', 'tourmap-jang-gok-wall'],
  deck: ['culture-sokdong', 'tourmap-sunset'], lighthouse: ['namdang', 'tourmap-gungri', 'tourmap-jukdo'], arcade: ['culture-gwangcheon-market', 'culture-hongseong-market'],
  gazebo: ['park', 'culture-park-890918436', 'culture-park-660157106', 'culture-park-1319376408', 'culture-park-1473474808', 'culture-park-527389412', 'culture-park-1362803212', 'culture-park-890918509'],
};

const STEEP = { temple: 20, shrine: 16, deck: 18, rampart: 14 };   // m the land may fall under it: temples stand on terraces, the deck on posts

const dir = new URL('../../app3d/public/data/', import.meta.url), read = (n) => JSON.parse(readFileSync(new URL(n, dir), 'utf8'));
const features = decodeFeatures(read('features.json')), buildings = decodeBuildings(read('buildings.json')), homes = decodeHomes(read('homes.json')), world = read('world.json');
const field = loadField(dir, features), ponds = new SpatialIndex(features.filter((f) => f.tags.natural === 'water'), 512), wet = (p) => ponds.query([p[0], p[1], p[0], p[1]]).some((f) => inRing(p, f.points) && !(f.holes || []).some((r) => inRing(p, r))), lines = roadClearance(features, { all: true });
const everywhere = mappedPlaces(PLACES), points = everywhere.map((p) => project([p.lon, p.lat]));
const real = [...buildings.filter((b) => b.ring && b.ring.length >= 4), ...homes].map((b) => b.ring);
const filler = fillerBuildings(features, real, points.map(([x, y]) => ({ x, y })), roadClearance(features)).map((b) => b.ring);
const stands = createCollider([...real, ...filler]), taken = [];

// points along a rectangle's edges and within it, every few metres
const grid = (kind, x, y, turn, grow) => { const [w, d] = SIZE[kind], r = outline(kind, x, y, turn), out = [], n = Math.ceil((w + grow * 2) / 5), m = Math.ceil((d + grow * 2) / 5), at = (u, v) => { const a = u / w + 0.5, b = v / d + 0.5; return [r[0][0] + (r[1][0] - r[0][0]) * a + (r[3][0] - r[0][0]) * b, r[0][1] + (r[1][1] - r[0][1]) * a + (r[3][1] - r[0][1]) * b]; }; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) out.push(at((i / n - 0.5) * (w + grow * 2), (j / m - 0.5) * (d + grow * 2))); return out; };
const free = (kind, x, y, turn) => {
  const spots = grid(kind, x, y, turn, 3);
  if (points.some(([a, b]) => Math.hypot(a - x, b - y) < Math.hypot(...SIZE[kind]) / 2 + 14)) return Infinity;
  if (taken.some((t) => Math.hypot(t.x - x, t.y - y) < (Math.hypot(...SIZE[kind]) + Math.hypot(...SIZE[t.kind])) / 2 + 4)) return Infinity;
  if (Math.hypot(world.start[0] - x, world.start[1] - y) < 60) return Infinity;
  let lo = 1e9, hi = -1e9;
  for (const [a, b] of spots) { if (lines.clearance(a, b) < 3 || stands.blocked(a, b, 3) || wet([a, b])) return Infinity; const h = field.renderY(a, b); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  return hi - lo;
};

const out = [], none = [];
for (const [kind, ids] of Object.entries(WANT)) for (const id of ids) {
  const k = everywhere.findIndex((p) => p.id === id); if (k < 0) { none.push(id + ' (no such place)'); continue; }
  const [px, py] = points[k]; let best = null;
  for (let r = 26; r <= 190 && !(best && r > best.r + 40); r += 6) for (let a = 0; a < 360; a += 12) {
    const x = Math.round(px + Math.cos(a * Math.PI / 180) * r), y = Math.round(py + Math.sin(a * Math.PI / 180) * r);
    const turn = (Math.round(Math.atan2(-(px - x), py - y) * 180 / Math.PI / 15) * 15 + 360) % 360, rise = free(kind, x, y, turn);
    if (rise > (STEEP[kind] || 9)) continue; const cost = r + rise * 7; if (!best || cost < best.cost) best = { kind, x, y, turn, r, rise, cost, id };
  }
  if (best) { taken.push(best); out.push(best); } else none.push(id + ' ' + kind);
}
const rows = out.map((o) => `  { place: '${o.id}', kind: '${o.kind}', x: ${o.x}, y: ${o.y}, turn: ${o.turn} },`);
writeFileSync(new URL('../../app3d/src/data/landmarks.js', import.meta.url), `// Where the symbolic models of world/landmarks.js stand (game frame, m; turn: degrees clockwise from facing south).\n// Written by tools/3d/place_landmarks.mjs: do not edit by hand.\nexport const LANDMARKS = [\n${rows.join('\n')}\n];\n`);
console.log(`${out.length} placed; none for: ${none.join(', ') || '-'}`);
for (const o of out) console.log(o.id.padEnd(28), o.kind.padEnd(10), 'at', o.r, 'm, rise', o.rise.toFixed(1));
