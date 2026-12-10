import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { freshState, sanitizeState } from '#game/core.js';
import { WALK_CELLS } from '#game/walk-cells.js';
import { toRender } from '../src/frame.js';

// A 2D-canvas stand-in: Actors paints its shadow, ring and trail textures on canvases (no DOM in Node).
const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {}, width: 10 })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };
const { Actors, wardrobeFx, stepTrail, trailAlpha, TRAIL_EVERY, TRAIL_LIFE, DIRS, DIR_HYSTERESIS, sheetDir, walkPose, pedalPose, bounce, breath, lean } = await import('../src/world/actors.js');
const { lazySheets } = await import('../src/world/actor-assets.js');

const sheet = () => ({ texture: new THREE.Texture(), size: [1774, 887], cells: WALK_CELLS.walk });
const field = { renderY: () => 5 };
const walker = () => ({ x: 1000, y: 1000, h: 5, mode: 'walk', vx: 78, vy: 0, heading: Math.PI / 2, facing: Math.PI / 2, speed: 78, speedSetting: 1, phase: 0, moving: true, bank: 0, climb: 0, turnRate: 0 });
const TAU = Math.PI * 2, DEG = Math.PI / 180;
// walk east for `secs` at 30 fps, the camera looking north
function walk(a, p, secs, t0 = 0) {
  let t = t0;
  for (let i = 0; i < secs * 30; i++) { t += 1 / 30; p.x += p.vx / 30; a.update(p, { yaw: 0 }, 1 / 30, t, field); }
  return t;
}
const shownDrops = (a) => a.trail.meshes.filter((m) => m.visible);

test('the trail and ring come from state.equipped as sanitizeState leaves it', () => {
  const worn = sanitizeState({ ...freshState(), owned: ['trail-heart', 'ring-sea'], equipped: { ...freshState().equipped, trail: 'heart', ring: 'sea' } });
  assert.deepEqual(wardrobeFx(worn.equipped), { trail: { glyph: '♥', color: '#ef93aa' }, ring: '#63cce1' });
  const star = sanitizeState({ ...freshState(), owned: ['starlight', 'ring-forest'], equipped: { ...freshState().equipped, trail: 'star', ring: 'forest' } });
  assert.deepEqual(wardrobeFx(star.equipped), { trail: { glyph: '✧', color: '#fff3a8' }, ring: '#91cb7a' });
  // not owned: sanitizeState takes it off, so nothing shows; default and missing show nothing either
  const unowned = sanitizeState({ ...freshState(), equipped: { ...freshState().equipped, trail: 'music', ring: 'sun' } });
  assert.deepEqual(wardrobeFx(unowned.equipped), { trail: null, ring: null });
  assert.deepEqual(wardrobeFx(freshState().equipped), { trail: null, ring: null });
  assert.deepEqual(wardrobeFx(undefined), { trail: null, ring: null });
});

test('a trail drop every 130 ms while moving, each fading out over 1.5 s (2D world.js)', () => {
  assert.equal(TRAIL_EVERY, 0.13); assert.equal(TRAIL_LIFE, 1.5);
  const drops = [];
  for (let i = 0; i <= 60; i++) stepTrail(drops, i / 60, [i, 0, 0], true);   // one second at 60 fps
  assert.ok(drops.length >= 7 && drops.length <= 8, `${drops.length} drops in 1 s`);
  for (let i = 1; i < drops.length; i++) { const gap = drops[i].t - drops[i - 1].t; assert.ok(gap > 0.13 && gap < 0.13 + 1 / 60 + 1e-9, `gap ${gap}`); }
  const n = drops.length;
  stepTrail(drops, 1.2, [99, 0, 0], false);   // standing still: no new drop
  assert.equal(drops.length, n);
  assert.ok(Math.abs(trailAlpha(drops[0], drops[0].t) - 0.8) < 1e-9 && trailAlpha(drops[0], drops[0].t + 0.75) < trailAlpha(drops[0], drops[0].t + 0.1));
  stepTrail(drops, 2.6, [99, 0, 0], false);   // 1.5 s after the last drop
  assert.equal(drops.length, 0);
});

test('Actors: the equipped trail and ring follow equip and unequip live', () => {
  const scene = new THREE.Scene(), a = new Actors(scene, { walk: { walk: sheet() }, bike: sheet() }, { equipped: { trail: 'heart', ring: 'sea' } });
  const p = walker();
  let t = walk(a, p, 1);
  const lit = shownDrops(a);
  assert.ok(lit.length >= 6, `${lit.length} trail drops behind the walker`);
  assert.ok(lit.every((m) => m.material.color.getHexString() === 'ef93aa'), 'in the heart colour');
  const ages = lit.map((m) => m.material.opacity);
  assert.ok(Math.min(...ages) < Math.max(...ages) && Math.max(...ages) <= 0.8 + 1e-9, `fading ${ages.map((o) => o.toFixed(2))}`);
  const [X, Z] = toRender(p.x, p.y);
  assert.ok(lit.every((m) => m.position.x <= X + 1e-6 && m.position.x > X - 78 * 1.6 && Math.abs(m.position.z - Z) < 1e-6), 'dropped on the path behind the walker');
  assert.ok(a.ring.visible && a.ring.material.color.getHexString() === '63cce1', 'the 바다 ring under the walker');
  assert.ok(Math.abs(a.ring.position.x - X) < 1e-6 && Math.abs(a.ring.position.z - Z) < 1e-6 && a.ring.position.y > 5 && a.ring.position.y < 6, 'on the ground under the walker');
  const walkRing = a.ring.scale.x;
  // taken off in 꾸미기: gone at once
  a.setEffects({ trail: 'default', ring: 'default' });
  assert.equal(shownDrops(a).length, 0); assert.equal(a.ring.visible, false);
  t = walk(a, p, 0.5, t);
  assert.equal(shownDrops(a).length, 0); assert.equal(a.ring.visible, false);
  // put on again (another ring): back at once, in the new colour
  a.setEffects({ trail: 'leaf', ring: 'forest' });
  t = walk(a, p, 0.5, t);
  assert.ok(shownDrops(a).length > 0 && shownDrops(a).every((m) => m.material.color.getHexString() === '69b582'));
  assert.ok(a.ring.visible && a.ring.material.color.getHexString() === '91cb7a');
  // a car drops no trail (walking and biking only) but keeps a wider ring
  p.mode = 'car';
  walk(a, p, 2, t);
  assert.equal(shownDrops(a).length, 0, 'no trail behind the car');
  assert.ok(a.ring.visible && a.ring.scale.x > walkRing * 2, `car ring ${a.ring.scale.x} vs walk ${walkRing}`);
});

test('Actors: a character sheet not loaded yet keeps the old look until it arrives', async () => {
  let arrive;
  const later = new Promise((r) => { arrive = r; });
  const asked = [];
  const assets = { walk: { walk: sheet() }, bike: sheet(), loadWalk: (key) => { asked.push(key); return later.then(() => sheet()); } };
  const a = new Actors(new THREE.Scene(), assets, { character: 'explorer' });
  const p = { ...walker(), moving: false };
  a.update(p, { yaw: 0 }, 1 / 30, 0, field);
  assert.equal(a.walkers.walk.sprite.visible, true);
  a.setCharacter('raccoon');
  assert.equal(a.character, 'raccoon'); assert.deepEqual(asked, ['raccoon']);
  a.update(p, { yaw: 0 }, 1 / 30, 0.1, field);
  assert.equal(a.walkers.walk.sprite.visible, true, 'the explorer stays until the raccoon sheet has loaded');
  arrive(); await later; await new Promise((r) => setTimeout(r, 0));
  a.update(p, { yaw: 0 }, 1 / 30, 0.2, field);
  assert.ok(a.walkers.raccoon, 'the raccoon walker exists once its sheet is in');
  assert.equal(a.walkers.raccoon.sprite.visible, true); assert.equal(a.walkers.walk.sprite.visible, false);
  a.setCharacter('explorer');   // already loaded: at once, nothing fetched
  a.update(p, { yaw: 0 }, 1 / 30, 0.3, field);
  assert.equal(a.walkers.walk.sprite.visible, true); assert.deepEqual(asked, ['raccoon']);
});

test('lazySheets: each sheet loads once, a failed one resolves null and is not fetched again', async () => {
  const calls = [];
  const sheets = lazySheets((key) => { calls.push(key); return key === 'boy' ? Promise.reject(new Error('404')) : Promise.resolve({ key }); }, { walk: { key: 'walk' } });
  assert.deepEqual(await sheets.get('walk'), { key: 'walk' });
  const [a, b] = await Promise.all([sheets.get('raccoon'), sheets.get('raccoon')]);
  assert.deepEqual(a, { key: 'raccoon' }); assert.equal(a, b);
  assert.equal(sheets.sheets.raccoon, a);
  assert.equal(await sheets.get('boy'), null);
  assert.equal(await sheets.get('boy'), null);
  assert.deepEqual(calls, ['raccoon', 'boy']);
  assert.ok(sheets.failed.has('boy'));
});

/* ---- the explorer and the bike rider on screen: sheet row, stride frames, step bounce, breathing and lean ---- */

// the facing whose screen angle is `a` degrees for a camera at `yaw` (0 = to the right, row 'e'; 90 = down the screen, 's')
const onScreen = (a, yaw) => yaw + Math.PI / 2 + a * DEG;

test('sheetDir holds the row inside the hysteresis band and changes past it', () => {
  assert.ok(Math.abs(DIR_HYSTERESIS - 8 * DEG) < 1e-12);
  for (const yaw of [0, 0.7, -2.4]) {
    // the screen mapping pickDirection has always used: away from the camera is 'n', toward it 's'
    assert.equal(DIRS[sheetDir(yaw, yaw)], 'n'); assert.equal(DIRS[sheetDir(yaw + Math.PI, yaw)], 's');
    assert.equal(DIRS[sheetDir(yaw + Math.PI / 2, yaw)], 'e'); assert.equal(DIRS[sheetDir(yaw - Math.PI / 2, yaw)], 'w');
    // no row yet: the nearest one, no hysteresis
    assert.equal(sheetDir(onScreen(22, yaw), yaw), 0); assert.equal(sheetDir(onScreen(23, yaw), yaw), 1); assert.equal(sheetDir(onScreen(-23, yaw), yaw), 7);
    // from 'e' (0): held up to 22.5° + 8° either side of its centre, then the nearest row
    for (const a of [-30.4, -23, 0, 23, 30.4]) assert.equal(sheetDir(onScreen(a, yaw), yaw, 0), 0, `${a}° held on e`);
    assert.equal(sheetDir(onScreen(30.6, yaw), yaw, 0), 1); assert.equal(sheetDir(onScreen(-30.6, yaw), yaw, 0), 7);
    // across ±180°: 'w' (4) holds from 149.6° to 210.4°
    for (const a of [149.6, 180, 210.4]) assert.equal(sheetDir(onScreen(a, yaw), yaw, 4), 4, `${a}° held on w`);
    assert.equal(sheetDir(onScreen(149.4, yaw), yaw, 4), 3); assert.equal(sheetDir(onScreen(210.6, yaw), yaw, 4), 5);
    // far from the row on show: straight to the nearest
    assert.equal(sheetDir(onScreen(180, yaw), yaw, 0), 4); assert.equal(sheetDir(onScreen(95, yaw), yaw, 7), 2);
  }
});

test('a path at 44°–46° to the camera keeps one row', () => {
  // a road wandering a degree either side of its line, walked with the body's facing (sim/player.js) or, for a player
  // without one, its velocity. 45° is a diagonal row's centre; 22.5° and 67.5° are where two rows meet on the sheet
  for (const yaw of [0, 0.7, -2.4]) for (const line of [45, -45, 135, 22.5, 67.5, -22.5, 112.5]) {
    const a = new Actors(new THREE.Scene(), { walk: { walk: sheet() }, bike: sheet() }), rows = new Set();
    for (let i = 0; i < 300; i++) {
      const f = yaw + (line + Math.sin(i * 0.37)) * DEG;
      const p = { ...walker(), facing: i % 3 ? f : undefined, vx: Math.sin(f) * 78, vy: -Math.cos(f) * 78 };
      a.update(p, { yaw }, 1 / 60, i / 60, field);
      rows.add(a.dir);
    }
    assert.equal(rows.size, 1, `a path at ${line}° to a camera at ${yaw}: rows ${[...rows].join(', ')}`);
  }
});

test('rotating the camera 90° while standing changes the row exactly twice', () => {
  const standing = (facing) => ({ ...walker(), facing, vx: 0, vy: 0, speed: 0, moving: false });
  for (const facing of [0.3, -2]) for (const turn of [1, -1]) {
    const a = new Actors(new THREE.Scene(), { walk: { walk: sheet() }, bike: sheet() }), p = standing(facing);
    let last = null, changes = 0;
    for (let k = 0; k <= 360; k++) {   // from a row's centre (straight away from the camera), 90° in quarter degrees
      a.update(p, { yaw: facing + turn * k * 0.25 * DEG }, 1 / 60, k / 60, field);
      if (last !== null && a.dir !== last) changes++;
      last = a.dir;
    }
    assert.equal(changes, 2, `facing ${facing}, camera turning ${turn > 0 ? 'right' : 'left'}: ${changes} row changes`);
  }
  // all the way round: once per 45°
  const a = new Actors(new THREE.Scene(), { walk: { walk: sheet() }, bike: sheet() }), p = standing(1);
  let last = null, changes = 0;
  for (let k = 0; k <= 720; k++) {
    a.update(p, { yaw: 1 + k * 0.5 * DEG }, 1 / 60, k / 60, field);
    if (last !== null && a.dir !== last) changes++;
    last = a.dir;
  }
  assert.equal(changes, 8);
  // a camera wobbling 3° either side of where two rows meet leaves the row alone
  const b = new Actors(new THREE.Scene(), { walk: { walk: sheet() }, bike: sheet() }), q = standing(1), rows = new Set();
  for (let k = 0; k < 400; k++) {
    b.update(q, { yaw: 1 - 22.5 * DEG + Math.sin(k * 0.21) * 3 * DEG }, 1 / 60, k / 60, field);
    rows.add(b.dir);
  }
  assert.equal(rows.size, 1, `rows ${[...rows].join(', ')}`);
});

// walk a cycle at `speed` m/s (the phase runs 2π per `cycle` metres), on to the phase `stopAt`, then stand for 0.6 s
function stopRun(pose, dt, stopAt, reduced, cycle = 24, speed = 30) {
  const state = {}, out = [], rate = speed / cycle * TAU;
  let phase = 0, t = 0;
  while (phase + rate * dt <= TAU + stopAt) { phase += rate * dt; t += dt; out.push({ t, moving: true, ...pose(state, { moving: true, phase, dt, reduced }) }); }
  for (let k = 0; k < Math.ceil(0.6 / dt); k++) { t += dt; out.push({ t, moving: false, ...pose(state, { moving: false, phase, dt, reduced }) }); }
  return out;
}
const runsOf = (frames) => frames.reduce((r, f) => { if (r.length && r[r.length - 1].f === f) r[r.length - 1].n++; else r.push({ f, n: 1 }); return r; }, []);
function checkStops(pose, stand, cycle) {
  for (const dt of [1 / 120, 1 / 60, 1 / 30, 1 / 20]) for (const reduced of [false, true]) for (let stopAt = 0; stopAt < TAU; stopAt += 0.05) {
    const out = stopRun(pose, dt, stopAt, reduced, cycle), i = out.findIndex((o) => !o.moving), last = out[i - 1];
    const label = `dt ${dt.toFixed(4)}, stopped at phase ${stopAt.toFixed(2)}${reduced ? ', reduced' : ''}`;
    assert.equal(out[i].frame, last.frame, `${label}: the last stride frame holds`);
    const at = out.findIndex((o, k) => k >= i && o.frame === stand);
    assert.ok(at >= 0 && out[at].t - last.t <= 0.25 + 1e-9, `${label}: standing ${at < 0 ? 'never' : (out[at].t - last.t).toFixed(3) + ' s'} after the stop`);
    assert.ok(out.slice(at).every((o) => o.frame === stand), `${label}: and stays standing`);
    const runs = runsOf(out.map((o) => o.frame));
    assert.ok(runs.every((r) => r.n >= 2), `${label}: a frame on screen for a single rendered frame (${runs.map((r) => r.f + '×' + r.n).join(' ')})`);
  }
  // a stop of one frame (a trip's arrival frame, a blocked step) changes nothing on screen
  const s = {}, f = pose(s, { moving: true, phase: 3.5, dt: 1 / 60, reduced: false }).frame;
  assert.notEqual(f, stand);
  assert.equal(pose(s, { moving: false, phase: 3.5, dt: 1 / 60, reduced: false }).frame, f);
  assert.equal(pose(s, { moving: true, phase: 3.52, dt: 1 / 60, reduced: false }).frame, f);
}

test('walkPose: stopping mid-stride holds then stands within 0.25 s, never a single-frame frame change', () => {
  checkStops(walkPose, 1, 24);
  // the settle eases in over the stop at the same pace at any frame rate (reduced: at once)
  const settledAfter = (dt, secs, reduced) => {
    const out = stopRun(walkPose, dt, 3.5, reduced), i = out.findIndex((o) => !o.moving);
    assert.equal(out[i - 1].settle, 0, 'no settle while walking');
    return out[i - 1 + Math.round(secs / dt)].settle;
  };
  for (const secs of [0.05, 0.1, 0.2, 0.3]) {
    const fine = settledAfter(1 / 120, secs, false), coarse = settledAfter(1 / 20, secs, false);
    assert.ok(Math.abs(fine - coarse) < 1e-6, `settle after ${secs} s: ${fine} at 120 fps, ${coarse} at 20 fps`);
    assert.ok(fine > 0 && fine < 1);
  }
  assert.ok(settledAfter(1 / 60, 0.05, false) < 0.6 && settledAfter(1 / 60, 0.25, false) > 0.9, 'eased in over about a quarter second');
  assert.equal(settledAfter(1 / 60, 1 / 60, true), 1, 'reduced: settled at once');
});

test('pedalPose: the bike pedals with the phase and stops on its standing frame the same way', () => {
  checkStops(pedalPose, 0, 30);
  const s = {};
  for (let phase = 0; phase < 2 * TAU; phase += 0.1) assert.equal(pedalPose(s, { moving: true, phase, dt: 1 / 60, reduced: false }).frame, Math.sin(phase) < 0 ? 1 : 0);
});

test('walkPose: frames advance only with phase (no time-driven stepping while moving)', () => {
  const state = {};
  for (let k = 0; k < 300; k++) assert.equal(walkPose(state, { moving: true, phase: 0.4, dt: 1 / 60, reduced: false }).frame, 0, 'five seconds on one phase: one frame');
  // the frame is the phase's quarter, at any frame rate, however the phase is wrapped
  for (const dt of [1 / 120, 1 / 30, 1 / 10]) {
    const s = {};
    for (let phase = -TAU + 0.01; phase < 3 * TAU; phase += 0.07) {
      const quarter = Math.floor((((phase % TAU) + TAU) % TAU) / (Math.PI / 2)) % 4;
      assert.equal(walkPose(s, { moving: true, phase, dt, reduced: false }).frame, quarter, `phase ${phase.toFixed(2)} at dt ${dt}`);
    }
  }
  // standing still while 'moving' (a dialog holds player.moving): the frame stays put however long it lasts
  const held = {};
  const f = walkPose(held, { moving: true, phase: 5, dt: 1 / 60, reduced: false }).frame;
  for (let k = 0; k < 120; k++) assert.equal(walkPose(held, { moving: true, phase: 5, dt: 1 / 20, reduced: false }).frame, f);
});

test('bounce/breath/lean are 0 / 1 / 0 when reduced, and within the amplitude caps otherwise', () => {
  let top = 0;
  for (let phase = -TAU; phase <= 2 * TAU; phase += 0.01) for (const r of [0, 0.3, 1, 1.7]) {
    assert.equal(bounce(phase, r, true), 0);
    const b = bounce(phase, r, false);
    assert.ok(b >= 0 && b <= 0.8 * Math.min(r, 1) + 1e-12, `bounce ${b} at ratio ${r}`);
    assert.ok(Math.abs(bounce(phase + Math.PI, r, false) - b) < 1e-9, 'two bumps per stride cycle');
    top = Math.max(top, b);
  }
  assert.ok(top > 0.79, `bounce reaches ${top}`);
  assert.ok(Math.abs(bounce(Math.PI / 2, 0.5, false) - 0.4) < 1e-12 && bounce(0, 1, false) === 0 && bounce(1, 0, false) === 0);
  let lo = 1, hi = 1;
  for (let t = 0; t < 10; t += 0.013) for (const seed of [0, 1.3, 4]) {
    assert.equal(breath(t, seed, true), 1);
    const b = breath(t, seed, false);
    assert.ok(Math.abs(b - 1) <= 0.015, `breath ${b}`);
    lo = Math.min(lo, b); hi = Math.max(hi, b);
  }
  assert.ok(hi - 1 > 0.0119 && 1 - lo > 0.0119, `breath ${lo}..${hi}`);
  assert.ok(Math.abs(breath(1.1, 0.5, false) - breath(1.1 + 1 / 0.35, 0.5, false)) < 1e-9, 'one breath every 1/0.35 s');
  assert.ok(Math.abs(breath(2, 0, false) - breath(2, 1.3, false)) > 1e-3, 'the seed shifts it');
  for (const rate of [-40, -27, -9, -1, -0.2, 0, 0.2, 1, 9, 27, 40]) for (const r of [0, 0.5, 1, 1.5]) {
    assert.equal(lean(rate, r, true), 0);
    const l = lean(rate, r, false);
    assert.ok(Math.abs(l) <= 0.12 + 1e-12, `lean ${l}`);
    assert.ok(l * rate >= 0, 'into the turn');
    if (r === 0 || rate === 0) assert.ok(l === 0, 'no lean standing still or going straight');
  }
  assert.ok(Math.abs(lean(27, 1, false) - 0.12) < 1e-12 && Math.abs(lean(-27, 1, false) + 0.12) < 1e-12, 'a quick spin is clamped');
  assert.ok(lean(1, 1, false) > 0.01 && lean(1, 1, false) < 0.12, 'a gentle curve leans a little');
});

// the scale showCell gives the cell on show (found from where the sheet's texture is shifted to)
function plainScale(sprite, s, height) {
  const tex = sprite.material.map, [W, H] = s.size;
  const cell = s.cells.find(({ rect: [x, y, w, h] }) => Math.abs(tex.offset.x - x / W) < 1e-12 && Math.abs(tex.offset.y - (1 - (y + h) / H)) < 1e-12
    && Math.abs(tex.repeat.x - w / W) < 1e-12 && Math.abs(tex.repeat.y - h / H) < 1e-12);
  return [(cell.rect[2] / cell.cellHeight) * height, (cell.rect[3] / cell.cellHeight) * height];
}
// walk (or ride) at full speed turning right, away from the camera, for 1.5 s, then stand for 1.5 s: side by side,
// one Actors with 움직임 줄이기 and one without; every frame of each is sampled
function turnAndStop(mode) {
  const sheets = () => ({ walk: { walk: sheet() }, bike: sheet() });
  const plain = new Actors(new THREE.Scene(), sheets(), { reduced: true }), lively = new Actors(new THREE.Scene(), sheets());
  const p = { ...walker(), mode, facing: 0.4, heading: 0.4 }, yaw = 0.4, dt = 1 / 60, vmax = mode === 'bike' ? 156 : 78;
  const height = mode === 'bike' ? 25 : 24, shadow = mode === 'bike' ? 11 : 8.5, out = { plain: [], lively: [] };
  for (let i = 0; i < 180; i++) {
    const going = i < 90;
    p.turnRate = going ? 1.5 : 0; p.facing += p.turnRate * dt; p.heading = p.facing;
    p.speed = going ? vmax : 0; p.moving = going;
    p.vx = Math.sin(p.facing) * p.speed; p.vy = -Math.cos(p.facing) * p.speed; p.x += p.vx * dt; p.y += p.vy * dt;
    p.phase = (p.phase + p.speed * dt / (mode === 'bike' ? 30 : 24) * TAU) % TAU;
    for (const [k, a] of [['plain', plain], ['lively', lively]]) {
      a.update(p, { yaw }, dt, i * dt, field);
      const body = mode === 'bike' ? a.bike : a.walkers.walk, s = body.sprite, [px, py] = plainScale(s, body.sheet, height);
      out[k].push({ going, s, y: s.position.y, rot: s.material.rotation, sx: s.scale.x, sy: s.scale.y, px, py, shadow: [a.shadow.scale.x / shadow, a.shadow.scale.z / shadow] });
    }
  }
  return out;
}

test('update(): with reduced, the walker\'s sprite y, material.rotation and scale equal the plain values', () => {
  for (const mode of ['walk', 'bike']) {
    const { plain, lively } = turnAndStop(mode);
    for (const o of plain) {
      assert.equal(o.y, 5 - 0.15, `${mode}: sprite y`); assert.equal(o.rot, 0, `${mode}: rotation`);
      assert.equal(o.sx, o.px, `${mode}: scale.x`); assert.equal(o.sy, o.py, `${mode}: scale.y`);
      assert.deepEqual(o.shadow, [1, 1], `${mode}: shadow`);
    }
    // without it: the step bounce (walker), the lean (a third of the bike's for the walker), the breathing when standing
    // and the shadow, all within their caps
    const lift = lively.map((o) => o.y - (5 - 0.15)), rot = lively.map((o) => Math.abs(o.rot));
    const breathe = lively.map((o) => o.sy / o.py - 1), shade = lively.flatMap((o) => o.shadow.map((v) => Math.abs(v - 1)));
    assert.ok(lift.every((v) => v >= -1e-9 && v <= 0.8 + 1e-9), `${mode}: lift ${Math.min(...lift)}..${Math.max(...lift)}`);
    assert.ok(rot.every((v) => v <= (mode === 'bike' ? 0.12 : 0.04) + 1e-12), `${mode}: lean up to ${Math.max(...rot)}`);
    assert.ok(Math.max(...rot) > (mode === 'bike' ? 0.03 : 0.01), `${mode}: leans into the curve (${Math.max(...rot)})`);
    assert.ok(breathe.every((v) => Math.abs(v) <= 0.015), `${mode}: breathing ${Math.min(...breathe)}..${Math.max(...breathe)}`);
    assert.ok(lively.filter((o) => !o.going).some((o) => Math.abs(o.sy / o.py - 1) > 0.003), `${mode}: breathes standing`);
    assert.ok(lively.every((o) => Math.abs(o.sx / o.px + o.sy / o.py - 2) < 1e-9), `${mode}: the breath keeps the area`);
    assert.ok(shade.every((v) => v <= 0.06 + 1e-12), `${mode}: shadow within 6 % (${Math.max(...shade)})`);
    if (mode === 'walk') {
      assert.ok(Math.max(...lift) > 0.3, `walk: steps bounce (${Math.max(...lift)})`);
      assert.ok(Math.max(...shade) > 0.01, 'walk: the shadow follows the bounce');
    }
    assert.ok(lively.slice(-30).every((o) => Math.abs(o.y - (5 - 0.15)) < 1e-9 && Math.abs(o.rot) < 1e-3), `${mode}: standing, settled on its feet and upright`);
  }
});

test('the lean tilts the sprite into the turn as seen on screen', () => {
  // a rider turning right: going away from the camera the top leans to screen right (clockwise, rotation < 0), coming
  // toward it to screen left; side-on the lean lies along the view and barely shows
  const tilt = (rel) => {
    const a = new Actors(new THREE.Scene(), { walk: { walk: sheet() }, bike: sheet() }), yaw = -0.6;
    const p = { ...walker(), mode: 'bike', facing: yaw + rel, heading: yaw + rel, speed: 156, turnRate: 2 };
    for (let i = 0; i < 60; i++) a.update(p, { yaw }, 1 / 60, i / 60, field);
    return a.bike.sprite.material.rotation;
  };
  assert.ok(tilt(0) < -0.05, `away: ${tilt(0)}`);
  assert.ok(tilt(Math.PI) > 0.05, `toward: ${tilt(Math.PI)}`);
  assert.ok(Math.abs(tilt(Math.PI / 2)) < 1e-9, `side-on: ${tilt(Math.PI / 2)}`);
});
