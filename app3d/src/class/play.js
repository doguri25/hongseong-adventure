// Class play in the running game: joins the room, lays out the flags, chests and boxes, shows the friends, and gives
// main.js what its own screens need (the place dialog's rules, the mission card, the frame step). Fetched only behind a
// class link (?room=). The rules live in engine.js, the connection in ../net, the dialogs in ../ui/class-panels.js.
import { unproject, toRender } from '../frame.js';
import { standable } from '../sim/walkpath.js';
import { districtAt } from '#game/geography.js';
import { openRoom, randomId } from '../net/room.js';
import { sendScore, loadScores, liveRows, scoreId } from '../net/scores.js';
import { FriendLayer } from '../world/friends.js';
import { ClassThings, PAIR } from '../world/class-things.js';
import { createClassPanels } from '../ui/class-panels.js';
import { createClassHud } from '../ui/class-hud.js';
import { createEngine, KEEP } from './engine.js';
import { createPresence } from './presence.js';
import { encodeAt, characterOf, flagColor, COLORS } from './wire.js';
import { seeded, scatter, amounts, specialOf, areaOf, officeOf, startsOf, spotBeside } from './plan.js';
import { spell, RIDES } from './rides.js';
import { clock } from './options.js';
import { ARRIVE, BOOST, BOOST_TIME, raises } from './surprise.js';

const FLIES = { slowplane: 1, plane: 1 }, REACH = { walk: 30, bike: 32, car: 46, supercar: 50 }, BODY = 15, EMOTE_MS = 3500, GESTURE = ['', 'wave', 'clap', 'cheer'];
const css = (hex) => '#' + hex.toString(16).padStart(6, '0');
const NEXT = '-next', STORED = 'hongseong-class-v1';
/** What this device keeps of the class game `key`: {kept: engine.js snapshot | null, asks: whether it is still theirs has to be asked, fresh: {name, ch} who comes in now | null}. */
function recall(key) {
  const read = (where, k = key) => { try { return JSON.parse(globalThis[where].getItem(k)); } catch { return null; } };
  const good = (o) => (o && /^[a-z0-9]{10}$/.test(o.me) && o.name && Date.now() - o.at < (o.end ? 12 : 1) * KEEP ? o : null);
  const next = read('sessionStorage', key + NEXT), fresh = next?.name && Date.now() - next.at < 120e3 ? next : null, tab = good(read('sessionStorage'));
  try {
    sessionStorage.removeItem(key + NEXT);
    for (const k of Object.keys(localStorage)) if (k.startsWith(STORED) && !good(read('localStorage', k))) localStorage.removeItem(k);   // games of other days
  } catch { /* blocked */ }
  const kept = fresh ? null : tab || good(read('localStorage'));
  return { kept, fresh, asks: !!kept && (!tab || !!kept.sent) };
}

/**
 * createClassPlay({G, link, hud, shell, notify, teleport, retrip, landed, settings, setting, budget, reduced}) -> {panels, game,
 * begin(), arrive(place), frame(dt, t, camera), card(), refreshStats(), frozen, minimapFriends, E, …}. G: main.js's
 * running game; shell: {root, returnFocus, onClose, ctl}; teleport(x, y): put the explorer there on foot; retrip(point,
 * place, ferry): head there again; landed(): a
 * sailing ferry is given up; budget(): the geometry budget's key.
 */
export function createClassPlay({ G, link, hud, shell, notify, teleport, retrip, landed, settings, setting, budget, reduced }) {
  const { places, player, services, field, sound } = G, ctl = shell.ctl, KEY = STORED + location.search;
  // This explorer's game is kept while it goes on and for a while after. A page loaded again goes on by itself; a new tab
  // (the QR read once more), and a page loaded again after the result was saved, ask first: it may be someone else's turn
  const { kept, fresh, asks } = recall(KEY);
  const me = kept?.me || randomId(), room = openRoom(link.room), E = createEngine({ link, play: places, me, room, emit }), st = E.st;
  if (kept) E.restore(kept);
  const presence = createPresence({ room, me, seen: link.on('n') });
  const friends = new FriendLayer(G.scene, field, G.actors.vehicles, { reduced: reduced() }), things = new ClassThings(G.scene, field, { reduced: reduced() });
  const ui = createClassHud(document, { link, onEmote: emote, onGuide: (id) => { if (begun && !ctl.paused()) ctl.goTo(id); } });
  const quizzes = new Map(), up = { state: kept?.sent ? 'sent' : '', busy: false };
  let clockKnown = false, clockDue = 0, emo = 0, emoUntil = 0, settleDue = false, clueDue = false, heardDue = 0, savedAt = 0, now = 0, target = null, ranks = new Map(), rankAt = 0, loneAt = -1e9, landAt = -1e9, toldLost = false, begun = false, trip = null, landing = -1, minimapFriends = [], minimapFlags = new Map(), saidUntil = 0, picksTaken = new Set(kept?.tp || []), boxesTaken = new Set(kept?.tb || []);
  let newest = null;   // the vehicle opened last
  const said = [];   // what the rules have to say, one at a time and not over a dialog: a line, or {big: [title, line], fits()} for the big notice
  const openedAt = Date.now(), chestTry = new Map(), flagSpots = new Map();

  room.on(() => { if (!heardDue) heardDue = setTimeout(() => { heardDue = 0; E.heard(room.data); presence.heard(room.data.p || {}); }, 120); });

  // ---- what the rules say
  function emit(kind, d) {
    if (kind === 'say') said.push(d.text);
    else if (kind === 'score') { refreshStats(); report(); }
    else if (kind === 'clue') clueDue = true;
    else if (kind === 'flags') drawFlags();
    else if (kind === 'chest') { const c = things.open(d.key); if (c) G.effects.shine(c.X, c.Y, c.Z, '#ffd45e'); if (d.mine) sound.play('correct'); }
    else if (kind === 'goal') { refreshStats(); if (d.reached && begun) { notify('우리 반 목표 달성!', `도장 ${d.total}개를 함께 모았어요`); if (!reduced()) ui.confetti(); sound.play('discovery'); } }
    else if (kind === 'surprise') { const { n, text } = d.mission; said.unshift({ big: ['돌발 미션!', text], fits: () => E.surprise()?.n === n }); }
    else if (kind === 'ride') { newest = d.ride; said.push({ big: [`${d.ride.name}를 탈 수 있어요!`, '오른쪽 아래 「탈것」을 눌러요'], fits: () => newest === d.ride }); }
    else if (kind === 'last') { said.push('마지막 1분! 얻는 점수가 두 배예요'); sound.play('discovery'); }
    else if (kind === 'boost') { notify('도착!', `지금부터 1분 30초 동안 얻는 점수 ${d.k}배`); sound.play('correct'); const [X, Z] = toRender(player.x, player.y); G.effects.shine(X, player.h, Z, '#ffd45e'); }
    else if (kind === 'title') { notify('새 칭호!', d.text); sound.play('discovery'); }
    else if (kind === 'push') { report(true); if (st.over) keep(); }
    else if (kind === 'freeze') freeze(d.on);
    else if (kind === 'gather') gather(d.area);
    else if (kind === 'pop') interrupt('pop', d);
    else if (kind === 'over') over();
  }
  /** Opens a dialog nobody asked for: the way being gone is taken up again behind it. */
  function interrupt(kind, d) {
    const { target, place, ferry } = G.travel;
    if (ctl.open(kind, d) && target) { trip = { target, place, ferry }; G.note = null; }
  }
  function freeze(on) {
    if (!begun) return;
    ui.freeze(on); G.controls.reset(); G.narrator.cancel();
    if (!on) { const box = document.querySelector('#app .scrim:not([hidden]) .btn'); try { (box || shell.returnFocus).focus({ preventScroll: true }); } catch { /* gone */ } }
  }
  function over() {
    keep();   // until the result is saved: a tablet closed during the review does not lose it
    ui.playing(false); emo = 0; trip = null; report(true);
    ctl.open('end');
  }

  // ---- coming in
  /** (point) -> the ground nearest to it, or null when a wall is less than `room` m from there. */
  const stand = (room) => (p) => { const q = standable(services, p); return q && !services.collider.blocked(q[0], q[1], room) ? q : null; };
  function goTo(place) {   // beside it, everyone a few steps apart
    landed(); teleport(...spotBeside(place.point, stand(8), ([x, y]) => !G.npcLayer.npcs.some((n) => Math.hypot(n.point[0] - x, n.point[1] - y) < 45)));   // not on top of a villager
  }
  function gather(area) { trip = null; ctl.close(true); goTo(officeOf(places, area)); notify('모두 모여요!', '선생님이 불렀어요'); sound.play('discovery'); report(true); }
  /** Someone else's turn on this device: the page is loaded anew for them, as a new explorer of the class. */
  function anew(name, ch) {
    try { for (const k of ['sessionStorage', 'localStorage']) globalThis[k].removeItem(KEY); sessionStorage.setItem(KEY + NEXT, JSON.stringify({ name, ch, at: Date.now() })); } catch { /* blocked: then nothing was kept either */ }
    location.reload();
  }
  function start(name, ch) {
    const { kind, color } = characterOf(ch), back = kept && kept.name === name ? kept : null;
    G.actors.setCharacter(kind); G.actors.setOutfit(COLORS[color][0] ?? 'default');
    lay();
    for (const p of st.got) found(p);
    begun = true;
    if (back?.at2) { landed(); teleport(back.at2[0], back.at2[1]); } else { const from = startsOf(places, link.regs); goTo(from[Math.floor(Math.random() * from.length)]); }
    ctl.close();
    E.start(name, ch);
    ui.playing(!st.over); ui.rides(E.rideLeft); drawFlags(); refreshStats(); connect();
    if (E.frozen) freeze(true);
    if (st.on) { if (back) hud.toast('하던 곳에서 이어서 해요', 3200); else ctl.open('klass'); } else if (st.over) ctl.open('end');
    keep();
  }
  async function connect() {
    await presence.join(here(), who()).then(setClock);
    await roomStart();
  }
  const setClock = (skew) => { if (skew !== null) { clockKnown = true; E.setClock({ skew }); } };
  async function roomStart() {
    const get = () => room.get('t0').catch(() => null);
    let t0 = await get();
    if (!t0) { const v = Math.round(Date.now() + E.skew); try { t0 = (await room.put('t0', v)).ok ? v : await get(); } catch { /* no surprise missions until the room answers */ } }
    if (t0) E.setClock({ t0 });
  }
  addEventListener('pagehide', () => { if (begun) keep(); presence.leave(); });

  // ---- what lies about: the same for the whole class
  const inside = (p) => link.whole || link.regs.includes(districtAt(unproject(p), G.world.districts)?.name);
  function lay() {
    const n = amounts(places.length, link.regs), taken = [], chests = [];
    if (link.on('c') && link.on('n')) for (const area of link.regs) {
      const mine = places.filter((p) => areaOf(p) === area), spots = scatter(mine, Math.max(2, Math.ceil(n.chests / link.regs.length)), { rnd: seeded(link.room + area + '상자'), stand: stand(4), inside, near: 170, far: 900, apart: 260, taken });
      spots.forEach(([x, y], k) => { chests.push({ key: area + k, area, x, y }); taken.push([x, y, 90]); });
    }
    const rb = seeded(link.room + '보물'), rp = seeded(link.room + '특산물');
    const boxes = link.on('b') ? scatter(places, n.boxes, { rnd: rb, stand: stand(4), inside, near: 100, far: 650, apart: 90, taken }).map(([x, y]) => ({ x, y, gold: rb() < 0.18 })) : [];
    const picks = link.on('p') ? scatter(places, n.picks, { rnd: rp, stand: stand(4), inside, near: 70, far: 800, apart: 60, taken: [...taken, ...boxes.map((b) => [b.x, b.y, 50])] }).map(([x, y]) => { const [name, color] = specialOf(districtAt(unproject([x, y]), G.world.districts)?.name, rp()); return { x, y, name, color }; }) : [];
    things.place({ chests, boxes, picks });
    things.boxes.forEach((b, i) => { b.gone = boxesTaken.has(i); }); things.picks.forEach((b, i) => { b.gone = picksTaken.has(i); });
    for (const key of E.opened) things.open(key);
  }
  function drawFlags() {
    const list = [];
    minimapFlags = new Map();
    for (const [i, o] of E.land) {
      let q = flagSpots.get(i);
      const p = places.find((x) => x.index === i);
      minimapFlags.set(p.id, css(flagColor(o.c)));
      if (!q) { flagSpots.set(i, q = standable(services, [p.x + 34, p.y + 16]) || [p.x, p.y]); }
      const { name, mine } = E.owner(p); list.push({ x: q[0], y: q[1], color: flagColor(o.c), name, mine });
    }
    things.setFlags(list);
  }
  function touch() {
    const r = REACH[player.mode], call = E.surprise(), goal = call?.kind === 'rush' && !st.rushed.has(call.n) ? call.place : null, off = goal ? Math.hypot(goal.point[0] - player.x, goal.point[1] - player.y) : Infinity;
    if (FLIES[player.mode]) {   // landing takes its way: 내리기 pressed over the place counts, wherever the wheels touch down
      const over = off < Math.max(ARRIVE * 2.5, player.speed * 1.2);
      if (!player.pending) landing = -1; else if (over) landing = call.n;
      if (over && !player.pending && now - landAt > 9000) { landAt = now; hud.toast(`${goal.name}에 왔어요. 「내리기」를 누르면 도착이에요`, 3600); }
    }
    if (!r || G.voyage) return;
    if (off < ARRIVE || (goal && landing === call.n)) E.arrive();
    landing = -1;
    const x = player.x, y = player.y, close = (o, d) => { const a = o.x - x, b = o.y - y; return a * a + b * b < d * d; };
    things.boxes.forEach((b, i) => { if (b.gone || !close(b, r)) return; things.take(b); boxesTaken.add(i); G.effects.shine(b.X, b.Y, b.Z, b.gold ? '#ff5d4a' : '#ffd98a'); const v = E.openBox(b.gold); sound.play(v > 0 ? 'coin' : 'retry'); });
    things.picks.forEach((b, i) => { if (b.gone || !close(b, r)) return; things.take(b); picksTaken.add(i); E.pick(b.name); sound.play('coin'); });
    for (const c of things.chests) {
      if (c.opened || !close(c, PAIR)) continue;
      let pal = null;
      for (const f of presence.friends.values()) if (REACH[f.mode] && Math.hypot(f.x - c.x, f.y - c.y) < PAIR) { pal = f; break; }
      if (!pal) { if (now - loneAt > 9000) { loneAt = now; hud.toast(link.on('o') ? '친구와 둘이 서야 열려요. 「여기야!」로 불러 봐요' : '친구와 둘이 서야 열려요. 친구를 불러 봐요', 3600); } }
      else if (now - (chestTry.get(c.key) || -1e9) > 1500) { chestTry.set(c.key, now); E.openChest(c.key, pal.id); }
    }
  }
  function apart(dt) {   // bodies push apart instead of blocking, so nobody can wall a friend in
    if (player.mode !== 'walk' || G.voyage) return;
    for (const f of presence.friends.values()) {
      if (f.mode !== 'walk' && f.mode !== 'bike') continue;
      const dx = player.x - f.x, dy = player.y - f.y, d = Math.hypot(dx, dy);
      if (d >= BODY) continue;
      const a = d > 0.05 ? Math.atan2(dy, dx) : me.charCodeAt(0), s = (BODY - d) * Math.min(1, dt * 5), x = player.x + Math.cos(a) * s, y = player.y + Math.sin(a) * s;
      if (services.collider.blocked(x, y, 5) || services.water.blocked([x, y])) continue;
      player.x = x; player.y = y; player.h = field.renderY(x, y);
    }
  }

  // ---- reports, greetings
  const here = () => encodeAt({ x: player.x, y: player.y, h: player.h, facing: player.facing, heading: player.heading, mode: G.voyage ? 'boat' : player.mode });
  const who = () => ({ n: st.name, c: st.ch, t: st.title, e: emo, sc: st.final ?? E.score(), d: st.over ? st.doneN : E.count(), fin: st.over ? 1 : 0, ...(st.over ? { tm: st.time } : null) });
  function report(force = false) { if (begun) presence.report(here(), who(), force); }
  function emote(k) {
    if (!st.on || ctl.paused()) return;
    emo = k; emoUntil = performance.now() + EMOTE_MS;
    if (player.mode === 'walk' && !reduced()) G.actors.figure.play(GESTURE[k], now / 1000);
    report(true);
  }

  // ---- the clock (a timer, not the frames: it also runs while the page is out of sight)
  function keep() { savedAt = performance.now(); if (!st.on && !st.over) return; try { const v = JSON.stringify({ ...E.snapshot(), sent: up.state === 'sent', at2: [Math.round(player.x), Math.round(player.y)], tb: [...boxesTaken], tp: [...picksTaken] }); for (const s of ['sessionStorage', 'localStorage']) globalThis[s].setItem(KEY, v); } catch { /* blocked: a reload starts anew */ } }
  setInterval(() => {
    const t = performance.now();
    presence.prune(room.data.p || {});
    if (emo && t > emoUntil) { emo = 0; report(true); }
    if (!room.loaded && !toldLost && Date.now() - openedAt > 9000) { toldLost = true; if (begun) hud.toast('친구들과 연결하지 못했어요. 연결될 때까지 혼자서도 할 수 있어요', 5200, { over: true }); else toldLost = false; }
    if (!begun) { panels.join.refresh(); return; }
    if (trip && !ctl.paused() && !E.frozen) { const { target: to, place, ferry } = trip; trip = null; if (!G.travel.target && !G.voyage) retrip(to, place, ferry); }
    if (said.length && !ctl.paused() && !E.frozen && (t > saidUntil || said.length > 3)) {
      const s = said.shift();
      if (typeof s === 'string') { hud.toast(s, 3200); saidUntil = t + 1500; } else if (s.fits()) { notify(...s.big); sound.play('discovery'); saidUntil = t + 2200; }
    }
    report();
    // joined while the network was away: the server's clock and the room's start are asked for again
    if (presence.joined && room.loaded && t > clockDue) { if (clockDue && !clockKnown) presence.clock().then(setClock); if (clockDue && !E.roomStart) roomStart(); clockDue = t + 15e3; }
    if (st.on) {
      if (settleDue && !ctl.paused()) { settleDue = false; E.settle(); }
      if (st.on && clueDue && !ctl.paused() && !E.frozen) { clueDue = false; interrupt('klass'); }
      if (st.on) E.tick({ busy: ctl.paused() || !!G.voyage });
      if (t - savedAt > 1000) keep();
    }
    if (t - rankAt > 900) { rankAt = t; ranks = E.ranksShown() ? E.ranks(room.data.p || {}, presence.gone) : new Map(); }
    minimapFriends = [...presence.friends.values()].map((f) => ({ x: f.x, y: f.y, color: css(flagColor(f.c)) }));
    ui.event(event()); ui.rides(E.rideLeft); things.setBeacon(beacon());
    if (minimapGoal) minimapFriends.push(minimapGoal);
    panels.klass.refresh();
  }, 250);

  // ---- the end: the result goes to the class's list
  const myRow = scoreId(me);
  async function upload(again = false) {
    if (up.busy || up.state === 'sent' || (up.state === 'fail' && !again)) return;
    up.busy = true; up.state = 'sending'; report(true);
    try { await sendScore({ id: myRow, room: link.room, mode: link.mode, name: st.name, score: st.final, time: st.time, done: Math.min(600, st.doneN) }); up.state = 'sent'; keep(); } catch { up.state = 'fail'; }
    up.busy = false;
    if (up.state === 'sent') panels.end.board(); else panels.end.redraw();
  }
  async function board() {
    let rows = [];
    try { rows = await loadScores(link.room); } catch (e) { if (!room.loaded) throw e; }
    return liveRows(rows, room.data.p, {});
  }

  // ---- what main.js's own screens ask
  const found = (p) => { if (!G.state.discovered.includes(p.id)) G.state.discovered.push(p.id); };   // the class's own save: the pins on the maps
  const game = {   // the place dialog's rules (ui/place-dialog.js ctx.game)
    offer: (p) => E.offer(p),
    owner(p) { const o = E.owner(p); return o && { ...o, color: css(flagColor(o.c)) }; },
    read: (p) => st.over || st.got.includes(p) || st.tries.has(p.index) || quizzes.has(p),
    quiz(p) { if (!quizzes.has(p)) quizzes.set(p, E.question(p)); return quizzes.get(p); },
    answer(p, right) { quizzes.delete(p); const r = E.answer(p, right); if (st.got.includes(p)) found(p); settleDue = true; return r; },
  };
  const far = (p) => Math.hypot(p.point[0] - player.x, p.point[1] - player.y);
  /** The nearest place with something to win that fits; `was` stays while it still fits and is not much farther than that. */
  function nearestOpen(fits = () => true, was = null) {
    const open = (p) => fits(p) && (E.flags.Z || !st.got.includes(p)) && E.offer(p).ok;
    let best = null, d0 = Infinity;
    for (const p of places) { const d = far(p); if (d < d0 && open(p)) { d0 = d; best = p; } }
    return was && was !== best && best && open(was) && far(was) < d0 * 1.3 ? was : best;
  }
  /** The strip under the mission card: the 돌발 미션 now, or what an arrival has won -> {kick, time (s), of, text, target, on} | null. */
  let minimapGoal = null, eventGoal = null;
  function event() {
    const m = st.on ? E.surprise() : null, boost = st.on ? E.boostLeft() : 0;
    minimapGoal = null;
    if (boost) return { kick: '도착 보상', time: boost, of: BOOST_TIME, text: `지금 얻는 점수 ${BOOST}배!`, target: null, on: true };
    if (!m || (m.kind === 'rush' && st.rushed.has(m.n)) || (m.kind === 'one' && st.ones.has(m.n))) return null;
    if (m.kind === 'rush') { minimapGoal = { x: m.place.point[0], y: m.place.point[1], color: '#ffd45e', goal: true }; eventGoal = m.place; } else eventGoal = m.group || m.area ? nearestOpen((p) => raises(m, 'place', p), eventGoal) : null;
    return { kick: '돌발 미션', time: Math.ceil(m.left), of: m.time, text: m.text, target: eventGoal && { id: eventGoal.id, name: eventGoal.name }, on: false };
  }
  const beacon = () => (minimapGoal ? { x: minimapGoal.x, y: minimapGoal.y } : null);
  /** The mission card (hud.setMission's view) for this moment. */
  function card() {
    const view = { heading: link.title, title: '들어갈 준비를 해요', detail: '', target: null, dots: [], direct: false, bonus: 0 };
    if (st.over) return { ...view, heading: '활동 끝', title: `내 점수 ${st.final ?? E.score()}점`, detail: '왼쪽 위 집 단추를 누르면 결과를 다시 볼 수 있어요. 홍성을 자유롭게 더 둘러봐요.' };
    if (!st.on) return view;
    view.heading = `남은 시간 ${clock(Math.ceil(st.left))}${E.boostLeft() ? ` · ${BOOST}배` : E.lastMinute() ? ' · 2배' : ''}`;
    const c = E.clue(), open = E.missions.filter((m) => !E.done(m)), to = (p) => (p ? { id: p.id, name: p.name } : null);
    if (c) return { ...view, title: `보물 ${c.n} / ${c.of} · 여기는 어디일까요?`, detail: c.text.length > 110 ? c.text.slice(0, 108).trim() + '…' : c.text, dots: E.hunt.map((p, i) => (st.got.includes(p) ? 'done' : i === c.n - 1 ? 'active' : '')) };
    if (open.length) { const m = open[0], p = target = nearestOpen((q) => E.helps(m, q), target); return { ...view, title: m.text, detail: `${E.progress(m)} / ${m.need}${p ? ` · 가까운 곳: ${p.name}` : ''}`, target: to(p), dots: E.missions.map((x) => (E.done(x) ? 'done' : x === m ? 'active' : '')) }; }
    const p = target = nearestOpen(undefined, target), near = p ? `가까운 곳: ${p.name}` : '갈 수 있는 곳을 모두 다녀왔어요';
    if (E.flags.Z) { const top = E.landTop()[0]; return { ...view, title: `내 땅 ${E.lands()}개`, detail: `${top ? `1등 ${top.name} ${top.n}개 · ` : ''}${near}`, target: to(p) }; }
    return { ...view, title: '이야기를 읽고 퀴즈를 맞혀요', detail: near, target: to(p) };
  }
  function refreshStats() {
    const [label, count] = E.flags.Z ? ['내 땅', E.lands()] : E.flags.T || E.flags.M ? ['도장', st.got.length] : ['보물', `${E.found()}/${E.hunt.length}`];
    ui.stats({ score: st.final ?? E.score(), label, count, goal: E.goal });
  }

  const panels = createClassPanels(document, {
    E, link, room, crowd: () => (link.on('n') ? presence.friends.size : Object.keys(room.data.p || {}).length), ...shell, sound, thumbs: () => G.thumbs, settings, setting, frame: (n) => G.npcLayer.frame(n), onStart: asks ? anew : start,
    kept: asks ? { name: kept.name, score: kept.end?.final ?? null, left: kept.end ? 0 : kept.left, go: () => start(kept.name, kept.ch) } : null,
    onHint: () => E.askHint({ x: player.x, y: player.y }), upload, uploaded: () => up.state, board, myRow,
  });

  const people = [], own = { me: true, away: 0, top: [0, 0, 0] };
  function frame(dt, t, camera, cam) {
    now = t * 1000;
    presence.step();
    const paused = ctl.paused();
    if (!paused && !E.frozen && st.on) { apart(dt); touch(); }
    if (paused && !E.frozen) panels.pop.step(dt);
    friends.update(presence.friends, cam, dt, t, budget());
    things.update(cam, t);
    people.length = 0;
    if (begun) {
      const [X, Z] = toRender(player.x, player.y);
      own.top[0] = X; own.top[1] = player.h + (player.mode === 'walk' ? 26 : player.mode === 'bike' ? 29 : 32); own.top[2] = Z;
      if (!cam.first) people.push(Object.assign(own, { n: st.name, t: st.title, e: emo, rank: ranks.get(me) }));
      const near = [];
      for (const f of presence.friends.values()) { f.rank = ranks.get(f.id); near.push(f); }
      near.sort((a, b) => a.away - b.away); people.push(...near);
    }
    ui.tags(people, begun ? things.named : [], camera, innerWidth, innerHeight);
  }

  return {
    E, room, presence, friends, things, panels, game, link, card, refreshStats, frame, start,
    /** The first screen: the name and the explorer, or straight on after a reload. */
    begin() { const o = fresh || (asks ? null : kept); if (o) start(o.name, o.ch); else ctl.open('join'); },
    /** Why `mode` cannot be ridden yet, or ''. */
    locked(mode) { const s = E.rideLeft(mode); return s ? `${RIDES.find((r) => r.mode === mode).name}는 ${spell(s)} 뒤에 탈 수 있어요` : ''; },
    /** Someone reached `place` on the move: false when its dialog should not open by itself (nothing to try there now). */
    arrive(place) { const o = E.offer(place); if (!st.on || o.ok) return true; hud.toast(`${place.name} · ${o.text}`, 2600); return false; },
    setReduced(v) { friends.reduced = things.reduced = v; }, setShadow(v) { friends.sunShadow = v; },
    get frozen() { return E.frozen && begun; }, get minimapFriends() { return minimapFriends; }, get minimapFlags() { return minimapFlags; }, get upload() { return up.state; },
  };
}
