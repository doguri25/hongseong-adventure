// The teacher's page: choose 읍·면, 게임 방식, 시간 and 요소, show the QR, see who is there, stop or gather the class, and
// watch the ranking. As 충남 디오라마's teacher page; the room is kept in the address (#room.summary.search), so opening
// the page again keeps the same game.
import qrcode from 'qrcode-generator';
import { el, refill } from '../ui/dom.js';
import { MODES, MODE_NOTES, EXTRAS, AREAS, COUNTY, MINUTES, areaName, modeName, roomCode, classSearch, classLink, clock } from '../class/options.js';
import { ridesLine } from '../class/rides.js';
import { openRoom } from '../net/room.js';
import { loadScores, liveRows, rankOf, scoreId } from '../net/scores.js';

const $ = (id) => document.getElementById(id), HERE = 20000, POLL = 10000, REST = 120000;   // ms without a report before someone counts as gone; ms between looks for new results, and between readings with none expected
const LOST = '신호를 보내지 못했습니다. 인터넷 연결을 확인해 주세요.';
const pick = { r: [], g: ['m'], min: ['15'], x: EXTRAS.map((e) => e[0]) };   // r: no 읍·면 picked is the whole county

for (const [weight, url] of [['400', new URL('#game/assets/NanumSquareRoundR.woff2', import.meta.url)], ['700', new URL('#game/assets/NanumSquareRoundB.woff2', import.meta.url)]]) {
  new FontFace('NanumRound', `url(${url.href})`, { weight }).load().then((f) => document.fonts.add(f), () => { /* the system font stays */ });
}

// ---- choosing
const item = (value, name, note) => el('button', { type: 'button', dataset: { v: value } }, name, note ? el('small', {}, note) : null);
$('r').append(item('', COUNTY), ...AREAS.map((n) => item(n, n)));
$('g').append(...Object.entries(MODES).map(([k, n]) => item(k, n, MODE_NOTES[k])));
$('min').append(...MINUTES.map((n) => item(String(n), n + '분')));
$('x').append(...EXTRAS.map(([k, n, d]) => item(k, n, d)));
for (const k of ['r', 'g', 'min', 'x']) $(k).addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const v = b.dataset.v, a = pick[k], i = a.indexOf(v);
  if (k === 'min') pick.min = [v]; else if (!v) pick.r = []; else if (i < 0) a.push(v); else if (a.length > 1 || k !== 'g') a.splice(i, 1);   // one way to play stays on
  if (pick.r.length === AREAS.length) pick.r = [];
  draw();
});
const areas = () => (pick.r.length ? AREAS.filter((n) => pick.r.includes(n)) : AREAS);
function draw() {
  for (const k of ['r', 'g', 'min', 'x']) for (const b of $(k).children) b.setAttribute('aria-pressed', String(b.dataset.v ? pick[k].includes(b.dataset.v) : !pick.r.length));
  $('rides').textContent = `학생들은 걸어서 출발하고, 시간이 지나면 탈것이 하나씩 열립니다. ${ridesLine(+pick.min[0])}`;
  const all = areas().length === AREAS.length;
  $('scope').textContent = [
    all ? '홍성군 전체의 장소가 문제로 나옵니다. 학생마다 홍성읍과 내포 중 한 곳에서 출발합니다.' : `${areas().join('·')} 안의 장소만 표지와 퀴즈가 나옵니다. 다른 읍·면은 걸어가 볼 수는 있지만 문제로 나오지 않습니다.`,
    pick.g.length > 1 ? '고른 방식의 점수는 모두 더합니다.' : '',
    pick.g.includes('z') ? '땅 뺏기는 땅을 갖고 있는 동안만 점수가 됩니다. 처음 꽂은 땅은 100점, 뺏은 땅은 50점이고 뺏긴 땅의 점수는 사라집니다. 새로 꽂은 깃발은 60초 동안 지켜집니다.' : '',
  ].filter(Boolean).join(' ');
}

// ---- the room
let room = '', live = null, paused = false, shown = '', cache = {}, rows = [], rowsOk = true, heard = {}, redraw = 0, timer = 0, openedAt = 0, listed = '';
const seen = new Map();
const cacheKey = () => 'hongseong-live-' + room;

function show(search, code, fresh = false) {   // the QR and everything beside it for this room
  const link = classLink(search), url = new URL('./', location.href); url.search = search; url.hash = '';
  room = code;
  const q = qrcode(0, 'M'); q.addData(url.href); q.make();
  $('qr').innerHTML = q.createSvgTag({ cellSize: 8, margin: 2, scalable: true, title: '게임 주소 QR 코드' });
  $('sum').textContent = `${link.area} · ${link.title} · ${link.mins}분`; $('code').textContent = '방 코드 ' + code; $('link').value = url.href;
  $('copy').disabled = false;
  history[fresh ? 'pushState' : 'replaceState'](null, '', `#${code}.${encodeURIComponent(search)}`);   // Back goes to the room before
  refill($('area'), ...link.regs.map((n) => el('option', {}, n)));
  live?.close(); seen.clear(); heard = {}; rows = []; rowsOk = true; readAt = -1e12; listed = ''; paused = false; shown = '';
  try { cache = JSON.parse(localStorage.getItem(cacheKey())) || {}; } catch { cache = {}; }
  const mine = live = openRoom(code); openedAt = Date.now();
  mine.on((d) => {
    if (mine !== live) return;
    heard = d;
    const c = d.ctl || {}, sw = String(c.gc || '').split('#')[1] || '';
    if (sw) shown = sw;
    paused = !!c.pause;
    if (!redraw) redraw = setTimeout(() => { redraw = 0; keep(); people(); signals(); ranking(); }, 500);
  });
  for (const id of ['pause', 'ranks', 'gather', 'area']) $(id).disabled = false;
  signals(); people(); ranking();
  clearInterval(timer); timer = setInterval(read, POLL); read();
}
const ranksOn = () => shown === '1' || (shown !== '0' && classLink(new URL($('link').value).search).on('s'));
function signals() { $('pause').textContent = paused ? '다시 시작' : '모두 멈춤'; $('pause').setAttribute('aria-pressed', String(paused)); $('ranks').textContent = ranksOn() ? '실시간 순위 숨기기' : '실시간 순위 보이기'; }

/** The ids whose reports still come: a tablet that crashed leaves its record behind. */
function present() {
  const now = Date.now(), p = heard.p || {};
  for (const id in p) { const ts = p[id]?.ts, s = seen.get(id); if (!s || s[0] !== ts) seen.set(id, [ts, now]); }
  return Object.keys(p).filter((id) => now - seen.get(id)[1] < HERE);
}
function people() {
  if (!live) return;
  if (!live.loaded) { $('conn').textContent = Date.now() - openedAt < 9000 ? '학급 연결을 여는 중입니다.' : '학급 연결이 되지 않습니다. 인터넷 연결이나 학교망의 차단을 확인해 주세요. 연결이 안 되면 학생들은 서로 보이지 않고 혼자 활동합니다.'; return; }
  const n = present().length;
  const stamps = Object.values(heard.s || {}).reduce((a, b) => a + (+b || 0), 0);
  $('conn').textContent = `지금 ${n}명이 접속해 있습니다. 반 전체 도장은 ${stamps}개입니다.${paused ? ' 모두 멈춰 있습니다.' : ''}`;
}
/** Everyone heard so far stays in the ranking, also after leaving. */
function keep() {
  let changed = false;
  for (const [id, o] of Object.entries(heard.p || {})) {
    if (!o || typeof o.n !== 'string' || !Number.isFinite(+o.sc)) continue;
    const c = cache[id];
    if (!c || c.sc !== o.sc || c.fin !== o.fin || c.n !== o.n) { cache[id] = { n: o.n, sc: o.sc, d: o.d, fin: o.fin, tm: o.tm }; changed = true; }
  }
  if (changed) try { localStorage.setItem(cacheKey(), JSON.stringify(cache)); } catch { /* blocked: only while the page is open */ }
}
// The database counts every result read: they are read when someone has finished whose result is not here yet, and else only now and then
let readAt = -1e12, askedFor = '';
async function read() {
  if (!room || document.hidden) return;
  const code = room, known = new Set(rows.map((r) => r.id)), due = Object.entries({ ...cache, ...heard.p }).filter(([id, o]) => o?.fin && !known.has(scoreId(id))).map(([id]) => id).sort().join();
  if (rowsOk && Date.now() - readAt < (due && due !== askedFor ? 0 : due ? 3 * POLL : REST)) return;
  readAt = Date.now(); askedFor = due;
  try { const r = await loadScores(code); if (code !== room) return; rows = r; rowsOk = true; } catch { if (code !== room) return; rowsOk = false; }
  ranking();
}
function ranking() {
  const all = liveRows(rows, heard.p, cache), here = new Set(present().map(scoreId)), left = (r) => r.live && !here.has(r.id);
  const done = all.filter((r) => !r.live).length, gone = all.filter(left).length;
  $('st').textContent = all.length
    ? `${all.length}팀 · 탐방 중 ${all.length - done - gone}팀, 마친 팀 ${done}팀${gone ? `, 나간 팀 ${gone}팀` : ''}. 점수는 바뀔 때마다 바로 반영됩니다.${rowsOk ? '' : ' (저장된 기록은 불러오지 못해 접속 중인 태블릿 점수만 보입니다.)'}`
    : '아직 참여한 팀이 없습니다. 학생이 들어오면 바로 나타납니다.';
  const rank = rankOf(all), key = JSON.stringify(all.map((r, i) => [rank[i], r.name, r.score, r.live, r.time, left(r)]));
  if (key === listed) return;
  listed = key;
  refill($('rank'), ...all.map((r, i) => el('li', {}, el('em', { dataset: { rank: String(rank[i]) } }, String(rank[i])), el('span', {}, r.name), el('b', {}, r.score + '점'), el('small', {}, left(r) ? '나감' : r.live ? '탐방 중' : clock(r.time)))));
}
setInterval(() => { people(); if (live) ranking(); }, 5000);

// ---- the buttons
async function signal(change) {
  try { const r = await live.patch('ctl', change); if (!r.ok) throw new Error(String(r.status)); return true; } catch { $('conn').textContent = LOST; return false; }
}
// a new QR is a new room: with pupils in this one, the button asks once more before it leaves them behind
let sure = 0;
const calm = () => { clearTimeout(sure); sure = 0; $('again').hidden = true; $('make').textContent = 'QR 만들기'; };
$('make').onclick = () => {
  const n = live ? present().length : 0;
  if (n && !sure) {
    $('again').textContent = `지금 방에 학생이 ${n}명 있습니다. 늦게 온 학생에게는 지금 QR을 그대로 보여 주면 됩니다. 새 QR을 만들면 새 방이 열리고, 지금 학생들은 옛 방에 남습니다.`;
    $('again').hidden = false; $('make').textContent = '새 방으로 다시 만들기'; sure = setTimeout(calm, 12e3);
    return;
  }
  calm();
  if (live && paused) live.patch('ctl', { pause: false }).catch(() => {});   // nobody stays stopped in a room without a teacher
  const code = roomCode();
  show(classSearch({ modes: pick.g.join(''), regs: areas(), mins: +pick.min[0], extras: EXTRAS.map((e) => e[0]).filter((k) => pick.x.includes(k)), room: code }), code, !!room);
  $('qrbox').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
};
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = '복사했습니다'; } catch { $('link').select(); }
  setTimeout(() => { $('copy').textContent = '주소 복사'; }, 1500);
};
$('big').onclick = () => { $('big').textContent = document.body.classList.toggle('show') ? '설정으로 돌아가기' : '순위표 크게 보기'; scrollTo(0, 0); };
$('pause').onclick = async () => { const want = !paused; if (await signal({ pause: want })) { paused = want; signals(); people(); } };
$('ranks').onclick = async () => { const want = ranksOn() ? '0' : '1'; if (await signal({ gc: String(heard.ctl?.gc || '').split('#')[0] + '#' + want })) { shown = want; signals(); } };
$('gather').onclick = async () => {
  if (!(await signal({ gt: Date.now(), gc: $('area').value + (shown ? '#' + shown : '') }))) return;
  $('gather').textContent = '불렀습니다'; setTimeout(() => { $('gather').textContent = '여기로 모여라'; }, 1500);
};

// the same game again
addEventListener('popstate', () => location.reload());
const [code, kept] = location.hash.slice(1).split('.');
if (/^[A-Z0-9]{4,12}$/.test(code || '') && kept) {
  let link = null, search = '';
  try { search = decodeURIComponent(kept); link = classLink(search); } catch { /* a cut-off address: start anew */ }
  if (link?.room === code) { Object.assign(pick, { r: link.whole ? [] : link.regs.slice(), g: [...link.gs], min: [String(link.mins)], x: link.extras.slice() }); show(search, code); }
}
draw();
