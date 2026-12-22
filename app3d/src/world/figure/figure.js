// A figure on screen: one skeleton carrying a cel-shaded body, its ink outline and the face decal; the poses come from
// figure/motion.js, the parts from figure/looks.js.
import * as THREE from 'three';
import { BONES, lookFace } from './looks.js';
import { paint } from './sculpt.js';
import { faceTexture, showFace } from './face.js';
import { toonMaterial, inkMaterial } from './materials.js';
import { JOINTS, GESTURES, createPose, mixPose, legsOf, gestureWeight, EASE_OUT, blinking } from './motion.js';

/** Bones from a [name, parent, x, y, z] list (absolute rest positions) and their skeleton, in list order. */
export function makeSkeleton(list = BONES) {
  const bones = {}, at = {};
  for (const [name, parent, x, y, z] of list) {
    const b = bones[name] = new THREE.Bone(); b.name = name; at[name] = [x, y, z];
    const p = parent ? at[parent] : [0, 0, 0];
    b.position.set(x - p[0], y - p[1], z - p[2]); b.userData.y = b.position.y;
    if (parent) bones[parent].add(b);
  }
  bones[list[0][0]].updateMatrixWorld(true);
  return { bones, skeleton: new THREE.Skeleton(list.map((b) => bones[b[0]])) };
}

const view = new THREE.Vector4(), axis = new THREE.Vector3(), tip = new THREE.Quaternion(), IDENTITY = new THREE.Matrix4();
const TIP = { chest: 0.55, head: 0.45 }, NOD = { head: 0.8 };   // how the lean away from the camera is shared above the hips (the legs hang from them); seated, the head alone
const HEAD = BONES.find((b) => b[0] === 'head'), ROUND = new THREE.Sphere(new THREE.Vector3(0, 12, 0), 24);   // any pose of any figure fits in it

/** A geometry of Sculpt on a skeleton, drawn twice: the cel-shaded body and its outline, never thinner than minPx on screen. */
export function inked(geo, skeleton, bodyMat, inkMat) {
  const body = new THREE.SkinnedMesh(geo, bodyMat), ink = new THREE.SkinnedMesh(geo, inkMat), u = inkMat.userData;
  for (const m of [body, ink]) { m.bind(skeleton, IDENTITY); m.boundingSphere = ROUND; }
  body.castShadow = true;
  ink.onBeforeRender = (renderer, scene, camera) => { u.px.value = u.minPx * 2 / (camera.projectionMatrix.elements[5] * renderer.getCurrentViewport(view).w); };
  return [body, ink];
}

// looks that are never repainted (the villagers) share their geometry and face sheet between figures
const shared = new Map();
const once = (key, make) => { if (!shared.has(key)) shared.set(key, make()); return shared.get(key); };
export const isBuilt = (look, gear) => shared.has(`${look.id}/${gear}`);

export class Figure {
  /**
   * look: one of LOOKS (figure/looks.js) or FOLK (figure/folk.js); gear: what is on the head ('pith', 'helmet');
   * seed: sets its idle apart from the others'; share: use the geometry other figures of this look use (no `dress`).
   */
  constructor(look, { gear = look.gear || 'pith', seed = 0, share = false } = {}) {
    this.look = look; this.id = look.id; this.seed = seed; this.share = share;
    this.group = new THREE.Group(); this.group.name = 'figure-' + look.id;
    const { bones, skeleton } = makeSkeleton();
    this.bones = bones; this.skeleton = skeleton; this.group.add(bones.root);
    this.bodyMat = toonMaterial({ vertexColors: true }); this.inkMat = inkMaterial();
    this.palette = look.palette; this.vested = false; this.bodies = {};
    this.wear(gear);
    this.faceTex = share ? once('face/' + look.id, () => faceTexture(look.face, look.faceSize)).clone() : faceTexture(look.face, look.faceSize);
    this.faceMat = toonMaterial({ map: this.faceTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const face = new THREE.Mesh(share ? once('decal/' + look.id, () => lookFace(look)) : lookFace(look), this.faceMat);
    face.position.set(-HEAD[2], -HEAD[3], -HEAD[4]); face.renderOrder = 1; bones.head.add(face);
    this.gesture = null; this.act = createPose(); this.mixed = createPose(); this.expression('open');
  }

  /** Put headgear on; each geometry is made on first use and kept. */
  wear(gear) {
    this.gear = gear;
    const key = gear + (this.vested && this.look.vests ? '+vest' : '');
    if (key === this.worn) return;
    this.worn = key;
    if (!this.bodies[key]) {
      const make = () => paint(this.look.build(gear, this.vested), this.palette), g = this.bodies[key] = new THREE.Group();
      g.add(...inked(this.share ? once(`${this.id}/${gear}`, make) : make(), this.skeleton, this.bodyMat, this.inkMat));
      this.group.add(g);
    }
    for (const [k, g] of Object.entries(this.bodies)) g.visible = k === key;
  }

  /** Repaint the clothes: `colors` {slot: hex} over the look's own palette ({} = as drawn). */
  dress(colors = {}) {
    this.palette = { ...this.look.palette, ...colors }; this.vested = Object.keys(colors).length > 0;
    for (const g of Object.values(this.bodies)) paint(g.children[0].geometry, this.palette);
    this.wear(this.gear);
  }

  expression(name) { if (this.shown !== name) { this.shown = name; showFace(this.faceTex, name); } }

  /** Play a gesture (GESTURES) from time t on; one already playing gives way. */
  play(name, t) { this.gesture = GESTURES[name] ? { name, at: t } : null; }

  /** Let the gesture being played fade out from now, over EASE_OUT s, from wherever it is. */
  settle(t) { const g = this.gesture; if (g) g.until ??= t + EASE_OUT; }

  /**
   * Set the bones from `pose` (figure/motion.js), with the gesture and the blink on top. still: neither (움직임 줄이기);
   * legs: how much of a gesture reaches the legs and the ground (0 while running or riding); face: the expression.
   */
  apply(pose, t, { still = false, face = 'open', legs = 1 } = {}) {
    let p = pose, look = face;
    const g = this.gesture && !still ? GESTURES[this.gesture.name] : null, age = g ? t - this.gesture.at : 0, left = (g && this.gesture.until || Infinity) - t;
    if (g && age >= 0 && age < g.time && left > 0) {
      mixPose(this.act, pose, pose, 0); g.pose(this.act, age / g.time);
      if (legs < 1) legsOf(this.act, pose, legs);
      p = mixPose(this.mixed, pose, this.act, gestureWeight(age, g.time, left));
      if (g.face && age > 0.12 && age < g.time - 0.25 && left > 0.25) look = g.face;
    } else this.gesture = null;
    if (look === 'open' && !still && blinking(t, this.seed)) look = 'blink';
    this.expression(look);
    const B = this.bones;
    for (const j of JOINTS) { const r = p[j]; B[j].rotation.set(r[0], r[1], r[2], 'YXZ'); }
    B.root.position.y = p.lift; B.hips.position.y = B.hips.userData.y - p.sink;
    B.armR.scale.set(1, 1 + p.reachR, 1); B.armL.scale.set(1, 1 + p.reachL, 1);
    B.pack.position.y = B.pack.userData.y + p.packY; B.gear.position.y = B.gear.userData.y + p.gearY;
    B.chest.scale.set(1 + p.chestS * 0.6, 1 + p.chestS, 1 + p.chestS); B.head.scale.set(1 / (1 + p.chestS * 0.6), 1 / (1 + p.chestS), 1 / (1 + p.chestS));
  }

  /**
   * Lean the spine away from a high camera by `angle`, so the face and the back stay in view under the hat; the feet stay
   * put. facing: the figure's heading, yaw: the camera's (both 0 = north, clockwise). seated: the head alone.
   */
  tipFrom(angle, facing, yaw, seated = false) {
    if (!angle) return;
    const a = yaw - facing;   // the camera's forward in the figure's own frame: (sin a, 0, -cos a)
    axis.set(-Math.cos(a), 0, -Math.sin(a));
    const share = seated ? NOD : TIP;
    for (const b in share) this.bones[b].quaternion.premultiply(tip.setFromAxisAngle(axis, angle * share[b]));
  }
}
