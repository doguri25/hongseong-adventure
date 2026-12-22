import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {}, width: 10 })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };
const { LOOKS, BONES } = await import('../src/world/figure/looks.js');
const { FOLK } = await import('../src/world/figure/folk.js');
const { Figure, isBuilt } = await import('../src/world/figure/figure.js');
const { Bike, GRIP, SEAT } = await import('../src/world/figure/bike.js');
const { paint } = await import('../src/world/figure/sculpt.js');
const M = await import('../src/world/figure/motion.js');
const { createNpcs } = await import('#game/npcs.js');
const { PLACES } = await import('#game/content.js');

const TAU = Math.PI * 2, near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const copy = (p) => JSON.parse(JSON.stringify(p));

function checkGeometry(g, label, bones, max) {
  const n = g.attributes.position.count;
  for (const k of ['position', 'normal', 'color', 'skinWeight', 'ink']) assert.ok(g.attributes[k].count === n && g.attributes[k].array.every(Number.isFinite), `${label}: ${k}`);
  assert.ok(g.index.array.every((i) => i >= 0 && i < n), `${label}: indices`);
  assert.ok(g.attributes.skinIndex.array.every((i) => i < bones), `${label}: bones`);
  const N = g.attributes.normal;
  for (let i = 0; i < n; i++) assert.ok(Math.hypot(N.getX(i), N.getY(i), N.getZ(i)) > 0.5, `${label}: the normal of ${i}`);
  const w = g.attributes.skinWeight.array;
  for (let i = 0; i < n; i++) assert.ok(near(w[i * 4] + w[i * 4 + 1], 1, 1e-6) && w[i * 4] >= 0 && w[i * 4 + 1] >= 0, `${label}: weights of ${i}`);
  assert.ok(g.index.count / 3 <= max, `${label}: ${g.index.count / 3} triangles`);
  g.computeBoundingBox();
  return g.boundingBox;
}

test('every character in every headgear, and all twelve villagers, build whole and within budget', () => {
  for (const look of Object.values(LOOKS)) for (const gear of ['pith', 'helmet']) for (const vest of look.vests ? [false, true] : [false]) {
    const b = checkGeometry(paint(look.build(gear, vest), look.palette), `${look.id} ${gear}`, BONES.length, 25000);
    assert.ok(Math.abs(b.min.y) < 0.2 && b.max.y > 21 && b.max.y < 26, `${look.id} ${gear}: ${b.min.y}..${b.max.y} m tall`);
  }
  assert.equal(Object.keys(FOLK).length, 12);
  for (const look of Object.values(FOLK)) {
    const b = checkGeometry(paint(look.build(), look.palette), look.id, BONES.length, 14000);
    assert.ok(Math.abs(b.min.y) < 0.2 && b.max.y > 21 && b.max.y < 27, `${look.id}: ${b.min.y}..${b.max.y}`);
    for (const j in look.hold || {}) assert.ok(M.JOINTS.includes(j), `${look.id} holds with ${j}`);
  }
  const bike = new Bike();
  checkGeometry(bike.group.children.find((c) => c.isSkinnedMesh).geometry, 'bike', 32, 14000);
});

test('every villager of the game has a figure of its own drawing', () => {
  const mapped = PLACES.filter((p) => !p.remote).map((p) => ({ ...p, point: [(p.lon - 126.4) * 89000, (36.69 - p.lat) * 111320] }));
  for (const n of createNpcs(mapped, { nearest: () => null })) assert.ok(FOLK[n.sprite], `${n.id}: ${n.sprite}`);
});

// the lowest point of the boots as they are drawn: the skinned mesh itself
function lowest(f) {
  const body = Object.values(f.bodies).find((g) => g.visible).children[0], P = body.geometry.attributes.position, v = new THREE.Vector3();
  f.group.updateMatrixWorld(true); f.skeleton.update();
  f.low ||= Array.from({ length: P.count }, (_, i) => i).filter((i) => P.getY(i) < 3.2);
  let y = Infinity;
  for (const i of f.low) { v.fromBufferAttribute(P, i); body.applyBoneTransform(i, v); y = Math.min(y, v.y); }
  return y;
}

test('running, the drawn boots stand on the ground at every phase and pace, neither in it nor over it', () => {
  const p = M.createPose(), q = M.createPose(), m = M.createPose();
  for (const look of Object.values(LOOKS)) {
    const f = new Figure(look);
    for (const calm of [false, true]) for (const pace of [0, 0.4, 0.75, 1]) for (let k = 0; k < 24; k++) {
      f.apply(M.runPose(p, k / 24 * TAU, pace, calm), 0, { still: true });
      const y = lowest(f) - p.lift;
      assert.ok(y > -0.35 && y < 0.35, `${look.id} calm ${calm} pace ${pace} phase ${k}/24: ${y.toFixed(2)} m`);
    }
    // and while the run fades into standing
    for (const w of [0.25, 0.5, 0.75]) for (let k = 0; k < 12; k++) {
      M.mixPose(m, M.idlePose(q, 1, 0, true), M.runPose(p, k / 12 * TAU, 1, true), w); m.sink = M.standing(m); f.apply(m, 0, { still: true });
      const y = lowest(f); assert.ok(y > -0.35 && y < 0.35, `${look.id} ${w} of the run, phase ${k}/12: ${y.toFixed(2)} m`);
    }
  }
});

test('runPose: the legs half a cycle apart, the knees bending back, no jump where the phase wraps', () => {
  const p = M.createPose(), q = M.createPose();
  for (let f = 0; f < TAU; f += 0.05) for (const pace of [0, 0.3, 1, 1.6]) {
    M.runPose(p, f, pace); M.runPose(q, f + Math.PI, pace);
    for (const [a, b] of [['legR', 'legL'], ['shinR', 'shinL'], ['armR', 'armL']]) assert.ok(near(p[a][0], q[b][0]), `${a} at ${f} is ${b} half a cycle on`);
    assert.ok(p.shinR[0] <= 0 && p.shinL[0] <= 0, 'knees bend back only');
    assert.ok(p.lift >= 0 && p.lift <= 1.5 + 1e-9);
    // it wraps without a jump
    M.runPose(q, f + TAU, pace);
    for (const j of M.JOINTS) for (let i = 0; i < 3; i++) assert.ok(near(p[j][i], q[j][i], 1e-9));
  }
});

test('calm poses move the limbs alone', () => {
  const p = M.createPose(), still = ['hips', 'pack', 'tail1', 'tail2', 'tail3', 'scarf', 'earR', 'earL'];
  for (let f = 0; f < TAU; f += 0.1) {
    M.runPose(p, f, 1, true);
    assert.equal(p.lift, 0); assert.ok(near(p.hips[1], 0) && near(p.chest[1], 0) && near(p.chest[2], 0));
    for (const j of still) for (const v of p[j]) assert.ok(near(v, 0), `${j} ${v}`);
  }
  const a = copy(M.idlePose(p, 1, 0, true)), b = copy(M.idlePose(p, 77.7, 0, true));
  assert.deepEqual(a, b, 'standing still is still');
});

test('riding: ankles on the pedals all the way round, knees forward, hands at the grips', () => {
  for (let f = 0; f < TAU; f += 0.05) {
    const [thigh, knee] = M.pedalLeg(f);
    const x = M.THIGH * Math.sin(thigh) + M.ANKLE * Math.sin(thigh + knee), y = -(M.THIGH * Math.cos(thigh) + M.ANKLE * Math.cos(thigh + knee));
    assert.ok(near(x, M.CRANK.at[0] + M.CRANK.r * Math.cos(f), 0.02) && near(y, M.CRANK.at[1] - M.CRANK.r * Math.sin(f) + M.CRANK.sole, 0.02), `crank ${f}: ${x}, ${y}`);
    assert.ok(knee < 0 && thigh > 0, 'the knee points forward');
  }
  const f = new Figure(LOOKS.explorer, { gear: 'helmet' }), hand = new THREE.Vector3(), p = M.createPose();
  f.group.position.set(0, SEAT[1] - M.HIP, SEAT[2]);
  for (let a = 0; a < TAU; a += 0.4) {
    f.apply(M.ridePose(p, a, 0.5, 0), 0, { still: true }); f.group.updateMatrixWorld(true);
    hand.set(0, -2.3, 0).applyMatrix4(f.bones.foreR.matrixWorld);
    assert.ok(hand.distanceTo(new THREE.Vector3(...GRIP)) < 1.6, `hand ${hand.toArray().map((v) => v.toFixed(2))} at the grip ${GRIP}`);
  }
});

test('gestures begin and end at the pose they are played over; blinks are short and rare', () => {
  const p = M.createPose(), f = new Figure(LOOKS.boy);
  for (const [name, g] of Object.entries(M.GESTURES)) {
    assert.ok(near(M.gestureWeight(0, g.time), 0) && near(M.gestureWeight(g.time, g.time), 0) && near(M.gestureWeight(g.time / 2, g.time), 1), name);
    M.idlePose(p, 3); f.play(name, 10);
    f.apply(p, 10 + g.time / 2); assert.ok(f.gesture, name);
    f.apply(p, 10 + g.time + 0.01); assert.equal(f.gesture, null, `${name} is over`);
    for (const j of ['armR', 'legL', 'head']) for (const [i, k] of ['x', 'y', 'z'].entries()) assert.ok(near(f.bones[j].rotation[k], p[j][i]), `${name}: ${j}.${k}`);
  }
  f.play('nothing', 0); assert.equal(f.gesture, null);
  for (const seed of [0, 1.3, 27]) {
    let shut = 0, run = 0, longest = 0;
    for (let t = 0; t < 300; t += 0.01) { if (M.blinking(t, seed)) { shut++; longest = Math.max(longest, ++run); } else run = 0; }
    assert.ok(shut / 30000 > 0.02 && shut / 30000 < 0.09, `shut ${shut / 300} % of the time`);
    assert.ok(longest <= 20, `${longest / 100} s at most`);
  }
});

test('a gesture told to settle fades out from where it is, without a jump, whenever that comes', () => {
  const p = M.createPose(), f = new Figure(LOOKS.explorer), dt = 1 / 60, at = () => ['armR', 'armL', 'foreR', 'head', 'chest'].flatMap((j) => { const r = f.bones[j].rotation; return [r.x, r.y, r.z]; });
  for (const name of ['wave', 'look', 'stretch', 'cheer']) for (const after of [0.05, 0.4, 1.2]) {
    let t = 5; f.gesture = null; f.play(name, t);
    const step = () => { f.apply(M.idlePose(p, 0, 0, true), t += dt); return at(); };
    let last = step();
    while (t < 5 + after) last = step();
    f.settle(t); f.settle(t + 0.01);
    const end = t + M.EASE_OUT; let most = 0;
    while (t < end + 0.05) { const now = step(); most = Math.max(most, ...now.map((v, i) => Math.abs(v - last[i]))); last = now; }
    assert.ok(most < 0.3, `${name} settled after ${after} s: ${most.toFixed(2)} rad in one frame`);
    assert.equal(f.gesture, null, `${name} is over ${M.EASE_OUT} s later`);
  }
});

test('one body shows whatever is put on; villagers of one look share it', () => {
  const f = new Figure(LOOKS.raccoon), on = () => Object.values(f.bodies).filter((g) => g.visible).length;
  for (const [gear, dress] of [['helmet', {}], ['pith', { vest: 0xff0000 }], ['helmet', { vest: 0xff0000 }], ['helmet', {}], ['pith', {}]]) { f.dress(dress); f.wear(gear); assert.equal(on(), 1); }
  assert.equal(Object.keys(f.bodies).length, 4, 'made once each');
  assert.equal(isBuilt(FOLK.farmer, FOLK.farmer.gear), false);
  const a = new Figure(FOLK.farmer, { share: true, seed: 1 }), b = new Figure(FOLK.farmer, { share: true, seed: 2 });
  assert.equal(isBuilt(FOLK.farmer, FOLK.farmer.gear), true);
  assert.equal(a.bodies.own.children[0].geometry, b.bodies.own.children[0].geometry);
  a.expression('happy'); b.expression('blink');
  assert.notDeepEqual(a.faceTex.offset.toArray(), b.faceTex.offset.toArray(), 'each its own expression');
  assert.equal(a.faceTex.source, b.faceTex.source, 'from one picture');
});
