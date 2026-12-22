// What a player looks like on the wire, inside the fields the shared database already takes: x, z, y in tens of metres to
// one decimal (1 m), f the facing to a tenth of a radian with the vehicle in its second decimal, c the character.
import { MODES as TRAVEL } from '../game/session.js';
import { CHARACTERS as KINDS } from '#game/wardrobe.js';

const TAU = Math.PI * 2, tenth = (v) => Math.round(v) / 10;
const VEHICLES = [...TRAVEL, 'boat'];   // walk 0 .. plane 5, boat 6

export function encodeAt({ x, y, h, facing, heading, mode }) {
  const a = Number.isFinite(facing) && (mode === 'walk' || mode === 'bike') ? facing : heading || 0;
  const turn = Math.round((((a % TAU) + TAU) % TAU) * 10) % 63, ride = Math.max(0, VEHICLES.indexOf(mode));
  return { x: tenth(x), z: tenth(y), y: tenth(h || 0), f: (turn * 10 + ride) / 100 };
}
export function decodeAt(r) {
  const f = Math.max(0, Math.round((+r.f || 0) * 100));
  return { x: +r.x * 10, y: +r.z * 10, h: (+r.y || 0) * 10, facing: Math.floor(f / 10) / 10, mode: VEHICLES[f % 10] || 'walk' };
}

// ---- the thirty characters: three explorers in ten colours of clothes each. 0: as drawn
export const CHARACTERS = Object.entries(KINDS).map(([id, k]) => [id, k.name]);
export const COLORS = [
  [null, '처음 옷'], [0xe2574c, '빨강'], [0xf0892e, '주황'], [0xf2c230, '노랑'], [0x4fae5a, '초록'],
  [0x3fb8b0, '청록'], [0x4b8fe0, '파랑'], [0x7a62d6, '보라'], [0xe57ab0, '분홍'], [0x5b6472, '회색'],
];
export const characterOf = (c) => { const n = Math.max(0, Math.min(29, Math.floor(+c) || 0)); return { kind: CHARACTERS[Math.floor(n / 10)][0], color: n % 10, n }; };
export const flagColor = (c) => COLORS[characterOf(c).color][0] ?? [0x6a9a45, 0x2f7567, 0x3c9aa0][Math.floor(characterOf(c).n / 10)];
