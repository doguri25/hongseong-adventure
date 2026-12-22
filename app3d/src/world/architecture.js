// How each building looks: `describe` picks a kind from the map's tags (or homes.json), `draw` raises its walls and roof,
// `adorn` adds what is seen from near by (parapets, tanks, awnings, chimneys). The outlines are real where the map has
// them; colours, windows and roofs are dressed up to suit the kind, as the credits in 설정 say.
import { LAYER, MISC } from './facades.js';
import { toRender } from '../frame.js';
import { ringArea, inRing } from '../sim/collider.js';
import { tint, shade, wall, lid, inset, parapet, gable, hip, hanokRoof, tunnel, box, drum, pyramid, plate, axis, centre, longFirst, shortSide } from './mesher.js';

export const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const pick = (list, r) => list[Math.floor(r * list.length) % list.length];

export function buildingHeight(t, area, seed) {
  const lv = parseFloat(t['building:levels'] ?? t.levels);
  if (lv) return lv * 3.2 + 1;
  const ht = parseFloat(t.height);
  if (ht) return ht;
  const r = hash(seed), b = t.building;
  if (b === 'apartments') return 42 + r * 30;
  if (['commercial', 'retail', 'office'].includes(b)) return 14 + r * 22;
  if (['public', 'civic', 'theatre', 'government'].includes(b)) return 16 + r * 12;
  if (['school', 'kindergarten', 'university'].includes(b)) return 10 + r * 6;
  if (['house', 'detached'].includes(b)) return 6 + r * 2;
  if (['industrial', 'hangar', 'warehouse', 'greenhouse'].includes(b)) return 7 + r * 4;
  return area > 3000 ? 16 + r * 14 : area > 800 ? 9 + r * 10 : 6 + r * 4;
}

const TAGGED = { apartments: 'apt', dormitory: 'dorm', house: 'house', detached: 'house', residential: 'villa', commercial: 'office', retail: 'shop', office: 'office', public: 'public', civic: 'public', theatre: 'public', government: 'public', service: 'public',
  school: 'school', kindergarten: 'school', university: 'school', industrial: 'factory', warehouse: 'factory', hangar: 'barn', greenhouse: 'greenhouse', church: 'church', cathedral: 'church', roof: 'canopy', train_station: 'station' };
/** What a building of the map is: {ring, kind, h, name}. */
export function describe(b, i) {
  const t = b.tags || {}, area = Math.abs(ringArea(b.ring)), name = t.name || '', h = buildingHeight(t, area, i + 1);
  const plain = !t.levels && !t['building:levels'] && !t.height;
  let kind = TAGGED[t.building];
  if (/교회|성당/.test(name)) kind = 'church';
  else if (/(향교|동헌|[가-힣]사|[가-힣]암|여관)$/.test(name) && !/변전소|검사|공사|지사/.test(name) || name === '정자') kind = 'hanok';
  else if (/호텔|모텔|병원|의료원/.test(name)) kind = 'office'; else if (/청$|법원|검찰|경찰|복지|도서관|문화|센터|공단|공사|은행|우체국|박물관|기념관|미술관|학원/.test(name) && kind !== 'apt') kind = 'public';
  if (!kind || kind === 'villa' && area < 260) kind = area < 260 && plain ? 'house' : area < 420 && h < 14 ? 'villa' : area < 900 ? (hash(i * 1.7) < 0.55 ? 'shop' : 'villa') : area > 3000 && h < 14 ? 'factory' : hash(i * 2.9) < 0.5 ? 'office' : 'public';
  return { ring: b.ring, kind, h: kind === 'hanok' ? Math.min(h, 6.5) : kind === 'canopy' ? 6 : h, name, seed: i * 9.1 };
}

// ---------- colours (sRGB)
const ROOFS = ['#d9694a', '#4f86c6', '#5f9c7a', '#a9684a', '#6d7c8c', '#e0835a', '#4f7fb8', '#8a5b46'], FLATS = ['#5fa882', '#6fb591', '#549a77', '#a4abad', '#8f989d', '#b9ad97'], METAL = ['#5b95cf', '#5b95cf', '#6aae90', '#cf7a66', '#b4c0c8', '#4f7fb0'];
const HOUSE = ['#fbf3e4', '#f3e6cf', '#ffffff', '#eaf0ea', '#f8dfcd', '#e9dcc6', '#dfe9ee', '#fbe9b9'], BRICKS = ['#d08a68', '#c47656', '#b9694c', '#dba37f', '#c9b39a', '#a96550'], SHOPS = ['#f5f3ee', '#e4ecf1', '#f7e9d6', '#d9e3ea', '#f2dccd', '#fffaf0'];
const FACTORY = ['#eef3f6', '#dfe9f0', '#f3efe2', '#d4e2ec', '#e3ece4'], BARNS = ['#e6ebea', '#f2f4f2', '#d6dfdd'], OFFICE = ['#e8eef2', '#f3f1ea', '#dfe6ea', '#efe6da'], PUBLIC = ['#f5f1e6', '#efeae0', '#f7f5ef', '#e9e6df'], SCHOOL = ['#fbe6c4', '#dfeaf2', '#f6ead9', '#e4efdf', '#fadfce'];
export const SIGNS = ['#f0563f', '#2f86dc', '#ffb524', '#3fae6a', '#9a63d8', '#ff8a3a', '#13a9b5', '#e8507f'];
// an estate shares its colours: walls, the band on top, the ground floor
const ESTATES = [['#fbf8f1', '#e9b98a', '#c9b9a2'], ['#f6f7f7', '#8fb6d6', '#aebcc8'], ['#fdf6e9', '#d99a7c', '#bfa890'], ['#f4f6f1', '#9cc3a2', '#b3bfae'], ['#faf5ee', '#c7a6c9', '#bdb0bd'], ['#f7f7f4', '#7f9fbe', '#a5aeb8']];

// ---------- walls
const BAY = 3.6;
/** The outline in render space, wound so that every wall looks out, and the ground under its corners. */
export function footing(field, ring) {
  const r = ring.slice();
  if (Math.hypot(r[0][0] - r.at(-1)[0], r[0][1] - r.at(-1)[1]) < 0.5) r.pop();
  if (r.length < 3) return null;
  if (ringArea(r) < 0) r.reverse();
  let lo = Infinity, hi = -Infinity; const g = r.map((p) => { const y = field.renderY(p[0], p[1]); lo = Math.min(lo, y); hi = Math.max(hi, y); return y; });
  return { R: r.map((p) => toRender(p[0], p[1])), g, lo, hi };
}
const FOOT = 1.2;   // m the walls reach into the ground
// zones(len, nx, nz, i) -> what stands on that side from the ground up: [{to, layer, color, floor (m a storey), whole}]
function walls(out, F, seed, zones) {
  const { R, g, lo } = F, n = R.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = R[i], b = R[j], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05) continue;
    let y = lo; const bays = Math.max(1, Math.round(len / BAY)), k = Math.floor(hash(seed + i * 3.7) * 4), slim = len < 2.6;
    for (const z of zones(len, (a[1] - b[1]) / len, (b[0] - a[0]) / len, i)) {
      const top = z.to, plain = slim || z.layer === LAYER.PLAIN, y0 = y === lo ? lo - FOOT : y; if (top - y < 0.05) continue;
      out.use(slim ? LAYER.PLAIN : z.layer, { gloss: z.gloss, glow: 0 });
      if (plain) wall(out, a, b, y0, top, z.color, 0, len / 8, (y0 - lo) / 8, (top - lo) / 8, g[i], g[j]);
      else { const t = (z.whole ? 1 : Math.max(1, Math.round((top - y) / (z.floor || 3.1))) / 4) / (top - y), v = z.v || 0; wall(out, a, b, y0, top, z.color, k / 4, (k + bays) / 4, v + (y0 - y) * t, v + (top - y) * t, g[i], g[j]); }
      y = top;
    }
  }
}
const same = (z) => () => z;
const flatRoof = (out, R, y, color) => { out.use(LAYER.FLAT, { gloss: 60 }); lid(out, R, y, color); };
const square = (F) => F.R.length === 4;
const far4 = (R) => { const S = shortSide(R); return S > 3 && S < 60; };

// where a box of w x d m stands free on a roof: near the middle of the long walls, else the centre
function spots(R, w, d, max, back) {
  const ok = (x, z, ax) => { for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) if (!inRing(x + ax[0] * w / 2 * s - ax[1] * d / 2 * t, z + ax[1] * w / 2 * s + ax[0] * d / 2 * t, R)) return false; return true; }, out = [];
  const add = (x, z, ax) => { if (out.length < max && ok(x, z, ax) && out.every((o) => Math.hypot(o.x - x, o.z - z) > w * 1.8)) out.push({ x, z, ax }); };
  const sides = R.map((a, i) => { const b = R[(i + 1) % R.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { a, b, l, ax: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; }).filter((s) => s.l > w + 1).sort((p, q) => q.l - p.l);
  for (const s of sides) { const n = Math.max(1, Math.round(s.l / 26)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; add(s.a[0] + (s.b[0] - s.a[0]) * t + s.ax[1] * -(back + d / 2), s.a[1] + (s.b[1] - s.a[1]) * t + s.ax[0] * (back + d / 2), s.ax); } }
  if (!out.length) { const c = centre(R); add(c[0], c[1], axis(R)); }
  return out;
}
// the sides of an outline look out along (a.z - b.z, b.x - a.x): inwards is the other way
const inward = (R, w, d, max, back) => spots(R.slice().reverse(), w, d, max, back);

// ---------- each kind: draw(out, F, o, r) the building itself, adorn(out, F, o, r) what is seen near by. r = hash(o.seed)
const top0 = (F, o) => (F.lo + F.hi) / 2 + o.h;
const roofOf = (o) => hash(o.seed * 2.3), wallOf = (o) => hash(o.seed * 7.1);
const houseRoof = (F, o) => (!square(F) || !far4(F.R) ? 'flat' : roofOf(o) < 0.5 ? 'gable' : roofOf(o) < 0.68 ? 'hip' : roofOf(o) < 0.88 ? 'flat' : 'metal');
const houseRise = (R) => Math.min(5, shortSide(R) * 0.36);
export const KINDS = {
  house: {
    draw(out, F, o) {
      const y = top0(F, o), c = tint(pick(wallOf(o) < 0.24 ? BRICKS : HOUSE, hash(o.seed * 5.3))), layer = wallOf(o) < 0.24 ? LAYER.BRICK : LAYER.HOUSE, how = houseRoof(F, o); if (square(F)) turn(F);
      walls(out, F, o.seed, same([{ to: y, layer, color: c, floor: 3 }]));
      if (how === 'flat') { flatRoof(out, F.R, y, tint(pick(FLATS, hash(o.seed * 3.9)))); return; }
      const roof = tint(pick(how === 'metal' ? METAL : ROOFS, hash(o.seed * 4.1))); out.use(how === 'metal' ? LAYER.RIB : LAYER.TILE, { gloss: how === 'metal' ? 120 : 70 });
      if (how === 'hip') hip(out, F.R, y, houseRise(F.R), 0.9, roof); else gable(out, F.R, y, houseRise(F.R), 0.9, roof, c, layer === LAYER.BRICK ? LAYER.BRICK : LAYER.PLAIN);
    },
    adorn(out, F, o) {
      const y = top0(F, o), how = houseRoof(F, o); if (square(F)) turn(F); const R = F.R, s = hash(o.seed * 11.7), white = tint('#ffffff'), c = centre(R), ax = axis(R), S = square(F) ? shortSide(R) : 8, L = square(F) ? Math.hypot(R[1][0] - R[0][0], R[1][1] - R[0][1]) : 8;
      if (how === 'flat') {
        out.use(LAYER.PLAIN); parapet(out, R, y, 0.8, 0.45, tint(pick(HOUSE, hash(o.seed * 5.3))), white);
        for (const p of inward(R, 3.4, 3, 1, 0.8)) { box(out, p.x, p.z, p.ax, 3.2, 2.8, y, y + 2.4, tint('#f3eee2'), { top: tint('#c9d0d0') }); if (s < 0.6) { out.use(LAYER.PLAIN, { gloss: 110 }); drum(out, p.x, p.z, 1.15, 1.15, y + 2.4, y + 4.2, tint(s < 0.35 ? '#4f9be0' : '#f2c14e'), { n: 10 }); } }
      } else {
        const rise = houseRise(R), e = 0.9; trim(out, R, y, rise, e, how === 'hip', tint(how === 'metal' ? '#dfe5e8' : '#fffaf0'));
        out.use(LAYER.BRICK); const at = (u, v) => [c[0] + ax[0] * L * u - ax[1] * S * v, c[1] + ax[1] * L * u + ax[0] * S * v], q = at(0.22, 0.2);
        if (s < 0.45) { box(out, q[0], q[1], ax, 1.1, 1.1, y + rise * 0.35, y + rise + 1.3, tint('#c98a6c')); out.use(LAYER.PLAIN); box(out, q[0], q[1], ax, 1.5, 1.5, y + rise + 1.3, y + rise + 1.6, white); }
        else if (s < 0.72 && how !== 'hip') panels(out, R, y, rise, e, hash(o.seed * 6.7) < 0.5 ? 2 : 3);
      }
      porch(out, F, o, y);
    },
  },
  villa: {
    draw(out, F, o) { const y = top0(F, o), brick = wallOf(o) < 0.62, c = tint(pick(brick ? BRICKS : HOUSE, hash(o.seed * 5.3))); walls(out, F, o.seed, same([{ to: y, layer: brick ? LAYER.BRICK : LAYER.HOUSE, color: c, floor: 3.1 }])); flatRoof(out, F.R, y, tint(pick(FLATS, hash(o.seed * 3.9)))); },
    adorn(out, F, o) { const y = top0(F, o); out.use(LAYER.PLAIN); parapet(out, F.R, y, 1, 0.5, tint('#e9e2d4'), tint('#ffffff')); rooftop(out, F, o, y, 2); porch(out, F, o, y); },
  },
  shop: {
    draw(out, F, o) {
      const y = top0(F, o), w = wallOf(o), g = Math.min(4, o.h), layer = o.h < 5.5 ? 0 : w < 0.3 ? LAYER.BRICK : w < 0.55 ? LAYER.GLASS : w < 0.8 ? LAYER.HOUSE : LAYER.STONE, c = tint(pick(layer === LAYER.BRICK ? BRICKS : SHOPS, hash(o.seed * 5.3))), sign = (i) => tint(pick(SIGNS, hash(o.seed * 3.7 + i * 1.9)));
      const back = Math.floor(hash(o.seed) * F.R.length);
      walls(out, F, o.seed, (len, nx, nz, i) => (len < 5 || i === back && F.R.length > 3 ? [{ to: y, layer: layer || LAYER.PLAIN, color: c, floor: 3.3 }] : [{ to: F.lo + g, layer: LAYER.SHOP, color: sign(i), whole: true }, { to: y, layer: layer || LAYER.PLAIN, color: c, floor: 3.3, v: 0.25 }]));
      flatRoof(out, F.R, y, tint(pick(FLATS, roofOf(o))));
    },
    adorn(out, F, o) {
      const y = top0(F, o), { R } = F; out.use(LAYER.PLAIN); parapet(out, R, y, 1.1, 0.5, tint(pick(SHOPS, hash(o.seed * 5.3))), tint('#ffffff')); rooftop(out, F, o, y, 3);
      const back = Math.floor(hash(o.seed) * R.length);
      each(R, (a, b, len, nx, nz, i) => {
        if (len < 5 || i === back && R.length > 3) return; const ax = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], g = F.lo + Math.min(4, o.h), n = Math.max(1, Math.round(len / 9)), sign = pick(SIGNS, hash(o.seed * 3.7 + i * 1.9));
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, r = hash(o.seed * 1.3 + i * 5 + k * 7), w = Math.min(len / n * 0.82, 7);
          if (r < 0.62) awning(out, x, z, ax, [nx, nz], w, g - 0.95, tint(r < 0.3 ? sign : pick(SIGNS, r * 1.6)));
          else { out.use(LAYER.SIGN, { gloss: 90, glow: 190 }); plate(out, x + nx * 0.35, g - 0.05, z + nz * 0.35, [nx, nz], 2.6, 2.6, Math.floor(r * 97) % 16, tint(pick(SIGNS, r * 5.1)), LAYER.SIGN); }
          if (o.h > 7 && hash(o.seed + k * 3 + i) < 0.55) blade(out, a[0] + (b[0] - a[0]) * (k + 0.06) / n, a[1] + (b[1] - a[1]) * (k + 0.06) / n, ax, [nx, nz], g + 0.5, Math.min(y - 0.6, g + 6.5), Math.floor(r * 53) % 16, tint(pick(SIGNS, r * 3.3)));
        }
      });
    },
  },
  office: {
    draw(out, F, o) {
      const y = top0(F, o), glass = wallOf(o) < 0.6, c = tint(pick(OFFICE, hash(o.seed * 5.3))), g = F.lo + 4.6;
      walls(out, F, o.seed, (len, nx, nz, i) => [{ to: Math.min(g, y), layer: len > 6 ? LAYER.SHOP : LAYER.PLAIN, color: tint('#7d8b96'), whole: true }, { to: y - (glass ? 0 : 1.6), layer: glass && (len > 12 || i % 2) ? LAYER.GLASS : LAYER.STONE, color: c, floor: 3.7 }, ...(glass ? [] : [{ to: y, layer: LAYER.PLAIN, color: tint(pick(SIGNS, 0.13 + 0.25 * hash(o.seed * 4.4))) }])]);
      flatRoof(out, F.R, y, tint('#9aa2a5')); if (y - F.lo > 16) crown(out, F, y, c, 3.4);
    },
    adorn(out, F, o) { const y = top0(F, o); out.use(LAYER.PLAIN); parapet(out, F.R, y, 1.3, 0.6, tint('#eef1f2'), tint('#ffffff')); rooftop(out, F, o, y, 5, y - F.lo > 16 ? 4 : 0); canopy(out, F, 4.2, 2.6, tint('#eef2f4')); },
  },
  public: {
    draw(out, F, o) {
      const y = top0(F, o), c = tint(pick(PUBLIC, hash(o.seed * 5.3))), long = Math.max(...sides(F.R));
      walls(out, F, o.seed, (len) => [{ to: Math.min(F.lo + 4.4, y), layer: len > 9 ? LAYER.SHOP : LAYER.STONE, color: tint('#c9c0ae'), whole: len > 9 }, { to: y - 1.2, layer: len > long * 0.7 && o.seed % 3 < 2 ? LAYER.GLASS : LAYER.STONE, color: c, floor: 3.7 }, { to: y, layer: LAYER.PLAIN, color: tint('#ffffff') }]);
      flatRoof(out, F.R, y, tint('#a9aaa2')); if (y - F.lo > 16) crown(out, F, y, tint('#f5f1e6'), 3);
    },
    adorn(out, F, o) { const y = top0(F, o); out.use(LAYER.PLAIN); parapet(out, F.R, y, 1.1, 0.7, tint('#fbf9f3'), tint('#ffffff')); rooftop(out, F, o, y, 4, y - F.lo > 16 ? 4 : 0); canopy(out, F, 4.4, 4, tint('#ffffff'), true); },
  },
  school: {
    draw(out, F, o) { const y = top0(F, o), c = tint(pick(SCHOOL, hash(Math.floor(F.R[0][0] / 300) + Math.floor(F.R[0][1] / 300) * 7.7))); walls(out, F, o.seed, (len) => [{ to: y - 0.9, layer: len > 9 ? LAYER.SCHOOL : LAYER.BRICK, color: len > 9 ? c : tint('#d59a78'), floor: 3.4 }, { to: y, layer: LAYER.PLAIN, color: tint('#ffffff') }]); flatRoof(out, F.R, y, tint('#62ab86')); },
    adorn(out, F, o) {
      const y = top0(F, o); out.use(LAYER.PLAIN); parapet(out, F.R, y, 1, 0.55, tint('#fffdf6'), tint('#ffffff')); solar(out, F, y, 4); canopy(out, F, 3.6, 4.5, tint('#ffffff'), true);
      const f = front(F.R); if (f.len > 24) { out.use(LAYER.PLAIN); box(out, f.x - f.n[0] * 1.2, f.z - f.n[1] * 1.2, f.ax, 6.4, 2.8, y - 0.5, y + 4.6, tint('#fffaf0'), { top: tint('#d9694a') }); out.use(LAYER.PLAIN, { glow: 60 }); plate(out, f.x + f.n[0] * 0.3, y + 0.7, f.z + f.n[1] * 0.3, f.n, 3.4, 3.4, MISC.CLOCK, tint('#fffaf0')); out.use(LAYER.PLAIN); }
    },
  },
  apt: {
    draw(out, F, o) {
      const y = top0(F, o), [w, band, foot] = estate(F), W = tint(w), B = tint(band), H = y - F.lo, g = F.lo + 3.6, cap = y - Math.min(6.4, H * 0.18);
      walls(out, F, o.seed, (len, nx, nz) => {
        if (len < 9) return [{ to: g, layer: LAYER.PLAIN, color: tint(foot) }, { to: cap, layer: LAYER.PLAIN, color: len < 5 ? shade(W, 0.93) : W }, { to: y, layer: LAYER.PLAIN, color: B }];
        if (len < 14.5) return [{ to: g, layer: LAYER.PLAIN, color: tint(foot) }, { to: cap, layer: LAYER.APTSIDE, color: W, floor: 2.9 }, { to: y, layer: LAYER.PLAIN, color: B }];
        return [{ to: g, layer: LAYER.APTBACK, color: tint(foot), floor: 3.6 }, { to: y, layer: nz > -0.3 ? LAYER.APT : LAYER.APTBACK, color: W, floor: 2.9, v: 0.25 }];
      });
      flatRoof(out, F.R, y, tint('#959ea1')); out.use(LAYER.PLAIN);
      for (const p of inward(F.R, 7, 5, 6, 0.6)) { box(out, p.x, p.z, p.ax, 6.6, 4.8, y, y + 4.4, W, { top: tint('#dfe3e3') }); box(out, p.x, p.z, p.ax, 7.4, 5.6, y + 4.4, y + 4.9, B, { top: B }); }
    },
    adorn(out, F, o) {
      const y = top0(F, o), [w, band] = estate(F); out.use(LAYER.PLAIN); parapet(out, F.R, y, 1.2, 0.5, tint(w), tint(band));
      each(F.R, (a, b, len, nx, nz) => {
        const ax = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], at = (t, d) => [a[0] + (b[0] - a[0]) * t + nx * d, a[1] + (b[1] - a[1]) * t + nz * d];
        if (len >= 14.5 && nz <= -0.3 || len >= 14.5 && F.R.length === 4) for (let k = 0, n = Math.max(1, Math.round(len / 22)); k < n && nz <= 0.3; k++) { const q = at((k + 0.5) / n, 1.4); out.use(LAYER.PLAIN); box(out, q[0], q[1], ax, 5, 2.8, F.lo - 1, F.lo + 3.2, tint('#ffffff'), { top: tint(band) }); out.use(LAYER.GLASS); const p = at((k + 0.5) / n, 2.85); wall(out, [p[0] - ax[0] * 1.6, p[1] - ax[1] * 1.6], [p[0] + ax[0] * 1.6, p[1] + ax[1] * 1.6], F.lo, F.lo + 2.6, tint('#ffffff'), 0, 0.5, 0.75, 1); }
        // the number the map gives it, high on its narrow ends
        if (len >= 9 && len < 20 && /^\d{2,4}$/.test(o.name)) { const s = Math.min(3.2, len / (o.name.length + 1)); [...o.name].forEach((d, k) => { const q = at(0.5, 0.12), off = (k - (o.name.length - 1) / 2) * s * 0.8; out.use(LAYER.PLAIN); plate(out, q[0] + ax[0] * off, y - 6 - s, q[1] + ax[1] * off, [nx, nz], s, s, +d, tint(w)); }); }
      });
    },
  },
  dorm: {
    draw(out, F, o) { const y = top0(F, o), c = tint('#d59a78'); walls(out, F, o.seed, same([{ to: y - 1, layer: LAYER.BRICK, color: c, floor: 3.2 }, { to: y, layer: LAYER.PLAIN, color: tint('#ffffff') }])); flatRoof(out, F.R, y, tint('#9aa2a5')); crown(out, F, y, c, 3); },
    adorn(out, F, o) { const y = top0(F, o); out.use(LAYER.PLAIN); parapet(out, F.R, y, 1, 0.5, tint('#f7f2e8'), tint('#ffffff')); rooftop(out, F, o, y, 3, 4); canopy(out, F, 3.6, 3, tint('#ffffff')); },
  },
  factory: {
    draw(out, F, o) {
      const y = top0(F, o), c = tint(pick(FACTORY, wallOf(o))), m = tint(pick(METAL, roofOf(o))), q = square(F) && shortSide(F.R) < 70; if (square(F)) turn(F);
      walls(out, F, o.seed, same([{ to: y, layer: LAYER.PANEL, color: c, whole: true }])); out.use(LAYER.RIB, { gloss: 120 });
      if (q) gable(out, F.R, y, shortSide(F.R) * 0.11, 0.8, m, c, LAYER.PANEL); else lid(out, F.R, y, m);
    },
    adorn(out, F, o) {
      const y = top0(F, o); if (square(F)) turn(F); const R = F.R, q = square(F) && shortSide(R) < 70, white = tint('#f4f7f8');
      if (q) { const S = shortSide(R), rise = S * 0.11, L = Math.hypot(R[1][0] - R[0][0], R[1][1] - R[0][1]), c = centre(R), ax = axis(R); trim(out, R, y, rise, 0.8, false, white); out.use(LAYER.PLAIN); for (let k = 0, n = Math.max(1, Math.round(L / 14)); k < n; k++) { const u = ((k + 0.5) / n - 0.5) * L; drum(out, c[0] + ax[0] * u, c[1] + ax[1] * u, 0.9, 0.9, y + rise - 0.3, y + rise + 1, tint('#dfe6ea'), { n: 8 }); drum(out, c[0] + ax[0] * u, c[1] + ax[1] * u, 1.4, 0.3, y + rise + 1, y + rise + 1.8, tint('#c3ced4'), { n: 8 }); } }
      else { out.use(LAYER.PLAIN); parapet(out, R, y, 0.7, 0.5, white); rooftop(out, F, o, y, 4); }
      each(R, (a, b, len, nx, nz) => { if (len < 16) return; const ax = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n = Math.max(1, Math.round(len / 30)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, h = Math.min(5, o.h * 0.6); if (hash(o.seed + k * 2.1 + len) > 0.7) continue; out.use(LAYER.PLAIN); plate(out, x + nx * 0.12, F.lo, z + nz * 0.12, [nx, nz], 5, h, MISC.SHUTTER, tint('#ffffff')); box(out, x + nx * 1.2, z + nz * 1.2, ax, 6.2, 2.4, F.lo + h + 0.2, F.lo + h + 0.6, tint(pick(METAL, roofOf(o)))); } });
    },
  },
  barn: {
    draw(out, F, o) {
      const y = top0(F, o), c = tint(pick(BARNS, wallOf(o))), m = tint(pick(METAL, roofOf(o))), q = square(F) && shortSide(F.R) < 60; if (square(F)) turn(F);
      walls(out, F, o.seed, same([{ to: y, layer: LAYER.BARN, color: c, whole: true }])); out.use(LAYER.RIB, { gloss: 110 });
      if (q) gable(out, F.R, y, shortSide(F.R) * 0.2, 1, m, c, LAYER.RIB); else lid(out, F.R, y, m);
    },
    adorn(out, F, o) {
      const y = top0(F, o); if (square(F)) turn(F); const R = F.R; if (!square(F) || shortSide(R) >= 60) { out.use(LAYER.PLAIN); parapet(out, R, y, 0.6, 0.5, tint('#e3e8e7')); return; }
      const S = shortSide(R), rise = S * 0.2, L = Math.hypot(R[1][0] - R[0][0], R[1][1] - R[0][1]), c = centre(R), ax = axis(R), m = tint(pick(METAL, roofOf(o))); trim(out, R, y, rise, 1, false, tint('#e9eeed'));
      out.use(LAYER.PLAIN); box(out, c[0], c[1], ax, L * 0.78, 1.6, y + rise - 0.4, y + rise + 0.7, tint('#5a5f60')); out.use(LAYER.RIB, { gloss: 110 }); box(out, c[0], c[1], ax, L * 0.8, 2.6, y + rise + 0.7, y + rise + 0.95, m);
      if (L > 18) { const e = L / 2 + 2.4, n = 1 + (hash(o.seed * 8.3) < 0.4), k = hash(o.seed * 9.1) < 0.5 ? 1 : -1; for (let i = 0; i < n; i++) silo(out, c[0] + ax[0] * e * k - ax[1] * (S * 0.28 - i * 3.6), c[1] + ax[1] * e * k + ax[0] * (S * 0.28 - i * 3.6), F.lo, Math.max(5.5, o.h * 1.05)); }
    },
  },
  greenhouse: {
    draw(out, F, o) { const y = top0(F, o); if (square(F)) turn(F); if (!square(F)) { walls(out, F, o.seed, same([{ to: y, layer: LAYER.FILM, color: tint('#ffffff'), whole: true }])); out.use(LAYER.FILM, { gloss: 150 }); lid(out, F.R, y, tint('#ffffff')); return; } out.use(LAYER.FILM, { gloss: 160 }); tunnel(out, F.R, F.lo - FOOT, o.h, tint(roofOf(o) < 0.5 ? '#f3fbf7' : '#e2efe9')); },
    adorn(out, F, o) { if (!square(F)) return; turn(F); const R = F.R, S = shortSide(R), m = [(R[0][0] + R[3][0]) / 2, (R[0][1] + R[3][1]) / 2], ax = axis(R); out.use(LAYER.PLAIN); box(out, m[0] - ax[0] * 0.05, m[1] - ax[1] * 0.05, [-ax[1], ax[0]], Math.min(2.4, S * 0.4), 0.3, F.lo - 0.5, F.lo + 2.4, tint('#9db7c2')); },
  },
  hanok: {
    draw(out, F, o) {
      const four = square(F); if (four) turn(F); const y = top0(F, o) - 0.6; walls(out, F, o.seed, same([{ to: y, layer: LAYER.HANOK, color: tint('#ffffff'), whole: true }]));
      if (four) { out.use(LAYER.DANCHEONG); const R = inset(F.R, -0.35); parapet(out, R, y - 0.2, 0.7, 0.4, tint('#ffffff')); out.use(LAYER.TILE, { gloss: 60 }); hanokRoof(out, F.R, y + 0.3, Math.min(7, Math.max(3.2, shortSide(F.R) * 0.42)), 1.9, tint('#7f8894'), tint('#f4f1ea')); }
      else { out.use(LAYER.TILE, { gloss: 60 }); const S = inset(F.R, -0.9); lid(out, S || F.R, y + 0.4, tint('#7f8894')); out.use(LAYER.PLAIN); if (S) each(S, (a, b, len) => wall(out, a, b, y - 0.2, y + 0.4, tint('#59626d'), 0, len / 8, 0, 0.1)); }
    },
    adorn(out, F) { const c = centre(F.R), ax = axis(F.R); out.use(LAYER.RAMPART); const g = F.lo + 0.7, S = square(F) ? shortSide(F.R) : 8, L = Math.max(...sides(F.R)); if (square(F)) box(out, c[0], c[1], ax, L + 2.4, S + 2.4, F.lo - 1.5, g, tint('#cfc8ba')); },
  },
  church: {
    draw(out, F, o) {
      if (square(F)) turn(F); const brick = wallOf(o) < 0.6, y = top0(F, o), c = tint(brick ? '#c97c5c' : '#f7f4ec'), q = square(F) && shortSide(F.R) < 40, layer = brick ? LAYER.BRICK : LAYER.STONE; walls(out, F, o.seed, same([{ to: y, layer, color: c, floor: 4.2 }]));
      if (q) { out.use(LAYER.TILE, { gloss: 70 }); gable(out, F.R, y, shortSide(F.R) * 0.42, 0.9, tint('#8a4f43'), c, layer); } else flatRoof(out, F.R, y, tint('#959ea1'));
      const R = F.R, ax = axis(R), f = front(R), w = Math.min(7, Math.max(4.6, f.len * 0.3)), a = q ? [(R[0][0] + R[3][0]) / 2 + ax[0] * w * 0.45, (R[0][1] + R[3][1]) / 2 + ax[1] * w * 0.45] : [f.x - f.n[0] * w * 0.6, f.z - f.n[1] * w * 0.6], up = y + Math.max(9, o.h * 0.9);
      out.use(layer); box(out, a[0], a[1], ax, w, w, F.lo - FOOT, up, c, { top: tint('#ffffff') }); out.use(LAYER.PLAIN); box(out, a[0], a[1], ax, w + 0.8, w + 0.8, up, up + 0.7, tint('#ffffff'));
      out.use(LAYER.TILE, { gloss: 70 }); pyramid(out, a[0], a[1], ax, w + 0.2, w + 0.2, up + 0.7, up + 0.7 + w * 1.9, tint('#7d4a40'));
      const t = up + w * 1.9; out.use(LAYER.PLAIN, { glow: 255 }); box(out, a[0], a[1], ax, 0.55, 0.55, t, t + 5, tint('#fff1ee')); box(out, a[0], a[1], ax, 3, 0.55, t + 3, t + 3.6, tint('#fff1ee'));
    },
    adorn(out, F, o) { const y = top0(F, o); if (square(F)) turn(F); if (square(F) && shortSide(F.R) < 40) trim(out, F.R, y, shortSide(F.R) * 0.42, 0.9, false, tint('#ffffff')); else { out.use(LAYER.PLAIN); parapet(out, F.R, y, 1, 0.5, tint('#ffffff')); } canopy(out, F, 3.8, 3, tint('#ffffff')); },
  },
  canopy: {
    draw(out, F, o) { const y = top0(F, o); out.use(LAYER.PLAIN, { gloss: 90 }); each(F.R, (a, b, len) => wall(out, a, b, y - 1.1, y, tint(pick(SIGNS, roofOf(o))), 0, len / 8, 0, 0.14)); lid(out, F.R, y, tint('#f3f5f5')); },
    adorn(out, F, o) { const y = top0(F, o), I = inset(F.R, 1.4) || F.R; out.use(LAYER.PLAIN); for (const p of I) drum(out, p[0], p[1], 0.35, 0.35, F.lo - 1, y - 1, tint('#e6eaec'), { n: 6, cap: false }); },
  },
  station: {
    draw(out, F, o) {
      if (square(F)) turn(F); const y = top0(F, o), four = square(F) && shortSide(F.R) < 60; walls(out, F, o.seed, (len) => [{ to: y, layer: len > 9 ? LAYER.GLASS : LAYER.STONE, color: tint('#f3efe4'), floor: 4 }]);
      if (four) { out.use(LAYER.TILE, { gloss: 60 }); hanokRoof(out, F.R, y, Math.min(9, shortSide(F.R) * 0.36), 2.4, tint('#7f8894'), tint('#f4f1ea')); } else flatRoof(out, F.R, y, tint('#7c8995'));
    },
    adorn(out, F) { canopy(out, F, 4, 4, tint('#ffffff'), true); },
  },
};
KINDS.shed = KINDS.barn;

// ---------- parts
// the long side first, so that a ridge runs along it; the ground under the corners goes round with them
function turn(F) { const R = longFirst(F.R); if (R !== F.R) { F.R = R; F.g = [F.g[1], F.g[2], F.g[3], F.g[0]]; } }
const sides = (R) => R.map((a, i) => Math.hypot(R[(i + 1) % R.length][0] - a[0], R[(i + 1) % R.length][1] - a[1]));
function each(R, f) { for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len > 0.3) f(a, b, len, (a[1] - b[1]) / len, (b[0] - a[0]) / len, i); } }
/** The side a building shows: the longest that looks more or less south. */
function front(R) { let best = null; each(R, (a, b, len, nx, nz) => { const s = len * (1 + 0.6 * nz); if (!best || s > best.s) best = { s, len, a, b, n: [nx, nz], ax: [(b[0] - a[0]) / len, (b[1] - a[1]) / len], x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 }; }); return best; }
const estate = (F) => ESTATES[Math.floor(hash(Math.floor(F.R[0][0] / 380) * 3.3 + Math.floor(F.R[0][1] / 380) * 9.1) * ESTATES.length)];
// boards along the eaves and the gables: a roof with a thickness
function trim(out, R, top, rise, eave, hipped, color) {
  const S = shortSide(R), L = Math.hypot(R[1][0] - R[0][0], R[1][1] - R[0][1]), ax = [(R[1][0] - R[0][0]) / L, (R[1][1] - R[0][1]) / L], f = [(R[3][0] - R[0][0]) / S, (R[3][1] - R[0][1]) / S], c = centre(R), hl = L / 2 + eave, hs = S / 2 + eave, low = top - rise * eave / (S / 2), T = 0.45;
  const at = (s, t, y) => [c[0] + ax[0] * hl * s + f[0] * hs * t, y, c[1] + ax[1] * hl * s + f[1] * hs * t], q = [[0, 0], [1, 0], [1, 0.1], [0, 0.1]]; out.use(LAYER.PLAIN);
  for (const t of [-1, 1]) out.face([at(-1, t, low - T), at(1, t, low - T), at(1, t, low + 0.04), at(-1, t, low + 0.04)], q, color, [f[0] * t, 0, f[1] * t]);
  for (const s of [-1, 1]) {
    if (hipped) { out.face([at(s, -1, low - T), at(s, 1, low - T), at(s, 1, low + 0.04), at(s, -1, low + 0.04)], q, color, [ax[0] * s, 0, ax[1] * s]); continue; }
    for (const t of [-1, 1]) out.face([at(s, t, low - T), at(s, 0, top + rise - T), at(s, 0, top + rise + 0.04), at(s, t, low + 0.04)], q, color, [ax[0] * s, 0, ax[1] * s]);
  }
  if (!hipped) box(out, c[0], c[1], ax, 2 * hl, 0.6, top + rise - 0.12, top + rise + 0.16, shade(color, 0.92));
}
function panels(out, R, top, rise, eave, n) {   // solar panels on the slope that looks more to the south
  const S = shortSide(R), L = Math.hypot(R[1][0] - R[0][0], R[1][1] - R[0][1]), ax = [(R[1][0] - R[0][0]) / L, (R[1][1] - R[0][1]) / L], f = [(R[3][0] - R[0][0]) / S, (R[3][1] - R[0][1]) / S], c = centre(R), t = f[1] > 0 ? 1 : -1, w = Math.min(3, (L - 2) / n), hs = S / 2;
  const at = (u, q) => [c[0] + ax[0] * u + f[0] * hs * t * (1 - q), top + rise * q + 0.22, c[1] + ax[1] * u + f[1] * hs * t * (1 - q)];
  out.use(LAYER.MISC, { gloss: 200 }); const e = 0.012, x0 = (MISC.SOLAR % 4) / 4 + e, y0 = Math.floor(MISC.SOLAR / 4) / 4 + e, k = 0.25 - 2 * e;
  for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * w - L * 0.12, a = u - w * 0.46, b = u + w * 0.46; out.face([at(a, 0.2), at(b, 0.2), at(b, 0.82), at(a, 0.82)], [[x0, y0], [x0 + k, y0], [x0 + k, y0 + k], [x0, y0 + k]], [255, 255, 255], [f[0] * t, 1, f[1] * t]); }
}
function solar(out, F, y, max) { for (const p of inward(F.R, 9, 3.4, max, 2)) { const f = [-p.ax[1], p.ax[0]], s = f[1] > 0 ? 1 : -1; for (const d of [-1, 0, 1]) { const x = p.x + p.ax[0] * d * 3, z = p.z + p.ax[1] * d * 3, a = (u, v, h) => [x + p.ax[0] * 1.4 * u + f[0] * s * v, y + h, z + p.ax[1] * 1.4 * u + f[1] * s * v]; out.use(LAYER.MISC, { gloss: 200 }); const e = 0.012, x0 = (MISC.SOLAR % 4) / 4 + e, y0 = Math.floor(MISC.SOLAR / 4) / 4 + e, k = 0.25 - 2 * e; out.face([a(-1, 1.5, 0.4), a(1, 1.5, 0.4), a(1, -1.3, 2), a(-1, -1.3, 2)], [[x0, y0], [x0 + k, y0], [x0 + k, y0 + k], [x0, y0 + k]], [255, 255, 255], [f[0] * s, 1, f[1] * s]); out.use(LAYER.PLAIN); out.face([a(-1, -1.35, 0), a(1, -1.35, 0), a(1, -1.35, 2), a(-1, -1.35, 2)], [[0, 0], [0.3, 0], [0.3, 0.2], [0, 0.2]], tint('#cfd6d9'), [-f[0] * s, 0, -f[1] * s]); } } }
// a stair house, coolers and a tank on a flat roof; clear: m kept from the walls (where a crown already stands)
function rooftop(out, F, o, y, units, clear = 0) {
  const R = F.R, s = hash(o.seed * 13.1), grey = tint('#e3e8ea'), area = Math.abs(ringArea(R)); out.use(LAYER.PLAIN);
  if (!clear && area > 90) for (const p of inward(R, 4.2, 3.6, 1, 0.9)) { box(out, p.x, p.z, p.ax, 4, 3.4, y, y + 2.8, tint('#f5f1e6'), { top: tint('#cfd6d6') }); if (s < 0.55) { out.use(LAYER.PLAIN, { gloss: 110 }); drum(out, p.x, p.z, 1.3, 1.3, y + 2.8, y + 5, tint(s < 0.3 ? '#4f9be0' : '#e9edf0'), { n: 10 }); out.use(LAYER.PLAIN); } }
  const I = inset(R, 2.4 + clear); if (!I || area < 120) return;
  const n = Math.min(units, 1 + Math.floor(area / 160)), ax = axis(R);
  for (let k = 0; k < n; k++) { const i = Math.floor(hash(o.seed + k * 5.1) * I.length), a = I[i], b = I[(i + 1) % I.length], t = 0.25 + 0.5 * hash(o.seed * 2 + k * 3.3), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; if (!inRing(x, z, R)) continue; out.use(LAYER.PLAIN); box(out, x, z, ax, 2.4, 1.5, y + 0.3, y + 2.1, grey, { cell: MISC.FAN, cells: 5 }); }
}
function crown(out, F, y, color, h) { const I = inset(F.R, Math.min(5, Math.sqrt(Math.abs(ringArea(F.R))) * 0.2)); if (!I || Math.abs(ringArea(I)) < 20 || Math.abs(ringArea(I)) > 3000) return; out.use(LAYER.PLAIN); each(I, (a, b, len) => { if (len > 5) out.use(LAYER.MISC); wall(out, a, b, y, y + h, color, ...(len > 5 ? [(MISC.LOUVRE % 4) / 4 + 0.01, (MISC.LOUVRE % 4) / 4 + 0.24, 0.51, 0.74] : [0, len / 8, 0, h / 8])); out.use(LAYER.PLAIN); }); lid(out, I, y + h, tint('#dfe3e3')); }
function canopy(out, F, h, d, color, posts = false) {
  const f = front(F.R); if (f.len < 8) return; const w = Math.min(f.len * 0.42, 14), x = f.x + f.n[0] * d / 2, z = f.z + f.n[1] * d / 2; out.use(LAYER.PLAIN);
  box(out, x, z, f.ax, w, d, F.lo + h - 0.55, F.lo + h, color);
  if (posts) for (let k = 0, n = Math.max(2, Math.round(w / 3.6)); k < n; k++) { const u = (k / (n - 1) - 0.5) * (w - 1); drum(out, f.x + f.n[0] * (d - 0.5) + f.ax[0] * u, f.z + f.n[1] * (d - 0.5) + f.ax[1] * u, 0.34, 0.34, F.lo - 1, F.lo + h - 0.5, color, { n: 7, cap: false }); }
}
function porch(out, F, o, y) { const f = front(F.R); if (f.len < 6) return; const u = (hash(o.seed * 4.7) - 0.5) * f.len * 0.4, x = f.x + f.ax[0] * u, z = f.z + f.ax[1] * u, h = Math.min(2.8, y - F.lo - 0.4); out.use(LAYER.PLAIN); box(out, x + f.n[0] * 0.9, z + f.n[1] * 0.9, f.ax, 3, 1.8, F.lo + h, F.lo + h + 0.3, tint(pick(SIGNS, hash(o.seed * 6.1))), { tilt: 0 }); box(out, x + f.n[0] * 0.8, z + f.n[1] * 0.8, f.ax, 2.6, 1.6, F.lo - 1, F.lo + 0.35, tint('#d3ccbd')); for (const s of [-1, 1]) drum(out, x + f.n[0] * 1.6 + f.ax[0] * s * 1.3, z + f.n[1] * 1.6 + f.ax[1] * s * 1.3, 0.12, 0.12, F.lo, F.lo + h, tint('#ffffff'), { n: 5, cap: false }); }
function awning(out, x, z, ax, n, w, y, color) {
  const d = 1.9, a = (s, k, h) => [x + ax[0] * w / 2 * s + n[0] * d * k, y + h, z + ax[1] * w / 2 * s + n[1] * d * k], c0 = (MISC.STRIPES % 4) / 4 + 0.012, v0 = Math.floor(MISC.STRIPES / 4) / 4 + 0.012, uv = [[c0, v0], [c0 + 0.226, v0], [c0 + 0.226, v0 + 0.226], [c0, v0 + 0.226]];
  out.use(LAYER.MISC); out.face([a(-1, 1, -0.75), a(1, 1, -0.75), a(1, 0.06, 0.25), a(-1, 0.06, 0.25)], uv, color, [n[0], 1.4, n[1]]); out.face([a(-1, 1, -1.15), a(1, 1, -1.15), a(1, 1, -0.75), a(-1, 1, -0.75)], uv, color, [n[0], 0, n[1]]);
}
function blade(out, x, z, ax, n, y0, y1, cell, color) {   // an upright sign that stands out from the wall
  const cx = x + n[0] * 0.9, cz = z + n[1] * 0.9, s = 1.5, m = Math.max(1, Math.floor((y1 - y0) / s)); out.use(LAYER.PLAIN, { glow: 90 }); box(out, cx, cz, n, 1.6, 0.4, y0, y0 + m * s, color);
  out.use(LAYER.SIGN, { glow: 190 }); for (let k = 0; k < m; k++) for (const t of [-1, 1]) plate(out, cx + ax[0] * 0.23 * t, y0 + k * s + 0.05, cz + ax[1] * 0.23 * t, [ax[0] * t, ax[1] * t], 1.4, 1.4, (cell + k * 5) % 16, color, LAYER.SIGN); out.use(LAYER.PLAIN);
}
function silo(out, x, z, y, h) { const c = tint('#f7f9f8'); out.use(LAYER.PLAIN, { gloss: 120 }); drum(out, x, z, 0.4, 1.5, y + 1.2, y + 2.8, c, { n: 9, cap: false }); drum(out, x, z, 1.5, 1.5, y + 2.8, y + h, c, { n: 9, cap: false }); drum(out, x, z, 1.5, 0.35, y + h, y + h + 1.1, c, { n: 9 }); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; box(out, x + Math.cos(a) * 1.3, z + Math.sin(a) * 1.3, [1, 0], 0.22, 0.22, y - 0.6, y + 2.9, tint('#aab4b8')); } }

const seeded = (out, o) => { out.seed = Math.floor(hash(o.seed * 1.61 + 0.7) * 256) & 255; };
/** The building itself. o: {ring, kind, h, seed, name}. */
export function draw(out, field, o) { const F = footing(field, o.ring); if (!F) return; seeded(out, o); (KINDS[o.kind] || KINDS.house).draw(out, F, o); }
/** What is seen of it from near by. */
export function adorn(out, field, o) { const F = footing(field, o.ring); if (!F) return; seeded(out, o); (KINDS[o.kind] || KINDS.house).adorn(out, F, o); }
