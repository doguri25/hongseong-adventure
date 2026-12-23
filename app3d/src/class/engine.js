// One explorer's class game: the clock, the score, stamps, missions, treasures, flags and land, chests and boxes,
// titles, the class goal, the 돌발 미션 (surprise.js), ranks, the teacher's signals and the end. The rules are 충남
// 디오라마's, and beyond them: a wrong answer costs points and the quiz waits before it can be tried again, and the first
// flag at a place is worth more than one taken from a friend. Pure: no DOM, no three.js; main.js's class glue
// (class/play.js) draws what `emit` tells of and calls the rest.
//
// createEngine({link, play, me, room, now, wall, random, emit}) -> E. link: options.js classLink; play: plan.js
// playPlaces; room: net/room.js (or a stand-in); now() ms that only runs forward; wall() ms of the day.
// emit(kind, data): say {text} | score | clue (a new treasure clue: show the panel) | flags (E.flags changed) | chest
// {key, mine} | goal {total, target, reached} | surprise {mission} | last (the last minute) | ride {ride} (a vehicle opened: rides.js) | boost {k, time} (arrived
// where a mission called) | freeze {on} | gather {area} | pop {question} | title {text} | push (report at once) | over {why}
import { SERVER_TIME } from '../net/room.js';
import { AREAS } from './options.js';
import { GROUPS, buildHunt, buildMissions, progressOf, groupOf, areaOf, hintOf, clueOf, shuffle, plain, seeded } from './plan.js';
import { EASY, FUNNY } from './riddles.js';
import { surprises, raises, cycleOf, popTimes, FIRST, BOOST, BOOST_TIME } from './surprise.js';
import { rideLeft, openRides } from './rides.js';

export const POINTS = { stamp: 100, visit: 20, mission: 300, treasure: 300, hint: -60, flag: 100, steal: 50, chest: 100, greet: 10, riddle: 20, pick: 10, pop: 40, review: 50, wrong: -20, riddleWrong: -10, rush: 50 };
export const SHIELD = 60, WAITS = [20, 40, 60];   // s: a new flag is safe; before a quiz answered wrong once, twice, more often can be tried again
export const POP_TIME = 20, POP_REST = 60e3, KEEP = 600e3;
export const TITLES = [['h', '문화유산 박사'], ['n', '자연 탐험가'], ['l', '고장 살림꾼'], ['f', '깃발 대장'], ['c', '단짝 탐험가'], ['p', '특산물 수집가']];
const BAD = ['꽝! 개구리가 튀어나왔어요', '꽝! 방귀 주머니가 터졌어요', '꽝! 도깨비가 장난을 쳤어요', '꽝! 먼지만 잔뜩 뒤집어썼어요'];
const BAG = { plain: [10, 10, 10, 10, 10, 10, 10, 0, -10, -10], gold: [30, 30, 30, -20] };
const NUMBERS = ['pts', 'wrong', 'hints', 'flags', 'steals', 'picks', 'boxes', 'duds', 'riddles', 'title'], ENDING = ['why', 'time', 'doneN', 'parts', 'atEnd', 'reviewed', 'review', 'final'];

/**
 * A question for the screen: {tag, text, options: [{text, ok}] in a random order, why}; html: the texts are the game's
 * own HTML; hint: it will be asked again after a wrong answer, so then the right one is not shown, only this hint.
 */
export function asQuestion({ tag = '', text, options, answer = 0, why = '', hint = '', html = false }, random = Math.random) {
  return { tag, text, why, hint, html, options: shuffle(options.map((t, i) => ({ text: t, ok: i === answer })), random) };
}

export function createEngine({ link, play, me, room, now = () => performance.now(), wall = Date.now, random = Math.random, emit = () => {} }) {
  const M = link.has('m'), T = link.has('t'), H = link.has('h'), Z = link.has('z'), X = link.on;
  const byIndex = new Map(play.map((p) => [p.index, p])), missions = M ? buildMissions(play, link) : [];
  const hunt = H ? buildHunt(play, { room: link.room, area: link.area, me, regs: link.regs }) : [];
  const F = !Z && X('f'), missionAt = X('e') ? surprises({ room: link.room, play, regs: link.regs, on: X, has: link.has, hunt, mins: link.mins }) : () => null;   // F: flags beside another way to play
  const cycle = cycleOf(X), pops = popTimes(X);
  const st = { on: false, over: false, name: '', ch: 0, t0: 0, left: link.mins * 60, pausedAt: 0, pts: 0, wrong: 0, hints: 0, got: [], tries: new Map(), hi: 0, missionsDone: 0,
    flags: 0, steals: 0, chests: {}, boxes: 0, duds: 0, picks: 0, riddles: 0, met: new Set(), solved: new Set(), title: -1, titles: new Set(), hintsFor: {}, boostEnd: 0, rushed: new Set(), ones: new Set(), atEnd: null, time: 0, final: null, review: null, reviewed: null, why: '' };
  const land = new Map(), cool = new Map(), folkCool = new Map(), bags = { plain: [], gold: [] };   // land: place index -> {k, o, n, c, t}; cool, folkCool: until when (ms) a quiz waits
  const say = (text) => emit('say', { text });
  let skew = 0, roomT0 = 0, rankSwitch = '', frozen = false, gatherSeen = null, goalKey = '', goalHit = false, missionN = -1, lastSaid = false, ridesOpen = 0, popAt = 0, riddleN = 0, lastPlace = null, lastAt = -1e12, carried = null;
  const popAsked = new Set(), retaken = new Set(), riddleOrder = shuffle([...EASY.map((q) => [q, '마을 사람 퀴즈']), ...FUNNY.map((q) => [q, '넌센스 퀴즈'])], seeded(link.room + me));

  // ---- the score. Land counts while it is held: a place nobody had is worth more than one taken from a friend
  const clockNow = () => st.pausedAt || now(), left = (until) => Math.max(0, Math.ceil(((until || 0) - clockNow()) / 1000));
  const held = () => { if (st.atEnd) return st.atEnd.n; let n = 0; for (const o of land.values()) if (o.o === me) n++; return n; };
  const landPoints = () => { if (!Z) return 0; if (st.atEnd) return st.atEnd.pts; let n = 0; for (const o of land.values()) if (o.o === me) n += o.k ? POINTS.steal : POINTS.flag; return n; };
  const lands = () => (Z ? held() : 0), score = () => Math.max(0, st.pts + landPoints());
  /** Adds n points, or takes them as far as there are any -> what it came to. */
  function add(n) {
    const sum = st.pts + landPoints(), v = n < 0 ? -Math.min(-n, Math.max(0, sum)) : n;
    if (v > 0 && sum < 0) st.pts -= sum;   // land lost since: a debt nobody sees
    st.pts += v; emit('score'); return v || 0;
  }
  /** The 돌발 미션 now: surprise.js's, and `left` (s); or null. */
  function surprise() {
    if (!roomT0 || !X('e')) return null;
    if (carried) {   // up while the teacher had the class stopped: it stood still too
      const rest = st.pausedAt ? carried.left : (carried.until - now()) / 1000;
      if (rest > 0) return { ...carried.m, left: rest };
      carried = null;
    }
    const s = (wall() + skew - roomT0) / 1000 - FIRST, n = Math.floor(s / cycle), m = s < 0 ? null : missionAt(n), rest = m ? m.time - (s - n * cycle) : 0;
    if (rest <= 0) return null;
    if (st.pausedAt) carried = { m, left: rest };   // come up while the class stands still: it waits as well
    return { ...m, left: rest };
  }
  const lastMinute = () => X('d') && st.left <= 60, boostLeft = () => left(st.boostEnd);
  /** How many times as much `what` (place | flag | goods | chest | folk | pop) earns now, at place `p`: the best there is, never one on top of another. */
  function times(what, p = null) {
    const m = surprise();
    return Math.max(1, lastMinute() ? 2 : 1, boostLeft() ? BOOST : 1, m && raises(m, what, p) && !(m.kind === 'one' && st.ones.has(m.n)) ? m.k : 1);
  }
  /** Standing where the mission calls: everything earns more for a while, once a mission. */
  function arrive() {
    const m = surprise();
    if (!st.on || m?.kind !== 'rush' || st.rushed.has(m.n)) return false;
    st.rushed.add(m.n); st.boostEnd = now() + BOOST_TIME * 1000; add(POINTS.rush);
    emit('boost', { k: BOOST, time: BOOST_TIME });
    return true;
  }

  // ---- missions, treasures
  const progress = (m) => progressOf(m, st.got), done = (m) => progress(m) >= m.need;
  /** Would the stamp of place `p` bring mission `m` on? (One that counts 읍·면 wants a new 읍·면, not just any place.) */
  const helps = (m, p) => !st.got.includes(p) && m.fits(p) && !(m.areas && st.got.some((q) => areaOf(q) === areaOf(p)));
  const missionsDone = () => missions.filter(done).length, found = () => hunt.filter((p) => st.got.includes(p)).length;
  const skipSolved = () => { const from = st.hi; while (st.hi < hunt.length && st.got.includes(hunt[st.hi])) st.hi++; return st.hi - from; };
  const allDone = () => (!M || missions.every(done)) && (!H || st.hi >= hunt.length);
  const finished = () => !Z && (st.got.length >= play.length || (!T && allDone()));
  const doneCount = () => (M ? missionsDone() : 0) + (H ? found() : 0) + (T ? st.got.length : 0);
  const parts = () => [M && ['미션', `${missionsDone()}/${missions.length}`], H && ['보물', `${found()}/${hunt.length}`], T && ['도장', `${st.got.length}개`], Z && ['내 땅', `${lands()}개`], F && ['내 깃발', `${held()}개`]].filter(Boolean);
  const used = () => Math.min(link.mins * 60, Math.round(((st.pausedAt || now()) - st.t0) / 1000));

  const spent = () => link.mins * 60 - st.left;

  // ---- titles
  function retitle() {
    if (!X('t')) return;
    const c = { n: 0, h: 0, l: 0 };
    for (const p of st.got) c[groupOf(p)]++;
    const has = { h: c.h >= 3, n: c.n >= 3, l: c.l >= 3, f: st.flags >= (Z ? 5 : 3), c: Object.keys(st.chests).length >= 2, p: st.picks >= 10 };
    TITLES.forEach(([k, text], i) => { if (!has[k] || st.titles.has(i)) return; st.titles.add(i); st.title = i; emit('title', { text }); emit('push'); });
  }

  // ---- flags. The first in the class to solve a place plants one (flags/<place>); taking it writes flags/<place>_1, _2 …
  // once each and never changes them, so the highest number owns the place and two explorers can never both win the same turn
  const serverNow = () => wall() + skew;
  const shieldLeft = (i) => { const a = land.get(i); return a?.t ? Math.max(0, Math.min(SHIELD, Math.ceil(SHIELD - (serverNow() - a.t) / 1000))) : 0; };   // never longer, whatever this device's clock says
  function heardFlags(tree) {
    let changed = false;
    const taken = [], top = new Map();
    for (const key in tree) {
      const m = /^(\d+)(?:_(\d+))?$/.exec(key), f = tree[key];
      if (!m || !f || !byIndex.has(+m[1])) continue;
      const i = +m[1], k = +(m[2] || 0), a = top.get(i);
      if (!a || k > a.k) top.set(i, { k, o: String(f.o || ''), n: String(f.n || '').slice(0, 6), c: f.c | 0, t: +f.t || 0 });
    }
    for (const [i, v] of top) {
      const a = land.get(i);
      if (a && a.k >= v.k) continue;
      if (a?.o === me && v.o !== me) taken.push([v.n, byIndex.get(i).name]);
      land.set(i, v); changed = true;
    }
    if (!changed) return;
    emit('flags');
    if (!st.on) return;
    const [who, where] = taken[0] || [], what = Z ? '땅' : '깃발';
    if (taken.length) say(taken.length > 1 ? `${what} ${taken.length}개를 뺏겼어요! 다시 찾으러 가요` : `${who} 님이 「${where}」 ${what}을 뺏어 갔어요! 다시 찾으러 가요`);
    emit('score'); emit('push'); retitle();
  }
  const waiting = new Map(), LATE = '간발의 차이로 다른 친구가 먼저 꽂았어요';
  /** Plants this explorer's flag at p, or takes the one there. The points come once the room has taken it: one flag for one explorer. */
  async function plant(p, again = false) {
    const i = p.index, a = land.get(i), k = a ? a.k + 1 : 0, key = i + (a ? '_' + k : '');
    waiting.delete(p);
    if (a?.o === me) return;
    if (shieldLeft(i)) { say(`${a.n} 님이 방금 꽂은 깃발이에요. 조금 뒤에 다시 와요`); return; }
    try {
      const r = await room.put('flags/' + key, { n: st.name, c: st.ch, o: me, t: SERVER_TIME });
      if (!st.on) return;
      if (r.status > 403) throw new Error('flag ' + r.status);   // the server is busy or ill: as when it cannot be reached
      if (!r.ok) { say(LATE); return; }
      planted(p, a, key);
    } catch { if (st.on) { waiting.set(p, { a, k, key, at: now() }); if (!again) say('인터넷이 끊겨 깃발을 아직 못 꽂았어요. 연결되면 바로 꽂아요'); } }
  }
  function planted(p, a, key) {
    st.flags++; if (a) st.steals++;
    const v = (a ? POINTS.steal : POINTS.flag) * (times('flag', p) - (Z ? 1 : 0));   // land pays while it is held, only what a mission adds is paid at once
    heardFlags({ [key]: { n: st.name, c: st.ch, o: me, t: serverNow() } });
    if (v) add(v);
    const got = Z ? `내 땅 ${held()}개` : '';
    say([a ? `${a.n || '친구'} 님 ${Z ? '땅' : '깃발'}을 뺏었어요!` : Z ? '깃발을 꽂았어요!' : '처음 찾았어요! 깃발을 꽂고', [v && `+${v}점`, got].filter(Boolean).join(' · ')].join(' '));
  }
  /** The connection is back: the flags won while it was gone. The write may have arrived after all, or a friend was there first. */
  function plantWaiting() {
    if (!st.on) return;
    for (const [p, w] of [...waiting]) {
      const a = land.get(p.index);
      if (now() - w.at < 2000) continue;
      waiting.delete(p);
      if (a?.o === me && a.k === w.k) planted(p, w.a, w.key); else if ((a?.k ?? -1) === (w.a?.k ?? -1)) plant(p, true); else say(LATE);
    }
  }

  // ---- a place's quiz
  const has = (p) => st.got.includes(p), coolLeft = (p) => left(cool.get(p.index)), cost = X('w') ? ` 틀리면 ${-POINTS.wrong}점이 깎여요` : '';
  /** What a place offers now: {ok (its quiz can be tried), text (the line under the story), button, again (a question for the flag of a place already stamped)}. */
  function offer(p) {
    if (!st.on) return { ok: false, text: '놀이가 끝났어요. 이야기를 자유롭게 읽어 보세요', button: '퀴즈 끝' };
    const again = has(p), a = land.get(p.index), mine = a?.o === me, s = shieldLeft(p.index), c = coolLeft(p), name = a?.n || '친구';
    if (Z ? mine : again && (!F || !a || mine)) return { ok: false, text: Z ? '지금은 내 땅이에요' : mine ? '도장도 받고 내 깃발도 꽂힌 곳이에요' : '도장을 받은 곳이에요', button: Z ? '내 땅' : '도장 받음' };
    if (c) return { ok: false, wait: c, text: `${c}초 뒤에 다시 풀 수 있어요`, button: `${c}초 뒤에 다시 풀기` };
    if (s && (Z || again)) return { ok: false, wait: s, text: `${name} 님이 방금 깃발을 꽂았어요. ${s}초 뒤에 도전할 수 있어요`, button: `${s}초 뒤에 도전` };
    if (Z) return { ok: true, again, text: (a ? `${name} 님 땅이에요. 퀴즈를 맞히면 뺏고 ${POINTS.steal}점을 받아요.` : `아직 빈 땅이에요. 퀴즈를 맞히면 깃발을 꽂고 ${POINTS.flag}점을 받아요.`) + cost, button: a ? '땅 뺏기 퀴즈 →' : '깃발 퀴즈 →' };
    if (again) return { ok: true, again, text: `${name} 님 깃발이 꽂혀 있어요. 퀴즈를 맞히면 뺏고 ${POINTS.steal}점을 받아요.${cost}`, button: '깃발 뺏기 퀴즈 →' };
    const flag = !F ? '이야기를 잘 읽고 도전해요.' : !a ? `처음 맞히면 깃발을 꽂고 ${POINTS.flag}점을 더 받아요.` : s ? `${name} 님이 방금 꽂은 깃발이라 지금은 도장만 받을 수 있어요.` : `${name} 님 깃발이 있어요. 맞히면 뺏고 ${POINTS.steal}점을 더 받아요.`;
    return { ok: true, again, text: flag + cost, button: '도장 퀴즈 →' };
  }
  const own = (p, tag, again = false) => asQuestion({ tag, text: p.quiz.question, options: p.quiz.options, answer: p.quiz.answer, why: p.quiz.explain || '', hint: again ? p.quiz.hint || '이야기를 다시 읽어 보세요.' : '', html: true }, random);
  function nextRiddle(tag = null) { const [q, kind] = riddleOrder[riddleN++ % riddleOrder.length]; return asQuestion({ tag: tag || kind, text: q[0], options: q.slice(1, 4), why: q[4] }, random); }
  /** The question to put at place `p`: its own until it is solved; after that, for its flag, one from the places visited or a villager's. */
  function question(p) {
    if (!has(p)) return own(p, Z ? '깃발 퀴즈' : '도장 퀴즈', true);
    const pool = st.got.filter((q) => q !== p && !retaken.has(q));
    if (!pool.length || random() >= 0.7) return nextRiddle('깃발 뺏기 문제');
    const q = pool[Math.floor(random() * pool.length)];
    retaken.add(q);
    return own(q, `다녀온 곳 문제 · ${q.name}`);
  }
  /** The answer given at `p` -> {gain (less than 0: taken off), lines, wait (s before it can be tried again)}: what to show beside right or wrong. */
  function answer(p, right) {
    const again = has(p);
    if (!st.on || (again && !Z && !F) || coolLeft(p)) return { gain: 0, lines: [], wait: 0 };
    if (!right) return missed(p, again);
    st.tries.delete(p.index);
    if (!again) return stamp(p);
    plant(p);
    return { gain: 0, lines: ['깃발을 바꿔 꽂는 중이에요.'], wait: 0 };
  }
  function stamp(p) {
    const lines = [];
    let gain = T ? POINTS.stamp : M ? POINTS.visit : 0, clue = false;
    st.got.push(p); lastPlace = p; lastAt = now();
    if (M) {
      const d = missionsDone();
      if (d > st.missionsDone) { gain += POINTS.mission * (d - st.missionsDone); st.missionsDone = d; lines.push(d >= missions.length ? '미션을 모두 마쳤어요!' : `미션 ${d}개 완료!`); }
    }
    if (H) {
      const here = hunt.slice(st.hi), n = skipSolved(), hits = here.slice(0, n).filter((q) => st.got.includes(q)).length;
      if (n) { gain += POINTS.treasure * hits; clue = st.hi < hunt.length; lines.push(clue ? '보물 발견! 다음 단서를 확인해요.' : found() >= hunt.length ? '보물을 모두 찾았어요!' : '마지막 보물 발견!'); }
      else if (!M && !T) lines.push('여기는 단서의 그곳이 아니에요.');
    }
    const k = times('place', p), m = surprise();
    if (k > 1 && gain) lines.push(`점수 ${k}배!`);
    if (gain && m?.kind === 'one') st.ones.add(m.n);
    gain *= k;
    add(gain);
    room.put('s/' + me, st.got.length).catch(() => {});
    if (Z || F) plant(p);
    retitle();
    if (clue) emit('clue');
    return { gain, lines, wait: 0 };
  }
  function missed(p, again) {
    const n = (st.tries.get(p.index) || 0) + 1, wait = WAITS[Math.min(n, WAITS.length) - 1];
    st.wrong++; st.tries.set(p.index, n); cool.set(p.index, now() + wait * 1000);
    return { gain: X('w') ? add(POINTS.wrong) : 0, wait, lines: [again ? '정답을 확인해요. 다음에는 다른 문제가 나와요.' : '이야기를 다시 읽고 도전해요.'] };
  }
  /** The treasure being looked for: {n, of, clue, hint | null}, or null. */
  const clue = () => { const p = hunt[st.hi]; return p ? { n: st.hi + 1, of: hunt.length, text: clueOf(p), kind: p.category, hint: st.hintsFor[p.index] || null } : null; };
  function askHint(at) {
    const p = hunt[st.hi];
    if (!p || st.hintsFor[p.index]) return;
    st.hints++; st.hintsFor[p.index] = hintOf(p, at, link.regs.length > 1); add(POINTS.hint);
  }

  // ---- things lying about
  const draw = (gold) => { const b = bags[gold ? 'gold' : 'plain']; if (!b.length) b.push(...shuffle(BAG[gold ? 'gold' : 'plain'].slice(), random)); return b.pop(); };
  function openBox(gold) {
    if (!st.on) return null;
    let v = draw(gold);
    st.boxes++;
    if (v < 0 && score() < -v) v = 0;
    if (v > 0) { v *= times('goods'); add(v); say(`${gold ? '빨간 보물 상자!' : '보물 상자!'} +${v}점`); return v; }
    st.duds++;
    if (v) { add(v); say(`${BAD[Math.floor(random() * BAD.length)]} ${v}점`); } else say('꽝! 텅 빈 상자예요');
    return v;
  }
  function pick(name) { if (!st.on) return 0; const v = POINTS.pick * times('goods'); st.picks++; add(v); say(`${name} +${v}점`); retitle(); return v; }
  function greet(id) { if (!st.on || st.met.has(id)) return 0; st.met.add(id); return add(POINTS.greet * times('folk')); }
  const riddleWait = (id) => left(folkCool.get(id)), riddleFor = (id) => (st.on && !st.solved.has(id) && !riddleWait(id) ? nextRiddle() : null);
  function riddleAnswer(id, right) {   // a villager who heard a wrong answer has another question after a while
    if (!st.on || st.solved.has(id)) return 0;
    if (!right) { folkCool.set(id, now() + WAITS[0] * 1000); return X('w') ? add(POINTS.riddleWrong) : 0; }
    st.solved.add(id); st.riddles++;
    return add(POINTS.riddle * times('folk'));
  }
  function popAnswer(right) { return st.on && right ? add(POINTS.pop * times('pop')) : 0; }   // it comes unasked: a wrong answer costs nothing
  /** Standing at the shared chest `key` with friend `pal`: ask the room to open it. */
  const openChest = (key, pal) => room.put('chests/' + key, { a: me, b: pal }).catch(() => {});
  function heardChests(tree) {
    for (const key in tree) {
      const o = tree[key], mine = !!o && (o.a === me || o.b === me);
      if (!o || opened.has(key)) continue;
      opened.add(key); emit('chest', { key, mine });
      if (mine && st.on && !st.chests[key]) { st.chests[key] = 1; say(`보물 상자를 함께 열었어요! +${add(POINTS.chest * times('chest'))}점`); retitle(); }
    }
  }
  const opened = new Set();

  // ---- what the room says
  function heardGoal(s) {
    if (!X('g')) return;
    const v = Object.values(s).filter((n) => typeof n === 'number'), total = v.reduce((a, b) => a + b, 0), target = Math.max(10, Math.max(1, v.length) * 5), key = total + '/' + target;
    if (key === goalKey) return;
    goalKey = key;
    const reached = total >= target && !goalHit;
    if (reached) goalHit = true;
    E.goal = { total, target }; emit('goal', { total, target, reached });
  }
  function heardSignals(c) {   // {pause, gt: gather time, gc: '<읍·면>#<ranks shown: 0, 1 or as chosen>'}
    const [area, sw = ''] = String(c.gc || '').split('#');
    if (sw !== rankSwitch) { rankSwitch = sw; emit('score'); }
    const pause = !!c.pause;
    if (pause !== frozen) {
      frozen = pause;
      if (pause) { const m = surprise(); if (m) carried = { m, left: m.left }; st.pausedAt = now(); } else if (st.pausedAt) {
        if (carried) carried.until = now() + carried.left * 1000;
        const d = now() - st.pausedAt; st.t0 += d; if (popAt) popAt += d; if (st.boostEnd) st.boostEnd += d; for (const m of [cool, folkCool]) for (const [k, t] of m) m.set(k, t + d); st.pausedAt = 0; }
      emit('freeze', { on: pause });
    }
    if (gatherSeen === null) gatherSeen = c.gt || 0;   // a call made before this explorer joined is not followed
    if (c.gt && c.gt !== gatherSeen) { gatherSeen = c.gt; if (st.on && AREAS.includes(area) && link.regs.includes(area)) emit('gather', { area }); }
  }
  function heard(d) {
    if (d.t0 && !roomT0) roomT0 = +d.t0 || 0;
    if (Z || F) heardFlags(d.flags || {});
    heardChests(d.chests || {}); heardGoal(d.s || {}); heardSignals(d.ctl || {});
    if (waiting.size) plantWaiting();
  }

  // ---- live ranks: among those with points, from the room's `p` (gone: ids whose reports stopped)
  const ranksShown = () => rankSwitch === '1' || (rankSwitch !== '0' && X('s'));
  function ranks(p = room.data.p || {}, gone = new Set()) {
    const a = score() > 0 ? [[me, score()]] : [], out = new Map();
    for (const id in p) { const r = p[id]; if (id !== me && r && !gone.has(id) && typeof r.n === 'string' && +r.sc > 0) a.push([id, +r.sc]); }
    a.sort((x, y) => y[1] - x[1]).forEach(([id, sc], i) => out.set(id, i && a[i - 1][1] === sc ? out.get(a[i - 1][0]) : i + 1));
    return out;
  }

  // ---- the clock (call four times a second)
  function tick({ busy = false } = {}) {
    if (!st.on || frozen) return;
    st.left = Math.max(0, link.mins * 60 - (now() - st.t0) / 1000);
    const mission = surprise(), last = lastMinute();
    if ((mission?.n ?? -1) !== missionN) { missionN = mission?.n ?? -1; if (mission) emit('surprise', { mission }); }
    const open = openRides(link.mins, spent());
    if (open.length > ridesOpen) { ridesOpen = open.length; emit('ride', { ride: open.at(-1) }); }
    if (last && !lastSaid) { lastSaid = true; emit('last'); }
    if (X('q')) {
      if (!popAt) popAt = now() + pops.first * 1000;
      else if (now() >= popAt && !busy) {
        const before = now() - lastAt < POP_REST ? st.got.filter((p) => p !== lastPlace) : st.got;   // not the question answered a moment ago
        let pool = before.filter((p) => !popAsked.has(p));
        if (!pool.length) { popAsked.clear(); pool = before.slice(); }
        if (!pool.length) popAt = now() + 20e3;
        else {
          const p = pool[Math.floor(random() * pool.length)];
          popAsked.add(p); popAt = now() + (pops.every + random() * 30) * 1000;
          emit('pop', { question: own(p, `「${p.name}」에서 배운 것`) });
        }
      }
    }
    if (st.left <= 0) finish('time');
  }

  // ---- start, leave and come back, end
  function start(name, ch) {
    if (st.over) { Object.assign(st, { name: String(name).trim().slice(0, 6), ch }); return; }   // opened again after the end: only the result is still to be seen and saved
    Object.assign(st, { name: String(name).trim().slice(0, 6), ch, on: true, t0: now() - (link.mins * 60 - st.left) * 1000 });
    if (frozen) st.pausedAt = now();
    st.missionsDone = missionsDone(); ridesOpen = openRides(link.mins, spent()).length;
    room.put('s/' + me, st.got.length).catch(() => {});
    if (finished() && st.got.length) finish('all');
  }
  /** After an answer has been shown: everything done? Then the game ends. */
  const settle = () => { if (st.on && finished()) finish('all'); };
  function finish(why) {
    if (st.over) return;
    st.atEnd = { n: held(), pts: landPoints() };
    st.time = used(); st.doneN = doneCount(); st.parts = parts(); st.over = true; st.on = false; st.why = why;
    emit('over', { why });
  }
  const reviewQuestions = () => (X('r') ? shuffle(st.got.slice(), random).slice(0, 3).map((p) => own(p, p.name)) : []);
  /** So many of the review's `of` questions answered right so far (kept: a reload does not start the review anew). */
  function reviewed(right, of) { st.reviewed = [right, of]; emit('push'); }
  function close(right = null, of = 0) {   // the review's result, then the score is final
    if (st.final !== null) return st.final;
    if (right) add(right * POINTS.review);
    if (of) st.review = `${right}/${of}`;
    st.final = score(); emit('push');
    return st.final;
  }

  function snapshot() {
    const o = { me, at: wall(), name: st.name, ch: st.ch, left: st.left, got: st.got.map((p) => p.index), tries: [...st.tries], cool: [...cool.keys()].map((i) => [i, left(cool.get(i))]).filter((c) => c[1]), boost: boostLeft(), rushed: [...st.rushed], ones: [...st.ones], titles: [...st.titles], chests: st.chests, met: [...st.met], solved: [...st.solved], hintsFor: st.hintsFor, riddleN,
      waiting: [...waiting].map(([p, w]) => ({ i: p.index, a: w.a, k: w.k, key: w.key })) };
    for (const k of NUMBERS) o[k] = st[k];
    if (st.over) o.end = Object.fromEntries(ENDING.map((k) => [k, st[k]]));
    return o;
  }
  function restore(o) {
    for (const w of o.waiting || []) { const p = byIndex.get(w.i); if (p && typeof w.key === 'string') waiting.set(p, { a: w.a || undefined, k: w.k | 0, key: w.key, at: now() }); }
    for (const i of o.got || []) { const p = byIndex.get(i); if (p && !st.got.includes(p)) st.got.push(p); }
    for (const [i, n] of o.tries || []) if (byIndex.has(i) && n > 0) st.tries.set(i, n);
    for (const [i, s] of o.cool || []) if (byIndex.has(i) && s > 0) cool.set(i, now() + Math.min(s, WAITS.at(-1)) * 1000);   // a reload is no way round the wait
    if (o.boost > 0) st.boostEnd = now() + Math.min(o.boost, BOOST_TIME) * 1000;
    for (const k of NUMBERS) if (Number.isFinite(o[k])) st[k] = o[k];
    for (const [k, set] of [['titles', st.titles], ['met', st.met], ['solved', st.solved], ['rushed', st.rushed], ['ones', st.ones]]) for (const v of o[k] || []) set.add(v);
    if (o.chests && typeof o.chests === 'object') st.chests = { ...o.chests };
    if (o.hintsFor && typeof o.hintsFor === 'object') st.hintsFor = { ...o.hintsFor };
    if (o.riddleN > 0) riddleN = o.riddleN;
    if (o.left > 0 && o.left <= link.mins * 60) st.left = o.left;
    st.name = String(o.name || ''); st.ch = o.ch | 0;
    if (o.end?.atEnd && Array.isArray(o.end.parts)) { for (const k of ENDING) st[k] = o.end[k] ?? null; st.over = true; st.left = 0; }
    skipSolved();
  }

  const E = {
    st, link, me, play, missions, hunt, land, opened, goal: null, flags: { M, T, H, Z, F },
    start, tick, finish, settle, close, reviewed, reviewQuestions, heard, snapshot, restore,
    score, lands, held, parts, times, count: doneCount, surprise, lastMinute, boostLeft, arrive, progress, done, helps, found, missionsDone, clue, askHint,
    offer, question, answer, openBox, pick, greet, riddleFor, riddleWait, riddleAnswer, popAnswer, openChest, ranks, ranksShown, shieldLeft,
    /** s until `mode` can be ridden (0: now). After the end everyone goes about as they like. */
    rideLeft: (mode) => (st.over ? 0 : rideLeft(mode, link.mins, spent())),
    get frozen() { return frozen; }, get skew() { return skew; },
    /** The server's clock against this device's, and the room's start (t0), once known. */
    setClock({ skew: s, t0 } = {}) { if (Number.isFinite(s)) skew = s; if (t0 > 0) roomT0 = t0; }, get roomStart() { return roomT0; },
    /** Whose flag stands at place `p`: {name (the nickname they came in with), mine, c (their character)} | null. */
    owner(p) { const a = land.get(p.index); return a ? { name: a.n || '친구', mine: a.o === me, c: a.c } : null; },
    /** For the class panel: who holds the most flags. */
    landTop() { const by = new Map(); for (const o of land.values()) if (o.o) by.set(o.o, { n: (by.get(o.o)?.n || 0) + 1, w: o.n }); return [...by].sort((a, b) => b[1].n - a[1].n).slice(0, 3).map(([id, v]) => ({ name: id === me ? '나' : v.w, n: v.n })); },
    journal: () => st.got.map((p) => ({ area: areaOf(p), group: GROUPS[groupOf(p)], name: p.name, text: p.blurb || plain(p.pages?.[0] || '') })),
    extrasLine() {
      return [st.flags && `깃발 ${st.flags}개`, st.steals && `뺏은 깃발 ${st.steals}개`, st.boxes && `보물 상자 ${st.boxes}개${st.duds ? ` (꽝 ${st.duds}개)` : ''}`, st.riddles && `마을 사람 퀴즈 ${st.riddles}개`,
        Object.keys(st.chests).length && `함께 연 상자 ${Object.keys(st.chests).length}개`, st.met.size && `인사한 사람 ${st.met.size}명`, st.picks && `특산물 ${st.picks}개`, st.title >= 0 && `칭호 ${TITLES[st.title][1]}`].filter(Boolean).join(' · ');
    },
  };
  return E;
}
