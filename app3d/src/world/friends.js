// The other explorers of a class in the world: each friend's figure in their own clothes, walking or on the bicycle, or
// their car, plane or boat, where presence.js says they are. Figures are made one a frame as friends come near and share
// their geometry with everyone in the same clothes; vehicles share one merged copy of the explorer's own models. A whole
// class starts on one spot, so they are made to be cheap: fewer faces than the explorer, and only the nearest few have
// the ink outline and a shadow of their own.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toRender } from '../frame.js';
import { FACTOR } from '../sim/player.js';
import { Figure } from './figure/figure.js';
import { LOOKS } from './figure/looks.js';
import { coarser } from './figure/sculpt.js';
import { Bike, SEAT } from './figure/bike.js';
import { createPose, mixPose, standing, runPose, idlePose, ridePose, HIP } from './figure/motion.js';
import { footShadeMaterial, discGeometry, lieOnGround, tiltFor, lookDown, radialTexture } from './actors.js';
import { outfitColors } from './outfit.js';
import { characterOf, COLORS } from '../class/wire.js';

const WHITE = new THREE.Color(1, 1, 1), TAU = Math.PI * 2, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const NEAR = { walk: 1500, bike: 1500, car: 2600, supercar: 2600, boat: 3500, slowplane: 6000, plane: 7000 };   // m from the camera a friend is drawn
const TALL = { walk: 25, bike: 28, car: 22, supercar: 20, boat: 24, slowplane: 24, plane: 34 };   // m: where the name goes
export const FEW = { high: [24, 10, 8], medium: [16, 7, 4], low: [9, 4, 2] };   // the nearest figures and vehicles drawn, and how many in full, by geometry budget
const COARSE = 0.55;

// a character number -> its look; the same number, the same object (figure.js shares the geometry by the look's id)
const looks = new Map();
export function lookOf(c) {
  const { kind, color, n } = characterOf(c);
  if (!looks.has(n)) {
    const base = LOOKS[kind], hex = COLORS[color][0], dyed = hex !== null;
    looks.set(n, { ...base, id: `friend-${kind}-${color}`, palette: dyed ? { ...base.palette, ...outfitColors(hex, base.palette) } : base.palette, build: (gear) => coarser(COARSE, () => base.build(gear, dyed)) });
  }
  return looks.get(n);
}

/** The meshes of a vehicle as one mesh per picture it wears (plain colours become vertex colours): one or two draws, not twenty. */
export function merged(group) {
  const turn = group.rotation.clone(), at = group.position.clone(), out = new THREE.Group(), buckets = new Map(), shown = group.visible, c = new THREE.Color();
  group.rotation.set(0, 0, 0); group.position.set(0, 0, 0); group.updateMatrixWorld(true);
  const rootInverse = group.parent ? group.parent.matrixWorld.clone().invert() : new THREE.Matrix4();
  group.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    const m = o.material, src = o.geometry, g = new THREE.BufferGeometry();
    const plain = src.index ? src.toNonIndexed() : src, n = plain.attributes.position.count, a = new Float32Array(n * 3);
    for (const k of m.map ? ['position', 'normal', 'uv'] : ['position', 'normal']) if (plain.attributes[k]) g.setAttribute(k, plain.attributes[k].clone());
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(rootInverse.clone().multiply(o.matrixWorld));
    if (o.matrixWorld.determinant() < 0) for (const k in g.attributes) { const t = g.attributes[k], s = t.itemSize; for (let i = 0; i < n; i += 3) for (let j = 0; j < s; j++) { const x = t.array[(i + 1) * s + j]; t.array[(i + 1) * s + j] = t.array[(i + 2) * s + j]; t.array[(i + 2) * s + j] = x; } }
    c.copy(m.color || WHITE); if (m.emissive) c.lerp(m.emissive, Math.min(0.6, m.emissiveIntensity || 0) * (m.emissive.getHex() ? 1 : 0));
    const own = plain.attributes.color;
    for (let i = 0; i < n; i++) { a[i * 3] = c.r * (own ? own.getX(i) : 1); a[i * 3 + 1] = c.g * (own ? own.getY(i) : 1); a[i * 3 + 2] = c.b * (own ? own.getZ(i) : 1); }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    const key = m.map?.uuid || ''; if (!buckets.has(key)) buckets.set(key, { map: m.map || null, list: [] }); buckets.get(key).list.push(g);
  });
  for (const { map, list } of buckets.values()) out.add(new THREE.Mesh(mergeGeometries(list), new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.45, metalness: 0.1 })));
  group.rotation.copy(turn); group.position.copy(at); group.visible = shown; group.updateMatrixWorld(true);
  return out;
}

export class FriendLayer {
  /** field: heightfield; vehicles: actors.vehicles (the models to clone). */
  constructor(scene, field, vehicles, { reduced = false } = {}) {
    this.field = field; this.models = vehicles; this.reduced = reduced; this.sunShadow = true;
    this.group = new THREE.Group(); this.group.name = 'friends'; scene.add(this.group);
    this.bodies = new Map();   // friend id -> its body
    this.copies = {}; this.spare = {};   // mode -> the merged vehicle; its clones not in use
    this.shade = { geometry: discGeometry(), foot: footShadeMaterial(), ride: new THREE.MeshBasicMaterial({ map: radialTexture('rgba(20,30,20,.55)', 'rgba(20,30,20,0)'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }) };
    this.poses = { run: createPose(), idle: createPose(), mixed: createPose() };
  }

  _body(f) {
    let b = this.bodies.get(f.id);
    if (!b) {
      b = { c: -1, figure: null, bike: null, ride: null, rideMode: null, root: new THREE.Group(), shade: new THREE.Mesh(this.shade.geometry, this.shade.foot), phase: 0, stride: 0, pace: 0, x: f.x, y: f.y, e: 0, seed: (parseInt(f.id.slice(0, 4), 36) % 97) / 9.7 };
      b.root.rotation.order = 'YXZ'; b.root.visible = b.shade.visible = false; this.group.add(b.root, b.shade); this.bodies.set(f.id, b);
    }
    return b;
  }
  _figure(b, c) {   // made or, after a change of clothes, made anew
    if (b.figure) { b.root.remove(b.figure.group); free(b.figure); }
    b.figure = new Figure(lookOf(c), { seed: b.seed, share: true }); b.c = c; b.root.add(b.figure.group);
  }
  _ride(b, mode) {
    if (b.rideMode === mode) return;
    if (b.ride) { b.ride.visible = false; (this.spare[b.rideMode] ||= []).push(b.ride); b.ride = null; }
    b.rideMode = mode;
    if (!mode) return;
    const g = b.ride = this.spare[mode]?.pop() || (this.copies[mode] ||= merged(this.models[mode].group)).clone(true);
    g.rotation.order = 'YXZ'; if (!g.parent) this.group.add(g);
  }
  _drop(id) {
    const b = this.bodies.get(id);
    this._ride(b, null);
    this.group.remove(b.root, b.shade);
    if (b.figure) free(b.figure);
    if (b.bike) { b.bike.group.traverse((o) => o.skeleton?.dispose()); }
    this.bodies.delete(id);
  }

  /** friends: presence.friends (stepped this frame); cam: sim/camera.js's; budget: QUALITY key of FEW. Sets f.shown and f.top = [X, Y, Z] (the name's spot). */
  update(friends, cam, dt, t, budget = 'high') {
    for (const id of this.bodies.keys()) if (!friends.has(id)) this._drop(id);
    const [figures, rides, full] = FEW[budget] || FEW.high, near = [], [cx, , cz] = cam.position;
    for (const f of friends.values()) {
      const [X, Z] = toRender(f.x, f.y), foot = f.mode === 'walk' || f.mode === 'bike', air = f.mode === 'slowplane' || f.mode === 'plane', ground = this.field.renderY(f.x, f.y);
      const Y = air ? Math.max(ground, f.h) : f.mode === 'boat' ? Math.max(0, f.h) : ground;
      f.top = [X, Y + (TALL[f.mode] || 25), Z]; f.away = Math.hypot(X - cx, Z - cz); f.shown = false;
      if (f.away < (NEAR[f.mode] || 1500)) near.push({ f, foot, X, Y, Z, ground });
      else { const b = this.bodies.get(f.id); if (b) { b.root.visible = b.shade.visible = false; this._ride(b, null); } }
    }
    near.sort((a, b) => a.f.away - b.f.away);
    let nf = 0, nr = 0, rank = 0, made = false;
    const tilt = tiltFor(lookDown(cam)), yaw = cam.yaw || 0;
    for (const it of near) {
      const { f, foot } = it, b = this._body(f), show = foot ? nf++ < figures : nr++ < rides, moved = Math.hypot(f.x - b.x, f.y - b.y);
      b.x = f.x; b.y = f.y; b.full = rank++ < full + (b.full ? 2 : 0);   // two places of slack, so that a crowd on the move does not flicker
      f.shown = show;
      if (foot) {
        this._ride(b, null);
        if (show && (!b.figure || b.c !== f.c)) { if (made) { f.shown = false; continue; } made = true; this._figure(b, f.c); }
      }
      b.root.visible = show && foot; b.shade.visible = show && (!foot || !this.sunShadow || !b.full);
      if (!show) { this._ride(b, null); continue; }
      if (foot) this._pose(b, f, it, moved, dt, t, tilt, yaw);
      else {
        this._ride(b, this.models[f.mode] ? f.mode : 'car');
        const g = b.ride; g.visible = true; for (const m of g.children) m.castShadow = b.full; g.position.set(it.X, it.Y, it.Z);
        let pitch = 0;
        if (f.mode === 'car' || f.mode === 'supercar') pitch = this._slope(f, 16);
        g.rotation.set(pitch, -f.facing, 0);
        const s = (this.models[f.mode]?.shadow || 48) * (1 + (it.Y - it.ground) / 200);
        b.shade.material = this.shade.ride; b.shade.rotation.set(0, -f.facing, 0); b.shade.scale.set(s, 1, s * 0.7);
      }
      b.shade.position.set(it.X, it.ground + 0.3, it.Z);
    }
  }
  _slope(f, d) {
    const s = Math.sin(f.facing) * d, c = Math.cos(f.facing) * d;
    return Math.atan2(this.field.renderY(f.x + s, f.y - c) - this.field.renderY(f.x - s, f.y + c), 2 * d);
  }
  _pose(b, f, it, moved, dt, t, tilt, yaw) {
    const riding = f.mode === 'bike', fig = b.figure, { run, idle, mixed } = this.poses, moving = moved > 1e-3 && moved < 60, reduced = this.reduced;
    fig.wear(riding ? 'helmet' : 'pith');
    const [body, ink] = fig.bodies[fig.worn].children; body.castShadow = ink.visible = b.full;
    b.phase = (b.phase + (moving ? moved / (riding ? 30 : 24) : 0) * TAU) % TAU;
    b.stride = damp(b.stride, +moving, moving ? 14 : 9, dt);
    b.pace = damp(b.pace, Math.min(1, (f.speed || 0) / (78 * FACTOR[f.mode])), 6, dt);
    if (f.e !== b.e) { b.e = f.e; if (f.e && !reduced) fig.play(['', 'wave', 'clap', 'cheer'][f.e] || 'wave', t); }
    idlePose(idle, t, b.seed, reduced);
    let pose = idle;
    if (riding) pose = ridePose(run, b.phase, b.pace * b.stride, 0, reduced);
    else if (b.stride > 1e-3) { pose = mixPose(mixed, idle, runPose(run, b.phase, b.pace, reduced), b.stride); pose.sink = standing(pose); }
    fig.apply(pose, t, { still: reduced, legs: riding ? 0 : 1 - b.stride });
    fig.tipFrom(tilt, f.facing, yaw, riding);
    fig.group.position.set(0, riding ? SEAT[1] - HIP : 0, riding ? SEAT[2] : 0);
    if (riding && !b.bike) { b.bike = new Bike(); b.root.add(b.bike.group); }
    if (riding) b.bike.group.traverse((o) => { if (o.isMesh) { if (o.castShadow || o.userData.cast) { o.userData.cast = true; o.castShadow = b.full; } } });
    if (b.bike) { b.bike.group.visible = riding; if (riding) b.bike.pose(b.phase, 0); }
    b.root.position.set(it.X, it.ground, it.Z); b.root.rotation.set(riding ? this._slope(f, 7) : 0, -f.facing, 0);
    b.shade.material = this.shade.foot; lieOnGround(b.shade.quaternion, this.field, f.x, f.y, false, 0); b.shade.scale.set(7.5, 1, 7.5);
  }
  get drawn() { let n = 0; for (const b of this.bodies.values()) if (b.root.visible || b.ride?.visible) n++; return n; }
}
function free(fig) { fig.skeleton.dispose(); for (const m of [fig.bodyMat, fig.inkMat, fig.faceMat, fig.faceTex]) m.dispose(); }
