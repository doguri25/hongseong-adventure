import test from 'node:test';
import assert from 'node:assert/strict';
import { npcTalk, portraitBox, TOPICS } from '../src/ui/npc.js';
import { createNpcs } from '#game/npcs.js';
import { PLACES } from '#game/content.js';
import { freshState } from '#game/core.js';
import { dayKey, DIRECT_BONUS } from '#game/quests.js';

const mapped = PLACES.filter((p) => !p.remote).map((p) => ({ ...p, point: [(p.lon - 126.4) * 89000, (36.69 - p.lat) * 111320] }));
const npcs = createNpcs(mapped, { nearest: () => null });   // the 2D anchors (no road snapping needed here)
const guide = npcs.find((n) => n.place === 'namdang');
const NOW = Date.parse('2026-11-19T03:00:00Z');

test('the three 2D topics: 지역 이야기, 게임 도움, 미션 도움', () => {
  assert.deepEqual(TOPICS, [['region', '지역 이야기'], ['help', '게임 도움'], ['mission', '미션 도움']]);
});

test('npcTalk region: the district history then the NPC story (2D showNpc)', () => {
  const t = npcTalk(guide, 'region', { state: freshState(), places: mapped });
  assert.equal(t.heading, `${guide.area}의 이야기`);
  assert.equal(t.text, `${guide.history} ${guide.story}`.trim());
  assert.ok(t.text.length > 20);
  const bare = npcTalk({ ...guide, history: '' }, 'region', { state: freshState(), places: mapped });
  assert.equal(bare.text, guide.story, 'no leading space without a history');
});

test('npcTalk help: how to explore, in the 3D controls (탈것, 자전거 방식, the ferry, E and 탐방)', () => {
  const t = npcTalk(guide, 'help', { state: freshState(), places: mapped });
  assert.equal(t.heading, '어떻게 탐방할까요?');
  for (const w of ['탈것', '느린 비행기', '길이 아니어도 어디든', '자전거 방식', '길로만', '자유롭게', '죽도는 남당항에서 배로 갈 수 있어', 'E 키', '탐방 버튼']) assert.ok(t.text.includes(w), w);
});

test('npcTalk mission: the active target with the direct bonus and 미션 시작, or 새 미션 받기 when all are done', () => {
  const s = freshState(), target = mapped.find((p) => p.id === 'hongju');
  s.dailyQuests = { day: dayKey(NOW), targets: ['hongju', 'namdang', 'library'], active: 'hongju', direct: true, started: true };
  const t = npcTalk(guide, 'mission', { state: s, places: mapped });
  assert.equal(t.heading, '다음 목적지는 어디일까요?');
  assert.equal(t.text, `지금 목표는 ${target.name}${/[가-힣]$/.test(target.name) && (target.name.charCodeAt(target.name.length - 1) - 0xac00) % 28 ? '이야' : '야'}. 다른 장소 안내를 열지 않고 직접 도착하면 직행 보너스 ${DIRECT_BONUS}금화를 받아. 나에게 도움을 묻는 것은 괜찮아!`);
  assert.deepEqual(t.next, { label: '미션 시작', id: 'hongju' });
  // every topic offers the same next step (2D npc-next)
  assert.deepEqual(npcTalk(guide, 'region', { state: s, places: mapped }).next, t.next);
  s.questLedger = ['hongju', 'namdang', 'library'].map((place) => ({ day: s.dailyQuests.day, place, bonus: 0 }));
  const done = npcTalk(guide, 'mission', { state: s, places: mapped });
  assert.equal(done.text, '오늘의 미션을 모두 마쳤구나! 새 미션을 받아 또 다른 장소를 만나 보자.');
  assert.deepEqual(done.next, { label: '새 미션 받기', id: null });
  // the particle follows the name's last syllable: 남당항이야, 카페야
  const cafe = { ...target, id: 'cafe-x', name: '카페' };
  s.questLedger = []; s.dailyQuests.targets = ['cafe-x']; s.dailyQuests.active = 'cafe-x';
  assert.ok(npcTalk(guide, 'mission', { state: s, places: [...mapped, cafe] }).text.startsWith('지금 목표는 카페야.'));
  s.dailyQuests.targets = ['namdang']; s.dailyQuests.active = 'namdang';
  assert.ok(npcTalk(guide, 'mission', { state: s, places: mapped }).text.startsWith('지금 목표는 남당항이야.'));
});

test('portraitBox: the sprite cell fits the portrait standing on its feet (2D drawNpc 120, 235, 215 on 240 x 250)', () => {
  const b = portraitBox([0, 0, 100, 200], 240, 250);
  assert.ok(Math.abs(b.dh - 215) < 1e-9, 'a tall cell is 215 high');
  assert.ok(Math.abs(b.dx + b.dw / 2 - 120) < 1e-9, 'centred on x 120');
  assert.ok(Math.abs(b.dy + b.dh - 235) < 1e-9, 'feet on y 235');
  const wide = portraitBox([10, 20, 400, 100], 240, 250);   // a wide cell is limited by the width
  assert.ok(wide.dw <= 240 * 0.92 + 1e-9 && wide.dh < 215);
  assert.ok(Math.abs(wide.dy + wide.dh - 235) < 1e-9);
  assert.ok(Math.abs(wide.dw / wide.dh - 4) < 1e-9, 'aspect kept');
});

/* ---- the villagers in the world: figures near the player, drawings farther off ---- */
const { NpcLayer, TALK_RADIUS, BUBBLE_SHOW, FIGURE_NEAR, FIGURE_FAR } = await import('../src/world/npcs.js');
const THREE = await import('three');

const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {}, width: 10 })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

function layer({ reduced = false, points = [[0, 0], [5000, 0], [10000, 0]] } = {}) {
  const atlas = { texture: new THREE.Texture(), size: [100, 100], cells: { 'local-guide': [0, 0, 50, 100], farmer: [50, 0, 50, 100] } };
  const list = points.map((point, i) => ({ id: `npc-${i}`, sprite: i % 2 ? 'farmer' : 'local-guide', point }));
  return new NpcLayer(new THREE.Scene(), list, { atlas, npc: atlas }, { renderY: () => 3 }, { reduced });
}
const cam = { yaw: 0, position: [0, 119, 100], target: [0, 0, 0] };
// run frames with the player at (x, y)
function run(l, x, y, secs, t0 = 0, dt = 1 / 30) { let t = t0; for (let i = 0; i < Math.max(1, Math.round(secs / dt)); i++) l.update({ x, y }, t += dt, cam, dt); return t; }
const shows = (it) => [it.sprite.visible, !!it.figure?.group.visible];

test('a figure within reach, the drawing beyond it, never both or neither, and no flicker on the line', () => {
  const l = layer(), it = l.items[0];
  let t = run(l, 0, FIGURE_NEAR + 5, 0.1);
  assert.deepEqual(shows(it), [true, false]); assert.equal(it.figure, null, 'not made before it is needed');
  t = run(l, 0, FIGURE_NEAR - 5, 0.1, t); assert.deepEqual(shows(it), [false, true]);
  const made = it.figure, kids = l.group.children.length;
  for (let k = 0; k < 50; k++) { t = run(l, 0, FIGURE_NEAR + (k % 2 ? 6 : -6), 0.05, t); assert.deepEqual(shows(it), [false, true], 'steady on the line'); }
  t = run(l, 0, FIGURE_FAR + 5, 0.1, t); assert.deepEqual(shows(it), [true, false]);
  for (let k = 0; k < 20; k++) { t = run(l, 0, k % 2 ? 100 : 2000, 0.1, t); const [s, f] = shows(it); assert.ok(s !== f); }
  assert.equal(it.figure, made, 'the same figure again'); assert.equal(l.group.children.length, kids, 'nothing piles up');
  assert.deepEqual(shows(l.items[1]), [true, false]);
});

test('a crowd is made one a frame, the nearest first, the drawings standing in', () => {
  const l = layer({ points: [[300, 0], [100, 0], [200, 0], [9000, 0]] });
  const made = () => l.items.map((it) => !!it.figure);
  l.update({ x: 0, y: 0 }, 0.01, cam, 1 / 30); assert.deepEqual(made(), [false, true, false, false]);
  l.update({ x: 0, y: 0 }, 0.04, cam, 1 / 30); assert.deepEqual(made(), [false, true, true, false]);
  l.update({ x: 0, y: 0 }, 0.07, cam, 1 / 30); assert.deepEqual(made(), [true, true, true, false]);
});

test('it turns to a player near by and waves once per visit', () => {
  const l = layer(), it = l.items[0];
  let t = run(l, 0, 400, 1);
  const home = it.facing;
  assert.equal(home, it.home); assert.ok(Math.abs(Math.cos(home) + 1) < 0.35, 'looks roughly south, at the camera');
  assert.equal(it.figure.gesture, null);
  t = run(l, -60, 0, 0.1, t); assert.equal(it.figure.gesture?.name, 'wave');
  t = run(l, -60, 0, 1.4, t); assert.ok(Math.abs(Math.sin(it.facing) + 1) < 0.01, 'faces the player to the west');
  assert.ok(Math.abs(it.figure.group.rotation.y + it.facing) < 1e-9);
  t = run(l, -60, 0, 2, t); assert.equal(it.figure.gesture, null);
  t = run(l, -300, 0, 1, t); t = run(l, -60, 0, 0.1, t); assert.equal(it.figure.gesture, null, 'not again before the player has left');
  t = run(l, -BUBBLE_SHOW - 1, 0, 0.2, t); t = run(l, -TALK_RADIUS + 1, 0, 0.1, t); assert.equal(it.figure.gesture?.name, 'wave');
  const load = layer(); run(load, 10, 0, 0.2); assert.equal(load.items[0].figure.gesture, null, 'none for a player already there at the start');
});

test('움직임 줄이기: no wave, breath or bobbing bubble, also when it is switched on during a wave', () => {
  const l = layer({ reduced: true }), it = l.items[0];
  let t = run(l, 0, 400, 0.2); t = run(l, 0, 40, 0.1, t);
  assert.equal(it.figure.gesture, null);
  const pose = () => [...['chest', 'armR', 'head'].flatMap((j) => it.figure.bones[j].quaternion.toArray()), it.bubble.position.y];
  const a = pose(); t = run(l, 0, 40, 1.7, t); assert.deepEqual(pose(), a);
  const m = layer(); t = run(m, 0, 400, 0.2); t = run(m, 0, 40, 0.5, t); assert.ok(m.items[0].figure.gesture);
  m.reduced = true; run(m, 0, 40, 0.03, t); assert.equal(m.items[0].figure.gesture, null);
});

test('nearest and frame: the talk target within TALK_RADIUS and its drawn portrait', () => {
  const l = layer();
  assert.equal(l.nearest({ x: 0, y: TALK_RADIUS + 1 }), null);
  assert.equal(l.nearest({ x: 10, y: 0 }).npc.id, 'npc-0');
  assert.deepEqual(l.frame(l.npcs[1]).rect, [50, 0, 50, 100]); assert.equal(l.frame({ id: 'nobody' }), null);
});

test('a round shade under each figure only where the quality draws no sun shadows', () => {
  const l = layer(), it = l.items[0];
  let t = run(l, 0, 100, 0.2); assert.equal(it.shade.visible, false);
  l.sunShadow = false; t = run(l, 0, 100, 0.1, t); assert.equal(it.shade.visible, true);
  assert.ok(Math.abs(it.shade.position.y - 3.3) < 1e-9);
  t = run(l, 0, FIGURE_FAR + 5, 0.1, t); assert.equal(it.shade.visible, false, 'the drawing has none, as before');
});
