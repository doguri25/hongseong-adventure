// The class game's rules (src/class): the link, the wire format, missions, treasures, scoring, land, signals, ranks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLACES } from '#game/content.js';
import { classLink, classSearch, roomCode, AREAS, EXTRAS, COUNTY, MINUTES } from '../src/class/options.js';
import { encodeAt, decodeAt, characterOf, CHARACTERS, COLORS, flagColor } from '../src/class/wire.js';
import { playPlaces, groupOf, areaOf, clueOf, buildHunt, buildMissions, hintOf, scatter, seeded, specialOf, amounts, officeOf, startsOf, spotBeside } from '../src/class/plan.js';
import { createEngine, POINTS, SHIELD, WAITS, TITLES } from '../src/class/engine.js';
import { RIDES, opensAt, reachAt, ridesLine } from '../src/class/rides.js';
import { FACTOR } from '../src/sim/player.js';
import { surprises, raises, cycleOf, popTimes, CYCLE, FIRST, RUSH_TIME, TIME, BOOST, BOOST_TIME } from '../src/class/surprise.js';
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

test('도장 모으기: 100 a place, 100 more for the first flag there, 50 for one taken from a friend', async () => {
  const g = engine({ modes: 't', extras: ['f', 'w'] }); g.start();
  const [a, b, c] = g.E.play, at = 1e12 + 1000;
  assert.match(g.E.offer(a).text, /처음 맞히면 깃발을 꽂고 100점/); assert.equal(g.E.owner(a), null, 'nobody\'s yet');
  assert.equal(g.E.answer(a, true).gain, 100); await tick(); assert.equal(g.E.score(), 200, 'and the flag');
  assert.deepEqual(g.puts.find((p) => p[0] === 'flags/' + a.index)[1], { n: '누리', c: 3, o: 'me00000000', t: { '.sv': 'timestamp' } });
  assert.equal(g.E.answer(a, true).gain, 0, 'once'); assert.equal(g.E.offer(a).ok, false); assert.deepEqual(g.E.owner(a), { name: '누리', mine: true, c: 3 });
  // a friend's flag just planted: the stamp only; an older one: taken with the same answer
  g.E.heard({ flags: { [b.index]: { n: '하늘', c: 1, o: 'other00000', t: at }, [c.index]: { n: '하늘', c: 1, o: 'other00000', t: at - 90e3 } } });
  assert.deepEqual(g.E.owner(b), { name: '하늘', mine: false, c: 1 }, 'whose flag it is, by the nickname');
  assert.match(g.E.offer(b).text, /지금은 도장만/); assert.equal(g.E.answer(b, true).gain, 100); await tick(); assert.equal(g.E.score(), 300);
  assert.match(g.E.offer(c).text, /하늘 님 깃발이 있어요. 맞히면 뺏고 50점/); g.E.answer(c, true); await tick();
  assert.equal(g.puts.at(-1)[0], `flags/${c.index}_1`); assert.equal(g.E.score(), 450); assert.deepEqual([g.E.st.flags, g.E.st.steals, g.E.held()], [2, 1, 2]);
  // the one still guarded: after a minute, with another question
  assert.equal(g.E.offer(b).ok, false); assert.equal(g.E.offer(b).wait, SHIELD); g.go(SHIELD + 1);
  assert.deepEqual([g.E.offer(b).ok, g.E.offer(b).again], [true, true]); assert.notEqual(g.E.question(b).text, b.quiz.question);
  assert.equal(g.E.answer(b, true).gain, 0); await tick(); assert.equal(g.E.score(), 500); assert.match(g.said().at(-1), /하늘 님 깃발을 뺏었어요! \+50점/); assert.equal(g.E.st.got.length, 3, 'no second stamp');
  // and taken from this explorer: told, and it can be taken back
  g.E.heard({ flags: { [a.index + '_1']: { n: '하늘', c: 1, o: 'other00000', t: at + 61e3 } } });
  assert.match(g.said().at(-1), /하늘 님이 「.+」 깃발을 뺏어 갔어요/); assert.equal(g.E.score(), 500, 'points once earned stay'); assert.equal(g.E.held(), 2);
  g.go(SHIELD + 1); assert.equal(g.E.offer(a).ok, true);
});

test('a wrong answer takes 20 points and the quiz waits: 20 s, 40 s, then a minute; the right answer stays hidden', () => {
  const g = engine({ modes: 't', extras: ['w'] }); g.start();
  const [a, b] = g.E.play, q = g.E.question(a);
  assert.ok(q.hint, 'a hint for the next try');
  assert.deepEqual([g.E.answer(a, false).gain, g.E.score()], [0, 0], 'nothing to take yet, never below 0');
  assert.deepEqual([g.E.offer(a).ok, g.E.offer(a).wait], [false, WAITS[0]]); assert.equal(g.E.answer(a, true).gain, 0, 'not while it waits');
  assert.equal(g.E.answer(b, true).gain, 100);
  for (const wait of [WAITS[1], WAITS[2], WAITS[2]]) { g.go(200); const r = g.E.answer(a, false); assert.deepEqual([r.gain, r.wait], [POINTS.wrong, wait]); g.go(wait - 1); assert.equal(g.E.offer(a).ok, false); }
  assert.equal(g.E.score(), 40); g.go(1); assert.equal(g.E.offer(a).ok, true); assert.equal(g.E.answer(a, true).gain, 100); assert.equal(g.E.st.wrong, 4);
  const free = engine({ modes: 't', extras: [] }); free.start(); free.E.answer(b, true); assert.equal(free.E.answer(a, false).gain, 0); assert.equal(free.E.score(), 100); assert.equal(free.E.offer(a).ok, false, 'the wait is there without the cost too');
});

test('the wait stands still while the class is stopped, and a reload does not end it', () => {
  const g = engine({ modes: 't', extras: ['w'] }); g.start(); const a = g.E.play[0];
  g.E.answer(a, false); g.go(5); g.E.heard({ ctl: { pause: true } }); g.go(100); assert.equal(g.E.offer(a).wait, 15); g.E.heard({ ctl: { pause: false } }); assert.equal(g.E.offer(a).wait, 15);
  const h = engine({ modes: 't', extras: ['w'] }); h.E.restore(JSON.parse(JSON.stringify(g.E.snapshot()))); h.start(); assert.equal(h.E.offer(h.E.play[0]).wait, 15);
  h.go(15); assert.equal(h.E.answer(h.E.play[0], false).wait, WAITS[1], 'and the second miss is still the second');
});

test('미션: 300 for each finished, 20 a place; the game ends when every mission is done', () => {
  const g = engine({ modes: 'm', extras: [] }); g.start();
  const by = (k, n) => g.E.play.filter((p) => groupOf(p) === k).slice(0, n);
  for (const p of [...by('h', 2), ...by('n', 2), ...by('l', 2)]) g.E.answer(p, true);
  assert.equal(g.E.missionsDone(), g.E.missions.length);
  assert.equal(g.E.score(), 6 * 20 + 300 * g.E.missions.length);
  g.E.settle(); assert.equal(g.E.st.over, true); assert.deepEqual(g.out.at(-1), ['over', { why: 'all' }]);
});

test('미션: only a place that brings the mission on is shown the way to', () => {
  const { E } = engine({ modes: 'm', regs: AREAS }), m = E.missions.find((x) => x.areas), [a] = E.play, same = E.play.find((p) => p !== a && areaOf(p) === areaOf(a)), other = E.play.find((p) => areaOf(p) !== areaOf(a));
  assert.ok(m, 'one mission counts 읍·면'); assert.equal(E.helps(m, a), true);
  E.st.got.push(a); assert.deepEqual([a, same, other].map((p) => E.helps(m, p)), [false, false, true]);
  // following the card, place after place, finishes every mission
  for (const x of E.missions) for (let i = 0; !E.done(x); i++) { const p = E.play.find((q) => E.helps(x, q)), was = E.progress(x); assert.ok(p && i < 20, x.text); E.st.got.push(p); assert.equal(E.progress(x), was + 1); }
});

test('보물찾기: the clue moves on, a hint costs 60, another place is told so, a wrong answer keeps the treasure for later', () => {
  const g = engine({ modes: 'h', extras: ['w'] }); g.start();
  const hunt = g.E.hunt, other = g.E.play.find((p) => !hunt.includes(p));
  assert.equal(g.E.clue().n, 1);
  assert.match(g.E.answer(other, true).lines.join(), /단서의 그곳이 아니에요/);
  assert.equal(g.E.answer(hunt[0], true).gain, 300); assert.equal(g.E.clue().n, 2); assert.equal(g.out.at(-1)[0], 'clue');
  g.E.askHint({ x: 0, y: 0 }); g.E.askHint({ x: 0, y: 0 }); assert.equal(g.E.score(), 240); assert.match(g.E.clue().hint, /글자예요/);
  assert.equal(g.E.answer(hunt[1], false).gain, -20); assert.equal(g.E.clue().n, 2, 'the same clue'); g.go(WAITS[0]);
  for (const p of hunt.slice(1)) g.E.answer(p, true);
  g.E.settle(); assert.equal(g.E.st.over, true); assert.equal(g.E.found(), hunt.length); assert.equal(g.E.score(), 220 + 300 * (hunt.length - 1));
});

test('a hint points the right way', () => {
  const p = { ...playPlaces(MAPPED, ['홍성읍'])[0], point: [1000, 1000] };
  assert.match(hintOf(p, { x: 1000, y: 5000 }, false), /북쪽으로 멀리/); assert.match(hintOf(p, { x: 900, y: 900 }, true), /^홍성읍에 있어요\. .*남동쪽으로 아주 가까워요/);
});

test('땅 뺏기: land is worth 100 while held, 50 when it was taken from a friend, is safe for a minute and can be taken back', async () => {
  const g = engine({ modes: 'z', extras: ['w'] }); g.start();
  const p = g.E.play[0], key = String(p.index);
  g.E.answer(p, true); await tick();
  assert.equal(g.E.lands(), 1); assert.equal(g.E.score(), 100); assert.equal(g.E.offer(p).ok, false);
  const now = 1e12 + 1000;
  g.E.heard({ flags: { [key]: { n: '누리', c: 3, o: 'me00000000', t: now }, [key + '_1']: { n: '하늘', c: 1, o: 'other00000', t: now } } });
  assert.equal(g.E.score(), 0); assert.match(g.said().at(-1), /하늘 님이 「.+」 땅을 뺏어 갔어요/);
  assert.match(g.E.offer(p).text, /초 뒤에 도전/); assert.equal(g.E.offer(p).ok, false);
  g.go(SHIELD + 1); const o = g.E.offer(p); assert.deepEqual([o.ok, o.again], [true, true]); assert.match(o.text, /뺏고 50점/);
  const q = g.E.question(p); assert.equal(q.options.filter((x) => x.ok).length, 1); assert.notEqual(q.text, p.quiz.question); assert.equal(q.hint, '', 'another question comes next, so this one is answered');
  g.E.answer(p, false); assert.equal(g.E.offer(p).wait, WAITS[0]);
  g.go(WAITS[0]); g.E.answer(p, true); await tick();
  assert.equal(g.puts.at(-1)[0], 'flags/' + key + '_2'); assert.deepEqual([g.E.lands(), g.E.score(), g.E.st.steals, g.E.st.got.length], [1, 50, 1, 1]);
  g.E.answer(g.E.play[1], false); assert.equal(g.E.score(), 30, 'a wrong answer costs also the one who has only land');
  g.E.finish('time'); g.E.heard({ flags: { [key + '_3']: { n: '하늘', c: 1, o: 'other00000', t: now + 500e3 } } }); assert.equal(g.E.close(), 30, 'what is held at the end counts');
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
  assert.equal(g.E.riddleAnswer('b', false), 0, 'no cost where wrong answers cost nothing'); assert.equal(g.E.riddleFor('b'), null); assert.equal(g.E.riddleWait('b'), WAITS[0]); g.go(WAITS[0]); assert.ok(g.E.riddleFor('b'), 'another question after a while');
  for (let i = 0; i < 10; i++) g.E.pick('광천김');
  assert.equal(TITLES[g.E.st.title][1], '특산물 수집가'); assert.equal(g.E.score(), 280);
});

test('the clock: a pop quiz now and then, double points in the last minute, then the end', () => {
  const g = engine({ modes: 't', extras: ['d', 'q'], mins: 10 }); g.start(); const { first } = popTimes((k) => k === 'q');
  const [a, b, c, d] = g.E.play; assert.equal(g.E.answer(a, true).gain, 100); assert.equal(g.E.answer(b, true).gain, 100);
  assert.ok(!g.out.some((o) => o[0] === 'pop')); g.go(1); g.go(first - 2); assert.ok(!g.out.some((o) => o[0] === 'pop')); g.go(2); assert.ok(g.out.some((o) => o[0] === 'pop'), 'a pop quiz after a while'); assert.equal(g.E.popAnswer(false), 0);
  g.go(600 - first - 62); assert.equal(g.E.lastMinute(), false); g.go(2); assert.equal(g.E.lastMinute(), true); assert.equal(g.out.filter((o) => o[0] === 'pop').length, 1, 'one in ten minutes'); assert.equal(g.out.filter((o) => o[0] === 'last').length, 1); assert.equal(g.E.answer(c, true).gain, 200);
  g.go(60); assert.equal(g.E.st.over, true); assert.equal(g.E.st.time, 600); assert.equal(g.E.answer(d, true).gain, 0);
  assert.equal(g.E.close(2, 3), g.E.score()); assert.equal(g.E.score(), 500); assert.equal(g.E.close(3, 3), 500, 'the review counts once');
});

test('a pop quiz is never the question answered a moment ago', () => {
  for (let k = 0; k < 12; k++) {
    const g = engine({ modes: 't', extras: ['q'], mins: 15 }); g.start();
    const [a, b] = g.E.play, pops = () => g.out.filter((o) => o[0] === 'pop').map((o) => o[1].question.tag);
    g.go(1); g.go(popTimes((k) => k === 'q').first - 5); g.E.answer(a, true); g.go(10); assert.deepEqual(pops(), [], 'only the place answered 10 s ago: nothing yet');
    g.go(15); g.E.answer(b, true); g.go(8); assert.equal(pops().length, 1); assert.ok(pops()[0].includes(a.name), pops()[0]);
  }
});

test('a flag won while the network was away is planted once it is back, and never paid twice', async () => {
  let net = false; const g = engine({ modes: 't', extras: ['f'], answer: (p) => { if (p.startsWith('flags/') && !net) throw new Error('offline'); return ok; } }); g.start();
  const [a, b, c] = g.E.play, late = 1e12 - 200e3;
  g.E.answer(a, true); await tick(); assert.equal(g.E.score(), 100, 'the stamp'); assert.match(g.said().at(-1), /연결되면 바로 꽂아요/); assert.equal(g.E.offer(a).ok, false);
  g.go(3); g.E.heard({}); await tick(); assert.equal(g.E.score(), 100, 'still away'); assert.equal(g.said().length, 1, 'said once');
  net = true; g.go(3); g.E.heard({}); await tick(); assert.deepEqual([g.E.score(), g.E.st.flags, g.E.held()], [200, 1, 1]);
  g.go(3); g.E.heard({}); await tick(); assert.equal(g.E.score(), 200, 'once');
  // the write arrived although its answer did not; and a friend who was there first keeps the flag
  net = false; g.E.answer(b, true); g.E.answer(c, true); await tick(); net = true; g.go(3); const puts = g.puts.length;
  g.E.heard({ flags: { [b.index]: { n: '누리', c: 3, o: 'me00000000', t: late }, [c.index]: { n: '하늘', c: 1, o: 'other00000', t: late } } }); await tick();
  assert.deepEqual([g.E.score(), g.E.st.flags, g.E.held(), g.puts.length], [500, 2, 2, puts]); assert.match(g.said().at(-1), /다른 친구가 먼저/); assert.equal(g.E.offer(c).ok, true, 'and it can be taken with another question');
});

test('a flag waiting for the network outlives a reload; a server that is busy does not lose it, one that refuses does', async () => {
  let status = 500; const answer = (p) => (p.startsWith('flags/') && status ? { ok: false, status, json: async () => null } : ok), g = engine({ modes: 't', extras: ['f'], answer }); g.start();
  const [a, b] = g.E.play; g.E.answer(a, true); await tick(); assert.match(g.said().at(-1), /연결되면 바로 꽂아요/);
  const h = engine({ modes: 't', extras: ['f'], answer }); h.E.restore(JSON.parse(JSON.stringify(g.E.snapshot()))); h.start();
  status = 0; h.go(3); h.E.heard({}); await tick(); assert.deepEqual([h.E.score(), h.E.st.flags, h.puts.at(-1)[0]], [200, 1, 'flags/' + a.index]);
  status = 401; h.E.answer(b, true); await tick(); assert.match(h.said().at(-1), /다른 친구가 먼저/); assert.equal(h.E.st.flags, 1);
});

test('the review pays in full, also to someone whose land was taken after a wrong answer had cost points', async () => {
  const g = engine({ modes: 'z', extras: ['w', 'r'], mins: 5 }); g.start(); const [a, b] = g.E.play;
  g.E.answer(a, true); await tick(); g.E.answer(b, false); assert.equal(g.E.score(), 80);
  g.go(90); g.E.heard({ flags: { [a.index + '_1']: { n: '하늘', c: 1, o: 'other00000', t: 1e12 + 91e3 } } }); assert.equal(g.E.score(), 0, 'nothing left, and a debt nobody sees');
  g.go(301); assert.equal(g.E.st.over, true); assert.equal(g.E.close(1, 1), POINTS.review);
});

test('the result outlives a closed tablet: the end, the review so far and the score come back', async () => {
  const g = engine({ modes: 't', extras: ['r'], mins: 5 }); g.start(); for (const p of g.E.play.slice(0, 3)) g.E.answer(p, true);
  g.go(301); assert.equal(g.E.st.over, true); g.E.reviewed(1, 3);
  const h = engine({ modes: 't', extras: ['r'], mins: 5 }); h.E.restore(JSON.parse(JSON.stringify(g.E.snapshot()))); h.start('누리');
  assert.deepEqual([h.E.st.on, h.E.st.over, h.E.st.why, h.E.st.time, h.E.st.doneN, h.E.st.reviewed], [false, true, 'time', 300, 3, [1, 3]]);
  assert.equal(h.E.close(...h.E.st.reviewed), 350); assert.equal(h.E.close(3, 3), 350); assert.deepEqual(h.E.st.parts, g.E.st.parts);
  assert.equal(engine({ modes: 't' }).E.snapshot().end, undefined);
});

test('a flag is guarded for a minute at the most, also on a device whose clock is wrong', () => {
  const g = engine({ modes: 'z', extras: [] }); g.start(); const [a] = g.E.play;
  g.E.heard({ flags: { [a.index]: { n: '하늘', c: 1, o: 'other00000', t: 1e12 + 600e3 } } }); assert.equal(g.E.shieldLeft(a.index), SHIELD);
});

// ---- 돌발 미션
const ALL = EXTRAS.map((e) => e[0]), room0 = 1e12 + 1000;
const missionsOf = ({ modes = 't', regs = ['홍성읍'], extras = ALL, room = 'HSTESTA', me = 'me00000000' } = {}) => {
  const link = classLink(classSearch({ modes, regs, extras, room })), play = playPlaces(MAPPED, regs), hunt = link.has('h') ? buildHunt(play, { room, area: link.area, me, regs: link.regs }) : [];
  return { play, hunt, at: surprises({ room, play, regs: link.regs, on: link.on, has: link.has, hunt }) };
};

test('돌발 미션: every other one calls to a place, the rest take turns; the same for the whole class, none that cannot be met', () => {
  for (const regs of [AREAS, ['홍성읍'], ['은하면'], ['서부면', '결성면']]) for (const modes of ['m', 't', 'h', 'z', 'mthz']) {
    const a = missionsOf({ modes, regs }), b = missionsOf({ modes, regs, me: 'bbbbbbbbbb' }), kinds = new Set();
    for (let n = 0; n < 24; n++) {
      const m = a.at(n); assert.deepEqual([m.kind, m.text, m.k], [b.at(n).kind, b.at(n).text, b.at(n).k], 'every device finds the same');
      kinds.add(m.kind); assert.ok(m.k >= 2 && m.text.length <= 40 && m.text.includes(m.k + '배'), m.text);
      if (n % 2 === 0) { assert.equal(m.kind, 'rush'); assert.ok(a.play.includes(m.place) && m.place.category !== '섬' && !a.hunt.includes(m.place), 'a place of the game, not over the sea, no treasure given away'); assert.match(m.text, /(으로|로) 오면 얻는 점수 3배$/); } else assert.notEqual(m.kind, 'rush');
      if (m.group) assert.ok(a.play.some((p) => raises(m, 'place', p))); if (m.area) assert.ok(regs.includes(m.area));
    }
    assert.ok(kinds.has('flag') && kinds.has('goods') && kinds.has('folk') && kinds.has('chest')); assert.equal(kinds.has('area'), regs.length > 1 && modes !== 'z'); assert.equal(kinds.has('one'), modes !== 'z');
  }
  const bare = missionsOf({ modes: 'z', extras: ['e'] }); assert.equal(bare.at(1).kind, 'flag');
  assert.notEqual(missionsOf({ room: 'HSOTHER' }).at(0).place.id + missionsOf({ room: 'HSOTHER' }).at(2).place.id, missionsOf().at(0).place.id + missionsOf().at(2).place.id, 'another class, other places');
});

test('돌발 미션: once in ten minutes, the first after three; whoever arrives earns three times as much for a while', async () => {
  const g = engine({ modes: 't', extras: ['e', 'f', 'p'], mins: 30 }); g.E.setClock({ skew: 0, t0: room0 }); g.start(); g.go(FIRST - 1);
  const [a, b, c] = g.E.play; assert.equal(g.E.surprise(), null); assert.equal(g.E.arrive(), false);
  g.go(1); const m = g.E.surprise(); assert.deepEqual([m.kind, Math.round(m.left)], ['rush', RUSH_TIME]); assert.equal(g.out.filter((o) => o[0] === 'surprise').length, 1);
  assert.equal(g.E.answer(a, true).gain, 100, 'nothing yet for those on the way'); await tick(); assert.equal(g.E.score(), 200);
  g.go(20); assert.equal(g.E.arrive(), true); assert.equal(g.E.arrive(), false, 'once'); assert.equal(g.E.score(), 250); assert.deepEqual(g.out.filter((o) => o[0] === 'boost').at(-1)[1], { k: BOOST, time: BOOST_TIME });
  const kept = JSON.parse(JSON.stringify(g.E.snapshot())), h = engine({ modes: 't', extras: ['e', 'f', 'p'] }); h.E.restore(kept); h.start(); assert.equal(h.E.boostLeft(), BOOST_TIME); assert.deepEqual([...h.E.st.rushed], [0]);
  assert.equal(g.E.answer(b, true).gain, 300); await tick(); assert.equal(g.E.score(), 850, 'the flag too'); assert.equal(g.E.pick('광천김'), 30);
  g.go(BOOST_TIME); assert.equal(g.E.boostLeft(), 0); assert.equal(g.E.pick('광천김'), 10); g.go(CYCLE - 20 - BOOST_TIME - 1); assert.equal(g.E.surprise(), null); g.go(1); assert.equal(g.E.surprise()?.n, 1, 'the next one');
  g.go(TIME); assert.equal(g.E.surprise(), null); g.go(CYCLE - TIME); assert.equal(g.E.surprise().n, 2);
});

test('돌발 미션: one that is up, or comes up, while the class is stopped waits as well', () => {
  const g = engine({ modes: 't', extras: ['e'], mins: 30 }); g.E.setClock({ skew: 0, t0: room0 }); g.start(); g.go(FIRST + 20);
  const left = () => { const m = g.E.surprise(); return m && [m.n, Math.round(m.left)]; };
  assert.deepEqual(left(), [0, RUSH_TIME - 20]); g.E.heard({ ctl: { pause: true } }); g.go(300); assert.deepEqual(left(), [0, RUSH_TIME - 20]);
  g.E.heard({ ctl: { pause: false } }); g.go(30); assert.deepEqual(left(), [0, RUSH_TIME - 50]); assert.equal(g.E.arrive(), true, 'whoever was on the way still gets there');
  g.go(RUSH_TIME); assert.notEqual(left()?.[0], 0);
  const h = engine({ modes: 't', extras: ['e'], mins: 30 }); h.E.setClock({ skew: 0, t0: room0 }); h.start(); h.go(FIRST - 10); h.E.heard({ ctl: { pause: true } }); h.go(15); assert.equal(Math.round(h.E.surprise().left), RUSH_TIME - 5);
  h.go(400); h.E.heard({ ctl: { pause: false } }); h.go(1); assert.deepEqual([h.E.surprise().n, Math.round(h.E.surprise().left)], [0, RUSH_TIME - 6]);
});

test('돌발 미션: each kind raises what it names and nothing else, and two never multiply', async () => {
  const g = engine({ modes: 't', extras: ALL.filter((k) => k !== 'q'), regs: ['홍성읍', '홍북읍'], mins: 60 }); g.E.setClock({ skew: 0, t0: room0 }); g.start(); g.go(FIRST);
  const seen = {}, took = []; let i = 0;
  for (let n = 0; n < 14; n++, g.E.setClock({ t0: room0 - n * (CYCLE - 180) * 1000 }), g.go(180)) {   // the room's clock runs ahead: the game itself is not over yet
    const m = g.E.surprise(); if (seen[m.kind]) continue; seen[m.kind] = 1;
    const p = g.E.play.find((q) => !g.E.st.got.includes(q) && raises(m, 'place', q)) || g.E.play.find((q) => !g.E.st.got.includes(q)), other = g.E.play.find((q) => !g.E.st.got.includes(q) && q !== p && !raises(m, 'place', q)), s = g.E.score();
    const gain = g.E.answer(p, true).gain, flag = await tick() ?? g.E.score() - s - gain, box = g.E.pick('광천김'), hi = g.E.greet('v' + i++), next = other ? g.E.answer(other, true).gain : 100;
    took.push([m.kind, gain, flag, box, hi, next]); await tick();
  }
  const of = Object.fromEntries(took.map(([k, ...v]) => [k, v]));
  assert.deepEqual(of.group, [200, 200, 10, 10, 100]); assert.deepEqual(of.area, [200, 200, 10, 10, 100]); assert.deepEqual(of.one.slice(0, 4), [300, 100, 10, 10]);
  assert.deepEqual(of.flag, [100, 200, 10, 10, 100]); assert.deepEqual(of.goods, [100, 100, 30, 10, 100]); assert.deepEqual(of.folk, [100, 100, 10, 30, 100]); assert.deepEqual(of.rush, [100, 100, 10, 10, 100]);
  g.E.st.boostEnd = Infinity; assert.equal(g.E.times('goods'), 3);
});

test('돌발 퀴즈 and 돌발 미션 together interrupt once in ten minutes, in turns', () => {
  for (const extras of [['e', 'q'], ['e'], ['q']]) {
    const g = engine({ modes: 't', extras, mins: 60 }), when = []; g.E.setClock({ skew: 0, t0: room0 }); g.start(); g.E.answer(g.E.play[0], true); let seen = 0;
    for (let s = 0; s < 3500; s += 5) { g.go(5); const come = g.out.filter((o) => o[0] === 'pop' || o[0] === 'surprise'); if (come.length > seen) { seen = come.length; when.push([come.at(-1)[0], s]); } }
    assert.ok(when.length === 6, `${extras}: ${when.length} in an hour`); for (let i = 1; i < when.length; i++) assert.ok(when[i][1] - when[i - 1][1] >= 560, `${extras}: ${when[i - 1]} then ${when[i]}`);
    if (extras.length === 2) assert.deepEqual(when.map((w) => w[0]), ['surprise', 'pop', 'surprise', 'pop', 'surprise', 'pop']);
  }
});

test('돌발 미션 in 땅 뺏기: land keeps its worth, the flag planted in time pays its extra at once', async () => {
  const g = engine({ modes: 'z', extras: ['e'], mins: 30 }); g.E.setClock({ skew: 0, t0: room0 }); g.start(); g.go(FIRST + CYCLE);
  assert.equal(g.E.surprise().kind, 'flag'); g.E.answer(g.E.play[0], true); await tick(); assert.equal(g.E.score(), 200); assert.match(g.said().at(-1), /\+100점 · 내 땅 1개/);
  g.go(TIME); g.E.answer(g.E.play[1], true); await tick(); assert.equal(g.E.score(), 300);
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
  assert.deepEqual([h.E.score(), h.E.st.got.length, h.E.st.tries.size, Math.round(h.E.st.left), h.E.clue().n, h.E.st.name], [g.E.score(), 1, 1, 800, 2, '누리']);
  h.E.restore({ got: ['x', 99999], tries: [['x', 1]], cool: [[99999, 5]], miss: [3], left: -4, title: 'z' });
});

test('every villager quiz has three different answers and a reason', () => {
  for (const q of [...EASY, ...FUNNY]) { assert.equal(q.length, 5); assert.equal(new Set(q.slice(1, 4)).size, 3, q[0]); assert.ok(q[4]); }
  assert.ok(EASY.length + FUNNY.length >= 80);
});

// ---- the vehicles open one after another
test('탈것: on foot at first, then one after another by a share of the time chosen; all of them well before the end', () => {
  for (const r of RIDES) assert.equal(r.times, FACTOR[r.mode], r.mode);
  assert.deepEqual(['walk', ...RIDES.map((r) => r.mode)], TRAVEL, 'every way to travel, in the order of the picker');
  assert.deepEqual(RIDES.map((r) => opensAt(r, 15)), [90, 180, 360, 495, 630]);
  assert.equal(ridesLine(15), '자전거 1분 30초, 자동차 3분, 슈퍼카 6분, 느린 비행기 8분 15초, 비행기 10분 30초');
  assert.equal(ridesLine(5), '자전거 30초, 자동차 1분, 슈퍼카 2분, 느린 비행기 2분 45초, 비행기 3분 30초');
  for (const mins of MINUTES) { const at = RIDES.map((r) => opensAt(r, mins)); assert.deepEqual(at, [...at].sort((a, b) => a - b)); assert.ok(at[0] >= 30 && at.at(-1) <= mins * 60 - 90, 'time left to fly in ' + mins); }
});

test('탈것 in a game: locked until its time, told once, not told again after a reload, held while the teacher stops the class, free after the end', () => {
  const g = engine({ modes: 't', extras: ['r'], mins: 10 }), rides = (x) => x.out.filter((o) => o[0] === 'ride').map((o) => o[1].ride.mode);
  assert.equal(g.E.rideLeft('bike'), 60, 'before the start too'); g.start(); g.go(20);
  assert.deepEqual(['walk', ...RIDES.map((r) => r.mode)].map(g.E.rideLeft), [0, 40, 100, 220, 310, 400]); assert.deepEqual(rides(g), []);
  g.E.heard({ ctl: { pause: true } }); g.go(100); assert.equal(g.E.rideLeft('bike'), 40); g.E.heard({ ctl: { pause: false } });
  g.go(39); assert.equal(g.E.rideLeft('bike'), 1); g.go(1); assert.equal(g.E.rideLeft('bike'), 0); g.go(5); assert.deepEqual(rides(g), ['bike']);
  const h = engine({ modes: 't', extras: ['r'], mins: 10 }); h.E.restore(JSON.parse(JSON.stringify(g.E.snapshot()))); h.start(); h.go(1);
  assert.equal(h.E.rideLeft('bike'), 0); assert.equal(h.E.rideLeft('car'), 54); assert.deepEqual(rides(h), [], 'the bicycle was told before the reload');
  h.go(200); assert.deepEqual(rides(h), ['supercar'], 'a tablet asleep for a while hears of the last one'); assert.equal(h.E.rideLeft('car'), 0);
  h.E.answer(h.E.play[0], true); h.E.finish('time'); assert.equal(h.E.rideLeft('plane'), 0);
});

test('돌발 미션 and 탈것: the place it calls to can be reached in time from the start with what is open by then', () => {
  for (const mins of MINUTES) for (const room of ['HSAAAAA', 'HSBCDEF', 'HSX2345']) for (const modes of ['mt', 'h', 'z']) {
    const link = classLink(classSearch({ modes, mins, room })), play = playPlaces(MAPPED, link.regs), homes = startsOf(play, link.regs).map((p) => p.point), on = { room, play, regs: link.regs, on: link.on, has: link.has, mins };
    const a = surprises(on), late = surprises(on), seen = [];
    const every = cycleOf(link.on);
    for (let n = 0; FIRST + n * every < mins * 60; n++) {
      const m = a(n), used = FIRST + n * every, near = (p, time) => homes.every((h) => Math.hypot(p.point[0] - h[0], p.point[1] - h[1]) <= reachAt(mins, used, time));
      if (m.place) { assert.ok(near(m.place, RUSH_TIME), `${mins} min, ${used} s: ${m.place.name}`); seen.push(m.place); }
      if (m.area) assert.ok(play.some((p) => areaOf(p) === m.area && near(p, 90)), `${mins} min, ${used} s: ${m.area}`);
    }
    assert.equal(new Set(seen).size, seen.length, 'never the same place twice'); if (mins === 30) assert.equal(late(8).text, a(8).text, 'who joins late finds the same');
  }
});

test('the whole county sets out from 홍성읍 or 내포, chosen 읍·면 from the first of them', () => {
  const from = (regs) => startsOf(playPlaces(MAPPED, regs), regs).map((p) => p.name);
  assert.deepEqual(from(AREAS), ['홍성읍 행정복지센터', '충남도서관']); assert.deepEqual(from(['홍북읍']), ['홍북읍 행정복지센터']); assert.deepEqual(from(['홍북읍', '홍성읍']), ['홍북읍 행정복지센터']);
  assert.deepEqual(AREAS.map((a) => officeOf(MAPPED, a).name), AREAS.map((a) => a + ' 행정복지센터'));
});

test('everyone starts near the office: a spot in the water or against a house is passed over, never traded for a far one', () => {
  const o = [1000, 2000], rnd = seeded('자리'), far = (q) => Math.hypot(q[0] - o[0], q[1] - o[1]);
  for (let i = 0; i < 300; i++) { const q = spotBeside(o, (p) => p, () => true, rnd); assert.ok(far(q) >= 69.9 && far(q) <= 130.1); }
  const narrow = ([x, y]) => (x > 1050 && x < 1090 ? [x, y] : null);   // ground only in a strip between a stream and the houses
  for (let i = 0; i < 300; i++) { const q = spotBeside(o, narrow, () => true, rnd); assert.ok(q === o || (q[0] > 1050 && q[0] < 1090 && far(q) < 380), String(q)); }
  assert.ok(far(spotBeside(o, () => [9000, 9000], () => true, rnd)) === 0, 'not to a shore far away'); assert.ok(far(spotBeside(o, (p) => p, () => false, rnd)) < 380, 'beside somebody rather than nowhere');
});
