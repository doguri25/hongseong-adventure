// One explorer's class game: the clock, the score, stamps, missions, treasures, flags and land, chests and boxes,
// titles, the class goal, the surprise, ranks, the teacher's signals and the end. The rules are 충남 디오라마's. Pure:
// no DOM, no three.js; main.js's class glue (class/play.js) draws what `emit` tells of and calls the rest.
//
// createEngine({link, play, me, room, now, wall, random, emit}) -> E. link: options.js classLink; play: plan.js
// playPlaces; room: net/room.js (or a stand-in); now() ms that only runs forward; wall() ms of the day.
// emit(kind, data): say {text} | score | clue (a new treasure clue: show the panel) | flags (E.flags changed) | chest
// {key, mine} | goal {total, target, reached} | surprise {group, last} | freeze {on} | gather {area} | pop {question} |
// title {text} | push (report at once) | over {why}
import { SERVER_TIME } from '../net/room.js';
import { AREAS } from './options.js';
import { GROUPS, buildHunt, buildMissions, progressOf, groupOf, areaOf, hintOf, clueOf, shuffle, plain, seeded } from './plan.js';
import { EASY, FUNNY } from './riddles.js';

export const POINTS = { stamp: 100, visit: 20, mission: 300, treasure: 300, hint: -60, flag: 100, land: 100, chest: 100, greet: 10, riddle: 20, pick: 10, pop: 40, review: 50 };
export const SHIELD = 60, COOL = 20, POP_FIRST = 75e3, POP_EVERY = [80e3, 30e3], POP_TIME = 20, KEEP = 600e3;
export const TITLES = [['h', '문화유산 박사'], ['n', '자연 탐험가'], ['l', '고장 살림꾼'], ['f', '깃발 대장'], ['c', '단짝 탐험가'], ['p', '특산물 수집가']];
const BAD = ['꽝! 개구리가 튀어나왔어요', '꽝! 방귀 주머니가 터졌어요', '꽝! 도깨비가 장난을 쳤어요', '꽝! 먼지만 잔뜩 뒤집어썼어요'];
const BAG = { plain: [10, 10, 10, 10, 10, 10, 10, 0, -10, -10], gold: [30, 30, 30, -20] };
const NUMBERS = ['pts', 'wrong', 'hints', 'flags', 'steals', 'picks', 'boxes', 'duds', 'riddles', 'title'];

/** A question for the screen: {tag, text, options: [{text, ok}] in a random order, why}; html: the texts are the game's own HTML. */
export function asQuestion({ tag = '', text, options, answer = 0, why = '', html = false }, random = Math.random) {
  return { tag, text, why, html, options: shuffle(options.map((t, i) => ({ text: t, ok: i === answer })), random) };
}

export function createEngine({ link, play, me, room, now = () => performance.now(), wall = Date.now, random = Math.random, emit = () => {} }) {
  const M = link.has('m'), T = link.has('t'), H = link.has('h'), Z = link.has('z'), X = link.on;
  const byIndex = new Map(play.map((p) => [p.index, p])), missions = M ? buildMissions(play, link) : [];
  const hunt = H ? buildHunt(play, { room: link.room, area: link.area, me, regs: link.regs }) : [];
  const st = { on: false, over: false, name: '', ch: 0, t0: 0, left: link.mins * 60, pausedAt: 0, pts: 0, wrong: 0, hints: 0, got: [], miss: [], hi: 0, missionsDone: 0,
    flags: 0, steals: 0, chests: {}, boxes: 0, duds: 0, picks: 0, riddles: 0, met: new Set(), solved: new Set(), title: -1, titles: new Set(), hintsFor: {}, landAtEnd: null, time: 0, final: null, review: null, why: '' };
  const land = new Map(), cool = new Map(), bags = { plain: [], gold: [] };   // land: place index -> {k, o, n, c, t}
  const say = (text) => emit('say', { text });
  let skew = 0, roomT0 = 0, rankSwitch = '', frozen = false, gatherSeen = null, goalKey = '', goalHit = false, eventKey = null, popAt = 0, riddleN = 0;
  const popAsked = new Set(), retaken = new Set(), riddleOrder = shuffle([...EASY.map((q) => [q, '마을 사람 퀴즈']), ...FUNNY.map((q) => [q, '넌센스 퀴즈'])], seeded(link.room + me));

  // ---- the score
  const lands = () => { if (!Z) return 0; if (st.landAtEnd !== null) return st.landAtEnd; let n = 0; for (const o of land.values()) if (o.o === me) n++; return n; };
  const score = () => st.pts + POINTS.land * lands();
  const add = (n) => { st.pts = Math.max(0, st.pts + n); emit('score'); return n; };
  const surprise = () => {   // the class-wide surprise: from 1:30 of every third minute since the room's start, for everyone at once
    if (!X('e') || !roomT0 || !(M || T || H)) return null;
    const m = (wall() + skew - roomT0) / 60e3;
    return m >= 1.5 && m % 3 >= 1.5 ? ['n', 'h', 'l'][Math.floor(m / 3) % 3] : null;
  };
  const lastMinute = () => X('d') && st.left <= 60;
  const times = (p) => (lastMinute() || (p && surprise() && groupOf(p) === surprise()) ? 2 : 1);

  // ---- missions, treasures
  const progress = (m) => progressOf(m, st.got), done = (m) => progress(m) >= m.need;
  const lost = (m) => !done(m) && progressOf(m, play.filter((p) => !st.miss.includes(p))) < m.need;   // too few places left for it
  const missionsDone = () => missions.filter(done).length, found = () => hunt.filter((p) => st.got.includes(p)).length;
  const skipSolved = () => { const from = st.hi; while (st.hi < hunt.length && (st.got.includes(hunt[st.hi]) || st.miss.includes(hunt[st.hi]))) st.hi++; return st.hi - from; };
  const allDone = () => (!M || missions.every((m) => done(m) || lost(m))) && (!H || st.hi >= hunt.length);
  const finished = () => !Z && (st.got.length + st.miss.length >= play.length || (!T && allDone()));
  const doneCount = () => (M ? missionsDone() : 0) + (H ? found() : 0) + (T ? st.got.length : 0);
  const parts = () => [M && ['미션', `${missionsDone()}/${missions.length}`], H && ['보물', `${found()}/${hunt.length}`], T && ['도장', `${st.got.length}개`], Z && ['내 땅', `${lands()}개`]].filter(Boolean);
  const used = () => Math.min(link.mins * 60, Math.round(((st.pausedAt || now()) - st.t0) / 1000));

  // ---- titles
  function retitle() {
    if (!X('t')) return;
    const c = { n: 0, h: 0, l: 0 };
    for (const p of st.got) c[groupOf(p)]++;
    const has = { h: c.h >= 3, n: c.n >= 3, l: c.l >= 3, f: st.flags >= (Z ? 5 : 3), c: Object.keys(st.chests).length >= 2, p: st.picks >= 10 };
    TITLES.forEach(([k, text], i) => { if (!has[k] || st.titles.has(i)) return; st.titles.add(i); st.title = i; emit('title', { text }); emit('push'); });
  }

  // ---- flags. First to solve plants one (flags/<place>); taking land writes flags/<place>_1, _2 … once each and never
  // changes them, so the highest number owns the place and two explorers can never both win the same turn
  const serverNow = () => wall() + skew;
  const shieldLeft = (i) => { const a = land.get(i); return a?.t ? Math.max(0, Math.ceil(SHIELD - (serverNow() - a.t) / 1000)) : 0; };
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
      if (Z && a?.o === me && v.o !== me) taken.push([v.n, byIndex.get(i).name]);
      land.set(i, v); changed = true;
    }
    if (!changed) return;
    emit('flags');
    if (!Z || !st.on) return;
    if (taken.length) say(taken.length > 1 ? `땅 ${taken.length}개를 뺏겼어요! 다시 찾으러 가요` : `${taken[0][0]} 님이 「${taken[0][1]}」 땅을 가져갔어요!`);
    emit('score'); emit('push'); retitle();
  }
  async function plant(p) {
    const i = p.index, a = land.get(i);
    if (a?.o === me) return;
    if (shieldLeft(i)) { say(`그새 ${a.n} 님이 먼저 꽂았어요. 조금 뒤에 다시 와요`); return; }
    const key = i + (a ? '_' + (a.k + 1) : '');
    try {
      const r = await room.put('flags/' + key, { n: st.name, c: st.ch, o: me, t: SERVER_TIME });
      if (!st.on) return;
      if (!r.ok) { say('간발의 차이로 다른 친구가 먼저 꽂았어요'); return; }
      st.flags++; if (a) st.steals++;
      heardFlags({ [key]: { n: st.name, c: st.ch, o: me, t: serverNow() } });
      say(a ? `${a.n} 님 땅을 뺏었어요! 내 땅 ${lands()}개` : `깃발을 꽂았어요! 내 땅 ${lands()}개`);
    } catch { if (st.on) say('깃발을 꽂지 못했어요. 인터넷 연결을 확인하고 다시 도전해요'); }
  }
  async function firstFlag(p) {
    try {
      const r = await room.put('flags/' + p.index, { n: st.name, c: st.ch });
      if (!r.ok || !st.on) return;
      st.flags++; add(POINTS.flag); say(`처음 찾았어요! 깃발을 꽂고 +${POINTS.flag}점`); retitle();
    } catch { /* no flag, no points */ }
  }

  // ---- a place's quiz
  const tried = (p) => st.got.includes(p) || st.miss.includes(p);
  /** What a place offers now: {ok (its quiz can be tried), text (the line under the story), button, again (a land question)}. */
  function offer(p) {
    if (!st.on) return { ok: false, text: '놀이가 끝났어요. 이야기를 자유롭게 읽어 보세요', button: '퀴즈 끝' };
    const fresh = !tried(p);
    if (Z) {
      const a = land.get(p.index), s = shieldLeft(p.index), c = Math.ceil(((cool.get(p.index) || 0) - now()) / 1000);
      if (a?.o === me) return { ok: false, text: '지금은 내 땅이에요', button: '내 땅' };
      if (s) return { ok: false, text: `${a.n} 님이 방금 깃발을 꽂았어요. ${s}초 뒤에 도전할 수 있어요`, button: `${s}초 뒤에 도전` };
      if (c > 0) return { ok: false, text: `${c}초 뒤에 다시 도전할 수 있어요`, button: `${c}초 뒤에 도전` };
      return { ok: true, again: !fresh, text: a ? `${a.n} 님 땅이에요. 퀴즈를 맞히면 뺏을 수 있어요` : '아직 빈 땅이에요. 퀴즈를 맞히면 깃발을 꽂아요', button: a ? '땅 뺏기 퀴즈 →' : '깃발 퀴즈 →' };
    }
    if (st.got.includes(p)) return { ok: false, text: '도장을 받은 곳이에요', button: '도장 받음' };
    if (!fresh) return { ok: false, text: '이미 풀어 본 곳이에요. 퀴즈는 장소마다 한 번만 풀 수 있어요', button: '퀴즈 끝' };
    const flag = X('f') && land.get(p.index);
    return { ok: true, again: false, button: '도장 퀴즈 →', text: flag ? `${flag.n} 님이 먼저 깃발을 꽂은 곳이라 장소 점수는 절반이에요` : '퀴즈는 한 번만 풀 수 있어요. 이야기를 잘 읽고 도전해요' };
  }
  const own = (p, tag) => asQuestion({ tag, text: p.quiz.question, options: p.quiz.options, answer: p.quiz.answer, why: p.quiz.explain || '', html: true }, random);
  function nextRiddle(tag = null) { const [q, kind] = riddleOrder[riddleN++ % riddleOrder.length]; return asQuestion({ tag: tag || kind, text: q[0], options: q.slice(1, 4), why: q[4] }, random); }
  /** The question to put at place `p`: its own, or (land already visited) one from the places visited or a villager's. */
  function question(p) {
    if (!tried(p)) return own(p, Z ? '깃발 퀴즈' : '도장 퀴즈');
    const pool = [...st.got, ...st.miss].filter((q) => q !== p && !retaken.has(q));
    if (!pool.length || random() >= 0.7) return nextRiddle('깜짝 문제');
    const q = pool[Math.floor(random() * pool.length)];
    retaken.add(q);
    return own(q, `다녀온 곳 문제 · ${q.name}`);
  }
  /** The answer given at `p` -> {gain, lines}: what to show beside right or wrong. */
  function answer(p, right) {
    if (!st.on || (!Z && tried(p))) return { gain: 0, lines: [] };
    if (tried(p)) {
      if (right) { plant(p); return { gain: 0, lines: [] }; }
      cool.set(p.index, now() + COOL * 1000);
      return { gain: 0, lines: [`${COOL}초 뒤에 다시 도전할 수 있어요.`] };
    }
    return right ? stamp(p) : missed(p);
  }
  function stamp(p) {
    const late = !Z && X('f') && land.has(p.index), lines = [];
    let gain = T ? POINTS.stamp : M ? POINTS.visit : 0, clue = false;
    st.got.push(p);
    if (late && gain) { gain = Math.round(gain / 2); lines.push('친구가 먼저 깃발을 꽂은 곳이라 장소 점수는 절반이에요.'); }
    if (M) {
      const d = missionsDone();
      if (d > st.missionsDone) { gain += POINTS.mission * (d - st.missionsDone); st.missionsDone = d; lines.push(d >= missions.length ? '미션을 모두 마쳤어요!' : `미션 ${d}개 완료!`); }
    }
    if (H) {
      const here = hunt.slice(st.hi), n = skipSolved(), hits = here.slice(0, n).filter((q) => st.got.includes(q)).length;
      if (n) { gain += POINTS.treasure * hits; clue = st.hi < hunt.length; lines.push(clue ? '보물 발견! 다음 단서를 확인해요.' : found() >= hunt.length ? '보물을 모두 찾았어요!' : '마지막 보물 발견!'); }
      else if (!M && !T) lines.push('여기는 단서의 그곳이 아니에요.');
    }
    const k = times(p);
    if (k > 1 && gain) lines.push(`점수 ${k}배!`);
    gain *= k;
    add(gain);
    room.put('s/' + me, st.got.length).catch(() => {});
    if (Z) plant(p); else if (X('f') && !late) firstFlag(p);
    retitle();
    if (clue) emit('clue');
    return { gain, lines };
  }
  function missed(p) {
    st.wrong++; st.miss.push(p);
    const lines = [Z ? `정답을 확인하고, ${COOL}초 뒤에 다른 문제로 다시 도전해요.` : '정답을 확인해요. 퀴즈는 장소마다 한 번만 풀 수 있어요.'];
    if (Z) cool.set(p.index, now() + COOL * 1000);
    if (H && skipSolved()) { lines.push(st.hi >= hunt.length ? '남은 단서가 없어요.' : '이 보물은 놓쳤어요. 다음 단서를 확인해요.'); if (st.hi < hunt.length) emit('clue'); }
    emit('score');
    return { gain: 0, lines };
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
    if (v < 0 && st.pts < -v) v = 0;
    if (v > 0) { v *= times(null); add(v); say(`${gold ? '빨간 보물 상자!' : '보물 상자!'} +${v}점`); return v; }
    st.duds++;
    if (v) { add(v); say(`${BAD[Math.floor(random() * BAD.length)]} ${v}점`); } else say('꽝! 텅 빈 상자예요');
    return v;
  }
  function pick(name) { if (!st.on) return 0; const v = POINTS.pick * times(null); st.picks++; add(v); say(`${name} +${v}점`); retitle(); return v; }
  function greet(id) { if (!st.on || st.met.has(id)) return 0; st.met.add(id); add(POINTS.greet); return POINTS.greet; }
  const riddleFor = (id) => (st.on && !st.solved.has(id) ? nextRiddle() : null);
  function riddleAnswer(id, right) { if (!st.on || st.solved.has(id)) return 0; st.solved.add(id); if (!right) return 0; const v = POINTS.riddle * times(null); st.riddles++; add(v); return v; }
  function popAnswer(right) { if (!st.on || !right) return 0; return add(POINTS.pop); }
  /** Standing at the shared chest `key` with friend `pal`: ask the room to open it. */
  const openChest = (key, pal) => room.put('chests/' + key, { a: me, b: pal }).catch(() => {});
  function heardChests(tree) {
    for (const key in tree) {
      const o = tree[key], mine = !!o && (o.a === me || o.b === me);
      if (!o || opened.has(key)) continue;
      opened.add(key); emit('chest', { key, mine });
      if (mine && st.on && !st.chests[key]) { st.chests[key] = 1; add(POINTS.chest); say(`보물 상자를 함께 열었어요! +${POINTS.chest}점`); retitle(); }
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
      if (pause) st.pausedAt = now(); else if (st.pausedAt) { const d = now() - st.pausedAt; st.t0 += d; if (popAt) popAt += d; st.pausedAt = 0; }
      emit('freeze', { on: pause });
    }
    if (gatherSeen === null) gatherSeen = c.gt || 0;   // a call made before this explorer joined is not followed
    if (c.gt && c.gt !== gatherSeen) { gatherSeen = c.gt; if (st.on && AREAS.includes(area) && link.regs.includes(area)) emit('gather', { area }); }
  }
  function heard(d) {
    if (d.t0 && !roomT0) roomT0 = +d.t0 || 0;
    if (Z || X('f')) heardFlags(d.flags || {});
    heardChests(d.chests || {}); heardGoal(d.s || {}); heardSignals(d.ctl || {});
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
    const group = surprise(), last = lastMinute(), key = (group || '') + (last ? '!' : '');
    if (key !== eventKey) { eventKey = key; emit('surprise', { group, text: [group && `깜짝 임무! 지금 「${GROUPS[group]}」 장소는 점수 두 배`, last && '마지막 1분! 점수 두 배'].filter(Boolean).join(' · ') }); }
    if (X('q')) {
      if (!popAt) popAt = now() + POP_FIRST;
      else if (now() >= popAt && !busy) {
        let pool = st.got.filter((p) => !popAsked.has(p));
        if (!pool.length) { popAsked.clear(); pool = st.got.slice(); }
        if (!pool.length) popAt = now() + 20e3;
        else {
          const p = pool[Math.floor(random() * pool.length)];
          popAsked.add(p); popAt = now() + POP_EVERY[0] + random() * POP_EVERY[1];
          emit('pop', { question: own(p, `「${p.name}」에서 배운 것`) });
        }
      }
    }
    if (st.left <= 0) finish('time');
  }

  // ---- start, leave and come back, end
  function start(name, ch) {
    Object.assign(st, { name: String(name).trim().slice(0, 6), ch, on: true, t0: now() - (link.mins * 60 - st.left) * 1000 });
    if (frozen) st.pausedAt = now();
    st.missionsDone = missionsDone();
    room.put('s/' + me, st.got.length).catch(() => {});
    if (finished() && st.got.length + st.miss.length) finish('all');
  }
  /** After an answer has been shown: everything done? Then the game ends. */
  const settle = () => { if (st.on && finished()) finish('all'); };
  function finish(why) {
    if (st.over) return;
    if (Z) st.landAtEnd = lands();
    st.time = used(); st.doneN = doneCount(); st.parts = parts(); st.over = true; st.on = false; st.why = why;
    emit('over', { why });
  }
  const reviewQuestions = () => (X('r') ? shuffle(st.got.slice(), random).slice(0, 3).map((p) => own(p, p.name)) : []);
  function close(right = null, of = 0) {   // the review's result, then the score is final
    if (st.final !== null) return st.final;
    if (right) st.pts += right * POINTS.review;
    if (of) st.review = `${right}/${of}`;
    st.final = score(); emit('push');
    return st.final;
  }

  function snapshot() {
    const o = { me, at: wall(), name: st.name, ch: st.ch, left: st.left, got: st.got.map((p) => p.index), miss: st.miss.map((p) => p.index), titles: [...st.titles], chests: st.chests, met: [...st.met], solved: [...st.solved], hintsFor: st.hintsFor, riddleN };
    for (const k of NUMBERS) o[k] = st[k];
    return o;
  }
  function restore(o) {
    for (const [k, list] of [['got', st.got], ['miss', st.miss]]) for (const i of o[k] || []) { const p = byIndex.get(i); if (p && !st.got.includes(p) && !st.miss.includes(p)) list.push(p); }
    for (const k of NUMBERS) if (Number.isFinite(o[k])) st[k] = o[k];
    for (const [k, set] of [['titles', st.titles], ['met', st.met], ['solved', st.solved]]) for (const v of o[k] || []) set.add(v);
    if (o.chests && typeof o.chests === 'object') st.chests = { ...o.chests };
    if (o.hintsFor && typeof o.hintsFor === 'object') st.hintsFor = { ...o.hintsFor };
    if (o.riddleN > 0) riddleN = o.riddleN;
    if (o.left > 0 && o.left <= link.mins * 60) st.left = o.left;
    st.name = String(o.name || ''); st.ch = o.ch | 0;
    skipSolved();
  }

  const E = {
    st, link, me, play, missions, hunt, land, opened, goal: null, flags: { M, T, H, Z },
    start, tick, finish, settle, close, reviewQuestions, heard, snapshot, restore,
    score, lands, parts, times, count: doneCount, surprise, lastMinute, progress, done, lost, found, missionsDone, clue, askHint,
    offer, question, answer, openBox, pick, greet, riddleFor, riddleAnswer, popAnswer, openChest, ranks, ranksShown, shieldLeft,
    get frozen() { return frozen; }, get skew() { return skew; },
    /** The server's clock against this device's, and the room's start (t0), once known. */
    setClock({ skew: s, t0 } = {}) { if (Number.isFinite(s)) skew = s; if (t0 > 0) roomT0 = t0; }, get roomStart() { return roomT0; },
    /** A line for the class panel: who holds the most land. */
    landTop() { const by = new Map(); for (const o of land.values()) by.set(o.o, { n: (by.get(o.o)?.n || 0) + 1, w: o.n }); return [...by].sort((a, b) => b[1].n - a[1].n).slice(0, 3).map(([id, v]) => ({ name: id === me ? '나' : v.w, n: v.n })); },
    journal: () => st.got.map((p) => ({ area: areaOf(p), group: GROUPS[groupOf(p)], name: p.name, text: p.blurb || plain(p.pages?.[0] || '') })),
    extrasLine() {
      return [st.flags && `깃발 ${st.flags}개`, st.steals && `뺏은 땅 ${st.steals}번`, st.boxes && `보물 상자 ${st.boxes}개${st.duds ? ` (꽝 ${st.duds}개)` : ''}`, st.riddles && `마을 사람 퀴즈 ${st.riddles}개`,
        Object.keys(st.chests).length && `함께 연 상자 ${Object.keys(st.chests).length}개`, st.met.size && `인사한 사람 ${st.met.size}명`, st.picks && `특산물 ${st.picks}개`, st.title >= 0 && `칭호 ${TITLES[st.title][1]}`].filter(Boolean).join(' · ');
    },
  };
  return E;
}
