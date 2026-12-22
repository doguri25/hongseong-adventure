// How a figure moves: pure pose maths, no Three.js. A pose is {bone: [x, y, z]} in radians (bone frames: +X turns a
// hanging limb forward, a standing body back; +Y turns to the figure's left; +Z swings a right arm out), with `lift`
// (metres, the whole body), `sink` (metres, the hips), `packY`, `gearY`, `chestS` (a breath) and
// `reachR`, `reachL` (a cartoon stretch of the arms, so short arms get past a big head). The stride phase and
// the speed come from the simulation, so the legs never slide out of step with the ground covered.
export const JOINTS = ['hips', 'chest', 'head', 'armR', 'foreR', 'armL', 'foreL', 'legR', 'shinR', 'footR', 'legL', 'shinL', 'footL', 'pack', 'gear', 'scarf', 'cape', 'tail1', 'tail2', 'tail3', 'earR', 'earL'];
const EXTRA = ['lift', 'sink', 'packY', 'gearY', 'chestS', 'reachR', 'reachL'];
const TAU = Math.PI * 2, clamp01 = (v) => Math.max(0, Math.min(1, v)), mix = (a, b, w) => a + (b - a) * w;
const ease = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
export const THIGH = 2.2, SHANK = 3.4, HIP = 5.6, ANKLE = 2.1;   // hip to knee, knee to sole, the hip joint's height, knee to ankle (figure/looks.js BONES)
// where a boot meets the ground, from the ankle: [forward, down] of the tip of the toe, the ball of the foot and the heel
export const SOLE = [[2.65, 0.98], [2.2, 1.24], [-1.15, 1.24]];

export function createPose() { const p = {}; for (const j of JOINTS) p[j] = [0, 0, 0]; for (const e of EXTRA) p[e] = 0; return p; }
const set = (p, j, x, y, z) => { const a = p[j]; a[0] = x; a[1] = y; a[2] = z; };
/** a + (b - a) * w into out, joint by joint. */
export function mixPose(out, a, b, w) {
  for (const j of JOINTS) { const o = out[j], u = a[j], v = b[j]; for (let i = 0; i < 3; i++) o[i] = mix(u[i], v[i], w); }
  for (const e of EXTRA) out[e] = mix(a[e], b[e], w);
  return out;
}

const LEGS = ['hips', 'legR', 'shinR', 'footR', 'legL', 'shinL', 'footL'];
/** Give `p` back the legs and the height above the ground of `base`, all but `share` of the difference. */
export function legsOf(p, base, share) {
  for (const j of LEGS) for (let i = 0; i < 3; i++) p[j][i] = mix(base[j][i], p[j][i], share);
  p.lift = mix(base.lift, p.lift, share); p.sink = mix(base.sink, p.sink, share);
}

/**
 * The run: one turn of `phase` is two steps. pace 0..1 is the speed over the top speed: a stroll swings little, a run
 * reaches, bends its elbows and leaves the ground between steps. calm (움직임 줄이기): the limbs only, no bounce, twist or flutter.
 */
export function runPose(p, phase, pace, calm = false) {
  const s = Math.sin(phase), c = Math.cos(phase), k = clamp01(pace), q = calm ? 0 : 1, reach = mix(0.5, 0.92, k);
  for (const [side, sn, cs] of [['R', s, c], ['L', -s, -c]]) {
    const thigh = reach * sn + 0.12 * k, knee = -(0.12 + mix(0.55, 1.45, k) * Math.pow(Math.max(0, cs * 0.94 - sn * 0.34), 1.3) + 0.25 * k * Math.max(0, -sn) * Math.max(0, cs));
    set(p, 'leg' + side, thigh, 0, 0); set(p, 'shin' + side, knee, 0, 0); set(p, 'foot' + side, -0.6 * Math.tanh(thigh + knee), 0, 0);   // the ankle gives: heel first in front, off the toe behind
    const out = side === 'R' ? 1 : -1;
    set(p, 'arm' + side, -reach * 0.95 * sn + 0.1 * k, 0, out * mix(0.26, 0.34, k)); set(p, 'fore' + side, mix(0.4, 1.35, k) - 0.3 * sn, -out * 0.35 * k, 0);
  }
  p.sink = standing(p); p.reachR = p.reachL = 0;
  p.lift = q * 1.5 * k * s * s;
  set(p, 'hips', 0, q * 0.13 * s, q * 0.05 * c); set(p, 'chest', -(0.05 + 0.15 * k), -q * 0.3 * s, -q * 0.06 * c); set(p, 'head', 0.04 + 0.1 * k + q * 0.03 * Math.cos(2 * phase), q * 0.16 * s, q * 0.02 * c);
  const beat = q * k * Math.sin(2 * phase - 0.9);
  p.packY = 0.3 * beat; p.gearY = 0.16 * q * k * Math.max(0, Math.sin(2 * phase - 1.2)); p.chestS = 0;
  set(p, 'pack', -0.05 * beat, 0, q * 0.05 * s * k); set(p, 'gear', 0.03 * beat, 0, 0);
  set(p, 'scarf', 0.12 * beat, 0, q * 0.22 * s); set(p, 'cape', -q * (0.15 + 0.75 * k + 0.16 * Math.sin(2 * phase)), 0, q * 0.1 * s);
  set(p, 'tail1', -q * 0.12 * k + 0.05 * beat, q * 0.32 * s, 0); set(p, 'tail2', 0.06 * beat, q * 0.3 * Math.sin(phase - 0.7), 0); set(p, 'tail3', 0.1 * beat, q * 0.28 * Math.sin(phase - 1.4), 0);
  set(p, 'earR', q * 0.22 * k + 0.08 * beat, 0, 0); set(p, 'earL', q * 0.22 * k + 0.08 * beat, 0, 0);
  return p;
}
// how far the hips come down so that the lowest point of the two boots is on the ground
function reachDown(leg, shin, foot) {
  const a = leg[0], b = a + shin[0], c = b + foot[0], cos = Math.cos(c), sin = Math.sin(c);
  let low = -Infinity;
  for (let i = 0; i < SOLE.length; i++) low = Math.max(low, SOLE[i][1] * cos - SOLE[i][0] * sin);
  return THIGH * Math.cos(a) + ANKLE * Math.cos(b) + low;
}
/** The `sink` that stands a pose of the legs on the ground (after mixing two poses, say). */
export const standing = (p) => HIP - Math.max(reachDown(p.legR, p.shinR, p.footR), reachDown(p.legL, p.shinL, p.footL));

/** Standing: a slow breath, the weight going from foot to foot, the head looking about. seed sets one figure apart from another. */
export function idlePose(p, t, seed = 0, calm = false) {
  const q = calm ? 0 : 1, b = q * Math.sin(TAU * 0.3 * t + seed), w = q * Math.sin(TAU * t / 7.3 + seed * 2), a = q * Math.sin(TAU * t / 11 + seed * 3), look = a * a * a;
  for (const [side, o] of [['R', 1], ['L', -1]]) {
    set(p, 'leg' + side, 0, 0, o * 0.035 - 0.035 * w); set(p, 'shin' + side, 0, 0, 0); set(p, 'foot' + side, 0, 0, 0.035 * w - o * 0.035);
    set(p, 'arm' + side, 0.06 + 0.03 * b, 0, o * (0.25 + 0.03 * b)); set(p, 'fore' + side, 0.32 + 0.04 * b, 0, 0);
  }
  p.sink = 0; p.lift = 0; p.reachR = p.reachL = 0; p.packY = 0.05 * b; p.gearY = 0; p.chestS = 0.018 * b;
  set(p, 'hips', 0, 0, 0.035 * w); set(p, 'chest', -0.01 * b, 0.1 * look, -0.05 * w); set(p, 'head', 0.02 * b, 0.42 * look, 0.05 * w);
  set(p, 'pack', 0, 0, 0); set(p, 'gear', 0, 0, 0); set(p, 'scarf', 0.03 * b, 0, 0.04 * w); set(p, 'cape', -0.05 - 0.03 * b, 0, 0);
  const wag = q * Math.sin(TAU * t / 2.6 + seed);
  set(p, 'tail1', 0, 0.16 * wag, 0); set(p, 'tail2', 0, 0.2 * Math.sin(TAU * t / 2.6 + seed - 0.7) * q, 0); set(p, 'tail3', 0, 0.24 * Math.sin(TAU * t / 2.6 + seed - 1.4) * q, 0);
  const tw = q * Math.pow(Math.max(0, Math.sin(TAU * t / 3.7 + seed)), 24); set(p, 'earR', 0.3 * tw, 0, 0); set(p, 'earL', 0, 0, 0);
  return p;
}

/** In the saddle: `phase` turns the cranks (once per wheel trip of the simulation), hands on the bars, feet on the pedals. */
export function ridePose(p, phase, pace, steer = 0, calm = false) {
  const q = calm ? 0 : 1, k = clamp01(pace), bob = q * k * Math.sin(2 * phase);
  for (const [side, o, f] of [['R', 1, phase], ['L', -1, phase + Math.PI]]) {
    const [thigh, knee] = pedalLeg(f);
    set(p, 'leg' + side, thigh, 0, -o * 0.05); set(p, 'shin' + side, knee, 0, 0); set(p, 'foot' + side, -(thigh + knee) - 0.12 * Math.sin(f), 0, 0);
    set(p, 'arm' + side, 1.02 - o * steer * 0.3, 0, o * 0.2); set(p, 'fore' + side, 0.42 + o * steer * 0.25, 0, -o * 0.08);
  }
  p.sink = 0; p.lift = 0; p.chestS = 0; p.reachR = p.reachL = 0; p.packY = 0.06 * bob; p.gearY = 0;
  set(p, 'hips', 0, 0, q * 0.03 * k * Math.sin(phase)); set(p, 'chest', -(0.2 + 0.1 * k), 0, -q * 0.05 * k * Math.sin(phase)); set(p, 'head', 0.18 + 0.1 * k, -steer * 0.35, 0);
  set(p, 'pack', 0, 0, 0); set(p, 'gear', 0, 0, 0); set(p, 'scarf', 0.05 * bob, 0, 0); set(p, 'cape', -q * (0.2 + 0.9 * k + 0.12 * k * Math.sin(3 * phase)), 0, 0);
  set(p, 'tail1', -0.1, 0, 0); set(p, 'tail2', 0, q * 0.12 * Math.sin(phase), 0); set(p, 'tail3', 0, q * 0.16 * Math.sin(phase - 0.7), 0); set(p, 'earR', 0.25 * q * k, 0, 0); set(p, 'earL', 0.25 * q * k, 0, 0);
  return p;
}
// The bike the figure sits on (figure/bike.js), in the figure's side view with the hip joint as the origin: [forward,
// up] of the crank axle, the crank's length, and the ankle's height over the pedal.
export const CRANK = { at: [1.5, -3.9], r: 0.95, sole: 1.0 };
/** Hip and knee angles that put the ankle over the pedal at crank angle f (0 = pedal forward, turning over the top and down in front). */
export function pedalLeg(f) {
  const x = CRANK.at[0] + CRANK.r * Math.cos(f), y = CRANK.at[1] - CRANK.r * Math.sin(f) + CRANK.sole;
  const d = Math.min(THIGH + ANKLE - 1e-3, Math.hypot(x, y)), a = Math.acos((THIGH * THIGH + d * d - ANKLE * ANKLE) / (2 * THIGH * d)), b = Math.acos((THIGH * THIGH + ANKLE * ANKLE - d * d) / (2 * THIGH * ANKLE));
  return [Math.atan2(x, -y) + a, -(Math.PI - b)];
}

/* ---- gestures: played once over the standing pose, eased in and out ---- */
export const GESTURES = {
  smile: { time: 1.6, face: 'happy', pose() {} },
  wave: { time: 1.9, face: 'happy', pose(p, u) { const w = Math.sin(u * TAU * 3.5); p.reachR = 0.55; set(p, 'armR', 0.35, 0, 1.95 + 0.08 * w); set(p, 'foreR', 0.1, 0, 0.45 * w + 0.35); p.head[2] = -0.1; p.chest[2] = 0.06; } },
  cheer: { time: 1.7, face: 'happy', pose(p, u) {
    const j = Math.abs(Math.sin(u * TAU)), a = 0.12 * Math.sin(u * TAU * 4);
    p.reachR = p.reachL = 0.6; set(p, 'armR', 0.2, 0, 2.1 + a); set(p, 'armL', 0.2, 0, -2.1 - a); set(p, 'foreR', 0.3, 0, 0.2); set(p, 'foreL', 0.3, 0, -0.2);
    p.lift = 3.2 * j; p.head[0] = 0.16; p.earR[0] = p.earL[0] = -0.2 * j; p.cape[0] = -0.8 * j; p.packY = 0.5 * j;
    for (const s of ['R', 'L']) { set(p, 'leg' + s, 0.25 * j, 0, s === 'R' ? 0.16 * j : -0.16 * j); set(p, 'shin' + s, -0.65 * j, 0, 0); set(p, 'foot' + s, -0.4 * j, 0, 0); }
  } },
  clap: { time: 1.8, face: 'happy', pose(p, u) { const c = 0.5 + 0.5 * Math.sin(u * TAU * 7); p.reachR = p.reachL = 0.5; for (const s of ['R', 'L']) { const k = s === 'R' ? 1 : -1; set(p, 'arm' + s, 1.25, 0, k * (0.2 + 0.3 * c)); set(p, 'fore' + s, 0.55, 0, -k * (0.75 - 0.35 * c)); } p.head[0] = 0.1; } },
  look: { time: 3.4, face: null, pose(p, u) { p.reachR = 0.75; set(p, 'armR', 2.0, 0, 0.95); set(p, 'foreR', 0.9, 0.5, -0.35); p.head[1] = 0.55 * Math.sin(u * TAU); p.chest[1] = 0.22 * Math.sin(u * TAU); p.chest[0] = -0.08; } },
  stretch: { time: 2.8, face: 'blink', pose(p, u) { const h = Math.sin(Math.PI * u); p.reachR = p.reachL = 0.9; set(p, 'armR', 0.1, 0, 2.3); set(p, 'armL', 0.1, 0, -2.3); set(p, 'foreR', 0, 0, 0.35); set(p, 'foreL', 0, 0, -0.35); p.chest[0] = 0.14 * h; p.head[0] = 0.2 * h; p.chestS = 0.03 * h; } },
};
/** How far a gesture is in: 0 → 1 → 0 over its time (0.22 s in, EASE_OUT s out); left: the seconds until a settled one has gone. */
export const EASE_OUT = 0.35, gestureWeight = (age, time, left = Infinity) => ease(age / 0.22) * ease((time - age) / EASE_OUT) * ease(left / EASE_OUT);

/** The blink: true for BLINK seconds now and then, two at once sometimes; the times follow from t and seed alone. */
export function blinking(t, seed = 0) {
  const n = Math.floor(t / 3.1 + seed), r = Math.abs(Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453) % 1, x = ((t / 3.1 + seed) % 1) * 3.1 - r * 2.4;
  return (x >= 0 && x < 0.13) || (r > 0.7 && x >= 0.26 && x < 0.38);
}

/** What a villager carries: the arms of `hold` {joint: [x, y, z]} replace the pose's, keeping its breath. */
export function holdPose(p, hold) {
  if (hold) for (const j in hold) { const h = hold[j]; set(p, j, h[0] + p.chestS * 1.5, h[1], h[2]); }
  return p;
}
