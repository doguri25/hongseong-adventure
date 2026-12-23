// The player's body: exactly one of the character's 3D figure (on foot, or on the bicycle), car/supercar GLB, slow plane,
// jet or boat, with the 꾸미기 effects as marks on the ground: the 발자국 trail behind a walker or rider and the 위치 고리 under every
// body (2D world.js). Render space comes from toRender; heading 0 = north, clockwise; vehicle models point down -Z
// (rotation.y = -heading).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toRender } from '../frame.js';
import { speedMax } from '../sim/player.js';
import { CHARACTERS, TRAILS, RINGS } from '#game/wardrobe.js';
import { outfitColors } from './outfit.js';
import { merged } from './merge.js';
import { Figure } from './figure/figure.js';
import { LOOKS } from './figure/looks.js';
import { Bike, SEAT } from './figure/bike.js';
import { createPose, mixPose, standing, runPose, idlePose, ridePose, HIP } from './figure/motion.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const CAR_LENGTH = 39, SUPERCAR_LENGTH = 40;
const TAU = Math.PI * 2;

export function radialTexture(inner, outer, middle = null) {   // middle: the colour half way out
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); if (middle) gr.addColorStop(0.5, middle); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---- the walker and the rider ---- */
// The round shade under a figure's feet: FOOT_SHADE beside the sun's shadow, 1 where the quality has none (`sunShadow`).
export const FOOT_SHADE = 0.45;
export const footShadeMaterial = () => new THREE.MeshBasicMaterial({ map: radialTexture('rgba(20,30,20,.68)', 'rgba(20,30,20,0)', 'rgba(20,30,20,.5)'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
export const discGeometry = () => new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
// `stride` eases 0 (standing) .. 1 (running) at STRIDE_IN and STRIDE_OUT: the run's pose mixes into the standing one, so
// a stop settles in about a third of a second with the feet where the last step left them, and nothing steps without
// distance. LEAN rad at most into a turn (LEAN_GAIN per rad/s at full speed), a walker WALKER_LEAN of the bike's; the bars
// turn STEER_GAIN per rad/s. A camera steeper than TILT_FROM tips the figure's spine away from it by TILT of the rest
// (figure.js tipFrom). Standing for FIDGET seconds starts a small gesture, another every FIDGET_EVERY.
const STRIDE_IN = 14, STRIDE_OUT = 9, PACE_RATE = 7, LEAN = 0.12, LEAN_GAIN = 0.04, LEAN_RATE = 10, WALKER_LEAN = 1 / 2, STEER_GAIN = 0.16, STEER = 0.45, SHADOW_DIP = 0.12;
export const TILT = 0.55, TILT_FROM = 12 * Math.PI / 180, FIDGET = 7, FIDGET_EVERY = 10;
const FIDGETS = ['look', 'wave', 'stretch'];

const share = (r) => (r > 0 ? Math.min(1, r) : 0);
/** The body's lean toward its right (rad) turning at `turnRate` (rad/s, clockwise) at `speedRatio` of top speed. */
export const lean = (turnRate, speedRatio, reduced) => (reduced ? 0 : clamp(LEAN_GAIN * (turnRate || 0) * share(speedRatio), -LEAN, LEAN));
/** How steeply the camera ({position, target}: sim/camera.js) looks down, rad; 0 without one. */
export const lookDown = (cam) => (cam?.position && cam.target ? Math.atan2(cam.position[1] - cam.target[1], Math.hypot(cam.position[0] - cam.target[0], cam.position[2] - cam.target[2])) : 0);
/** The spine's lean away from a camera looking down at `pitch`. */
export const tiltFor = (pitch) => TILT * Math.max(0, pitch - TILT_FROM);

// the way the body faces: player.facing (sim/player.js), or, for a player without one, the way it moves (null: neither)
const bodyFacing = (p) => (Number.isFinite(p.facing) ? p.facing : Math.hypot(p.vx, p.vy) > 0.6 ? Math.atan2(p.vx, -p.vy) : null);

/* ---- 꾸미기 effects (2D world.js): the 발자국 trail and the 위치 고리, drawn as marks lying on the ground ---- */
export const TRAIL_EVERY = 0.13, TRAIL_LIFE = 1.5;   // 2D: a drop every 130 ms while moving, gone after 1.5 s
const TRAIL_ALPHA = 0.8;                             // 2D globalAlpha a * .8
const TRAIL_SIZE = { walk: 12, bike: 14 };           // metres across one glyph (the explorer is 24 m tall)
const RING_RADIUS = { walk: 9, bike: 11, car: 24, supercar: 25, slowplane: 62, plane: 72, boat: 34 };
const RING_BAND = 112 / 128;                         // the ring texture's band radius, as a share of the half-size

/** The equipped effects: {trail: {glyph, color} | null, ring: colour | null}; 'default', unknown or missing -> null. */
export function wardrobeFx(equipped) {
  const t = TRAILS[equipped?.trail], r = RINGS[equipped?.ring];
  return { trail: t ? { glyph: t.glyph, color: t.color } : null, ring: r || null };
}

/**
 * One step of the trail (oldest drop first): while `dropping` a drop is left at `at` = [x, y, h, yaw, size] once more
 * than TRAIL_EVERY has passed since the last one; drops older than TRAIL_LIFE are let go. t in seconds.
 */
export function stepTrail(drops, t, at, dropping) {
  if (dropping && (!drops.length || t - drops[drops.length - 1].t > TRAIL_EVERY)) {
    drops.push({ x: at[0], y: at[1], h: at[2], yaw: at[3] || 0, size: at[4] || 0, t });
  }
  while (drops.length && t - drops[0].t >= TRAIL_LIFE) drops.shift();
  return drops;
}
export const trailAlpha = (drop, t) => clamp(1 - (t - drop.t) / TRAIL_LIFE, 0, 1) * TRAIL_ALPHA;

// white marks with a dark edge, tinted by the material colour (the edge stays dark, so it reads on any ground)
function ringTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2);
  g.lineWidth = 26; g.strokeStyle = 'rgba(10,14,26,.42)'; g.stroke();
  g.lineWidth = 13; g.strokeStyle = '#ffffff'; g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function glyphTexture(glyph) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.font = 'bold 100px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = 11; g.strokeStyle = 'rgba(10,14,26,.55)'; g.strokeText(glyph, 64, 68);
  g.fillStyle = '#ffffff'; g.fillText(glyph, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const markMaterial = (map, color) => new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
// a mark's orientation: turned so its top faces up the screen (camera yaw), tilted to the slope unless on water
const UP = new THREE.Vector3(0, 1, 0), slopeN = new THREE.Vector3(), turnQ = new THREE.Quaternion();
export function lieOnGround(q, field, x, y, flat, yaw) {
  turnQ.setFromAxisAngle(UP, -yaw);
  if (flat) return q.copy(turnQ);
  const d = 6, hx = (field.renderY(x + d, y) - field.renderY(x - d, y)) / (2 * d), hz = (field.renderY(x, y + d) - field.renderY(x, y - d)) / (2 * d);
  return q.setFromUnitVectors(UP, slopeN.set(-hx, 1, -hz).normalize()).multiply(turnQ);
}

/* ---- primitive vehicles (ported from spike/3d-naepo) ---- */
const paintMat = (hex, extra = {}) => new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08, ...extra });
const glassMat = () => new THREE.MeshPhysicalMaterial({ color: 0x1b2632, roughness: 0.05, metalness: 0.2, clearcoat: 1, envMapIntensity: 1.6 });
const darkMat = () => new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.7 });
const chromeMat = () => new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.12, metalness: 1 });
const lightMat = (hex) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: hex, emissiveIntensity: 0.4 });
const lathe = (points, segs = 20) => new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(p[0], p[1])), segs).rotateX(-Math.PI / 2);   // axis along -Z, nose forward
function wheel(r, w) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 18).rotateZ(Math.PI / 2), darkMat()), new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w * 1.04, 14).rotateZ(Math.PI / 2), chromeMat()));
  return g;
}
const shadowed = (g) => { g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return g; };

// 12.5 m wings x 9 = about 112 m wingspan; no propeller
export function makeSlowPlane() {
  const g = new THREE.Group(), body = paintMat(0xf4c430), white = paintMat(0xfbfaf4), blue = paintMat(0x2d5ea8);
  const fus = new THREE.Mesh(lathe([[0, -3.9], [0.45, -3.6], [0.72, -2.6], [0.78, -1.2], [0.7, 0.6], [0.45, 2.6], [0.22, 3.9], [0, 4.0]]), body); fus.scale.set(1, 1.05, 1);
  const stripe = new THREE.Mesh(lathe([[0.795, -1.6], [0.79, -0.2], [0.73, 0.7]]), blue);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.68, 18, 12, 0, TAU, 0, Math.PI / 2).scale(1, 0.75, 1.6), glassMat()); canopy.position.set(0, 0.55, -1.2);
  const wing = new THREE.Mesh(new RoundedBoxGeometry(12.5, 0.2, 1.7, 2, 0.08), white); wing.position.set(0, 1.05, -0.9);
  const tips = [-1, 1].map((s) => { const t = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.22, 1.72, 2, 0.08), blue); t.position.set(s * 5.7, 1.05, -0.9); return t; });
  const stab = new THREE.Mesh(new RoundedBoxGeometry(4.2, 0.12, 1.0, 2, 0.05), white); stab.position.set(0, 0.25, 3.55);
  const fin = new THREE.Mesh(new RoundedBoxGeometry(0.12, 1.5, 1.3, 2, 0.05), blue); fin.position.set(0, 1.0, 3.6); fin.rotation.x = -0.25;
  const struts = [-1, 1].map((s) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), white); m.position.set(s * 1.6, 0.25, -0.9); m.rotation.z = s * 0.95; return m; });
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 14).rotateX(-Math.PI / 2), chromeMat()); nose.position.set(0, 0, -4.25);
  const gear = [[-0.9, -0.6], [0.9, -0.6], [0, 3.2]].map(([x, z]) => { const w = wheel(0.24, 0.14); w.position.set(x, -0.95, z); return w; });
  const nl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), lightMat(0xff3030)); nl.position.set(-6.3, 1.05, -0.9);
  const nr = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), lightMat(0x30ff6a)); nr.position.set(6.3, 1.05, -0.9);
  g.add(fus, stripe, canopy, wing, ...tips, stab, fin, ...struts, nose, ...gear, nl, nr);
  g.scale.setScalar(9);
  return { group: shadowed(g) };
}

// 14.6 m fuselage x 8.5 = about 124 m long
export function makeJet() {
  const g = new THREE.Group(), white = paintMat(0xf6f7f9), blue = paintMat(0x2266c4), orange = paintMat(0xf07a2a);
  const fus = new THREE.Mesh(lathe([[0, -7.4], [0.32, -7.0], [0.75, -5.6], [1.0, -3.6], [1.05, 2.5], [0.9, 5.4], [0.6, 6.8], [0.4, 7.2]], 22), white);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 12, 0, TAU, 0, Math.PI / 2).scale(1, 0.7, 2.6), glassMat()); canopy.position.set(0, 0.62, -4.0);
  const wingGeo = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, -1.8), new THREE.Vector2(7.6, 2.4), new THREE.Vector2(7.6, 3.4), new THREE.Vector2(0, 3.2)]), { depth: 0.22, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1 }).rotateX(Math.PI / 2);
  const wings = [-1, 1].map((s) => { const w = new THREE.Mesh(wingGeo, white); w.scale.x = s; w.position.set(s * 0.6, -0.1, 0); return w; });
  const tailGeo = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(2.6, 1.6), new THREE.Vector2(2.6, 2.3), new THREE.Vector2(0, 2.0)]), { depth: 0.14, bevelEnabled: false }).rotateX(Math.PI / 2);
  const stabs = [-1, 1].map((s) => { const w = new THREE.Mesh(tailGeo, white); w.scale.x = s; w.position.set(s * 0.4, 0.1, 4.6); return w; });
  const fin = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(2.4, 3.0), new THREE.Vector2(3.3, 3.0), new THREE.Vector2(2.6, 0)]), { depth: 0.16, bevelEnabled: false }).rotateY(-Math.PI / 2), blue); fin.position.set(0.08, 0.6, 4.3);
  const band = new THREE.Mesh(lathe([[1.06, -2.6], [1.07, 1.8]], 22), blue); band.scale.set(1, 0.25, 1); band.position.y = -0.25;
  const glow = lightMat(0xff8a2a);
  const engines = [-1, 1].map((s) => {
    const e = new THREE.Group(), can = new THREE.Mesh(lathe([[0.55, -1.6], [0.62, -1.1], [0.6, 1.2], [0.45, 1.7]], 16), orange), noz = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), glow);
    noz.position.z = 1.71; e.add(can, noz); e.position.set(s * 3.2, -0.75, 1.0); return e;
  });
  g.add(fus, canopy, ...wings, ...stabs, fin, band, ...engines);
  g.scale.setScalar(8.5);
  return { group: shadowed(g), glow };
}

// A small ferry, about 50 m long, bow toward -Z.
export function makeBoat() {
  const g = new THREE.Group(), hullMat = paintMat(0xf3f1ea), blue = paintMat(0x2d5ea8), red = paintMat(0xd2483a);
  const outline = new THREE.Shape();
  outline.moveTo(0, 25); outline.bezierCurveTo(7, 14, 9, 6, 9, -6); outline.lineTo(8, -23); outline.lineTo(-8, -23); outline.lineTo(-9, -6); outline.bezierCurveTo(-9, 6, -7, 14, 0, 25);
  const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 5, bevelEnabled: false }).rotateX(-Math.PI / 2), hullMat); hull.position.y = -0.5;
  const belt = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 1.4, bevelEnabled: false }).rotateX(-Math.PI / 2), blue); belt.position.y = -0.5; belt.scale.set(1.01, 1, 1.01);
  const deck = new THREE.Mesh(new RoundedBoxGeometry(12, 4, 26, 2, 0.6), hullMat); deck.position.set(0, 7, 3);
  const bridge = new THREE.Mesh(new RoundedBoxGeometry(10, 3.4, 8, 2, 0.5), hullMat); bridge.position.set(0, 10.6, -3);
  const glass = new THREE.Mesh(new RoundedBoxGeometry(10.2, 1.4, 8.2, 2, 0.3), glassMat()); glass.position.set(0, 10.8, -3);
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2, 5, 14), red); funnel.position.set(0, 12.5, 8);
  g.add(hull, belt, deck, bridge, glass, funnel);
  return { group: shadowed(g) };
}

function makeFallbackCar(length, color) {
  const g = new THREE.Group(), body = paintMat(color);
  const lower = new THREE.Mesh(new RoundedBoxGeometry(length * 0.46, length * 0.18, length, 3, 2), body); lower.position.y = length * 0.14;
  const cabin = new THREE.Mesh(new RoundedBoxGeometry(length * 0.4, length * 0.15, length * 0.5, 3, 2), glassMat()); cabin.position.set(0, length * 0.3, length * 0.05);
  g.add(lower, cabin);
  return shadowed(g);
}

// Scale a loaded model so its length (Z extent) is `length` metres and stand it on y = 0.
function fitModel(src, length, color) {
  const m = src ? src.clone(true) : makeFallbackCar(length, color), box = new THREE.Box3().setFromObject(m), len = box.max.z - box.min.z || 1;
  const wrap = new THREE.Group(); wrap.add(m);
  m.scale.multiplyScalar(length / len);
  box.setFromObject(m); m.position.y -= box.min.y;
  return wrap;
}

// a vehicle's many parts as one or two draws; glow: a material that changes in flight, left on its own
const whole = ({ group, glow }) => ({ group: shadowed(merged(group, glow && [glow])), glow });

// equipped: state.equipped (trail, ring); waterY(x, y):
// the water surface or null (sim/player.js waterSurface), so the ring floats on water under the boat.
export class Actors {
  constructor(scene, { character = 'explorer', outfit = 'default', equipped = null, reduced = false, waterY = null } = {}) {
    this.reduced = reduced; this.sunShadow = true;   // main.js: whether the quality draws the sun's shadows
    this.waterY = waterY;
    this.group = new THREE.Group(); this.group.name = 'actors'; scene.add(this.group);
    // the body carries the figure of the chosen character, each made on first use, and the bicycle
    this.body = new THREE.Group(); this.body.name = 'body'; this.body.rotation.order = 'YXZ'; this.body.visible = false; this.group.add(this.body);
    this.figures = {}; this.figure = null; this.bike = null;
    this.gait = { mode: null, stride: 0, pace: 0, roll: 0, steer: 0, still: 0, fidget: FIDGET, fidgets: 0, x: NaN, y: NaN };
    this.poses = { run: createPose(), idle: createPose(), mixed: createPose() };
    this.outfitId = outfit; this.cheering = false;

    this.vehicles = {
      car: { group: fitModel(null, CAR_LENGTH, 0xe0453a), shadow: 48, pending: true },   // a plain car until setCar
      supercar: { group: fitModel(null, SUPERCAR_LENGTH, 0x2a6fd0), shadow: 50, pending: true },
      slowplane: { ...whole(makeSlowPlane()), shadow: 140 },
      plane: { ...whole(makeJet()), shadow: 190 },
      boat: { ...whole(makeBoat()), shadow: 0 },
    };
    for (const v of Object.values(this.vehicles)) { v.group.visible = false; v.group.rotation.order = 'YXZ'; this.group.add(v.group); }

    const tex = radialTexture('rgba(20,30,20,.55)', 'rgba(20,30,20,0)');
    this.shades = { vehicle: null, foot: footShadeMaterial() };
    this.shadow = new THREE.Mesh(discGeometry(), this.shades.vehicle = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    this.shadow.visible = false; this.group.add(this.shadow);

    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), markMaterial(ringTexture(), 0xffffff));
    this.ring.renderOrder = 2; this.ring.visible = false; this.group.add(this.ring);
    this.trail = { drops: [], meshes: [], geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glyphs: new Map(), key: '' };
    this.setCharacter(character); this.setEffects(equipped);
  }

  /** The model of a car (world/actor-assets.js loadCar) takes the plain one's place; null: that one stays. */
  setCar(mode, model) {
    const v = this.vehicles[mode];
    if (model) {
      v.group.clear(); v.group.add(...whole({ group: fitModel(model, mode === 'car' ? CAR_LENGTH : SUPERCAR_LENGTH) }).group.children);
    }
    v.pending = false;
  }

  /** The figure of a character (a CHARACTERS key), in the outfit being worn; made on first use. */
  figureOf(id) {
    let f = this.figures[id];
    if (!f) {
      f = this.figures[id] = new Figure(LOOKS[id], { gear: this.gait.mode === 'bike' ? 'helmet' : 'pith' });
      f.group.visible = false; this.body.add(f.group);
    }
    if (f.outfit !== this.outfitId) { f.outfit = this.outfitId; f.dress(outfitColors(this.outfitId, f.look.palette)); }
    return f;
  }
  setCharacter(id) {
    this.character = CHARACTERS[id] && LOOKS[id] ? id : 'explorer';
    this.figure = this.figureOf(this.character);
    for (const f of Object.values(this.figures)) f.group.visible = f === this.figure;
  }
  setOutfit(id) { this.outfitId = id; if (this.character) this.figureOf(this.character); }
  _bike() { if (!this.bike) { this.bike = new Bike(); this.bike.group.visible = false; this.body.add(this.bike.group); } return this.bike; }
  /** Make what the first ride needs ahead of time, one thing a call (the bicycle, the helmet): true while there is more. */
  prepare() {
    if (!this.bike) { this._bike(); return true; }
    const f = this.figure, gear = f.gear; f.wear('helmet'); f.wear(gear);
    return false;
  }
  /** The arrival, from the next frame: a jump with both arms up on foot, a smile on the bike, nothing in a vehicle. */
  cheer() { this.cheering = true; }

  /** Put on or take off the trail and ring (state.equipped): live, from the next frame. */
  setEffects(equipped) {
    const fx = this.fx = wardrobeFx(equipped), tr = this.trail, key = fx.trail ? fx.trail.glyph + fx.trail.color : '';
    if (fx.ring) this.ring.material.color.set(fx.ring); else this.ring.visible = false;
    if (key === tr.key) return;
    tr.key = key; tr.drops.length = 0;
    for (const m of tr.meshes) m.visible = false;
    if (!fx.trail) return;
    tr.map = tr.glyphs.get(fx.trail.glyph) || tr.glyphs.set(fx.trail.glyph, glyphTexture(fx.trail.glyph)).get(fx.trail.glyph);
    for (const m of tr.meshes) { m.material.map = tr.map; m.material.color.set(fx.trail.color); m.material.needsUpdate = true; }
  }

  // the character on foot or on the bicycle: pose, heading, lean, slope, and the spine's lean away from the camera
  _pose(player, cam, dt, t, field) {
    const g = this.gait, mode = player.mode, riding = mode === 'bike', reduced = !!this.reduced, fig = this.figure, { run, idle, mixed } = this.poses;
    const fresh = g.mode !== mode, yaw = cam?.yaw || 0, top = speedMax(player), ratio = top > 0 ? clamp((player.speed || 0) / top, 0, 1) : 0;
    // a frozen game (a dialog) keeps player.moving from its last step: the body strides only while it gets anywhere
    const moving = !!player.moving && (fresh || Math.hypot(player.x - g.x, player.y - g.y) > 1e-6);
    g.x = player.x; g.y = player.y;
    if (fresh) { fig.gesture = null; g.mode = mode; g.stride = moving ? 1 : 0; g.pace = ratio; g.roll = g.steer = 0; }
    fig.wear(riding ? 'helmet' : 'pith');
    g.stride = damp(g.stride, +moving, moving ? STRIDE_IN : STRIDE_OUT, dt);
    if (moving) g.pace = damp(g.pace, ratio, PACE_RATE, dt);
    const roll = lean(player.turnRate, ratio, reduced) * (riding ? 1 : WALKER_LEAN), steer = clamp((moving ? player.turnRate || 0 : 0) * STEER_GAIN, -STEER, STEER);
    g.roll = reduced ? 0 : damp(g.roll, roll, LEAN_RATE, dt); g.steer = damp(g.steer, steer, LEAN_RATE, dt);

    // a little life while standing about
    g.still = moving ? 0 : g.still + dt;
    if (moving) { g.fidget = FIDGET; if (FIDGETS.includes(fig.gesture?.name)) fig.settle(t); }
    else if (g.still >= g.fidget) { g.fidget += FIDGET_EVERY; if (!riding && !reduced && !fig.gesture) fig.play(FIDGETS[g.fidgets++ % FIDGETS.length], t); }

    if (this.cheering) fig.play(riding ? 'smile' : 'cheer', t);

    idlePose(idle, t, 0, reduced);
    let pose = idle;
    if (riding) {
      pose = ridePose(run, player.phase, g.pace * g.stride, g.steer, reduced);
      pose.head[1] += idle.head[1] * (1 - g.stride); pose.chestS = idle.chestS * (1 - g.stride);
    } else if (g.stride > 1e-3) { pose = mixPose(mixed, idle, runPose(run, player.phase, g.pace, reduced), g.stride); pose.sink = standing(pose); }
    fig.apply(pose, t, { still: reduced, legs: riding ? 0 : 1 - g.stride });

    const facing = bodyFacing(player) ?? yaw + Math.PI;
    fig.tipFrom(tiltFor(lookDown(cam)), facing, yaw, riding);
    const body = this.body;
    fig.group.position.set(0, riding ? SEAT[1] - HIP : 0, riding ? SEAT[2] : 0);
    let pitch = 0;
    if (riding) {
      this._bike().pose(player.phase, g.steer);
      const f = 7, sin = Math.sin(facing) * f, cos = Math.cos(facing) * f;   // the wheels follow the road's slope
      pitch = Math.atan2(field.renderY(player.x + sin, player.y - cos) - field.renderY(player.x - sin, player.y + cos), 2 * f);
    }
    if (this.bike) this.bike.group.visible = riding;
    body.rotation.set(pitch, -facing, -g.roll);
    return pose.lift;
  }

  update(player, cam, dt, t, field) {
    const [X, Z] = toRender(player.x, player.y), groundY = field.renderY(player.x, player.y), mode = player.mode;
    const walking = mode === 'walk', biking = mode === 'bike';
    this.body.visible = walking || biking; this.figure.group.visible = true;
    for (const [k, v] of Object.entries(this.vehicles)) v.group.visible = k === mode;

    let shadowSize = 0, shadowOpacity = 0.85;
    if (walking || biking) {
      const lift = this._pose(player, cam, dt, t, field);
      this.body.position.set(X, groundY, Z);
      shadowSize = walking ? 7.5 : 10; shadowOpacity = this.sunShadow ? FOOT_SHADE : 1; this.shadow.material = this.shades.foot;
      const shadow = shadowSize * (1 - SHADOW_DIP * share(lift / 1.5));   // a little smaller at the top of a step
      lieOnGround(this.shadow.quaternion, field, player.x, player.y, false, 0); this.shadow.scale.set(shadow, 1, shadow);
    } else {
      this.gait.mode = null;
      const v = this.vehicles[mode];
      if (v) {
        const g = v.group;
        g.position.set(X, mode === 'boat' ? Math.max(0, player.h) + (this.reduced ? 0 : Math.sin(t * 1.4) * 0.5) : player.h, Z);
        g.rotation.y = -player.heading;
        if (mode === 'car' || mode === 'supercar') {
          const f = 16, sin = Math.sin(player.heading), cos = Math.cos(player.heading);
          const a = field.renderY(player.x + sin * f, player.y - cos * f), b = field.renderY(player.x - sin * f, player.y + cos * f);
          g.rotation.x = Math.atan2(a - b, 2 * f);
          g.rotation.z = damp(g.rotation.z, clamp(-(player.turnRate || 0) * player.speed * 0.004, -0.06, 0.06), 6, dt);
        } else if (mode === 'slowplane' || mode === 'plane') {
          g.rotation.z = player.bank || 0;
          g.rotation.x = clamp((player.climb || 0) * 0.012, -0.25, 0.3) + (this.reduced ? 0 : Math.sin(t * 1.3) * 0.015);
          if (!this.reduced) g.position.y += Math.sin(t * 1.7) * 0.4 * clamp(player.h - groundY - 4, 0, 1);
          if (v.glow) v.glow.emissiveIntensity = 1.2 + (player.speed / (78 * 16)) * 4;
        }
        const high = Math.max(0, player.h - groundY);
        shadowSize = v.shadow * (1 + high / 200); shadowOpacity = clamp(1 - high / 400, 0.15, 1);
        this.shadow.material = this.shades.vehicle; this.shadow.rotation.set(0, -player.heading, 0); this.shadow.scale.set(shadowSize, 1, shadowSize * 0.7);
      }
    }
    this.cheering = false;
    this.shadow.visible = shadowSize > 0;
    this.shadow.material.opacity = shadowOpacity;
    this.shadow.position.set(X, groundY + 0.3, Z);
    this.updateEffects(player, cam?.yaw || 0, t, field, groundY);
  }

  /** Seen through the explorer's own eyes: nothing of them in the picture (called after update); the handlebars stay. */
  hideOwn(mode) {
    if (mode === 'bike') this.figure.group.visible = false; else this.body.visible = false;
    if (this.vehicles[mode]) this.vehicles[mode].group.visible = false;
    this.ring.visible = false; this.shadow.visible = false;
  }

  // the 위치 고리 under the body (on the water surface over water) and the 발자국 drops behind a walker or rider
  updateEffects(player, yaw, t, field, groundY) {
    const fx = this.fx, mode = player.mode;
    if (!fx.ring && !fx.trail) return;   // nothing worn (setEffects has hidden the marks)
    const wet = this.waterY ? this.waterY(player.x, player.y) : null;
    const base = wet == null ? groundY : Math.max(groundY, wet), [X, Z] = toRender(player.x, player.y);
    const radius = fx.ring && RING_RADIUS[mode];
    this.ring.visible = !!radius;
    if (radius) {
      this.ring.scale.setScalar(radius / RING_BAND);
      this.ring.position.set(X, base + 0.45, Z);
      lieOnGround(this.ring.quaternion, field, player.x, player.y, wet != null && wet >= groundY, 0);
    }
    const tr = this.trail;
    if (!fx.trail) return;
    const size = TRAIL_SIZE[mode], last = tr.drops[tr.drops.length - 1];
    // a frozen game (a dialog) keeps player.moving from its last step: only a real move leaves a drop
    const moved = !last || Math.hypot(player.x - last.x, player.y - last.y) > 1;
    stepTrail(tr.drops, t, [player.x, player.y, base, yaw, size], !!size && !!player.moving && moved);
    while (tr.meshes.length < tr.drops.length) {
      const m = new THREE.Mesh(tr.geo, markMaterial(tr.map, fx.trail.color));
      m.renderOrder = 2; m.visible = false; this.group.add(m); tr.meshes.push(m);
    }
    tr.meshes.forEach((m, i) => {
      const d = tr.drops[i];
      m.visible = !!d;
      if (!d) return;
      if (!d.q) {   // placed once, where and how it was dropped
        d.q = lieOnGround(new THREE.Quaternion(), field, d.x, d.y, false, d.yaw);
        d.at = toRender(d.x, d.y);
      }
      m.quaternion.copy(d.q); m.scale.setScalar(d.size);
      m.position.set(d.at[0], d.h + 0.35, d.at[1]);
      m.material.opacity = trailAlpha(d, t);
    });
  }
}
