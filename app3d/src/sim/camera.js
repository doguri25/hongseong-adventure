// Orbit camera (pure, no Three.js). Ported from spike/3d-naepo updateCamera.
// Game frame in (x east, y south, heading 0 = north clockwise), render frame out ([X,Y,Z], Z = south).
// `view = {userYaw, pitchAdj, zoom}` is owned by the controls; in follow mode the camera eases `view.userYaw` back to 0.
import { toRender, fromRender } from '../frame.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrapAngle = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
const dampAngle = (a, b, k, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-k * dt));

export const PITCH_MIN = 4, PITCH_MAX = 88, ZOOM_MIN = 0.2, ZOOM_MAX = 4, FLOOR = 12, FOLLOW_IDLE = 2.2;

export const BASE = {
  walk: { tilt: [185, 50], follow: [82, 17], lead: 0.28 },
  bike: { tilt: [260, 49], follow: [110, 16], lead: 0.28 },
  car: { tilt: [500, 48], follow: [200, 15], lead: 0.28 },
  supercar: { tilt: [620, 48], follow: [240, 15], lead: 0.28 },
  slowplane: { tilt: [760, 46], follow: [340, 16], lead: 0.3 },
  plane: { tilt: [1500, 52], follow: [600, 18], lead: 0.15 },
};
BASE.boat = BASE.car;
// Through the explorer's own eyes (mode 'first'): m above the ground (or the plane) and ahead of its middle, degrees
// down. The ferry has no seat of its own: it is seen from behind.
export const EYE = {
  walk: { up: 15, ahead: 3, down: 4 }, bike: { up: 18, ahead: 3, down: 6 },
  car: { up: 13, ahead: 10, down: 5 }, supercar: { up: 11, ahead: 12, down: 5 },
  slowplane: { up: 10, ahead: 22, down: 14 }, plane: { up: 12, ahead: 40, down: 15 },
};
const LOOK = 60, LOOK_UP = -50, LOOK_DOWN = 75, WIDE = 74, NARROW = 42, TURN_RATE = 1.9;   // m to the point looked at; degrees; the picture's angle across its longer side, at the least across its shorter; rad/s
export const isFirst = (cam, player) => cam.mode === 'first' && !!EYE[player.mode];

/**
 * The stick through one's own eyes, on foot and on the bicycle: left and right turn the head, up and down go that way.
 * What a drag has turned becomes the way ahead. trip: a guided way is being walked (then it leads the eyes).
 */
export function lookInput(cam, player, view, input, trip, dt) {
  const foot = player.mode === 'walk' || player.mode === 'bike', x = input.x || 0, y = input.y || 0;
  if (!foot || !isFirst(cam, player)) return input;
  cam.trip = trip && Math.hypot(x, y) < 0.01;
  if (cam.trip) return input;
  cam.base = wrapAngle((cam.base ?? player.heading) + (view.userYaw || 0) + x * TURN_RATE * dt); view.userYaw = 0;
  const go = Math.abs(y) < 0.2 ? 0 : Math.sign(y) * Math.min(1, Math.hypot(x, y));
  if (!go) player.heading = player.facing = cam.base;   // turning on the spot: the arrow on the small map and what friends see turn too
  return { ...input, x: 0, y: go, camYaw: cam.base };
}

function stepFirst(cam, player, dt, view, field) {
  const e = EYE[player.mode], foot = player.mode === 'walk' || player.mode === 'bike', led = !foot || cam.trip;
  cam.base = cam.base ?? player.heading;
  if (led) {   // the vehicle, or the guided way, turns the eyes; a look round to the side comes back by itself
    cam.base = dampAngle(cam.base, player.heading, foot ? 3.5 : 7, dt);
    if (cam.clock - cam.lastUserInput >= FOLLOW_IDLE && player.speed > 2 && view.userYaw) view.userYaw = Math.abs(view.userYaw) < 1e-3 ? 0 : damp(wrapAngle(view.userYaw), 0, 1.8, dt);
  }
  const yaw = cam.base + (view.userYaw || 0), [X, Z] = toRender(player.x, player.y);
  if (cam.tx === null) { cam.ty = player.h; cam.yaw = yaw; }
  cam.yaw = dampAngle(cam.yaw, yaw, 16, dt); cam.ty = damp(cam.ty, player.h, 9, dt); cam.tx = X; cam.tz = Z;
  cam.dist = BASE[player.mode].follow[0];   // what the haze, the light and the ground's detail go by
  const sin = Math.sin(player.heading), cos = Math.cos(player.heading), a = foot ? cam.yaw : null;
  const px = X + (a === null ? sin : Math.sin(a)) * e.ahead, pz = Z - (a === null ? cos : Math.cos(a)) * e.ahead, [gx, gy] = fromRender(px, pz);
  const Y = Math.max(cam.ty + e.up, field.renderY(gx, gy) + e.up * 0.6);
  const down = clamp(e.down + (view.pitchAdj || 0), LOOK_UP, LOOK_DOWN) * Math.PI / 180, flat = Math.cos(down) * LOOK;
  // as wide as eyes see on any screen: across a wide one, and not a slit on a phone held upright
  const half = (deg) => Math.tan(deg * Math.PI / 360), aspect = cam.aspect || 1.6, fast = player.mode === 'plane' ? 8 : isFast(player) ? 5 : 0;
  const want = Math.min(84, Math.atan(Math.max(half(NARROW) / Math.min(1, aspect), half(WIDE) / Math.max(1.2, aspect)) * clamp(view.zoom ?? 1, 0.45, 1.25)) * 360 / Math.PI);
  cam.fov = damp(cam.seen === null ? want : cam.fov, Math.min(88, want + fast * clamp(player.speed / (78 * 6), 0, 1)), 6, dt);
  cam.seen = { userYaw: view.userYaw ?? 0, pitchAdj: view.pitchAdj || 0, zoom: view.zoom ?? 1 };
  return { position: [px, Y, pz], target: [px + Math.sin(cam.yaw) * flat, Y - Math.sin(down) * LOOK, pz - Math.cos(cam.yaw) * flat], fov: cam.fov, yaw: cam.yaw, first: true };
}
const isFast = (p) => p.mode === 'car' || p.mode === 'supercar';
const LEAD_BOAT = 0.28;

export function createCamera(mode = 'tilt') {
  return { mode, yaw: 0, base: null, tx: null, ty: 0, tz: 0, dist: 0, fov: 52, lastUserInput: -Infinity, clock: 0, seen: null, trip: false, aspect: 0 };
}

export function stepCamera(cam, player, dt, view, field) {
  view = view || {};
  const userYaw0 = view.userYaw || 0, pitchAdj = view.pitchAdj || 0, zoom = clamp(view.zoom ?? 1, ZOOM_MIN, ZOOM_MAX);
  const spec = BASE[player.mode] || BASE.walk;
  const [dist0, pitch0] = cam.mode === 'tilt' ? spec.tilt : spec.follow;
  cam.clock += dt;
  // any change to the view that the camera did not make itself counts as the user touching the screen
  const s = cam.seen;
  if (s && (s.userYaw !== userYaw0 || s.pitchAdj !== pitchAdj || s.zoom !== (view.zoom ?? 1))) cam.lastUserInput = cam.clock;
  if (isFirst(cam, player)) return stepFirst(cam, player, dt, view, field);
  let userYaw = userYaw0, yawGoal;
  if (cam.mode === 'tilt') yawGoal = userYaw;
  else {
    cam.base = cam.base ?? player.heading;
    const idle = cam.clock - cam.lastUserInput >= FOLLOW_IDLE;
    if (idle && player.speed > 2) {
      cam.base = dampAngle(cam.base, player.heading, player.mode === 'walk' ? 1.6 : 2.2, dt);
      userYaw = damp(userYaw, 0, 1.5, dt);
      if (view.userYaw !== undefined) view.userYaw = userYaw;
    }
    yawGoal = cam.base + userYaw;
  }
  cam.seen = { userYaw: view.userYaw ?? 0, pitchAdj, zoom: view.zoom ?? 1 };
  cam.yaw = dampAngle(cam.yaw, yawGoal, 7, dt);

  const lead = player.mode === 'boat' ? LEAD_BOAT : spec.lead;
  const [tx, tz] = toRender(player.x + (player.vx || 0) * lead, player.y + (player.vy || 0) * lead);
  const ty = player.h + (player.mode === 'walk' || player.mode === 'bike' ? 12 : 6);
  if (cam.tx === null) { cam.tx = tx; cam.ty = ty; cam.tz = tz; cam.dist = dist0 * zoom; cam.yaw = yawGoal; }
  const follow = 5 + player.speed / 18;
  cam.tx = damp(cam.tx, tx, follow, dt); cam.tz = damp(cam.tz, tz, follow, dt); cam.ty = damp(cam.ty, ty, 6, dt);
  cam.dist = damp(cam.dist || dist0, dist0 * zoom, 2.5, dt);

  const pitch = clamp(pitch0 + pitchAdj, PITCH_MIN, PITCH_MAX) * Math.PI / 180;
  const X = cam.tx - Math.sin(cam.yaw) * Math.cos(pitch) * cam.dist;
  const Z = cam.tz + Math.cos(cam.yaw) * Math.cos(pitch) * cam.dist;
  let Y = cam.ty + Math.sin(pitch) * cam.dist;
  // field.renderY takes game coordinates
  const [gx, gy] = fromRender(X, Z);
  Y = Math.max(Y, field.renderY(gx, gy) + FLOOR);

  const fast = player.mode === 'plane' ? clamp(player.speed / (78 * 16), 0, 1)
    : player.mode === 'car' || player.mode === 'supercar' ? clamp(player.speed / (78 * 4), 0, 1) * 0.4 : 0;
  cam.fov = damp(cam.fov, 52 + fast * 14, 2, dt);
  return { position: [X, Y, Z], target: [cam.tx, cam.ty, cam.tz], fov: cam.fov, yaw: cam.yaw };
}
