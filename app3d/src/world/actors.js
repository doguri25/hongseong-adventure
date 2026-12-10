// The player's body: exactly one of walk sprite (character sheet), bike sprite, car/supercar GLB, slow plane, jet or boat,
// with the 꾸미기 effects as marks on the ground: the 발자국 trail behind a walker or rider and the 위치 고리 under every
// body (2D world.js). Render space comes from toRender; heading 0 = north, clockwise; vehicle models point down -Z
// (rotation.y = -heading).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toRender } from '../frame.js';
import { speedMax } from '../sim/player.js';
import { CHARACTERS, OUTFIT_FILTERS, TRAILS, RINGS } from '#game/wardrobe.js';
import { outfitMatrix, applyOutfit } from './outfit.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const DIRS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
export const EXPLORER_HEIGHT = 24, BIKE_HEIGHT = 25, CAR_LENGTH = 39, SUPERCAR_LENGTH = 40;
const TAU = Math.PI * 2;
const wrapAngle = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

export function radialTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Show one cell of a sheet on a sprite whose pivot (the feet) sits at the sprite's anchor.
export function showCell(sprite, texture, size, cell, heightMetres) {
  const [x, y, w, h] = cell.rect;
  texture.offset.set(x / size[0], 1 - (y + h) / size[1]);
  texture.repeat.set(w / size[0], h / size[1]);
  sprite.scale.set((w / cell.cellHeight) * heightMetres, (h / cell.cellHeight) * heightMetres, 1);
  sprite.center.set((cell.pivot[0] - x) / w, (y + h - cell.pivot[1]) / h);
}

/* ---- the walker and the rider on screen: the sheet row, the stride frame, and a little life on top ---- */
// A row stays until the body is more than DIR_HYSTERESIS past the edge of its 45° slice, so a road along the line between
// two rows, or a slowly turning camera, does not flicker between them. A stop holds the last stride frame up to STOP_HOLD
// (so the stand frame is up within 0.25 s at any frame time the main loop allows, dt <= 0.05) and `settle` eases from 0
// to 1 at SETTLE_RATE: the step bounce eases down and the breathing eases in. The caps: BOUNCE metres at full speed,
// BREATH of the height at BREATH_HZ, LEAN rad (LEAN_GAIN per rad/s of turn at full speed, eased at LEAN_RATE); the walker
// leans WALKER_LEAN of the bike; the shadow shrinks by up to SHADOW_DIP at the top of a step. 움직임 줄이기 (reduced)
// turns all of it off; the frames still follow the distance walked.
export const DIR_HYSTERESIS = 8 * Math.PI / 180, STOP_HOLD = 0.2;
const SETTLE_RATE = 12, BOUNCE = 0.8, BREATH = 0.012, BREATH_HZ = 0.35, LEAN = 0.12, LEAN_GAIN = 0.04, LEAN_RATE = 10, WALKER_LEAN = 1 / 3, SHADOW_DIP = 0.06;

/**
 * The sheet row (an index into DIRS) for a body facing `facing` (sim heading: 0 = north, clockwise) under a camera at
 * `camYaw`, on screen as pickDirection has always placed it. The row on show, `current`, is kept until the screen angle
 * is more than 22.5° + DIR_HYSTERESIS from its centre; with no row yet, the nearest one.
 */
export function sheetDir(facing, camYaw, current) {
  const vx = Math.sin(facing), vy = -Math.cos(facing);
  const sx = vx * Math.cos(camYaw) + vy * Math.sin(camYaw), fwd = vx * Math.sin(camYaw) - vy * Math.cos(camYaw);
  const a = Math.atan2(-fwd, sx);   // on screen: 0 = right ('e'), +π/2 = down ('s')
  const held = Number.isInteger(current) && current >= 0 && current < DIRS.length;
  if (held && Math.abs(wrapAngle(a - current * Math.PI / 4)) <= Math.PI / 8 + DIR_HYSTERESIS) return current;
  return (Math.round(a / (Math.PI / 4)) + 8) % 8;
}

// `stride`: the frame the phase shows. Moving, that is the frame. On a stop the last one holds until the stand frame
// comes up in the stride or STOP_HOLD has passed, then the stand frame: no frame is on screen for a single rendered frame
// and nothing steps without distance. state: {frame, held, settle}, kept between calls (null fields start it fresh).
function holdPose(state, moving, stride, stand, dt, reduced) {
  if (moving) { state.frame = stride; state.held = 0; }
  else if (state.frame == null || stride === stand || (state.held = (state.held || 0) + dt) >= STOP_HOLD - 1e-9) state.frame = stand;
  const goal = moving ? 0 : 1;
  state.settle = reduced || state.settle == null ? goal : damp(state.settle, goal, SETTLE_RATE, dt);
  return { frame: state.frame, settle: state.settle };
}
/** The walker's frame in its row (the phase's quarter while moving, 1 standing) and the stop's settle (0 moving .. 1). */
export function walkPose(state, { moving, phase, dt, reduced }) {
  return holdPose(state, !!moving, Math.floor((((phase % TAU) + TAU) % TAU) / (Math.PI / 2)) % 4, 1, dt, reduced);
}
/** The rider's pedal frame (1 while sin(phase) < 0, 0 standing) and the settle, as walkPose. */
export function pedalPose(state, { moving, phase, dt, reduced }) {
  return holdPose(state, !!moving, Math.sin(phase) < 0 ? 1 : 0, 0, dt, reduced);
}

const share = (r) => (r > 0 ? Math.min(1, r) : 0);
/** The step bounce in metres: two bumps per stride cycle, up to BOUNCE at full speed (speedRatio 1). */
export const bounce = (phase, speedRatio, reduced) => (reduced ? 0 : BOUNCE * share(speedRatio) * Math.abs(Math.sin(phase)));
/** The breathing, a factor on the height: BREATH either way at BREATH_HZ; `seed` shifts it. */
export const breath = (t, seed, reduced) => (reduced ? 1 : 1 + BREATH * Math.sin(TAU * BREATH_HZ * t + seed));
/** The body's lean toward its right (rad) turning at `turnRate` (rad/s, clockwise) at `speedRatio` of top speed. */
export const lean = (turnRate, speedRatio, reduced) => (reduced ? 0 : clamp(LEAN_GAIN * (turnRate || 0) * share(speedRatio), -LEAN, LEAN));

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
function lieOnGround(q, field, x, y, flat, yaw) {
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

// assets: world/actor-assets.js loadActorAssets (walk holds the walking sheets loaded so far; loadWalk(key) brings the
// others on first use). equipped: state.equipped (trail, ring); waterY(x, y): the water surface or null
// (sim/player.js waterSurface), so the ring floats on water under the boat.
export class Actors {
  constructor(scene, assets, { character = 'explorer', outfit = 'default', equipped = null, reduced = false, waterY = null } = {}) {
    this.reduced = reduced;
    this.assets = assets; this.waterY = waterY;
    this.group = new THREE.Group(); this.group.name = 'actors'; scene.add(this.group);
    this.outfit = new THREE.Matrix3();
    this.dir = 's'; this.row = null;              // the sheet row on show (sheetDir); 's' until the body has a way to face
    this.poses = { walk: {}, bike: {} };          // walkPose / pedalPose state
    this.body = null;                             // the walking or riding sprite shown last frame
    this.character = 'explorer';
    this.walkers = {};
    this.shownWalker = null;   // the walker on screen: kept while the chosen character's sheet is still loading
    for (const [mode, sheet] of Object.entries(assets.walk)) this._addWalker(mode, sheet);
    const bikeMat = new THREE.SpriteMaterial({ map: assets.bike.texture, alphaTest: 0.45, fog: true });
    this.bike = { sprite: new THREE.Sprite(bikeMat), sheet: assets.bike }; this.bike.sprite.renderOrder = 3; this.bike.sprite.visible = false;
    this.group.add(this.bike.sprite);

    this.vehicles = {
      car: { group: fitModel(assets.car, CAR_LENGTH, 0xe0453a), shadow: 48 },
      supercar: { group: fitModel(assets.supercar, SUPERCAR_LENGTH, 0x2a6fd0), shadow: 50 },
      slowplane: { ...makeSlowPlane(), shadow: 140 },
      plane: { ...makeJet(), shadow: 190 },
      boat: { ...makeBoat(), shadow: 0 },
    };
    for (const v of Object.values(this.vehicles)) { v.group.visible = false; v.group.rotation.order = 'YXZ'; this.group.add(v.group); }

    const tex = radialTexture('rgba(20,30,20,.55)', 'rgba(20,30,20,0)');
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    this.shadow.visible = false; this.group.add(this.shadow);

    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), markMaterial(ringTexture(), 0xffffff));
    this.ring.renderOrder = 2; this.ring.visible = false; this.group.add(this.ring);
    this.trail = { drops: [], meshes: [], geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glyphs: new Map(), key: '' };
    this.setCharacter(character); this.setOutfit(outfit); this.setEffects(equipped);
  }

  _addWalker(mode, sheet) {
    const mat = applyOutfit(new THREE.SpriteMaterial({ map: sheet.texture, alphaTest: 0.45, fog: true }), this.outfit);
    const sprite = new THREE.Sprite(mat); sprite.renderOrder = 3; sprite.visible = false;
    this.group.add(sprite);
    return (this.walkers[mode] = { sprite, sheet });
  }
  /** The walker for a sheet key (CHARACTERS[*].mode), loading its sheet on first use; resolves null if it cannot load. */
  loadWalker(key) {
    if (this.walkers[key]) return Promise.resolve(this.walkers[key]);
    if (!this.assets.loadWalk) return Promise.resolve(null);
    return this.assets.loadWalk(key).then((sheet) => (sheet ? this.walkers[key] || this._addWalker(key, sheet) : null), () => null);
  }

  // a character whose sheet is not in yet shows once it has loaded; until then the explorer keeps its old look
  setCharacter(id) { this.character = CHARACTERS[id] ? id : 'explorer'; this.loadWalker(CHARACTERS[this.character].mode); }
  setOutfit(id) { this.outfit.set(...outfitMatrix(OUTFIT_FILTERS[id] || 'none')); this.outfitId = id; }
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

  // the sheet direction follows how the body faces on screen (camera yaw), as the 2D game picks it from the map, held
  // against flicker by sheetDir's hysteresis
  pickDirection(player, yaw) {
    const f = bodyFacing(player);
    if (f !== null) this.row = sheetDir(f, yaw, this.row);
    this.dir = DIRS[this.row ?? 2];
    return this.row ?? 2;
  }

  update(player, cam, dt, t, field) {
    const [X, Z] = toRender(player.x, player.y), groundY = field.renderY(player.x, player.y), mode = player.mode;
    const walking = mode === 'walk', biking = mode === 'bike';
    for (const w of Object.values(this.walkers)) w.sprite.visible = false;
    this.bike.sprite.visible = false;
    for (const [k, v] of Object.entries(this.vehicles)) v.group.visible = k === mode;

    let shadowSize = 0, shadowOpacity = 0.85;
    if (walking || biking) {
      const yaw = cam?.yaw || 0, row = this.pickDirection(player, yaw), moving = !!player.moving, reduced = !!this.reduced;
      const top = speedMax(player), ratio = top > 0 ? clamp((player.speed || 0) / top, 0, 1) : 0;
      const body = walking ? (this.shownWalker = this.walkers[CHARACTERS[this.character].mode] || this.shownWalker || Object.values(this.walkers)[0]) : this.bike;
      const sprite = body.sprite, state = this.poses[walking ? 'walk' : 'bike'], fresh = sprite !== this.body;
      this.body = sprite;
      if (fresh) { state.frame = null; state.settle = null; }   // just come on screen (a mode or character change)
      const pose = (walking ? walkPose : pedalPose)(state, { moving, phase: player.phase, dt, reduced });
      showCell(sprite, body.sheet.texture, body.sheet.size, body.sheet.cells[row * (walking ? 4 : 2) + pose.frame], walking ? EXPLORER_HEIGHT : BIKE_HEIGHT);
      // the walker's steps bounce (the bike's wheels stay on the road), easing down as the body settles on a stop
      const lift = walking ? bounce(player.phase, ratio, reduced) * (1 - pose.settle) : 0;
      sprite.position.set(X, groundY - 0.15 + lift, Z); sprite.visible = true;
      // breathing while standing, eased in by the settle; the width gives back what the height takes, keeping the area
      const b = 1 + (breath(t, 0, reduced) - 1) * pose.settle;
      sprite.scale.x *= 2 - b; sprite.scale.y *= b;
      // the lean into a turn, as much of it as lies across the screen (the body's right is screen right by
      // cos(facing - yaw); a positive rotation turns the sprite anticlockwise, about its centre at the feet)
      const f = bodyFacing(player), roll = -lean(player.turnRate, ratio, reduced) * (walking ? WALKER_LEAN : 1) * (f === null ? 0 : Math.cos(f - yaw));
      sprite.material.rotation = reduced ? 0 : fresh ? roll : damp(sprite.material.rotation, roll, LEAN_RATE, dt);
      shadowSize = walking ? 8.5 : 11;
      const shadow = shadowSize * (1 - SHADOW_DIP * lift / BOUNCE);   // a little smaller at the top of a step
      this.shadow.rotation.y = 0; this.shadow.scale.set(shadow, 1, shadow);
    } else {
      this.body = null;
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
        this.shadow.rotation.y = -player.heading; this.shadow.scale.set(shadowSize, 1, shadowSize * 0.7);
      }
    }
    this.shadow.visible = shadowSize > 0;
    this.shadow.material.opacity = shadowOpacity;
    this.shadow.position.set(X, groundY + 0.3, Z);
    this.updateEffects(player, cam?.yaw || 0, t, field, groundY);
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
