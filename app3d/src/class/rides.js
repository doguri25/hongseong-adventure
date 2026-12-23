// The vehicles of a class game open one after another: everyone sets out on foot, and after a share of the time the
// teacher chose the next vehicle can be ridden (15 minutes: 자전거 1:30, 자동차 3:00, 슈퍼카 6:00, 느린 비행기 8:15, 비행기 10:30).
// Pure: no DOM, no three.js.
export const RIDES = [
  { mode: 'bike', name: '자전거', share: 0.1, times: 2 },
  { mode: 'car', name: '자동차', share: 0.2, times: 4 },
  { mode: 'supercar', name: '슈퍼카', share: 0.4, times: 8 },
  { mode: 'slowplane', name: '느린 비행기', share: 0.55, times: 4 },
  { mode: 'plane', name: '비행기', share: 0.7, times: 16 },
];   // share of the game's time; times: as fast as walking (sim/player.js FACTOR)
const WALK = 78, WAY = 0.5;   // m/s on foot; how much of it is left on roads, round houses and to bridges

/** When `ride` opens in a game of `mins` minutes (s from its start). */
export const opensAt = (ride, mins) => Math.round(ride.share * mins * 60);
/** How long (s) until `mode` can be ridden, `used` s into a game of `mins` minutes; 0: now. Walking always can. */
export function rideLeft(mode, mins, used) { const r = RIDES.find((x) => x.mode === mode); return r ? Math.max(0, Math.ceil(opensAt(r, mins) - used)) : 0; }
export const openRides = (mins, used) => RIDES.filter((r) => opensAt(r, mins) <= used);
/** How far (m) someone gets in `time` s from `used` s into the game, with the fastest vehicle open by then. */
export const reachAt = (mins, used, time) => WALK * WAY * time * Math.max(1, ...openRides(mins, used).map((r) => r.times));

/** 90 -> '1분 30초' */
export const spell = (s) => [s >= 60 && `${Math.floor(s / 60)}분`, (s % 60 || !s) && `${s % 60}초`].filter(Boolean).join(' ');
/** '자전거 1분 30초, 자동차 3분, …': when each opens. */
export const ridesLine = (mins) => RIDES.map((r) => `${r.name} ${spell(opensAt(r, mins))}`).join(', ');
