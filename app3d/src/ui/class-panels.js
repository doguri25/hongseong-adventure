// The dialogs of class play (the controller's kinds join, klass, npc, pop and end): 들어가기 (name, explorer, clothes),
// 우리 반 (what to do now, how to play, settings), a villager's hello and one question, the 돌발 퀴즈, and the end (복습
// 퀴즈, result, class ranking, 탐방 일지). Texts from people (names) only ever go in through textContent.
import { el, refill } from './dom.js';
import { createPanelDialog, button } from './help.js';
import { quizParts } from './place-dialog.js';
import { drawPortrait } from './npc.js';
import { CHARACTERS, COLORS } from '../class/wire.js';
import { POINTS, POP_TIME, SHIELD, WAITS } from '../class/engine.js';
import { BOOST } from '../class/surprise.js';
import { clock } from '../class/options.js';
import { ridesLine } from '../class/rides.js';
import { rankOf } from '../net/scores.js';

const spacer = () => el('span', { className: 'spacer' }), P = (...c) => el('p', {}, ...c);
const HOW = {
  m: `정해진 미션을 하나씩 마쳐요. 미션 하나에 ${POINTS.mission}점, 찾아간 장소 하나에 ${POINTS.visit}점이에요.`,
  t: `장소를 찾아가 퀴즈를 맞히면 도장 하나, ${POINTS.stamp}점이에요.`,
  h: `이름을 가린 단서를 읽고 그곳이 어디인지 찾아가요. 보물 하나에 ${POINTS.treasure}점이에요.`,
  z: `퀴즈를 맞히면 깃발을 꽂아 내 땅으로 만들어요. 처음 꽂은 땅은 ${POINTS.flag}점, 친구에게서 뺏은 땅은 ${POINTS.steal}점이에요. 땅을 뺏기면 그 점수도 사라져요. 새로 꽂은 깃발은 ${SHIELD}초 동안 지켜져요. 누가 꽂았는지는 깃발 위의 이름으로 알 수 있어요.`,
};
const EXTRA_HOW = {
  o: '왼쪽 위 「안녕」 「박수」 「여기야!」를 누르면 친구들에게 보여요.', f: `우리 반에서 처음 맞힌 곳에는 내 깃발이 꽂히고 ${POINTS.flag}점을 더 받아요. 친구 깃발이 있는 곳에서 맞히면 깃발을 뺏고 ${POINTS.steal}점을 더 받아요. 새로 꽂은 깃발은 ${SHIELD}초 동안 지켜져요. 누가 꽂았는지는 깃발 위의 이름으로 알 수 있어요.`,
  w: `퀴즈를 틀리면 ${-POINTS.wrong}점이 깎여요. 마을 사람 퀴즈는 ${-POINTS.riddleWrong}점이에요.`,
  c: `둥근 표시 안에 친구와 둘이 서면 큰 상자가 열려요. 둘 다 ${POINTS.chest}점!`, b: '빛기둥이 선 보물 상자에 다가가면 열려요. 빨간 상자는 점수가 크지만 꽝도 있어요.',
  v: `마을 사람에게 인사하면 ${POINTS.greet}점, 퀴즈를 맞히면 ${POINTS.riddle}점이에요.`, p: `길에 놓인 홍성 특산물을 주우면 하나에 ${POINTS.pick}점이에요.`,
  g: '우리 반이 함께 모은 도장으로 반 전체 목표를 채워요.', t: '같은 종류의 장소를 많이 찾으면 이름 위에 칭호가 붙어요.', e: `10분에 한 번쯤 돌발 미션이 나와요. 「○○로 오면」 미션은 노란 빛기둥이 선 곳에 시간 안에 도착하면 ${POINTS.rush}점을 받고, 1분 30초 동안 얻는 점수가 ${BOOST}배가 돼요.`,
  q: `10분에 한 번쯤 다녀온 곳의 문제가 갑자기 나와요. 맞히면 ${POINTS.pop}점이고 틀려도 깎이지 않아요.`, d: '마지막 1분에는 점수가 두 배예요.', r: `끝나면 다녀온 곳 문제를 세 개 더 풀어요. 맞히면 ${POINTS.review}점씩이에요.`,
};
const HELLO = ['안녕! 만나서 반가워.', '어서 와! 오늘은 어디를 다녀왔니?', '안녕! 우리 마을에 온 걸 환영해.'];

export function createClassPanels(doc, ctx) {
  const { E, link, ctl, root, returnFocus, onClose } = ctx, st = E.st;
  const panel = (id, opts) => createPanelDialog(doc, { id, root, returnFocus, onClose, ...opts });
  const nums = (list) => el('div', { className: 'cls-nums' }, list.map(([k, v]) => el('div', { className: 'num' }, el('b', {}, String(v)), el('small', {}, k))));
  const resume = (id) => button('계속 탐방하기', { id, primary: true, onClick: () => ctl.close() });

  // ---- 들어가기
  function createJoin() {
    const d = panel('join', { fixed: true });
    let kind = 0, color = 0;
    const name = el('input', { type: 'text', id: 'join-name', maxLength: 6, autocomplete: 'off', placeholder: '모둠 이름이나 별명 (6자까지)', 'aria-label': '모둠 이름이나 별명', enterKeyHint: 'go' });
    const pics = CHARACTERS.map(([id, label], i) => el('button', { type: 'button', className: 'card char', dataset: { kind: String(i) }, 'aria-pressed': 'false', onclick: () => { kind = i; draw(); } }, el('canvas', { width: 256, height: 256, 'aria-hidden': 'true' }), el('b', {}, label)));
    const dots = COLORS.map(([hex, label], i) => el('button', { type: 'button', className: 'cls-color', dataset: { color: String(i) }, 'aria-pressed': 'false', 'aria-label': label, title: label, style: { '--c': '' }, onclick: () => { color = i; draw(); } }, i ? '' : '원래'));
    dots.forEach((b, i) => { if (COLORS[i][0] !== null) b.style.setProperty('--c', '#' + COLORS[i][0].toString(16).padStart(6, '0')); });
    const go = button('이름을 적어 주세요', { id: 'join-go', primary: true, onClick: enter }), who = el('p', { className: 'note', id: 'join-who', role: 'status' });
    d.tag.textContent = link.title; d.title.textContent = '우리 반 탐험대 들어가기'; d.blurb.textContent = `${link.area} · ${link.mins}분`;
    const k = ctx.kept, back = k && el('div', { className: 'cls-back' },   // this device has a game of this room: whose turn is it?
      el('span', {}, el('b', {}, k.name), k.left ? ` 탐험이 남아 있어요. 남은 시간 ${clock(Math.ceil(k.left))}` : ` 탐험은 끝났어요.${k.score === null ? '' : ` ${k.score}점`}`),
      button(k.left ? '이어서 하기' : '결과 보기', { id: 'join-back', primary: true, onClick: () => { back.querySelector('button').disabled = true; k.go(); } }));
    d.body.append(...(back ? [back] : []), P(`${back ? '다른 사람 차례라면 새로 들어와요. ' : ''}진짜 이름 대신 모둠 이름이나 별명을 적고, 캐릭터를 골라요.`), name,
      el('div', { className: 'cls-chars', role: 'group', 'aria-label': '캐릭터 고르기' }, pics), el('div', { className: 'cls-colors', role: 'group', 'aria-label': '옷 색 고르기' }, dots), who);
    d.footer.append(spacer(), go);
    const clean = () => name.value.replace(/\s+/g, ' ').trim().slice(0, 6);
    name.addEventListener('input', () => { const ok = !!clean(); go.disabled = !ok; go.textContent = ok ? '게임 시작' : '이름을 적어 주세요'; });
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && clean()) { e.preventDefault(); enter(); } });
    function enter() { const n = clean(); if (!n) { name.focus(); return; } name.blur(); go.disabled = true; ctx.onStart(n, kind * 10 + color); }
    function draw() {
      pics.forEach((b, i) => { b.setAttribute('aria-pressed', String(i === kind)); const c = b.querySelector('canvas'); c.getContext('2d').clearRect(0, 0, 256, 256); ctx.thumbs()?.paint(c, { kind: 'character', id: CHARACTERS[i][0], outfit: COLORS[color][0] ?? undefined }); });
      dots.forEach((b, i) => b.setAttribute('aria-pressed', String(i === color)));
    }
    return {
      open() { kind = Math.floor(Math.random() * 3); color = Math.floor(Math.random() * COLORS.length); go.disabled = true; draw(); d.show(back?.querySelector('button') || (matchMedia('(pointer: fine)').matches ? name : pics[kind])); },
      hide: () => d.hide(), get isOpen() { return d.isOpen; },
      refresh() { const n = ctx.crowd(); who.textContent = n ? `지금 친구 ${n}명이 들어와 있어요.` : ''; },
    };
  }

  // ---- 우리 반
  const TABS = [['now', '지금 할 일'], ['how', '놀이 방법'], ['settings', '설정']];
  function createKlass() {
    const d = panel('klass'), tabs = TABS.map(([k, label]) => el('button', { type: 'button', role: 'tab', id: 'klass-tab-' + k, 'aria-controls': 'klass-body', 'aria-selected': 'false', tabIndex: -1, onclick: () => select(k) }, label));
    const row = el('div', { className: 'tabs', role: 'tablist', 'aria-label': '우리 반' }, tabs);
    row.addEventListener('keydown', (e) => { const i = TABS.findIndex(([k]) => k === tab), to = { ArrowRight: (i + 1) % 3, ArrowLeft: (i + 2) % 3 }[e.key]; if (to === undefined) return; e.preventDefault(); select(TABS[to][0]); tabs[to].focus({ preventScroll: true }); });
    d.body.before(row); d.body.setAttribute('role', 'tabpanel');
    let tab = 'now', key = '';
    const head = (t) => el('h3', { className: 'cls-h' }, t);

    const special = () => (st.over ? [] : [E.boostLeft() && `도착 보상! 지금 얻는 점수가 ${BOOST}배예요.`, E.surprise() && `돌발 미션! ${E.surprise().text}`, E.lastMinute() && '마지막 1분! 얻는 점수가 두 배예요.'].filter(Boolean));
    function now() {
      const out = [nums([['점수', st.over ? st.final ?? E.score() : E.score()], ...(st.over ? st.parts : E.parts())])], c = E.clue();
      for (const t of special()) out.push(el('p', { className: 'cls-twice' }, t));
      if (!st.over && E.flags.H) out.push(head(c ? `보물 단서 ${c.n} / ${c.of}` : '보물 단서'), el('div', { className: 'speech' }, c ? c.text : '남은 단서가 없어요.', c?.hint ? el('small', {}, '힌트: ' + c.hint) : null),
        c && !c.hint ? el('div', { className: 'links' }, button(`힌트 보기 (${POINTS.hint}점)`, { id: 'klass-hint', onClick: () => { ctx.onHint(); refresh(true); } })) : null);
      if (E.flags.M) out.push(head('미션'), el('ul', { className: 'cls-list' }, E.missions.map((m) => { const done = E.done(m); return el('li', { className: done ? 'done' : '' }, el('span', {}, m.text), el('b', {}, done ? '완료' : `${E.progress(m)} / ${m.need}`)); })));
      if (E.flags.Z || E.flags.F) { const top = E.landTop(); out.push(head(E.flags.Z ? '땅이 많은 사람' : '깃발이 많은 사람'), top.length ? el('ol', { className: 'cls-list' }, top.map((o, i) => el('li', {}, el('span', {}, `${i + 1}등 ${o.name}`), el('b', {}, `${o.n}개`)))) : P('아직 깃발이 꽂힌 곳이 없어요.')); }
      if (E.flags.T && !E.flags.M && !E.flags.H) out.push(head('할 일'), P('지도의 표지를 찾아가 이야기를 읽고 퀴즈를 맞혀요. 도장을 많이 모을수록 점수가 올라가요.'));
      if (E.goal) { const bar = el('span', { className: 'gauge', 'aria-hidden': 'true' }, el('i')); bar.firstChild.style.setProperty('--v', Math.min(100, (E.goal.total / E.goal.target) * 100) + '%'); out.push(head('반 전체 목표'), P(`우리 반 도장 ${E.goal.total} / ${E.goal.target}`, E.goal.total >= E.goal.target ? ' · 목표를 채웠어요!' : ''), bar); }
      return out.filter(Boolean);
    }
    const how = () => [...[...'mhtz'].filter((m) => link.has(m)).map((m) => P(HOW[m])), P(`이야기를 끝까지 읽으면 퀴즈가 나와요. 틀리면 ${WAITS[0]}초를 기다렸다가 다시 풀 수 있고, 같은 곳에서 또 틀리면 기다리는 시간이 길어져요.`), el('ul', { className: 'cls-dots' }, link.extras.filter((k) => EXTRA_HOW[k] && !(('oc'.includes(k)) && !link.on('n'))).map((k) => el('li', {}, EXTRA_HOW[k]))),
      P('장소 앞을 지나가면 「탐방」 단추가 밝아져요. 누르면 멈춰서 이야기가 열리고, 누르지 않으면 그냥 지나가요.'),
      P('화면 왼쪽을 누른 채 끌면 움직이고, 오른쪽을 끌면 둘러봐요. 땅이나 표지를 누르면 그곳으로 가요. 비행기는 스틱을 민 쪽으로 돌고, 「내리기」를 누르면 땅에 내려요.'),
      P(`처음에는 걸어서 다녀요. 시간이 지나면 오른쪽 아래 「탈것」이 하나씩 열려요: ${ridesLine(link.mins)}.`)];
    function settings() {
      const v = ctx.settings();
      const seg = (k, label, options) => el('div', { className: 'opt-row' }, el('span', { className: 'opt-name', id: 'copt-' + k }, label), el('div', { className: 'seg', role: 'group', 'aria-labelledby': 'copt-' + k, dataset: { cset: k } }, options.map(([value, text]) => el('button', {
        type: 'button', dataset: { value }, 'aria-pressed': String(v[k] === value), onclick: () => { ctx.setting(k, value); refresh(true); d.body.querySelector(`[data-cset="${k}"] [data-value="${value}"]`)?.focus({ preventScroll: true }); } }, text))));
      return [el('div', { className: 'help-sec' }, seg('sound', '효과음', [['on', '켜기'], ['off', '끄기']]), seg('music', '배경음', [['off', '끄기'], ['on', '켜기']]), seg('camera', '카메라', [['tilt', '비스듬히'], ['follow', '뒤따라'], ['first', '1인칭']]),
        seg('time', '시간', [['day', '낮'], ['dusk', '노을'], ['night', '밤']]), seg('quality', '화질', [['auto', '자동'], ['high', '높음'], ['medium', '중간'], ['low', '낮음']]), seg('motion', '움직임 효과', [['on', '켜기'], ['off', '줄이기']])),
        head('지도 자료'), P(doc.getElementById('credit-list')?.textContent || '')];
    }
    function refresh(force = false) {
      if (!d.isOpen) return;
      d.blurb.textContent = st.over ? '활동이 끝났어요' : `남은 시간 ${clock(Math.ceil(st.left))} · ${link.area}`;
      const k = tab === 'now' ? JSON.stringify([E.score(), special(), E.parts(), E.clue(), E.missions.map((m) => E.progress(m)), E.landTop(), E.goal, st.over]) : tab;
      if (!force && k === key) return;
      key = k;
      const on = doc.activeElement, id = d.body.contains(on) ? on.id : '';
      refill(d.body, ...(tab === 'now' ? now() : tab === 'how' ? how() : settings()));
      if (id) doc.getElementById(id)?.focus({ preventScroll: true });
    }
    function select(k) { tab = k; tabs.forEach((b, i) => { const on = TABS[i][0] === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }); d.body.setAttribute('aria-labelledby', 'klass-tab-' + k); refresh(true); d.body.scrollTop = 0; }
    return {
      open({ tab: t = 'now' } = {}) {
        d.tag.textContent = link.title; d.title.textContent = st.name || '우리 반';
        refill(d.footer, button('전체 지도', { id: 'klass-map', onClick: () => ctl.open('map') }), ...(st.over ? [button('결과 보기', { id: 'klass-end', onClick: () => ctl.open('end') })] : []), spacer(), resume('klass-done'));
        d.show(doc.getElementById('klass-done')); select(TABS.some(([k]) => k === t) ? t : 'now');
      },
      hide: () => d.hide(), refresh, get isOpen() { return d.isOpen; },
    };
  }

  // ---- 마을 사람
  function createVillager() {
    const d = panel('npc'), pic = el('canvas', { className: 'npc-portrait', width: 240, height: 250, role: 'img' });
    const text = el('div', { className: 'npc-text' });
    d.body.append(el('div', { className: 'npc-talk' }, pic, text));
    let npc = null, question = null;
    function talk() {
      const gain = link.on('v') ? E.greet(npc.id) : 0, wait = link.on('v') ? E.riddleWait(npc.id) : 0, q = question = link.on('v') ? E.riddleFor(npc.id) : null, story = [npc.history, npc.story].filter(Boolean).join(' ').trim();
      refill(text, el('h3', {}, HELLO[npc.id.length % HELLO.length]), ...(gain ? [el('p', {}, el('span', { className: 'badge ok' }, `인사 +${gain}점`))] : []), el('p', { className: 'npc-speech', id: 'npc-speech' }, story), ...(wait ? [P(`${wait}초 뒤에 다시 오면 다른 문제를 낼게.`)] : []), el('p', { className: 'note' }, '게임 속 가상의 길잡이예요.'));
      refill(d.footer, spacer(), ...(q ? [button('나중에', { onClick: () => ctl.close() }), button(`퀴즈 풀기 (+${POINTS.riddle * E.times('folk')}점)`, { id: 'npc-quiz', primary: true, onClick: () => ask(q) })] : [resume('npc-done')]));
      if (gain) ctx.sound.play('coin');
    }
    function ask(q) {
      const feedback = el('p', { className: 'feedback', role: 'status', hidden: true });
      refill(text, el('div', { className: 'quiz' }, ...quizParts(el, q, (right) => {
        const gain = E.riddleAnswer(npc.id, right);
        ctx.sound.play(right ? 'correct' : 'retry');
        feedback.hidden = false; feedback.dataset.tone = right ? 'ok' : 'no'; feedback.textContent = `${right ? `정답이야!${gain ? ` +${gain}점` : ''}` : `아쉬워.${gain ? ` ${gain}점.` : ''}`} ${q.why}${right || !st.on ? '' : ` ${WAITS[0]}초 뒤에 오면 다른 문제를 낼게.`}`;
        refill(d.footer, spacer(), resume('npc-done')); doc.getElementById('npc-done').focus({ preventScroll: true }); feedback.scrollIntoView?.({ block: 'nearest' });
      }, 'npc-question'), feedback));
      refill(d.footer, spacer()); text.querySelector('.options button')?.focus({ preventScroll: true });
    }
    return {
      open({ npc: who } = {}) { if (!who) return; npc = who; d.tag.textContent = npc.area || '홍성군'; d.title.textContent = npc.name; d.blurb.textContent = '마을 사람과 이야기해요'; pic.setAttribute('aria-label', `${npc.name} 캐릭터`); drawPortrait(pic, ctx.frame(npc)); talk(); d.body.scrollTop = 0; d.show(doc.getElementById('npc-quiz') || doc.getElementById('npc-done')); },
      hide: () => d.hide(), refreshVoice() {}, get isOpen() { return d.isOpen; }, get npc() { return npc; }, get question() { return question; },
    };
  }

  // ---- 돌발 퀴즈: 20 seconds
  function createPop() {
    const d = panel('pop', { fixed: true }), bar = el('span', { className: 'gauge cls-time', 'aria-hidden': 'true' }, el('i')), box = el('div', { className: 'quiz' }), feedback = el('p', { className: 'feedback', role: 'status', hidden: true });
    d.tag.textContent = '돌발 퀴즈'; d.title.textContent = '다녀온 곳을 떠올려 봐요'; d.body.append(bar, box, feedback);
    let left = 0, q = null, open = false;
    function done(right, late = false) {
      open = false;
      const gain = E.popAnswer(right);
      ctx.sound.play(right ? 'correct' : 'retry');
      feedback.hidden = false; feedback.dataset.tone = right ? 'ok' : 'no'; feedback.textContent = `${right ? `정답이에요! +${gain}점` : late ? '시간이 다 됐어요.' : '아쉬워요.'} ${q.why}`;
      refill(d.footer, spacer(), resume('pop-done')); doc.getElementById('pop-done').focus({ preventScroll: true }); d.fixed = false; feedback.scrollIntoView?.({ block: 'nearest' });
    }
    return {
      open({ question }) { q = question; left = POP_TIME; open = true; d.fixed = true; feedback.hidden = true; d.blurb.textContent = `맞히면 ${POINTS.pop * E.times('pop')}점, 틀려도 깎이지 않아요`; refill(box, ...quizParts(el, q, (right) => { if (open) done(right); }, 'pop-question')); refill(d.footer, spacer()); d.body.scrollTop = 0; d.show(box.querySelector('.options button')); bar.firstChild.style.setProperty('--v', '100%'); },
      hide() { open = false; d.hide(); }, get isOpen() { return d.isOpen; },
      /** dt s have passed (not while the class is stopped). */
      step(dt) { if (!open) return; left -= dt; bar.firstChild.style.setProperty('--v', Math.max(0, (left / POP_TIME) * 100) + '%'); if (left <= 0) { for (const b of box.querySelectorAll('.options button')) { b.disabled = true; } [...box.querySelectorAll('.options button')].forEach((b, i) => { if (q.options[i].ok) b.classList.add('correct'); }); done(false, true); } },
    };
  }

  // ---- the end
  function createEnd() {
    const d = panel('end', { fixed: true });
    let view = 'result', quiz = null, rows = null, rowsOk = true, loading = false;
    function start() {
      if (st.final === null && st.reviewed) E.close(...st.reviewed);   // opened again in the middle of the review: what was answered counts
      const qs = st.final === null ? E.reviewQuestions() : [];
      if (qs.length) { quiz = { qs, i: 0, ok: 0 }; review(); } else result();
    }
    function review() {
      const { qs, i } = quiz, q = qs[i], feedback = el('p', { className: 'feedback', role: 'status', hidden: true });
      view = 'review'; d.fixed = true; d.tag.textContent = '복습 퀴즈'; d.title.textContent = st.why === 'all' ? '모두 마쳤어요!' : '시간이 끝났어요'; d.blurb.textContent = `다녀온 곳 ${qs.length}문제 가운데 ${i + 1}번째 · 맞히면 ${POINTS.review}점`;
      refill(d.body, el('div', { className: 'quiz' }, ...quizParts(el, q, (right) => {
        if (right) quiz.ok++;
        E.reviewed(quiz.ok, qs.length);
        ctx.sound.play(right ? 'correct' : 'retry');
        feedback.hidden = false; feedback.dataset.tone = right ? 'ok' : 'no'; feedback.textContent = `${right ? '정답이에요!' : '아쉬워요.'} ${q.why}`;
        const more = i + 1 < qs.length;
        refill(d.footer, spacer(), button(more ? '다음 문제 →' : '결과 보기 →', { id: 'end-next', primary: true, onClick: () => { quiz.i++; if (more) review(); else { E.close(quiz.ok, qs.length); quiz = null; result(); } } }));
        doc.getElementById('end-next').focus({ preventScroll: true }); feedback.scrollIntoView?.({ block: 'nearest' });
      }, 'end-question'), feedback));
      refill(d.footer, spacer()); d.body.scrollTop = 0; d.body.querySelector('.options button')?.focus({ preventScroll: true });
    }
    function result() {
      if (st.final === null) E.close();
      view = 'result'; d.fixed = false; ctx.upload();
      d.tag.textContent = `${link.title} · ${link.area}`; d.title.textContent = st.why === 'all' ? '모두 마쳤어요!' : '시간이 끝났어요'; d.blurb.textContent = st.name;
      draw(); board();
      doc.getElementById('end-free')?.focus({ preventScroll: true });
    }
    function draw() {
      if (view !== 'result') return;
      const up = ctx.uploaded(), extra = E.extrasLine(), again = button('다시 올리기', { id: 'end-again', onClick: () => { ctx.upload(true); draw(); } });
      refill(d.body, nums([['점수', st.final], ['걸린 시간', clock(st.time)], ...st.parts, ...(st.review ? [['복습 퀴즈', st.review]] : [])]), extra ? P(extra) : '',
        ...(up === 'fail' ? [P('기록을 올리지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요. 점수는 이 화면에 그대로 남아 있어요.'), el('div', { className: 'links' }, again)] : up === 'sending' ? [P('기록을 올리는 중이에요…')] : []),
        el('h3', { className: 'cls-h' }, '우리 반 순위'), ranking());
      refill(d.footer, button('탐방 일지', { id: 'end-journal', onClick: journal }), button('순위 새로 고침', { id: 'end-reload', onClick: board }), spacer(), button('자유롭게 더 둘러보기', { id: 'end-free', primary: true, onClick: () => ctl.close() }));
    }
    function ranking() {
      if (!rows) return P(rowsOk ? '순위를 불러오는 중이에요…' : '순위를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
      if (!rows.length) return P('아직 올라온 기록이 없어요.');
      const rk = rankOf(rows), mine = rows.findIndex((r) => r.id === ctx.myRow);
      return el('div', {}, mine >= 0 ? P(`우리 반 ${rows.length}팀 가운데 ${rk[mine]}등이에요.`) : '', el('ol', { className: 'cls-rank' }, rows.map((r, i) => (i >= 30 && i !== mine ? null : el('li', { className: r.id === ctx.myRow ? 'me' : '' }, el('em', {}, String(rk[i])), el('span', {}, r.name), el('b', {}, `${r.score}점`), el('small', {}, r.live ? '탐방 중' : clock(r.time))))).filter(Boolean)));
    }
    async function board() {
      if (loading) return;
      loading = true;
      try { rows = await ctx.board(); rowsOk = true; } catch { rowsOk = false; if (!rows?.length) rows = null; }
      loading = false; redraw();
    }
    function redraw() { if (!d.isOpen || view !== 'result') return; const id = doc.activeElement?.id, top = d.body.scrollTop; draw(); d.body.scrollTop = top; if (id) doc.getElementById(id)?.focus({ preventScroll: true }); }
    function journal() {
      view = 'journal'; const list = E.journal();
      d.tag.textContent = '탐방 일지'; d.title.textContent = `${st.name}의 탐방 일지`; d.blurb.textContent = `${link.area} · 다녀온 곳 ${list.length}곳`;
      refill(d.body, list.length ? el('ul', { className: 'cls-journal' }, list.map((p) => el('li', {}, el('small', {}, `${p.area} · ${p.group}`), el('b', {}, p.name), el('span', {}, p.text)))) : P('아직 도장을 받은 곳이 없어요.'));
      refill(d.footer, spacer(), button('결과로 돌아가기', { id: 'end-back', primary: true, onClick: result })); d.body.scrollTop = 0; doc.getElementById('end-back').focus({ preventScroll: true });
    }
    return { open() { d.show(); if (quiz) review(); else start(); }, hide: () => d.hide(), redraw, board, get isOpen() { return d.isOpen; }, get view() { return view; } };
  }

  return { join: createJoin(), klass: createKlass(), npc: createVillager(), pop: createPop(), end: createEnd() };
}
