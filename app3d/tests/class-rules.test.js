// The class game's rules (src/class): the link, the wire format, missions, treasures, scoring, land, signals, ranks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLACES } from '#game/content.js';
import { classLink, classSearch, roomCode, AREAS, EXTRAS, COUNTY } from '../src/class/options.js';
import { encodeAt, decodeAt, characterOf, CHARACTERS, COLORS, flagColor } from '../src/class/wire.js';
import { playPlaces, groupOf, areaOf, clueOf, buildHunt, buildMissions, hintOf, scatter, seeded, specialOf, amounts } from '../src/class/plan.js';
import { createEngine, POINTS, SHIELD, COOL, TITLES } from '../src/class/engine.js';
import { EASY, FUNNY } from '../src/class/riddles.js';
import { MODES as TRAVEL } from '../src/game/session.js';

const project = ([lon, lat]) => [(lon - 126.4) * 89000, (36.69 - lat) * 111000];
const MAPPED = PLACES.filter((p) => !p.remote && Number.isFinite(p.lon)).map((p) => ({ ...p, point: project([p.lon, p.lat]) }));

test('a class link carries the choices both ways, and only `room` makes a page class play', () => {
  assert.equal(classLink(''), null); assert.equal(classLink('?g=m&min=5'), null);
  const s = classSearch({ modes: 'zm', regs: ['홍성읍', '서부면'], mins: 20, extras: ['n', 'q'], room: 'HSABCDE' }), l = classLink(s);
  assert.deepEqual([l.gs, l.regs, l.mins, l.extras, l.room, l.whole], ['mz', ['홍성읍', '서부면'], 20, ['n', 'q'], 'HSABCDE', false]);
  const all = classLink(classSearch({ modes: 'm', regs: AREAS, extras: EXTRAS.map((e) => e[0]), room: 'HSABCDE' }));
  assert.deepEqual([all.regs.length, all.whole, all.area, all.extras.length, all.mins, all.mode], [11, true, COUNTY, EXTRAS.length, 15, 'm3' + COUNTY]);
  assert.equal(classLink(classSearch({ modes: 'm', extras: [], room: 'HSABCDE' })).extras.length, 0, 'nothing chosen stays nothing');
  const odd = classLink('?room=<b>&g=xq&min=9999&r=서울,홍동면,홍동면&x=nzz');
  assert.deepEqual([odd.room, odd.gs, odd.mins, odd.regs, odd.extras], ['b000', 'm', 60, ['홍동면'], ['n']]);
  for (let i = 0; i < 20; i++) assert.match(roomCode(), /^HS[A-HJ-NP-Z2-9]{5}$/);
});

test('the wire format fits the shared database: places in tens of metres, the vehicle in the second decimal of f', () => {
  for (const mode of [...TRAVEL, 'boat']) for (const a of [0, 1.23, 3.14, 6.27, -0.4, 12]) {
    const w = encodeAt({ x: 34781.4, y: 26699, h: 321.7, facing: a, heading: a, mode }), d = decodeAt(JSON.parse(JSON.stringify(w)));
    assert.ok(w.x <= 3600 && w.f >= 0 && w.f < 6.3 && Number.isInteger(Math.round(w.f * 100)), JSON.stringify(w));
    assert.equal(d.mode, mode); assert.ok(Math.abs(d.x - 34781.4) <= 0.51 && Math.abs(d.h - 321.7) <= 0.51);
    assert.ok(Math.abs(Math.sin((d.facing - a) / 2)) < 0.06, `${a} -> ${d.facing}`);
  }
  assert.equal(CHARACTERS.length * COLORS.length, 30);
  assert.deepEqual([characterOf(0).kind, characterOf(29).color, characterOf(99).n, characterOf('x').n], ['explorer', 9, 29, 0]);
  for (let c = 0; c < 30; c++) assert.ok(Number.isInteger(flagColor(c)));
});

test('the places of a class: its 읍·면 only, numbered by the full list; the four outside the county never', () => {
  const all = playPlaces(MAPPED, AREAS); assert.equal(all.length, 219);
  for (const a of AREAS) { const l = playPlaces(MAPPED, [a]); assert.ok(l.length >= 6 && l.every((p) => areaOf(p) === a && MAPPED[p.index].id === p.id), a); }
  assert.ok(all.every((p) => ['n', 'h', 'l'].includes(groupOf(p))));
});

test('treasure clues never say the name, are unlike each other, and are the same for a class in each its own order', () => {
  for (const regs of [AREAS, ...AREAS.map((a) => [a]), ['홍성읍', '서부면']]) {
    const play = playPlaces(MAPPED, regs), opt = { room: 'HSTESTA', area: regs.join(), regs };
    const a = buildHunt(play, { ...opt, me: 'aaaaaaaaaa' }), b = buildHunt(play, { ...opt, me: 'bbbbbbbbbb' });
    assert.ok(a.length >= 2 && a.length <= 5, regs + ' ' + a.length);
    assert.deepEqual(a.map((p) => p.id).sort(), b.map((p) => p.id).sort(), 'one set for the class');
    assert.equal(new Set(a.map(clueOf)).size, a.length);
    for (const p of a) { const c = clueOf(p); assert.ok(!c.includes(p.name) && !/[<>]/.test(c) && c.length >= 14, p.name + ': ' + c); }
  }
});

test('missions can all be done in every choice of 읍·면', () => {
  for (const regs of [AREAS, ...AREAS.map((a) => [a]), ['은하면', '구항면']]) {
    const play = playPlaces(MAPPED, regs), ms = buildMissions(play, { regs, area: 'x' }), E = engine({ regs, modes: 'm' }).E;
    assert.ok(ms.length >= 2, String(regs));
    for (const p of play) E.st.got.push(p);
    assert.ok(E.missions.every((m) => E.done(m)), String(regs));
  }
});

test('things are scattered near the places, apart, the same for every device', () => {
  const play = playPlaces(MAPPED, ['홍성읍']), opt = () => ({ rnd: seeded('HSAbox'), stand: (p) => (p[0] % 7 < 1 ? null : p), apart: 60 });
  const a = scatter(play, 80, opt()), b = scatter(play, 80, opt());
  assert.deepEqual(a, b); assert.ok(a.length >= 70, String(a.length));
  for (let i = 0; i < a.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(a[i][0] - a[j][0], a[i][1] - a[j][1]) >= 60);
  assert.ok(amounts(219, AREAS).boxes <= 240 && amounts(6, ['은하면']).chests >= 8);
  for (const r of [0, 0.5, 0.999]) for (const area of AREAS) assert.equal(specialOf(area, r).length, 2);
});

// ---- the engine
const ok = { ok: true, json: async () => ({}) }, no = { ok: false, json: async () => null };
function engine({ modes = 'm', regs = ['홍성읍'], extras = null, me = 'me00000000', mins = 15, answer = () => ok } = {}) {
  let t = 1000; const out = [], puts = [], room = { data: {}, put: async (p, v) => { puts.push([p, v]); return answer(p, v); }, patch: async () => ok, del: async () => ok };
  const link = classLink(classSearch({ modes, regs, mins, extras, room: 'HSTESTA' }));
  const E = createEngine({ link, play: playPlaces(MAPPED, regs), me, room, now: () => t, wall: () => 1e12 + t, random: seeded('r'), emit: (k, d) => out.push([k, d]) });
  return { E, out, puts, room, go: (s) => { t += s * 1000; E.tick(); }, said: () => out.filter((o) => o[0] === 'say').map((o) => o[1].text), start: (n = '누리') => E.start(n, 3) };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test('도장 모으기: 100 a place and 100 for the first flag, half where a friend was first; a wrong answer closes the place', async () => {
  const g = engine({ modes: 't' }); g.start();
  const [a, b, c] = g.E.play;
  assert.equal(g.E.offer(a).ok, true);
  assert.equal(g.E.answer(a, true).gain, 100); await tick(); assert.equal(g.E.score(), 200, 'and the flag');
  assert.deepEqual(g.puts.find((p) => p[0] === 'flags/' + a.index)[1], { n: '누리', c: 3 });
  assert.equal(g.E.answer(a, true).gain, 0, 'once');
  g.E.heard({ flags: { [b.index]: { n: '하늘', c: 1 } } });
  assert.match(g.E.offer(b).text, /하늘 님이 먼저/); assert.equal(g.E.answer(b, true).gain, 50);
  g.E.answer(c, false); assert.equal(g.E.offer(c).ok, false); assert.equal(g.E.st.wrong, 1);
  assert.equal(g.E.score(), 250);
});

test('미션: 300 for each finished, 20 a place; the game ends when every mission is done', () => {
  const g = engine({ modes: 'm', extras: [] }); g.start();
  const by = (k, n) => g.E.play.filter((p) => groupOf(p) === k).slice(0, n);
  for (const p of [...by('h', 2), ...by('n', 2), ...by('l', 2)]) g.E.answer(p, true);
  assert.equal(g.E.missionsDone(), g.E.missions.length);
  assert.equal(g.E.score(), 6 * 20 + 300 * g.E.missions.length);
  g.E.settle(); assert.equal(g.E.st.over, true); assert.deepEqual(g.out.at(-1), ['over', { why: 'all' }]);
});

test('보물찾기: the clue moves on, a hint costs 60, another place is told so, a wrong answer loses that treasure', () => {
  const g = engine({ modes: 'h', extras: [] }); g.start();
  const hunt = g.E.hunt, other = g.E.play.find((p) => !hunt.includes(p));
  assert.equal(g.E.clue().n, 1);
  assert.match(g.E.answer(other, true).lines.join(), /단서의 그곳이 아니에요/);
  assert.equal(g.E.answer(hunt[0], true).gain, 300); assert.equal(g.E.clue().n, 2); assert.equal(g.out.at(-1)[0], 'clue');
  g.E.askHint({ x: 0, y: 0 }); g.E.askHint({ x: 0, y: 0 }); assert.equal(g.E.score(), 240); assert.match(g.E.clue().hint, /글자예요/);
  assert.match(g.E.answer(hunt[1], false).lines.join(), /놓쳤어요/); assert.equal(g.E.clue().n, 3);
  for (const p of hunt.slice(2)) g.E.answer(p, true);
  g.E.settle(); assert.equal(g.E.st.over, true); assert.equal(g.E.found(), hunt.length - 1);
});

test('a hint points the right way', () => {
  const p = { ...playPlaces(MAPPED, ['홍성읍'])[0], point: [1000, 1000] };
  assert.match(hintOf(p, { x: 1000, y: 5000 }, false), /북쪽으로 멀리/); assert.match(hintOf(p, { x: 900, y: 900 }, true), /^홍성읍에 있어요\. .*남동쪽으로 아주 가까워요/);
});

test('땅 뺏기: land is worth 100 while held, is safe for a minute, and can be taken back with another question', async () => {
  const g = engine({ modes: 'z', extras: [] }); g.start();
  const p = g.E.play[0], key = String(p.index);
  g.E.answer(p, true); await tick();
  assert.equal(g.E.lands(), 1); assert.equal(g.E.score(), 100); assert.equal(g.E.offer(p).ok, false);
  const now = 1e12 + 1000;
  g.E.heard({ flags: { [key]: { n: '누리', c: 3, o: 'me00000000', t: now }, [key + '_1']: { n: '하늘', c: 1, o: 'other00000', t: now } } });
  assert.equal(g.E.score(), 0); assert.match(g.said().at(-1), /하늘 님이 「.+」 땅을 가져갔어요/);
  assert.match(g.E.offer(p).text, /초 뒤에 도전/); assert.equal(g.E.offer(p).ok, false);
  g.go(SHIELD + 1); const o = g.E.offer(p); assert.deepEqual([o.ok, o.again], [true, true]);
  const q = g.E.question(p); assert.equal(q.options.filter((x) => x.ok).length, 1); assert.notEqual(q.text, p.quiz.question);
  g.E.answer(p, false); assert.match(g.E.offer(p).text, new RegExp(COOL + '초 뒤에 다시')); assert.equal(g.E.st.miss.length, 0, 'the place stays open');
  g.go(COOL + 1); g.E.answer(p, true); await tick();
  assert.equal(g.puts.at(-1)[0], 'flags/' + key + '_2'); assert.equal(g.E.lands(), 1); assert.equal(g.E.st.steals, 1); assert.equal(g.E.st.got.length, 1);
});

test('two at once: the database takes one flag, the other is told', async () => {
  const g = engine({ modes: 'z', extras: [], answer: (p) => (p.startsWith('flags/') ? no : ok) }); g.start();
  g.E.answer(g.E.play[0], true); await tick();
  assert.equal(g.E.lands(), 0); assert.match(g.said().at(-1), /간발의 차이/);
});

test('the shared chest pays both once, boxes come from a bag, people and specialties pay their points', () => {
  const g = engine({ modes: 't', extras: ['n', 'c', 'b', 'v', 'p', 't'] }); g.start();
  const tree = { 홍성읍0: { a: 'me00000000', b: 'pal0000000' }, 홍성읍1: { a: 'x', b: 'y' } };
  g.E.heard({ chests: tree }); g.E.heard({ chests: tree });
  assert.equal(g.E.score(), 100); assert.deepEqual(g.out.filter((o) => o[0] === 'chest').map((o) => o[1].mine), [true, false]);
  let sum = 0; for (let i = 0; i < 10; i++) sum += g.E.openBox(false);
  assert.equal(sum, 50); assert.equal(g.E.st.duds, 3); assert.equal(g.E.score(), 150);
  assert.equal(g.E.greet('a'), 10); assert.equal(g.E.greet('a'), 0); assert.ok(g.E.riddleFor('a')); assert.equal(g.E.riddleAnswer('a', true), 20); assert.equal(g.E.riddleFor('a'), null);
  for (let i = 0; i < 10; i++) g.E.pick('광천김');
  assert.equal(TITLES[g.E.st.title][1], '특산물 수집가'); assert.equal(g.E.score(), 280);
});

test('the clock: double points in the last minute, a surprise from the room\'s start, then the end', () => {
  const g = engine({ modes: 't', extras: ['d', 'e', 'q'], mins: 5 }); g.E.setClock({ skew: 0, t0: 1e12 + 1000 }); g.start();
  assert.equal(g.E.surprise(), null); g.go(95); assert.equal(g.E.surprise(), 'n');
  const n = g.E.play.find((p) => groupOf(p) === 'n'), l = g.E.play.filter((p) => groupOf(p) === 'l');
  assert.equal(g.E.answer(n, true).gain, 200); assert.equal(g.E.answer(l[0], true).gain, 100);
  assert.ok(!g.out.some((o) => o[0] === 'pop')); g.go(1); g.go(80); assert.ok(g.out.some((o) => o[0] === 'pop'), 'a pop quiz after a while');
  g.go(80); assert.equal(g.E.lastMinute(), true); assert.equal(g.E.answer(l[1], true).gain, 200);
  g.go(60); assert.equal(g.E.st.over, true); assert.equal(g.E.st.time, 300); assert.equal(g.E.answer(l[2], true).gain, 0);
  assert.equal(g.E.close(2, 3), g.E.score()); assert.equal(g.E.score(), 600); assert.equal(g.E.close(3, 3), 600, 'the review counts once');
});

test('the teacher\'s signals: stop and go on without losing time, gather only from now on, ranks shown or not', () => {
  const g = engine({ modes: 't', mins: 5 }); g.E.heard({ ctl: { gt: 5, gc: '홍성읍#' } }); g.start();
  assert.ok(!g.out.some((o) => o[0] === 'gather'), 'an old call');
  g.go(10); g.E.heard({ ctl: { pause: true, gt: 5, gc: '홍성읍#' } }); g.go(100); assert.equal(Math.round(g.E.st.left), 290);
  g.E.heard({ ctl: { pause: false, gt: 6, gc: '홍성읍#0' } }); g.go(1); assert.equal(Math.round(g.E.st.left), 289);
  assert.deepEqual(g.out.filter((o) => ['freeze', 'gather'].includes(o[0])).map((o) => o[1]), [{ on: true }, { on: false }, { area: '홍성읍' }]);
  assert.equal(g.E.ranksShown(), false); g.E.heard({ ctl: { gt: 6, gc: '홍성읍#1' } }); assert.equal(g.E.ranksShown(), true);
  g.E.answer(g.E.play[0], true);
  const r = g.E.ranks({ a: { n: '가', sc: 500 }, b: { n: '나', sc: g.E.score() }, c: { n: '다', sc: 0 } });
  assert.deepEqual([r.get('a'), r.get('b'), r.get('me00000000'), r.has('c')], [1, 2, 2, false]);
});

test('the class goal grows with the class and is reached once', () => {
  const g = engine({ modes: 't' }); g.start();
  g.E.heard({ s: { a: 1, b: 2, c: 3 } }); assert.deepEqual(g.out.at(-1), ['goal', { total: 6, target: 15, reached: false }]);
  g.E.heard({ s: { a: 9, b: 2, c: 4 } }); g.E.heard({ s: { a: 10, b: 2, c: 4 } });
  assert.deepEqual(g.out.filter((o) => o[0] === 'goal').map((o) => o[1].reached), [false, true, false]);
});

test('coming back after a reload keeps the score, places, time and treasure', () => {
  const g = engine({ modes: 'mh', extras: [] }); g.start(); g.go(100);
  g.E.answer(g.E.hunt[0], true); g.E.answer(g.E.play.find((p) => !g.E.hunt.includes(p)), false);
  const kept = JSON.parse(JSON.stringify(g.E.snapshot())), h = engine({ modes: 'mh', extras: [] });
  h.E.restore(kept); h.E.start(kept.name, kept.ch);
  assert.deepEqual([h.E.score(), h.E.st.got.length, h.E.st.miss.length, Math.round(h.E.st.left), h.E.clue().n, h.E.st.name], [g.E.score(), 1, 1, 800, 2, '누리']);
  h.E.restore({ got: ['x', 99999], left: -4, title: 'z' });
});

test('every villager quiz has three different answers and a reason', () => {
  for (const q of [...EASY, ...FUNNY]) { assert.equal(q.length, 5); assert.equal(new Set(q.slice(1, 4)).size, 3, q[0]); assert.ok(q[4]); }
  assert.ok(EASY.length + FUNNY.length >= 80);
});
