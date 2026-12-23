// What class play adds to the HUD: 점수 and 도장 (or 보물, 내 땅) in the two chips, the three greetings under them, the
// names over the explorers' heads, the strip of a 돌발 미션 in the mission card, the sheet over everything while the teacher has stopped the class, and the confetti.
import * as THREE from 'three';
import { el, refill } from './dom.js';
import { TITLES } from '../class/engine.js';
import { clock } from '../class/options.js';

export const EMOTES = [[1, '안녕'], [2, '박수'], [3, '여기야!']];
const SAYS = ['', '안녕!', '짝짝짝!', '여기야!'], MAX_TAGS = 24, NEAR = 1700, CALL = 6500;   // m from the camera a name shows; 「여기야!」 from afar

export function createClassHud(doc, { link, onEmote, onGuide }) {
  const $ = (id) => doc.getElementById(id), app = $('app'), v = new THREE.Vector3();
  const set = (node, t) => { if (node.textContent !== t) node.textContent = t; };
  doc.documentElement.classList.add('class-play');

  const coin = $('coins').parentNode, found = $('found').parentNode;
  refill(coin, '점수 ', $('coins'));
  const what = el('span'), tail = el('span', { id: 'class-goal' });
  refill(found, what, ' ', $('found'), tail);
  $('home-btn').title = '우리 반'; $('home-btn').setAttribute('aria-label', '우리 반 열기'); $('found-btn').title = '우리 반';
  $('mission').setAttribute('aria-label', '우리 반 활동'); $('mission-toggle').setAttribute('aria-label', '우리 반 활동 카드');

  const emotes = el('div', { className: 'hud-row cls-emotes', role: 'group', 'aria-label': '친구들에게 인사', hidden: true }, EMOTES.map(([k, label]) => el('button', { type: 'button', className: 'chip', dataset: { emote: String(k) }, onclick: () => onEmote(k) }, label)));
  if (link.on('n') && link.on('o')) doc.querySelector('.hud-tl').append(emotes);

  const kick = el('span'), time = el('span', { className: 'time' }), line = el('b', { role: 'status' }), way = el('button', { type: 'button', className: 'btn', id: 'event-go', hidden: true, onclick: () => goal && onGuide(goal) }, '가기');
  const strip = el('div', { className: 'cls-event', id: 'class-event', hidden: true }, el('div', { className: 'txt' }, el('small', {}, kick, ' ', time), line), way);
  let goal = null;
  $('mission').append(strip);

  const rides = [...doc.querySelectorAll('#travel [data-mode]')].map((b) => ({ b, mode: b.dataset.mode, note: b.querySelector('small'), speed: b.querySelector('small').textContent, shut: null }));

  const layer = el('div', { className: 'cls-tags', 'aria-hidden': 'true' }), pool = [];
  $('c').after(layer);
  const tagAt = (i) => pool[i] || (pool[i] = (() => { const t = { box: el('div', { className: 'cls-tag' }), say: el('i'), rank: el('b'), name: el('span'), title: el('small') }; t.box.append(t.say, el('div', {}, t.rank, t.name, t.title)); layer.append(t.box); return t; })());

  const sheet = el('div', { className: 'cls-freeze', id: 'class-freeze', role: 'alert', hidden: true }, el('div', {}, el('b', {}, '선생님이 잠깐 멈췄어요'), el('p', {}, '앞을 봐 주세요.')));
  doc.body.append(sheet);

  return {
    stats({ score, label, count, goal }) {
      set($('coins'), String(score)); set(what, label); set($('found'), String(count)); set(tail, goal ? ` · 반 ${goal.total}/${goal.target}` : '');
      $('found-btn').setAttribute('aria-label', `점수 ${score}점, ${label} ${count}${goal ? `, 반 전체 ${goal.total} / ${goal.target}` : ''}. 우리 반 열기`);
      $('found-bar').parentNode.hidden = !goal;
      if (goal) $('found-bar').style.setProperty('--v', Math.min(100, (goal.total / goal.target) * 100) + '%');
    },
    /** view: class/play.js event(), or null: nothing out of the ordinary now. */
    event(view) {
      strip.hidden = !view; goal = view?.target?.id || null;
      if (!view) { set(line, ''); return; }
      set(kick, view.kick); set(time, clock(view.time)); set(line, view.text); strip.classList.toggle('on', view.on);
      strip.style.setProperty('--v', Math.round((view.time / view.of) * 100) + '%');
      way.hidden = !goal; if (goal) way.setAttribute('aria-label', `돌발 미션 길 안내: ${view.target.name}`);
    },
    /** left(mode): s until it can be ridden. A vehicle not open yet says when; pressing it says so too (main.js chooseMode). */
    rides(left) {
      for (const r of rides) {
        const s = left(r.mode), shut = s > 0;
        set(r.note, shut ? `${clock(s)} 뒤` : r.speed);
        if (shut !== r.shut) { r.shut = shut; if (shut) r.b.setAttribute('aria-disabled', 'true'); else r.b.removeAttribute('aria-disabled'); }
      }
    },
    playing(on) { emotes.hidden = !on; },
    freeze(on) { sheet.hidden = !on; app.inert = on; },
    /** people: [{top: [X, Y, Z], away (m), n, t (title), e (greeting), rank, me}], nearest first. */
    tags(people, camera, w, h) {
      let k = 0;
      for (const p of people) {
        if (k >= MAX_TAGS) break;
        if (!p.top || p.away > (p.e === 3 ? CALL : NEAR)) continue;
        v.set(p.top[0], p.top[1], p.top[2]).project(camera);
        if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
        const t = tagAt(k++);
        t.box.hidden = false; t.box.className = 'cls-tag' + (p.me ? ' me' : '') + (p.e ? ' says' : '');
        set(t.say, SAYS[p.e] || ''); set(t.rank, p.rank && p.rank <= 3 ? `${p.rank}등` : ''); set(t.name, p.n); set(t.title, TITLES[p.t]?.[1] || '');
        t.box.style.transform = `translate(-50%, -100%) translate(${Math.round((v.x * 0.5 + 0.5) * w)}px, ${Math.round((0.5 - v.y * 0.5) * h)}px)`;
      }
      for (; k < pool.length; k++) pool[k].box.hidden = true;
    },
    confetti() {
      const c = el('div', { className: 'cls-confetti', 'aria-hidden': 'true' }, Array.from({ length: 70 }, () => { const i = el('i'); i.style.cssText = `left:${Math.random() * 100}%;background:hsl(${Math.random() * 360} 90% 62%);animation-delay:${Math.random() * 0.7}s;animation-duration:${2.2 + Math.random() * 1.4}s`; return i; }));
      app.append(c); setTimeout(() => c.remove(), 4600);
    },
  };
}
