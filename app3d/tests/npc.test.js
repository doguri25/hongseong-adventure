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

test('npcTalk help: how to explore, in the 3D controls (탈것, 걷기 방식, the ferry, E and 탐방)', () => {
  const t = npcTalk(guide, 'help', { state: freshState(), places: mapped });
  assert.equal(t.heading, '어떻게 탐방할까요?');
  for (const w of ['탈것', '느린 비행기', '길로만', '자유롭게', '죽도는 남당항에서 배로 갈 수 있어', 'E 키', '탐방 버튼']) assert.ok(t.text.includes(w), w);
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

/* ---- the village NPCs' idle and greeting ---- */
const { NpcLayer, TALK_RADIUS, BUBBLE_SHOW } = await import('../src/world/npcs.js');
const THREE = await import('three');

const noop = new Proxy(function () {}, { get: (_, k) => (k === 'canvas' ? {} : noop), set: () => true, apply: () => noop });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => noop }) };

function layer(reduced = false) {
  const tex = () => { const t = new THREE.Texture(); return t; };
  const atlas = { texture: tex(), size: [100, 100], cells: { 'local-guide': [0, 0, 50, 100] } };
  const list = [0, 1, 2].map((i) => ({ id: `npc-${i}`, sprite: 'local-guide', point: [i * 5000, 0] }));
  const field = { renderY: () => 3 };
  return new NpcLayer(new THREE.Scene(), list, { atlas, npc: atlas }, field, { reduced });
}
const at = (d) => ({ x: d, y: 0 });   // the first NPC stands at (0, 0)

test('NPCs breathe out of phase (two NPCs\' scales differ at the same t)', () => {
  const l = layer(); l.update({ x: 1e6, y: 1e6 }, 1.3);
  const [a, b] = l.items.map((it) => it.sprite.scale.y);
  assert.notEqual(a, b);
  assert.notEqual(l.items[0].sprite.material.rotation, l.items[1].sprite.material.rotation, 'own materials, own sway');
  for (const it of l.items) { assert.ok(Math.abs(it.sprite.material.rotation) <= 0.03 + 1e-9); assert.ok(it.period >= 3 && it.period <= 5); assert.ok(Math.abs(it.sprite.scale.y / it.scale.y - 1) <= 0.012 + 1e-9); }
});

test('the greet hop happens once on entering the talk radius and not again until the player has left BUBBLE_SHOW', () => {
  const l = layer(), it = l.items[0], plain = 3 - 0.1, hopping = (t) => { l.update(at(0), t); return it.sprite.position.y > plain + 1e-6; };
  l.update(at(300), 0);
  l.update(at(TALK_RADIUS - 1), 1); l.update(at(TALK_RADIUS - 1), 1.1);
  assert.ok(it.sprite.position.y > plain + 0.1, 'hops on entering');
  l.update(at(0), 2); assert.equal(it.sprite.position.y, plain, 'over');
  l.update(at(200), 3); l.update(at(0), 4); assert.equal(it.sprite.position.y, plain, 'no second hop before leaving BUBBLE_SHOW');
  l.update(at(BUBBLE_SHOW + 1), 5); l.update(at(0), 6); l.update(at(0), 6.1);
  assert.ok(it.sprite.position.y > plain + 0.1, 'hops again after leaving and coming back');
  assert.equal(hopping(7), false);
  const load = layer(); load.update(at(10), 0); load.update(at(10), 0.1);
  assert.equal(load.items[0].sprite.position.y, plain, 'no hop on load');
  load.update(at(BUBBLE_SHOW + 1), 1); load.update(at(10), 2); load.update(at(10), 2.1);
  assert.ok(load.items[0].sprite.position.y > plain + 0.1, 'it re-arms normally');
});

test('the hop peaks ≤ 1.2 m and is over by 0.35 s', () => {
  const l = layer(), it = l.items[0], plain = 3 - 0.1;
  l.update(at(300), 0); l.update(at(0), 1);
  let peak = 0;
  for (let k = 0; k <= 34; k++) { l.update(at(0), 1 + k / 100); peak = Math.max(peak, it.sprite.position.y - plain); }
  assert.ok(peak > 0.5 && peak <= 1.2 + 1e-9, `peak ${peak}`);
  l.update(at(0), 1.35); assert.equal(it.sprite.position.y, plain);
  l.update(at(0), 1.5); assert.equal(it.sprite.position.y, plain);
});

test('reduced: NPC sprite y, rotation and scale stay plain', () => {
  const l = layer(true), plain = 3 - 0.1;
  l.update(at(300), 0);
  for (const t of [1, 1.1, 1.2, 2.7]) {
    l.update(at(0), t);
    for (const it of l.items) { assert.equal(it.sprite.position.y, plain); assert.equal(it.sprite.material.rotation, 0); assert.equal(it.sprite.scale.x, it.scale.x); assert.equal(it.sprite.scale.y, it.scale.y); }
  }
  const m = layer(); m.update(at(300), 0); m.update(at(0), 1); m.update(at(0), 1.1); m.reduced = true; m.update(at(0), 1.15);
  assert.equal(m.items[0].sprite.position.y, plain, 'a hop in progress ends at once');
});
