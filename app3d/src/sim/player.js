// Player movement for every travel mode (pure, game frame: x east, y south, metres; heading 0 = north, clockwise).
// Ground modes sit on field.renderY; flying modes carry `alt` (render metres above sea level) and fly over everything.
import { createCar, driveCar } from './car.js';
import { reachFrom, walkPath, roundBuildings, standable } from './walkpath.js';
import { VEX } from '../frame.js';
import { closestOnSegment } from '#game/core.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrapAngle = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
const TAU = Math.PI * 2;

export const FACTOR = { walk: 1, bike: 2, car: 4, supercar: 8, slowplane: 4, plane: 16, boat: 0 };
// land: braking rate while a landing descends with the stick released (the jet stops within ~160 m, the slow plane ~50 m)
// accel, brake, land: damp rates; glide: slowing with the stick released; turn: rad/s; altitude: the cruising height above
// the ground, which 위로 / 아래로 change by `lift` m/s between low and high
export const FLIGHT = {
  slowplane: { accel: 1.1, brake: 1.6, glide: 1.1, turn: 1.9, altitude: 270, low: 110, high: 900, lift: 220, land: 6 },
  plane: { accel: 0.8, brake: 1.5, glide: 1, turn: 1.7, altitude: 600, low: 240, high: 1700, lift: 420, land: 8 },
};
const isFlying = m => m === 'slowplane' || m === 'plane';
const isCar = m => m === 'car' || m === 'supercar';
const RADIUS = 5, STEP = 3, CAR_RANGE = 600;
// A walk goes anywhere. The bike in 길로만 mode keeps to the roads with room to spare: ROAD_ROOM m either side of the middle.
// A trip up to NEAR m long goes straight across the land (walkpath.js), a longer one along the roads with such a way at
// both ends; one that cannot get within REACH m of its goal is refused.
export const ROAD_ROOM = 16, NEAR = 900;
const REACH = 350, SEEK = 320, MOVED = 0.02;   // SEEK: m to look for a road on the right side of the water; MOVED: m in a step that count as moving
// Walking and riding ease in and out, and the body (`facing`) turns instead of snapping to each step's
// heading. FACING_RATE: the most it turns, rad/s (FACING_EASE eases the end of a turn); a reversal of more than
// QUICK_TURN (rad) spins at QUICK_TURN_RATE times that. WALK_RAMP: the speed's damp rate setting off. DECEL: braking, in
// vmax per second, so full speed stops in 0.35 s (a released stick, a route's end); a trip never slows below CRAWL x vmax
// short of its last metre, so it cannot stall.
export const FACING_RATE = 9, WALK_RAMP = 6, QUICK_TURN = 2 * Math.PI / 3, QUICK_TURN_RATE = 3;
const FACING_EASE = 14, DECEL = 1 / 0.35, CRAWL = 0.12;

export const TOAST = {
  water: '아직 물 위예요. 땅 위로 날아간 뒤 내려요.',
  carNeedsRoad: '가까운 차도가 없어요. 도로 가까이 가서 타요.',
  carFallback: '가까운 차도가 없어서 걸어서 내렸어요',
};

export function createPlayer({ x, y, mode = 'walk', movementMode = 'roads', speedSetting = 1 } = {}) {
  return {
    x, y, h: 0, heading: 0, facing: 0, speed: 0, vx: 0, vy: 0, mode, pending: null, alt: 0, cruise: null, bank: 0, climb: 0, turnRate: 0,
    phase: 0, moving: false, car: null, hint: null, movementMode, speedSetting,
    route: null, routeKey: null, routeAccess: null, tookOff: false, shore: null, within: false,
  };
}

export const speedMax = p => 78 * p.speedSetting * (FACTOR[p.mode] || 1);

function groundH(p, s) { return s.field.renderY(p.x, p.y); }

// The water surface (render metres) under a game-frame point, or null on dry land: the sea plane at Y = 0 and each
// carved lake at its shore level, as world/water.js draws it (level * VEX - 0.2). guard: WaterGuard (#game/water.js);
// levels: heightfield.js carveWater's [{feature, level}] (the same feature objects the guard holds).
export function waterSurface(guard, levels = []) {
  const lakes = new Map(levels.map(({ feature, level }) => [feature, level * VEX - 0.2]));
  return (x, y) => { const f = guard.waterAt([x, y]); return f ? lakes.get(f) ?? 0 : null; };
}

// Where no plane can come down: the open sea or a lake. Over a stream one lands on its bank (stepOut).
const atSea = (p, s) => (s.water.open ? s.water.open([p.x, p.y]) : s.water.blocked([p.x, p.y]));

// A landing's descent floor: the ground, or the water surface over water (the sea floor is carved under the water
// plane, so a landing called off out at sea would otherwise dip under it). Without services.waterY, water is the sea.
function descentFloor(p, s, ground) {
  const w = s.waterY ? s.waterY(p.x, p.y) : s.water.waterAt?.([p.x, p.y]) ? 0 : null;
  return w == null ? ground : Math.max(ground, w);
}

// Getting down over or inside a building (a landing, a car on a road that runs through one): beside its wall.
function stepOut(p, s) {
  const q = standable(s, [p.x, p.y]);
  if (q) [p.x, p.y] = q;
}

// turnRate on foot is the body's turn (turnBody: a reversal spins at up to QUICK_TURN_RATE x FACING_RATE), not a vehicle's,
// so every change of mode on the ground starts it at 0; flight damps its own from what it is handed, so a take-off does
// too (a plane switched in the air keeps its own, as does a landing until touch-down)
export function setMode(p, mode, s) {
  if (mode === p.mode && !p.pending) return { ok: true };
  const from = p.mode, wasFlying = isFlying(from);
  if (isFlying(mode)) {
    p.pending = null;
    if (!wasFlying) {
      p.alt = groundH(p, s); p.speed = Math.max(p.speed, 78 * p.speedSetting * FACTOR[mode] * 0.25); p.turnRate = 0;
      p.tookOff = true; p.car = null; p.route = null; p.routeKey = null; p.routeAccess = null;
    }
    p.mode = mode; p.cruise = null;
    return { ok: true };
  }
  if (wasFlying) {   // landing: descend first, switch on touch-down (WaterGuard decides water, here and at touch-down)
    if (atSea(p, s)) return { ok: false, toast: TOAST.water };
    p.pending = mode;
    return { ok: true };
  }
  if (isCar(mode)) {
    const car = createCar(s.graph, p.x, p.y, p.heading, CAR_RANGE);
    if (!car) return { ok: false, toast: TOAST.carNeedsRoad };
    p.car = car; p.x = car.x; p.y = car.y; p.heading = car.heading; p.speed = 0; p.vx = p.vy = 0;
  } else {
    p.car = null; p.hint = null;
    if (mode === 'walk' || mode === 'bike') { p.speed = 0; p.vx = p.vy = 0; }
    if (mode === 'walk') stepOut(p, s);
  }
  p.mode = mode; p.facing = p.heading; p.turnRate = 0;   // stepping out of a vehicle faces the way it pointed (the ferry steps no boat)
  p.route = null; p.routeKey = null; p.routeAccess = null;
  return { ok: true };
}

// Camera-relative stick -> world direction.
function stickDir(input) {
  const yaw = input.camYaw || 0, ix = input.x || 0, iy = input.y || 0;
  const dx = Math.cos(yaw) * ix + Math.sin(yaw) * iy, dy = Math.sin(yaw) * ix - Math.cos(yaw) * iy;
  const len = Math.hypot(dx, dy), mag = Math.min(1, len);
  // unit direction + clamped magnitude: response is linear in the stick and a diagonal never exceeds the cap
  return len > 1e-9 ? { dx: dx / len, dy: dy / len, mag, ix, iy } : { dx: 0, dy: 0, mag: 0, ix, iy };
}

export function stepPlayer(p, input, s, dt) {
  const events = [];
  let toast;
  if (p.mode === 'boat') { p.facing = p.heading; return { events }; }   // the ferry drives a boat player
  if (p.tookOff) { p.tookOff = false; events.push('took-off'); }
  const flying = isFlying(p.mode), bx = [p.x, p.y];
  const bounds = s.bounds;
  const st = stickDir(input);
  let { dx, dy, mag } = st;
  const manual = mag >= 0.01, target = input.target || null;
  const vmax = speedMax(p);
  const clampPos = () => { if (bounds) { p.x = clamp(p.x, bounds[0], bounds[2]); p.y = clamp(p.y, bounds[1], bounds[3]); } };

  if (isCar(p.mode) && p.car && !p.pending) {
    const di = { throttle: 0, turn: null, stickHeading: null, target: null, side: 0 };
    if (input.camMode === 'follow') {
      di.throttle = st.iy; di.side = st.ix; di.turn = Math.abs(st.ix) > 0.45 ? (st.ix > 0 ? 'right' : 'left') : null;
    } else if (manual) { di.stickHeading = Math.atan2(dx, -dy); di.throttle = mag; }
    di.target = manual ? null : target;
    if (input.turn) di.turn = input.turn;
    const r = driveCar(p.car, di, vmax, dt, bounds, s.collider, s.water);
    p.x = r.x; p.y = r.y; p.heading = r.heading; p.speed = r.speed; p.hint = r.hint;
    p.vx = Math.sin(r.heading) * r.speed; p.vy = -Math.cos(r.heading) * r.speed; p.turnRate = p.car.turnRate;
    events.push(...r.events);
  } else if (p.mode === 'walk' || p.mode === 'bike') {
    p.hint = null;
    walkStep(p, s, input, st, manual, target, vmax, dt, events);
  } else {
    // flying (or descending to land)
    const V = FLIGHT[p.mode] || FLIGHT.plane;
    let ndx = dx, ndy = dy, nmag = manual ? mag : 0;   // a thumb resting a hair off the middle is no push
    if (!manual && target) {
      const tx = target[0] - p.x, ty = target[1] - p.y, d = Math.hypot(tx, ty), stop = p.speed * 0.4 + 20;
      if (d >= stop) { ndx = tx / d; ndy = ty / d; nmag = clamp(d / 30, 0.35, 1); } else { nmag = 0; }
    }
    // The plane always turns toward the stick (on the tilted map the stick is a direction, also straight back) and slows
    // while it does, so it comes about in little room; behind the plane the stick is a wheel: left and right turn, up is
    // the throttle, down brakes, and a turn alone keeps it flying.
    let steer = 0, throttle = 0, most = vmax, about = 0;
    const landing = !!p.pending && !manual;   // a landing with the stick released brakes hard and comes straight down
    if (landing) nmag = 0;
    if (manual && input.camMode === 'follow') {
      steer = clamp(st.ix * 1.15, -1, 1); throttle = st.iy < -0.3 ? st.iy : Math.max(st.iy, Math.abs(st.ix) * 0.6);
    } else if (nmag > 0) {
      const h = p.heading, along = ndx * Math.sin(h) - ndy * Math.cos(h), lateral = ndx * Math.cos(h) + ndy * Math.sin(h), angle = Math.atan2(lateral, along);
      about = Math.abs(angle);
      steer = about > 2.6 ? (Math.abs(p.turnRate) > 0.3 ? Math.sign(p.turnRate) : lateral >= 0 ? 1 : -1) : clamp(angle / 0.5, -1, 1);
      throttle = nmag * Math.max(0.32, Math.cos(Math.min(about, 1.4)));
      if (!manual) most = Math.hypot(target[0] - p.x, target[1] - p.y) * 1.2;   // a flight to a place slows down to it
    }
    p.turnRate = damp(p.turnRate || 0, steer * V.turn, 10, dt); p.heading = wrapAngle(p.heading + p.turnRate * dt);
    if (landing) p.speed = Math.max(0, damp(p.speed, 0, V.land, dt) - 4 * dt);
    else if (throttle > 0.01) {
      const t = vmax * Math.min(1, throttle), v = p.speed;
      p.speed = damp(v, t, v < t ? V.accel : V.brake * (1 + about * 0.6), dt);
      if (p.speed > most) p.speed = Math.max(most, v - vmax * 1.6 * dt);
    }
    else if (throttle < -0.01) p.speed = Math.max(0, damp(p.speed, 0, V.brake * (1.5 + 2.5 * -throttle), dt) - 2 * dt);
    else p.speed = Math.max(0, damp(p.speed, 0, V.glide, dt) - 3 * dt);
    p.vx = Math.sin(p.heading) * p.speed; p.vy = -Math.cos(p.heading) * p.speed;
    p.x += p.vx * dt; p.y += p.vy * dt; clampPos();
    p.hint = null;
    // altitude: above the higher of here and just ahead, plus the cruising height; a landing descends to the ground,
    // or to the water surface over water (descentFloor)
    const ground = s.field.renderY(p.x, p.y), ahead = s.field.renderY(p.x + p.vx * 1.5, p.y + p.vy * 1.5);
    const floor = p.pending ? descentFloor(p, s, ground) : ground;
    if (p.cruise === null) p.cruise = V.altitude;
    if (input.lift && !p.pending) {   // from where the plane is, not from a height it is still on its way to: 아래로 goes down at once
      const now = p.alt - Math.max(ground, ahead), from = input.lift > 0 ? Math.max(p.cruise, now) : Math.min(p.cruise, now);
      p.cruise = clamp(from + input.lift * V.lift * dt, V.low, V.high);
    }
    const desired = p.pending ? floor : Math.max(ground, ahead) + p.cruise, prev = p.alt;
    p.alt = damp(p.alt, desired, p.pending ? 1.4 : input.lift ? 2.4 : 0.9, dt);
    p.alt = Math.max(p.alt, floor + (p.pending ? 0 : 3));
    p.climb = (p.alt - prev) / dt;
    p.bank = damp(p.bank, clamp(-(p.turnRate || 0) * 0.55, -0.75, 0.75), 3, dt);
    if (p.pending && p.alt - floor < 1.5 && atSea(p, s)) {
      // came down over water (the stick carried it out to sea): call the landing off and climb back
      p.pending = null; p.speed = Math.max(p.speed, vmax * 0.25);
      events.push('landing-cancelled'); toast = TOAST.water;
    } else if (p.pending && p.alt - floor < 1.5) {   // touch-down (a bridge over water lands at the water surface)
      let m = p.pending; p.pending = null; p.speed *= 0.2;
      p.vx *= 0.2; p.vy *= 0.2; p.bank = 0; p.climb = 0; p.turnRate = 0;
      if (isCar(m)) {
        const car = createCar(s.graph, p.x, p.y, p.heading, CAR_RANGE);
        if (car) { p.car = car; p.x = car.x; p.y = car.y; p.heading = car.heading; car.speed = p.speed; }
        else { m = 'walk'; toast = TOAST.carFallback; }
      }
      p.mode = m; p.alt = 0;
      p.route = null; p.routeKey = null; p.routeAccess = null;
      stepOut(p, s);
      events.push('landed');
    }
  }
  p.h = isFlying(p.mode) ? p.alt : groundH(p, s);
  const moved = Math.hypot(p.x - bx[0], p.y - bx[1]);
  p.phase = (p.phase + (moved / (p.mode === 'bike' ? 30 : 24)) * TAU) % TAU;
  p.moving = moved > MOVED;
  turnBody(p, dt);
  return toast ? { events, toast } : { events };
}

// Walk and bike: the body turns toward the way it moves, at most FACING_RATE and easing in near the end, the short way
// round, and holds while standing; turnRate is its signed rate (the bike leans on it). Vehicles face their heading.
// A reversal (the way ahead more than QUICK_TURN off) spins round at QUICK_TURN_RATE x FACING_RATE all the way, so the
// walker never walks backwards: last frame's turnRate, faster than any ordinary turn, keeps the spin going below QUICK_TURN.
function turnBody(p, dt) {
  if (p.mode !== 'walk' && p.mode !== 'bike') { p.facing = p.heading; return; }
  const from = p.facing, err = wrapAngle(p.heading - from);
  if (p.moving) {
    const spin = Math.abs(err) > QUICK_TURN || (p.turnRate * err > 0 && Math.abs(p.turnRate) > (1 + QUICK_TURN_RATE) / 2 * FACING_RATE);
    const cap = (spin ? QUICK_TURN_RATE : 1) * FACING_RATE * dt;
    p.facing = wrapAngle(from + clamp(spin ? err : damp(0, err, FACING_EASE, dt), -cap, cap));
  }
  p.turnRate = wrapAngle(p.facing - from) / dt;
}

// The speed over one step: up toward `goal` by WALK_RAMP's damp, or down at `brake` (m/s²) until it gets there.
// Returns the end speed and the exact distance covered (closed forms, so a walk ends in the same place at any frame rate).
function rampSpeed(v, goal, brake, dt) {
  if (goal >= v) { const a = 1 - Math.exp(-WALK_RAMP * dt); return { v: v + (goal - v) * a, dist: goal * dt + (v - goal) * a / WALK_RAMP }; }
  const t = (v - goal) / brake;   // the time it takes to slow down to goal
  return t < dt ? { v: goal, dist: (v + goal) / 2 * t + goal * (dt - t) } : { v: v - brake * dt, dist: (v - brake * dt / 2) * dt };
}

// How far is left along p.route, counted up to `cap`.
function routeLeft(p, cap) {
  let d = 0, at = [p.x, p.y];
  for (const q of p.route) { d += Math.hypot(q[0] - at[0], q[1] - at[1]); if (d >= cap) return cap; at = q; }
  return d;
}

// The points of a trip on foot or by bike from here to `target`, or null when there is no way. The bike in 길로만 mode
// takes the road route only, and ends on the road at its access point. maxAccess: how far from the target that may be
// (2D walkTo: 350 m for a place, 800 m for a tapped point, the default).
function planTrip(p, s, target, maxAccess, bound) {
  const at = [p.x, p.y], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  if (bound) return s.navigator.route(at, target, maxAccess)?.points.slice() || null;
  const direct = far(at, target) <= NEAR && walkPath(s, at, target);
  if (direct && far(direct.at(-1), target) <= REACH) return direct;
  const r = s.navigator.route(at, target, NEAR);
  const way = r && byRoad(s, at, target, r, maxAccess);
  return way && way.there ? way : round(s, at, target) || way;
}

// The nearest road lies across the water, on this side or on that one: by the roads that can be walked to, whichever.
function round(s, at, target) {
  const nav = s.navigator, nodes = nav.graph.nodes, goal = standable(s, target); if (!goal || !s.water.streamy || !nav.component) return null;
  const roads = (q, R) => {   // the spots on the roads round q that one gets to dry, the nearest first
    const free = reachFrom(s, q, R), list = [], out = [];
    for (const e of nav.index.query([q[0] - R, q[1] - R, q[0] + R, q[1] + R])) { const c = closestOnSegment(q, nodes[e.a].p, nodes[e.b].p); list.push({ c, d: Math.hypot(c[0] - q[0], c[1] - q[1]), part: nav.component[e.a] }); }
    list.sort((a, b) => a.d - b.d);
    for (const o of list) if (out.length < 5 && !out.some((u) => u.part === o.part && Math.hypot(u.c[0] - o.c[0], u.c[1] - o.c[1]) < 40) && free(o.c)) out.push(o);
    return out.length || R > SEEK ? out : roads(q, 2 * SEEK);
  };
  const from = roads(at, SEEK), to = from.length ? roads(goal, SEEK) : [];
  const leg = (o, a, b) => (o.leg === undefined ? (o.leg = walkPath(s, a, b, 2 * SEEK)) : o.leg);
  for (const a of from) for (const b of to) {
    if (a.part !== b.part || !leg(a, at, a.c) || !leg(b, b.c, goal)) continue;
    const r = nav.route(a.c, b.c, 5); if (r) return [...a.leg, ...roundBuildings(s, r.points), ...b.leg];
  }
  return null;
}

// Out to the road way r, along it, and from its end on to the target (`there`: all the way to it).
function byRoad(s, at, target, r, maxAccess) {
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), road = r.points, end = road.at(-1), last = far(end, target) <= NEAR ? walkPath(s, end, target) : null;
  const there = !!last && far(last.at(-1), target) <= REACH;
  if (!there && far(end, target) > maxAccess) return null;
  // out to the road: with no way found, straight on, but never into water (one who stands in it already may come out)
  const join = walkPath(s, at, road[0]) || (s.water.blocked(at) || !s.water.clip(at, road[0]).blocked ? [road[0]] : null);
  return join && Object.assign([...join, ...roundBuildings(s, road), ...(there ? last : [])], { there });
}

// The trip's last point stays in p.routeAccess (game/travel.js opens the place there).
function walkStep(p, s, input, st, manual, target, vmax, dt, events) {
  const bound = p.mode === 'bike' && p.movementMode === 'roads';
  if (manual || !target) {
    p.route = null; p.routeKey = null; p.routeAccess = null;
    roam(p, s, st, manual, bound, vmax, dt, events);
  } else {
    const key = target[0] + ',' + target[1];
    if (p.routeKey !== key) {
      p.routeKey = key;
      const pts = planTrip(p, s, target, input.maxAccess || 800, bound);
      p.route = pts; p.routeAccess = pts ? [...pts.at(-1)] : null;
      if (!pts) events.push('no-route');
    }
    followRoute(p, s, vmax, dt, events);
  }
  if (s.bounds) { p.x = clamp(p.x, s.bounds[0], s.bounds[2]); p.y = clamp(p.y, s.bounds[1], s.bounds[3]); }
}

// p.speed carries the ramp from step to step (a stop, a dialog's stopPlayer or a mode switch zeroes it)
function followRoute(p, s, vmax, dt, events) {
  const before = [p.x, p.y], v0 = Math.min(p.speed, vmax);
  let ramp = null, travelled = 0, stopped = !p.route?.length;
  if (!stopped) {
    // ease into the route's end: once it lies within braking distance (v0 above √(2·DECEL·vmax·left)), brake to stop
    // right on it; never slower than a crawl before its last metre, so the trip cannot stall
    const brake = DECEL * vmax, left = routeLeft(p, vmax * vmax / brake);
    ramp = v0 * v0 < 2 * brake * left ? rampSpeed(v0, vmax, brake, dt)
      : rampSpeed(v0, left > 1 ? CRAWL * vmax : 0, v0 * v0 / (2 * left), dt);
    let budget = ramp.dist;
    while (p.route.length) {
      const d0 = p.route[0], d = Math.hypot(d0[0] - p.x, d0[1] - p.y);
      if (d > budget && budget <= 0) break;   // (a point already reached is passed even with nothing left to spend)
      const step = d <= budget ? [d0[0], d0[1]] : [p.x + (d0[0] - p.x) * budget / d, p.y + (d0[1] - p.y) * budget / d];
      let clip;
      if (wet(p, s)) { const ok = wetStepOk(p, s, step); clip = { position: ok ? step : [p.x, p.y], blocked: !ok }; }
      else clip = s.water.clip([p.x, p.y], step);
      if (clip.blocked && (p.slip = (p.slip || 0) + 1) < 90) {   // the corner of a bank or a bridge cut a little short: round it
        const way = alongBank(s, [p.x, p.y], step[0] - p.x, step[1] - p.y);
        if (way) { travelled += budget; p.x = way[0]; p.y = way[1]; break; }
      } else if (!clip.blocked) p.slip = 0;
      travelled += Math.hypot(clip.position[0] - p.x, clip.position[1] - p.y);
      p.x = clip.position[0]; p.y = clip.position[1];
      if (clip.blocked) { p.route = null; events.push('water'); break; }
      if (d <= budget) { p.route.shift(); budget -= d; } else budget = 0;
    }
    stopped = !p.route?.length;
  }
  const ddx = p.x - before[0], ddy = p.y - before[1];
  if (Math.hypot(ddx, ddy) > MOVED) p.heading = Math.atan2(ddx, -ddy);
  // the ramp's speed while the way was clear, 0 at the end or where water cut it short
  p.speed = stopped ? 0 : travelled < ramp.dist - 1e-6 ? Math.min(ramp.v, travelled / dt) : ramp.v;
  p.vx = Math.sin(p.heading) * p.speed; p.vy = -Math.cos(p.heading) * p.speed;
}

// The water's edge leads the walker along: the step turned by as little as it takes to stay dry, and as much shorter;
// null when it points straight at the water.
const TURNS = [15, 30, 45, 60, 72].flatMap((a) => [a, -a]).map((a) => [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)]);
function alongBank(s, from, dx, dy) {
  for (const [c, n] of TURNS) { const to = [from[0] + (dx * c - dy * n) * c, from[1] + (dx * n + dy * c) * c]; if (!s.water.clip(from, to).blocked) return to; }
  return null;
}

// The stick, and once it is let go a short glide to a stop: anywhere on dry land, sliding along the buildings.
function roam(p, s, st, manual, bound, vmax, dt, events) {
  let mx, my;   // the way of this step; closed forms, so that every frame rate walks the same
  if (manual) {
    const tx = st.dx * vmax * st.mag, ty = st.dy * vmax * st.mag, a = 1 - Math.exp(-WALK_RAMP * dt);
    mx = tx * dt + (p.vx - tx) * a / WALK_RAMP; my = ty * dt + (p.vy - ty) * a / WALK_RAMP;
    p.vx += (tx - p.vx) * a; p.vy += (ty - p.vy) * a;
  } else {
    const v = Math.hypot(p.vx, p.vy), r = rampSpeed(v, 0, DECEL * vmax, dt), k = v ? 1 / v : 0;
    mx = p.vx * k * r.dist; my = p.vy * k * r.dist; p.vx *= k * r.v; p.vy *= k * r.v;
  }
  const want = Math.hypot(mx, my);
  // one inside a footprint, or right by a wall in the middle of a road, is let out from there, not thrown out
  p.within = s.collider.blocked(p.x, p.y, p.within ? RADIUS - 0.2 : 0);
  let onRoad = p.within, edge = null, hit = false, round = false;   // edge: the middle of the road beside a rider kept to it
  if (bound) {
    const n = s.navigator.nearest([p.x, p.y], null, ROAD_ROOM + 1);
    if (n && n.d <= ROAD_ROOM + 1) { [mx, my] = keepToRoad(p, s, mx, my); onRoad ||= n.d < 4; edge = n.p; }   // off the roads it rides freely, until it is on one
  }
  let nx = p.x, ny = p.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(mx, my) / STEP));
  for (let k = 0; k < steps; k++) {
    nx += mx / steps; ny += my / steps;
    if (onRoad) continue;   // the middle of a road is always open to a rider, a footprint across it or not
    const r = s.collider.resolve(nx, ny, RADIUS);
    if (!r.hit) continue;
    nx = r.x; ny = r.y; hit = true;
    const into = p.vx * r.nx + p.vy * r.ny;   // slide: drop the part of the motion that goes into the wall
    if (into < 0) { p.vx -= r.nx * into; p.vy -= r.ny * into; }
  }
  if (onRoad) p.within = s.collider.blocked(nx, ny, RADIUS - 0.2);
  if (hit && s.collider.blocked(nx, ny, 0)) { nx = p.x; ny = p.y; }   // pushed from one wall into the next: no room there
  if (edge && !onRoad && manual) {   // a building at the roadside: ride round it by the middle of the road, not into its wall
    const lost = vmax * st.mag * dt - Math.hypot(nx - p.x, ny - p.y), dx = edge[0] - nx, dy = edge[1] - ny, d = Math.hypot(dx, dy);
    if (hit && lost > 0 && d > 0.1) { round = true; const k = Math.min(1, lost / d); nx += dx * k; ny += dy * k; }
  }
  const from = [p.x, p.y];
  if (wet(p, s)) {   // standing on water: any step toward land is allowed, none further out
    if (want && !wetStepOk(p, s, [nx, ny])) { events.push('water'); nx = p.x; ny = p.y; p.vx *= 0.3; p.vy *= 0.3; }
  } else if (s.water.clip(from, [nx, ny]).blocked) {
    const way = alongBank(s, from, nx - from[0], ny - from[1]);
    if (way) [nx, ny] = way;
    else { events.push('water'); [nx, ny] = s.water.clip(from, [nx, ny]).position; p.vx *= 0.3; p.vy *= 0.3; }
  }
  p.x = nx; p.y = ny;
  const ddx = nx - from[0], ddy = ny - from[1], d = Math.hypot(ddx, ddy), v = Math.hypot(p.vx, p.vy);
  p.speed = round ? Math.min(vmax, d / dt) : d < want - 1e-6 ? Math.min(v, d / dt) : v;   // what was covered when a wall, water or the road's edge cut it short
  if (d > MOVED) p.heading = Math.atan2(ddx, -ddy);
}

// The step (mx, my) of a rider on a road, kept within ROAD_ROOM of its middle. At the edge it goes on along the road that
// leads on best: at full speed for a stick that points roughly along it, standing still for one that points straight off it.
function keepToRoad(p, s, mx, my) {
  const nav = s.navigator, nodes = nav.graph.nodes, room = ROAD_ROOM + 1e-6;
  const middle = (e, x, y) => { const a = nodes[e.a].p, b = nodes[e.b].p, ex = b[0] - a[0], ey = b[1] - a[1], t = clamp(((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1), 0, 1); return [a[0] + ex * t, a[1] + ey * t]; };
  let x = p.x, y = p.y, left = Math.hypot(mx, my), budget = left, gone = 0;
  if (!left) return [mx, my];
  let ux = mx / left, uy = my / left;
  for (let i = 0; i < 6 && left > 1e-6; i++) {
    const tx = x + ux * left, ty = y + uy * left, n = nav.nearest([tx, ty], null, room);
    if (n && n.d <= room) { x = tx; y = ty; break; }
    let best = null, most = 1e-6;   // each stretch of road within reach is a band of its own: stay in one of them
    for (const e of nav.index.query([x - 20, y - 20, x + 20, y + 20])) {
      const at = middle(e, x, y), off = Math.hypot(x - at[0], y - at[1]);
      if (off > ROAD_ROOM + 1) continue;
      const c = middle(e, tx, ty), r = Math.hypot(tx - c[0], ty - c[1]), k = Math.min(1, ROAD_ROOM / (r || 1));
      let qx = c[0] + (tx - c[0]) * k, qy = c[1] + (ty - c[1]) * k, d = Math.hypot(qx - x, qy - y);
      if (d > left) { qx = x + (qx - x) * left / d; qy = y + (qy - y) * left / d; d = left; }
      const on = (qx - x) * ux + (qy - y) * uy;
      if (on > most) { most = on; best = [qx, qy, d]; }
    }
    if (!best) break;
    const [qx, qy, d] = best;
    if (!i) budget = Math.max(d, left * clamp((d / left - 0.15) / 0.35, 0, 1));
    ux = (qx - x) / d; uy = (qy - y) / d; x = qx; y = qy; gone += d; left = budget - gone;
  }
  return [x - p.x, y - p.y];
}

// A walker should never stand on water, but an old save or a bug can put one there: rather than freeze (every step
// from water is blocked), let them take any step that brings them closer to the nearest land, and none further out.
const wet = (p, s) => s.water.blocked([p.x, p.y]);
function wetStepOk(p, s, to) {
  if (!s.water.blocked(to)) return true;
  if (!p.shore || Math.hypot(p.x - p.shore.at[0], p.y - p.shore.at[1]) > 100) {
    p.shore = { at: [p.x, p.y], land: s.water.nearestLand ? s.water.nearestLand([p.x, p.y]) : null };
  }
  const land = p.shore.land;
  if (!land) return true;   // no land within reach: moving is better than freezing
  return Math.hypot(to[0] - land[0], to[1] - land[1]) < Math.hypot(p.x - land[0], p.y - land[1]) - 1e-6;
}
