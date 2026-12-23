// Road-following car (pure, game frame). Heading 0 = north (-y), clockwise: travel (sin h, -cos h); right-hand side (-dy, dx).
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrapAngle = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
const dampAngle = (a, b, k, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-k * dt));
const VEH_CAR = { accel: 1.0, brake: 2.4 };
const SIDE_DEAD = 0.4, SIDE_SPEED = 30;   // a stick within 24° of the road only drives on; m/s across it at the most
const headingOf = d => Math.atan2(d[0], -d[1]);

export function createCar(graph, x, y, heading, maxR = 600) {
  const n = graph.nearest(x, y, maxR); if (!n) return null;
  const tg = graph.tangent(n.edge, n.s, 1), h = headingOf(tg), dir = Math.abs(wrapAngle(h - heading)) < Math.PI / 2 ? 1 : -1;
  const car = { graph, edge: n.edge, s: n.s, dir, lane: null, intent: null, intentLeft: 0, intentT: 0, route: null, goal: null, goalTarget: null, backT: 0, turned: false,
    side: null, x: 0, y: 0, heading: dir > 0 ? h : wrapAngle(h + Math.PI), speed: 0, turnRate: 0, clock: 0, noteAt: -99 };
  pose(car, 0);
  return car;
}

// Bring a car to rest and forget what it was doing (dialogs open at speed): no coasting, route, goal or booked turn.
export function haltCar(car) {
  Object.assign(car, { speed: 0, route: null, goal: null, goalTarget: null, intent: null, intentLeft: 0, intentT: 0, backT: 0, turned: false, turnRate: 0 });
}

// Where the car runs across the road, in m right of its middle: a little to the right, unless the driver steered it
// elsewhere (car.side), at most sideRoom from the middle; a small road leaves room for a wheel on the grass.
const ownLane = (e) => e.half * 0.5;
export const sideRoom = (e) => e.half * 0.6 + 3;

// Steer across the road: `side` -1 (left) .. 1 (right). Let go, the car stays where it is, on whichever side; with no
// driver (a trip) it runs a little right of the middle. Where another road lies right beside this one (the other
// carriageway), the two are one: past the middle between them the car goes on along the other.
function steer(car, side, manual, dt, water) {
  const push = Math.sign(side) * clamp((Math.abs(side) - SIDE_DEAD) / (1 - SIDE_DEAD), 0, 1);
  if (push && car.speed > 1) car.side = (car.side ?? car.lane) + push * Math.min(car.speed * 0.3, SIDE_SPEED) * dt;
  else if (car.side !== null && !manual && (car.route || car.goal)) car.side = null;
  if (car.side === null) return;
  const G = car.graph, room = sideRoom(car.edge), way = Math.sign(push || car.side), out = car.side * way;
  let far = room;
  if (out > 0 && (push || out > room)) {
    const o = G.beside(car.edge, car.s, car.dir, way), mid = o && Math.abs(o.off) / 2;
    if (o && !between(car, o, water)) { far = Math.max(room, mid + 1); if (push && out > mid + 0.5) return goOver(car, o); }
  }
  car.side = clamp(car.side, way < 0 ? -far : -room, way < 0 ? room : far);
}

// Does water lie between the car's road and the road o beside it (two bridges)?
function between(car, o, water) {
  if (!water) return false;
  const p = car.graph.at(car.edge, car.s), tg = car.graph.tangent(car.edge, car.s, car.dir);
  return [0.35, 0.5, 0.65].some((k) => water.blocked([p[0] - tg[1] * o.off * k, p[1] + tg[0] * o.off * k]));
}

// On along the road o beside this one: the car stays where it is and keeps its way, only its place is counted along o.
function goOver(car, o) {
  const G = car.graph, p = G.at(car.edge, car.s), tg = G.tangent(car.edge, car.s, car.dir), q = G.at(o.edge, o.s), u = G.tangent(o.edge, o.s, 1);
  const x = p[0] - tg[1] * car.lane - q[0], y = p[1] + tg[0] * car.lane - q[1], ahead = car.side - car.lane;
  car.dir = u[0] * tg[0] + u[1] * tg[1] < 0 ? -1 : 1; car.edge = o.edge; car.s = clamp(o.s + x * u[0] + y * u[1], 0, o.edge.len);
  car.lane = (y * u[0] - x * u[1]) * car.dir; car.side = car.lane + ahead;
}

// Is there a building beside the road, here or a little way ahead, where the car would run at `off`?
function walled(car, off, collider) {
  const G = car.graph;
  for (const ahead of [0, 0.15, 0.3]) {
    const s = clamp(car.s + car.dir * car.speed * ahead, 0, car.edge.len), p = G.at(car.edge, s), tg = G.tangent(car.edge, s, car.dir);
    if (collider.blocked(p[0] - tg[1] * off, p[1] + tg[0] * off, 6)) return true;
  }
  return false;
}

function pose(car, dt, collider) {
  const G = car.graph, p = G.at(car.edge, car.s), tg = G.tangent(car.edge, car.s, car.dir), own = ownLane(car.edge), was = car.lane;
  let lane = car.side ?? own;
  if (car.side !== null && collider && Math.abs(lane) > Math.abs(own) && walled(car, lane, collider)) lane = Math.sign(lane) * Math.abs(own);   // in from the wall, on the side it is on
  car.lane = was === null || !dt ? lane : damp(was, lane, car.side === null ? 3 : 8, dt);
  car.x = p[0] - tg[1] * car.lane; car.y = p[1] + tg[0] * car.lane;
  const drift = dt && car.side !== null ? clamp((car.lane - was) / dt / Math.max(car.speed, 40), -0.3, 0.3) : 0;   // the nose points where it goes
  const h = headingOf(tg) + drift, prev = car.heading;
  car.heading = dt ? dampAngle(car.heading, h, 9, dt) : h;
  car.turnRate = dt ? wrapAngle(car.heading - prev) / dt : 0;
}

// collider, water (optional): keep a car that leaves its lane off the buildings beside the road and out of the water
// between two bridges.
export function driveCar(car, input, speedMax, dt, bounds, collider = null, water = null) {
  const G = car.graph, events = [];
  let side = input.side || 0;
  // the car turns round on the spot: what was its right is now its left
  const turnRound = () => { car.dir = -car.dir; car.lane = -car.lane; car.side = null; };
  car.clock += dt;
  const travel = G.tangent(car.edge, car.s, car.dir);
  let throttle = clamp(input.throttle || 0, -1, 1);
  const manual = Math.abs(throttle) > 0.01 || !!input.turn || input.stickHeading != null;
  if (manual) {
    car.route = null; car.goal = null; car.goalTarget = input.target || null;   // the route is cancelled; the same target does not re-plan
    if (input.turn) { car.intent = input.turn; car.intentLeft = 1500; }   // kept until the next real junction (or 1.5 km)
    if (input.stickHeading != null) {
      const sx = Math.sin(input.stickHeading), sy = -Math.cos(input.stickHeading), dot = sx * travel[0] + sy * travel[1];
      if (throttle === 0) throttle = 1;
      else if (dot < -0.35 && throttle > 0) throttle = -throttle;
      side = dot > 0.35 ? travel[0] * sy - travel[1] * sx : 0;
      if (dot < 0.8) { car.intent = { h: input.stickHeading }; car.intentT = 1.2; }   // stick points along another road: take it at the next junction
    }
  } else if (input.target) {
    const t = input.target;
    if (!car.goalTarget || car.goalTarget[0] !== t[0] || car.goalTarget[1] !== t[1]) {
      car.goalTarget = [t[0], t[1]];
      const plan = G.trip(car, t[0], t[1], 500);
      if (!plan) events.push('no-route');
      else { car.goal = plan.goal; car.route = plan.edges; car.intent = null; if (plan.turn) { turnRound(); car.speed = 0; } }
    }
    if (car.goal) { const left = car.edge === car.goal.edge ? Math.abs(car.goal.s - car.s) : 1e9; throttle = clamp(left / 120, 0.25, 1); }
  }
  if (typeof car.intent === 'string') { if ((car.intentLeft -= car.speed * dt) <= 0) car.intent = null; } else if ((car.intentT -= dt) <= 0) car.intent = null;
  // stopped and still holding back: turn round once; let go and hold again to turn round again
  if (throttle < -0.3 && car.speed < 8) {
    if (!car.turned && (car.backT += dt) > 0.6) { turnRound(); car.backT = 0; car.turned = true; car.intent = null; events.push('uturn'); }
  } else { car.backT = 0; if (throttle > -0.3) car.turned = false; }
  if (throttle > 0.01) { const t = speedMax * Math.min(1, throttle); car.speed = damp(car.speed, t, car.speed < t ? VEH_CAR.accel : VEH_CAR.brake, dt); }
  else if (throttle < -0.01) car.speed = Math.max(0, damp(car.speed, 0, VEH_CAR.brake * (1.5 + 2.5 * -throttle), dt) - 2 * dt);
  else car.speed = damp(car.speed, 0, VEH_CAR.brake * 0.5, dt);
  const prevE = car.edge, prevS = car.s, prevDir = car.dir, note = name => { if (car.clock - car.noteAt > 3) { car.noteAt = car.clock; events.push(name); } };
  let remaining = car.speed * dt, guard = 0;
  while (remaining > 0 && guard++ < 12) {
    if (car.goal && car.edge === car.goal.edge) {
      const to = (car.goal.s - car.s) * car.dir;
      if (to >= 0 && to <= remaining) { car.s = car.goal.s; car.speed = 0; car.goal = null; car.route = null; events.push('arrived'); remaining = 0; break; }
    }
    const room = car.dir > 0 ? car.edge.len - car.s : car.s;
    if (remaining < room) { car.s += car.dir * remaining; break; }
    remaining -= room; car.s = car.dir > 0 ? car.edge.len : 0;
    const nd = car.dir > 0 ? car.edge.b : car.edge.a; let cands = nd.links.filter(l => l.e !== car.edge);
    if (!cands.length) { car.speed = 0; note('dead-end'); break; }
    let next = null;
    if (car.route && car.route.length) { next = cands.find(l => l.e.id === car.route[0]) || null; if (next) car.route.shift(); }
    if (!next) {
      const arr = G.tangent(car.edge, car.s, car.dir), hArr = headingOf(arr), intent = car.intent;
      // over to the other line of the road only where a road goes on behind it; and once over, into that road: one turn, not two
      const along = (l, d) => { const o = G.departure(l); return o[0] * d[0] + o[1] * d[1]; }, behind = l => { const d = G.departure(l); return along(l, arr) > 0.8 || (l.end === 0 ? l.e.b : l.e.a).links.some(k => k.e !== l.e && along(k, d) > 0.5); };
      if (cands.some(l => l.e.over)) cands = cands.filter(l => !l.e.over || behind(l));
      if (car.edge.over) next = cands.reduce((m, l) => (along(l, arr) > (m ? along(m, arr) : 0.5) ? l : m), null);
      // a left or right turn is 35-150 degrees; anything sharper is a U-turn, used only if nothing else
      const score = l => {
        const d = G.departure(l), hDep = headingOf(d), turn = wrapAngle(hDep - hArr), a = Math.abs(turn);
        const back = a > 2.6 ? 20 : 0;
        if (intent === 'left') return back + (turn < -0.6 && turn > -2.6 ? Math.abs(turn + Math.PI / 2) : 10 + a);
        if (intent === 'right') return back + (turn > 0.6 && turn < 2.6 ? Math.abs(turn - Math.PI / 2) : 10 + a);
        if (intent && intent.h !== undefined) return back + Math.abs(wrapAngle(hDep - intent.h));
        return back + a;
      };
      const onward = next; next ||= cands.reduce((a, b) => score(a) <= score(b) ? a : b);
      if (!onward && cands.length > 1 && typeof intent === 'string') {   // kept until a junction actually offers that turn
        const t = wrapAngle(headingOf(G.departure(next)) - hArr);
        if (intent === 'left' ? t < -0.6 && t > -2.6 : t > 0.6 && t < 2.6) car.intent = null;
      }
    }
    car.edge = next.e; car.dir = next.end === 0 ? 1 : -1; car.s = next.end === 0 ? 0 : next.e.len;
  }
  if (bounds) {
    const p = G.at(car.edge, car.s);
    if (p[0] < bounds[0] || p[1] < bounds[1] || p[0] > bounds[2] || p[1] > bounds[3]) { car.edge = prevE; car.s = prevS; car.dir = prevDir; car.speed = 0; note('map-edge'); }
  }
  steer(car, side, manual, dt, water);
  pose(car, dt, collider);
  const hint = typeof car.intent === 'string' ? car.intent : car.route || car.goal ? 'route' : null;
  return { x: car.x, y: car.y, heading: car.heading, speed: car.speed, hint, events };
}
