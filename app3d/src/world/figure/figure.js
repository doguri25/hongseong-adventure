// A figure on screen: one skeleton carrying a cel-shaded body, its ink outline and the face decal; the poses come from
// figure/motion.js, the parts from figure/looks.js.
import * as THREE from 'three';
import { BONES, LOOKS, lookFace } from './looks.js';
import { paint } from './sculpt.js';
import { faceTexture, showFace } from './face.js';
import { toonMaterial, inkMaterial } from './materials.js';
import { JOINTS, GESTURES, createPose, mixPose, gestureWeight, blinking } from './motion.js';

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
const TIP = { hips: 0.3, chest: 0.25, head: 0.45 };   // how the lean toward the viewer is shared along the spine

/** A geometry of Sculpt on a skeleton, drawn twice: the cel-shaded body and its outline, never thinner than minPx on screen. */
export function inked(geo, skeleton, bodyMat, inkMat) {
  const body = new THREE.SkinnedMesh(geo, bodyMat), ink = new THREE.SkinnedMesh(geo, inkMat), u = inkMat.userData;
  for (const m of [body, ink]) { m.bind(skeleton, IDENTITY); m.frustumCulled = false; }
  body.castShadow = true;
  ink.onBeforeRender = (renderer, scene, camera) => { u.px.value = u.minPx * 2 / (camera.projectionMatrix.elements[5] * renderer.getCurrentViewport(view).w); };
  return [body, ink];
}

export class Figure {
  /** id: a key of LOOKS; gear: what is on the head ('pith', 'helmet'); seed: sets its idle apart from the others'. */
  constructor(id, { gear = 'pith', seed = 0 } = {}) {
    const look = this.look = LOOKS[id];
    this.id = id; this.seed = seed;
    this.group = new THREE.Group(); this.group.name = 'figure-' + id;
    const { bones, skeleton } = makeSkeleton();
    this.bones = bones; this.skeleton = skeleton; this.group.add(bones.root);
    this.bodies = {}; this.bodyMat = toonMaterial({ vertexColors: true }); this.inkMat = inkMaterial();
    this.palette = look.palette;
    this.wear(gear);
    this.faceTex = faceTexture(look.face);
    this.faceMat = toonMaterial({ map: this.faceTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const h = BONES.find((b) => b[0] === 'head'), face = new THREE.Mesh(lookFace(look), this.faceMat);
    face.position.set(-h[2], -h[3], -h[4]); face.renderOrder = 1; bones.head.add(face);
    this.gesture = null; this.pose = createPose(); this.act = createPose(); this.expression('open');
  }

  /** Put headgear on: each geometry is made on first use and kept. */
  wear(gear) {
    if (this.gear === gear) return;
    this.gear = gear;
    if (!this.bodies[gear]) {
      const geo = paint(this.look.build(gear), this.palette), g = new THREE.Group();
      g.add(...inked(geo, this.skeleton, this.bodyMat, this.inkMat));
      this.bodies[gear] = g; this.group.add(g);
    }
    for (const [k, g] of Object.entries(this.bodies)) g.visible = k === gear;
  }

  /** Repaint the clothes: `colors` {slot: hex} over the look's own palette. */
  dress(colors) {
    this.palette = { ...this.look.palette, ...colors };
    for (const g of Object.values(this.bodies)) paint(g.children[0].geometry, this.palette);
  }

  expression(name) { if (this.shown !== name) { this.shown = name; showFace(this.faceTex, name); } }

  /** Play a gesture (GESTURES) from now; one already playing gives way. */
  play(name, t) { this.gesture = GESTURES[name] ? { name, at: t } : null; }

  /** Set the bones from `pose` (figure/motion.js), with the gesture and the blink on top. still: neither (움직임 줄이기). */
  apply(pose, t, { still = false, face = 'open' } = {}) {
    let p = pose, look = face;
    const g = this.gesture && !still ? GESTURES[this.gesture.name] : null, age = g ? t - this.gesture.at : 0;
    if (g && age >= 0 && age < g.time) {
      mixPose(this.act, pose, pose, 0); g.pose(this.act, age / g.time);
      p = mixPose(this.pose, pose, this.act, gestureWeight(age, g.time));
      if (g.face && age > 0.12 && age < g.time - 0.25) look = g.face;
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
   * put. facing: the figure's heading, yaw: the camera's (both 0 = north, clockwise).
   */
  tipFrom(angle, facing, yaw) {
    if (!angle) return;
    const a = yaw - facing;   // the camera's forward in the figure's own frame: (sin a, 0, -cos a)
    axis.set(-Math.cos(a), 0, -Math.sin(a));
    for (const [b, k] of Object.entries(TIP)) this.bones[b].quaternion.premultiply(tip.setFromAxisAngle(axis, angle * k));
  }
}
