// What a class does, made from the room code so that every device lays out the same thing: the missions, the treasure
// clues, where the chests and boxes stand. Pure: no DOM, no three.js.
import { AREAS } from './options.js';

export const GROUPS = { n: '자연', h: '옛 건물·유적', l: '살아가는 모습' };
export const HUNT = 5;
const FIRST = { n: '산·강·바다·공원 같은 자연', h: '옛 건물이나 유적·박물관', l: '시장·역·학교처럼 사람들이 살아가는 모습' };

/** A random stream from a text (the same text: the same numbers), as 충남 디오라마's. */
export function seeded(text) {
  let s = 0;
  for (const ch of String(text)) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
export function shuffle(list, rnd = Math.random) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

export const areaOf = (p) => String(p.area || '').replace('홍성군 ', '');
/** The place to meet beside in 읍·면 `area`: its office. */
export const officeOf = (places, area) => places.find((p) => areaOf(p) === area && p.name.includes('행정복지센터')) || places.find((p) => areaOf(p) === area) || places[0];
/** Where a class sets out: beside the office of its first 읍·면; for the whole county each explorer in 홍성읍 or in 내포 (충남도서관), by chance. */
export const startsOf = (places, regs) => [officeOf(places, regs[0]), regs.length >= AREAS.length && places.find((p) => p.id === 'library')].filter(Boolean);
export const groupOf = (p) => (p.type === 'heritage' ? 'h' : p.type === 'nature' && p.category !== '체험마을' ? 'n' : 'l');
/** The places a class visits: those of the chosen 읍·면. Each keeps its number in the full list (`index`), which names it to the others. */
export const playPlaces = (mapped, regs) => mapped.map((p, index) => ({ ...p, index })).filter((p) => p.area?.startsWith('홍성군 ') && regs.includes(areaOf(p)));

/**
 * A spot some steps (70 to 130 m) from `point`, further out when there is only water and houses about. stand(p): the ground
 * nearest to p, or null; free(q): nobody stands there.
 */
export function spotBeside(point, stand, free = () => true, random = Math.random) {
  let taken = null;
  for (let i = 0; i < 40; i++) {
    const a = random() * Math.PI * 2, r = 70 + random() * (60 + i * 6), q = stand([point[0] + Math.sin(a) * r, point[1] - Math.cos(a) * r]);
    if (!q || Math.hypot(q[0] - point[0], q[1] - point[1]) > 380) continue;
    if (free(q)) return q;
    taken ||= q;
  }
  return taken || point;
}

// ---- treasure hunt
export const plain = (html) => String(html).replace(/<(br|small|\/small|p|\/p)\b[^>]*>/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const COMMON = new Set(['홍성', '홍성군', '이야기', '내포', '장군', '선생', ...['홍성', '홍북', '광천', '금마', '홍동', '장곡', '은하', '결성', '서부', '갈산', '구항'].flatMap((a) => [a, a + '읍', a + '면'])]);
/** The place's own description with its name covered: '○○'. */
export function clueOf(p) {
  const words = [p.name, p.short, ...String(p.name).split(/[\s·()]+/)].filter((w) => w && w.length >= 2 && !COMMON.has(w)).sort((a, b) => b.length - a.length);
  let s = plain(p.pages?.[0] || p.blurb || '');
  for (const w of words) s = s.split(w).join('○○');
  s = s.replace(/^○○의 이야기\s*/, '').replace(/^(여기는|이곳은) ○○이?야\.\s*/, '').replace(/^(○○[은는] )?홍성군 \S+에서 (만날 수 있어|만나는 이야기야)\.\s*/, '')
    .replace(/\s*설립일은 학교가 세워진 날짜야\..*$/, '').replace(/\s*(사진|이 표지)[은는].*$/, '');
  return s.trim();
}
const DIRS = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
export function hintOf(p, at, whole) {
  const dx = p.point[0] - at.x, dy = p.point[1] - at.y, d = Math.hypot(dx, dy), a = (Math.atan2(dx, -dy) * 180) / Math.PI;
  const how = d < 600 ? '아주 가까워요' : d < 3000 ? '조금 가면 돼요' : '멀리 가야 해요';
  return `${whole ? areaOf(p) + '에 있어요. ' : ''}지금 있는 곳에서 ${DIRS[Math.round(((a + 360) % 360) / 45) % 8]}쪽으로 ${how}. 이름은 ${p.name.replace(/\s/g, '').length}글자예요.`;
}
/** The class's treasures (the same for all, spread over the 읍·면), in this explorer's own order: following a friend does not help. */
export function buildHunt(play, { room, area, me, regs }) {
  const seen = new Map();
  for (const p of play) { const c = clueOf(p); seen.set(c, (seen.get(c) || 0) + 1); }
  const pool = shuffle(play.filter((p) => { const c = clueOf(p); return c.length >= 14 && seen.get(c) === 1; }), seeded(room + area));   // a clue two places share would be a guess
  // first the places with a story of their own; schools (told by their years) and everyday places only when those run out
  const dull = (p) => (p.type === 'daily' || ['관공서', '우체국'].includes(p.category) ? 2 : /학교$/.test(p.category) ? 1 : 0);
  pool.sort((a, b) => dull(a) - dull(b));
  const n = Math.min(HUNT, pool.length), per = Math.ceil(n / Math.max(1, regs.length)), count = {}, hunt = [];
  for (const p of pool) { const a = areaOf(p); if (hunt.length < n && (count[a] || 0) < per) { count[a] = (count[a] || 0) + 1; hunt.push(p); } }
  for (const p of pool) if (hunt.length < n && !hunt.includes(p)) hunt.push(p);
  return shuffle(hunt, seeded(room + me));
}

// ---- missions: {text, need, fits(place), areas: count 읍·면 instead of places}
export function buildMissions(play, { regs, area }) {
  const size = (k) => play.filter((p) => groupOf(p) === k).length, out = [], six = Math.min(6, play.length);
  if (six) out.push({ text: `${area}에서 도장 ${six}개 모으기`, need: six, fits: () => true });
  const spread = Math.min(4, new Set(play.map(areaOf)).size);
  if (regs.length > 1 && spread > 1) out.push({ text: regs.length <= 4 ? `고른 읍·면 ${spread}곳 모두에서 도장 받기` : `서로 다른 읍·면 ${spread}곳에서 도장 받기`, need: spread, areas: true, fits: () => true });
  for (const k of ['h', 'n', 'l']) { const need = Math.min(2, size(k)); if (need) out.push({ text: `${FIRST[k]} ${need}곳 찾아가기`, need, fits: (p) => groupOf(p) === k }); }
  return out;
}
export function progressOf(m, places) { const a = places.filter(m.fits); return Math.min(m.need, m.areas ? new Set(a.map(areaOf)).size : a.length); }

// ---- where things lie: near the places, on land, out of the buildings, apart from one another
/**
 * scatter(play, n, {rnd, stand, inside, near, far, apart, taken}) -> up to n spots [x, y]. stand(point) -> a point one can
 * stand on, or null; inside(point): in the area being played; near..far: metres from a place; taken: spots to keep off.
 */
export function scatter(play, n, { rnd, stand, inside = () => true, near = 90, far = 700, apart = 60, taken = [] }) {
  const out = [], C = 200, grid = new Map(), key = (x, y) => Math.floor(x / C) + ':' + Math.floor(y / C);
  const put = (p) => { const k = key(p[0], p[1]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); };
  const clear = (p, r) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of grid.get(key(p[0] + i * C, p[1] + j * C)) || []) if (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.max(r, q[2] || 0)) return false;
    return true;
  };
  for (const p of play) put([p.point[0], p.point[1], near]);
  for (const p of taken) put(p);
  if (!play.length) return out;
  for (let tries = n * 14; tries > 0 && out.length < n; tries--) {
    const p = play[Math.floor(rnd() * play.length)], a = rnd() * Math.PI * 2, r = near + Math.sqrt(rnd()) * (far - near);
    const q = stand([p.point[0] + Math.sin(a) * r, p.point[1] - Math.cos(a) * r]);
    if (!q || !clear(q, apart) || !inside(q)) continue;
    put(q); out.push(q);
  }
  return out;
}
export const amounts = (places, regs) => ({ chests: Math.max(8, Math.min(33, Math.round(places / 6))), boxes: Math.max(50, Math.min(240, Math.round(places * 1.4))), picks: Math.max(90, Math.min(420, places * 2)), regs: regs.length });

// ---- 홍성 특산물 on the ground: only what the game's own places tell of (광천김, 토굴새우젓, 홍성한우, 대하, 새조개, 홍동 쌀)
export const SPECIALS = { 광천읍: [['광천김', 0x1f5a48], ['토굴 새우젓', 0xe9a58c]], 서부면: [['남당항 대하', 0xf08a4b], ['남당항 새조개', 0xc98f5a]], 홍동면: [['친환경 쌀', 0xf3ead0]], 홍성읍: [['홍성 한우', 0xb5653a]] };
const ALL = Object.values(SPECIALS).flat();
export const specialOf = (area, r) => { const list = SPECIALS[area] || ALL; return list[Math.floor(r * list.length) % list.length]; };
