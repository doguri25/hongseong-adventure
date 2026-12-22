// The look of the world that can be checked without a picture: the shore map, the name plates' room on the screen, the
// times of day and the ground worker's way of handing over its tiles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { shoreMap, REACH, INLAND } from '../src/world/water.js';
import { PlaceLayer } from '../src/world/places.js';
import { createLighting } from '../src/render/lighting.js';
import { TIMES } from '../src/render/times.js';

const metres = (v) => v / 255 * (REACH + INLAND) - INLAND;

test('shoreMap: 0 m where the land dips under the sea, then the plain distance from the shore, never beyond REACH', () => {
  const w = 40, h = 30, cell = 30, data = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) data[j * w + i] = i < 10 ? 5 : -5;   // the shore: half way between columns 9 and 10
  const m = shoreMap({ w, h, cell, data }, []);
  for (const j of [0, 15, 29]) {
    assert.ok(metres(m[j * w + 3]) <= -INLAND + 1);
    for (let i = 10; i < w; i++) assert.ok(Math.abs(metres(m[j * w + i]) - Math.min(REACH, (i - 9.5) * cell)) < 4, `column ${i}: ${metres(m[j * w + i])}`);
  }
});

test('shoreMap: a lake above the sea counts as water from its own level', () => {
  const w = 30, h = 30, cell = 30, data = new Float32Array(w * h).fill(60);
  for (let j = 10; j < 20; j++) for (let i = 10; i < 20; i++) data[j * w + i] = 50;
  const lake = { level: 55, feature: { points: [[300, 300], [570, 300], [570, 570], [300, 570]] } }, m = shoreMap({ w, h, cell, data }, [lake]);
  assert.ok(metres(m[15 * w + 15]) > 100); assert.ok(metres(m[15 * w + 5]) <= -INLAND + 1);
  assert.ok(metres(shoreMap({ w, h, cell, data }, [])[15 * w + 15]) <= -INLAND + 1);
});

test('name plates: the nearer one keeps its room, the target always, and those apart all show', () => {
  const camera = new THREE.PerspectiveCamera(52, 16 / 9, 1, 5000); camera.position.set(0, 40, 300); camera.lookAt(0, 40, 0); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  const plate = (id, x, z, cd) => ({ place: { id }, near: true, cd, label: { position: new THREE.Vector3(x, 40, z), userData: { aspect: 3 }, material: { opacity: 0 } } });
  const items = [plate('far', 2, -40, 340), plate('near', 0, 0, 300), plate('apart', 90, 0, 310)];
  PlaceLayer.prototype._sortLabels.call({ items }, camera, null);
  assert.deepEqual(items.map((it) => !!it.covered), [true, false, false]);
  PlaceLayer.prototype._sortLabels.call({ items }, camera, 'far');
  assert.deepEqual(items.map((it) => !!it.covered), [false, true, false]);
});

test('the lantern: dark by day, on after sunset, never on the low preset, and a car lights the road ahead', () => {
  const L = createLighting(new THREE.Scene());
  L.setTime(TIMES.day); assert.equal(L.lamp.visible, false);
  L.setTime(TIMES.night); assert.ok(!L.lamp.visible && L.lampWaits(), 'not before its shaders are there'); L.lampReady(true); assert.ok(L.lamp.visible && !L.lampWaits());
  L.setTime(TIMES.day); assert.equal(L.lamp.visible, false); L.setTime(TIMES.night); assert.equal(L.lamp.visible, true);
  L.follow([100, 10, 200], 0, 100, 1024, { heading: 0, car: true });
  assert.ok(L.lamp.position.z < 160 && L.lamp.intensity > 0);   // north is -Z
  L.follow([100, 500, 200], 490, 100, 1024, { heading: 0, car: false }); assert.equal(L.lamp.intensity, 0);
  L.lampOn(false); assert.equal(L.lamp.visible, false); L.setTime(TIMES.dusk); assert.equal(L.lamp.visible, false);
  const M = createLighting(new THREE.Scene()); M.setTime(TIMES.night); assert.equal(M.lamp.visible, true, 'a start after sunset has it from the first picture');
});

test('the ground worker hands over plain pixels: an ImageBitmap would wait for the graphics card at every tile', () => {
  const src = readFileSync(new URL('../src/world/ground-worker.js', import.meta.url), 'utf8');
  assert.ok(!/transferToImageBitmap/.test(src)); assert.ok(/willReadFrequently/.test(src));
});
