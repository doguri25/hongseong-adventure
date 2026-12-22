// What class play leans on in the shared code: the address that always opens the 3D, clothes by a plain colour, the
// friends' looks, the small map's friends, the names of the fields in a report, and the teacher's page in the build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chooseView } from '../src/game/view-choice.js';
import { outfitColors } from '../src/world/outfit.js';
import { GESTURES } from '../src/world/figure/motion.js';
import { LOOKS } from '../src/world/figure/looks.js';
import * as THREE from 'three';
import { lookOf, FEW } from '../src/world/friends.js';
import { merged } from '../src/world/merge.js';
import { CHARACTERS, COLORS } from '../src/class/wire.js';
import { classLink, classSearch } from '../src/class/options.js';
import { quizParts } from '../src/ui/place-dialog.js';
import config from '../vite.config.js';

const repo = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('a class link opens the 3D whatever this device remembered, and changes nothing remembered', () => {
  const r = chooseView({ search: classSearch({ modes: 'm', regs: ['홍성읍'], mins: 10, room: 'HSABCDE' }), stored: '2d', webgl2: true });
  assert.equal(r.view, '3d'); assert.equal(r.store, undefined);
  assert.equal(chooseView({ search: '?room=', stored: '2d', webgl2: true }).view, '2d', 'an empty room is no class');
});

test('clothes take a plain colour as well as a wardrobe item, and every character number has a look of its own', () => {
  const plain = outfitColors(0x336699, LOOKS.explorer.palette), item = outfitColors('default', LOOKS.explorer.palette);
  assert.notDeepEqual(plain, item);
  const seen = new Set(); for (let c = 0; c < CHARACTERS.length * 10; c++) { const l = lookOf(c); assert.equal(lookOf(c), l, 'made once'); seen.add(l.id); }
  assert.equal(seen.size, 30); assert.equal(COLORS.length, 10);
  assert.deepEqual(lookOf(0).palette, LOOKS.explorer.palette, 'number 0 wears the original clothes');
  const faces = (look) => look.build('pith', false).toGeometry?.().index.count ?? look.build('pith', false).index.count;
  assert.ok(faces(lookOf(0)) < 0.6 * faces(LOOKS.explorer), 'a friend has fewer faces than the explorer');
  assert.ok(FEW.low[0] < FEW.medium[0] && FEW.medium[0] < FEW.high[0]);
});

test('a vehicle becomes one mesh, where and as large as it was, mirrored parts still facing out', () => {
  const g = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: 0xff0000 }), blue = new THREE.MeshStandardMaterial({ color: 0x0000ff }), wing = new THREE.BoxGeometry(2, 1, 1).translate(3, 0, 0);
  const l = new THREE.Mesh(wing, red), r = new THREE.Mesh(wing, blue); r.scale.x = -1; g.add(l, r, new THREE.Mesh(new THREE.SphereGeometry(1), red)); g.scale.setScalar(9); g.position.set(500, 0, 80); g.rotation.y = 1; g.visible = false;
  const out = merged(g), geo = out.children[0].geometry, p = geo.attributes.position, n = geo.attributes.normal; geo.computeBoundingBox();
  assert.equal(out.children.length, 1); assert.deepEqual(geo.boundingBox.min.toArray().map(Math.round), [-36, -9, -9]); assert.deepEqual(geo.boundingBox.max.toArray().map(Math.round), [36, 9, 9]);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < 72; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); m.fromBufferAttribute(n, i); assert.ok(b.cross(c).dot(m) > 0, 'face ' + i / 3); }
  assert.deepEqual([g.position.x, g.rotation.y, g.visible], [500, 1, false], 'the model itself is as it was');
});

test('the greetings are gestures the figure has', () => { for (const g of ['wave', 'clap', 'cheer']) assert.ok(g in GESTURES, g); });

test('a question: one press answers it, the right option is marked', () => {
  const made = [], h = (tag, props, ...kids) => { const n = { tag, dataset: {}, ...props, children: kids.flat(), classList: { add: (c) => n.marks.push(c) }, marks: [], append(...c) { n.children.push(...c); }, setAttribute(k, v) { n[k] = v; } }; made.push(n); return n; };
  const said = [], [, question, options] = quizParts(h, { tag: '퀴즈', text: '무엇일까?', options: [{ text: '가', ok: false }, { text: '나', ok: true }] }, (right) => said.push(right), 'q-1');
  assert.equal(question.id, 'q-1'); assert.equal(options['aria-labelledby'], 'q-1');
  const [a, b] = options.children; a.onclick({ currentTarget: a });
  assert.deepEqual(said, [false]); assert.ok(a.disabled && b.disabled); assert.deepEqual(b.marks, ['correct']);
});

test('the build makes the teacher\'s page beside the game, and the game never waits for class code', () => {
  assert.deepEqual(Object.keys(config.input), ['main', 'teacher']); assert.ok(config.input.teacher.endsWith('/app3d/teacher.html'));
  assert.equal(config.build.modulePreload.polyfill, false, 'the game\'s page keeps to one small script');
  const main = repo('app3d/src/main.js');
  assert.ok(!/^import .*class\/play\.js|^import .*class-(panels|hud)/m.test(main), 'class/play.js only behind a class link'); assert.ok(main.includes("CLASS && Promise.all([import('./class/play.js')"));
  const page = repo('app3d/teacher.html'); for (const id of ['r', 'g', 'min', 'x', 'make', 'qr', 'link', 'copy', 'big', 'pause', 'ranks', 'area', 'gather', 'conn', 'st', 'rank']) assert.ok(page.includes(`id="${id}"`), id);
  assert.ok(repo('app3d/index.html').includes('href="./teacher.html"'));
});

test('the teacher\'s link carries every choice to the student\'s page', () => {
  const s = classSearch({ modes: 'zh', regs: ['광천읍', '서부면'], mins: 20, extras: ['n', 'c'], room: 'HSQQQQQ' }), l = classLink(s);
  assert.deepEqual([l.gs, l.regs, l.mins, l.extras, l.room], ['hz', ['광천읍', '서부면'], 20, ['n', 'c'], 'HSQQQQQ']);
});
