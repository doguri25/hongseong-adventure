// The browser check of class play (학급 접속): a teacher's page and two students on the built site (dist/), against the
// stand-in for the class services (fake-rtdb.mjs), so nothing leaves this machine.
//   npm run build && SMOKE_OUT=<dir> SMOKE_ONLY=lesson,back,modes,call,phone,land,tablet node app3d/tests/class-smoke.mjs
// lesson: 선생님 화면 → QR → both come in, see each other, greet, open a chest together, stamp, talk to a villager, are
// stopped, called together, one reloads and one leaves, the end and the ranking. modes: 보물찾기 and 땅 뺏기 in one game.
// back: a tab closed and opened again (이어서 하기, 결과 보기), the tablet passed on, a way gone on after a 돌발 퀴즈.
// call: the 돌발 미션, from the notice to the place it calls to and the points there.
// phone, land, tablet: the start, HUD, 우리 반 and end on a phone (both ways round) and a tablet; phone also the teacher's page. Exit code 1 when a check failed.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
import { start } from './fake-rtdb.mjs';
const require = createRequire(import.meta.url), { chromium } = (() => { try { return require('playwright'); } catch { return createRequire('/opt/')('playwright'); } })();

const DIST = path.resolve(fileURLToPath(import.meta.url), '../../../dist'), SUB = '/hongseong-adventure/', OUT = process.env.SMOKE_OUT || path.join(process.cwd(), 'class-smoke');
const ONLY = (process.env.SMOKE_ONLY || 'lesson,modes,call,phone,land,tablet').split(',');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };
const site = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.startsWith(SUB)) p = p.slice(SUB.length); if (!p || p.endsWith('/')) p += 'index.html';
  const f = path.join(DIST, p); if (!f.startsWith(DIST) || !fs.existsSync(f)) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
const BASE = `http://localhost:${site.address().port}${SUB}`;
fs.mkdirSync(OUT, { recursive: true });
let ok = 0; const failed = [];
const check = (good, text) => { if (good) { ok++; console.log('ok   ' + text); } else { failed.push(text); console.log('FAIL ' + text); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v || Date.now() > end) return v; await wait(200); } };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
// a 401 for what is written once (the first in the class wins: t0, flags, chests) is the service's ordinary answer to the second
const errors = [], seenErrors = new Set(), report = (e) => { if (!seenErrors.has(e)) { seenErrors.add(e); errors.push(e); } };
async function page(db, name, url, options) {
  const c = await browser.newContext({ locale: 'ko-KR', ...options });
  await c.addInitScript((n) => { globalThis.__HS_NET = n; }, db.net);
  const p = await c.newPage(); p.name = name;
  p.on('pageerror', (e) => report(`${name}: ${e.stack || e}`)); p.on('console', (m) => { if (m.type() === 'error' && !/WebGL|GPU|404/.test(m.text()) && !(/401/.test(m.text()) && /\/(t0|flags\/\w+|chests\/[^/]+)\.json/.test(decodeURIComponent(m.location().url)))) report(`${name}: ${m.text().slice(0, 300)}`); });
  await p.goto(url); return p;
}
const ready = (p) => p.waitForFunction(() => window.__hs3d?.ready, null, { timeout: 150000, polling: 300 });
const shot = (p, n) => p.screenshot({ path: path.join(OUT, n + '.png') });
const inGame = (p, f, a) => p.evaluate(`(${f})(window.__hs3d.world, window.__hs3d.world.klass, ${JSON.stringify(a ?? null)})`);
async function join(p, name, kind = 0, color = 3) { await p.click(`[data-kind="${kind}"]`); await p.click(`[data-color="${color}"]`); await p.fill('#join-name', name); await p.click('#join-go'); await p.waitForFunction(() => window.__hs3d.world.klass.E.st.on); }
const closeKlass = async (p) => { if (await p.isVisible('#klass-done')) await p.click('#klass-done'); };
const idle = (p) => p.waitForFunction(() => !window.__hs3d.world.ctl.paused(), null, { timeout: 20000 });
async function storyToQuiz(p) { for (let i = 0; i < 12; i++) { if (await p.isVisible('#to-quiz')) { await p.click('#to-quiz'); break; } if (await p.isVisible('#next-page')) await p.click('#next-page'); await wait(150); } }
/** Walks to a place that fits, opens it, answers (right or wrong) and goes on -> the place's name and index. */
async function visit(p, right, pick = '(G, K, p) => true') {
  const place = await inGame(p, `(G, K) => { const fits = ${pick}, p = G.places.find((p) => p.pages?.length && K.E.offer(p).ok && !K.game.read(p) && fits(G, K, p)); window.__hs3d.closeDialogs(); window.__hs3d.teleport(p.x + 24, p.y + 24); window.__hs3d.openPlace(p.id); return { id: p.id, name: p.name, index: p.index, area: p.area }; }`);
  await wait(400); await storyToQuiz(p);
  const n = await inGame(p, '(G, K, a) => { const q = K.game.quiz(G.places.find((p) => p.id === a.id)); return q.options.findIndex((o) => o.ok === a.right); }', { id: place.id, right });
  await p.click(`#place-dialog .options button >> nth=${n}`); await wait(250);
  place.said = await p.textContent('#quiz-feedback');
  return place;
}
const overlaps = (p, ids) => p.evaluate((ids) => {
  const boxes = ids.map((s) => [s, document.querySelector(s)]).filter(([, n]) => n && n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden').map(([s, n]) => [s, n.getBoundingClientRect()]), out = [];
  for (let i = 0; i < boxes.length; i++) { const [a, r] = boxes[i]; if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(a + ' leaves the screen'); for (const [b, q] of boxes.slice(i + 1)) if (r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1) out.push(a + ' on ' + b); }
  return out;
}, ids);
const HUD = ['.hud-tl .home', '.stats', '.cls-emotes', '#mission', '#minimap', '.cam-pad', '#visit-btn', '#visit-tag', '#vehicle-btn', '#turn-left', '#turn-right', '#turn-hint', '#fly-up', '#fly-down'];

async function lesson() {
  const db = await start(), T = await page(db, 'teacher', BASE + 'teacher.html', { viewport: { width: 1280, height: 900 } });
  const regs = () => T.evaluate(() => [...document.querySelectorAll('#r [aria-pressed="true"]')].map((b) => b.textContent).join());
  check((await regs()) === '홍성군 전체' && (await T.textContent('#scope')).startsWith('홍성군 전체의 장소가'), 'the teacher page opens with the whole county and 미션 탐방 chosen');
  check((await T.textContent('#rides')).includes('자전거 1분 30초, 자동차 3분'), 'and tells when the vehicles open'); await T.click('#min [data-v="30"]'); check((await T.textContent('#rides')).includes('자전거 3분, 자동차 6분'), 'later in a longer game'); await T.click('#min [data-v="15"]');
  await T.click('#r [data-v="홍성읍"]'); const only = await regs(); await T.click('#r [data-v="홍성읍"]'); const again = await regs(); await T.click('#r [data-v="홍성읍"]'); await T.click('#r [data-v="홍북읍"]'); await T.click('#r [data-v=""]'); const all = await regs();
  check(only === '홍성읍' && again === '홍성군 전체' && all === '홍성군 전체', `one press leaves only that 읍·면, taking the last away or 홍성군 전체 goes back to all (${[only, again, all]})`);
  await T.click('#r [data-v="홍성읍"]'); await T.click('#r [data-v="홍북읍"]'); await T.click('#g [data-v="t"]'); await T.click('#x [data-v="q"]'); await T.click('#x [data-v="e"]'); await T.click('#make');   // no 돌발 퀴즈 or 돌발 미션: they come at times of their own
  const link = await T.inputValue('#link'), q = new URL(link).searchParams, room = q.get('room');
  check(link.startsWith(BASE + '?') && q.get('g') === 'mt' && q.get('r') === '홍성읍,홍북읍' && /^HS[A-Z2-9]{5}$/.test(room) && !q.get('x').includes('q'), 'QR 만들기 makes the class link ' + decodeURIComponent(link.slice(BASE.length)));
  check(await T.locator('#qr svg path').count() > 0 && (await T.textContent('#sum')) === '홍성읍·홍북읍 · 미션 탐방 + 도장 모으기 · 15분', 'the QR and the summary line stand beside it');
  await shot(T, 'teacher-1');

  const A = await page(db, 'A', link, { viewport: { width: 1280, height: 720 } });
  await A.evaluate(() => localStorage.setItem('hongseong-adventure-v1', JSON.stringify({ version: 1, coins: 777, discovered: ['library'], startedAt: 1 })));
  await A.reload(); const B = await page(db, 'B', link, { viewport: { width: 640, height: 400 } });
  await Promise.all([ready(A), ready(B)]);
  check(await A.isVisible('#join-panel') && !(await A.isVisible('#menu-dialog')), 'the link opens at 우리 반 탐험대 들어가기, not the menu');
  await A.keyboard.press('Escape'); check(await A.isVisible('#join-panel') && await A.isDisabled('#join-go'), 'it cannot be closed, and needs a name');
  await A.fill('#join-name', '하늘바다구름별'); check((await A.inputValue('#join-name')).length === 6, 'a name has six letters at most');
  await shot(A, 'join'); await join(A, '하늘', 0, 3); await join(B, '바다', 2, 5);
  const g = await inGame(A, '(G, K) => ({ areas: [...new Set(G.places.map((p) => p.area.replace("홍성군 ", "")))].sort(), n: G.places.length, missions: K.E.missions.length, chests: K.things.chests.length, boxes: K.things.boxes.length, picks: K.things.picks.length, coins: G.state.coins, wet: [...K.things.chests, ...K.things.boxes, ...K.things.picks].filter((o) => G.services.water.blocked([o.x, o.y]) || G.services.collider.blocked(o.x, o.y, 2)).length })');
  check(g.areas.join() === '홍북읍,홍성읍' && g.n > 40, `only the places of the two 읍 are asked about (${g.n})`);
  check(g.missions === 5 && g.chests >= 6 && g.boxes >= 40 && g.picks >= 80 && !g.wet, `five missions, ${g.chests} chests, ${g.boxes} boxes and ${g.picks} 특산물 lie about, none in water or a wall`);
  check(g.coins === 0, 'the class starts everyone alike (the device keeps its own coins)');
  await wait(400); check(await A.isVisible('#klass-panel') && (await A.locator('#klass-body .cls-list li').count()) === 5, '우리 반 opens with the missions'); await shot(A, 'klass');
  await A.click('#klass-tab-how'); await shot(A, 'klass-how'); await A.click('#klass-tab-settings'); await shot(A, 'klass-settings');
  await closeKlass(A); await closeKlass(B); await idle(A); await idle(B);
  check(!!(await until(async () => /지금 2명이/.test(await T.textContent('#conn')))), 'the teacher sees two people there: ' + await T.textContent('#conn'));

  // on foot at first: the vehicles open one after another
  await inGame(A, '(G, K) => { K.E.st.t0 += (895 - K.E.st.left) * 1000; }'); await wait(600);   // however long this machine took to get here
  await A.click('#vehicle-btn'); const shut = await A.evaluate(() => [...document.querySelectorAll('#travel [data-mode]')].map((b) => [b.dataset.mode, b.getAttribute('aria-disabled'), b.querySelector('small').textContent])); await shot(A, 'rides-shut');
  check(shut[0][1] === null && shut[0][2] === '×1' && shut.slice(1).every(([, d, t]) => d === 'true' && /^\d+:\d\d 뒤$/.test(t)), 'only walking is open, the others say when: ' + shut.map((s) => s[2]).join(', '));
  await A.click('#travel [data-mode="plane"]', { force: true }); check(/^비행기는 \d+분( \d+초)? 뒤에 탈 수 있어요$/.test(await A.textContent('#toast')) && await inGame(A, '(G) => G.player.mode === "walk"'), 'a press on one says so and nobody takes off: ' + await A.textContent('#toast'));
  await A.keyboard.press('4'); check(await inGame(A, '(G) => G.player.mode === "walk"'), 'nor with the keys');

  // together
  const at = await inGame(A, '(G) => [G.player.x, G.player.y]'); await inGame(B, '(G, K, a) => window.__hs3d.teleport(a[0] + 45, a[1] - 25)', at);
  const seen = await until(() => inGame(A, '(G, K) => { const f = [...K.presence.friends.values()][0]; return f && f.shown && Math.hypot(f.x - G.player.x, f.y - G.player.y) < 90 ? { n: f.n, c: f.c } : null; }'), 20000);
  check(seen?.n === '바다' && seen.c === 25, 'A sees 바다 the raccoon in green-blue beside them'); check(await A.locator('.cls-tag:not([hidden])').count() === 2, 'both names stand over the heads');
  check((await inGame(A, '(G, K) => K.minimapFriends.length')) === 1, 'and the friend is a dot on the small map');
  // it stands for 3.5 s: with software drawing on a busy machine a frame of A can outlast that, so B may press again; the report itself must go out at the first press
  let press = 0, saw = false; for (; press < 3 && !saw; press++) { await B.click('[data-emote="3"]'); saw = !!(await until(async () => (await A.textContent('.cls-tags')).includes('여기야!'), 6000)); if (!press) check(db.log.some(([m, q, v]) => m === 'PATCH' && q.includes('/p/') && v?.e === 3), 'a greeting is reported at once'); }
  check(saw, `「여기야!」 shows over the friend (press ${press})`); await shot(A, 'together');
  const chest = await inGame(A, '(G, K) => { const c = K.things.chests[0]; window.__hs3d.teleport(c.x + 22, c.y + 8); return [c.x, c.y, c.key]; }');
  check(!!(await until(async () => (await A.textContent('#toast')).includes('친구와 둘이'), 15000)), 'a chest tells a lone explorer to call a friend'); await shot(A, 'chest-1');
  await inGame(B, '(G, K, c) => window.__hs3d.teleport(c[0] - 22, c[1] + 8)', chest);
  const both = await until(async () => { const [a, b] = [await inGame(A, '(G, K) => K.E.st.pts'), await inGame(B, '(G, K) => K.E.st.pts')]; return a >= 100 && b >= 100 && [a, b]; }, 25000);
  check(!!both, `two beside the chest open it, 100 points each (${both})`); await shot(A, 'chest-2');

  // a stamp, a flag, the class goal, a miss
  const one = await visit(A, true); check(one.said.startsWith('정답이에요! +'), `a right answer at ${one.name}: "${one.said.slice(0, 60)}"`); await shot(A, 'quiz'); await A.click('#continue-walk'); await idle(A);
  check(!!(await until(() => db.at(`rooms/${room}/flags/p${one.index}`) || Object.keys(db.at(`rooms/${room}/flags`) || {}).length)), 'the first in the class plants a flag there');
  check(!!(await until(async () => (await A.textContent('#found-btn')).replace(/\s+/g, ' ').includes('도장 1 · 반 1/'), 6000)), 'the HUD counts the stamp and the class goal: ' + (await A.textContent('#found-btn')).trim()); await wait(700); await shot(A, 'flag');
  const flags = (p) => p.evaluate(() => [...document.querySelectorAll('.cls-flag:not([hidden]) span')].map((n) => n.textContent)), beside = (p, id) => inGame(p, '(G, K, id) => { const p = G.places.find((p) => p.id === id); window.__hs3d.teleport(p.x + 24, p.y + 24); }', id);
  check(!!(await until(async () => (await flags(A)).includes('내 깃발'), 6000)), 'over the flag A planted: ' + (await flags(A)).join(', '));
  const was = await inGame(A, '(G, K) => K.E.score()'), two = await visit(A, false); check(two.said.startsWith('아쉬워요. -20점') && two.said.includes('힌트: '), `a wrong answer at ${two.name} costs 20 points and gives a hint: "${two.said.slice(0, 80)}"`);
  check((await inGame(A, '(G, K) => K.E.score()')) === was - 20 && !(await A.locator('#place-dialog .options .correct').count()), 'the score is 20 less and the right answer stays hidden');
  check(await A.isDisabled('#quiz-again') && /^\d+초 뒤에 다시 풀기$/.test(await A.textContent('#quiz-again')), 'the next try counts down: ' + await A.textContent('#quiz-again')); await wait(900); await shot(A, 'wrong');
  await A.click('#reread'); check(/^\d+초 뒤에 다시 풀 수 있어요$/.test(await A.textContent('#place-reward')), 'the story tells the wait too'); await shot(A, 'wrong-story');
  check(!!(await until(async () => await A.isVisible('#to-quiz') && (await A.textContent('#to-quiz')).includes('도장 퀴즈'), 30000)), 'and once it is over the quiz can be tried again'); await A.click('#to-quiz');
  await A.click(`#place-dialog .options button >> nth=${await inGame(A, '(G, K, id) => K.game.quiz(G.places.find((p) => p.id === id)).options.findIndex((o) => o.ok)', two.id)}`); check((await A.textContent('#quiz-feedback')).startsWith('정답이에요! +'), 'right this time: the stamp is there after all'); await A.click('#continue-walk'); await idle(A);

  // the flag A planted first is taken by B, for less
  await beside(B, one.id); check(!!(await until(async () => (await flags(B)).includes('하늘'), 9000)), 'B reads over the flag who planted it: ' + (await flags(B)).join(', ')); await wait(500); await shot(B, 'flag-name');
  await inGame(B, '(G, K) => { for (const o of K.E.land.values()) o.t = Date.now() - 90000; }'); const mark = await inGame(B, '(G, K) => K.E.score()'), take = await visit(B, true, `(G, K, p) => p.id === ${JSON.stringify(one.id)}`); await shot(B, 'steal'); await B.click('#continue-walk');
  check(!!(await until(() => inGame(B, '(G, K) => K.E.st.steals === 1'), 8000)), `B takes A's flag at ${take.name}`); const won = (await inGame(B, '(G, K) => K.E.score()')) - mark; check([70, 150, 350, 370, 450].includes(won), `for 50 points beside the place's own (${won})`);
  check(!!(await until(async () => (await A.textContent('#toast')).includes('깃발을 뺏어 갔어요'), 9000)), 'A is told: ' + await A.textContent('#toast')); await shot(A, 'flag-lost');
  await beside(A, one.id); check(!!(await until(async () => { const f = await flags(A); return f.includes('바다') && !f.includes('내 깃발'); }, 9000)), 'over it now stands B\'s name: ' + (await flags(A)).join(', '));
  await A.evaluate((id) => window.__hs3d.openPlace(id), one.id); await wait(400); check((await A.isVisible('#place-flag')) && (await A.textContent('#place-flag')) === '바다 님 깃발', 'and the place says whose flag it has: ' + await A.textContent('#place-flag')); await shot(A, 'flag-place'); await A.evaluate(() => window.__hs3d.closeDialogs()); await idle(A);
  const back = await inGame(A, '(G, K, id) => K.E.offer(G.places.find((p) => p.id === id))', one.id); check(!back.ok && /초 뒤에 도전/.test(back.text), 'and can take it back once its minute is over: ' + back.text);
  check(!!(await until(async () => /하늘\s*\d+점/.test(await T.textContent('#rank')) && /바다/.test(await T.textContent('#rank')), 9000)), 'the teacher\'s ranking shows both with their points');

  // a villager
  const pts = await inGame(A, '(G, K) => { const s = K.E.score(); G.ctl.open("npc", { npc: G.npcLayer.npcs[0] }); return s; }'); await A.waitForSelector('#npc-quiz'); await shot(A, 'npc');
  await A.click('#npc-quiz'); const r = await inGame(A, '(G, K) => K.panels.npc.question.options.findIndex((o) => o.ok)'); await A.click(`#npc-panel .options button >> nth=${r}`); await A.click('#npc-done');
  check((await inGame(A, '(G, K) => K.E.score()')) === pts + 30, 'a villager\'s hello is worth 10 and the question 20');

  // the whole map from the class panel: every pane says something, none of them the word null
  await A.click('#home-btn'); await A.click('#klass-map'); for (const v of ['nearby', 'search', 'map']) { await A.click('#mtab-' + v); const t = await A.innerText('#map-panel'); check(!/\b(null|undefined|NaN)\b|금화/.test(t), `전체 지도 (${v}) in class play has no stray words`); } await A.keyboard.press('Escape'); await idle(A);

  // three minutes and more have gone: 자전거 and 자동차
  await idle(A); await inGame(A, '(G, K) => { K.E.st.t0 -= (K.E.st.left - 715) * 1000; }'); check(!!(await until(async () => (await A.textContent('#notice')).includes('자동차를 탈 수 있어요!'), 12000)), 'the vehicle just opened is told'); await shot(A, 'ride-open');
  await A.keyboard.press('2'); const bike = await inGame(A, '(G) => G.player.mode'); await A.click('#vehicle-btn'); const now = await A.evaluate(() => [...document.querySelectorAll('#travel [data-mode]')].map((b) => b.querySelector('small').textContent)); await shot(A, 'rides-open'); await A.keyboard.press('Escape');
  check(bike === 'bike' && now[1] === '×2' && now[2] === '×4' && / 뒤$/.test(now[3]), 'the bicycle can be ridden, the rest wait: ' + now.join(', ')); await A.keyboard.press('1'); check(await inGame(A, '(G) => G.player.mode === "walk"'), 'and got off again');

  // the teacher's signals
  await T.click('#pause'); check(!!(await until(() => A.isVisible('#class-freeze'))) && !!(await until(() => B.isVisible('#class-freeze'))), '모두 멈춤 covers both screens'); await shot(A, 'frozen');
  const left = await inGame(A, '(G, K) => K.E.st.left'); await A.keyboard.down('w'); await wait(1500); await A.keyboard.up('w');
  check(Math.abs((await inGame(A, '(G, K) => K.E.st.left')) - left) < 0.6 && await A.evaluate(() => document.getElementById('app').inert), 'the clock stands and nothing behind can be pressed');
  await A.keyboard.press('2'); await A.keyboard.press('e'); check(await inGame(A, '(G) => G.player.mode === "walk" && !G.player.pending && !G.ctl.paused()'), 'nor with the keys');
  await T.click('#pause'); check(!!(await until(async () => !(await A.isVisible('#class-freeze')))), '다시 시작 takes it away');
  await T.selectOption('#area', '홍북읍'); await T.click('#gather');
  check(!!(await until(() => inGame(A, '(G) => { const p = G.places.find((p) => p.name === "홍북읍 행정복지센터"); return p && Math.hypot(p.x - G.player.x, p.y - G.player.y) < 400; }'))), '여기로 모여라 brings A to 홍북읍 행정복지센터');
  await T.click('#ranks'); await wait(300); await T.click('#ranks'); check(!!(await until(async () => /1등/.test(await A.textContent('.cls-tags')) || /1등/.test(await B.textContent('.cls-tags')), 12000)), 'the ranks stand over the heads'); await wait(500); await shot(A, 'gathered');

  // a reload goes on, leaving is seen
  const before = await inGame(B, '(G, K) => ({ s: K.E.score(), me: K.E.st.name })'); await B.reload(); await ready(B);
  const after = await inGame(B, '(G, K) => ({ s: K.E.score(), me: K.E.st.name, on: K.E.st.on })'); check(after.on && after.s === before.s && after.me === '바다', `after a reload 바다 goes on with ${after.s} points`);
  check(!!(await until(() => inGame(A, '(G, K) => K.presence.friends.size === 1'), 12000)), 'and is there again, once');
  await B.goto('about:blank'); check(!!(await until(() => inGame(A, '(G, K) => K.presence.friends.size === 0'), 12000)), 'someone who leaves is gone from the map');
  check(!!(await until(async () => /나간 팀 1팀/.test(await T.textContent('#st')), 9000)), 'the teacher sees who left: ' + await T.textContent('#st')); await shot(T, 'teacher-2');

  // a second press on QR 만들기 asks first while pupils are in the room
  await T.click('#make'); check(await T.isVisible('#again') && /학생이 1명/.test(await T.textContent('#again')) && (await T.inputValue('#link')) === link, 'QR 만들기 with pupils in the room asks first and keeps the room');

  // the end
  await inGame(A, '(G, K) => { K.E.st.t0 -= (K.E.st.left - 0.4) * 1000; }'); check(!!(await until(() => A.isVisible('#end-panel'))), 'when the time is up the end opens by itself');
  for (let i = 0; i < 3 && await A.isVisible('#end-panel .options'); i++) { await A.click('#end-panel .options button >> nth=0'); if (!i) { await shot(A, 'review'); const s = await inGame(A, '(G, K) => K.E.score()'); await A.reload(); await ready(A); check(await A.isVisible('#end-panel') && /복습 퀴즈/.test(await A.textContent('#end-body')) && (await inGame(A, '(G, K) => K.E.st.final')) >= s, 'a tablet closed during the review comes back to the result'); break; } }
  check(!!(await until(() => db.scores.length === 1)), 'the result is saved for the class'); check(!!(await until(async () => /우리 반 \d팀 가운데 \d등/.test(await A.textContent('#end-body')))), 'the ranking tells the place in the class'); await shot(A, 'result');
  await A.click('#end-journal'); check((await A.locator('.cls-journal li').count()) === 2, '탐방 일지 lists the stamped places'); await shot(A, 'journal'); await A.click('#end-back'); await A.click('#end-free'); await idle(A);
  check(!(await A.isVisible('.cls-emotes')) && /내 점수/.test(await A.textContent('#mission')), 'then the county is free to walk'); await A.click('#home-btn'); check(await A.isVisible('#end-panel'), 'and the home button shows the result again');
  check(!!(await until(async () => /마친 팀 1팀/.test(await T.textContent('#st')), 14000)), 'the teacher sees who finished');
  const own = await A.evaluate(() => JSON.parse(localStorage.getItem('hongseong-adventure-v1'))); check(own.coins === 777 && own.discovered.join() === 'library', 'the device\'s own save is as it was');
  await T.reload(); check(!!(await until(async () => (await T.inputValue('#link')) === link && /하늘/.test(await T.textContent('#rank')), 12000)), 'the teacher page opened again keeps the room and its ranking');
  await T.click('#big'); await shot(T, 'teacher-3');
  for (const c of browser.contexts()) await c.close();   // before the stand-in server goes
  await db.close();
}

// one tablet, its tab closed and opened again, and passed on to somebody else; and a way being gone when a quiz pops up
async function back() {
  const db = await start(), link = BASE + '?g=t&r=' + encodeURIComponent('홍성읍') + '&min=10&x=qr&room=HSBACKA', A = await page(db, 'A', link, { viewport: { width: 1366, height: 640 } });
  // nothing here is about the picture of the land: it is not drawn, so that the parts follow each other quickly
  const up = async (p) => { await ready(p); await p.evaluate(() => { window.__hs3d.world.renderer.render = () => {}; }); };
  await up(A); check(!(await A.isVisible('#join-back')), 'a new tablet is asked for a name only'); await join(A, '하늘', 1, 2); await closeKlass(A); await idle(A); await visit(A, true); await A.click('#continue-walk'); await idle(A);
  // the quiz comes up by itself on the way: afterwards the way goes on
  await inGame(A, '(G, K) => { const far = K.E.play.filter((p) => K.E.offer(p).ok).sort((a, b) => Math.hypot(b.x - G.player.x, b.y - G.player.y) - Math.hypot(a.x - G.player.x, a.y - G.player.y))[0]; window.__far = far.id; window.__hs3d.ctl.close(); document.getElementById("mission-go").click(); }');
  const way = await until(() => inGame(A, '(G) => G.travel.place?.id'), 6000); await A.evaluate(() => { const was = performance.now.bind(performance); performance.now = () => was() + 301e3; });
  check(!!way && !!(await until(() => A.isVisible('#pop-panel'), 20000)), 'a 돌발 퀴즈 comes up on the way to ' + way); await A.click('#pop-panel .options button >> nth=0'); await A.click('#pop-done');
  check((await until(() => inGame(A, '(G) => G.travel.place?.id'), 6000)) === way, 'and the way there goes on after it');
  // the tab closed: the QR opens the same game again, for whoever holds the tablet
  const had = await inGame(A, '(G, K) => ({ s: K.E.score(), me: K.E.snapshot().me, got: K.E.st.got.length })'), c = A.context(); await wait(2500); await A.close();
  const again = async () => { const p = await c.newPage(); p.on('pageerror', (e) => report('again: ' + (e.stack || e))); await p.goto(link); await up(p); return p; };
  const B = await again(); check(await B.isVisible('#join-back') && /하늘.*남아 있어요/.test(await B.textContent('.cls-back')), 'a closed tab: the game that is left is offered: ' + await B.textContent('.cls-back')); await shot(B, 'back-on');
  await B.setViewportSize({ width: 360, height: 640 }); await wait(500); check(await B.evaluate(() => { const r = document.getElementById('join-go').getBoundingClientRect(), b = document.querySelector('.cls-back').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && b.left >= 0 && b.right <= innerWidth; }), 'and fits on a phone'); await shot(B, 'back-phone'); await B.setViewportSize({ width: 1024, height: 600 });
  await B.click('#join-back'); await B.waitForFunction(() => window.__hs3d.world.klass.E.st.on); const on = await inGame(B, '(G, K) => ({ s: K.E.score(), me: K.E.snapshot().me, got: K.E.st.got.length })'); check(on.s >= had.s && on.me === had.me && on.got === had.got, `이어서 하기 goes on: ${JSON.stringify(on)}`);
  // to the end, and opened once more: the result is still there, and is not sent twice
  await inGame(B, '(G, K) => { K.E.st.t0 -= (K.E.st.left - 0.4) * 1000; }'); await B.waitForSelector('#end-panel:visible'); for (let i = 0; i < 3 && await B.isVisible('#end-panel .options'); i++) { await B.click('#end-panel .options button >> nth=0'); await B.click('#end-next'); }
  check(!!(await until(() => db.scores.length === 1)), 'the result is saved'); const final = await inGame(B, '(G, K) => K.E.st.final'); await wait(800); await B.reload(); await up(B);
  check(/하늘.*끝났어요/.test(await B.textContent('.cls-back')) && (await B.textContent('#join-back')) === '결과 보기', 'opened again after the end: ' + await B.textContent('.cls-back')); await shot(B, 'back-end');
  await B.click('#join-back'); await B.waitForSelector('#end-panel:visible'); await wait(1500); check((await B.textContent('#end-body')).includes(String(final)) && db.scores.length === 1, 'the result with its ' + final + ' points, saved once');
  // somebody else's turn on the same tablet
  await B.reload(); await up(B); await B.click('[data-kind="0"]'); await B.click('[data-color="5"]'); await B.fill('#join-name', '구름'); await B.click('#join-go');
  const other = await until(() => inGame(B, '(G, K) => K?.E.st.on && { name: K.E.st.name, me: K.E.snapshot().me, s: K.E.score() }').catch(() => null), 60000); check(other && other.name === '구름' && other.me !== had.me && other.s === 0, 'another name starts as somebody new: ' + JSON.stringify(other));
  await B.reload(); await up(B); const still = await inGame(B, '(G, K) => ({ on: K.E.st.on, name: K.E.st.name, me: K.E.snapshot().me })'); check(still.on && still.me === other.me, 'and a reload goes on by itself');
  for (const x of browser.contexts()) await x.close(); await db.close();
}

async function modes() {
  const db = await start(), link = BASE + '?g=hz&r=' + encodeURIComponent('홍성읍') + '&min=10&x=nofcvpt&room=HSMODES', A = await page(db, 'A', link, { viewport: { width: 1024, height: 768 } }), B = await page(db, 'B', link, { viewport: { width: 480, height: 360 } });
  await Promise.all([ready(A), ready(B)]); await join(A, '누리', 1, 1); await join(B, '보라', 0, 7); await wait(500);
  check((await A.textContent('#klass-body')).includes('보물 단서 1 / 5'), '보물찾기: 우리 반 shows the first clue'); await A.click('#klass-hint'); check(!!(await A.locator('#klass-body .speech small').count()), 'and gives a hint'); await shot(A, 'hunt');
  await closeKlass(A); await closeKlass(B); await idle(A); await idle(B);
  check(!(await A.isVisible('#mission-go')) && /여기는 어디일까요/.test(await A.textContent('#mission')), 'the mission card keeps the clue and no way there'); await wait(600); await shot(A, 'hunt-hud');
  const hint = '(G, K, p) => K.E.hunt.find((h) => !K.E.st.got.includes(h)) === p', find = await visit(A, true, hint); check(/보물/.test(find.said), `finding the hidden place: "${find.said.slice(0, 80)}"`); await A.click('#continue-walk');
  check(!!(await until(() => A.isVisible('#klass-panel'), 9000)) && (await A.textContent('#klass-body')).includes('보물 단서 2 / 5'), 'the next clue comes up by itself'); await closeKlass(A); await idle(A);
  check(!!(await until(() => inGame(A, '(G, K) => K.E.lands() === 1'), 8000)), '땅 뺏기: the answer also makes the place A\'s land'); check(!!(await until(() => inGame(B, '(G, K) => K.E.land.size === 1'), 8000)), 'B hears of it');
  const of = (s) => inGame(B, '(G, K, id) => K.E.offer(G.places.find((p) => p.id === id))', s); check((await of(find.id)).ok === false, 'a new flag is guarded: "' + (await of(find.id)).text + '"');
  await inGame(B, '(G, K) => { for (const o of K.E.land.values()) o.t = Date.now() - 90000; }'); const took = await visit(B, true, `(G, K, p) => p.id === ${JSON.stringify(find.id)}`); await B.click('#continue-walk');
  check(!!(await until(() => inGame(B, '(G, K) => K.E.lands() === 1'), 8000)) && !!(await until(() => inGame(A, '(G, K) => K.E.lands() === 0'), 8000)), `after a minute B takes ${took.name} from A`); await wait(800); await shot(A, 'land-lost');
  await inGame(A, '(G, K) => { K.E.st.pts += 0; G.ctl.open("pop", { question: K.game.quiz(G.places.find((p) => p.pages?.length && !K.E.st.got.includes(p))) }); }'); await wait(400); await shot(A, 'pop'); await A.keyboard.press('Escape'); check(await A.isVisible('#pop-panel'), '돌발 퀴즈 cannot be waved away');
  await inGame(A, '(G, K) => K.panels.pop.step(25)'); check((await A.textContent('#pop-body')).includes('시간이 다 됐어요'), 'it ends after 20 seconds with the answer'); await A.click('#pop-done');
  for (const c of browser.contexts()) await c.close();   // before the stand-in server goes
  await db.close();
}

async function call() {
  const db = await start(), link = BASE + '?g=t&r=' + encodeURIComponent('홍성읍') + '&min=15&x=nofwbpve&room=HSCALL', A = await page(db, 'A', link, { viewport: { width: 1280, height: 800 } });
  await ready(A); await join(A, '누리', 0, 3); await closeKlass(A); await idle(A); check(!(await A.isVisible('#class-event')), 'no mission yet');
  const at = (s) => inGame(A, `(G, K) => { K.E.setClock({ t0: Date.now() - ${s} * 1000 }); return K.E.surprise() && { kind: K.E.surprise().kind, text: K.E.surprise().text, place: K.E.surprise().place?.id }; }`);
  const m = await at(187); check(m.kind === 'rush' && !!(await until(async () => (await A.textContent('#notice')).includes('돌발 미션!'), 8000)), 'a 돌발 미션 is announced: ' + m.text); await shot(A, 'call-notice');
  check(await A.isVisible('#class-event') && (await A.textContent('#class-event')).includes(m.text) && /[12]:\d\d/.test(await A.textContent('#class-event')), 'and stands in the mission card with its time: ' + await A.textContent('#class-event'));
  const goal = await inGame(A, '(G, K, id) => { const p = G.places.find((p) => p.id === id); window.__hs3d.teleport(p.point[0] - 700, p.point[1] + 900); G.cam.yaw = Math.atan2(700, 900); return p.point; }', m.place);
  await wait(3500); await shot(A, 'call-far'); check(await inGame(A, '(G, K) => K.things.beacon.visible && K.minimapFriends.some((f) => f.goal)'), 'a pillar of light and a dot on the small map show the place');
  await A.click('#event-go'); check((await inGame(A, '(G) => G.travel.target && [G.travel.target[0], G.travel.target[1]]'))?.every((v, i) => Math.abs(v - goal[i]) < 400), '길 안내 leads there');
  const before = await inGame(A, '(G, K) => K.E.score()'); await inGame(A, '(G, K, g) => { G.held.clear(); window.__hs3d.teleport(g[0] + 90, g[1] + 60); }', goal);
  check(!!(await until(() => inGame(A, '(G, K) => K.E.boostLeft() > 80'), 6000)) && (await inGame(A, '(G, K) => K.E.score()')) >= before + 50, 'whoever arrives has 50 points and earns three times as much'); await until(async () => (await A.textContent('#class-event')).includes('3배!'), 4000); await wait(600); await shot(A, 'call-there');
  const p = await visit(A, true); check(p.said.startsWith('정답이에요! +300점') && p.said.includes('점수 3배!'), `a stamp is 300 there: "${p.said.slice(0, 60)}"`); await shot(A, 'call-quiz'); await A.click('#continue-walk'); await idle(A);
  await inGame(A, '(G, K) => { K.E.st.boostEnd = 0; }'); const kinds = [];
  for (const n of [1, 3, 5, 7, 9]) { const q = await at(187 + 600 * n); kinds.push(q.kind); check(!!(await until(async () => (await A.textContent('#class-event')).includes(q.text), 8000)), `the ${n + 1}. mission: ${q.text}`); if (n === 1) await shot(A, 'call-other'); }
  check(new Set(kinds).size === 5, 'five kinds after one another: ' + kinds.join(', '));
  await at(187 + 100); check(!!(await until(async () => !(await A.isVisible('#class-event')) || (await A.textContent('#class-event')).includes('오면'), 5000)), 'a mission met is gone from the card');
  for (const c of browser.contexts()) await c.close();
  await db.close();
}

async function device(name, width, height, others) {   // others: more sizes of that kind; with a browser's own bars a phone is 640 to 760 high
  const db = await start(), link = BASE + '?g=mtz&min=15&x=nofwcbvgptdsre&room=HSPHONE';   // no 돌발 퀴즈: a slow device would meet it half way
  {
    const p = await page(db, name, link, { viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await ready(p);
    const fit = await p.evaluate(() => { const r = document.getElementById('join-panel').getBoundingClientRect(), b = document.getElementById('join-go').getBoundingClientRect(), body = document.getElementById('join-body'); return { in: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight + 1 && b.bottom <= innerHeight, wide: body.scrollWidth <= body.clientWidth + 1, small: [...document.querySelectorAll('#join-panel button:not([hidden]), #join-name')].filter((n) => { const q = n.getBoundingClientRect(); return q.width && (q.width < 43.5 || q.height < 43.5); }).length }; });
    check(fit.in && fit.wide && !fit.small, `${name}: the start fits, every button is 44 px or more ${JSON.stringify(fit)}`); await shot(p, name + '-join'); await join(p, name.slice(0, 6), 2, 8); await wait(700);
    const from = await inGame(p, `(G) => ['홍성읍 행정복지센터', '충남도서관'].map((n) => { const q = G.places.find((p) => p.name === n); return Math.round(Math.hypot(q.x - G.player.x, q.y - G.player.y)); })`); check(Math.min(...from) < 400, `${name}: the whole county starts in 홍성읍 or 내포 (${from.join(', ')} m)`);
    await shot(p, name + '-klass'); await closeKlass(p); await idle(p); await wait(900);
    const bad = await overlaps(p, HUD); check(!bad.length, `${name}: nothing of the HUD lies on something else ${bad.join(', ')}`); await shot(p, name + '-hud');
    await inGame(p, '(G, K) => K.E.setClock({ t0: Date.now() - 182000 })'); await p.waitForSelector('#class-event:visible'); await wait(3600);
    const more = await overlaps(p, HUD), tap = await p.evaluate(() => { const r = document.getElementById('event-go').getBoundingClientRect(); return r.width >= 43.5 && r.height >= 43.5; }); check(!more.length && tap, `${name}: a 돌발 미션 fits into the mission card ${more.join(', ')}`); await shot(p, name + '-call');
    // 탈것 with everything but walking still shut, then all of it open
    await p.click('#vehicle-btn'); const fits = await p.evaluate(() => { const r = document.getElementById('travel').getBoundingClientRect(); return { in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, wide: [...document.querySelectorAll('#travel small')].filter((n) => { const a = n.getBoundingClientRect(), b = n.parentNode.getBoundingClientRect(); return a.left < b.left || a.right > b.right; }).length, shut: document.querySelectorAll('#travel [aria-disabled="true"]').length }; });
    check(fits.in && !fits.wide && fits.shut === 5, `${name}: 탈것 fits with the waiting times in it ${JSON.stringify(fits)}`); await shot(p, name + '-rides'); await p.click('#vehicle-btn');
    await inGame(p, '(G, K) => { K.E.st.t0 -= (K.E.st.left - 260) * 1000; }'); await p.waitForFunction(() => !document.querySelector('#travel [aria-disabled="true"]')); await wait(2600);
    // passing a place: 탐방 lights up with its name and nothing stops; in a car and in a plane every button keeps its own room
    for (const [mode, file] of [['walk', 'pass'], ['car', 'car'], ['slowplane', 'plane']]) {
      const lit = await inGame(p, `async (G, K) => { const H = window.__hs3d, q = G.places.find((p) => K.E.offer(p).ok); H.closeDialogs(); H.teleport(q.x, q.y + 12); H.setMode('${mode}'); G.held.clear(); await new Promise((f) => setTimeout(f, ${mode === 'slowplane' ? 2500 : 1200})); return { mode: G.player.mode, tag: document.getElementById('visit-tag').hidden ? '' : document.getElementById('visit-tag').textContent, open: G.dialog.isOpen, paused: G.ctl.paused(), label: document.querySelector('#visit-btn .lbl').textContent }; }`);
      const on = await overlaps(p, HUD); await shot(p, name + '-' + file);
      check(!on.length && !lit.open && !lit.paused && (mode === 'slowplane' ? lit.label === '내리기' : mode === 'car' || !!lit.tag), `${name} (${file}): nothing lies on something else and nothing stops ${on.join(', ')} ${JSON.stringify(lit)}`);
      const wrong = [];
      for (const [w, h] of others) { await p.setViewportSize({ width: w, height: h }); await wait(350); wrong.push(...(await overlaps(p, [...HUD, '.speedo'])).map((o) => `${w}x${h}: ${o}`)); if (file === 'car') await shot(p, `${name}-car-${w}x${h}`); }
      await p.setViewportSize({ width, height }); check(!wrong.length, `${name} (${file}): nor at ${others.map((o) => o.join('x')).join(', ')} ${wrong.join('; ')}`);
    }
    await inGame(p, '(G) => { window.__hs3d.setMode("walk"); }'); await wait(600);
    const place = await visit(p, true); await wait(300); await shot(p, name + '-quiz'); check(await p.locator('#continue-walk').isVisible(), `${name}: a stamp at ${place.name}`); await p.click('#continue-walk'); await idle(p);
    await inGame(p, '(G, K) => { K.E.st.t0 -= (K.E.st.left - 0.3) * 1000; }'); await p.waitForSelector('#end-panel:visible'); for (let i = 0; i < 3 && await p.isVisible('#end-panel .options'); i++) { await p.click('#end-panel .options button >> nth=0'); await p.click('#end-next'); await wait(200); }
    await p.waitForSelector('.cls-rank'); const end = await p.evaluate(() => { const b = document.getElementById('end-body'), f = document.getElementById('end-free').getBoundingClientRect(); return b.scrollWidth <= b.clientWidth + 1 && f.right <= innerWidth && f.bottom <= innerHeight; }); check(end, `${name}: the result fits`); await shot(p, name + '-end'); await p.context().close();
  }
  if (name === 'phone') { const T = await page(db, 'teacher', BASE + 'teacher.html', { viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 2 }); await T.click('#make'); check(await T.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the teacher page fits a phone'); await T.screenshot({ path: path.join(OUT, 'teacher-phone.png'), fullPage: true }); }
  for (const c of browser.contexts()) await c.close();   // before the stand-in server goes
  await db.close();
}

try { for (const [n, f] of Object.entries({ lesson, back, modes, call, phone: () => device('phone', 390, 844, [[360, 640], [390, 664], [360, 740], [375, 553]]), land: () => device('land', 844, 390, [[667, 375], [640, 360], [740, 360]]), tablet: () => device('tablet', 820, 1180, [[768, 1024], [1180, 820], [1366, 640], [1024, 520]]) })) if (ONLY.includes(n)) await f(); } catch (e) { failed.push('stopped: ' + (e.stack || e)); console.log('FAIL stopped', e.stack || e); for (const c of browser.contexts()) for (const p of c.pages()) await shot(p, 'stopped-' + p.name).catch(() => {}); }
for (const e of errors) console.log('page error', e);
check(!errors.length, 'no page reports an error');
await browser.close(); site.close(); site.closeAllConnections?.();
console.log(`${ok} ok, ${failed.length} failed`); process.exit(failed.length ? 1 : 0);
