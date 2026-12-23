// The place dialog (pokju #qbox look): the place's picture with the 2D kind label (실제 사진 / 실제 지형 자료 / 이해를 돕는
// 삽화) and caption beside the story pages (길잡이 · 다정 선생님, page n / m, ← 이전 / 다음 이야기 → / 발견 퀴즈 →,
// ▷ 설명 읽기, 사진·자료 출처 or 학교 사진·자료 -> ui/sources.js), then the discovery quiz (three big answer buttons; a wrong
// answer's hint, the right one's explanation), then the reward (this visit's coins: discovery + quiz + mission bonus,
// and points), 발견 수첩 보기 / 계속 탐방하기. The panel carries data-view = story | sources | quiz | reward.
// It is modal (ui/dom.js openModal: the rest of #app inert, focus in, Escape, focus back on the canvas on close) and is
// the controller's 'place' dialog: every way out goes through ctx.onClose -> ctl.close(), which opens the next queued
// arrival. Rewards use the game's own rules unchanged: discover / answer / quizCoins (app2d/core.js) and
// recordQuestVisit (app2d/quests.js); a visit finds the place when it is physical or the place is story-only (P19, the
// 2D visit). Pages, questions and options are HTML from the game's content (trusted repository content); every other
// text goes in through textContent. Copy is the 2D game's (app2d/game.js renderPlace, renderQuiz, renderReward).
import { el as h, openModal, closeModal, refill } from './dom.js';
import { renderSources } from './sources.js';
import { discover, answer, quizCoins } from '#game/core.js';
import { recordQuestVisit } from '#game/quests.js';
import { PLACES } from '#game/content.js';
import { symbolFor } from '#game/place-icons.js';


// every picture a place uses (PLACES[].image), bundled by Vite (P7); place-dialog.test.js checks none is missing
const IMAGES = {
  'assets/chungnam-library.webp': new URL('#game/assets/chungnam-library.webp', import.meta.url).href,
  'assets/hongye-park.webp': new URL('#game/assets/hongye-park.webp', import.meta.url).href,
  'assets/chungnam-office.webp': new URL('#game/assets/chungnam-office.webp', import.meta.url).href,
  'assets/council-story.webp': new URL('#game/assets/council-story.webp', import.meta.url).href,
  'assets/cinema-story.webp': new URL('#game/assets/cinema-story.webp', import.meta.url).href,
  'assets/hongju-joyangmun.webp': new URL('#game/assets/hongju-joyangmun.webp', import.meta.url).href,
  'assets/yongbongsan.webp': new URL('#game/assets/yongbongsan.webp', import.meta.url).href,
  'assets/gyeolseong-song.webp': new URL('#game/assets/gyeolseong-song.webp', import.meta.url).href,
  'assets/map-view-naepo.webp': new URL('#game/assets/map-view-naepo.webp', import.meta.url).href,
  'assets/map-view-namdang.webp': new URL('#game/assets/map-view-namdang.webp', import.meta.url).href,
  'assets/grocery-shop.webp': new URL('#game/assets/grocery-shop.webp', import.meta.url).href,
  'assets/household-shop.webp': new URL('#game/assets/household-shop.webp', import.meta.url).href,
  'assets/burger-shop.webp': new URL('#game/assets/burger-shop.webp', import.meta.url).href,
  'assets/bakery-shop.webp': new URL('#game/assets/bakery-shop.webp', import.meta.url).href,
  'assets/school-illustration.webp': new URL('#game/assets/school-illustration.webp', import.meta.url).href,
  'assets/bank-illustration.webp': new URL('#game/assets/bank-illustration.webp', import.meta.url).href,
  'assets/community-office-illustration.webp': new URL('#game/assets/community-office-illustration.webp', import.meta.url).href,
  'assets/post-office-illustration.webp': new URL('#game/assets/post-office-illustration.webp', import.meta.url).href,
  'assets/kim-jwajin-birthplace.webp': new URL('#game/assets/kim-jwajin-birthplace.webp', import.meta.url).href,
  'assets/museum-generic-illustration.webp': new URL('#game/assets/museum-generic-illustration.webp', import.meta.url).href,
  'assets/hongju-uisachong.webp': new URL('#game/assets/hongju-uisachong.webp', import.meta.url).href,
  'assets/market-generic-illustration.webp': new URL('#game/assets/market-generic-illustration.webp', import.meta.url).href,
  'assets/festival-generic-illustration.webp': new URL('#game/assets/festival-generic-illustration.webp', import.meta.url).href,
  'assets/specialty-generic-illustration.webp': new URL('#game/assets/specialty-generic-illustration.webp', import.meta.url).href,
  'assets/forest-generic-illustration.webp': new URL('#game/assets/forest-generic-illustration.webp', import.meta.url).href,
  'assets/cafe-generic-illustration.webp': new URL('#game/assets/cafe-generic-illustration.webp', import.meta.url).href,
  'assets/transit-story.png': new URL('../assets/transit-story.webp', import.meta.url).href,
  'assets/swimming-story.png': new URL('../assets/swimming-story.webp', import.meta.url).href,
  'assets/playground-story.png': new URL('../assets/playground-story.webp', import.meta.url).href,
};
const GUIDE = new URL('#game/assets/guide.webp', import.meta.url).href;   // 길잡이 다정 선생님 (2D teacher-stage)
const QUIET_SOUND = { play() {} }, QUIET_NARRATOR = { speak() {}, cancel() {} };
const SVG = 'http://www.w3.org/2000/svg';

/** The bundled URL of a place's picture, or null for a file the table does not know. */
export const heroImage = (p) => IMAGES[p.image] || null;
/** The 2D hero label: a real photo, real terrain data drawn as a map, or an illustration. */
export const kindLabel = (p) => (p.photo ? '실제 사진' : p.mediaType === 'map' ? '실제 지형 자료' : '이해를 돕는 삽화');
const kindKey = (p) => (p.photo ? 'photo' : p.mediaType === 'map' ? 'map' : 'art');

/** What this visit earned in all (2D renderReward): discover() + the mission bonus + answer(), as {coins, xp}. */
export function visitTotals(reward, mission, result) {
  return { coins: (reward?.coins || 0) + (result?.coins || 0) + (mission?.bonus || 0), xp: (reward?.xp || 0) + (result?.xp || 0) };
}

/** The line under the story (2D reward-label): a mission first, then a new discovery; else found, or not yet. */
export function rewardLine(state, place, view) {
  const { reward, mission } = view;
  if (mission) return mission.bonus ? `직행 미션 성공! +${mission.bonus}금화` : '탐방 미션 완료!';
  if (reward) return `새로운 발견! +${reward.coins}금화`;
  if (state.discovered.includes(place.id)) return '발견 수첩에 기록된 장소';
  return '직접 찾아가면 발견 수첩에 기록되고 퀴즈를 풀 수 있어요';
}

/**
 * latecomer(scrim) -> wait(ms): an open dialog stays out of sight, and out of reach of taps (theme.css .waiting) and keys, for
 * `ms`; 0: it is there at once.
 */
export function latecomer(scrim) {
  let timer = 0, waiting = false;
  const set = (v) => { waiting = v; scrim.classList.toggle('waiting', v); };
  // on the document: a tap meanwhile may take the focus out of the dialog
  for (const type of ['keydown', 'keyup']) scrim.ownerDocument.addEventListener(type, (e) => { if (waiting) e.preventDefault(); }, true);
  return (ms) => { clearTimeout(timer); set(ms > 0); if (ms > 0) timer = setTimeout(set, ms, false); };
}

/**
 * A question of class play: [the kicker, the question, its answers as big buttons]. q: class/engine.js asQuestion; one
 * press answers: every button is off, the right one is marked (and the wrong one pressed; a question with a hint comes
 * again, so then the right one stays hidden), then answered(right). h:
 * dom.js el; id: the question's own id on the page.
 */
export function quizParts(h, q, answered, id = 'quiz-question') {
  const put = (node, html) => { if (q.html) node.innerHTML = html; else node.textContent = html; return node; };   // html: trusted repository content
  const options = h('div', { className: 'options', role: 'group', 'aria-labelledby': id }, q.options.map((o, i) => h('button', {
    type: 'button', dataset: { answer: String(i) }, onclick: (e) => {
      if (options.dataset.done) return;
      options.dataset.done = '1';
      if (!o.ok) e.currentTarget.classList.add('wrong');
      [...options.children].forEach((b, k) => { b.disabled = true; if (q.options[k].ok && (o.ok || !q.hint)) b.classList.add('correct'); });
      answered(!!o.ok);
    } }, h('b', { 'aria-hidden': 'true' }, String(i + 1)), put(h('span', {}), o.text))));
  return [h('span', { className: 'q-kick' }, q.tag), put(h('h3', { className: 'q-text', id }), q.text), options];
}

/**
 * createPlaceDialog(doc, ctx) -> {open(place, {physical, after}) -> {reward, mission}, hide(), close(), refreshVoice(), isOpen,
 * place}. open shows the story (or the quiz for a place without pages) and returns what the visit earned for the
 * arrival notice; after: open now, but shown only that many ms later (an arrival's sparkle and cheer come first); hide() is the controller's hideDialog (idempotent, no onClose); close() is the player's way out
 * (×, Escape, a tap beside the panel, 나중에 풀기, 계속 탐방하기): hide, then ctx.onClose. refreshVoice() updates the
 * read-aloud button from narrator.speaking (for the Narrator's own change callback). ctx:
 *   root, returnFocus   #app (its other children go inert) and the canvas (focus on close)
 *   getState()          the shared save state
 *   onChange()          a reward or a solved quiz changed the state: refresh the HUD and save
 *   onAnswer(result)    after each quiz answer (the big notice and the green / red flash)
 *   onGo(place)         여기로 가기 on a place not found yet: head there (ctl.goTo, which plays the move sound)
 *   onJournal()         발견 수첩 보기 (ctl.open('menu', {tab: 'journal'}), P16)
 *   onClose()           the dialog asks to close (ctl.close)
 *   sound               {play(kind)}: click (pages and views), retry, correct, coin (P21; ctl.sound)
 *   narrator            {speak(text), cancel(), speaking?, label?} (P21; ctl.narrator)
 *   game                class play's rules for a place (class/play.js), in place of the discoveries and rewards:
 *                       {offer(place) -> {ok, text, button}, owner(place) -> whose flag stands there, {name, mine, color} | null, read(place) -> was its story read before, quiz(place) ->
 *                       {tag, text, options: [{text, ok}], why, hint, html}, answer(place, right) -> {gain, lines, wait}}
 */
export function createPlaceDialog(doc, ctx = {}) {
  const { getState, onChange, onAnswer, onGo, onJournal, onClose, game = null } = ctx;
  const sound = ctx.sound || QUIET_SOUND, narrator = ctx.narrator || QUIET_NARRATOR;
  const $ = (id) => doc.getElementById(id);
  const scrim = $('place-dialog'), panel = $('place-panel'), body = $('place-body'), footer = $('place-footer');
  const img = $('place-img'), win = doc.defaultView || globalThis;
  const canSpeak = 'speechSynthesis' in win;
  const flagBy = game?.owner ? h('span', { className: 'tag flag-by', id: 'place-flag', hidden: true }, h('i', { 'aria-hidden': 'true' }), h('span')) : null;
  if (flagBy) $('place-tag').after(flagBy);
  function planter(p) {   // class play: who planted the flag here
    const o = flagBy && game.owner(p); if (!flagBy) return;
    const text = o ? (o.mine ? '내 깃발이 꽂혀 있어요' : `${o.name} 님 깃발`) : '';
    if (flagBy.lastChild.textContent !== text) flagBy.lastChild.textContent = text;
    flagBy.hidden = !o; if (o) flagBy.style.setProperty('--flag', o.color);
  }
  const view = { open: false, place: null, page: 0, physical: false, reward: null, mission: null, result: null };

  const click = () => sound.play('click');
  const hush = () => narrator.cancel?.();
  const focus = (node) => { try { node?.focus({ preventScroll: true }); } catch { /* gone */ } };
  const spacer = () => h('span', { className: 'spacer' });
  const button = (label, { id, primary = false, tool = false, disabled = false, onClick }) => h('button', { type: 'button', className: 'btn' + (primary ? ' primary' : '') + (tool ? ' tool' : ''), id, disabled, onclick: onClick }, label);
  function show(name, ...parts) {
    panel.dataset.view = name;
    refill(footer, ...parts.filter(Boolean));
    body.scrollTop = 0;
  }

  // the picture, its label and caption, the tag (the 2D symbol and area · kind of place), the name and line
  function header(p) {
    const s = symbolFor(p), icon = doc.createElementNS(SVG, 'svg'), path = doc.createElementNS(SVG, 'path');
    icon.setAttribute('viewBox', '0 0 24 24'); icon.setAttribute('aria-hidden', 'true'); path.setAttribute('d', s.path); icon.append(path);
    const tag = $('place-tag');
    refill(tag, h('span', { className: 'sym' }, icon), `${p.area} · ${s.label}`);
    tag.style.setProperty('--symbol-color', s.color); planter(p);
    $('place-name').textContent = p.name;
    $('place-blurb').textContent = p.blurb || '';
    const url = heroImage(p);
    if (url) img.src = url; else img.removeAttribute('src');
    img.alt = p.caption || '';
    const kind = $('place-kind');
    kind.textContent = kindLabel(p); kind.dataset.kind = kindKey(p);
    $('place-caption').textContent = p.caption || '';
  }

  // ---- story: one page at a time
  function renderStory() {
    const p = view.place, n = p.pages.length, last = view.page >= n - 1;
    const speech = h('div', { className: 'speech', tabIndex: 0, role: 'region', 'aria-label': '장소 설명' });
    speech.innerHTML = p.pages[view.page];   // trusted repository content (app2d/content.js)
    refill(body,
      h('div', { className: 'meta' }, h('img', { className: 'guide', src: GUIDE, alt: '', decoding: 'async' }), h('span', { className: 'speaker' }, '길잡이 · 다정 선생님'), h('span', { className: 'page-num' }, `${view.page + 1} / ${n}`)),
      speech,
      h('p', { className: 'reward', id: 'place-reward' }, game ? gameLine(p) : rewardLine(getState(), p, view)));
    show('story',   // the tools under the page, then ← 이전 and the next step at the foot
      canSpeak ? button('▷ 설명 읽기', { id: 'read-aloud', tool: true, onClick: () => read(speech) }) : null,
      canSpeak && typeof narrator.label === 'string' ? h('span', { className: 'voice-status', id: 'voice-status' }, voiceLabel()) : null,
      button(p.schoolStory ? '학교 사진·자료' : '사진·자료 출처', { id: 'place-sources', tool: true, onClick: sources }),
      h('span', { className: 'break' }),
      button('← 이전', { id: 'previous-story', disabled: view.page === 0, onClick: () => turn(-1) }),
      spacer(),
      ...(game ? gameNext(p, last) : [button(last ? '발견 퀴즈 →' : '다음 이야기 →', { id: 'next-page', primary: true, onClick: () => (last ? toQuiz() : turn(1)) })]));
    refreshVoice();
    if (game) follow(p, last);
  }
  // class play: what the place offers changes while its story is open (a wait runs out, a friend plants a flag)
  let ticking = 0;
  const every = (ms, f) => { clearInterval(ticking); ticking = setInterval(() => { if (!view.open) { clearInterval(ticking); return; } planter(view.place); f(); }, ms); };
  function follow(p, last) {
    let was = JSON.stringify([game.offer(p).ok, game.offer(p).button]);
    every(300, () => {
      const line = $('place-reward');
      if (view.place !== p || panel.dataset.view !== 'story' || !line) return;
      const text = gameLine(p), now = JSON.stringify([game.offer(p).ok, game.offer(p).button]);
      if (line.textContent !== text) line.textContent = text;
      if (now === was) return;
      was = now;
      const id = doc.activeElement?.id, old = [$('to-quiz'), $('next-page')].filter((b) => b && footer.contains(b)), next = gameNext(p, last).filter(Boolean);
      if (!old.length || !next.length) return;
      old[0].before(...next); for (const b of old) b.remove();
      if (id === 'to-quiz' || id === 'next-page') focus($(id) || next.at(-1));
    });
  }
  // class play: the quiz waits behind the last page, or beside every page once the story has been read
  const gameLine = (p) => (view.physical || !game.offer(p).ok ? game.offer(p).text : '직접 찾아가면 퀴즈를 풀 수 있어요');
  function gameNext(p, last) {
    const offer = game.offer(p), next = last ? null : button('다음 이야기 →', { id: 'next-page', primary: !game.read(p), onClick: () => turn(1) });
    if (!last && !game.read(p)) return [next];
    return [next, offer.ok ? button(view.physical ? offer.button : '여기로 가기', { id: last ? 'next-page' : 'to-quiz', primary: true, onClick: () => (view.physical ? toQuiz() : onGo ? onGo(p) : close()) })
      : button('계속 탐방하기', { id: last ? 'next-page' : 'to-quiz', primary: true, onClick: () => { click(); close(); } })];
  }
  function turn(d) {
    hush(); click();
    view.page = Math.max(0, Math.min(view.place.pages.length - 1, view.page + d));
    renderStory();
    const b = $(d < 0 ? 'previous-story' : 'next-page');
    focus(b && !b.disabled ? b : $('next-page'));
  }
  function read(speech) {
    if (narrator.speaking) narrator.cancel(); else narrator.speak(speech.textContent);
    refreshVoice();
  }
  // a device without a Korean voice: the 2D's label would go on looking for one for ever
  let lookedLong = false;
  setTimeout(() => { lookedLong = true; if (view.open) refreshVoice(); }, 4000)?.unref?.();
  function voiceLabel() { return lookedLong && narrator.voice === null ? '한국어 음성 없음' : narrator.label; }
  function refreshVoice() {
    const b = $('read-aloud');
    if (b && view.open) b.textContent = narrator.speaking ? '■ 읽기 멈추기' : '▷ 설명 읽기';
    const label = $('voice-status');
    if (label && typeof narrator.label === 'string') label.textContent = voiceLabel();
  }

  // ---- 사진·자료 출처 / 학교 사진·자료 (ui/sources.js), back to the same page
  function sources() {
    hush(); click();
    renderSources(body, view.place);
    show('sources', spacer(), button('이야기로 돌아가기', { id: 'back-to-story', primary: true, onClick: () => { click(); renderStory(); focus($('place-sources')); } }));
    focus($('back-to-story'));
  }

  // ---- the discovery quiz
  const reread = () => { click(); view.page = 0; renderStory(); focus($('next-page')); };
  function toQuiz() { hush(); click(); if (game) renderGameQuiz(); else renderQuiz(); }
  // class play: the answers in a new order every time; after a wrong one a hint and, once the wait is over, another try
  function renderGameQuiz() {
    const p = view.place;
    if (!game.offer(p).ok) { renderStory(); return; }   // a friend's flag came first
    const q = game.quiz(p), feedback = h('p', { className: 'feedback', id: 'quiz-feedback', role: 'status', hidden: true });
    refill(body, h('div', { className: 'quiz' }, ...quizParts(h, q, (right) => {
      const r = game.answer(p, right);
      onAnswer?.({ correct: right, gain: r.gain });
      sound.play(right ? 'correct' : 'retry');
      feedback.hidden = false; feedback.dataset.tone = right ? 'ok' : 'no';
      refill(feedback, right ? `정답이에요!${r.gain ? ` +${r.gain}점` : ''}` : `아쉬워요.${r.gain ? ` ${r.gain}점` : ''}`, h('span', { className: 'line' }, right || !q.hint ? q.why : `힌트: ${q.hint}`), ...r.lines.map((l) => h('span', { className: 'line' }, l)));
      const on = button('계속 탐방하기', { id: 'continue-walk', primary: right, onClick: () => { click(); close(); } });
      if (right) refill(footer, spacer(), on); else refill(footer, p.pages?.length ? button('이야기 다시 보기', { id: 'reread', onClick: reread }) : '', spacer(), on, retry(p));
      focus(on);
      feedback.scrollIntoView?.({ block: 'nearest' });
    }), feedback));
    show('quiz', button('이야기 다시 보기', { id: 'reread', onClick: reread }), spacer());
    focus(body.querySelector('.options button'));
  }
  function retry(p) {   // counts down, then opens the quiz again
    const b = button('', { id: 'quiz-again', primary: true, disabled: true, onClick: toQuiz });
    const show = () => { const o = game.offer(p), t = o.ok ? '다시 풀기 →' : o.button; if (b.textContent !== t) b.textContent = t; b.disabled = !o.ok; };
    show(); every(250, show);
    return b;
  }
  function renderQuiz() {
    const p = view.place, state = getState(), q = p.quiz;
    if (!state.discovered.includes(p.id)) {   // seen from afar (a pin far away): the quiz waits for a real visit
      refill(body, h('div', { className: 'quiz' }, h('span', { className: 'q-kick' }, '발견 퀴즈'), h('p', { className: 'lead' }, `${p.name}에 직접 찾아가면 발견 수첩에 기록되고 퀴즈를 풀 수 있어요.`)));
      show('quiz', button('이야기 다시 보기', { id: 'reread', onClick: reread }), spacer(),
        button('여기로 가기', { id: 'go-there', primary: true, onClick: () => { if (onGo) onGo(p); else close(); } }));
      focus($('go-there'));
      return;
    }
    const question = h('h3', { className: 'q-text', id: 'quiz-question' });
    question.innerHTML = q.question;
    const feedback = h('p', { className: 'feedback', id: 'quiz-feedback', role: 'status', hidden: true });
    const options = h('div', { className: 'options', role: 'group', 'aria-labelledby': 'quiz-question' }, q.options.map((html, i) => {
      const text = h('span', {});
      text.innerHTML = html;   // trusted repository content
      return h('button', { type: 'button', dataset: { answer: String(i) }, onclick: (e) => choose(e.currentTarget, i, options, feedback) }, h('b', { 'aria-hidden': 'true' }, String(i + 1)), text);
    }));
    refill(body, h('div', { className: 'quiz' },
      h('span', { className: 'q-kick' }, state.solved.includes(p.id) ? '발견 퀴즈 · 복습' : `발견 퀴즈 · 보너스 ${quizCoins(p)}금화`),
      question, options, feedback));
    show('quiz', button('이야기 다시 보기', { id: 'reread', onClick: reread }), spacer(), button('나중에 풀기', { id: 'later', onClick: () => { click(); close(); } }));
    focus(options.firstChild);
  }
  function choose(b, i, options, feedback) {
    const p = view.place, q = p.quiz, r = answer(getState(), p.id, i);
    feedback.hidden = false;
    if (r.invalid) { feedback.dataset.tone = 'no'; feedback.textContent = '먼저 이 장소를 직접 찾아가 보세요.'; return; }
    onAnswer?.(r);
    if (!r.correct) {
      sound.play('retry');
      b.classList.add('wrong');
      feedback.dataset.tone = 'no';
      feedback.textContent = '괜찮아, 다시 생각해 보자! ' + (q.hint || '');
      return;
    }
    sound.play('correct');
    b.classList.add('correct');
    for (const o of options.children) o.disabled = true;
    feedback.dataset.tone = 'ok';
    feedback.textContent = q.explain || '정답이에요!';
    view.result = r;
    onChange?.();
    refill(footer, spacer(), button('수첩에 정리하기 →', { id: 'quiz-finish', primary: true, onClick: renderReward }));
    focus($('quiz-finish'));
  }

  // ---- the reward: what this visit earned, shown once (2D renderReward)
  function spark() {   // the 2D ✦, drawn
    const svg = doc.createElementNS(SVG, 'svg'), path = doc.createElementNS(SVG, 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'spark'); svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', 'M12 1c.9 6.4 4.6 10.1 11 11-6.4.9-10.1 4.6-11 11-.9-6.4-4.6-10.1-11-11 6.4-.9 10.1-4.6 11-11Z');
    svg.append(path);
    return svg;
  }
  function renderReward() {
    const p = view.place, state = getState(), t = visitTotals(view.reward, view.mission, view.result), m = view.mission;
    const num = (key, value, unit) => h('div', { className: 'num', dataset: { num: key } }, h('b', {}, `+${value}`), h('small', {}, unit));
    refill(body, h('div', { className: 'rv' },
      spark(),
      h('h3', {}, t.coins ? '우리 고장을 한 걸음 더 알아냈어요!' : '이야기를 다시 떠올렸어요!'),
      h('p', {}, h('strong', {}, p.name), '의 이야기가 발견 수첩에 차곡차곡 쌓였어요.', h('br'),
        state.solved.length === PLACES.length ? '모든 퀴즈를 풀었어요. 이제 너만의 고장 이야기를 들려줘!' : '다음 장소에는 어떤 이야기가 기다리고 있을까요?'),
      m ? h('p', { className: 'mission-line' }, m.bonus ? `직행 미션 성공! +${m.bonus}금화` : '탐방 미션 완료!') : null,
      h('div', { className: 'nums' }, num('coins', t.coins, '금화'), num('xp', t.xp, '탐험 점수')),
      h('p', { className: 'sub' }, t.coins ? '같은 장소와 퀴즈의 보상은 처음 한 번만 받아요.' : '복습에는 추가 보상이 없어요.')));
    view.reward = view.mission = view.result = null;
    show('reward',
      button('발견 수첩 보기', { id: 'reward-journal', onClick: () => { click(); if (onJournal) onJournal(); else close(); } }),
      spacer(),
      button('계속 탐방하기', { id: 'continue-walk', primary: true, onClick: () => { click(); close(); } }));
    sound.play('coin');
    focus($('continue-walk'));
  }

  // ---- open and close
  const wait = latecomer(scrim);
  function open(place, { physical = false, after = 0 } = {}) {
    hush();
    wait(after);
    const state = getState();
    Object.assign(view, { place, page: 0, physical, result: null });
    view.mission = game ? null : recordQuestVisit(state, place.id, physical);
    view.reward = !game && (physical || place.remote) ? discover(state, place.id) : null;
    if (view.reward || view.mission) onChange?.();
    header(place);
    scrim.hidden = false;
    view.open = true;
    if (place.pages?.length) renderStory(); else if (game) renderGameQuiz(); else renderQuiz();
    openModal(panel, { root: ctx.root, returnFocus: ctx.returnFocus, onClose: close });
    focus($('next-page') || $('go-there') || body.querySelector('.options button'));
    return { reward: view.reward, mission: view.mission };
  }
  function hide() {
    if (!view.open) return;
    view.open = false;
    hush();
    wait(0);
    scrim.hidden = true;
    closeModal(panel);
    view.place = null;
  }
  function close() {
    if (!view.open) return;
    hide();
    onClose?.();
  }

  $('place-close').onclick = close;
  scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) close(); });

  return { open, hide, close, refreshVoice, get isOpen() { return view.open; }, get place() { return view.place; } };
}
