// 돌발 미션: once in ten minutes something is worth more for a while, for the whole class at once. Every device works the
// missions out for itself from the room code and the room's start, so nothing about them is sent. Every other one calls
// everybody to a place (whoever gets there in time earns more for a while); between them the other kinds the game has
// room for take turns. Pure: no DOM, no three.js.
import { GROUPS, shuffle, seeded, areaOf, groupOf, startsOf } from './plan.js';
import { reachAt } from './rides.js';
import { josa } from '../ui/hud.js';

export const CYCLE = 600, FIRST = 180, RUSH_TIME = 120, TIME = 90;   // s: from one thing that comes unasked to the next, before the first, how long they last
// The class is interrupted once in ten minutes and no more (owner, 2026-12-23): with the 돌발 퀴즈 on too the two take turns.
export const cycleOf = (on) => (on('q') ? CYCLE * 2 : CYCLE);
/** The 돌발 퀴즈 (s of one's own game): {first, every}. */
export const popTimes = (on) => (on('e') ? { first: FIRST + CYCLE, every: CYCLE * 2 } : { first: CYCLE / 2, every: CYCLE });
export const LATE = (mins) => Math.min(300, mins * 20);   // s: so late after the room's start may someone come in, whose vehicles then open later, and still get to the places called
export const BOOST = 3, BOOST_TIME = 90, ARRIVE = 160;   // whoever arrives earns so many times as much for so many s; m from the place that count as there

const dull = (p) => p.type === 'daily' || ['관공서', '우체국'].includes(p.category) || /학교$/.test(p.category) || p.name.length > 14;

/**
 * surprises({room, play, regs, on, has, hunt, mins}) -> (n) => the n-th mission: {n, kind, k (times as much), time (s), text,
 * place? group? area?}. kind: rush (come to `place`) | group | area | one (the next right answer) | flag | goods | chest
 * | folk. on(extra), has(mode): options.js classLink; hunt: the treasures, never named by a mission. A place or 읍·면 it calls to can be reached
 * in time from wherever the class starts with the vehicles open by then (rides.js, a game of `mins` minutes).
 */
export function surprises({ room, play, regs, on, has, hunt = [], mins = 15 }) {
  const rnd = seeded(room + '돌발'), quiz = has('m') || has('t') || has('h'), made = new Map();
  const near = play.filter((p) => p.category !== '섬' && !hunt.includes(p)), known = near.filter((p) => !dull(p));   // nobody is sent over the sea
  const goals = [...shuffle(known.slice(), rnd), ...shuffle(near.filter((p) => !known.includes(p)), rnd)];
  const groups = shuffle(Object.keys(GROUPS).filter((g) => play.filter((p) => groupOf(p) === g).length >= 2), rnd), areas = shuffle(regs.slice(), rnd);
  const kinds = shuffle([quiz && groups.length > 1 && 'group', quiz && areas.length > 1 && 'area', quiz && 'one', (has('z') || on('f')) && 'flag', (on('b') || on('p')) && 'goods', on('c') && on('n') && 'chest', on('v') && 'folk'].filter(Boolean), rnd);
  const goods = [on('b') && '보물 상자', on('p') && '특산물'].filter(Boolean).join('와 ');
  const homes = startsOf(play, regs).map((p) => p.point), calls = [];
  const inReach = (p, n, time) => homes.every((h) => Math.hypot(p.point[0] - h[0], p.point[1] - h[1]) <= reachAt(mins, Math.max(0, FIRST + n * cycleOf(on) - LATE(mins)), time));
  /** The place of the i-th call: each in turn, those too far for now later. Worked out from the first on, so that whoever joins late finds the same. */
  function call(i) {
    while (calls.length <= i) {
      const past = goals.length > 1 ? calls.slice(1 - goals.length) : [], free = goals.filter((p) => !past.includes(p));
      calls.push(free.find((p) => inReach(p, calls.length * (kinds.length ? 2 : 1), RUSH_TIME)) || free[0]);
    }
    return calls[i];
  }
  function make(n) {
    const turn = Math.floor(n / 2), round = Math.floor(turn / Math.max(1, kinds.length));
    if (goals.length && (n % 2 === 0 || !kinds.length)) {
      const place = call(kinds.length ? turn : n);
      return { n, kind: 'rush', k: BOOST, time: RUSH_TIME, place, text: `${place.name}${josa(place.name, 'to')} 오면 얻는 점수 ${BOOST}배` };
    }
    const kind = kinds[turn % kinds.length], of = (k, text, more) => ({ n, kind, k, time: TIME, text, ...more });
    if (kind === 'group') { const group = groups[round % groups.length]; return of(2, `「${GROUPS[group]}」 장소 점수 2배`, { group }); }
    if (kind === 'area') { const list = areas.map((a, i) => areas[(round + i) % areas.length]), area = list.find((a) => play.some((p) => areaOf(p) === a && inReach(p, n, TIME))) || list[0]; return of(2, `${area} 장소 점수 2배`, { area }); }
    if (kind === 'one') return of(3, '다음에 맞히는 장소 퀴즈 하나만 3배');
    if (kind === 'flag') return of(2, '깃발을 꽂거나 뺏으면 깃발 점수 2배');
    if (kind === 'goods') return of(3, `${goods} 점수 3배`);
    if (kind === 'chest') return of(2, '친구와 함께 여는 큰 상자 2배');
    return of(3, '마을 사람 인사와 퀴즈 3배');
  }
  return (n) => { if (!goals.length && !kinds.length) return null; if (!made.has(n)) made.set(n, make(n)); return made.get(n); };
}

/** Does mission `m` raise what is earned by `what` (place | flag | goods | chest | folk) at place `p`? */
export function raises(m, what, p) {
  if (m.kind === 'group' || m.kind === 'area') return (what === 'place' || what === 'flag') && !!p && (m.kind === 'group' ? groupOf(p) === m.group : areaOf(p) === m.area);
  return m.kind === (what === 'place' ? 'one' : what);
}
