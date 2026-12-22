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

// the height of a sole over the hip joint: thigh and shank as M.runPose bends them
const sole = (p, k) => -(M.THIGH * Math.cos(p['leg' + k][0]) + M.SHANK * Math.cos(p['leg' + k][0] + p['shin' + k][0]));

test('runPose: the lower foot is on the ground at every phase and pace, the legs half a cycle apart', () => {
  const p = M.createPose(), q = M.createPose();
  for (let f = 0; f < TAU; f += 0.05) for (const pace of [0, 0.3, 1, 1.6]) {
    M.runPose(p, f, pace); M.runPose(q, f + Math.PI, pace);
    assert.ok(near(M.HIP - p.sink + Math.max(-1e9, Math.min(sole(p, 'R'), sole(p, 'L'))), 0, 1e-9), `phase ${f}`);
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
