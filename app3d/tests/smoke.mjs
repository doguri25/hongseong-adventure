// Headless browser smoke check for the built site (run: npm run build && node app3d/tests/smoke.mjs).
// Serves dist/ (the 3D at the root, the frozen 2D under 2d/) with a tiny static server under the GitHub Pages sub-path
// /hongseong-adventure/, so an absolute /… URL in either game misses the site: every request must stay under it and
// find its file. The 2D pass opens /hongseong-adventure/2d/ and checks the page (title 홍성 모험 수첩, v1.3.6) boots its
// map with no page errors. The 3D is then opened at /hongseong-adventure/ in Chromium (SwiftShader WebGL) at a desktop and a phone
// viewport, waits for window.__hs3d.ready, then checks: no page errors, all six travel modes are accepted or refused
// with a toast, the floating stick moves the player, and a lost WebGL context shows #lost. A quick touch-tablet pass
// checks nothing lies in the bottom left and 설정 has the map credit, a short touch in the stick zone taps, and action keys pressed while the world
// is still loading are ignored; a quick phone-landscape pass covers the short screen. At all four viewports the HUD
// is checked: every control >= 44x44, nothing interactive in the stick zone on touch screens (folded and open mission
// card, vehicle picker, car turn buttons), the minimap draws, the 탐방 button opens a place in reach, and a driven
// arrival shows the big notice. The title menu opens at boot (paused); at all four viewports every menu tab is checked
// the same way (sizes, fonts, the vehicle pictures), a wardrobe item is bought with seeded coins and taken off again,
// a few settings take effect, the reset asks a second time in the page, and the menu closes into play (primary
// button, home button + Escape, a mission's 출발). The 수첩 is checked at all four viewports too: opened from the HUD's
// discovery chip, every filter (sizes, fonts, nothing overlapping), the stamp and 수첩 colour, the card actions, the
// note across a reload, both downloads and the import (refused files, 취소, then accepted with a reload). The place
// dialog is checked at all four viewports on a driven arrival: focus moves in, the story with its picture and 2D kind
// label, 사진·자료 출처 and back, paging, the quiz (a wrong answer's hint and retry sound, the right one's explanation and
// correct sound), the reward (this visit's coins and points, the coin sound), Tab kept inside, and 계속 탐방하기 back
// into play with the focus on the map; each view's sizes, fonts and layout (nothing overlapping, all inside the panel).
// Desktop and phone also check the photo / terrain / illustration labels, a school's sources, Escape and 발견 수첩 보기.
// 홍성군 전체 지도 is checked at all four viewports (checkMap): opened from the minimap, zoomed (buttons, wheel or two
// fingers), dragged, a district, the legend and story cards, pin taps, 장소 찾기 (ㅎㅅㅇ, 홍성역, the arrows, Escape, the
// IME guard, a choice that starts the route), 주변 찾기 (filters, the name filter), the menu's 장소 찾기; sizes, fonts and
// layout in each view.
// NPC talk, the ferry, 도움말 / 자료 출처 / 만든 사람 / QR and the sound are checked at all four viewports too (checkTalk):
// the 대화 button opens the talk dialog (portrait, the three 2D topics, ▷ 읽어 주기, 미션 시작 / 새 미션 받기, E and
// Escape); at 남당항 the ferry button opens the 2D ferry dialog, boarding shows the voyage chip (no footsteps at sea),
// 죽도 opens on landing with the chime or the arrival sound (never both) and 죽도에서 돌아가기 sails back; 찾아가기 죽도
// from the mainland heads for 남당항 with the 2D hint and a place in reach opens as a visit; each 설정 row opens its
// dialog (help tabs, the downloads resolve, the photo credits, the RELEASE facts, the QR picture and the copy button);
// phase 2b Task 4: every download in 자료 출처 answers HTTP 200 under the sub-path, the 2D files at the deployed copy
// (./2d/…, P27), no href anywhere holds the #game/ alias; the QR picture decodes at its size and is the committed
// app3d/src/assets/qr-pages.png, and 접속 주소 복사 puts the Pages address on the clipboard (granted to the context);
// 효과음 / 배경음 / 소리 크기 take effect at once with no errors, and walking plays footsteps.
// Task 9 at all four viewports (checkWardrobeFx): only the chosen character's walking sheet loads at boot, the others
// on first use; every 꾸미기 category passes the sizes, fonts and layout; 하트 발자국 and 바다 위치 고리 show live on
// the walker, the bike and the car and come off live; a car turn button clears a stale tap target ring; the street
// lamps are drawn and lit at night in town (info().lampsShown / lampsLit); a two-finger still touch and a tap during
// the voyage set no target. Every screen is checked at all four viewports: the loading screen, each menu tab and the
// reset step (checkMenuLayout), the HUD in play (checkHudLayout: start, mission card, vehicle picker, car turns,
// voyage, 죽도) and the context-lost screen, besides the dialogs above.
// The phase-2a fix wave adds: 설정 › 기록's 이어하기 파일 불러오기 (the 수첩's file chooser) and a reset or an import that
// cannot be written (both say 이 기기에 저장하지 못했어요. and keep the progress); audio and voice errors above an open
// dialog; the QR's first focus wholly in view, ring included; the ferry dialog's at-the-pier wording; and, at the desktop and tablet
// (checkGuided), a guided walk to 홍성초등학교 that goes to the school itself and opens it there, and a guided trip through
// 홍성읍 that opens only its target and keeps the 직행 bonus.
// Phase 2b Task 3, the start choice (checkViews, contexts of its own): ?view=2d opens /2d/ and remembers it
// (localStorage['hongseong-view-v1']), and the 2D shows the progress made in the 3D (its discovery count and 수첩 badge);
// progress made in the 2D (a story place, the 수첩 note) shows in the 3D; a later plain visit opens the 2D again;
// ?view=3d opens the 3D and clears the choice, and the next visit stays 3D; with getContext('webgl2') returning null the
// root lands on /2d/ unremembered; blocked storage still boots the 3D (or the 2D without WebGL2); every 2D path fetches
// neither the 3D game chunk nor data/; 설정 › 가벼운 2D로 열기 and the low-frame-rate card's link open /2d/ and remember
// it, and the teacher's address beside the row brings the 3D back. At all four viewports the 설정 row and its note pass
// the sizes and fonts (checkMenu), and the low-frame-rate card (checkLiteCard) comes on the real measurement: SwiftShader
// draws far under 20 fps, so at 화질 낮음 10 s of play brings it; it is a dialog over play, never behind another dialog,
// once per session. Every other check runs with the card's session flag set (an init script), so it never comes up there.
// Phase 2b Task 5: without WebGL2, ?view=3d ends on #fatal, which says the device cannot draw the 3D and links the light
// 2D (가벼운 2D로 열기, ./2d/, not remembered); the link lands on /2d/ under the sub-path (checkViews). At all four
// viewports the 선생님 tab's 열람 line keeps its pinned text, wraps the Pages address only after github.io/ (never at
// the hyphen in hongseong-adventure/) and stays inside its paragraph (checkAddressLine). At the desktop, on the way to
// the pier (찾아가기 죽도), 배 타고 죽도로 near it opens the ferry dialog, and closing it shows no 배 타러 가는 길을
// 멈췄어요 note; the desktop also logs the bytes fetched until the 3D is ready (first load, spec §13-1: no gate).
// Phase 2b fix wave (checkViews): once applied, ?view=3d leaves the page address, and Back from the light 2D to that
// entry opens the 2D again (M1); a 3D page put in the back/forward cache saves nothing more and, brought back, reloads
// into the 2D with the 2D's progress intact (I1: its pagehide and pageshow events are dispatched with persisted set,
// since headless Chromium here never keeps a page in that cache). At all four viewports the address beside 가벼운 2D로
// 열기 wraps only after the host, as the 열람 line does (checkMenu, M2).
// Phase 3a and 3c, the 3D characters and their motion (checkBootFacing, checkMotion; times in game time, as SwiftShader runs
// the game slower than the clock): before any input the explorer stands facing the camera at boot, after a reload and after
// the import (all four viewports; skipped when the save brings back a vehicle). At the desktop, on a straight road far from
// places: the body heads the way it walks and never snaps round; let go mid-stride (the keyboard, and the touch stick at the
// phone) the legs come to rest within 0.4 s of player.moving turning false, no faster than they ran and without marching on
// the spot; standing, a 90° camera drag turns the view, not the body; 8 preview shots 120 ms apart of the walker starting,
// walking and stopping (motion-strip-desktop-*.png); a villager it comes up to turns to it and waves; with 움직임 줄이기 on the
// walker only moves its limbs and no villager waves or breathes, then it is turned off again.
// Screenshots go to OUT (SMOKE_OUT, default a folder in the system temp directory; SMOKE_ONLY=2d,views,desktop,tablet,phone,
// landscape runs only those passes).
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PLACES } from '#game/content.js';
import { STAMPS, JOURNALS, TRAILS, RINGS } from '#game/wardrobe.js';
import { symbolKey } from '#game/place-icons.js';
import { freshState } from '#game/core.js';
import { RELEASE } from '#game/release.js';
import credits from '#game/assets/photo-credits.json' with { type: 'json' };
import { DOWNLOADS, TEACHER } from '../src/ui/help.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '../../dist');
// the site's path on GitHub Pages (https://doguri25.github.io/hongseong-adventure/): dist/ is served only under it
const SUB = '/hongseong-adventure/';
// the 3D QR (ui/qr.js QR_URL) and its picture, made once by tools/build/make-qr.py; written out here so a changed
// address fails the smoke
const PAGES_URL = 'https://doguri25.github.io/hongseong-adventure/', QR_PNG = path.join(here, '../src/assets/qr-pages.png');
const OUT = process.env.SMOKE_OUT || path.join(os.tmpdir(), 'hongseong-3d-smoke');
const READY_MS = Number(process.env.SMOKE_READY_MS) || 240000;
const MODES = ['walk', 'bike', 'car', 'supercar', 'slowplane', 'plane'];
// the start choice (game/view-choice.js VIEW_KEY) and the low-frame-rate card's once-per-session flag (ui/lite-card.js
// SEEN_KEY, in sessionStorage); written out here so a renamed key fails the smoke
const VIEW_KEY = 'hongseong-view-v1', SEEN_KEY = 'hongseong-lite-card-v1', SAVE_KEY = 'hongseong-adventure-v1';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm', '.txt': 'text/plain',
};

// Serves root at SUB as GitHub Pages does: a folder answers with its index.html, a folder asked for without its
// trailing slash is redirected to it. A request outside SUB (an absolute /… URL) or for a missing file gets a 404 and
// is noted in server.misses (the browser's own /favicon.ico probe aside).
function serve(root) {
  const misses = [];
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const miss = (status) => { if (url !== '/favicon.ico') misses.push(`${status} ${req.method} ${url}`); res.writeHead(status, { 'content-type': 'text/plain' }).end('not found'); };
    if (url + '/' === SUB) { res.writeHead(301, { location: SUB }).end(); return; }
    if (!url.startsWith(SUB)) { miss(404); return; }
    let file = path.normalize(path.join(root, url.slice(SUB.length)));
    if (file !== root && !file.startsWith(root + path.sep)) { miss(403); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!url.endsWith('/')) { res.writeHead(301, { location: url + '/' }).end(); return; }
      file = path.join(file, 'index.html');
    }
    fs.readFile(file, (err, body) => {
      if (err) { miss(404); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
    });
  });
  server.misses = misses;
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const failures = [];
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) failures.push(msg); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Synthetic touch drag on the canvas: press on the left (stick zone), hold the knob up for `ms`, release.
async function dragStick(page, label) {
  return page.evaluate(async ({ ms }) => {
    const c = document.getElementById('c'), w = innerWidth, h = innerHeight;
    const x = Math.round(w * 0.2), y = Math.round(h * 0.7), id = 41;
    const ev = (type, cx, cy) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: cx, clientY: cy, bubbles: true, cancelable: true, buttons: type === 'pointerup' ? 0 : 1 }));
    const before = [window.__hs3d.player.x, window.__hs3d.player.y];
    ev('pointerdown', x, y);
    const t0 = performance.now();
    let shown = false;
    while (performance.now() - t0 < ms) {
      ev('pointermove', x + 4, y - 60);
      if (!document.getElementById('stick').hidden) shown = true;
      await new Promise((r) => setTimeout(r, 100));
    }
    ev('pointerup', x + 4, y - 60);
    const after = [window.__hs3d.player.x, window.__hs3d.player.y];
    return { moved: Math.hypot(after[0] - before[0], after[1] - before[1]), shown, stickHidden: document.getElementById('stick').hidden };
  }, { ms: 5000, label });
}

// Accessibility floor for the HUD and dialogs: every visible control is at least 44x44 CSS px, every sentence a child
// reads is at least 15 px; short labels inside buttons and chips may be smaller (labels 13, factor / key labels 12).
const TEXT_15 = ['#where', '.stats', '#how-list li', '#credit .note', '#toast', '.notice span', '#turn-hint', '.act', '#mission-detail', '#npc-body', '#place-body', '.dialog .blurb', '.dialog .meta', '.dialog .reward', '.quiz .feedback', '#loading-step', '#lost p',
  '.menu .lead', '.menu .note', '.menu .status', '.mis-card p', '.card .desc', '.product p', '.reset-confirm p', '.tally', '.wallet',
  '#found-btn', '.tally dt', '.tally dd', '.tally small', '.j-desc', '.j-empty', '.j-note label', '#journal-note',
  '.place-hero figcaption', '#place-caption', '.speech', '.speech small', '.quiz .options button', '.quiz .q-text', '.quiz .lead', '.rv p', '.rv .num small', '.src p', '.src .facts span',
  '.map-note', '.mview .lead', '.cp-text strong', '.story-body p', '.search-input', '.opt-text strong', '.opt-text small', '.search-empty', '.empty-note', '.near-title', '.near-search', '.place-row h4', '.place-row p',
  '#voyage-status', '.npc-speech', '.npc-text .note', '#ferry-body p', '#help-body p', '.help-sec li', '.keys dd', '#about-body p', '#about-body dd', '.qr-text p', '.qr-url', '#qr-status',
  '#records-status', '#lite-note', '.lite-addr', '#lite-body p', '#fatal p'];
const LABEL_MIN = [['.travel button span', 13], ['.travel button small', 12], ['.dialog .tag', 13], ['.skill .lbl', 13], ['.skill small', 12], ['.mission-kick', 13], ['#mission-title', 13], ['.mission .badge', 13], ['.mission-foot .btn', 13], ['#speed-factor', 12], ['.cam-pad button', 13],
  ['.menu .tabs [role="tab"]', 13], ['.menu h3', 13], ['.mis-kick', 13], ['.mis-card h4', 13], ['.mis-card .btn', 13], ['.ride-head b', 13], ['.card .factor', 12], ['.shop-cats .cat', 13], ['.card.char b', 13], ['.card.char span', 13], ['.product h4', 13], ['.product .buy', 13], ['.opt-name', 13], ['.seg button', 13], ['.menu select', 13], ['.menu .settings > .btn', 13], ['.reset-confirm .btn', 13], ['.menu .go', 13],
  ['.j-filters button', 13], ['.j-tag', 13], ['.j-stamp', 13], ['.j-card b', 13], ['.j-actions .btn', 13],
  ['#place-kind', 13], ['.dialog .speaker', 13], ['.dialog .page-num', 13], ['#place-footer .btn', 13], ['.q-kick', 13], ['.quiz .options b', 13], ['.voice-status', 13], ['.src .btn', 13], ['.src h3', 13],
  ['.map-tabs [role="tab"]', 13], ['.map-tools button', 13], ['#map-zoom', 13], ['.map-side h3', 13], ['.districts button', 13], ['.cp-text small', 13], ['.map-more summary', 13], ['.legend-item', 13], ['.story-body h4', 13], ['.story-body .btn', 13], ['.row-tag', 13], ['#map-back', 13], ['.near-filters button', 13], ['.place-row .go', 13], ['.mis-tools .btn', 13],
  ['.npc-topics [role="tab"]', 13], ['.npc-text h3', 13], ['#npc-footer .btn', 13], ['#ferry-footer .btn', 13], ['.help-tabs [role="tab"]', 13], ['.help-sec h3', 13], ['.help-sec h4', 13], ['.keys dt', 13], ['.panel-dialog .links .btn', 13], ['.panel-dialog footer .btn', 13], ['.about-info dt', 13], ['.qr-text h3', 13], ['#copy-link', 13],
  ['.records .btn', 13], ['#open-2d', 13], ['#lite-footer .btn', 13], ['#fatal-2d', 13]];
// touch screens: nothing interactive in the stick zone (left 42 % of the width, lower 45 % of the height) while
// playing; the discovery chip (a button: the 수첩) clear of every other HUD piece; overlaps() as ui/dom.js: edges that
// only touch do not count
const HUD_PIECES = ['#home-btn', '.where-chip', '.coin-chip', '#mission', '#minimap', '.cam-pad', '.hud-br > *'];
async function measureUi(page, touch) {
  return page.evaluate(({ TEXT_15, LABEL_MIN, HUD_PIECES, touch }) => {
    const small = [], fonts = [], inZone = [], clash = [];
    const zone = { left: 0, top: innerHeight * 0.55, right: innerWidth * 0.42, bottom: innerHeight };
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const shown = (el) => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' ? r : null; };
    const chip = document.getElementById('found-btn'), chipRect = chip && shown(chip);
    if (chipRect) for (const sel of HUD_PIECES) for (const el of document.querySelectorAll(sel)) {
      const r = shown(el);
      if (r && overlaps(chipRect, r)) clash.push(`${sel} at ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    let controls = 0;
    for (const el of document.querySelectorAll('button, summary, a[href], [role="button"], input, select, textarea')) {
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none') continue;
      controls++;
      const label = `${el.id || el.dataset.mode || el.className || el.tagName}("${el.textContent.trim().slice(0, 10)}")`;
      if (r.width < 43.5 || r.height < 43.5) small.push(`${label} ${r.width.toFixed(1)}x${r.height.toFixed(1)}`);
      if (touch && !el.closest('.scrim') && overlaps(r, zone)) inZone.push(`${label} at ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    const rules = [...TEXT_15.map((s) => [s, 15]), ...LABEL_MIN];
    for (const [sel, min] of rules) for (const el of document.querySelectorAll(sel)) {
      const px = parseFloat(getComputedStyle(el).fontSize);
      if (px < min) fonts.push(`${sel} ${px}px < ${min}`);
    }
    return { controls, small, fonts, inZone, clash, chip: !!chipRect };
  }, { TEXT_15, LABEL_MIN, HUD_PIECES, touch: !!touch });
}
async function checkUi(page, name, where, touch = false) {
  const ui = await measureUi(page, touch);
  check(ui.small.length === 0, `${name} ${where}: ${ui.controls} visible controls are >= 44x44${ui.small.length ? ' — too small: ' + ui.small.join(', ') : ''}`);
  check(ui.fonts.length === 0, `${name} ${where}: sentences >= 15 px, labels at their minimum${ui.fonts.length ? ' — ' + ui.fonts.join(', ') : ''}`);
  if (touch) check(ui.inZone.length === 0, `${name} ${where}: no control in the stick zone${ui.inZone.length ? ' — ' + ui.inZone.join(', ') : ''}`);
  if (ui.chip) check(ui.clash.length === 0, `${name} ${where}: the discovery chip overlaps no other HUD piece${ui.clash.length ? ' — ' + ui.clash.join(', ') : ''}`);
}

// The title menu (ui/menu.js) as it opens at boot, then the menu from the home button. Every tab at this viewport:
// controls >= 44 px and the font floors (the menu is a .scrim dialog, so the stick-zone rule does not apply to it), the
// six vehicle pictures painted, a purchase with seeded coins, a few settings, the reset's second step; then into play.
async function checkMenu(page, name, spec, shot) {
  const touch = !!spec.touch;
  const title = await page.evaluate(() => ({ open: !document.getElementById('menu').hidden, screen: window.__hs3d.ctl.screen, paused: window.__hs3d.ctl.paused(), go: document.getElementById('menu-go').textContent, focus: document.activeElement?.id, hudInert: document.querySelector('.hud-br').inert, hudHidden: getComputedStyle(document.querySelector('.hud-br')).visibility === 'hidden' }));
  check(title.open && title.screen === 'title' && title.paused && title.go === '탐방 시작' && title.focus === 'menu-go' && title.hudInert && title.hudHidden, `${name}: the title menu is open at boot, paused, focus on "${title.go}", the HUD inert and out of sight (${JSON.stringify(title)})`);
  // the world keeps rendering behind it, at most 10 frames a second
  const fps = await page.evaluate(async () => { const W = window.__hs3d.world, seen = new Set(), t0 = performance.now(); while (performance.now() - t0 < 2000) { seen.add(W.pausedAt); await new Promise((r) => setTimeout(r, 15)); } return seen.size / 2; });
  check(fps > 0 && fps <= 11, `${name}: the world renders behind the title at ${fps} fps (<= 10)`);
  // SwiftShader never comes near 10: the same with the game's frames held and handed timestamps 20 ms apart. Here, before the
  // first arrival of the page (an arrival lifts the limit for a moment, see main.js momentUntil)
  const drawn = await page.evaluate(() => new Promise((resolve) => {
    const W = window.__hs3d.world, raf = window.requestAnimationFrame, held = [];
    window.requestAnimationFrame = (cb) => { held.push(cb); return 0; };
    raf.call(window, () => {
      let clock = Math.max(W.last, performance.now()), n = 0;
      for (let k = 0; k < 20; k++) { clock += 20; for (const cb of held.splice(0)) cb(clock); if (W.last === clock) n++; }
      window.requestAnimationFrame = raf;
      setTimeout(() => { for (const cb of held.splice(0)) raf.call(window, cb); resolve(n); }, Math.max(0, clock - performance.now()));
    });
  }));
  check(drawn >= 3 && drawn <= 4, `${name}: behind the title ${drawn} of 20 frames 20 ms apart are drawn (3 or 4: 10 fps at most)`);
  await page.evaluate(() => { window.__hs3d.world.state.coins = 500; window.__hs3d.menu.refresh(); });
  for (const tab of ['missions', 'vehicles', 'wardrobe', 'journal', 'settings']) {
    await page.evaluate((t) => document.getElementById('tab-' + t).click(), tab);
    const sel = await page.evaluate((t) => ({ selected: document.getElementById('tab-' + t).getAttribute('aria-selected'), pane: !document.getElementById('pane-' + t).hidden, kids: document.getElementById('pane-' + t).children.length, stray: document.getElementById('menu').innerText.match(/.*\b(null|undefined|NaN)\b.*|\[object.*/)?.[0] }), tab);
    check(sel.selected === 'true' && sel.pane && sel.kids > 0 && !sel.stray, `${name}: menu tab ${tab} shows its pane (${sel.kids} items${sel.stray ? ', stray words: ' + sel.stray : ''})`);
    if (tab === 'vehicles') {
      await page.waitForFunction(() => window.__hs3d.world.thumbs.size >= 6, null, { timeout: 60000, polling: 300 }).catch(() => {});
      const pics = await page.evaluate(() => [...document.querySelectorAll('#pane-vehicles canvas')].map((c) => {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, colours = new Set();
        for (let i = 0; i < d.length; i += 16) colours.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4);
        return colours.size;
      }));
      check(pics.length === 6 && pics.every((n) => n > 12), `${name}: the six vehicle cards show rendered pictures (colours ${pics.join(', ')})`);
    }
    if (tab === 'wardrobe') await page.waitForFunction(() => window.__hs3d.world.thumbs.size >= 9, null, { timeout: 60000, polling: 300 }).catch(() => {});
    if (tab === 'journal') {
      const j = await page.evaluate(() => ({ stats: [...document.querySelectorAll('#pane-journal .tally dt')].map((d) => d.textContent).join('/'), filters: [...document.querySelectorAll('#pane-journal [data-filter]')].map((b) => b.textContent).join('/'), cards: document.querySelectorAll('#journal-list .j-card').length, note: !!document.getElementById('journal-note'), files: ['export-result', 'export-save', 'load-save'].map((id) => document.getElementById(id)?.textContent).join('/') }));
      check(j.stats === '발견/퀴즈/탐험 점수' && j.filters === '전체/발견/역사/생활' && j.cards === PLACES.length && j.note && j.files === '결과 내려받기/이어하기 파일 저장/이어하기 파일 불러오기', `${name}: the 수첩 tab from the menu: stats, filters, ${j.cards} cards, the note and the file buttons (${JSON.stringify(j)})`);
    }
    await sleep(300);
    await checkUi(page, name, `menu ${tab}`, touch);
    await checkMenuLayout(page, name, tab);
    await shot(`menu-${tab}`);
  }
  // 설정 › 안내: 가벼운 2D로 열기 (./2d/, phase 2b Task 3) and, beside it, the teacher's way back (?view=3d at the end of
  // the 3D's own address); sizes, fonts and layout with the row in view. Pressing it is checked in checkViews.
  const lite = await page.evaluate(() => {
    document.getElementById('tab-settings').click();
    const a = document.getElementById('open-2d'), note = document.getElementById('lite-note');
    a.scrollIntoView({ block: 'center' });
    const r = a.getBoundingClientRect(), n = note.getBoundingClientRect(), row = a.parentElement.getBoundingClientRect();
    return { shown: !a.hidden && getComputedStyle(a).display !== 'none' && r.width > 0, text: a.textContent, href: a.href, tag: a.tagName,
      note: note.hidden ? null : note.textContent, addr: document.getElementById('lite-addr')?.textContent, block: a.closest('.opt-links') === note.closest('.opt-links'),
      // ?view=3d is never split over two lines in the sentence, nor the address's host or path (one box each)
      whole: [...note.querySelectorAll('.nowrap')].map((s) => s.getClientRects().length),
      under: n.top >= row.bottom - 0.5 && n.top - row.bottom < 40, inView: r.top >= 0 && r.bottom <= innerHeight };
  });
  const base = new URL(SUB, page.url()).href;
  check(lite.shown && lite.tag === 'A' && lite.text === '가벼운 2D로 열기' && lite.href === base + '2d/' && lite.inView, `${name}: 설정 › 안내 shows 가벼운 2D로 열기 linking to ${lite.href}`);
  check(!!lite.note && lite.note.includes('선생님') && lite.note.includes('?view=3d') && lite.addr === base + '?view=3d' && lite.block && lite.under,
    `${name}: beside it a note tells a teacher that ?view=3d brings the 3D back, with the address ${lite.addr} ("${(lite.note || '').slice(0, 80)}…")`);
  check(lite.whole.length === 3 && lite.whole.every((n) => n === 1), `${name}: ?view=3d stays on one line in the note, and the address's host and path each on one (line boxes ${lite.whole.join(', ')})`);
  // fix wave M2: the address wraps only after the host (…/ | hongseong-adventure/?view=3d), never at the hyphen, as the
  // 선생님 tab's 열람 line does (checkAddressLine)
  const at = await addressLayout(page, '#lite-note', '', base + '?view=3d');
  check(wrapsAfterHost(at), `${name}: the address beside 가벼운 2D로 열기 wraps only after the host, inside its ${at?.width} px note (${JSON.stringify(at && { ...at, text: undefined })})`);
  await sleep(300);
  await checkUi(page, name, 'menu settings 가벼운 2D', touch);
  await checkMenuLayout(page, name, 'settings 가벼운 2D');
  await shot('menu-settings-lite');
  await page.evaluate(() => { document.getElementById('menu-scroll').scrollTop = 0; });
  // 탈것: a card switches the mode (or says why not)
  const ride = await page.evaluate(() => { document.getElementById('tab-vehicles').click(); document.querySelector('#pane-vehicles [data-mode="bike"]').click(); const r = { mode: window.__hs3d.player.mode, pressed: document.querySelector('#pane-vehicles [data-mode="bike"]').getAttribute('aria-pressed'), status: document.getElementById('ride-status').textContent }; document.querySelector('#pane-vehicles [data-mode="walk"]').click(); return { ...r, back: window.__hs3d.player.mode }; });
  check((ride.mode === 'bike' && ride.pressed === 'true' || ride.status.length > 0) && ride.back === 'walk', `${name}: the 자전거 card switches the mode (${ride.mode}${ride.status ? ' · "' + ride.status + '"' : ''}) and 걷기 switches back`);
  // 꾸미기: buy with seeded coins, worn on the explorer, taken off, a character; too dear -> disabled
  const shop = await page.evaluate(() => {
    const W = window.__hs3d.world, S = W.state, saved = () => JSON.parse(localStorage.getItem('hongseong-adventure-v1'));
    document.getElementById('tab-wardrobe').click();
    document.querySelector('[data-cat="outfit"]').click();
    const before = S.coins;
    document.querySelector('[data-buy="outfit-ocean"]').click();
    const bought = { coins: S.coins, worn: S.equipped.outfit, actor: W.actors.outfitId, wallet: document.getElementById('wallet').textContent, hud: document.getElementById('coins').textContent, saved: saved().coins, label: document.querySelector('[data-buy="outfit-ocean"]').textContent };
    document.querySelector('[data-buy="outfit-ocean"]').click();
    const off = { coins: S.coins, worn: S.equipped.outfit, actor: W.actors.outfitId, label: document.querySelector('[data-buy="outfit-ocean"]').textContent };
    S.coins = 50; document.querySelector('[data-cat="outfit"]').click();
    const poor = { cape: document.querySelector('[data-buy="gold-cape"]').disabled, ocean: document.querySelector('[data-buy="outfit-ocean"]').disabled };
    document.querySelector('[data-cat="character"]').click();
    document.querySelector('[data-character="raccoon"]').click();
    const who = { state: S.character, actor: W.actors.character, pressed: document.querySelector('[data-character="raccoon"]').getAttribute('aria-pressed') };
    document.querySelector('[data-character="explorer"]').click();
    return { before, bought, off, poor, who, back: S.character };
  });
  check(shop.bought.coins === shop.before - 100 && shop.bought.worn === 'ocean' && shop.bought.actor === 'ocean' && shop.bought.wallet === String(shop.bought.coins) && shop.bought.hud === String(shop.bought.coins) && shop.bought.saved === shop.bought.coins && shop.bought.label === '착용 해제',
    `${name}: buying 바다빛 탐험복 with seeded coins: ${shop.before} -> ${shop.bought.coins}, worn by the explorer, wallet / HUD / save agree (${JSON.stringify(shop.bought)})`);
  check(shop.off.coins === shop.bought.coins && shop.off.worn === 'default' && shop.off.actor === 'default' && shop.off.label === '착용하기', `${name}: pressed again it comes off, coins unchanged (${JSON.stringify(shop.off)})`);
  check(shop.poor.cape && !shop.poor.ocean, `${name}: with 50 coins 햇살 망토 is disabled, the owned one is not`);
  check(shop.who.state === 'raccoon' && shop.who.actor === 'raccoon' && shop.who.pressed === 'true' && shop.back === 'explorer', `${name}: choosing 귀여운 라쿤 changes the explorer at once (${JSON.stringify(shop.who)})`);
  // 설정: time, camera, motion, speed take effect and are saved; the reset asks again in the page, then cancels
  const set = await page.evaluate(() => {
    const W = window.__hs3d.world, press = (k, v) => document.querySelector(`[data-setting="${k}"] [data-value="${v}"]`).click();
    document.getElementById('tab-settings').click();
    press('time', 'night'); press('camera', 'follow'); press('motion', 'off'); press('speed', '1.4'); press('movement', 'free');
    const saved = JSON.parse(localStorage.getItem('hongseong-adventure-v1')), extra = JSON.parse(localStorage.getItem('hongseong-3d-v1'));
    const r = { time: W.timeKey, cam: W.cam.mode, reduce: document.documentElement.classList.contains('reduce-motion'), actors: W.actors.reduced, speed: W.player.speedSetting, move: W.player.movementMode, saved: [saved.motion, saved.speed, saved.movementMode, extra.time, extra.camera], pressed: document.querySelector('[data-setting="time"] [data-value="night"]').getAttribute('aria-pressed') };
    press('time', 'day'); press('camera', 'tilt'); press('motion', 'on'); press('speed', '1'); press('movement', 'roads');
    r.after = [W.timeKey, W.cam.mode, document.documentElement.classList.contains('reduce-motion'), W.player.speedSetting, W.player.movementMode];
    return r;
  });
  check(set.time === 'night' && set.cam === 'follow' && set.reduce && set.actors && set.speed === 1.4 && set.move === 'free' && set.pressed === 'true' && JSON.stringify(set.saved) === JSON.stringify([false, 1.4, 'free', 'night', 'follow']) && JSON.stringify(set.after) === JSON.stringify(['day', 'tilt', false, 1, 'roads']),
    `${name}: 설정 time / camera / motion / speed / movement take effect live and are saved (${JSON.stringify(set)})`);
  const reset = await page.evaluate(() => { document.getElementById('reset-progress').click(); const box = document.getElementById('reset-confirm'); return { shown: !box.hidden, focus: document.activeElement?.id }; });
  await sleep(300);
  await checkUi(page, name, 'menu reset confirm', touch);
  await checkMenuLayout(page, name, 'reset confirm');
  await shot('menu-reset-confirm');
  const cancelled = await page.evaluate(() => { document.getElementById('cancel-reset').click(); return { hidden: document.getElementById('reset-confirm').hidden, coins: window.__hs3d.world.state.coins }; });
  check(reset.shown && reset.focus === 'backup-first' && cancelled.hidden && cancelled.coins === 50, `${name}: 기록 초기화 asks again in the page (focus on 파일 저장) and 취소 keeps the progress`);
  // fix wave M5: a reset this device cannot write (storage blocked or full) reloads nothing and says so
  const blocked = await page.evaluate(async () => {
    const W = window.__hs3d.world, set = Storage.prototype.setItem, before = localStorage.getItem('hongseong-adventure-v1');
    window.__stillHere = true;
    Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };
    try {
      document.getElementById('reset-progress').click(); document.getElementById('confirm-reset').click();
      await new Promise((r) => setTimeout(r, 600));
    } finally { Storage.prototype.setItem = set; }
    const st = document.getElementById('records-status');
    return { here: window.__stillHere === true, status: st.textContent, warn: st.classList.contains('warn'), confirm: !document.getElementById('reset-confirm').hidden, focus: document.activeElement?.id, resetting: !!W.resetting, same: localStorage.getItem('hongseong-adventure-v1') === before, coins: W.state.coins };
  });
  check(blocked.here && blocked.status === '이 기기에 저장하지 못했어요.' && blocked.warn && !blocked.confirm && blocked.focus === 'reset-progress' && !blocked.resetting && blocked.same && blocked.coins === 50,
    `${name}: a reset that cannot be written keeps the progress, keeps saving and says 이 기기에 저장하지 못했어요. (${JSON.stringify(blocked)})`);
  // fix wave M3: 이어하기 파일 불러오기 sits beside 이 기기 기록 초기화 (spec 5.1) and opens the 수첩 at its file chooser
  const row = await page.evaluate(() => { document.getElementById('records-status').scrollIntoView({ block: 'nearest' }); const a = document.getElementById('reset-progress').getBoundingClientRect(), b = document.getElementById('settings-load-save'), r = b.getBoundingClientRect(); return { label: b.textContent, same: b.parentElement === document.getElementById('reset-progress').parentElement, beside: Math.abs(r.top - a.top) < 2 || r.top >= a.bottom - 1 }; });
  await checkUi(page, name, 'menu records', touch);
  await checkMenuLayout(page, name, 'records');
  await sleep(300);
  await shot('menu-records');
  // (Playwright intercepts the chooser only once its listener has been set up: listen first, then press; the chosen
  // file then asks in the 수첩 as its own button's would, and 취소 there keeps the progress)
  let chooser = null;
  const onChooser = (c) => { chooser = c; };
  page.on('filechooser', onChooser);
  await sleep(1500);
  await page.click('#settings-load-save');
  for (let i = 0; i < 80 && !chooser; i++) await sleep(100);
  page.off('filechooser', onChooser);
  const picked = await page.evaluate(() => ({ tab: document.getElementById('tab-journal').getAttribute('aria-selected'), pane: !document.getElementById('pane-journal').hidden, focus: document.activeElement?.id }));
  if (chooser) await chooser.setFiles({ name: '홍성모험수첩_이어하기.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...freshState(), discovered: ['library'] })) });
  await page.waitForFunction(() => !document.getElementById('import-confirm').hidden, null, { timeout: 10000, polling: 100 }).catch(() => {});
  picked.ask = await page.evaluate(() => { const r = { asked: !document.getElementById('import-confirm').hidden, focus: document.activeElement?.id, coins: window.__hs3d.world.state.coins }; document.getElementById('cancel-import').click(); return r; });
  check(row.label === '이어하기 파일 불러오기' && row.same && row.beside && !!chooser && picked.tab === 'true' && picked.pane && picked.focus === 'load-save' && picked.ask.asked && picked.ask.focus === 'confirm-import' && picked.ask.coins === 50,
    `${name}: 설정 › 기록 has 이어하기 파일 불러오기 beside 처음부터; it opens the 수첩 at its file chooser, and a chosen file asks there (${JSON.stringify({ ...row, chooser: !!chooser, ...picked })})`);
  await page.evaluate(() => { document.getElementById('tab-settings').click(); document.getElementById('records-status').textContent = ''; });
  // into play: the primary button
  const play = await page.evaluate(() => { document.getElementById('menu-go').click(); return { open: !document.getElementById('menu').hidden, paused: window.__hs3d.ctl.paused(), screen: window.__hs3d.ctl.screen, focus: document.activeElement?.id, hudInert: document.querySelector('.hud-br').inert, hud: getComputedStyle(document.querySelector('.hud-br')).visibility }; });
  check(!play.open && !play.paused && play.screen === 'play' && play.focus === 'c' && !play.hudInert && play.hud === 'visible', `${name}: 탐방 시작 closes the title into play, focus back on the map (${JSON.stringify(play)})`);
  // the home button opens the same menu (이어하기); Escape closes it
  await sleep(400);
  const home = await page.evaluate(() => { document.getElementById('home-btn').click(); return { open: !document.getElementById('menu').hidden, paused: window.__hs3d.ctl.paused(), screen: window.__hs3d.ctl.screen, go: document.getElementById('menu-go').textContent }; });
  await page.keyboard.press('Escape');
  const esc = await page.evaluate(() => ({ open: !document.getElementById('menu').hidden, paused: window.__hs3d.ctl.paused() }));
  check(home.open && home.paused && home.screen === 'play' && home.go === '이어하기' && !esc.open && !esc.paused, `${name}: the home button opens the menu (${home.go}) and Escape closes it into play`);
  // a mission's 출발 closes the menu and heads for it
  const go = await page.evaluate(() => {
    document.getElementById('home-btn').click(); document.getElementById('tab-missions').click();
    const b = document.querySelector('#pane-missions [data-mission]:not([disabled])'), W = window.__hs3d.world;
    if (!b) return null;
    b.click();
    const r = { id: b.dataset.mission, open: !document.getElementById('menu').hidden, paused: W.ctl.paused(), target: !!W.target, active: W.state.dailyQuests?.active };
    W.target = null; W.player.route = null;
    return r;
  });
  check(!!go && !go.open && !go.paused && go.target && go.active === go.id, `${name}: a mission's 출발 closes the menu and heads there (${JSON.stringify(go)})`);
}

// Waits for __hs3d.ready after a reload (the note check, the import), then for the ground to stream in again.
async function waitReady(page, name, when) {
  let ok = false;
  try { await page.waitForFunction(() => window.__hs3d && window.__hs3d.ready === true, null, { timeout: READY_MS, polling: 500 }); ok = true; } catch {}
  check(ok, `${name}: ready again ${when}`);
  if (ok) await checkBootFacing(page, name, when);
  if (ok) await page.waitForFunction(() => window.__hs3d.info().groundLevels >= 2, null, { timeout: 120000, polling: 1000 }).catch(() => {});
  return ok;
}

// The 수첩 pane's layout: none of its blocks, stat cells, filter buttons, cards or file buttons overlap one another
// (overlaps() as ui/dom.js), and every card's text stays inside its card.
async function checkJournalLayout(page, name, where) {
  const r = await page.evaluate(() => {
    const pane = document.getElementById('pane-journal'), bad = [], out = [];
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const label = (e) => `${e.id || e.dataset.place || e.dataset.filter || e.className || e.tagName}`;
    const parts = [...pane.querySelectorAll(':scope > *, .tally > div, .j-filters button, .j-card, .j-actions > *')]
      .map((e) => [e, e.getBoundingClientRect()]).filter(([e, q]) => q.width > 0 && q.height > 0 && getComputedStyle(e).display !== 'none');
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const [a, ra] = parts[i], [b, rb] = parts[j];
      if (!a.contains(b) && !b.contains(a) && overlaps(ra, rb)) bad.push(`${label(a)} / ${label(b)}`);
    }
    for (const c of pane.querySelectorAll('.j-card')) {
      const q = c.getBoundingClientRect();
      for (const k of c.querySelectorAll('*')) { const e = k.getBoundingClientRect(); if (e.left < q.left - 0.5 || e.right > q.right + 0.5 || e.top < q.top - 0.5 || e.bottom > q.bottom + 0.5) out.push(`${c.dataset.place} ${k.className}`); }
    }
    return { parts: parts.length, bad: bad.slice(0, 5), nBad: bad.length, out: out.slice(0, 5), nOut: out.length };
  });
  check(r.nBad === 0 && r.nOut === 0, `${name} journal ${where}: ${r.parts} parts, none overlapping, every card's text inside its card${r.nBad ? ' — overlap: ' + r.bad.join(', ') : ''}${r.nOut ? ' — outside: ' + r.out.join(', ') : ''}`);
}

// The place dialog's layout in its current view (story, sources, quiz, reward): the panel inside the screen; its picture,
// header, body and footer, the header's tag / name / line / close button and every footer button inside the panel and
// clear of one another (overlaps() as ui/dom.js; parts nested in one another do not count); the scrolling body keeps
// at least three lines of room.
async function checkPlaceLayout(page, name, where) {
  const r = await page.evaluate(() => {
    const panel = document.getElementById('place-panel'), P = panel.getBoundingClientRect(), bad = [], out = [];
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const inside = (q, o) => q.left >= o.left - 0.5 && q.right <= o.right + 0.5 && q.top >= o.top - 0.5 && q.bottom <= o.bottom + 0.5;
    const label = (e) => e.id || String(e.className).split(' ')[0] || e.tagName;
    const parts = [...panel.querySelectorAll('#place-hero, .place-main > header, #place-body, #place-footer, header .titles > *, #place-close, #place-footer > :not(.spacer)')]
      .map((e) => [e, e.getBoundingClientRect()]).filter(([e, q]) => q.width > 0 && q.height > 0 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden');
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const [a, ra] = parts[i], [b, rb] = parts[j];
      if (!a.contains(b) && !b.contains(a) && overlaps(ra, rb)) bad.push(`${label(a)} / ${label(b)}`);
    }
    const screen = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    if (!inside(P, screen)) out.push('panel');
    for (const [e, q] of parts) if (!inside(q, P)) out.push(label(e));
    return { view: panel.dataset.view, parts: parts.length, bad: bad.slice(0, 6), nBad: bad.length, out, body: Math.round(document.getElementById('place-body').clientHeight) };
  });
  check(r.nBad === 0 && r.out.length === 0 && r.body >= 72, `${name} place ${where} (${r.view}): ${r.parts} parts inside the panel and screen, none overlapping, body ${r.body} px tall${r.nBad ? ' — overlap: ' + r.bad.join(', ') : ''}${r.out.length ? ' — outside: ' + r.out.join(', ') : ''}`);
}

// Records every sound the game asks for (ctl.sound is the controller's object, shared with the place dialog).
async function watchSounds(page) {
  await page.evaluate(() => {
    window.__sounds = [];
    const s = window.__hs3d.ctl.sound;
    if (s.__watched) return;
    const play = s.play;
    s.play = function (kind) { window.__sounds.push(kind); return play.call(this, kind); };
    s.__watched = true;
  });
}

// The 수첩 (ui/journal.js) at this viewport. A found place (quiz solved), a worn stamp and 수첩 colour are seeded; the
// HUD's discovery chip opens the menu at the 수첩 tab; every filter shows its cards (sizes, fonts, layout); a found
// place replays its story without counting as an arrival, a story-only place opens its story and is found by it (the
// 2D visit; goTo one does the same), and a place not found yet becomes the walk target (all three close the menu); the
// note is saved as it is typed and is there after a reload;
// both downloads are the 2D files; the import refuses an oversized, a broken and a version 2 file with the 2D
// messages (progress untouched), asks before a good one (취소 keeps the progress), then replaces it and reloads.
const JOURNAL_FILTERS = [['all', '전체'], ['found', '발견'], ['heritage', '역사'], ['daily', '생활']];
const FILTER_COUNT = { all: PLACES.length, heritage: PLACES.filter((p) => ['heritage', 'intangible'].includes(p.type)).length, daily: PLACES.filter((p) => ['daily', 'public'].includes(p.type)).length };
const NOTE = '홍주읍성을 친구에게 소개하고 싶어요. 성곽 길을 따라 걸으면 옛날 이야기가 들리거든요!';
const rgb = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
async function downloadOf(page, id) {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.evaluate((b) => document.getElementById(b).click(), id)]);
  return { name: d.suggestedFilename(), text: fs.readFileSync(await d.path(), 'utf8'), status: await page.evaluate(() => document.getElementById('journal-status').textContent) };
}
async function checkJournal(page, name, spec, shot) {
  const touch = !!spec.touch;
  await page.evaluate(() => {
    const W = window.__hs3d.world, S = W.state;
    window.__hs3d.closeDialogs(); W.target = null;
    if (!S.discovered.includes('library')) S.discovered.push('library');
    if (!S.solved.includes('library')) S.solved.push('library');
    S.equipped.stamp = 'heart'; S.equipped.journal = 'ocean';
  });
  await sleep(500);
  await checkUi(page, name, 'discovery chip', touch);
  // from the HUD chip
  const open = await page.evaluate(() => { const b = document.getElementById('found-btn'), label = b.getAttribute('aria-label'); b.click(); return { label, open: !document.getElementById('menu').hidden, paused: window.__hs3d.ctl.paused(), tab: document.getElementById('tab-journal').getAttribute('aria-selected'), pane: !document.getElementById('pane-journal').hidden, focus: document.activeElement?.id }; });
  check(open.open && open.paused && open.tab === 'true' && open.pane && open.focus === 'tab-journal' && /^발견 \d+ \/ \d+, 발견 수첩 열기$/.test(open.label), `${name}: the discovery chip ("${open.label}") opens the menu at the 수첩 tab (${JSON.stringify(open)})`);
  // the worn stamp on a found card, the worn 수첩 colour on the cards and the table
  const look = await page.evaluate(() => { document.querySelector('#pane-journal [data-filter="all"]').click(); const c = document.querySelector('#journal-list [data-place="library"]'); return { stamp: c.querySelector('.j-stamp')?.textContent, border: getComputedStyle(c).borderTopColor, journal: document.getElementById('pane-journal').dataset.journal, stripe: getComputedStyle(document.querySelector('#pane-journal .tally')).boxShadow }; });
  check(look.stamp === `${STAMPS.heart} 이야기 완성` && look.journal === 'ocean' && look.border === rgb(JOURNALS.ocean) && look.stripe.includes(rgb(JOURNALS.ocean)), `${name}: found cards wear the stamp (${look.stamp}) and the 수첩 colour edges the cards and the table (${JSON.stringify(look)})`);
  // every filter
  for (const [f, label] of JOURNAL_FILTERS) {
    const v = await page.evaluate((f) => {
      document.querySelector(`#pane-journal [data-filter="${f}"]`).click();
      const cards = [...document.querySelectorAll('#journal-list .j-card')];
      return { pressed: [...document.querySelectorAll('#pane-journal [data-filter][aria-pressed="true"]')].map((b) => b.dataset.filter).join(), ids: cards.map((c) => c.dataset.place), found: window.__hs3d.world.state.discovered.slice() };
    }, f);
    const want = f === 'found' ? PLACES.filter((p) => v.found.includes(p.id)).map((p) => p.id) : null;
    check(v.pressed === f && (want ? JSON.stringify(v.ids) === JSON.stringify(want) : v.ids.length === FILTER_COUNT[f]), `${name}: 수첩 filter ${label} shows ${v.ids.length} cards (${want ? want.length : FILTER_COUNT[f]} expected)`);
    await sleep(250);
    await checkUi(page, name, `journal ${label}`, touch);
    await checkJournalLayout(page, name, label);
    await shot(`menu-journal-${f}`);
  }
  // a found place: its story as a replay (no arrival, the menu closed first)
  const replay = await page.evaluate(() => {
    const W = window.__hs3d.world, n = W.state.discovered.length;
    document.querySelector('#pane-journal [data-filter="all"]').click();
    document.querySelector('#journal-list [data-place="library"]').click();
    const r = { menu: !document.getElementById('menu').hidden, kind: W.ctl.dialog?.kind, place: W.dialog.isOpen ? W.dialog.place?.id : null, physical: W.ctl.dialog?.data?.physical, paused: W.ctl.paused(), same: W.state.discovered.length === n };
    window.__hs3d.closeDialogs();
    return r;
  });
  check(!replay.menu && replay.kind === 'place' && replay.place === 'library' && replay.physical === false && replay.paused && replay.same, `${name}: a found card closes the menu and replays the place's story, not as an arrival (${JSON.stringify(replay)})`);
  // a story-only place, not found: its story too, and opening it finds it (P19, the 2D visit)
  const [remote, remote2] = PLACES.filter((p) => p.remote).map((p) => p.id);
  const story = await page.evaluate((id) => {
    const W = window.__hs3d.world, before = W.state.discovered.includes(id);
    document.getElementById('found-btn').click();
    document.querySelector(`#journal-list [data-place="${id}"]`).click();
    const r = { before, menu: !document.getElementById('menu').hidden, place: W.dialog.isOpen ? W.dialog.place?.id : null, physical: W.ctl.dialog?.data?.physical, found: W.state.discovered.includes(id) };
    window.__hs3d.closeDialogs();
    return r;
  }, remote);
  check(!story.before && !story.menu && story.place === remote && story.physical === false && story.found, `${name}: a story-only card (${remote}) opens its story and finds it (${JSON.stringify(story)})`);
  // P19: heading for a story-only place (it has no point on the map) opens its story instead of setting a target
  const told = await page.evaluate((id) => {
    const W = window.__hs3d.world;
    W.target = null;
    const ok = W.ctl.goTo(id);
    const r = { ok, place: W.dialog.isOpen ? W.dialog.place?.id : null, physical: W.ctl.dialog?.data?.physical, target: !!W.target, found: W.state.discovered.includes(id) };
    window.__hs3d.closeDialogs();
    return r;
  }, remote2);
  check(told.ok && told.place === remote2 && told.physical === false && !told.target && told.found, `${name}: goTo a story-only place (${remote2}) opens its story with no walk target (${JSON.stringify(told)})`);
  // a mapped place not found yet: the menu closes into play and the explorer heads there
  const away = PLACES.find((p) => !p.remote && p.id !== 'library').id;
  const go = await page.evaluate((id) => {
    const W = window.__hs3d.world;
    document.getElementById('found-btn').click();
    if (W.state.discovered.includes(id)) return { skip: true };
    document.querySelector(`#journal-list [data-place="${id}"]`).click();
    const r = { menu: !document.getElementById('menu').hidden, paused: W.ctl.paused(), target: !!W.target };
    W.target = null; W.player.route = null;
    return r;
  }, away);
  check(!go.skip && !go.menu && !go.paused && go.target, `${name}: a card not found yet (${away}) closes the menu into play and heads there (${JSON.stringify(go)})`);
  await page.evaluate(() => { const S = window.__hs3d.world.state; S.equipped.stamp = 'default'; S.equipped.journal = 'default'; });
  // the note: at most 1000 characters, saved as it is typed
  await page.evaluate(() => { document.getElementById('found-btn').click(); document.getElementById('journal-note').scrollIntoView({ block: 'center' }); });
  await page.fill('#journal-note', '가'.repeat(1200));
  const long = await page.evaluate(() => window.__hs3d.world.state.note.length);
  await page.fill('#journal-note', NOTE);
  const typed = await page.evaluate(() => ({ state: window.__hs3d.world.state.note, saved: JSON.parse(localStorage.getItem('hongseong-adventure-v1')).note }));
  check(long <= 1000 && typed.state === NOTE && typed.saved === NOTE, `${name}: the note keeps at most 1000 characters (${long}) and is saved as it is typed`);
  await sleep(250);
  await checkUi(page, name, 'journal note', touch);
  await checkJournalLayout(page, name, 'note');
  await shot('menu-journal-note');
  // the two downloads: the 2D result text (BOM, counts, the found place, the note) and the 2D save file
  const result = await downloadOf(page, 'export-result');
  check(result.name === '홍성모험수첩_탐방결과.txt' && result.text.startsWith('\uFEFF홍성 모험 수첩 · 나의 탐방 결과') && /\n발견: \d+ \/ 241곳\n/.test(result.text) && result.text.includes('- 충남도서관 (홍성군 홍북읍) · 퀴즈 완료') && result.text.includes(NOTE) && result.status === '탐방 결과를 내려받았어요.', `${name}: 결과 내려받기 saves ${result.name} with the BOM, the found place and the note ("${result.status}")`);
  const saveDl = await downloadOf(page, 'export-save');
  let saved = null; try { saved = JSON.parse(saveDl.text); } catch {}
  check(saveDl.name === '홍성모험수첩_이어하기.json' && saved?.version === 1 && saved.note === NOTE && saved.discovered.includes('library') && saveDl.status === '이어하기 파일을 저장했어요.', `${name}: 이어하기 파일 저장 saves ${saveDl.name} in the 2D format ("${saveDl.status}")`);
  // the note is there after a reload
  await page.reload({ waitUntil: 'load' });
  if (!await waitReady(page, name, 'after a reload')) return false;
  const kept = await page.evaluate(() => { document.getElementById('tab-journal').click(); return { note: document.getElementById('journal-note').value, go: document.getElementById('menu-go').textContent }; });
  check(kept.note === NOTE && kept.go === '이어하기', `${name}: the note is still there after a reload (title "${kept.go}")`);
  // 이어하기 파일 불러오기: refused files leave the progress as it was
  const progress = () => page.evaluate(() => { const S = window.__hs3d.world.state; return JSON.stringify([S.discovered, S.solved, S.coins, S.owned, S.equipped, S.note]); });
  const before = await progress();
  for (const [file, want] of [[{ name: 'big.json', buffer: Buffer.alloc(200001, 32) }, '이어하기 파일이 너무 커요. 올바른 JSON 파일을 선택해 주세요.'],
    [{ name: 'broken.json', buffer: Buffer.from('{"version":1,"discovered":[') }, '이어하기 파일을 읽지 못했어요. 이 게임에서 저장한 JSON 파일인지 확인해 주세요.'],
    [{ name: 'v2.json', buffer: Buffer.from(JSON.stringify({ ...freshState(), version: 2 })) }, '이어하기 파일을 읽지 못했어요. 이 게임에서 저장한 JSON 파일인지 확인해 주세요.']]) {
    await page.evaluate(() => { document.getElementById('journal-status').textContent = ''; });
    await page.setInputFiles('#journal-file', { mimeType: 'application/json', ...file });
    await page.waitForFunction(() => document.getElementById('journal-status').textContent, null, { timeout: 10000, polling: 100 }).catch(() => {});
    const r = await page.evaluate(() => ({ status: document.getElementById('journal-status').textContent, warn: document.getElementById('journal-status').classList.contains('warn'), asked: !document.getElementById('import-confirm').hidden }));
    r.same = await progress() === before;
    check(r.status === want && r.warn && !r.asked && r.same, `${name}: importing ${file.name} is refused ("${r.status}") and the progress is untouched`);
  }
  // a good 2D save: asked first; 취소 keeps the progress
  const incoming = { ...freshState(), discovered: ['hongju', 'library', 'namdang'], note: '파일에서 불러온 메모예요.' };
  const good = { name: '홍성모험수첩_이어하기.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(incoming, null, 2)) };
  await page.setInputFiles('#journal-file', good);
  await page.waitForFunction(() => !document.getElementById('import-confirm').hidden, null, { timeout: 10000, polling: 100 }).catch(() => {});
  const ask = await page.evaluate(() => ({ text: document.querySelector('#import-confirm p').textContent, focus: document.activeElement?.id }));
  check(ask.text === '파일에는 3곳의 발견 기록이 있어요.현재 기기의 기록을 이 파일로 바꿀까요?' && ask.focus === 'confirm-import', `${name}: a good 이어하기 file asks first ("${ask.text}", focus on ${ask.focus})`);
  await sleep(300);
  await checkUi(page, name, 'journal import confirm', touch);
  await checkJournalLayout(page, name, 'import confirm');
  await shot('menu-journal-import');
  const cancel = await page.evaluate(() => { document.getElementById('cancel-import').click(); return { hidden: document.getElementById('import-confirm').hidden, focus: document.activeElement?.id }; });
  cancel.same = await progress() === before;
  check(cancel.hidden && cancel.focus === 'load-save' && cancel.same, `${name}: 취소 keeps the progress (${JSON.stringify(cancel)})`);
  // fix wave M5: accepted, but this device cannot write it (storage blocked or full): no reload, the progress stays, the
  // 수첩 says so
  await page.setInputFiles('#journal-file', good);
  await page.waitForFunction(() => !document.getElementById('import-confirm').hidden, null, { timeout: 10000, polling: 100 }).catch(() => {});
  const unwritten = await page.evaluate(async () => {
    const W = window.__hs3d.world, set = Storage.prototype.setItem;
    window.__stillHere = true;
    Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };
    try { document.getElementById('confirm-import').click(); await new Promise((r) => setTimeout(r, 600)); } finally { Storage.prototype.setItem = set; }
    const st = document.getElementById('journal-status');
    return { here: window.__stillHere === true, status: st.textContent, warn: st.classList.contains('warn'), asked: !document.getElementById('import-confirm').hidden, focus: document.activeElement?.id, resetting: !!W.resetting };
  });
  unwritten.same = await progress() === before;
  check(unwritten.here && unwritten.status === '이 기기에 저장하지 못했어요.' && unwritten.warn && !unwritten.asked && unwritten.focus === 'load-save' && !unwritten.resetting && unwritten.same,
    `${name}: an accepted file this device cannot write keeps the progress, keeps saving and says 이 기기에 저장하지 못했어요. (${JSON.stringify(unwritten)})`);
  // accepted: the file's progress replaces this device's and the game reloads with it
  await page.setInputFiles('#journal-file', good);
  await page.waitForFunction(() => !document.getElementById('import-confirm').hidden, null, { timeout: 10000, polling: 100 }).catch(() => {});
  await Promise.all([page.waitForEvent('load', { timeout: 60000 }), page.evaluate(() => document.getElementById('confirm-import').click()).catch(() => {})]);
  if (!await waitReady(page, name, 'after the import')) return false;
  const after = await page.evaluate(() => { document.getElementById('tab-journal').click(); const S = window.__hs3d.world.state, st = JSON.parse(localStorage.getItem('hongseong-adventure-v1')); return { found: S.discovered.slice().sort(), note: S.note, field: document.getElementById('journal-note').value, stored: st.discovered.slice().sort(), storedNote: st.note }; });
  const want = incoming.discovered.slice().sort();
  check(JSON.stringify(after.found) === JSON.stringify(want) && JSON.stringify(after.stored) === JSON.stringify(want) && after.note === incoming.note && after.field === incoming.note && after.storedNote === incoming.note, `${name}: 이 기록으로 이어하기 replaces the progress and reloads with it (${JSON.stringify(after)})`);
  await page.evaluate(() => document.getElementById('menu-go').click());   // into play for the rest of the run
  return true;
}

// The HUD's own pieces: the mission card folded and open, the vehicle picker (and a choice through it), the minimap
// drawing, and the 탐방 button: dimmed with a toast away from places, opening the place in reach next to one.
async function checkHud(page, name, spec, shot) {
  const touch = !!spec.touch;
  await page.evaluate(() => { const W = window.__hs3d.world; W.target = null; window.__hs3d.closeDialogs(); window.__hs3d.setMode('walk'); });
  await sleep(2900);   // the mode toast fades
  for (let i = 0; i < 2; i++) {
    const open = await page.evaluate(() => { const t = document.getElementById('mission-toggle'); t.click(); return t.getAttribute('aria-expanded') === 'true'; });
    await sleep(400);
    const card = await page.evaluate(() => ({ title: document.getElementById('mission-title').textContent, body: !document.getElementById('mission-body').hidden, go: !document.getElementById('mission-go').hidden }));
    check(card.title.length > 0 && card.body === open, `${name}: mission card ${open ? 'opens' : 'folds'} ("${card.title}")`);
    await checkUi(page, name, `mission card ${open ? 'open' : 'folded'}`, touch);
    await checkHudLayout(page, name, `mission card ${open ? 'open' : 'folded'}`);
    if (open) await shot('hud-mission-open'); else await shot('hud-mission-folded');
  }
  const pick = await page.evaluate(() => { document.getElementById('vehicle-btn').click(); const t = document.getElementById('travel'); return { open: !t.hidden, expanded: document.getElementById('vehicle-btn').getAttribute('aria-expanded') }; });
  check(pick.open && pick.expanded === 'true', `${name}: the 탈것 button opens the vehicle picker`);
  await sleep(300);
  await checkUi(page, name, 'vehicle picker open', touch);
  await checkHudLayout(page, name, 'vehicle picker open');
  await shot('hud-vehicle-picker');
  const chose = await page.evaluate(() => { document.querySelector('#travel [data-mode="bike"]').click(); return { mode: window.__hs3d.player.mode, closed: document.getElementById('travel').hidden, toast: document.getElementById('toast').textContent }; });
  check(chose.closed && (chose.mode === 'bike' || chose.toast.length > 0), `${name}: choosing 자전거 in the picker -> mode ${chose.mode}, picker closed`);
  await page.evaluate(() => window.__hs3d.setMode('walk'));
  // the minimap: the county picture is drawn (not one flat colour)
  await page.waitForFunction(() => window.__hs3d.world.minimap.ready, null, { timeout: 20000, polling: 300 }).catch(() => {});
  await sleep(600);
  const mm = await page.evaluate(() => {
    const c = document.getElementById('minimap-canvas'), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data;
    const colours = new Set();
    let painted = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { painted++; colours.add((d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | d[i + 2] >> 3); }
    return { w: c.width, painted: painted / (c.width * c.height || 1), colours: colours.size };
  });
  check(mm.w > 0 && mm.painted > 0.6 && mm.colours > 60, `${name}: minimap draws the county (${mm.w}px, ${(mm.painted * 100).toFixed(0)}% painted, ${mm.colours} colours)`);
  // 탐방 away from every place: dimmed, a toast on press, no dialog
  const away = await page.evaluate(async () => {
    const W = window.__hs3d.world, far = (x, y) => W.places.every((p) => Math.hypot(p.point[0] - x, p.point[1] - y) > 1200);
    let spot = null;   // dry land at least 1.2 km from every place
    for (let y = 3000; y < 24000 && !spot; y += 1000) for (let x = 3000; x < 32000 && !spot; x += 1000) if (far(x, y) && !W.waterGuard.blocked([x, y])) spot = [x, y];
    window.__hs3d.closeDialogs(); window.__hs3d.setMode('walk');
    if (spot) window.__hs3d.teleport(spot[0], spot[1]);
    await new Promise((r) => setTimeout(r, 2900));   // the mode toast fades first
    const b = document.getElementById('visit-btn');
    b.click();
    return { dim: b.classList.contains('dim'), dialog: W.ctl.paused(), toast: document.getElementById('toast').classList.contains('show') ? document.getElementById('toast').textContent : '' };
  });
  if (away.dialog) await page.evaluate(() => window.__hs3d.closeDialogs());
  check(away.dim && !away.dialog && away.toast.length > 0, `${name}: 탐방 is dimmed away from places and answers with a toast ("${away.toast}")`);
  // 탐방 next to a place: opens that place as a visit
  const near = await page.evaluate(async () => {
    const W = window.__hs3d.world;
    for (const p of W.places) {
      if (p.ring) continue;
      window.__hs3d.closeDialogs();
      if (!window.__hs3d.teleport(p.point[0] + 8, p.point[1] + 8)) continue;
      await new Promise((r) => setTimeout(r, 700));
      const b = document.getElementById('visit-btn');
      if (b.classList.contains('dim')) continue;
      b.click();
      return { id: p.id, opened: W.dialog.isOpen ? W.dialog.place?.id : null };
    }
    return null;
  });
  check(!!near && near.opened === near.id, `${name}: 탐방 next to a place opens it (${near ? near.id + ' -> ' + near.opened : 'no place found'})`);
  await page.evaluate(() => window.__hs3d.closeDialogs());
}

// Records every big notice the HUD shows (title, line, whether it sits above the dialog scrim and inside the screen).
// Whenever the notice moves or changes, and every 80 ms, while it is visible together with an open dialog, checks that
// its title and line, taken at the largest size of their pop animation, do not overlap any readable part of the dialog:
// its controls and every element holding text of its own, each clipped to the scroll boxes it sits in. overlaps() as
// ui/dom.js: edges that only touch do not count.
async function watchNotices(page) {
  await page.evaluate(() => {
    if (window.__notices) { window.__notices.length = 0; window.__noticeCheck = { samples: 0, bad: [] }; return; }
    window.__notices = []; window.__noticeCheck = { samples: 0, bad: [] };
    const n = document.getElementById('notice');
    new MutationObserver(() => {
      if (!n.classList.contains('show') || n.dataset.reshow) return;   // a screenshot's re-show is checked, not counted
      const scrim = getComputedStyle(document.querySelector('.scrim')).zIndex;
      window.__notices.push({ title: n.querySelector('b').textContent, sub: n.querySelector('span').textContent, above: Number(getComputedStyle(n).zIndex) > Number(scrim), fits: n.scrollWidth <= innerWidth - 16 });
    }).observe(n, { attributes: true, attributeFilter: ['class'] });
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const CONTROL = new Set(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY']);
    const sample = () => {
      const dialog = document.querySelector('.scrim:not([hidden]) [role="dialog"]'), cs = getComputedStyle(n);
      if (!dialog || !n.classList.contains('show') || cs.visibility === 'hidden') return;
      // scale each part about the notice's centre from its current animation scale to the animation's peak
      const nr = n.getBoundingClientRect(), now = n.offsetWidth ? nr.width / n.offsetWidth : 1, k = (n.classList.contains('docked') ? 1.04 : 1.08) / (now || 1);
      const cx = (nr.left + nr.right) / 2, cy = (nr.top + nr.bottom) / 2;
      const parts = [n.querySelector('b'), n.querySelector('span')].filter((e) => e.textContent).map((e) => {
        const r = e.getBoundingClientRect();
        return { left: cx + (r.left - cx) * k, top: cy + (r.top - cy) * k, right: cx + (r.right - cx) * k, bottom: cy + (r.bottom - cy) * k };
      });
      window.__noticeCheck.samples++;
      for (const el of dialog.querySelectorAll('*')) {
        if (!CONTROL.has(el.tagName) && ![...el.childNodes].some((c) => c.nodeType === 3 && c.nodeValue.trim())) continue;
        let r = el.getBoundingClientRect();
        r = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
        for (let a = el.parentElement; a && a !== dialog.parentElement; a = a.parentElement) {
          const o = getComputedStyle(a);
          if (o.overflowX === 'visible' && o.overflowY === 'visible') continue;
          const c = a.getBoundingClientRect();
          r = { left: Math.max(r.left, c.left), top: Math.max(r.top, c.top), right: Math.min(r.right, c.right), bottom: Math.min(r.bottom, c.bottom) };
        }
        if (r.right <= r.left || r.bottom <= r.top) continue;
        for (const p of parts) if (overlaps(p, r)) {
          const what = `"${n.querySelector('b').textContent}" over ${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).split(' ')[0] : ''}("${el.textContent.trim().slice(0, 12)}")`;
          if (!window.__noticeCheck.bad.includes(what)) window.__noticeCheck.bad.push(what);
        }
      }
    };
    setInterval(sample, 80);
    new MutationObserver(() => queueMicrotask(sample)).observe(n, { attributes: true, attributeFilter: ['class', 'style'], childList: true, subtree: true, characterData: true });
    for (const sc of document.querySelectorAll('.scrim')) new MutationObserver(() => setTimeout(sample, 0)).observe(sc, { attributes: true, childList: true, subtree: true, characterData: true });
  });
}

// A screenshot of the big notice where it was placed: on SwiftShader a frame can outlast its whole 1.6 s pop, so once
// the HUD has let the last notice go (its 1.7 s timer, late under load), it is shown again in place (its docking and
// position stay on the element), held at full opacity for the shot, then let go again.
async function noticeShot(page, shot, file) {
  await page.waitForFunction(() => !document.getElementById('notice').classList.contains('show'), null, { timeout: 15000, polling: 100 }).catch(() => {});
  await page.evaluate(() => {
    const n = document.getElementById('notice');
    n.dataset.reshow = '1';
    n.classList.add('show');
    for (const a of n.getAnimations()) { a.pause(); a.currentTime = a.effect.getComputedTiming().duration * 0.4; }
  });
  if (process.env.SMOKE_DEBUG) console.log('  notice', file, await page.evaluate(() => { const n = document.getElementById('notice'), r = n.getBoundingClientRect(); return JSON.stringify({ cls: n.className, op: getComputedStyle(n).opacity, vis: getComputedStyle(n).visibility, anims: n.getAnimations().map((a) => a.animationName + ':' + a.playState + ':' + Math.round(a.currentTime)), rect: [r.left, r.top, r.width, r.height].map(Math.round), style: n.getAttribute('style') }); }));
  await shot(file);
  await page.evaluate(() => { const n = document.getElementById('notice'); n.classList.remove('show'); delete n.dataset.reshow; });
}

// 정답! / 다시 생각해 봐요 in the open place dialog: page to its quiz, answer wrong, then right.
async function quizNotices(page, name, shot, touch) {
  for (let i = 0; i < 10; i++) {
    const step = await page.evaluate(() => {
      if (document.querySelector('#place-body .quiz .options button')) return 'quiz';
      const b = document.querySelector('#place-footer .btn.primary');
      if (!b || !/다음|퀴즈/.test(b.textContent)) return 'none';
      b.click(); return 'next';
    });
    if (step !== 'next') break;
    await sleep(300);
  }
  const quiz = await page.evaluate(() => ({ view: document.getElementById('place-panel').dataset.view, options: document.querySelectorAll('#place-body .quiz .options button').length, kick: document.querySelector('#place-body .q-kick')?.textContent, later: document.getElementById('later')?.textContent, reread: document.getElementById('reread')?.textContent }));
  check(quiz.view === 'quiz' && quiz.options === 3 && /^발견 퀴즈 · /.test(quiz.kick) && quiz.later === '나중에 풀기' && quiz.reread === '이야기 다시 보기', `${name}: the quiz shows three big options, ${quiz.later} and ${quiz.reread} (${JSON.stringify(quiz)})`);
  await checkUi(page, name, 'quiz', touch);
  await checkPlaceLayout(page, name, 'quiz');
  await shot('9d-quiz');
  // the feedback under the options: the hint after a wrong answer (red), the explanation after the right one (green)
  const answer = (right) => page.evaluate((right) => {
    const q = window.__hs3d.world.dialog.place?.quiz;
    const b = [...document.querySelectorAll('#place-body .quiz .options button')].find((o) => (Number(o.dataset.answer) === q?.answer) === right && !o.disabled);
    if (!b) return null;
    window.__sounds.length = 0;
    b.click();
    const fb = document.querySelector('#place-body .quiz .feedback');
    return { feedback: fb && !fb.hidden ? fb.textContent : '', tone: fb?.dataset.tone, hint: q.hint, explain: q.explain, sounds: window.__sounds.slice(), marked: b.classList.contains(right ? 'correct' : 'wrong'), locked: [...document.querySelectorAll('#place-body .quiz .options button')].every((o) => o.disabled), finish: document.getElementById('quiz-finish')?.textContent, focus: document.activeElement?.id };
  }, right);
  const wrong = await answer(false);
  check(!!wrong && wrong.feedback === '괜찮아, 다시 생각해 보자! ' + wrong.hint && wrong.tone === 'no' && wrong.marked && !wrong.locked && wrong.sounds.includes('retry'), `${name}: a wrong answer plays retry and shows the hint in red (${JSON.stringify(wrong && { ...wrong, hint: undefined, explain: undefined })})`);
  await sleep(450); if (wrong) await noticeShot(page, shot, '9b-quiz-wrong-notice');
  await sleep(1500);
  const right = await answer(true);
  check(!!right && right.feedback === right.explain && right.tone === 'ok' && right.marked && right.locked && right.sounds.includes('correct') && right.finish === '수첩에 정리하기 →' && right.focus === 'quiz-finish', `${name}: the right answer plays correct, shows the explanation in green and offers 수첩에 정리하기 → (${JSON.stringify(right && { ...right, hint: undefined, explain: undefined })})`);
  await sleep(450); if (right) await noticeShot(page, shot, '9c-quiz-right-notice');
  await sleep(1500);
  const seen = await page.evaluate(() => window.__notices.map((n) => n.title));
  check(!!wrong && !!right && seen.includes('다시 생각해 봐요') && seen.includes('정답!'), `${name}: a wrong and a right quiz answer show 다시 생각해 봐요 and 정답! (${seen.join(' / ')})`);
  await checkUi(page, name, 'quiz answered', touch);
  await checkPlaceLayout(page, name, 'quiz answered');
  await shot('9e-quiz-answered');
  return !!right;
}

// Tab and Shift+Tab move only among the open dialog's controls: never to the HUD, the menu or the page behind.
async function tabStaysIn(page, name, where) {
  const seen = [];
  for (const key of [...Array(14).fill('Tab'), ...Array(6).fill('Shift+Tab')]) {
    await page.keyboard.press(key);
    seen.push(await page.evaluate(() => { const a = document.activeElement; return { id: a?.id || a?.className || a?.tagName, inside: !!a?.closest('#place-dialog [role="dialog"]'), body: a === document.body || a === null } ; }));
  }
  const outside = seen.filter((s) => !s.inside && !s.body).map((s) => s.id);
  const visited = new Set(seen.filter((s) => s.inside).map((s) => s.id));
  check(outside.length === 0 && visited.size >= 2, `${name}: Tab stays inside the ${where} (${visited.size} controls visited${outside.length ? ' — reached ' + outside.join(', ') : ''})`);
}

// The bottom left of the picture is free of text (the hint and the map credit that lay there are in 설정 now).
// After a jump to a new spot the land close by is planted within a second or so of play, not after everything far away.
async function checkPlanting(page, name) {
  const r = await page.evaluate(async () => {
    const H = window.__hs3d, W = H.world, was = [W.player.x, W.player.y], q = W.byId.get('hongju').point, frame = () => new Promise((f) => requestAnimationFrame(f));
    H.closeDialogs(); H.setMode('walk'); H.teleport(q[0] + 2600, q[1] - 400); await frame(); await frame();
    let n = 2; for (; n < 90 && (W.greenery.bare || !W.greenery.count); n++) await frame();
    const out = { frames: n, things: W.greenery.count }; H.teleport(was[0], was[1]); H.closeDialogs(); return out;
  });
  check(r.frames <= 45 && r.things > 30, `${name}: trees and grass stand near a new spot after ${r.frames} frames (<= 45; ${r.things} of them)`);
}
async function checkCorner(page, name) {
  const r = await page.evaluate(() => {
    const H = window.__hs3d, W = H.world, at = (fx, fy) => { const e = document.elementFromPoint(innerWidth * fx, innerHeight * fy); return e ? e.id || e.className || e.tagName : null; };
    const spots = [[0.03, 0.97], [0.1, 0.95], [0.2, 0.97], [0.3, 0.93], [0.05, 0.85]].map(([x, y]) => at(x, y));
    W.ctl.open('menu', { tab: 'settings' });
    const how = document.getElementById('how-list'), credit = document.getElementById('credit'), seen = (e) => !!e && e.offsetParent !== null && e.getBoundingClientRect().height > 0;
    const out = { spots, how: seen(how) && how.children.length, credit: seen(credit), osm: /OpenStreetMap/.test(credit?.textContent || ''), corner: document.querySelectorAll('.corner, #credit-dock').length };
    H.closeDialogs();
    return out;
  });
  check(r.spots.every((e) => e === 'c') && r.corner === 0, `${name}: nothing lies over the picture in the bottom left (${r.spots.join(', ')})`);
  check(r.how >= 4 && r.credit && r.osm, `${name}: 설정 shows how to play and where the map comes from (${JSON.stringify(r)})`);
}

// Flying: the stick (touch) or the keys turn the plane the way they are pushed, 위로 and 아래로 (Space, Shift) change its
// height for as long as they are held, and the big button reads 내리기 and gets it down to the ground.
async function checkFlight(page, name, spec, shot) {
  const at = () => page.evaluate(() => { const W = window.__hs3d.world, p = W.player; return { x: p.x, y: p.y, h: p.h, head: p.heading, mode: p.mode, pending: p.pending, speed: p.speed }; });
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  await page.evaluate(() => { const H = window.__hs3d, W = H.world; H.closeDialogs(); H.teleport(...W.byId.get('hongju').point); H.setMode('slowplane'); });
  await page.waitForFunction(() => { const p = window.__hs3d.world.player; return p.mode === 'slowplane' && p.h - window.__hs3d.world.field.renderY(p.x, p.y) > 80; }, null, { timeout: 60000, polling: 200 }).catch(() => {});
  const look = await page.evaluate(() => { const seen = (id) => { const e = document.getElementById(id); return !e.hidden && e.offsetParent !== null; }; return { up: seen('fly-up'), down: seen('fly-down'), text: document.querySelector('#visit-btn .lbl').textContent, off: document.getElementById('visit-btn').getAttribute('aria-disabled') }; });
  check(look.up && look.down && look.text === '내리기' && look.off === 'false', `${name}: in a plane 위로, 아래로 and 내리기 are there (${JSON.stringify(look)})`);
  await checkUi(page, name, 'in the plane', spec.touch); await checkHudLayout(page, name, 'in the plane'); await shot('8b-plane');
  // left and right: seen from behind, the heading follows the push
  const turns = [];
  for (const [side, key, dx] of [['left', 'KeyA', -70], ['right', 'KeyD', 70]]) {
    await page.evaluate(() => { const W = window.__hs3d.world; W.player.heading = W.cam.yaw; W.player.turnRate = 0; });   // up the screen: on the tilted map the stick is a direction
    const a = await at();
    if (spec.touch) await page.evaluate(async (dx) => {
      const c = document.getElementById('c'), x = innerWidth * 0.2, y = innerHeight * 0.75, ev = (type, X, Y) => c.dispatchEvent(new PointerEvent(type, { pointerId: 61, pointerType: 'touch', isPrimary: true, clientX: X, clientY: Y, bubbles: true, cancelable: true }));
      ev('pointerdown', x, y); for (let i = 1; i <= 5; i++) ev('pointermove', x + dx * i / 5, y); await new Promise((f) => setTimeout(f, 1600)); ev('pointerup', x + dx, y);
    }, dx);
    else { await page.keyboard.down(key); await sleep(1600); await page.keyboard.up(key); }
    const b = await at(); turns.push({ side, by: +(wrap(b.head - a.head) * 180 / Math.PI).toFixed(0) });
  }
  check(turns[0].by < -8 && turns[1].by > 8, `${name}: the plane turns the way the ${spec.touch ? 'stick' : 'key'} is pushed (${turns.map((t) => `${t.side} ${t.by} deg`).join(', ')})`);
  // picked with the mouse, the height keys are the map's again, not the button's
  if (!spec.touch) {
    await page.click('#vehicle-btn'); await page.click('#travel [data-mode="slowplane"]');
    const f = await page.evaluate(() => ({ focus: document.activeElement?.id, open: !document.getElementById('travel').hidden }));
    await page.keyboard.press('Space');
    const g = await page.evaluate(() => !document.getElementById('travel').hidden);
    check(f.focus === 'c' && !f.open && !g, `${name}: after a vehicle is picked with the mouse the keys are the map's, and Space does not open the picker again (${JSON.stringify(f)}, ${g})`);
  }
  // up and down
  const lift = [];
  for (const [id, key] of [['fly-up', 'Space'], ['fly-down', 'ShiftLeft']]) {
    const a = await at();
    if (spec.touch) await page.evaluate(async (id) => { const b = document.getElementById(id), ev = (type) => b.dispatchEvent(new PointerEvent(type, { pointerId: 62, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true })); ev('pointerdown'); await new Promise((f) => setTimeout(f, 1600)); ev('pointerup'); }, id);
    else { await page.keyboard.down(key); await sleep(1600); await page.keyboard.up(key); }
    const b = await at(); lift.push(Math.round(b.h - a.h));
  }
  check(lift[0] > 5 && lift[1] < -5, `${name}: 위로 raises the plane and 아래로 lowers it (${lift.join(' m, ')} m)`);
  // down to the ground with the big button
  await page.click('#visit-btn');
  await page.waitForFunction(() => window.__hs3d.world.player.mode === 'walk' && !window.__hs3d.world.player.pending, null, { timeout: 60000, polling: 200 }).catch(() => {});
  const down = await page.evaluate(() => { const W = window.__hs3d.world, p = W.player; return { mode: p.mode, up: Math.round(p.h - W.field.renderY(p.x, p.y)), text: document.querySelector('#visit-btn .lbl').textContent, open: W.dialog.isOpen }; });
  check(down.mode === 'walk' && down.up < 3 && !down.open, `${name}: 내리기 lands and the explorer walks on (${JSON.stringify(down)})`);
  await page.evaluate(() => { const W = window.__hs3d.world; window.__hs3d.closeDialogs(); window.__hs3d.teleport(...W.world.start); });
  await sleep(600);
}

// Passing a place while driving does not stop anything: 탐방 lights up with the place's name. Pressing it stops player and
// car and opens the dialog, closing that fires nothing again, and the visit shows the big notice (도착! / 새로운 발견! /
// 직행 미션 성공! / 탐방 미션 완료!). The whole place dialog on the way: focus moves in,
// the story (the picture with its 2D kind label, the page count, 사진·자료 출처 and back), paging to the quiz, a wrong
// and a right answer, the reward (the coins and points this visit earned: discovery + quiz + mission bonus) with the
// coin sound, Tab kept inside, then 계속 탐방하기 closes into play with the focus back on the map.
async function driveArrival(page, name, shot, touch) {
  await watchNotices(page);
  await watchSounds(page);
  const drive = await page.evaluate(() => {
    const W = window.__hs3d.world;
    for (const p of W.places) {
      const n = W.graph.nearest(p.point[0], p.point[1], 120);
      if (!n || n.edge.len < 700) continue;
      const s0 = n.s > n.edge.len / 2 ? n.s - 320 : n.s + 320, at = W.graph.at(n.edge, s0);
      window.__hs3d.closeDialogs();
      if (!window.__hs3d.teleport(at[0], at[1])) continue;
      if (!window.__hs3d.setMode('car').ok) continue;
      W.target = [p.point[0], p.point[1]];
      return { id: p.id, coins: W.state.coins, xp: W.state.xp };
    }
    return null;
  });
  if (!drive) { check(false, `${name}: found a road-side place to drive to`); return; }
  const pass = await page.evaluate(async (id) => {
    const W = window.__hs3d.world, b = document.getElementById('visit-btn'), tag = document.getElementById('visit-tag'), t0 = performance.now(); let speed = 0;
    while (performance.now() - t0 < 60000 && !(W.passed && W.passed.place.id === id)) { speed = W.player.speed; if (W.dialog.isOpen) break; await new Promise((f) => requestAnimationFrame(f)); }
    const first = { passed: W.passed?.place.id ?? null, speed: W.player.speed, before: speed, open: W.dialog.isOpen, paused: W.ctl.paused(), tag: tag.hidden ? '' : tag.textContent, off: b.getAttribute('aria-disabled'), label: b.getAttribute('aria-label') };
    await new Promise((f) => setTimeout(f, 900));
    return { ...first, name: W.byId.get(id).name, short: W.byId.get(id).short || W.byId.get(id).name, later: { open: W.dialog.isOpen, paused: W.ctl.paused(), found: W.state.discovered.includes(id) } };
  }, drive.id);
  check(pass.passed === drive.id && !pass.open && !pass.paused && pass.speed > 1 && !pass.later.open && !pass.later.paused, `${name}: driving past ${drive.id} stops nothing and opens nothing (${JSON.stringify(pass)})`);
  check(pass.off === 'false' && pass.label.includes(pass.name) && pass.tag === pass.short, `${name}: 탐방 lights up and names the place passed ("${pass.tag}", "${pass.label}")`);
  await shot('8-pass-by');
  await page.evaluate(() => { window.__sounds.length = 0; });
  await page.click('#visit-btn');
  let opened = null;
  for (let i = 0; i < 40 && !opened; i++) {
    await sleep(250);
    opened = await page.evaluate(() => { const W = window.__hs3d.world; return W.dialog.isOpen ? { id: W.dialog.place?.id, speed: W.player.speed, carSpeed: W.player.car ? W.player.car.speed : null, hasCar: !!W.player.car, paused: W.ctl.paused(), focusIn: !!document.activeElement?.closest('#place-dialog [role="dialog"]'), focus: document.activeElement?.id } : null; });
  }
  check(!!opened && opened.hasCar && opened.paused, `${name}: pressing 탐방 there opens the place's dialog and pauses (${opened ? opened.id : 'never opened'})`);
  if (!opened) return;
  check(opened.focusIn && opened.focus === 'next-page', `${name}: focus moves into the place dialog, on 다음 이야기 (${opened.focus})`);
  await noticeShot(page, shot, '9-arrival-notice');
  const notices = await page.evaluate(() => window.__notices.slice());
  const arrival = notices.find((n) => ['도착!', '새로운 발견!', '직행 미션 성공!', '탐방 미션 완료!'].includes(n.title));
  check(!!arrival && arrival.above && arrival.fits, `${name}: the arrival shows the big notice beside the dialog (${notices.map((n) => n.title + (n.sub ? ' ' + n.sub : '')).join(' / ') || 'none'})`);
  await sleep(450);
  const still = await page.evaluate(() => { const W = window.__hs3d.world; return { speed: W.player.speed, carSpeed: W.player.car.speed, target: W.target }; });
  check(still.speed === 0 && still.carSpeed === 0 && !still.target, `${name}: player and car are at rest behind the dialog (${JSON.stringify(still)})`);
  await sleep(1200);   // the arrival notice runs out
  // the story: the picture (bundled, loaded) with the 2D kind label and caption, the tag, the page count, the tools
  await page.waitForFunction(() => { const i = document.getElementById('place-img'); return i && i.complete; }, null, { timeout: 20000, polling: 200 }).catch(() => {});
  const story = await page.evaluate(() => {
    const p = window.__hs3d.world.dialog.place, img = document.getElementById('place-img');
    return {
      view: document.getElementById('place-panel').dataset.view, kind: document.getElementById('place-kind').textContent, want: p.photo ? '실제 사진' : p.mediaType === 'map' ? '실제 지형 자료' : '이해를 돕는 삽화',
      caption: document.getElementById('place-caption').textContent, wantCaption: p.caption, img: img.naturalWidth, alt: img.alt, tag: document.getElementById('place-tag').textContent, area: p.area,
      page: document.querySelector('#place-body .page-num')?.textContent, pages: p.pages.length, speech: (() => { const t = document.createElement('template'); t.innerHTML = p.pages[0]; return document.querySelector('#place-body .speech')?.textContent === t.content.textContent; })(),
      prev: document.getElementById('previous-story')?.disabled, next: document.getElementById('next-page')?.textContent, read: document.getElementById('read-aloud')?.textContent,
      sources: document.getElementById('place-sources')?.textContent, wantSources: p.schoolStory ? '학교 사진·자료' : '사진·자료 출처',
    };
  });
  check(story.view === 'story' && story.kind === story.want && story.caption === story.wantCaption && story.img > 0 && story.alt === story.wantCaption && story.tag.startsWith(story.area + ' · ') && story.page === `1 / ${story.pages}` && story.speech
    && story.prev === true && story.next === '다음 이야기 →' && story.read === '▷ 설명 읽기' && story.sources === story.wantSources,
  `${name}: the story shows the picture (${story.img}px, "${story.kind} · ${story.caption}"), "${story.tag}", page ${story.page}, ← 이전 / ${story.next} / ${story.read} / ${story.sources}`);
  await checkUi(page, name, 'place story', touch);
  await checkPlaceLayout(page, name, 'story');
  await shot('9a-place-story');
  // 사진·자료 출처: the 2D sources (credit, links that open a new tab), back to the same page of the story
  const src = await page.evaluate(() => {
    window.__sounds.length = 0;
    document.getElementById('place-sources').click();
    const links = [...document.querySelectorAll('#place-body .src a')];
    return { view: document.getElementById('place-panel').dataset.view, links: links.length, safe: links.every((a) => /^https?:/.test(a.href) && a.target === '_blank' && /noopener/.test(a.rel)), origin: links.some((a) => a.textContent === '장소 자료 원문 ↗'), credit: document.querySelector('#place-body .src .pic-credit')?.textContent || '', back: document.getElementById('back-to-story')?.textContent, focus: document.activeElement?.id, sounds: window.__sounds.slice() };
  });
  check(src.view === 'sources' && src.links > 0 && src.safe && src.origin && src.credit.length > 0 && src.back === '이야기로 돌아가기' && src.focus === 'back-to-story' && src.sounds.includes('click'), `${name}: 사진·자료 출처 shows the credit and ${src.links} source links (new tab) with 이야기로 돌아가기 (${JSON.stringify(src)})`);
  await checkUi(page, name, 'place sources', touch);
  await checkPlaceLayout(page, name, 'sources');
  await shot('9s-place-sources');
  const back = await page.evaluate(() => { document.getElementById('back-to-story').click(); return { view: document.getElementById('place-panel').dataset.view, page: document.querySelector('#place-body .page-num')?.textContent, focus: document.activeElement?.id }; });
  check(back.view === 'story' && back.page === `1 / ${story.pages}` && back.focus === 'place-sources', `${name}: 이야기로 돌아가기 returns to the same page (${JSON.stringify(back)})`);
  // paging: 다음 이야기 -> ... -> 발견 퀴즈 -> (the quiz); ← 이전 steps back
  const paging = await page.evaluate(() => {
    const seen = [], P = () => document.querySelector('#place-body .page-num')?.textContent;
    window.__sounds.length = 0;
    document.getElementById('next-page').click(); seen.push(P());
    document.getElementById('previous-story').click(); seen.push(P());
    return { seen, sounds: window.__sounds.slice(), focus: document.activeElement?.id };
  });
  check(paging.seen[0] === `2 / ${story.pages}` && paging.seen[1] === `1 / ${story.pages}` && paging.sounds.filter((s) => s === 'click').length === 2, `${name}: 다음 이야기 and ← 이전 turn the pages with a click sound (${JSON.stringify(paging)})`);
  const answered = await quizNotices(page, name, shot, touch);
  const clear = await page.evaluate(() => ({ ...window.__noticeCheck }));
  check(clear.samples > 0 && clear.bad.length === 0, `${name}: the notice never covers the dialog's title, text or buttons (${clear.samples} samples with both visible${clear.bad.length ? ' — ' + clear.bad.join(', ') : ''})`);
  // the reward: what this visit earned in all (the state's own change since before the drive), the coin sound
  if (answered) {
    const reward = await page.evaluate(() => {
      const W = window.__hs3d.world;
      window.__sounds.length = 0;
      document.getElementById('quiz-finish').click();
      const num = (k) => document.querySelector(`#place-body .rv [data-num="${k}"] b`)?.textContent;
      return { view: document.getElementById('place-panel').dataset.view, coins: num('coins'), xp: num('xp'), stateCoins: W.state.coins, stateXp: W.state.xp, title: document.querySelector('#place-body .rv h3')?.textContent, journal: document.getElementById('reward-journal')?.textContent, go: document.getElementById('continue-walk')?.textContent, focus: document.activeElement?.id, sounds: window.__sounds.slice() };
    });
    const earned = { coins: reward.stateCoins - drive.coins, xp: reward.stateXp - drive.xp };
    check(reward.view === 'reward' && reward.coins === `+${earned.coins}` && reward.xp === `+${earned.xp}` && reward.title.length > 0 && reward.journal === '발견 수첩 보기' && reward.go === '계속 탐방하기' && reward.focus === 'continue-walk' && reward.sounds.includes('coin'),
      `${name}: the reward shows this visit's ${reward.coins} 금화 and ${reward.xp} 탐험 점수 (the save gained ${earned.coins} / ${earned.xp}) with the coin sound, 발견 수첩 보기 / 계속 탐방하기 (${JSON.stringify({ ...reward, stateCoins: undefined, stateXp: undefined })})`);
    await checkUi(page, name, 'reward', touch);
    await checkPlaceLayout(page, name, 'reward');
    await shot('9f-reward');
    await tabStaysIn(page, name, 'reward view');
  }
  const closed = await page.evaluate(() => { const W = window.__hs3d.world; (document.getElementById('continue-walk') || document.getElementById('place-close')).click(); return { open: W.dialog.isOpen, paused: W.ctl.paused(), carSpeed: W.player.car.speed, focus: document.activeElement?.id, hudInert: document.querySelector('.hud-br').inert }; });
  check(!closed.open && !closed.paused && closed.carSpeed === 0 && closed.focus === 'c' && !closed.hudInert, `${name}: 계속 탐방하기 resumes play with the car at 0 and the focus back on the map (${JSON.stringify(closed)})`);
  await sleep(4000);
  const after = await page.evaluate(() => { const W = window.__hs3d.world; return { open: W.dialog.isOpen, id: W.dialog.place?.id ?? null, carSpeed: W.player.car ? W.player.car.speed : null }; });
  check(!(after.open && after.id === opened.id) && !after.open && after.carSpeed === 0, `${name}: the same place does not reopen and the car stays at rest (${JSON.stringify(after)})`);
}

// The county map dialog's layout in its current view: the panel inside the screen; its header parts, tabs, the map
// stage and its zoom chip and note, and the visible list parts (each clipped to the scroll boxes it sits in, so what is
// scrolled away does not count) inside the panel and clear of one another (overlaps() as ui/dom.js; parts nested in
// one another do not count); no one-line label wider than its button, no row text outside its row; the scrolling list
// keeps at least three lines of room and the map at least 150 x 150.
async function checkMapLayout(page, name, where) {
  const r = await page.evaluate(() => {
    const panel = document.getElementById('map-panel'), P = panel.getBoundingClientRect(), bad = [], out = [], wide = [], spill = [];
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const inside = (q, o) => q.left >= o.left - 0.5 && q.right <= o.right + 0.5 && q.top >= o.top - 0.5 && q.bottom <= o.bottom + 0.5;
    const label = (e) => e.id || e.dataset.district || e.dataset.countyPlace || e.dataset.place || e.dataset.nearFilter || e.dataset.story || String(e.className).split(' ')[0] || e.tagName;
    const shown = (e) => { const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05; };
    const clip = (e) => {
      const q = e.getBoundingClientRect();
      let c = { left: q.left, top: q.top, right: q.right, bottom: q.bottom };
      for (let a = e.parentElement; a && a !== panel; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if (!/(auto|scroll|hidden)/.test(cs.overflowX + cs.overflowY)) continue;
        const b = a.getBoundingClientRect();
        c = { left: Math.max(c.left, b.left), top: Math.max(c.top, b.top), right: Math.min(c.right, b.right), bottom: Math.min(c.bottom, b.bottom) };
      }
      return c.right - c.left > 0.5 && c.bottom - c.top > 0.5 ? c : null;
    };
    const SEL = 'header .titles > *, #map-tabs, #map-tabs [role="tab"], #map-close, .mview:not([hidden]), .map-view > *, .map-tools, .map-tools > *, .map-note, .map-side > *, .districts > button, .county-place, .map-more summary, .legend-item, .story-card, .search-view > *, .search-box > *, .search-results > li, .nearby-view > *, .near-filters > button, .place-row, .place-row > *';
    const parts = [...panel.querySelectorAll(SEL)].filter((e) => e.closest('[hidden]') === null && shown(e)).map((e) => [e, clip(e)]).filter(([, q]) => q);
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const [a, ra] = parts[i], [b, rb] = parts[j];
      if (!a.contains(b) && !b.contains(a) && overlaps(ra, rb)) bad.push(`${label(a)} / ${label(b)}`);
    }
    if (!inside(P, { left: 0, top: 0, right: innerWidth, bottom: innerHeight })) out.push('panel');
    for (const [e, q] of parts) if (!inside(q, P)) out.push(label(e));
    for (const b of panel.querySelectorAll('.districts > button, .near-filters > button, #map-tabs [role="tab"], #map-reset, .place-row .go')) if (b.closest('[hidden]') === null && b.clientWidth && b.scrollWidth > b.clientWidth + 1) wide.push(label(b));
    for (const row of panel.querySelectorAll('.place-row, .county-place, .search-results > li, .story-card')) {
      if (row.closest('[hidden]') !== null || !clip(row)) continue;
      const q = row.getBoundingClientRect();
      for (const k of row.querySelectorAll('*')) { const e = k.getBoundingClientRect(); if (e.width && (e.left < q.left - 0.5 || e.right > q.right + 0.5 || e.top < q.top - 0.5 || e.bottom > q.bottom + 0.5)) spill.push(`${label(row)} ${label(k)}`); }
    }
    const scroller = panel.querySelector('.mview:not([hidden]) .map-side') || panel.querySelector('.mview:not([hidden])');
    const stage = panel.querySelector('.mview:not([hidden]) .map-stage')?.getBoundingClientRect();
    return { view: panel.dataset.view, parts: parts.length, bad: bad.slice(0, 6), nBad: bad.length, out: out.slice(0, 6), wide, spill: spill.slice(0, 4), nSpill: spill.length, room: Math.round(scroller.clientHeight), stage: stage ? [Math.round(stage.width), Math.round(stage.height)] : null };
  });
  const roomy = r.room >= 72 && (!r.stage || (r.stage[0] >= 150 && r.stage[1] >= 150));
  check(r.nBad === 0 && r.out.length === 0 && r.wide.length === 0 && r.nSpill === 0 && roomy, `${name} map ${where} (${r.view}): ${r.parts} parts inside the panel and screen, none overlapping, labels fit, list ${r.room} px${r.stage ? ', map ' + r.stage.join('x') : ''}${r.nBad ? ' — overlap: ' + r.bad.join(', ') : ''}${r.out.length ? ' — outside: ' + r.out.join(', ') : ''}${r.wide.length ? ' — too wide: ' + r.wide.join(', ') : ''}${r.nSpill ? ' — spilling: ' + r.spill.join(', ') : ''}`);
}

// 홍성군 전체 지도 (ui/county-map.js, ui/search.js; P23) at this viewport. The minimap opens it at 지도 (paused, focus in,
// the county drawn with its 223 pins); + / the wheel / two fingers zoom it, a drag pans it, 전체 보기 zooms out; a
// district lists its places and frames itself; the legend and the 18 story cards open (a card opens its story); one pin
// under a tap heads there, several open 주변 찾기 with only those. 장소 찾기: ㅎㅅㅇ (initial consonants) and 홍성역, the
// arrows and Escape (the list first, the dialog second), a composing Enter (Chrome and Safari orders) chooses nothing,
// then Enter (a tap on touch screens) chooses 홍성역: the map closes and the route starts with the move sound. 주변 찾기:
// the 2D filters and the name filter, nearest first. The menu's 장소 찾기 opens the search view. Each view's sizes, fonts
// and layout; screenshots.
const SCHOOL_KINDS = ['elementary', 'middle', 'high', 'university'];
async function checkMap(page, name, spec, shot) {
  const touch = !!spec.touch, kind = touch ? 'touch' : 'mouse';
  await watchSounds(page);
  const home = await page.evaluate(() => { window.__hs3d.closeDialogs(); const p = window.__hs3d.player; return [p.x, p.y]; });
  const back = () => page.evaluate(([x, y]) => { const W = window.__hs3d.world; for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs(); W.target = null; window.__hs3d.teleport(x, y); }, home);
  // the minimap opens the map, paused, focus on the 지도 tab
  const opened = await page.evaluate(() => {
    document.getElementById('minimap').click();
    const W = window.__hs3d.world;
    return { open: !document.getElementById('map-dialog').hidden, kind: W.ctl.dialog?.kind, paused: W.ctl.paused(), view: document.getElementById('map-panel').dataset.view, focus: document.activeElement?.id, inert: document.querySelector('.hud-br').inert, where: document.getElementById('map-where').textContent, chip: document.getElementById('where').textContent };
  });
  check(opened.open && opened.kind === 'map' && opened.paused && opened.view === 'map' && opened.focus === 'mtab-map' && opened.inert && opened.where === '현재 위치 · ' + opened.chip, `${name}: the minimap opens 홍성군 전체 지도 at 지도, paused, focus on its tab, the HUD inert (${JSON.stringify(opened)})`);
  await page.waitForFunction(() => window.__hs3d.world.mapDialog.map.ready, null, { timeout: 30000, polling: 300 }).catch(() => {});
  await sleep(500);
  const drawn = await page.evaluate(() => {
    const c = document.getElementById('county-canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, colours = new Set(), m = window.__hs3d.world.mapDialog.map;
    for (let i = 0; i < d.length; i += 64) colours.add((d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | d[i + 2] >> 3);
    return { w: c.width, h: c.height, colours: colours.size, pins: m.pins.length, zoom: document.getElementById('map-zoom').textContent, out: document.getElementById('map-out').disabled, districts: [...document.querySelectorAll('#map-side [data-district]')].map((b) => b.textContent), heading: document.getElementById('county-results-heading').textContent, rows: document.querySelectorAll('#county-results .county-place').length };
  });
  check(drawn.w > 0 && drawn.colours > 80 && drawn.pins === 223 && drawn.zoom === '100%' && drawn.out, `${name}: the county is drawn (${drawn.w}x${drawn.h}, ${drawn.colours} colours) with ${drawn.pins} pins at ${drawn.zoom}, − disabled`);
  check(drawn.districts.length === 12 && drawn.districts[0] === '전체 지역' && drawn.districts[1] === '홍성읍 · 58곳' && drawn.heading === '전체 지역 · 223곳' && drawn.rows === 223, `${name}: 지역 목록 lists 전체 지역 and the 11 districts with counts, ${drawn.heading} (${drawn.districts.slice(0, 4).join(' / ')} …)`);
  await checkUi(page, name, 'county map', touch);
  await checkMapLayout(page, name, 'start');
  await shot('map-1-county');
  // zoom: the + button, then the wheel (mouse) or a pinch (touch); a drag pans; 전체 보기 zooms back out
  const zoom = await page.evaluate(async (kind) => {
    const m = window.__hs3d.world.mapDialog.map, c = document.getElementById('county-canvas'), r = c.getBoundingClientRect(), wait = () => new Promise((f) => setTimeout(f, 120));
    const ev = (type, id, x, y) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: kind, isPrimary: id === 61, clientX: x, clientY: y, bubbles: true, cancelable: true, buttons: type === 'pointerup' ? 0 : 1 }));
    document.getElementById('map-in').click();
    // the label follows on the map's next frame, which a busy SwiftShader frame of the world behind can delay
    for (let i = 0; i < 60 && document.getElementById('map-zoom').textContent !== '150%'; i++) await new Promise((f) => setTimeout(f, 50));
    const plus = { zoom: m.view.zoom, label: document.getElementById('map-zoom').textContent };
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let pinch = null;
    if (kind === 'touch') {
      const z0 = m.view.zoom;
      ev('pointerdown', 61, cx - 30, cy); ev('pointerdown', 62, cx + 30, cy);
      for (let i = 1; i <= 6; i++) { ev('pointermove', 61, cx - 30 - i * 8, cy); ev('pointermove', 62, cx + 30 + i * 8, cy); await new Promise((f) => setTimeout(f, 16)); }
      ev('pointerup', 61, cx - 78, cy); ev('pointerup', 62, cx + 78, cy); await wait();
      pinch = { from: z0, to: m.view.zoom };
    }
    const c0 = m.view.view.center.slice();
    ev('pointerdown', 63, cx, cy); for (let i = 1; i <= 4; i++) ev('pointermove', 63, cx + i * 15, cy + i * 10); ev('pointerup', 63, cx + 60, cy + 40); await wait();
    const c1 = m.view.view.center.slice(), open = !document.getElementById('map-dialog').hidden;
    return { plus, pinch, moved: [Math.round(c0[0] - c1[0]), Math.round(c0[1] - c1[1])], open };
  }, kind);
  if (!touch) {
    const box = await page.locator('#county-canvas').boundingBox();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.4);
    await page.mouse.wheel(0, -300);
    await sleep(300);
    zoom.wheel = await page.evaluate(() => window.__hs3d.world.mapDialog.map.view.zoom);
  }
  check(Math.abs(zoom.plus.zoom - 1.5) < 1e-6 && zoom.plus.label === '150%' && (touch ? zoom.pinch.to > zoom.pinch.from * 1.8 : zoom.wheel > 1.5 * 1.15) && zoom.moved[0] > 0 && zoom.moved[1] > 0 && zoom.open,
    `${name}: + zooms to ${zoom.plus.label}, ${touch ? `two fingers ${zoom.pinch.from.toFixed(2)} -> ${zoom.pinch.to.toFixed(2)}` : `the wheel -> ${zoom.wheel.toFixed(2)}`}, a drag pans the map ${zoom.moved.join(', ')} m and taps nothing`);
  await sleep(300);
  await shot('map-2-zoomed');
  const all = await page.evaluate(() => { document.getElementById('map-reset').click(); return window.__hs3d.world.mapDialog.map.view.zoom; });
  check(all === 1, `${name}: 전체 보기 shows the whole county again (zoom ${all})`);
  // a district: its places nearest first, the map framing it
  const district = await page.evaluate(async () => {
    const W = window.__hs3d.world, b = document.querySelector('#map-side [data-district="홍성군 홍성읍"]');
    b.click(); await new Promise((f) => setTimeout(f, 200));
    const rows = [...document.querySelectorAll('#county-results .county-place')].map((e) => W.byId.get(e.dataset.countyPlace));
    const d = rows.map((p) => Math.hypot(p.point[0] - W.player.x, p.point[1] - W.player.y));
    return { pressed: b.getAttribute('aria-pressed'), heading: document.getElementById('county-results-heading').textContent, n: rows.length, area: rows.every((p) => p.area === '홍성군 홍성읍'), sorted: d.every((v, i) => !i || v >= d[i - 1]), zoom: W.mapDialog.map.view.zoom, sounds: window.__sounds.slice(-1) };
  });
  check(district.pressed === 'true' && district.heading === '홍성군 홍성읍 · 58곳' && district.n === 58 && district.area && district.sorted && district.zoom > 2 && district.sounds[0] === 'click', `${name}: 홍성읍 lists its ${district.n} places nearest first under "${district.heading}" and frames the district (zoom ${district.zoom.toFixed(2)})`);
  await sleep(300);
  await checkUi(page, name, 'county map district', touch);
  await checkMapLayout(page, name, 'district');
  await shot('map-3-district');
  // the legend and the story cards (images load once opened)
  const more = await page.evaluate(() => { const l = document.getElementById('map-legend'), s = document.getElementById('map-stories'); l.open = true; s.open = true; s.scrollIntoView({ block: 'start' }); return { legend: l.querySelectorAll('.legend-item').length, stories: s.querySelectorAll('.story-card').length, buttons: [...s.querySelectorAll('[data-travel]')].every((b) => b.textContent === '이야기 만나기 →') }; });
  await page.waitForFunction(() => { const i = document.querySelector('#map-stories .story-card img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 20000, polling: 300 }).catch(() => {});
  more.img = await page.evaluate(() => document.querySelector('#map-stories .story-card img')?.naturalWidth || 0);
  const kinds = new Set(PLACES.map(symbolKey)).size, remote = PLACES.filter((p) => p.remote).length;
  check(more.legend === kinds && more.stories === remote && remote === 18 && more.buttons && more.img > 0, `${name}: 장소 아이콘 알아보기 shows the ${more.legend} 2D symbols and 우리 고장의 문화 이야기 the ${more.stories} story cards (picture ${more.img}px)`);
  await sleep(300);
  await checkUi(page, name, 'county map legend and stories', touch);
  await checkMapLayout(page, name, 'legend and stories');
  await shot('map-4-stories');
  const story = await page.evaluate(() => { const b = document.querySelector('#map-stories [data-travel]'), W = window.__hs3d.world; b.click(); return { id: b.dataset.travel, map: !document.getElementById('map-dialog').hidden, place: W.dialog.isOpen ? W.dialog.place.id : null, kind: W.ctl.dialog?.kind, paused: W.ctl.paused() }; });
  check(!story.map && story.place === story.id && story.kind === 'place' && story.paused, `${name}: a story card's 이야기 만나기 opens that story in the place dialog (${JSON.stringify(story)})`);
  await back();
  // pins: a tap on a lone pin heads there; a tap where several pins meet lists only those under 주변 찾기
  const pins = await page.evaluate(async (kind) => {
    const W = window.__hs3d.world, c = document.getElementById('county-canvas'), m = W.mapDialog.map;
    document.getElementById('minimap').click(); await new Promise((f) => setTimeout(f, 300));
    const r = c.getBoundingClientRect(), list = m.pins, me = [W.player.x, W.player.y];
    const under = (v) => list.filter((u) => Math.hypot(u.x - v.x, u.y - v.y) < 16);
    const ev = (type, x, y) => c.dispatchEvent(new PointerEvent(type, { pointerId: 71, pointerType: kind, isPrimary: true, clientX: r.left + x, clientY: r.top + y, bubbles: true, cancelable: true }));
    const many = list.find((v) => under(v).length >= 3);
    ev('pointerdown', many.x, many.y); ev('pointerup', many.x, many.y);
    const near = { view: document.getElementById('map-panel').dataset.view, title: document.getElementById('nearby-title').textContent, rows: [...document.querySelectorAll('#nearby-list .place-row')].map((e) => e.dataset.place), want: under(many).map((v) => v.p.id), filters: document.querySelector('#mview-nearby .near-filters').hidden };
    document.getElementById('mtab-map').click(); await new Promise((f) => setTimeout(f, 200));
    const lone = list.find((v) => under(v).length === 1 && Math.hypot(v.p.point[0] - me[0], v.p.point[1] - me[1]) > 2000 && v.x > 60 && v.y > 90);
    window.__sounds.length = 0;
    ev('pointerdown', lone.x, lone.y); ev('pointerup', lone.x, lone.y);
    return { near, lone: { id: lone.p.id, map: !document.getElementById('map-dialog').hidden, paused: W.ctl.paused(), target: W.target && Math.hypot(W.target[0] - lone.p.point[0], W.target[1] - lone.p.point[1]) < 1, sounds: window.__sounds.slice() } };
  }, kind);
  check(pins.near.view === 'nearby' && pins.near.title === '가까이 있는 장소' && pins.near.filters && pins.near.rows.length === pins.near.want.length && pins.near.want.every((id) => pins.near.rows.includes(id)), `${name}: a tap on ${pins.near.want.length} pins at once lists only those under 가까이 있는 장소 (${pins.near.rows.join(', ')})`);
  check(!pins.lone.map && !pins.lone.paused && pins.lone.target && pins.lone.sounds.includes('move'), `${name}: a tap on a lone pin (${pins.lone.id}) closes the map and heads there with the move sound (${JSON.stringify(pins.lone)})`);
  await back();
  // 장소 찾기: initial consonants, the arrows, Escape on the list, the IME guard, then 홍성역
  await page.evaluate(() => { document.getElementById('minimap').click(); document.getElementById('mtab-search').click(); });
  await page.fill('#map-query', 'ㅎㅅㅇ');
  await sleep(200);
  const initials = await page.evaluate(() => ({ focus: document.activeElement?.id, expanded: document.getElementById('map-query').getAttribute('aria-expanded'), options: [...document.querySelectorAll('#map-results [role="option"]')].map((o) => o.querySelector('strong').textContent) }));
  check(initials.focus === 'map-query' && initials.expanded === 'true' && initials.options[0] === '홍성역' && initials.options.length === 6, `${name}: 장소 찾기 finds ㅎㅅㅇ by initial consonants (${initials.options.join(' / ')})`);
  await sleep(200);
  await checkUi(page, name, 'place search', touch);
  await checkMapLayout(page, name, 'search ㅎㅅㅇ');
  await shot('map-5-search-initials');
  for (const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp']) await page.keyboard.press(k);
  const keys = await page.evaluate(() => ({ active: document.getElementById('map-query').getAttribute('aria-activedescendant'), selected: [...document.querySelectorAll('#map-results [role="option"]')].findIndex((o) => o.getAttribute('aria-selected') === 'true') }));
  await page.keyboard.press('Escape');
  const esc = await page.evaluate(() => ({ list: document.getElementById('map-results').hidden, expanded: document.getElementById('map-query').getAttribute('aria-expanded'), map: !document.getElementById('map-dialog').hidden }));
  check(keys.active === 'map-result-1' && keys.selected === 1 && esc.list && esc.expanded === 'false' && esc.map, `${name}: the arrows move through the results (${keys.active}) and Escape closes the list, not the map (${JSON.stringify(esc)})`);
  const ime = await page.evaluate(() => {
    const i = document.getElementById('map-query'), W = window.__hs3d.world, state = () => ({ map: !document.getElementById('map-dialog').hidden, target: !!W.target, value: i.value });
    i.focus(); i.value = '';
    i.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
    i.value = '홍성역'; i.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, inputType: 'insertCompositionText', data: '역' }));
    const chrome = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 229, isComposing: true, bubbles: true, cancelable: true });
    i.dispatchEvent(chrome);
    const during = { ...state(), options: document.querySelectorAll('#map-results [role="option"]').length };
    i.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '역' }));
    const safari = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 229, bubbles: true, cancelable: true });   // Safari: the committing Enter after compositionend
    i.dispatchEvent(safari);
    return { during, after: state(), first: document.querySelector('#map-results [role="option"] strong')?.textContent };
  });
  check(ime.during.map && !ime.during.target && ime.during.options > 0 && ime.after.map && !ime.after.target && ime.after.value === '홍성역' && ime.first === '홍성역', `${name}: an Enter inside a Korean IME composition chooses nothing (Chrome and Safari orders; ${JSON.stringify(ime)})`);
  await sleep(200);
  await shot('map-6-search-station');
  await page.evaluate(() => { window.__sounds.length = 0; });
  if (touch) await page.tap('#map-result-0'); else await page.keyboard.press('Enter');
  const station = PLACES.find((p) => p.id === 'new-hongseong-station');
  const route = await page.evaluate(async (id) => {
    const W = window.__hs3d.world, p = W.byId.get(id), r = { map: !document.getElementById('map-dialog').hidden, paused: W.ctl.paused(), target: !!W.target && Math.hypot(W.target[0] - p.point[0], W.target[1] - p.point[1]) < 1, focus: document.activeElement?.id, toast: document.getElementById('toast').textContent, sounds: window.__sounds.slice() };
    const x0 = W.player.x, y0 = W.player.y;
    for (let i = 0; i < 20 && !(W.player.route?.length || Math.hypot(W.player.x - x0, W.player.y - y0) > 1); i++) await new Promise((f) => setTimeout(f, 100));
    r.route = W.player.route?.length || 0; r.moved = Math.round(Math.hypot(W.player.x - x0, W.player.y - y0));
    return r;
  }, station.id);
  check(!route.map && !route.paused && route.target && route.focus === 'c' && route.toast.includes(station.name) && route.sounds.includes('move') && (route.route > 0 || route.moved > 0), `${name}: ${touch ? 'a tap on' : 'Enter on'} 홍성역 closes the map and starts the route there (${JSON.stringify(route)})`);
  await back();
  // 주변 찾기: the 2D filters and the name filter, nearest first
  const near = await page.evaluate(async () => {
    const W = window.__hs3d.world;
    W.ctl.open('nearby');
    await new Promise((f) => setTimeout(f, 200));
    const rows = () => [...document.querySelectorAll('#nearby-list .place-row')].map((e) => W.byId.get(e.dataset.place) || { id: e.dataset.place });
    const dist = (list) => list.map((p) => (p.point ? Math.hypot(p.point[0] - W.player.x, p.point[1] - W.player.y) : Infinity));
    const sorted = (d) => d.every((v, i) => !i || v >= d[i - 1]);
    const r = { view: document.getElementById('map-panel').dataset.view, title: document.getElementById('nearby-title').textContent, filters: [...document.querySelectorAll('#mview-nearby [data-near-filter]')].map((b) => b.textContent), all: rows().length, sorted: sorted(dist(rows())), go: document.querySelector('#nearby-list .go')?.textContent };
    document.querySelector('#mview-nearby [data-near-filter="school"]').click();
    const schools = rows();
    r.schools = schools.map((p) => p.id); r.schoolsSorted = sorted(dist(schools));
    const input = document.getElementById('nearby-search');
    input.value = '초등'; input.dispatchEvent(new Event('input', { bubbles: true }));
    r.named = rows().map((p) => `${p.name} ${p.originalName || ''} ${p.area} ${p.category}`);
    return r;
  });
  const wantSchools = PLACES.filter((p) => !p.remote && SCHOOL_KINDS.includes(symbolKey(p))).map((p) => p.id).sort();
  check(near.view === 'nearby' && near.title === '홍성의 장소 찾기' && near.filters.length === 15 && near.filters[4] === '초·중·고·대학교' && near.all === 223 && near.sorted && near.go === '찾아가기 →', `${name}: 주변 찾기 lists the ${near.all} places nearest first under the 15 2D filters (${near.filters.slice(0, 5).join(' / ')} …)`);
  check(JSON.stringify(near.schools.slice().sort()) === JSON.stringify(wantSchools) && near.schoolsSorted && near.named.length > 0 && near.named.every((t) => t.includes('초등')), `${name}: 초·중·고·대학교 keeps the ${near.schools.length} schools nearest first and 초등 narrows them to ${near.named.length}`);
  await sleep(200);
  await checkUi(page, name, 'nearby', touch);
  await checkMapLayout(page, name, 'nearby schools');
  await shot('map-7-nearby');
  await page.evaluate(() => { const i = document.getElementById('nearby-search'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#mview-nearby [data-near-filter="all"]').click(); document.getElementById('mview-nearby').scrollTop = 0; });
  await sleep(200);
  await checkMapLayout(page, name, 'nearby all');
  await shot('map-8-nearby-all');
  // the menu's 장소 찾기 opens the search view; Escape on the empty field closes the map into play
  const fromMenu = await page.evaluate(() => {
    const W = window.__hs3d.world;
    window.__hs3d.closeDialogs();
    document.getElementById('home-btn').click(); document.getElementById('tab-missions').click();
    const b = document.getElementById('open-search');
    b?.click();
    return { label: b?.textContent, menu: !document.getElementById('menu').hidden, map: !document.getElementById('map-dialog').hidden, kind: W.ctl.dialog?.kind, view: document.getElementById('map-panel').dataset.view, focus: document.activeElement?.id, value: document.getElementById('map-query').value, paused: W.ctl.paused() };
  });
  check(fromMenu.label === '장소 찾기' && !fromMenu.menu && fromMenu.map && fromMenu.kind === 'search' && fromMenu.view === 'search' && fromMenu.focus === 'map-query' && fromMenu.value === '' && fromMenu.paused, `${name}: the menu's 장소 찾기 opens the map at 장소 찾기 with the focus in the field (${JSON.stringify(fromMenu)})`);
  await page.keyboard.press('Escape');
  const closed = await page.evaluate(() => ({ map: !document.getElementById('map-dialog').hidden, paused: window.__hs3d.ctl.paused(), focus: document.activeElement?.id, inert: document.querySelector('.hud-br').inert }));
  check(!closed.map && !closed.paused && closed.focus === 'c' && !closed.inert, `${name}: Escape closes the map into play, focus back on the map (${JSON.stringify(closed)})`);
  await back();
}

// A simple dialog's layout (talk, ferry, help, about, QR): the panel inside the screen; its header parts, tab row and
// tabs, body, footer and footer buttons inside the panel and clear of one another (overlaps() as ui/dom.js; parts
// nested in one another do not count; body parts are clipped to the scrolling body, so what is scrolled away does
// not count); no button or link label wider than its box; the body keeps at least three lines of room.
async function checkPanelLayout(page, name, where, id) {
  const r = await page.evaluate((id) => {
    const panel = document.getElementById(id), P = panel.getBoundingClientRect(), bad = [], out = [], wide = [];
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const inside = (q, o) => q.left >= o.left - 0.5 && q.right <= o.right + 0.5 && q.top >= o.top - 0.5 && q.bottom <= o.bottom + 0.5;
    const label = (e) => e.id || e.dataset.topic || e.dataset.view || String(e.className).split(' ')[0] || e.tagName;
    const shown = (e) => { const cs = getComputedStyle(e); return e.closest('[hidden]') === null && cs.display !== 'none' && cs.visibility !== 'hidden'; };
    const body = panel.querySelector(':scope > .body'), B = body.getBoundingClientRect();
    const clip = (e) => {
      const q = e.getBoundingClientRect();
      if (!body.contains(e) || e === body) return q.width > 0 && q.height > 0 ? q : null;
      const c = { left: Math.max(q.left, B.left), top: Math.max(q.top, B.top), right: Math.min(q.right, B.right), bottom: Math.min(q.bottom, B.bottom) };
      return c.right - c.left > 0.5 && c.bottom - c.top > 0.5 ? c : null;
    };
    const SEL = ':scope > header, header .titles > *, header .close, :scope > .tabs, :scope > .tabs > [role="tab"], :scope > .body, :scope > footer, :scope > footer > :not(.spacer), .body .links > *, .body .opt-row, .body .seg, .npc-portrait, .npc-text, .qr-img, .qr-text';
    const parts = [...panel.querySelectorAll(SEL)].filter(shown).map((e) => [e, clip(e)]).filter(([, q]) => q);
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const [a, ra] = parts[i], [b, rb] = parts[j];
      if (!a.contains(b) && !b.contains(a) && overlaps(ra, rb)) bad.push(`${label(a)} / ${label(b)}`);
    }
    if (!inside(P, { left: 0, top: 0, right: innerWidth, bottom: innerHeight })) out.push('panel');
    for (const [e, q] of parts) if (!inside(q, P)) out.push(label(e));
    for (const b of panel.querySelectorAll('button, a.btn')) if (shown(b) && b.clientWidth && b.scrollWidth > b.clientWidth + 1) wide.push(label(b) + '("' + b.textContent.slice(0, 12) + '")');
    return { parts: parts.length, bad: bad.slice(0, 6), nBad: bad.length, out: out.slice(0, 6), wide: wide.slice(0, 6), room: Math.round(body.clientHeight) };
  }, id);
  check(r.nBad === 0 && r.out.length === 0 && r.wide.length === 0 && r.room >= 72, `${name} ${where}: ${r.parts} parts inside the panel and screen, none overlapping, labels fit, body ${r.room} px${r.nBad ? ' — overlap: ' + r.bad.join(', ') : ''}${r.out.length ? ' — outside: ' + r.out.join(', ') : ''}${r.wide.length ? ' — too wide: ' + r.wide.join(', ') : ''}`);
}

// Where a paragraph draws a web address (Task 5; fix wave M2): the lines the whole address, its host with its slash
// (https://doguri25.github.io/) and the rest (hongseong-adventure/…) each take, the paragraph's line boxes drawn outside
// it and how far it scrolls sideways. The paragraph: the first `sel` whose text starts with `starts`
async function addressLayout(page, sel, starts, address) {
  return page.evaluate(({ sel, starts, address }) => {
    const p = [...document.querySelectorAll(sel)].find((e) => e.textContent.startsWith(starts));
    if (!p) return null;
    // the paragraph's text nodes with their offsets, so a run of text is found across the parts it is drawn in
    const nodes = [], walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    let all = '';
    for (let n = walk.nextNode(); n; n = walk.nextNode()) { nodes.push([n, all.length]); all += n.data; }
    const at = (i) => { const [n, o] = nodes.findLast(([, o]) => o <= i); return [n, i - o]; };
    const rects = (range) => [...range.getClientRects()].filter((q) => q.width > 0.5 && q.height > 0.5);
    // the lines a run of text is drawn on: rect tops more than half a line apart
    const lines = (s) => {
      const i = all.indexOf(s);
      if (i < 0) return 0;
      const range = document.createRange();
      range.setStart(...at(i)); range.setEnd(...at(i + s.length));
      const tops = rects(range).map((q) => q.top).sort((a, b) => a - b);
      return tops.reduce((n, t, k) => n + (k && t - tops[k - 1] > 8 ? 1 : 0), tops.length ? 1 : 0);
    };
    const P = p.getBoundingClientRect(), whole = document.createRange();
    whole.selectNodeContents(p);
    const out = rects(whole).filter((q) => q.left < P.left - 0.5 || q.right > P.right + 0.5).length;
    const host = address.slice(0, address.indexOf('/', 8) + 1), rest = address.slice(host.length);
    return { text: p.textContent, address: lines(address), host: lines(host), rest: lines(rest), out, sideways: p.scrollWidth - p.clientWidth, width: Math.round(P.width) };
  }, { sel, starts, address });
}
// the address wraps, if at all, only after the host: host and rest on one line each, nothing outside the paragraph
const wrapsAfterHost = (r) => !!r && r.address >= 1 && r.host === 1 && r.rest === 1 && r.out === 0 && r.sideways <= 1;

// The 선생님 tab's 열람 line (help.js TEACHER), the help open at that tab: its text exactly as pinned; the Pages address
// wraps, if at all, only after github.io/ (https://doguri25.github.io/ and hongseong-adventure/ each on one line, so
// never hongseong-|adventure/); every line box inside the paragraph, nothing scrolled sideways
async function checkAddressLine(page, name, shot) {
  const want = '열람: ' + TEACHER.find(([label]) => label === '열람:')[1];
  const r = await addressLayout(page, '#help-body p', '열람:', PAGES_URL);
  check(wrapsAfterHost(r) && r.text === want,
    `${name}: the 선생님 tab's 열람 line keeps its text and wraps the address only after github.io/, inside its ${r?.width} px paragraph (${JSON.stringify(r && { ...r, text: r.text === want ? 'as pinned' : r.text })})`);
  await page.evaluate(() => [...document.querySelectorAll('#help-body p')].find((e) => e.textContent.startsWith('열람:'))?.scrollIntoView({ block: 'center' }));
  await sleep(300);
  await shot('t8-help-teacher-address');
}

// NPC talk, the ferry, 도움말 / 자료 출처 / 만든 사람 / QR and the sound (Task 8) at this viewport. Each dialog opens paused
// with the focus inside and the 2D wording, passes the sizes, fonts and layout, and Escape closes it into play.
async function checkTalk(page, name, spec, shot) {
  const touch = !!spec.touch;
  await watchSounds(page);
  const home = await page.evaluate(() => { const W = window.__hs3d.world; for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs(); window.__hs3d.setMode('walk'); return [W.player.x, W.player.y]; });
  const back = () => page.evaluate(([x, y]) => { const W = window.__hs3d.world; for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs(); W.target = null; W.ferryPending = false; window.__hs3d.teleport(x, y); }, home);
  const escInto = async (what) => {
    await page.keyboard.press('Escape');
    const r = await page.evaluate(() => ({ paused: window.__hs3d.ctl.paused(), focus: document.activeElement?.id, open: [...document.querySelectorAll('.scrim')].filter((s) => !s.hidden).map((s) => s.id), inert: document.querySelector('.hud-br').inert }));
    check(!r.paused && r.focus === 'c' && r.open.length === 0 && !r.inert, `${name}: Escape closes ${what} into play, focus back on the map (${JSON.stringify(r)})`);
  };

  // ---- the sound: a key press has unlocked GameAudio; 설정's 배경음 / 효과음 / 소리 크기 take effect at once and are saved
  // (headless Chromium plays to no device: only the state, the music loop and the absence of errors can be checked)
  await page.keyboard.press('Shift');
  await sleep(300);
  const snd = await page.evaluate(async () => {
    const W = window.__hs3d.world, A = W.audio, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const press = (k, v) => document.querySelector(`#pane-settings [data-setting="${k}"] [data-value="${v}"]`).click();
    for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs();
    document.getElementById('home-btn').click(); document.getElementById('tab-settings').click();
    const r = { unlocked: !!A?.ctx, wired: W.ctl.sound === W.sound && W.ctl.narrator === W.narrator };
    press('music', 'on'); await wait(300);
    r.music = [W.state.sound, W.state.music, !!A?.timer];
    press('sound', 'off'); await wait(300);
    r.off = [W.state.sound, W.state.music, !!A?.timer];
    press('sound', 'on'); await wait(300);
    r.on = [W.state.sound, !!A?.timer, A?.ctx?.state || null];
    press('music', 'off'); await wait(100);
    const saved = JSON.parse(localStorage.getItem('hongseong-adventure-v1'));
    r.saved = [saved.sound, saved.music];
    const v = document.getElementById('opt-volume');
    v.value = '0.3'; v.dispatchEvent(new Event('input', { bubbles: true })); r.volume = W.state.volume;
    v.value = '0.6'; v.dispatchEvent(new Event('input', { bubbles: true }));
    r.rows = [...document.querySelectorAll('#pane-settings [data-open]')].filter((b) => !b.hidden).map((b) => b.textContent);
    return r;
  });
  check(snd.unlocked && snd.wired, `${name}: GameAudio unlocked by the first key press, the controller plays through it and reads aloud through the Narrator (${JSON.stringify({ unlocked: snd.unlocked, wired: snd.wired })})`);
  check(JSON.stringify(snd.music) === '[true,true,true]' && JSON.stringify(snd.off) === '[false,true,false]' && snd.on[0] === true && snd.on[1] === true && JSON.stringify(snd.saved) === '[true,false]' && snd.volume === 0.3,
    `${name}: 배경음 on starts the music loop, 효과음 off stops all sound (the music loop too; 배경음 stays chosen), on unlocks again, the volume follows the slider, all saved (${JSON.stringify(snd)})`);
  check(JSON.stringify(snd.rows) === JSON.stringify(['도움말', '자료 출처', '만든 사람', 'QR로 열기']), `${name}: 설정 shows 도움말 / 자료 출처 / 만든 사람 / QR로 열기 (${snd.rows.join(' / ')})`);
  // fix wave M4: an audio or voice error (GameAudio / Narrator onError) shows above the open dialog: the menu, then a panel
  const errSeen = await page.evaluate(async () => {
    const W = window.__hs3d.world, t = document.getElementById('toast'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
    // read at once, with the 0.25 s fade's end state (transition off): SwiftShader frames can starve the page's timers
    // for seconds, longer than the toast's 4.2 s
    const look = () => {
      const cs = getComputedStyle(t), scrim = document.querySelector('.scrim:not([hidden])');
      const r = { text: t.textContent, visibility: cs.visibility, opacity: Number(cs.opacity), z: Number(cs.zIndex), scrimZ: scrim ? Number(getComputedStyle(scrim).zIndex) : null };
      return { ...r, visible: r.visibility === 'visible' && r.opacity > 0.9 };
    };
    t.style.transition = 'none';
    W.audio.onError('이 브라우저에서는 소리를 켤 수 없어요.');
    const menu = look();
    window.__hs3d.closeDialogs(); W.ctl.open('about'); await wait(100);
    W.narrator.onError('한국어 음성이 없어요. 기기의 음성 설정에서 한국어를 추가해 주세요.');
    const panel = look();
    t.style.transition = '';
    window.__hs3d.closeDialogs();
    return { menu, panel };
  });
  check([errSeen.menu, errSeen.panel].every((v) => v.visible && v.scrimZ !== null && v.z > v.scrimZ) && errSeen.menu.text.includes('소리를 켤 수 없어요') && errSeen.panel.text.includes('한국어 음성이 없어요'),
    `${name}: audio and voice errors show above the open menu and dialog (${JSON.stringify(errSeen)})`);

  // ---- 도움말 (four tabs), 자료 출처 (the help at its sources), 만든 사람, QR: each from its 설정 row
  const openRow = (label) => page.evaluate((label) => {
    const W = window.__hs3d.world;
    for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs();
    document.getElementById('home-btn').click(); document.getElementById('tab-settings').click();
    [...document.querySelectorAll('#pane-settings [data-open]')].find((b) => b.textContent === label)?.click();
    const panel = document.querySelector('.scrim:not([hidden]) [role="dialog"]');
    return { kind: W.ctl.dialog?.kind, paused: W.ctl.paused(), menu: !document.getElementById('menu').hidden, id: panel?.id, view: panel?.dataset.view || null, focusIn: !!panel && panel.contains(document.activeElement), title: panel?.querySelector('h2')?.textContent };
  }, label);
  const help = await openRow('도움말');
  check(help.kind === 'help' && help.paused && !help.menu && help.id === 'help-panel' && help.view === 'how' && help.focusIn && help.title === '탐방 안내와 설정', `${name}: 도움말 opens the help at 탐방 방법, paused, focus inside (${JSON.stringify(help)})`);
  const HELP_TABS = [['how', '탐방 방법'], ['settings', '설정'], ['teacher', '선생님'], ['sources', '자료 출처']];
  for (const [view, label] of HELP_TABS) {
    const r = await page.evaluate(async (view) => {
      document.getElementById('htab-' + view).click();
      await new Promise((f) => setTimeout(f, 150));
      const body = document.getElementById('help-body'), tab = document.getElementById('htab-' + view);
      return { view: document.getElementById('help-panel').dataset.view, selected: tab.getAttribute('aria-selected'), label: tab.textContent, heads: [...body.querySelectorAll('h3')].map((h) => h.textContent), text: body.textContent, top: body.scrollTop,
        keys: [...body.querySelectorAll('.keys dt')].map((d) => d.textContent), seg: [...body.querySelectorAll('[data-hsetting]')].map((g) => g.dataset.hsetting) };
    }, view);
    let ok = r.view === view && r.selected === 'true' && r.label === label && r.top === 0;
    if (view === 'how') ok = ok && r.heads[0] === '어떻게 탐방하나요?' && r.text.includes('① 장소 앞을 지나가면 ‘탐방’ 버튼이 밝아지고 이름이 나와요.') && ['E', 'Space · Shift', 'C', 'T', 'Q', 'R · F', '1–6', 'W A S D · 방향키'].every((k) => r.keys.includes(k)) && /두 손가락/.test(r.text) && /휠/.test(r.text);
    if (view === 'settings') ok = ok && r.heads[0] === '설정' && JSON.stringify(r.seg) === '["sound","music"]';
    if (view === 'teacher') ok = ok && r.heads.join() === '반 전체가 함께 하기,선생님을 위한 안내' && await page.locator('#help-class').getAttribute('href') === './teacher.html' && r.text.includes('아이스크림 초등 사회 3학년 1학기 1단원') && r.text.includes('223개 장소');
    if (view === 'sources') ok = ok && ['실제 지도와 표현 방식', '이번에 추가한 장소', '사진과 자료 출처'].every((h) => r.heads.includes(h)) && r.text.includes('장식');
    check(ok, `${name}: help tab ${label} (${JSON.stringify({ ...r, text: r.text.slice(0, 60) })})`);
    await checkUi(page, name, `help ${view}`, touch);
    await checkPanelLayout(page, name, `help ${view}`, 'help-panel');
    await sleep(400);   // let the panel finish painting
    await shot(`t8-help-${view}`);
    if (view === 'teacher') await checkAddressLine(page, name, shot);
  }
  // the sources: every download answers HTTP 200 under the sub-path, the 2D files at the deployed 2D copy (P27: each
  // DOWNLOADS url, ./2d/…, none bundled through the #game/ alias), every web link opens a new tab, all the 2D photo credits
  const files = await page.evaluate(async ({ SUB, want }) => {
    const body = document.getElementById('help-body'), links = [...body.querySelectorAll('a[href]')];
    const downloads = links.filter((a) => a.hasAttribute('download') || !/^https?:/.test(a.getAttribute('href')) || a.href.startsWith(location.origin));
    const bad = [];
    for (const a of downloads) {
      if (!new URL(a.href).pathname.startsWith(SUB)) { bad.push(`${a.textContent} outside ${SUB} (${a.href.slice(0, 60)})`); continue; }
      try { const res = await fetch(a.href, { method: 'HEAD' }); if (res.status !== 200) bad.push(a.textContent + ' ' + res.status); } catch (e) { bad.push(a.textContent + ' ' + e.message); }
    }
    const hrefs = downloads.map((a) => a.getAttribute('href')), web = links.filter((a) => !downloads.includes(a));
    return { downloads: downloads.length, bad, web: web.length, safe: web.every((a) => a.target === '_blank' && /noopener/.test(a.rel)), credits: body.querySelectorAll('.credit-item').length, names: downloads.map((a) => a.textContent),
      unlinked: want.filter((u) => !hrefs.includes(u)), alias: [...document.querySelectorAll('[href]')].map((n) => n.getAttribute('href')).filter((h) => h.includes('#game/')) };
  }, { SUB, want: DOWNLOADS.map((d) => d.url) });
  check(files.downloads >= 10 && files.bad.length === 0 && files.web >= 8 && files.safe && files.credits === credits.assets.length, `${name}: 자료 출처 offers ${files.downloads} downloads that all answer HTTP 200 under ${SUB}, ${files.web} web links in a new tab and the ${files.credits} 2D photo credits${files.bad.length ? ' — failed: ' + files.bad.join(', ') : ''} (${files.names.slice(0, 4).join(' / ')} …)`);
  check(files.unlinked.length === 0 && files.alias.length === 0, `${name}: the ${DOWNLOADS.length} 2D files are linked at the deployed 2D copy (${DOWNLOADS[0].url} …) and no href holds #game/${files.unlinked.length ? ' — not linked: ' + files.unlinked.join(', ') : ''}${files.alias.length ? ' — #game/ in: ' + files.alias.slice(0, 4).join(', ') : ''}`);
  // the help's 설정 shortcuts change the same settings; ArrowLeft moves between the tabs; 메뉴로 돌아가기 opens the menu's 설정
  const short = await page.evaluate(async () => {
    const W = window.__hs3d.world, wait = (ms) => new Promise((f) => setTimeout(f, ms));
    document.getElementById('htab-settings').click(); await wait(100);
    document.querySelector('#help-body [data-hsetting="music"] [data-value="on"]').click();
    const r = { music: W.state.music, loop: !!W.audio.timer, pressed: document.querySelector('#help-body [data-hsetting="music"] [data-value="on"]').getAttribute('aria-pressed') };
    document.querySelector('#help-body [data-hsetting="music"] [data-value="off"]').click();
    r.off = W.state.music;
    document.getElementById('htab-settings').focus();
    document.getElementById('htab-settings').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    r.arrow = [document.getElementById('help-panel').dataset.view, document.activeElement?.id];
    document.getElementById('help-menu').click();
    r.menu = [W.ctl.dialog?.kind, !document.getElementById('menu').hidden, document.getElementById('tab-settings').getAttribute('aria-selected'), document.getElementById('help-dialog').hidden];
    return r;
  });
  check(short.music && short.loop && short.pressed === 'true' && short.off === false && JSON.stringify(short.arrow) === '["how","htab-how"]' && JSON.stringify(short.menu) === '["menu",true,"true",true]', `${name}: the help's 배경음 shortcut works, ArrowLeft moves to 탐방 방법, 메뉴로 돌아가기 opens the menu at 설정 (${JSON.stringify(short)})`);
  const sources = await openRow('자료 출처');
  check(sources.kind === 'help' && sources.view === 'sources' && sources.focusIn && !sources.menu, `${name}: 자료 출처 opens the help at its sources tab (${JSON.stringify(sources)})`);
  await escInto('the help');
  const about = await openRow('만든 사람');
  const ab = await page.evaluate(() => { const b = document.getElementById('about-body'); return { text: b.textContent, mail: b.querySelector('a[href^="mailto:"]')?.getAttribute('href'), changes: b.querySelectorAll('.change-item').length, blurb: document.querySelector('#about-panel .blurb')?.textContent }; });
  check(about.kind === 'about' && about.paused && about.focusIn && about.title === '홍성 탐험대' && ab.blurb === `버전 ${RELEASE.version}` && [RELEASE.creator, RELEASE.organization, RELEASE.email, `${RELEASE.version} · ${RELEASE.date}`].every((t) => ab.text.includes(t)) && ab.mail === 'mailto:' + RELEASE.email && ab.changes === RELEASE.changes.length,
    `${name}: 만든 사람 shows the RELEASE facts (${RELEASE.creator}, ${RELEASE.organization}, ${RELEASE.version}) and ${ab.changes} changes (${JSON.stringify({ ...about, mail: ab.mail })})`);
  await checkUi(page, name, 'about', touch);
  await checkPanelLayout(page, name, 'about', 'about-panel');
  await sleep(400);
  await shot('t8-about');
  await escInto('만든 사람');
  const qr = await openRow('QR로 열기');
  await page.waitForFunction(() => { const i = document.getElementById('qr-img'); return i && i.complete; }, null, { timeout: 10000, polling: 200 }).catch(() => {});
  // fix wave M8: the first focus, 접속 주소 복사, is wholly in view inside the dialog's scroll box (844 x 390 too)
  const qrFocus = await page.evaluate(() => {
    const c = document.getElementById('copy-link'), b = document.getElementById('qr-body'), r = c.getBoundingClientRect(), o = b.getBoundingClientRect();
    const ring = 5;   // the 3 px focus outline 2 px out (theme.css button:focus-visible)
    return { focus: document.activeElement?.id, inView: r.top - ring >= o.top - 0.5 && r.bottom + ring <= o.bottom + 0.5 && r.top >= 0 && r.bottom <= innerHeight, r: [Math.round(r.top), Math.round(r.bottom)], box: [Math.round(o.top), Math.round(o.bottom)] };
  });
  check(qrFocus.focus === 'copy-link' && qrFocus.inView, `${name}: QR로 열기 starts on 접속 주소 복사, wholly in view with its focus ring (${JSON.stringify(qrFocus)})`);
  const q = await page.evaluate(async () => {
    const img = document.getElementById('qr-img'), b = document.getElementById('qr-body');
    const r = { alt: img.alt, head: b.querySelector('h3')?.textContent, url: b.querySelector('.qr-url')?.textContent, text: b.textContent, copy: document.getElementById('copy-link')?.textContent };
    // the picture decodes, at its own size, and is the committed file (compared in Node)
    try { await img.decode(); r.decoded = true; } catch (e) { r.decoded = e.name; }
    r.size = [img.naturalWidth, img.naturalHeight];
    try { r.bytes = [...new Uint8Array(await (await fetch(img.currentSrc || img.src)).arrayBuffer())]; } catch (e) { r.bytes = []; r.fetch = e.message; }
    try { await navigator.clipboard.writeText(''); } catch { /* read back below */ }
    document.getElementById('copy-link').click();
    for (let i = 0; i < 30 && !document.getElementById('qr-status').textContent; i++) await new Promise((f) => setTimeout(f, 100));
    r.toast = document.getElementById('qr-status').textContent;
    try { r.clip = await navigator.clipboard.readText(); } catch (e) { r.clip = 'unread: ' + e.name; }
    return r;
  });
  const png = fs.existsSync(QR_PNG) ? fs.readFileSync(QR_PNG) : null, pngSize = png ? [png.readUInt32BE(16), png.readUInt32BE(20)] : null;
  const samePng = !!png && Buffer.from(q.bytes).equals(png);
  check(qr.kind === 'qr' && qr.paused && qr.focusIn && qr.title === '태블릿으로 모험을 이어가요' && q.alt === '홍성 탐험대 접속 QR 코드' && q.head === '카메라로 QR 코드를 비춰 주세요' && q.url === PAGES_URL && q.text.includes('각 기기에 따로 저장') && q.text.includes('기기를 옮길 때는 ‘이어하기 파일’을 이용해요.') && !q.text.includes('비공개') && !q.text.includes('열람 권한') && q.copy === '접속 주소 복사',
    `${name}: QR로 열기 shows the 2D wording without the private-build lines, the Pages address ${q.url} and alt "${q.alt}"`);
  check(q.decoded === true && JSON.stringify(q.size) === JSON.stringify(pngSize) && samePng, `${name}: the QR picture decodes at ${q.size.join(' x ')} (${pngSize ? pngSize.join(' x ') : 'no ' + QR_PNG}) and is the committed qr-pages.png (${q.bytes.length} bytes, ${samePng ? 'same' : 'different'}${q.fetch ? ', ' + q.fetch : ''})`);
  check(q.clip === PAGES_URL && q.toast === '접속 주소를 복사했어요.', `${name}: 접속 주소 복사 puts ${q.clip} on the clipboard and answers "${q.toast}"`);
  await checkUi(page, name, 'QR', touch);
  await checkPanelLayout(page, name, 'QR', 'qr-panel');
  await sleep(400);
  await shot('t8-qr');
  await escInto('the QR');

  // ---- NPC talk: next to a guide the 대화 button shows and opens the talk dialog
  await back();
  const npc = await page.evaluate(async () => {
    const W = window.__hs3d.world;
    for (const it of W.npcLayer.items.slice(0, 12)) {
      window.__hs3d.closeDialogs();
      if (!window.__hs3d.teleport(it.npc.point[0] + 6, it.npc.point[1])) continue;
      await new Promise((r) => setTimeout(r, 700));
      if (!document.getElementById('npc-talk').hidden && W.npcLayer.nearest(W.player)) return W.npcLayer.nearest(W.player).npc.id;
    }
    return null;
  });
  check(!!npc, `${name}: the 대화 button shows next to an NPC (${npc})`);
  if (npc) {
    const talk = await page.evaluate(() => {
      const W = window.__hs3d.world, n = W.npcLayer.nearest(W.player).npc;
      window.__sounds.length = 0;
      document.getElementById('npc-talk').click();
      const c = document.getElementById('npc-portrait'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, colours = new Set();
      let painted = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { painted++; colours.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4); }
      return {
        kind: W.ctl.dialog?.kind, paused: W.ctl.paused(), focusIn: !!document.activeElement?.closest('#npc-panel'),
        name: document.getElementById('npc-title').textContent, area: document.getElementById('npc-tag').textContent, heading: document.getElementById('npc-heading').textContent, text: document.getElementById('npc-speech').textContent,
        want: { name: n.name, area: n.area, heading: n.area + '의 이야기', text: `${n.history} ${n.story}`.trim(), source: n.source },
        topics: [...document.querySelectorAll('#npc-topics [role="tab"]')].map((b) => b.textContent + (b.getAttribute('aria-selected') === 'true' ? '*' : '')),
        read: document.getElementById('npc-read')?.textContent, next: document.getElementById('npc-next').textContent, source: document.getElementById('npc-source')?.href,
        painted: Math.round(painted / (c.width * c.height) * 100), colours: colours.size,
      };
    });
    const w = talk.want;
    check(talk.kind === 'npc' && talk.paused && talk.focusIn && talk.name === w.name && talk.area === w.area && talk.heading === w.heading && talk.text === w.text && talk.source === w.source
      && JSON.stringify(talk.topics) === '["지역 이야기*","게임 도움","미션 도움"]' && talk.read === '▷ 읽어 주기' && ['미션 시작', '새 미션 받기'].includes(talk.next),
    `${name}: 대화 opens ${talk.name} (${talk.area}): "${talk.heading}", the 2D region text, topics ${talk.topics.join(' / ')}, ${talk.read} / ${talk.next}`);
    check(talk.painted > 4 && talk.colours > 12, `${name}: the talk dialog draws the NPC's portrait (${talk.painted}% painted, ${talk.colours} colours)`);
    await checkUi(page, name, 'npc talk', touch);
    await checkPanelLayout(page, name, 'npc region', 'npc-panel');
    await sleep(400);
    await shot('t8-npc');
    const topics = await page.evaluate(() => {
      const get = () => ({ heading: document.getElementById('npc-heading').textContent, text: document.getElementById('npc-speech').textContent, sel: document.querySelector('#npc-topics [aria-selected="true"]')?.dataset.topic });
      document.querySelector('#npc-topics [data-topic="help"]').click();
      const help = get();
      document.querySelector('#npc-topics [data-topic="help"]').focus();
      document.querySelector('#npc-topics [data-topic="help"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
      return { help, mission: { ...get(), focus: document.activeElement?.dataset.topic, next: document.getElementById('npc-next').textContent } };
    });
    const m = topics.mission;
    check(topics.help.heading === '어떻게 탐방할까요?' && topics.help.sel === 'help' && topics.help.text.includes('죽도는 남당항에서 배로 갈 수 있어') && m.heading === '다음 목적지는 어디일까요?' && m.sel === 'mission' && m.focus === 'mission'
      && (m.next === '미션 시작' ? m.text.startsWith('지금 목표는 ') && m.text.includes('직행 보너스 50금화') : m.text.startsWith('오늘의 미션을 모두 마쳤구나')),
    `${name}: 게임 도움 and 미션 도움 (ArrowRight) show the 2D texts (${JSON.stringify(topics)})`);
    await checkUi(page, name, 'npc mission', touch);
    await checkPanelLayout(page, name, 'npc mission', 'npc-panel');
    await sleep(400);
    await shot('t8-npc-mission');
    await page.evaluate(() => document.getElementById('npc-read').click());
    await sleep(1600);
    const read = await page.evaluate(() => document.getElementById('npc-read').textContent);
    check(['▷ 읽어 주기', '■ 읽기 멈추기'].includes(read), `${name}: ▷ 읽어 주기 asks the Narrator to read (button "${read}")`);
    const go = await page.evaluate(() => {
      const W = window.__hs3d.world, label = document.getElementById('npc-next').textContent, active = W.state.dailyQuests?.active;
      window.__sounds.length = 0;
      document.getElementById('npc-next').click();
      const r = { label, active, kind: W.ctl.dialog?.kind || null, paused: W.ctl.paused(), target: !!W.target, place: W.dialog.isOpen ? W.dialog.place?.id : null, tab: document.getElementById('tab-missions').getAttribute('aria-selected'), sounds: window.__sounds.slice() };
      W.target = null; W.player.route = null;
      return r;
    });
    const started = go.label === '미션 시작' ? (!go.paused && go.target && go.sounds.includes('move')) || (go.kind === 'place' && go.place === go.active) : go.kind === 'menu' && go.tab === 'true';
    check(started, `${name}: ${go.label} ${go.label === '미션 시작' ? 'closes the talk and heads for the mission' : 'brings new missions in the menu'} (${JSON.stringify(go)})`);
    await page.evaluate(() => { const W = window.__hs3d.world; for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs(); document.getElementById('c').focus(); });
    await page.keyboard.press('KeyE');
    const byKey = await page.evaluate(() => ({ kind: window.__hs3d.ctl.dialog?.kind, focusIn: !!document.activeElement?.closest('#npc-panel') }));
    check(byKey.kind === 'npc' && byKey.focusIn, `${name}: E next to the NPC opens the talk (${JSON.stringify(byKey)})`);
    await escInto('the talk');
  }

  // ---- 찾아가기: a place in reach opens as a visit (P24); 죽도 from the mainland heads for 남당항 with the 2D hint
  await back();
  const reach = await page.evaluate(async () => {
    const W = window.__hs3d.world;
    for (const p of W.places.slice(0, 40)) {
      if (p.ring || p.id === 'tourmap-jukdo') continue;
      window.__hs3d.closeDialogs();
      if (!window.__hs3d.teleport(p.point[0] + 6, p.point[1] + 6)) continue;
      await new Promise((r) => setTimeout(r, 300));
      const r = W.ctl.goTo(p.id);
      if (r === 'route') { W.target = null; W.player.route = null; continue; }
      return { id: p.id, r, open: W.dialog.isOpen ? W.dialog.place?.id : null, physical: W.ctl.dialog?.data?.physical, target: !!W.target };
    }
    return null;
  });
  check(!!reach && reach.r === 'visit' && reach.open === reach.id && reach.physical === true && !reach.target, `${name}: 찾아가기 a place already in reach opens it as a visit (${JSON.stringify(reach)})`);
  await back();
  const hint = await page.evaluate(() => {
    const W = window.__hs3d.world;
    window.__sounds.length = 0;
    const r = W.ctl.goTo('tourmap-jukdo'), t = W.target;
    const out = { r, dock: !!t && Math.hypot(t[0] - W.docks.namdang[0], t[1] - W.docks.namdang[1]) < 5, island: !!t && Math.hypot(t[0] - W.byId.get('tourmap-jukdo').point[0], t[1] - W.byId.get('tourmap-jukdo').point[1]) < 5, toast: document.getElementById('toast').textContent, pending: !!W.ferryPending, sounds: window.__sounds.slice() };
    W.target = null; W.player.route = null; W.ferryPending = false;
    return out;
  });
  check(hint.r === 'dock' && hint.dock && !hint.island && hint.pending && hint.toast === '남당항으로 이동한 뒤 배를 타요.' && hint.sounds.includes('move'), `${name}: 찾아가기 죽도 from the mainland heads for 남당항 with the 2D hint (${JSON.stringify(hint)})`);

  // ---- the ferry dialog is no interruption of the trip to the pier (main.js stopPlayer): 찾아가기 죽도 from 220 m east
  // of the pier, walk until 배 타고 죽도로 shows, press it before the trip ends; closing the dialog shows no 배 타러 가는
  // 길을 멈췄어요 note (any other dialog on the way does). One viewport
  if (spec.ferryNote) {
    const STOPPED = '배 타러 가는 길을 멈췄어요';   // game/travel.js FERRY_STOPPED, written out so a changed note fails here
    const fn = await page.evaluate(async () => {
      const W = window.__hs3d.world, wait = (ms) => new Promise((r) => setTimeout(r, ms)), b = document.getElementById('ferry-btn');
      const toast = () => document.getElementById('toast').textContent;
      for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs();
      const at = window.__hs3d.teleport(W.docks.namdang[0] + 220, W.docks.namdang[1]);
      const r = { at: !!at, goTo: W.ctl.goTo('tourmap-jukdo') };
      const t0 = performance.now();
      while (b.hidden && W.target && performance.now() - t0 < 60000) await wait(100);
      r.walked = Math.round((performance.now() - t0) / 100) / 10;
      r.onTrip = !!W.target && !!W.ferryPending; r.shown = !b.hidden;
      r.left = Math.round(Math.hypot(W.player.x - W.docks.namdang[0], W.player.y - W.docks.namdang[1]));
      b.click();
      r.kind = W.ctl.dialog?.kind; r.before = toast();
      document.getElementById('ferry-close').click();
      await wait(600);
      r.paused = W.ctl.paused(); r.after = toast(); r.target = !!W.target;
      return r;
    });
    check(fn.at && fn.goTo === 'dock' && fn.onTrip && fn.shown && fn.kind === 'ferry' && !fn.paused && !fn.target && !fn.after.includes(STOPPED),
      `${name}: on the way to the pier, 배 타고 죽도로 opens the ferry dialog and closing it shows no stop note (${JSON.stringify(fn)})`);
  }

  // ---- the ferry: 배 타고 죽도로 at 남당항 opens the 2D ferry dialog; boarding sails with the voyage chip
  const pier = await page.evaluate(async () => {
    const W = window.__hs3d.world;
    window.__hs3d.closeDialogs();
    const at = window.__hs3d.teleport(W.docks.namdang[0] + 30, W.docks.namdang[1]);
    await new Promise((r) => setTimeout(r, 900));
    const b = document.getElementById('ferry-btn');
    return { at: !!at, shown: !b.hidden, text: b.textContent };
  });
  check(pier.at && pier.shown && pier.text === '배 타고 죽도로', `${name}: at 남당항 the ferry button reads "${pier.text}"`);
  const fd = await page.evaluate(() => {
    const W = window.__hs3d.world;
    document.getElementById('ferry-btn').click();
    return { kind: W.ctl.dialog?.kind, paused: W.ctl.paused(), focus: document.activeElement?.id, title: document.getElementById('ferry-title')?.textContent, tag: document.querySelector('#ferry-panel .tag')?.textContent, body: document.getElementById('ferry-body')?.textContent || '', board: document.getElementById('board-ferry')?.textContent, voyage: !!W.voyage };
  });
  check(fd.kind === 'ferry' && fd.paused && fd.focus === 'board-ferry' && fd.title === '죽도로 떠나는 배 여행' && fd.tag === '남당항 ↔ 죽도' && fd.body.includes('죽도는 바다로 둘러싸인 섬이에요. 남당항에서 배를 타고 찾아가 볼까요?') && fd.body.includes('게임에서는 기다리는 시간과 요금을 생략했어요.')
    && fd.body.includes('버튼을 누르면 이곳 남당항에서 바로 배를 타요.') && !fd.body.includes('이동한 뒤') && fd.board === '배 타고 출발하기' && !fd.voyage,
    `${name}: the ferry button opens 죽도로 떠나는 배 여행 (2D wording, told at the pier: M7) before boarding (${JSON.stringify({ ...fd, body: fd.body.slice(0, 40) })})`);
  await checkUi(page, name, 'ferry dialog', touch);
  await checkPanelLayout(page, name, 'ferry dialog', 'ferry-panel');
  await sleep(400);
  await shot('t8-ferry');
  const sail = await page.evaluate(async () => {
    const W = window.__hs3d.world, A = W.audio, f = A.footstep;
    let steps = 0;
    A.footstep = function (t) { steps++; return f.call(this, t); };
    window.__sounds.length = 0;
    document.getElementById('board-ferry').click();
    const chip = () => { const c = document.getElementById('voyage-status'); return c.hidden ? '' : c.textContent; };
    const r = { paused: W.ctl.paused(), voyage: !!W.voyage, mode: W.player.mode, chip: chip(), sounds: window.__sounds.slice() };
    await new Promise((res) => setTimeout(res, 1500));
    r.elapsed = W.voyage ? Math.round(W.voyage.elapsed * 100) / 100 : -1; r.steps = steps; r.button = document.getElementById('ferry-btn').hidden; r.chipLater = chip();
    A.footstep = f;
    return r;
  });
  check(!sail.paused && sail.voyage && sail.mode === 'boat' && sail.chip === '배를 타고 죽도로 가는 중…' && sail.chipLater === sail.chip && sail.button && sail.sounds.includes('move') && sail.elapsed > 0 && sail.steps === 0,
    `${name}: 배 타고 출발하기 sails with the voyage chip "${sail.chip}", no footsteps at sea (${JSON.stringify(sail)})`);
  await checkUi(page, name, 'voyage', touch);
  await checkHudLayout(page, name, 'voyage');
  // a tap on the map during the voyage is ignored: no target at sea, nothing opens (phase-1 follow-up)
  const seaTap = await page.evaluate(() => {
    const W = window.__hs3d.world, c = document.getElementById('c'), r = c.getBoundingClientRect(), x = Math.round(r.left + r.width * 0.7), y = Math.round(r.top + r.height * 0.4);
    W.target = null;
    for (const type of ['pointerdown', 'pointerup']) c.dispatchEvent(new PointerEvent(type, { pointerId: 81, pointerType: 'mouse', isPrimary: true, button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    return { voyage: !!W.voyage, target: !!W.target, ring: !!W.tapRing?.visible, paused: W.ctl.paused() };
  });
  check(seaTap.voyage && !seaTap.target && !seaTap.ring && !seaTap.paused, `${name}: a tap on the map during the voyage is ignored (${JSON.stringify(seaTap)})`);
  await sleep(400);
  await shot('t8-voyage');
  const land = await page.evaluate(async () => {
    const W = window.__hs3d.world, found = W.state.discovered.includes('tourmap-jukdo');
    window.__sounds.length = 0;
    if (W.voyage) W.voyage.elapsed = W.voyage.duration - 0.05;
    for (let i = 0; i < 80 && !W.dialog.isOpen; i++) await new Promise((r) => setTimeout(r, 250));
    return { found, place: W.dialog.isOpen ? W.dialog.place?.id : null, voyage: !!W.voyage, chip: !document.getElementById('voyage-status').hidden, mode: W.player.mode, sounds: window.__sounds.slice(), nowFound: W.state.discovered.includes('tourmap-jukdo') };
  });
  const chimed = land.sounds.includes('discovery'), arrived = land.sounds.includes('arrival');
  check(land.place === 'tourmap-jukdo' && !land.voyage && !land.chip && land.mode === 'walk' && land.nowFound && chimed !== arrived && (land.found || chimed),
    `${name}: landing on 죽도 opens its place with ${chimed ? 'the chime' : 'the arrival sound'} only (${JSON.stringify(land)})`);
  const island = await page.evaluate(async () => {
    const W = window.__hs3d.world;
    for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs();
    await new Promise((r) => setTimeout(r, 900));
    const b = document.getElementById('ferry-btn');
    return { shown: !b.hidden, text: b.textContent, paused: W.ctl.paused() };
  });
  check(island.shown && island.text === '죽도에서 돌아가기' && !island.paused, `${name}: on 죽도 the button reads "${island.text}"`);
  await checkUi(page, name, 'on 죽도', touch);
  await checkHudLayout(page, name, 'on 죽도');
  await sleep(400);
  await shot('t8-jukdo');
  const ret = await page.evaluate(async () => {
    const W = window.__hs3d.world;
    document.getElementById('ferry-btn').click();
    const c = document.getElementById('voyage-status');
    const r = { voyage: !!W.voyage, returning: W.voyage?.returning, chip: c.hidden ? '' : c.textContent, paused: W.ctl.paused() };
    if (W.voyage) W.voyage.elapsed = W.voyage.duration - 0.05;
    for (let i = 0; i < 80 && W.voyage; i++) await new Promise((f) => setTimeout(f, 250));
    await new Promise((f) => setTimeout(f, 600));
    r.open = W.dialog.isOpen; r.place = W.passed?.place.id ?? null; r.mode = W.player.mode;
    for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs();
    return r;
  });
  check(ret.voyage && ret.returning && ret.chip === '남당항으로 돌아가는 중…' && !ret.paused && !ret.open && ret.place === 'namdang' && ret.mode === 'walk', `${name}: 죽도에서 돌아가기 sails back to 남당항, whose 탐방 lights up and which stops nobody (${JSON.stringify(ret)})`);

  // ---- footsteps while walking (the 2D cadence), from the start spot
  await back();
  const steps = await page.evaluate(async () => {
    const W = window.__hs3d.world, A = W.audio, f = A.footstep;
    let n = 0;
    A.footstep = function (t) { n++; return f.call(this, t); };
    window.__hs3d.setMode('walk');
    W.target = [W.player.x + 240, W.player.y + 40];
    const x0 = W.player.x, y0 = W.player.y;
    await new Promise((r) => setTimeout(r, 2000));
    A.footstep = f;
    const moved = Math.round(Math.hypot(W.player.x - x0, W.player.y - y0));
    W.target = null; W.player.route = null;
    return { n, moved };
  });
  check(steps.moved < 1 || steps.n > 0, `${name}: walking plays footsteps (${steps.n} calls over ${steps.moved} m)`);
  await back();
}

// Fix wave C1 / I1 (game/travel.js, the 2D navigate / walkTo): on foot, whatever the movement setting, a guided trip to
// 홍성초등학교 (its point 90 m off the walking roads) from about 500 m away leaves the road and opens the school as a
// physical visit; a guided trip through 홍성읍 opens only its target, holding the places it passes, and keeps the 직행 bonus.
async function checkGuided(page, name) {
  const SCHOOL = 'facility-way-1099643232', POST = 'facility-node-368879955', POST_FROM = [23296, 9877];
  const home = await page.evaluate(() => { const W = window.__hs3d.world; for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs(); window.__hs3d.setMode('walk'); return [W.player.x, W.player.y]; });
  const walk = (id, from) => page.evaluate(async ({ id, from }) => {
    const W = window.__hs3d.world, p = W.byId.get(id);
    for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs();
    W.state.movementMode = W.player.movementMode = 'roads';
    let start = from;
    if (!start) for (let k = 0; k < 8 && !start; k++) {   // a walking-road point about 500 m away with a route to the place
      const n = W.navigator.nearest([p.point[0] + Math.cos(k * Math.PI / 4) * 500, p.point[1] + Math.sin(k * Math.PI / 4) * 500], null, 250);
      if (n && !W.waterGuard.blocked(n.p) && W.navigator.route(n.p, p.point, 350)) start = n.p;
    }
    if (!start || !window.__hs3d.teleport(start[0], start[1])) return { start: null };
    await new Promise((r) => setTimeout(r, 400));
    const held0 = new Set(W.held), q = W.state.dailyQuests;
    W.player.speedSetting = 1.4;   // 빠르게, for this walk only (SwiftShader frames are slow)
    const r = { start: start.map(Math.round), d: Math.round(Math.hypot(W.player.x - p.point[0], W.player.y - p.point[1])), go: W.ctl.goTo(id), toast: document.getElementById('toast').textContent, direct: [], passed: [] };
    const t0 = performance.now(), passed = new Set();
    while (!W.ctl.paused() && performance.now() - t0 < 240000) {   // a passed place is held while the explorer is in it
      await new Promise((f) => setTimeout(f, 100));
      if (q && q.active === id) r.direct.push(q.direct);
      for (const h of W.held) if (!held0.has(h) && h !== id) passed.add(h);
    }
    r.secs = Math.round((performance.now() - t0) / 1000);
    r.kind = W.ctl.dialog?.kind || null; r.place = W.ctl.dialog?.data?.place?.id || null; r.physical = W.ctl.dialog?.data?.physical;
    r.gap = Math.round(Math.hypot(W.player.x - p.point[0], W.player.y - p.point[1]));
    r.passed = [...passed];
    r.ledger = (W.state.questLedger || []).filter((e) => e.place === id).map((e) => e.bonus);
    W.player.speedSetting = W.state.speed;
    for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs();
    return r;
  }, { id, from });
  // the school, ~500 m away: it opens physically as the explorer comes up to it, nearer than the road does
  const school = await walk(SCHOOL, null);
  check(!!school.start && school.go === 'route' && school.toast.startsWith('홍성초등학교를 향해 이동해요.') && school.gap < 90 && school.kind === 'place' && school.place === SCHOOL && school.physical === true,
    `${name}: a guided walk to 홍성초등학교 from ${school.d} m leaves the road and opens it ${school.gap} m from its point (${JSON.stringify({ ...school, direct: undefined })})`);
  // the pass-by: 홍성우체국 as today's active mission, from a road at the other side of 홍주읍성 (~950 m through town)
  await page.evaluate((id) => {
    const W = window.__hs3d.world, q = W.state.dailyQuests;
    W.state.questLedger = (W.state.questLedger || []).filter((e) => !(e.day === q.day && e.place === id));
    W.state.dailyQuests = { ...q, targets: [id, ...q.targets.filter((t) => t !== id)].slice(0, 3), active: id, direct: true, started: true };
  }, POST);
  const post = await walk(POST, POST_FROM);
  check(post.go === 'route' && post.kind === 'place' && post.place === POST && post.physical === true && post.passed.length >= 2 && post.direct.length > 0 && post.direct.every(Boolean) && JSON.stringify(post.ledger) === '[50]',
    `${name}: a guided trip through 홍성읍 holds the ${post.passed.length} places it passes (${post.passed.join(', ')}), opens only 홍성우체국 and keeps the 직행 bonus (${JSON.stringify({ ...post, direct: post.direct.every(Boolean), passed: post.passed.length })})`);
  await page.evaluate(([x, y]) => { const W = window.__hs3d.world; for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs(); W.target = null; window.__hs3d.teleport(x, y); }, home);
}

// The menu's layout in its current tab (Task 4 panes, the 꾸미기 categories, the reset step): the panel inside the
// screen; its brand, tab row, tabs and scroll box, and in the open pane every block, card and the parts of each card
// (each clipped to the scroll box, so what is scrolled away does not count) inside the panel and clear of one
// another (overlaps() as ui/dom.js; parts nested in one another do not count); no button label wider than its button.
// Through the explorer's own eyes (owner, 2026-12-23): the camera button's third view. Nothing of the explorer is in the
// picture, right turns the head on the spot, up goes the way one looks, a drag looks round, and the view from above comes back as it was.
async function checkEyes(page, name, spec, shot) {
  const at = () => page.evaluate(() => { const W = window.__hs3d.world, p = W.player, q = W.camera.position, A = W.actors; return { cam: W.cam.mode, x: p.x, y: p.y, yaw: W.cam.yaw, facing: p.facing, up: Math.round((q.y - p.h) * 10) / 10, away: Math.hypot(q.x - W.actors.body.position.x, q.z - W.actors.body.position.z), own: A.body.visible, cars: Object.values(A.vehicles).some((v) => v.group.visible), zoom: W.view.zoom, fov: Math.round(W.camera.fov) }; });
  const before = await page.evaluate(() => { const H = window.__hs3d, W = H.world; for (let i = 0; i < 4 && W.ctl.paused(); i++) H.closeDialogs(); W.target = null; H.setMode('walk'); H.setCamera('tilt'); W.view.zoom = 1.4; const at = [W.player.x, W.player.y]; H.teleport(20600, 17500); return { at }; });   // an open field in 광천읍: no wall or water to slide along
  for (let i = 0; i < 2; i++) { await page.click('#cam-btn'); await sleep(500); }
  await sleep(1200); const a = await at(), label = await page.getAttribute('#cam-btn', 'aria-label'), toast = await page.textContent('#toast');
  check(a.cam === 'first' && label.endsWith('1인칭') && toast.includes('1인칭') && !a.own && !a.cars && a.up > 8 && a.up < 25 && a.away < 8 && a.zoom === 1, `${name}: the camera button's third view is through the explorer's eyes, ${a.up} m up, nothing of them in the picture (${label}; ${a.fov}°)`);
  await shot('eyes-walk');
  await page.focus('#c').catch(() => {}); await page.keyboard.down('ArrowRight'); await page.waitForFunction((y) => Math.abs(window.__hs3d.world.cam.yaw - y) > 0.2, a.yaw, { timeout: 8000 }).catch(() => {}); await page.keyboard.up('ArrowRight'); await sleep(900); const b = await at(), turned = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
  check(turned > 0.1 && Math.hypot(b.x - a.x, b.y - a.y) < 0.5, `${name}: 1인칭: → turns the head on the spot (${Math.round(turned * 57.3)}°)`);
  await page.keyboard.down('ArrowUp'); await sleep(1500); await page.keyboard.up('ArrowUp'); await sleep(1200); const c = await at(), gone = Math.hypot(c.x - b.x, c.y - b.y), way = (c.x - b.x) * Math.sin(b.yaw) - (c.y - b.y) * Math.cos(b.yaw);
  check(gone > 3 && way > gone * 0.6, `${name}: 1인칭: ↑ goes the way one looks (${Math.round(gone)} m, ${Math.round(way)} m of it straight ahead)`);
  // every vehicle has a front seat of its own (owner, 2026-12-23: not the same as on foot)
  const rig = () => page.evaluate(() => { const C = window.__hs3d.world.cockpit; return C.group.visible ? C.rig.mode : ''; }), seats = [await rig()];
  for (const mode of ['bike', 'car', 'supercar', 'slowplane', 'plane']) {
    await page.evaluate((m) => { const H = window.__hs3d; H.setMode('walk'); H.teleport(20482, 17400); H.setMode(m); }, mode); await sleep(mode.includes('plane') ? 3000 : 1500); const d = await at(); seats.push(await rig());
    if (d.own || d.cars || d.cam !== 'first') seats.push(`${mode}: ${JSON.stringify(d)}`); await shot('eyes-' + mode);
  }
  check(seats.join() === ',bike,car,supercar,slowplane,plane', `${name}: 1인칭: on foot nothing before the eyes, on each vehicle its own handlebars, dashboard or cockpit (${seats.join()})`);
  await page.evaluate(() => window.__hs3d.world.ctl && window.__hs3d.teleport(...window.__hs3d.world.world.start)); await page.click('#compass'); await sleep(900); const e = await at();
  check(e.cam === 'tilt' && e.own && e.zoom === 1.4, `${name}: the compass brings back the view from above, as near as it was, with the explorer in it (${JSON.stringify({ cam: e.cam, own: e.own, zoom: e.zoom })})`);
  await page.evaluate(([x, y]) => { const H = window.__hs3d; H.world.view.zoom = 1; H.teleport(x, y); }, before.at); await sleep(300);
}

// Room to move (owner, 2026-12-22): on foot the keys lead straight off a road into the fields, in 길로만 mode too; a car
// held aslant goes over to the side of its road, no farther than the road has room, and stays there when let go.
async function checkRoom(page, name) {
  const home = await page.evaluate(() => { const W = window.__hs3d.world; for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs(); window.__hs3d.setMode('walk'); return { at: [W.player.x, W.player.y], yaw: W.view.userYaw, cam: W.cam.mode }; });
  const road = await page.evaluate(() => {
    const W = window.__hs3d.world, far = (q) => W.places.every((p) => Math.hypot(p.point[0] - q[0], p.point[1] - q[1]) > 300);
    window.__hs3d.setCamera('tilt');
    W.state.movementMode = W.player.movementMode = 'roads'; W.target = null;
    for (const e of W.graph.edges) {
      if (e.len < 700) continue;
      const s0 = e.len * 0.3, at = W.graph.at(e, s0), t = W.graph.tangent(e, s0, 1), on = [0.3, 0.5, 0.8].map((k) => W.graph.tangent(e, e.len * k, 1));
      if (on.some((q) => q[0] * t[0] + q[1] * t[1] < 0.9) || !far(at) || !far(W.graph.at(e, e.len * 0.8))) continue;
      let open = true;   // 140 m of open, roadless ground to its right
      for (let d = 12; d <= 140 && open; d += 8) { const q = [at[0] - t[1] * d, at[1] + t[0] * d], n = W.navigator.nearest(q, null, 60); open = !W.waterGuard.blocked(q) && !W.services.collider.blocked(q[0], q[1], 14) && far(q) && (d < 60 || !n || n.d > 45); }
      if (open) return { at, yaw: Math.atan2(t[0], -t[1]), half: e.half };
    }
    return null;
  });
  check(!!road, `${name}: a road between open fields to leave (${JSON.stringify(road)})`);
  if (!road) return;
  const set = (mode) => page.evaluate(([r, mode]) => { const W = window.__hs3d.world; window.__hs3d.setMode('walk'); window.__hs3d.teleport(r.at[0], r.at[1]); W.player.heading = r.yaw; if (mode !== 'walk') window.__hs3d.setMode(mode); W.view.userYaw = r.yaw; W.cam.tx = null; }, [road, mode]);
  await set('walk');
  await page.keyboard.down('KeyD');
  await page.waitForFunction((a) => { const P = window.__hs3d.world.player; return Math.hypot(P.x - a[0], P.y - a[1]) > 90; }, road.at, { timeout: 60000, polling: 200 }).catch(() => {});
  await page.keyboard.up('KeyD');
  const off = await page.evaluate(() => { const W = window.__hs3d.world, n = W.navigator.nearest([W.player.x, W.player.y]); return { d: Math.round(n.d), setting: W.player.movementMode, mode: W.player.mode }; });
  check(off.mode === 'walk' && off.setting === 'roads' && off.d > 40, `${name}: the explorer walks off the road into the fields, ${off.d} m from the nearest road (${JSON.stringify(off)})`);
  await set('car');
  const lane = () => page.evaluate(() => { const c = window.__hs3d.world.player.car; return c && { lane: Math.round(c.lane * 10) / 10, half: c.edge.half, speed: Math.round(c.speed) }; });
  await page.keyboard.down('KeyW'); await sleep(1500);
  const before = await lane();
  await page.keyboard.down('KeyD');
  let most = before;
  for (let i = 0; i < 12; i++) { await sleep(250); const l = await lane(); if (l && l.lane > most.lane) most = l; if (most.lane > before.half * 0.5 + 2.5) break; }
  await page.keyboard.up('KeyD'); await page.keyboard.up('KeyW');
  check(before && before.lane > 0 && before.lane <= before.half * 0.5 + 1 && most.lane > before.lane + 2 && most.lane <= most.half * 0.6 + 3.1, `${name}: a car held aslant goes over to the side of its road and stays on it (${JSON.stringify({ before, most })})`);
  await page.evaluate((h) => { const W = window.__hs3d.world; for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs(); W.target = null; window.__hs3d.setMode('walk'); window.__hs3d.teleport(h.at[0], h.at[1]); W.view.userYaw = h.yaw; window.__hs3d.setCamera(h.cam); }, home);
}

async function checkMenuLayout(page, name, where) {
  const r = await page.evaluate(() => {
    const panel = document.querySelector('#menu .menu'), P = panel.getBoundingClientRect(), bad = [], out = [], wide = [];
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const inside = (q, o) => q.left >= o.left - 0.5 && q.right <= o.right + 0.5 && q.top >= o.top - 0.5 && q.bottom <= o.bottom + 0.5;
    const label = (e) => e.id || e.dataset.cat || e.dataset.mode || e.dataset.mission || e.dataset.buy || e.dataset.character || e.dataset.setting || String(e.className).split(' ')[0] || e.tagName;
    const shown = (e) => { const cs = getComputedStyle(e); return e.closest('[hidden]') === null && cs.display !== 'none' && cs.visibility !== 'hidden'; };
    const scroll = document.getElementById('menu-scroll'), S = scroll.getBoundingClientRect();
    const clip = (e) => {
      const q = e.getBoundingClientRect();
      if (!scroll.contains(e) || e === scroll) return q.width > 0 && q.height > 0 ? q : null;
      const c = { left: Math.max(q.left, S.left), top: Math.max(q.top, S.top), right: Math.min(q.right, S.right), bottom: Math.min(q.bottom, S.bottom) };
      return c.right - c.left > 0.5 && c.bottom - c.top > 0.5 ? c : null;
    };
    const pane = [...panel.querySelectorAll('.pane')].find(shown);
    const parts = [...panel.querySelectorAll(':scope > *, .tabs > [role="tab"]'), ...(pane ? pane.querySelectorAll(':scope > *, :scope > * > *, .product > *, .card > *, .mis-card > *, .opt-row > *, .seg > button') : [])]
      .filter(shown).map((e) => [e, clip(e)]).filter(([, q]) => q);
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const [a, ra] = parts[i], [b, rb] = parts[j];
      if (!a.contains(b) && !b.contains(a) && overlaps(ra, rb)) bad.push(`${label(a)} / ${label(b)}`);
    }
    if (!inside(P, { left: 0, top: 0, right: innerWidth, bottom: innerHeight })) out.push('panel');
    for (const [e, q] of parts) if (!inside(q, P)) out.push(label(e));
    for (const b of panel.querySelectorAll('button')) if (shown(b) && b.clientWidth && b.scrollWidth > b.clientWidth + 1) wide.push(label(b) + '("' + b.textContent.slice(0, 12) + '")');
    return { pane: pane?.id, parts: parts.length, bad: bad.slice(0, 6), nBad: bad.length, out: out.slice(0, 6), wide: wide.slice(0, 6) };
  });
  check(r.parts > 0 && r.nBad === 0 && r.out.length === 0 && r.wide.length === 0, `${name} menu layout ${where} (${r.pane}): ${r.parts} parts inside the panel and screen, none overlapping, labels fit${r.nBad ? ' — overlap: ' + r.bad.join(', ') : ''}${r.out.length ? ' — outside: ' + r.out.join(', ') : ''}${r.wide.length ? ' — too wide: ' + r.wide.join(', ') : ''}`);
}

// The HUD in play (Task 3): its pieces — home, where, coins, the discovery chip, the mission card, the minimap, the
// camera pad, the credit and hint, the bottom-right action row and its extras (car turns, ferry, turn hint, voyage
// chip), the vehicle picker when open — each inside the screen and clear of one another (overlaps() as ui/dom.js;
// edges that only touch do not count; nested parts do not count).
const HUD_PARTS = ['#home-btn', '.where-chip', '.coin-chip', '#found-btn', '#mission', '#minimap', '.cam-pad', '#visit-tag', '.acts-extra > *', '.acts > *', '#travel'];
async function checkHudLayout(page, name, where) {
  const r = await page.evaluate((SEL) => {
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const shown = (e) => { const q = e.getBoundingClientRect(), cs = getComputedStyle(e); return q.width > 0 && q.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && e.closest('[hidden]') === null ? q : null; };
    const parts = SEL.flatMap((s) => [...document.querySelectorAll(s)].map((e) => [e.id || s, e, shown(e)])).filter(([, , q]) => q);
    const bad = [], out = [];
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const [la, a, ra] = parts[i], [lb, b, rb] = parts[j];
      if (!a.contains(b) && !b.contains(a) && overlaps(ra, rb)) bad.push(`${la} / ${lb}`);
    }
    for (const [l, , q] of parts) if (q.left < -0.5 || q.top < -0.5 || q.right > innerWidth + 0.5 || q.bottom > innerHeight + 0.5) out.push(l);
    return { parts: parts.length, bad, out };
  }, HUD_PARTS);
  check(r.parts >= 8 && r.bad.length === 0 && r.out.length === 0, `${name} HUD layout ${where}: ${r.parts} pieces inside the screen, none overlapping${r.bad.length ? ' — overlap: ' + r.bad.join(', ') : ''}${r.out.length ? ' — outside: ' + r.out.join(', ') : ''}`);
}

// A short touch (or two) on the canvas at a screen point, dispatched back to back (a SwiftShader frame can outlast the
// 400 ms tap window): ids and points are [id, x, y]; all go down, then all come up.
async function touchAt(page, points, pointerType = 'touch') {
  await page.evaluate(([pts, kind]) => {
    const c = document.getElementById('c');
    const ev = (type, [id, x, y]) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: kind, isPrimary: id === pts[0][0], button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    for (const p of pts) ev('pointerdown', p);
    for (const p of pts) ev('pointerup', p);
  }, [points, pointerType]);
}

// 꾸미기's 발자국 and 위치 고리 in 3D and the phase-1 follow-ups (Task 9) at this viewport. No walking
// sheet of the 2D is fetched any more (the characters are 3D figures) and all three character cards show their picture. Every 꾸미기 category passes the sizes, fonts and layout. 하트 발자국 and 바다 위치 고리,
// bought with seeded coins, show at once: walking and biking leave fading hearts behind the explorer (a drop every
// 130 ms, gone after 1.5 s) and the ring sits under the walker, the bike and the car (which leaves no trail). With the
// car, a tap target's ring goes away when a turn button takes over. At night in town the street lamps near the camera
// are drawn and lit (info().lampsShown / lampsLit). On touch screens a two-finger still touch sets no target. Taken off
// again in 꾸미기, both are gone at once. The HUD's layout is checked on the way (walking, mission card open, car).
async function checkWardrobeFx(page, name, spec, shot, sheets) {
  const touch = !!spec.touch;
  await page.evaluate(() => { for (let i = 0; i < 4 && window.__hs3d.ctl.paused(); i++) window.__hs3d.closeDialogs(); window.__hs3d.setMode('walk'); document.getElementById('home-btn').click(); document.getElementById('tab-wardrobe').click(); document.querySelector('[data-cat="character"]').click(); });
  await page.waitForFunction(() => [...document.querySelectorAll('#pane-wardrobe .card.char canvas')].every((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 64) if (d[i]) n++; return n > 0; }), null, { timeout: 60000, polling: 300 }).catch(() => {});
  const lazy = await page.evaluate(() => ({
    pics: [...document.querySelectorAll('#pane-wardrobe .card.char canvas')].map((c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, colours = new Set();
      for (let i = 0; i < d.length; i += 16) colours.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4);
      return colours.size;
    }),
  }));
  check(sheets.length === 0 && lazy.pics.length === 3 && lazy.pics.every((n) => n > 12), `${name}: the three character cards show their pictures and no walking sheet was fetched (colours ${lazy.pics.join(', ')}; fetched ${sheets.join(', ') || 'none'})`);
  for (const cat of ['character', 'outfit', 'journal', 'stamp', 'trail', 'ring']) {
    await page.evaluate((c) => document.querySelector(`#pane-wardrobe [data-cat="${c}"]`).click(), cat);
    await sleep(300);
    await checkUi(page, name, `menu wardrobe ${cat}`, touch);
    await checkMenuLayout(page, name, `wardrobe ${cat}`);
    if (cat === 'trail' || cat === 'ring') await shot(`menu-wardrobe-${cat}`);
  }
  // put on 하트 발자국 and 바다 위치 고리 (bought with seeded coins, or worn when this save already owns them)
  const wear = (ids) => page.evaluate((list) => {
    const W = window.__hs3d.world, S = W.state;
    S.coins = Math.max(S.coins, 500); window.__hs3d.menu.refresh();
    for (const [cat, id, on] of list) {
      document.querySelector(`#pane-wardrobe [data-cat="${cat}"]`).click();
      const b = document.querySelector(`#pane-wardrobe [data-buy="${id}"]`);
      if ((b.textContent === '착용 해제') !== on) b.click();
    }
    const saved = JSON.parse(localStorage.getItem('hongseong-adventure-v1')).equipped, A = W.actors;
    return { trail: S.equipped.trail, ring: S.equipped.ring, saved: [saved.trail, saved.ring], glyph: A.fx.trail?.glyph || null, fxRing: A.fx.ring, ringColour: '#' + A.ring.material.color.getHexString() };
  }, ids);
  // the character cards wear what the explorer wears: the picture changes with the 탐험복 and comes back without it
  const cards = async (outfit) => {
    await wear([['outfit', 'outfit-ocean', outfit]]);
    await page.evaluate(() => document.querySelector('#pane-wardrobe [data-cat="character"]').click());
    await sleep(1500);
    return page.evaluate(() => [...document.querySelectorAll('#pane-wardrobe .card.char canvas')].map((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i++) h = (Math.imul(h, 31) + d[i]) | 0; return h; }));
  };
  const plainCards = await cards(false), oceanCards = await cards(true), backCards = await cards(false);
  check(plainCards.length === 3 && plainCards.every((h, i) => h !== oceanCards[i] && h === backCards[i]), `${name}: the three character cards put the 바다빛 탐험복 on and take it off again (${plainCards.join('/')} → ${oceanCards.join('/')} → ${backCards.join('/')})`);
  const on = await wear([['trail', 'trail-heart', true], ['ring', 'ring-sea', true]]);
  check(on.trail === 'heart' && on.ring === 'sea' && on.saved.join() === 'heart,sea' && on.glyph === TRAILS.heart.glyph && on.fxRing === RINGS.sea && on.ringColour === RINGS.sea,
    `${name}: 하트 발자국 and 바다 위치 고리 put on in 꾸미기 reach the explorer at once and are saved (${JSON.stringify(on)})`);
  await page.evaluate(() => document.getElementById('menu-go').click());
  // a long road at least 500 m from every place (no arrival dialog on the way): walk, ride and drive along it
  const road = await page.evaluate(() => {
    const W = window.__hs3d.world, far = (q) => W.places.every((p) => Math.hypot(p.point[0] - q[0], p.point[1] - q[1]) > 500);
    for (const e of W.graph.edges) {
      if (e.len < 600) continue;
      const a = W.graph.at(e, 40), m = W.graph.at(e, e.len / 2), b = W.graph.at(e, e.len - 40);
      if (!far(a) || !far(m) || !far(b) || W.waterGuard.blocked(a) || W.waterGuard.blocked(b)) continue;
      if (!window.__hs3d.teleport(a[0], a[1])) continue;
      return { from: a, to: b, len: Math.round(e.len) };
    }
    return null;
  });
  check(!!road, `${name}: a road away from every place to walk along (${road ? road.len + ' m' : 'none'})`);
  if (!road) return;
  const fxState = (where) => page.evaluate((w) => {
    const W = window.__hs3d.world, A = W.actors, p = W.player;
    const lit = A.trail.meshes.filter((m) => m.visible);
    return {
      where: w, mode: p.mode, moving: p.moving, drops: lit.length, colours: [...new Set(lit.map((m) => '#' + m.material.color.getHexString()))],
      fading: lit.length > 1 ? Math.min(...lit.map((m) => m.material.opacity)) < Math.max(...lit.map((m) => m.material.opacity)) : null,
      maxAlpha: lit.length ? Math.max(...lit.map((m) => m.material.opacity)) : 0, glyph: A.fx.trail?.glyph || null,
      ring: A.ring.visible, ringColour: '#' + A.ring.material.color.getHexString(), ringSize: Math.round(A.ring.scale.x * 112 / 128), ringUnder: Math.hypot(A.ring.position.x - A.shadow.position.x, A.ring.position.z - A.shadow.position.z) < 0.01,
    };
  }, where);
  // set off along the road and sample the marks every 300 ms for 2.4 s (a SwiftShader frame can take a second): the
  // sample with the most drops is kept, and the screenshot is taken at it
  const ride = async (mode, file) => {
    await page.evaluate(([m, r]) => { window.__hs3d.teleport(r.from[0], r.from[1]); window.__hs3d.setMode(m); }, [mode, road]);
    await sleep(1800);   // the mode toast
    await page.evaluate((r) => { const W = window.__hs3d.world; W.target = [r.to[0], r.to[1]]; }, road);
    let best = null;
    for (let i = 0; i < 8; i++) {
      await sleep(300);
      const st = await fxState(mode);
      if (!best || st.drops > best.drops) { best = st; await shot(file); }
    }
    return best;
  };
  const walked = await ride('walk', 'fx-walk-trail-ring');
  check(walked.mode === 'walk' && walked.drops >= 2 && walked.colours.join() === TRAILS.heart.color && walked.fading && walked.maxAlpha <= 0.8 + 1e-6 && walked.ring && walked.ringColour === RINGS.sea && walked.ringUnder,
    `${name}: walking leaves fading ${walked.glyph} drops in ${walked.colours.join()} behind the explorer, the ${walked.ringColour} ring under it (${JSON.stringify(walked)})`);
  await checkHudLayout(page, name, 'walking');
  await checkUi(page, name, 'walking with the trail', touch);
  const biked = await ride('bike', 'fx-bike-trail-ring');
  check(biked.mode !== 'bike' || (biked.drops >= 2 && biked.colours.join() === TRAILS.heart.color && biked.ring && biked.ringSize > walked.ringSize), `${name}: biking leaves the trail too, a wider ring under the bike (${JSON.stringify(biked)})`);
  await ride('car', 'fx-car-ring');
  await sleep(1600);   // the walk's last drops run out
  const car = await fxState('car');
  check(car.mode !== 'car' || (car.drops === 0 && car.ring && car.ringSize > biked.ringSize), `${name}: the car leaves no trail but keeps the ring, wider still (${JSON.stringify(car)})`);
  // the car turn button takes over from a tap target: its target ring goes away (phase-1 follow-up)
  if (car.mode === 'car') {
    await page.evaluate((r) => { const W = window.__hs3d.world; W.target = null; W.player.route = null; window.__hs3d.teleport(r.from[0], r.from[1]); window.__hs3d.setMode('car'); }, road);
    await sleep(1500);
    for (const [fx, fy] of [[0.7, 0.45], [0.62, 0.62], [0.78, 0.3], [0.55, 0.38]]) {   // the ground, not a pin
      await touchAt(page, [[61, Math.round(spec.viewport.width * fx), Math.round(spec.viewport.height * fy)]], touch ? 'touch' : 'mouse');
      await sleep(600);
      // a pin is 찾아가기 now (P30): its trip has no tap ring, so only a ground tap ends the search
      if (await page.evaluate(() => { const W = window.__hs3d.world; if (W.target && W.tapRing?.visible) return true; W.target = null; for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs(); return false; })) break;
    }
    const turn = await page.evaluate(() => {
      const W = window.__hs3d.world, b = document.getElementById('turn-left');
      const before = { target: !!W.target, ring: !!W.tapRing?.visible, button: !b.hidden };
      b.click();
      return { before, after: { target: !!W.target, ring: !!W.tapRing?.visible, turn: W.turn || W.player.car?.intent || null } };
    });
    check(turn.before.target && turn.before.ring && turn.before.button && !turn.after.target && !turn.after.ring, `${name}: a car turn button clears the tap target and its ring (${JSON.stringify(turn)})`);
    await checkHudLayout(page, name, 'car with turn buttons');
  }
  await page.evaluate(() => { const W = window.__hs3d.world; W.target = null; W.player.route = null; window.__hs3d.setMode('walk'); });
  // the mission card open over play: still clear of every other HUD piece
  const openCard = await page.evaluate(() => { const t = document.getElementById('mission-toggle'), was = t.getAttribute('aria-expanded') === 'true'; if (!was) t.click(); return was; });
  await sleep(400);
  await checkHudLayout(page, name, 'mission card open');
  if (!openCard) await page.evaluate(() => document.getElementById('mission-toggle').click());
  // night in 홍성읍 (by 홍주읍성): the lamps near the camera are drawn and lit; the ring under the explorer at night
  await page.evaluate(() => { const W = window.__hs3d.world, p = W.byId.get('hongju').point; window.__hs3d.teleport(p[0], p[1] + 150); window.__hs3d.applyTime('night'); });
  await sleep(3500);
  await page.evaluate(() => { const W = window.__hs3d.world; for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs(); });
  await sleep(1000);
  const night = await page.evaluate(() => { const i = window.__hs3d.info(), W = window.__hs3d.world; return { lamps: i.lamps, shown: i.lampsShown, lit: i.lampsLit, time: W.timeKey, ring: W.actors.ring.visible }; });
  await shot('fx-night-town');
  check(night.time === 'night' && night.shown > 0 && night.lit === night.shown && night.shown <= night.lamps && night.ring, `${name}: at night in town ${night.lit} street lamps are drawn and lit near the camera (of ${night.lamps}), the ring still shows (${JSON.stringify(night)})`);
  await page.evaluate(() => window.__hs3d.applyTime('day'));
  const day = await page.evaluate(() => window.__hs3d.info().lampsLit);
  check(day === 0, `${name}: by day no lamp is lit (${day})`);
  // a two-finger still touch on the map is no tap (phase-1 follow-up)
  if (touch) {
    await page.evaluate(() => { window.__hs3d.world.target = null; });
    const w = spec.viewport.width, h = spec.viewport.height;
    await touchAt(page, [[71, Math.round(w * 0.6), Math.round(h * 0.4)], [72, Math.round(w * 0.8), Math.round(h * 0.45)]]);
    await touchAt(page, [[73, Math.round(w * 0.2), Math.round(h * 0.7)], [74, Math.round(w * 0.75), Math.round(h * 0.4)]]);
    await sleep(300);
    const two = await page.evaluate(() => ({ target: !!window.__hs3d.world.target, dialog: window.__hs3d.ctl.paused() }));
    check(!two.target && !two.dialog, `${name}: two-finger still touches (both on the map, one in the stick zone) set no target and open nothing (${JSON.stringify(two)})`);
    await page.evaluate(() => { for (let i = 0; i < 4 && window.__hs3d.ctl.paused(); i++) window.__hs3d.closeDialogs(); });
  }
  // taken off again in 꾸미기: gone at once, and nothing is left behind while walking on
  await page.evaluate(() => { document.getElementById('home-btn').click(); document.getElementById('tab-wardrobe').click(); });
  const off = await wear([['trail', 'trail-heart', false], ['ring', 'ring-sea', false]]);
  const gone = await page.evaluate(() => { const A = window.__hs3d.world.actors; return { drops: A.trail.meshes.filter((m) => m.visible).length, ring: A.ring.visible }; });
  check(off.trail === 'default' && off.ring === 'default' && off.saved.join() === 'default,default' && !off.glyph && !off.fxRing && gone.drops === 0 && !gone.ring, `${name}: taken off in 꾸미기, the trail and ring are gone at once (${JSON.stringify({ ...off, ...gone })})`);
  await page.evaluate(() => document.getElementById('menu-go').click());
  await page.evaluate((r) => { window.__hs3d.teleport(r.from[0], r.from[1]); window.__hs3d.world.target = [r.to[0], r.to[1]]; }, road);
  await sleep(1800);
  const bare = await fxState('bare');
  check(bare.drops === 0 && !bare.ring, `${name}: walking on leaves no trail and shows no ring (${JSON.stringify(bare)})`);
  await page.evaluate(() => { const W = window.__hs3d.world; W.target = null; W.player.route = null; });
}

// The low-frame-rate card (spec §9, ui/lite-card.js) at this viewport, on the real measurement: 화질 낮음 (the lightest
// quality) through 설정, the session's flag cleared, then play; SwiftShader draws far under 20 fps, so 10 s of play
// brings the card. It is a dialog over play (paused, the focus inside on 3D로 계속하기, Tab kept in, the HUD inert) with
// 3D로 계속하기 and 가벼운 2D로 열기 (./2d/), passing the sizes, fonts and layout. The desktop also keeps the menu open long
// enough for it and sees it wait (never behind a dialog), and closes it once with Escape. 3D로 계속하기 closes into play
// and it does not come again this session, though play stays slow. Then 화질 자동 again. Its link: checkViews.
async function checkLiteCard(page, name, spec, shot) {
  const touch = !!spec.touch, desktop = !touch;
  const cardOpen = () => page.evaluate(() => !document.getElementById('lite-dialog').hidden);
  const waitCard = async (ms) => { try { await page.waitForFunction(() => !document.getElementById('lite-dialog').hidden, null, { timeout: ms, polling: 250 }); return true; } catch { return false; } };
  const setup = await page.evaluate((KEY) => {
    const W = window.__hs3d.world;
    for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs();
    W.target = null;
    document.getElementById('home-btn').click(); document.getElementById('tab-settings').click();
    document.querySelector('[data-setting="quality"] [data-value="low"]').click();
    sessionStorage.removeItem(KEY);   // the init script set it so the other checks run without the card
    return { mode: W.qstate.mode, menu: W.ctl.dialog?.kind, flag: sessionStorage.getItem(KEY) };
  }, SEEN_KEY);
  check(setup.mode === 'low' && setup.menu === 'menu' && setup.flag === null, `${name}: low-fps card set up: 화질 낮음 through 설정, the session flag cleared (${JSON.stringify(setup)})`);
  if (desktop) {
    // a dialog open for longer than the card needs: it does not come behind it
    await sleep(14000);
    const behind = await page.evaluate(() => ({ card: !document.getElementById('lite-dialog').hidden, kind: window.__hs3d.ctl.dialog?.kind }));
    check(!behind.card && behind.kind === 'menu', `${name}: the low-fps card does not come while the menu is open for 14 s (${JSON.stringify(behind)})`);
  }
  const t0 = Date.now();
  await page.evaluate(() => document.getElementById('menu-go').click());   // into play
  let shown = await waitCard(60000);
  const st = await page.evaluate(() => {
    const W = window.__hs3d.world, panel = document.getElementById('lite-panel'), a = document.activeElement;
    return { kind: W.ctl.dialog?.kind, paused: W.ctl.paused(), role: panel.getAttribute('role'), modal: panel.getAttribute('aria-modal'), title: document.getElementById('lite-title').textContent,
      focus: a?.id, inside: panel.contains(a), hudInert: document.querySelector('.hud-br').inert, canvasInert: document.getElementById('c').inert,
      buttons: [...panel.querySelectorAll('footer .btn')].map((b) => [b.tagName, b.id, b.textContent, b.href || '']), fps: W.fps, slowMs: W.slow.slowMs, quality: W.qstate.mode };
  });
  const base = new URL(SUB, page.url()).href;
  const want = JSON.stringify([['BUTTON', 'lite-stay', '3D로 계속하기', ''], ['A', 'lite-open', '가벼운 2D로 열기', base + '2d/']]);
  check(shown && st.kind === 'lite' && st.paused && st.role === 'dialog' && st.modal === 'true' && st.focus === 'lite-stay' && st.inside && st.hudInert && JSON.stringify(st.buttons) === want && st.slowMs >= 10000,
    `${name}: after ${((Date.now() - t0) / 1000).toFixed(1)} s of play at ${st.fps} fps the low-fps card opens over play: paused, focus on 3D로 계속하기, the HUD inert, 3D로 계속하기 and 가벼운 2D로 열기 → ./2d/ (${JSON.stringify(st)})`);
  if (!shown) return;
  await sleep(400);
  await checkUi(page, name, 'low-fps card', touch);
  await checkPanelLayout(page, name, 'low-fps card', 'lite-panel');
  await shot('lite-card');
  const tabs = [];
  for (const key of [...Array(6).fill('Tab'), ...Array(3).fill('Shift+Tab')]) {
    await page.keyboard.press(key);
    tabs.push(await page.evaluate(() => { const a = document.activeElement; return { id: a?.id || a?.tagName, inside: !!a?.closest('#lite-panel'), body: a === document.body || a === null }; }));
  }
  // as tabStaysIn: past the last control the focus may leave the page (the body), never reach a control outside the card
  const outside = tabs.filter((t) => !t.inside && !t.body).map((t) => t.id), visited = new Set(tabs.filter((t) => t.inside).map((t) => t.id));
  check(outside.length === 0 && visited.size >= 2, `${name}: Tab stays inside the low-fps card (${[...visited].join(', ')} visited${outside.length ? ' — reached ' + outside.join(', ') : ''})`);
  if (desktop) {
    // Escape is 3D로 계속하기 too; with the flag cleared once more it comes back on the next slow window
    await page.keyboard.press('Escape');
    const esc = await page.evaluate((KEY) => ({ card: !document.getElementById('lite-dialog').hidden, paused: window.__hs3d.ctl.paused(), focus: document.activeElement?.id, flag: sessionStorage.getItem(KEY) }), SEEN_KEY);
    check(!esc.card && !esc.paused && esc.focus === 'c' && esc.flag === '1', `${name}: Escape closes the low-fps card into play, focus on the map, the session flag set (${JSON.stringify(esc)})`);
    await page.evaluate((KEY) => sessionStorage.removeItem(KEY), SEEN_KEY);
    const again = await waitCard(30000);
    check(again, `${name}: with the flag cleared the card comes again on the next slow window`);
  }
  await page.click('#lite-stay');
  const stay = await page.evaluate((KEY) => ({ card: !document.getElementById('lite-dialog').hidden, paused: window.__hs3d.ctl.paused(), screen: window.__hs3d.ctl.screen, focus: document.activeElement?.id, hudInert: document.querySelector('.hud-br').inert, flag: sessionStorage.getItem(KEY) }), SEEN_KEY);
  check(!stay.card && !stay.paused && stay.screen === 'play' && stay.focus === 'c' && !stay.hudInert && stay.flag === '1', `${name}: 3D로 계속하기 closes the card into play, focus on the map (${JSON.stringify(stay)})`);
  await sleep(8000);
  const once = await page.evaluate(() => ({ card: !document.getElementById('lite-dialog').hidden, slowMs: window.__hs3d.world.slow.slowMs, fps: window.__hs3d.world.fps }));
  check(!once.card && once.slowMs >= 10000, `${name}: the card does not come again this session though play stays slow (${JSON.stringify(once)})`);
  const auto = await page.evaluate(() => {
    const W = window.__hs3d.world;
    document.getElementById('home-btn').click(); document.getElementById('tab-settings').click();
    document.querySelector('[data-setting="quality"] [data-value="auto"]').click();
    document.getElementById('menu-go').click();
    return { mode: W.qstate.mode, paused: W.ctl.paused() };
  });
  check(auto.mode === 'auto' && !auto.paused, `${name}: 화질 자동 again after the card check`);
}

// Before any input the explorer (or the rider) stands facing the camera: at boot (a first run), after a reload (the saved
// game) and after the import (a loaded file); main.js sets player.facing so. A save that brings back a car, the boat or a
// plane shows no figure to face anything: skipped.
async function checkBootFacing(page, name, when) {
  const r = await page.evaluate(() => {
    const W = window.__hs3d.world, A = W.actors, bike = W.player.mode === 'bike', off = -A.body.rotation.y - (W.cam.yaw + Math.PI);
    return { mode: W.player.mode, who: A.character, off: +(Math.atan2(Math.sin(off), Math.cos(off)) * 180 / Math.PI).toFixed(1), stride: +A.gait.stride.toFixed(3), shown: A.body.visible && A.figure.group.visible, bike: !!A.bike?.group.visible === bike, gear: A.figure.gear, paused: W.ctl.paused() };
  });
  if (r.mode !== 'walk' && r.mode !== 'bike') { console.log(`skip ${name}: ${when}, the save brought back the ${r.mode}: no explorer to face the camera`); return; }
  check(Math.abs(r.off) < 22.5 && r.stride === 0 && r.shown && r.bike && r.gear === (r.mode === 'bike' ? 'helmet' : 'pith'),
    `${name}: ${when}, before any input, the ${r.mode === 'bike' ? 'rider' : 'explorer'} stands facing the camera (${r.off}° off) (${JSON.stringify(r)})`);
}

// A step of the automatic quality resizes the canvas, which empties it: the same frame has to draw it again. Three steps are
// brought on by slow frame times put into the sampler, and one by the 화질 setting behind the menu (drawn at 10 fps there);
// after each animation frame the canvas is copied and its middle must not be blank.
async function checkNoBlank(page, name) {
  const r = await page.evaluate(async () => {
    const W = window.__hs3d.world, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), src = W.renderer.domElement; c.width = c.height = 8;
    const frame = () => new Promise((done) => requestAnimationFrame(done));   // asked for after the game's own: runs after it
    const blank = () => { g.clearRect(0, 0, 8, 8); g.drawImage(src, src.width * 0.45, src.height * 0.45, src.width * 0.1, src.height * 0.1, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]; return sum === 0; };
    const out = { steps: 0, blank: 0, menu: 0, menuBlank: 0 }, set = (v) => document.querySelector(`[data-setting="quality"] [data-value="${v}"]`).click();
    for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs();
    for (let i = 0; i < 3; i++) { const q = W.qstate; await frame(); W.frameTimes = Array(40).fill(90); W.lastCheck = 0; for (let k = 0; k < 3; k++) { await frame(); if (blank()) out.blank++; } if (W.qstate !== q) out.steps++; }
    document.getElementById('home-btn').click(); document.getElementById('tab-settings').click();
    for (const v of ['low', 'high', 'auto']) { const size = src.width; await frame(); set(v); await frame(); if (blank()) out.menuBlank++; if (src.width !== size) out.menu++; }
    document.getElementById('menu-go').click();
    return out;
  });
  check(r.steps > 0 && r.blank === 0 && r.menu > 0 && r.menuBlank === 0, `${name}: no blank picture while the quality changes, on its own (${r.steps} steps) or from 설정 (${r.menu} new sizes) (${JSON.stringify(r)})`);
}

// Phases 3a and 3c, natural character motion (sim/player.js facing and speed ramp, world/actors.js and world/npcs.js posing
// the figures of world/figure/), at the desktop (spec.motion 'all') and the phone ('stop'). SwiftShader draws a frame in far
// more than 0.05 s, the longest step main.js frame() takes, so the game runs slower than the clock: every time here is game
// time (the sum of the frames' dt, clamped as frame() does) and every count is per rendered frame, from a log
// (window.__motion) taken in a requestAnimationFrame callback asked for after the game's own, so each entry is the frame as
// drawn (`sync`: its timestamp is world.last). All on a long straight road taken from the walking graph, 250 m or more from
// every place, so no arrival pauses a walk.
//   - walk across a road (desktop): 길로만 on, the camera turned so the road runs 22.5° off straight ahead: over 3 s after
//     the first 0.3 s the explorer goes straight up the screen, not along the road, and the body heads that way
//   - stop (desktop with the keyboard, phone with the touch stick): let go mid-stride at 느리게 (0.75): from the frame
//     player.moving turns false the running pose fades out within 0.4 s, the feet staying at the step they were in (the
//     phase stands still), and from the release on the thigh never swings faster than it did running
//   - camera turn (desktop): standing, a mouse drag turns the camera 90°: the body keeps its heading, so another side shows
//   - preview strip (desktop): 8 screenshots 120 ms of game time apart (to the 0.05 s frame) of the walker starting,
//     walking and stopping, the game frozen for each: motion-strip-<viewport>-<1..8>.png in OUT
//   - 움직임 줄이기 (desktop): with it on (through 설정) the walker neither bounces, leans, breathes nor gestures over 2 s of
//     walking and the stop, its shadow keeps its size and its legs still stride, and a villager the explorer comes up to
//     (its greeting armed) turns to it without waving, as every villager in 3D stays still; with it off the walk bounces,
//     the stand breathes and the villager waves, turns and breathes, each within the plan's caps (bounce 1.5 m, lean
//     0.06 rad, breathing 1.8 %). It is turned off again afterwards.
async function checkMotion(page, name, spec) {
  const desktop = spec.motion === 'all';
  const home = await page.evaluate(() => {
    const W = window.__hs3d.world, r = { at: [W.player.x, W.player.y], yaw: W.view.userYaw, zoom: W.view.zoom, cam: W.cam.mode, movement: W.player.movementMode };
    for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs();
    W.target = null;
    window.__hs3d.setCamera('tilt');
    window.__hs3d.setMode('walk');
    W.state.movementMode = W.player.movementMode = 'roads';
    return r;
  });
  // the road: the walking graph's ways through nodes of degree 2 (no junction where the keys could choose another way),
  // straight to ±4° for 450 m or more, dry, 250 m or more from every place; the one whose first 300 m bends most often
  // across its middle heading (the row boundary goes there), then the most bent, then the longest
  const road = await page.evaluate(() => {
    const W = window.__hs3d.world, N = W.navigator.graph.nodes, deg = (i) => N[i].edges.size, TOL = 4 * Math.PI / 180;
    const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
    const head = (u, v) => Math.atan2(v[0] - u[0], -(v[1] - u[1]));
    const seen = new Set(), runs = [], key = (a, b) => (a < b ? a + ',' + b : b + ',' + a);
    for (let s = 0; s < N.length; s++) {
      if (deg(s) === 2) continue;
      for (const [first] of N[s].edges) {
        if (seen.has(key(s, first))) continue;
        const way = [s, first];
        seen.add(key(s, first));
        for (let prev = s, cur = first; deg(cur) === 2;) {
          const [[a], [b]] = [...N[cur].edges], next = a === prev ? b : a;
          if (seen.has(key(cur, next))) break;
          seen.add(key(cur, next)); prev = cur; cur = next; way.push(cur);
        }
        for (let i = 0; i < way.length - 1;) {
          const h0 = head(N[way[i]].p, N[way[i + 1]].p);
          let j = i + 1;
          while (j < way.length - 1 && Math.abs(wrap(head(N[way[j]].p, N[way[j + 1]].p) - h0)) <= TOL) j++;
          const pts = way.slice(i, j + 1).map((n) => N[n].p);
          let len = 0;
          for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
          if (len >= 450) runs.push({ pts, len, h0 });
          i = j;
        }
      }
    }
    const near = (q, pts, r) => pts.some((u, k) => {
      if (!k) return false;
      const v = pts[k - 1], dx = v[0] - u[0], dy = v[1] - u[1], t = Math.max(0, Math.min(1, ((q[0] - u[0]) * dx + (q[1] - u[1]) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(q[0] - u[0] - t * dx, q[1] - u[1] - t * dy) < r;
    });
    const fit = runs.filter((r) => r.pts.every((p) => !W.waterGuard.blocked(p)) && !W.places.some((p) => near(p.point, r.pts, 250))).map((r) => {
      const hs = [];   // the headings over the 300 m walked from the start point (30 m in), about the run's first one
      for (let k = 1, at = 0; k < r.pts.length && at < 330; k++) {
        const d = Math.hypot(r.pts[k][0] - r.pts[k - 1][0], r.pts[k][1] - r.pts[k - 1][1]);
        if (at + d > 30) hs.push(wrap(head(r.pts[k - 1], r.pts[k]) - r.h0));
        at += d;
      }
      const lo = Math.min(...hs), hi = Math.max(...hs), mid = (lo + hi) / 2;
      let crossings = 0;
      for (let k = 1; k < hs.length; k++) if ((hs[k] - mid) * (hs[k - 1] - mid) < 0) crossings++;
      return { ...r, mid: r.h0 + mid, spread: hi - lo, crossings, segs: hs.length };
    }).sort((a, b) => b.crossings - a.crossings || b.spread - a.spread || b.len - a.len);
    const r = fit[0];
    if (!r) return null;
    window.__motionRoad = { start: [r.pts[0][0] + Math.sin(r.h0) * 30, r.pts[0][1] - Math.cos(r.h0) * 30], dir: r.mid };
    return { candidates: fit.length, from: r.pts[0].map(Math.round), len: Math.round(r.len), nodes: r.pts.length, segs: r.segs, crossings: r.crossings, spread: +(r.spread * 180 / Math.PI).toFixed(2) };
  });
  check(!!road, `${name}: motion checks on a straight road far from places (${JSON.stringify(road)})`);
  if (!road) return null;
  // the per-frame log and its helpers (window.__motion)
  await page.evaluate(() => {
    const W = window.__hs3d.world, A = W.actors, P = W.player, L = W.npcLayer;
    // the lowest point of the boots as drawn (the skinned mesh), over the ground under the figure, the bounce taken off
    const v = A.body.position.clone(), soles = new Map();
    const sole = () => {
      const m = Object.values(A.figure.bodies).find((g) => g.visible).children[0], at = m.geometry.attributes.position;
      if (!soles.has(m)) soles.set(m, Array.from({ length: at.count }, (_, i) => i).filter((i) => at.getY(i) < 1.2));
      let y = Infinity;
      for (const i of soles.get(m)) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); y = Math.min(y, v.y); }
      return y - A.body.position.y - A.figure.bones.root.position.y;
    };
    const M = window.__motion = { log: [], gen: 0, hook: null, npc: null, raf: null, held: [] };
    M.start = () => {
      const gen = ++M.gen;
      M.log = []; M.hook = null;
      const tick = (now) => {
        if (gen !== M.gen) return;
        requestAnimationFrame(tick);
        const B = A.figure.bones;
        const prev = M.log[M.log.length - 1], inp = W.controls.read(), dt = prev ? Math.min(0.05, Math.max(0.001, (W.last - prev.last) / 1000)) : 0;
        const e = {
          now, sync: W.last === now, last: W.last, gt: (prev ? prev.gt : 0) + dt, paused: W.ctl.paused(), input: Math.hypot(inp.x, inp.y),
          moving: P.moving, speed: P.speed, x: P.x, y: P.y, facing: P.facing, yaw: W.cam.yaw, phase: P.phase,
          // the figure as posed: its heading, how much of the run is in it, the right thigh, the bounce, the lean, the breath
          head: -A.body.rotation.y, stride: A.gait.stride, leg: B.legR.rotation.x, lift: B.root.position.y, foot: sole(), ground: A.body.position.y - W.field.renderY(P.x, P.y), roll: A.body.rotation.z, breath: B.chest.scale.y - 1, shadow: A.shadow.scale.x, act: A.figure.gesture?.name || null,
        };
        if (M.npc !== null) {   // the watched villager, and every one in 3D now
          const it = L.items[M.npc], dx = P.x - it.npc.point[0], dy = P.y - it.npc.point[1], f = it.figure, shown = L.items.filter((n) => n.figure?.group.visible);
          const off = f ? -f.group.rotation.y - Math.atan2(dx, -dy) : NaN;
          e.npc = { d: Math.hypot(dx, dy), shown: !!f?.group.visible && !it.sprite.visible, wave: f?.gesture?.name === 'wave', off: Math.abs(Math.atan2(Math.sin(off), Math.cos(off))), breath: f ? f.bones.chest.scale.y - 1 : 0 };
          e.npcShown = shown.length;
          e.npcBusy = shown.filter((n) => n.figure.gesture || n.figure.bones.chest.scale.y !== 1 || n.figure.bones.root.position.y !== 0).length;
        }
        M.log.push(e);
        if (M.hook) M.hook(e);
      };
      requestAnimationFrame(tick);
    };
    M.stop = () => { M.gen++; const l = M.log; M.log = []; return l; };
    M.frames = (n) => new Promise((r) => { const end = M.log.length + n; const f = () => (M.log.length >= end ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    // at a road point, the camera snapped to `yaw` (tilt: view.userYaw)
    M.place = (at, yaw) => { const p = window.__hs3d.teleport(at[0], at[1]); W.view.userYaw = yaw; W.cam.tx = null; return p; };
    // the strip: frozen once the game time since the first frame with input reaches t, after the one frame the game has
    // already asked for; every animation frame asked for meanwhile waits for thaw()
    M.freezeAt = (t) => new Promise((resolve) => {
      let next = false;
      M.hook = (e) => {
        const i0 = M.log.findIndex((x) => x.input > 0);
        if (next) { M.hook = null; resolve({ gt: +(e.gt - M.log[i0].gt).toFixed(2), stride: +e.stride.toFixed(2), speed: +e.speed.toFixed(1) }); return; }
        if (i0 < 0 || e.gt - M.log[i0].gt < t - 1e-9) return;
        next = true;
        M.raf = window.requestAnimationFrame; M.held = [];
        window.requestAnimationFrame = (cb) => { M.held.push(cb); return 0; };
      };
    });
    M.thaw = () => { const raf = M.raf; if (!raf) return; window.requestAnimationFrame = raf; M.raf = null; for (const cb of M.held.splice(0)) raf(cb); };
  });
  const startLog = () => page.evaluate(() => window.__motion.start());
  const stopLog = () => page.evaluate(() => window.__motion.stop());
  const frames = (n) => page.evaluate((k) => window.__motion.frames(k), n);
  const gameTime = (t) => page.waitForFunction((g) => { const l = window.__motion.log, i = l.findIndex((e) => e.input > 0); return i >= 0 && l[l.length - 1].gt - l[i].gt >= g; }, t, { timeout: 180000, polling: 100 });
  const deg = (a) => +(a * 180 / Math.PI).toFixed(1);
  const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
  const steps = (log, f) => log.slice(1).map((e, i) => Math.abs(f(e, log[i])));   // the change from one frame to the next
  const turned = (log) => steps(log, (e, q) => wrap(e.phase - q.phase)).reduce((n, d) => n + d, 0);   // the stride's phase, which wraps at a full turn
  const unsynced = (log) => log.filter((e) => !e.sync || e.paused).length;
  const most = (log, f) => (log.length ? +Math.max(...log.map((e) => Math.abs(f(e)))).toFixed(4) : null);
  const result = {};

  // ---- the stop: at 느리게 to a steady walk (95 % of 78 x 0.75 m/s), let go after a full stride with a leg well out, then stand
  const stop = async (how, tries = 3) => {
    await page.evaluate(() => { const W = window.__hs3d.world, R = window.__motionRoad; W.player.speedSetting = 0.75; window.__motion.place(R.start, R.dir - Math.PI / 4); });
    await startLog(); await frames(3);
    await page.evaluate((stick) => {
      const M = window.__motion;
      M.released = false; M.full = 0;
      if (stick) {   // the floating stick as dragStick drives it: pressed in the stick zone, pushed up, held there
        const c = document.getElementById('c'), x = Math.round(innerWidth * 0.2), y = Math.round(innerHeight * 0.7);
        const ev = (type, cx, cy) => c.dispatchEvent(new PointerEvent(type, { pointerId: 43, pointerType: 'touch', isPrimary: true, clientX: cx, clientY: cy, bubbles: true, cancelable: true, buttons: type === 'pointerup' ? 0 : 1 }));
        M.up = () => ev('pointerup', x + 4, y - 60);
        ev('pointerdown', x, y); ev('pointermove', x + 2, y - 30); ev('pointermove', x + 4, y - 60);
      }
      M.hook = (e) => {
        if (e.speed < 0.95 * 58.5) return;
        const q = M.log[M.log.length - 2], d = e.phase - q.phase;
        M.full += Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));   // a full stride first, the measure for the stop
        if (M.full < 2 * Math.PI || Math.abs(e.leg) < 0.4) return;
        M.released = true; M.hook = null;
        if (stick) M.up();
      };
    }, how === 'stick');
    if (how === 'keys') await page.keyboard.down('KeyW');
    await page.waitForFunction(() => window.__motion.released, null, { timeout: 180000, polling: 50 });
    if (how === 'keys') await page.keyboard.up('KeyW');
    // until it has stood for 12 frames (or 120 frames after the release)
    await page.waitForFunction(() => { const l = window.__motion.log, i = l.findLastIndex((e) => e.input > 0), rest = i < 0 ? [] : l.slice(i + 1); return rest.length > 120 || (rest.length > 12 && rest.slice(-12).every((e) => !e.moving && e.stride < 0.05)); }, null, { timeout: 180000, polling: 100 });
    const log = await stopLog();
    await page.evaluate(() => { const W = window.__hs3d.world; W.player.speedSetting = W.state.speed; });
    const rel = log.findLastIndex((e) => e.input > 0) + 1;   // the first frame drawn without input
    const k0 = rel > 0 ? log.findIndex((e, i) => i >= rel && !e.moving) : -1;   // player.moving turns false
    const ks = k0 > 0 ? log.findIndex((e, i) => i >= k0 && e.stride < 0.05) : -1;   // the run has faded out of the pose
    const ran = log.slice(0, Math.max(0, rel)).filter((e) => e.speed >= 0.9 * 58.5), after = k0 > 0 ? log.slice(k0) : [], swing = (e, q) => e.leg - q.leg;
    const r = {
      speed: rel > 0 ? +log[rel - 1].speed.toFixed(1) : null, legAtRelease: rel > 0 ? +log[rel - 1].leg.toFixed(2) : null, glideFrames: k0 - rel, fadeFrames: ks - k0,
      standAfter: ks > 0 ? +(log[ks].gt - log[k0].gt).toFixed(3) : null, realMs: ks > 0 ? Math.round(log[ks].now - log[k0].now) : null,
      swingRunning: +Math.max(0, ...steps(ran, swing)).toFixed(3), swingStopping: rel > 0 ? +Math.max(0, ...steps(log.slice(rel - 1), swing)).toFixed(3) : null,
      marches: after.length ? +turned(after).toFixed(4) : null, back: after.length ? steps(after, (e, q) => Math.max(0, e.stride - q.stride)).filter((d) => d > 1e-9).length : null,
      legAtEnd: +log[log.length - 1].leg.toFixed(3), unsynced: unsynced(log), frames: log.length,
    };
    // where a frame takes a second the key may come up a frame late, with the legs together again: no stop in mid-stride, so once more
    if (rel > 0 && Math.abs(r.legAtRelease) < 0.4 && tries > 1) { console.log(`  ${name}: let go with the leg ${r.legAtRelease} rad out, too late: again`); return stop(how, tries - 1); }
    check(rel > 0 && Math.abs(r.legAtRelease) >= 0.4 && k0 > rel && ks >= k0 && r.standAfter <= 0.4 && r.swingStopping <= r.swingRunning * 1.05 && r.marches === 0 && r.back === 0 && Math.abs(r.legAtEnd) < 0.05 && r.unsynced === 0,
      `${name}: let go mid-stride (${how === 'keys' ? 'the keyboard' : 'the touch stick'}; the leg ${r.legAtRelease} rad out at ${r.speed} m/s), the walker glides ${r.glideFrames} frames, then stands ${r.standAfter} s of game time after player.moving turns false (<= 0.4 s; ${r.fadeFrames} frames, ${r.realMs} ms of the clock), without a jump (the thigh ${r.swingStopping} rad a frame at most, running ${r.swingRunning}) or a step on the spot (${JSON.stringify(r)})`);
    return r;
  };

  if (desktop) {
    // ---- the walk straight up the screen, the road 22.5° right of it: the explorer goes its own way, not the road's
    await page.evaluate(() => { const R = window.__motionRoad; window.__motion.place(R.start, R.dir - Math.PI / 8); const p = window.__hs3d.world.player; p.facing = p.heading = R.dir + Math.PI / 8; });   // 45° off the way, whatever went before: what is left of that turn after 0.3 s counts
    await startLog(); await frames(3);
    await page.keyboard.down('KeyW');
    await gameTime(3.3);
    await page.keyboard.up('KeyW');
    await frames(3);
    const walk = await stopLog(), dir = await page.evaluate(() => window.__motionRoad.dir - Math.PI / 8);
    const i0 = walk.findIndex((e) => e.input > 0), win = i0 < 0 ? [] : walk.filter((e) => e.input > 0 && e.gt - walk[i0].gt >= 0.3 - 1e-9 && e.gt - walk[i0].gt <= 3.3 + 1e-9);
    const a = walk[Math.max(0, i0)], b = win[win.length - 1] || a, dx = b.x - a.x, dy = b.y - a.y;
    const d = {
      offHeading: deg(Math.max(0, ...win.map((e) => Math.abs(wrap(e.head - e.facing))))), offWay: deg(Math.max(0, ...win.map((e) => Math.abs(wrap(e.head - dir))))), turn: deg(Math.max(0, ...steps(win, (e, q) => wrap(e.head - q.head)))), frames: win.length, secs: win.length ? +(b.gt - win[0].gt).toFixed(2) : 0,
      strides: +(turned(win) / (2 * Math.PI)).toFixed(1), foot: most(walk, (e) => e.foot), ground: most(walk, (e) => e.ground), along: Math.round(dx * Math.sin(dir) - dy * Math.cos(dir)), aside: Math.round(Math.abs(dx * Math.cos(dir) + dy * Math.sin(dir))), speed: +b.speed.toFixed(1), unsynced: unsynced(walk),
    };
    result.diagonal = d;
    check(d.offHeading < 0.2 && d.offWay < 1 && d.turn <= 15 && d.strides > 2 && d.foot < 0.6 && d.ground === 0 && d.secs >= 2.9 && d.along > 150 && d.aside < 3 && d.unsynced === 0,
      `${name}: walking straight up the screen over a road that runs across it for ${d.secs} s of game time after the first 0.3 s, the body heads that way (within ${d.offWay}°), turns ${d.turn}° a frame at most (<= 15) and its lower boot keeps on the ground (within ${d.foot} m), ${d.strides} strides (${JSON.stringify(d)})`);
    // motion on, the control for 움직임 줄이기 below: the steps bounce and the body leans into the first turn
    result.normal = { bounce: most(win, (e) => e.lift), lean: most(walk, (e) => e.roll) };

    // ---- the stop at the keyboard
    result.stop = await stop('keys');

    // ---- the camera turn: standing, seen from behind; a mouse drag turns the camera 90° (controls.js: 0.006 rad a pixel) in 20 steps, one a frame
    await page.evaluate(() => { const W = window.__hs3d.world; W.view.userYaw = W.player.facing; W.cam.tx = null; });
    await startLog(); await frames(3);
    const at = await page.evaluate(() => { const x = Math.round(innerWidth * 0.62), y = Math.round(innerHeight * 0.4); return { x, y, on: document.elementFromPoint(x, y)?.id }; });
    await page.mouse.move(at.x, at.y); await page.mouse.down();
    for (let i = 1; i <= 20; i++) { await page.mouse.move(at.x + (Math.PI / 2 / 0.006) * i / 20, at.y); await frames(1); }
    await page.mouse.up();
    await page.waitForFunction(() => { const W = window.__hs3d.world, d = Math.abs(((W.cam.yaw - W.view.userYaw) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI); return d < 0.2 * Math.PI / 180; }, null, { timeout: 180000, polling: 200 });
    await frames(3);
    const turn = await stopLog();
    const t0 = turn[2], t1 = turn[turn.length - 1];
    const c = {
      on: at.on, turned: deg(wrap(t1.yaw - t0.yaw)), seenFrom: [deg(wrap(t0.yaw - t0.head)), deg(wrap(t1.yaw - t1.head))], body: deg(Math.max(...turn.map((e) => Math.abs(wrap(e.head - t0.head))))), frames: turn.length,
      moved: Math.round(Math.hypot(t1.x - t0.x, t1.y - t0.y)), unsynced: unsynced(turn),
    };
    result.camera = c;
    check(c.on === 'c' && Math.abs(c.seenFrom[0]) < 1 && Math.abs(Math.abs(c.turned) - 90) < 2 && c.body === 0 && Math.abs(Math.abs(c.seenFrom[1]) - 90) < 2 && c.moved === 0 && c.unsynced === 0,
      `${name}: standing, the camera turned ${c.turned}° by a mouse drag shows the explorer from the side: the body keeps its heading (${JSON.stringify(c)})`);

    // ---- the preview strip: seen from the side, zoomed in; D held for about 0.3 s
    await page.evaluate(() => { const W = window.__hs3d.world, R = window.__motionRoad; window.__motion.place(R.start, R.dir - Math.PI / 2); W.view.zoom = 0.55; });
    await startLog(); await frames(6);
    const shots = [];
    await page.keyboard.down('KeyD');
    for (let i = 0; i < 8; i++) {
      const e = await page.evaluate((t) => window.__motion.freezeAt(t), 0.12 * i);
      const file = `motion-strip-${name}-${i + 1}.png`;
      await page.screenshot({ path: path.join(OUT, file) });
      if (i === 2) await page.keyboard.up('KeyD');
      await page.evaluate(() => window.__motion.thaw());
      shots.push({ file, ...e });
    }
    await page.keyboard.up('KeyD');
    await stopLog();
    await page.evaluate(() => { window.__hs3d.world.view.zoom = 1; });
    result.strip = shots;
    check(shots[0].speed > 0 && shots[3].speed < shots[2].speed && shots[7].speed === 0 && shots[2].stride > 0.8 && shots[7].stride < 0.3,
      `${name}: the motion strip, 8 shots of the walker starting, walking and stopping: ${shots.map((s) => `${s.file} +${s.gt} s stride ${s.stride} ${s.speed} m/s`).join(' · ')}`);

    // ---- 움직임 줄이기: the NPC is the first one a teleport puts within the talk radius (80 m); it greets an explorer
    // coming from beyond 450 m (the road start, 600 m or more away)
    const npc = await page.evaluate(() => {
      const L = window.__hs3d.world.npcLayer, R = window.__motionRoad;
      for (let i = 0; i < L.items.length; i++) {
        const q = L.items[i].npc.point;
        if (Math.hypot(q[0] - R.start[0], q[1] - R.start[1]) < 600) continue;
        const p = window.__hs3d.teleport(q[0] + 30, q[1]);
        if (p && Math.hypot(p[0] - q[0], p[1] - q[1]) < 60) return { i, id: L.items[i].npc.id, point: q.map(Math.round) };
      }
      return null;
    });
    check(!!npc, `${name}: an NPC to come up to (${JSON.stringify(npc)})`);
    const greet = async () => {
      if (!npc) return null;
      await page.evaluate((i) => { const R = window.__motionRoad; window.__hs3d.teleport(R.start[0], R.start[1]); window.__motion.npc = i; }, npc.i);
      await startLog(); await frames(2);
      await page.evaluate((i) => { const q = window.__hs3d.world.npcLayer.items[i].npc.point; window.__hs3d.teleport(q[0] + 30, q[1]); }, npc.i);
      await frames(24);
      const all = await stopLog(), log = all.filter((e) => e.npc && e.npc.d <= 80);
      await page.evaluate(() => { window.__motion.npc = null; });
      const last = log[log.length - 1];
      return { frames: log.length, shown: log.filter((e) => e.npc.shown).length, waved: log.some((e) => e.npc.wave), off: last ? deg(last.npc.off) : null, breath: most(log, (e) => e.npc.breath), near: most(log, (e) => e.npcShown), busy: most(log, (e) => e.npcBusy), unsynced: unsynced(all) };
    };
    const lively = await greet();
    const standing = await (async () => { await startLog(); await frames(6); return stopLog(); })();
    const on = { ...result.normal, breath: most(standing, (e) => e.breath), npc: lively };
    check(on.bounce > 0.05 && on.bounce <= 1.5 + 1e-9 && on.lean <= 0.06 + 1e-9 && on.breath > 0 && on.breath <= 0.018 + 1e-9 && !!lively && lively.shown > 6 && lively.waved && lively.off < 10 && lively.breath > 0 && lively.breath <= 0.018 + 1e-9,
      `${name}: with motion on the steps bounce (up to ${on.bounce} m), the walker leans (${on.lean} rad) and breathes standing (${on.breath}), and the villager the explorer comes up to is a 3D figure that turns to it (${lively?.off}° off) and waves (${JSON.stringify(on)})`);
    const setMotion = (v) => page.evaluate((v) => {
      const W = window.__hs3d.world;
      document.getElementById('home-btn').click(); document.getElementById('tab-settings').click();
      document.querySelector(`[data-setting="motion"] [data-value="${v}"]`).click();
      document.getElementById('menu-go').click();
      return { actors: W.actors.reduced, npcs: W.npcLayer.reduced, html: document.documentElement.classList.contains('reduce-motion'), paused: W.ctl.paused() };
    }, v);
    const off = await setMotion('off');
    check(off.actors && off.npcs && off.html && !off.paused, `${name}: 움직임 줄이기 on through 설정 (${JSON.stringify(off)})`);
    await page.evaluate(() => { const R = window.__motionRoad; window.__motion.place(R.start, R.dir - Math.PI / 8); });
    await startLog(); await frames(3);
    await page.keyboard.down('KeyW');
    await gameTime(2);
    await page.keyboard.up('KeyW');
    await page.waitForFunction(() => { const l = window.__motion.log; return l.length > 10 && l.slice(-6).every((e) => !e.moving && e.input === 0); }, null, { timeout: 180000, polling: 100 });
    const quietWalk = await stopLog();
    const w0 = quietWalk.findIndex((e) => e.input > 0), w1 = quietWalk.findLastIndex((e) => e.input > 0);
    const notPlain = (e) => e.lift !== 0 || e.roll !== 0 || e.breath !== 0 || Math.abs(e.foot) > 0.6 || e.ground !== 0 || e.act || Math.abs(e.shadow - 7.5) > 1e-9;   // actors.js shadowSize 7.5
    const legs = w0 < 0 ? [] : quietWalk.slice(w0, w1 + 1).map((e) => Math.sign(e.leg));
    const plain = { walked: w0 < 0 ? 0 : +(quietWalk[w1].gt - quietWalk[w0].gt).toFixed(2), frames: quietWalk.length, notPlain: quietWalk.filter(notPlain).length, swings: legs.filter((v, i) => i && v !== legs[i - 1]).length, unsynced: unsynced(quietWalk) };
    check(plain.walked >= 2 && plain.notPlain === 0 && plain.swings > 3 && plain.unsynced === 0,
      `${name}: with 움직임 줄이기 on, over ${plain.walked} s of walking and the stop the walker neither bounces, leans, breathes nor gestures in any of the ${plain.frames} frames, its legs still striding (${plain.swings} swings) (${JSON.stringify(plain)})`);
    const quiet = await greet();
    result.reduced = { walker: plain, npc: quiet };
    check(!!quiet && quiet.shown > 6 && !quiet.waved && quiet.off < 1 && quiet.breath === 0 && quiet.busy === 0 && quiet.unsynced === 0,
      `${name}: with 움직임 줄이기 on, the villager the explorer comes up to turns to it without waving or breathing, nor does any of the ${quiet?.near} villagers in 3D move (${JSON.stringify(quiet)})`);
    const back = await setMotion('on');
    check(!back.actors && !back.npcs && !back.html && !back.paused, `${name}: 움직임 줄이기 off again (${JSON.stringify(back)})`);
  } else result.stop = await stop('stick');

  await page.evaluate((h) => {
    const W = window.__hs3d.world;
    window.__hs3d.teleport(h.at[0], h.at[1]);
    W.state.movementMode = W.player.movementMode = h.movement;
    window.__hs3d.setCamera(h.cam);
    W.view.userYaw = h.yaw; W.view.zoom = h.zoom; W.cam.tx = null;
  }, home);
  return result;
}

// Phase 3b Task 4, the small effects (world/effects.js; the trees' wind, world/props.js setWind) at the desktop, at 화질
// 높음 (automatic quality falls to low on SwiftShader, which halves them). SwiftShader draws a frame in far more than the
// 0.05 s the game moves in one at most, while particles age by the clock: dust and trails would bunch up as on no real
// device. So the game is stepped here (window.__fx): its animation frames are held and handed timestamps 0.05 s apart, so
// the clock and the game time are one, as on a device drawing 20 fps or more. Every time below is that clock, every count
// is taken in each frame as drawn, by kind (effects.js KIND: 0 sparkle, 1 dust, 2 cloud).
//   - arrival: walking up to 홍주읍성, more than 30 sparkles within 0.3 s of its dialog opening, none left by 2 s, one burst
//     in all, none more while the explorer goes on standing there; a teleport into the place's reach raises none
//   - car: on a road 500 m from every place, no dust up to 0.35 of the top speed, dust above it, none 0.9 s after it stopped
//   - planes: the slow plane leaves none on the take-off up to half its top speed, trails (and nothing else) above it, and
//     none once it has landed; the jet leaves trails too
//   - frame time: the same 2 s of the same slow flight with motion on and off, three times each in turn. The median frame
//     (its drawing finished: a pixel is read back) with the effects on is at most 15 % over the one with them off. Not the
//     car or the jet: main.js speedFx blurs the picture at their speed, and 움직임 줄이기 stops that too (about 9 % here)
//   - the place dialog covers the sparkle and the cheer, so it shows 0.9 s after it opened (at once with 움직임 줄이기)
//   - 움직임 줄이기 (through 설정): the trail in the air goes at once; the flights, a drive and the arrival again raise
//     nothing, and the wind's amplitude is 0 in every frame (0.9 m with motion on)
//   - preview shots, the game frozen, nearer than its own camera and without the overlays in the way (the place dialog
//     covers the sparkle, the mission card, the hints and the credit): effects-sparkle.png, effects-dust.png and
//     effects-trail.png in OUT
async function checkEffects(page, name) {
  const setting = (key, value) => page.evaluate(([key, value]) => {
    const W = window.__hs3d.world, fx = window.__hs3d.effects, before = fx.live;
    for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs();
    document.getElementById('home-btn').click(); document.getElementById('tab-settings').click();
    document.querySelector(`[data-setting="${key}"] [data-value="${value}"]`).click();
    const r = { before, after: fx.live, reduced: fx.reduced };   // with no frame in between
    document.getElementById('menu-go').click();
    return { ...r, quality: W.qstate.mode, props: W.qstate.props, paused: W.ctl.paused() };
  }, [key, value]);
  const home = await page.evaluate(() => {
    const W = window.__hs3d.world, r = { at: [W.player.x, W.player.y], yaw: W.view.userYaw, zoom: W.view.zoom, pitch: W.view.pitchAdj, cam: W.cam.mode, quality: W.qstate.mode };
    for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs();
    W.target = null;
    window.__hs3d.setCamera('tilt');
    window.__hs3d.setMode('walk');
    return r;
  });
  const high = await setting('quality', 'high');
  check(high.quality === 'high' && high.props === 'high' && !high.reduced && !high.paused, `${name}: effects set up: 화질 높음 through 설정, 움직임 줄이기 off (${JSON.stringify(high)})`);
  await page.evaluate(() => {
    const H = window.__hs3d, W = H.world, P = W.player, fx = H.effects, FACTOR = { walk: 1, bike: 2, car: 4, supercar: 8, slowplane: 4, plane: 16 };   // sim/player.js
    const gl = W.renderer.getContext(), px = new Uint8Array(4);
    const F = window.__fx = { raf: null, held: [], clock: 0, log: [] };
    // hold: the frame the game has asked for runs once more, then every callback waits for step(); thaw gives them back
    // once the real clock has passed the stepped one
    F.hold = () => new Promise((resolve) => {
      F.raf = window.requestAnimationFrame; F.held = [];
      window.requestAnimationFrame = (cb) => { F.held.push(cb); return 0; };
      F.raf.call(window, () => { F.clock = Math.max(W.last, performance.now()); resolve(); });
    });
    F.thaw = () => new Promise((resolve) => {
      if (!F.raf) { resolve(); return; }
      setTimeout(() => { const raf = F.raf; window.requestAnimationFrame = raf; F.raf = null; for (const cb of F.held.splice(0)) raf.call(window, cb); resolve(); }, Math.max(0, F.clock - performance.now()));
    });
    F.step = async (n = 1) => {
      for (let k = 0; k < n; k++) {
        F.clock += 50;
        const t0 = performance.now();
        for (const cb of F.held.splice(0)) cb(F.clock);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const ms = performance.now() - t0, kinds = [0, 0, 0];
        for (let i = 0; i < fx.live; i++) kinds[fx.pool.kind[i]]++;
        const veil = document.getElementById('place-dialog'), css = veil.classList.contains('waiting') && getComputedStyle(veil);
        F.log.push({ veil: css ? `${css.opacity} ${css.pointerEvents}` : 'none', t: F.clock / 1000, ms, drawn: W.last === F.clock, live: fx.live, sparkle: kinds[0], dust: kinds[1], cloud: kinds[2], amp: W.props.wind.uWindAmp.value,
          mode: P.mode, ratio: P.speed / (78 * P.speedSetting * FACTOR[P.mode]), up: P.h - W.field.renderY(P.x, P.y), dialog: W.dialog.isOpen ? W.dialog.place?.id : null });
        await new Promise((r) => F.raf.call(window, r));
      }
    };
    // step until test() is true, for `max` frames at most -> whether it came true
    F.until = async (test, max) => { for (let k = 0; k < max && !test(); k++) await F.step(); return test(); };
    F.take = () => F.log.splice(0);
    F.look = ({ yaw = 0, pitch = 0, zoom = 1 } = {}) => { W.view.userYaw = yaw; W.view.pitchAdj = pitch; W.view.zoom = zoom; W.cam.tx = null; };   // the camera there at once
  });
  const step = (n) => page.evaluate((n) => window.__fx.step(n), n), take = () => page.evaluate(() => window.__fx.take());
  const most = (log, f) => (log.length ? Math.max(...log.map(f)) : 0), bursts = (log) => log.filter((e, i) => i > 0 && e.sparkle > log[i - 1].sparkle).length;
  const median = (l) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  // one more frame seen from `look`, then the shot
  const freeze = async (file, look) => {
    const veil = (v) => page.evaluate((v) => { for (const e of document.querySelectorAll('#place-dialog, #mission, #toast, .notice')) e.style.visibility = v; }, v);
    await page.evaluate((look) => window.__fx.look(look), look);
    await step(1); await veil('hidden');
    await page.screenshot({ path: path.join(OUT, file) });
    await veil('');
  };
  const result = {}, moving = [], still = [];   // every frame logged with motion on, and with 움직임 줄이기

  // ---- the arrival: on foot from 140 m north of 홍주읍성 (its reach is 48 m); `file` is shot 0.5 s after the dialog opened
  const arrive = async (file) => {
    const from = await page.evaluate(async () => {
      const F = window.__fx, W = window.__hs3d.world, q = W.byId.get('hongju').point, p = window.__hs3d.teleport(q[0], q[1] - 140);
      F.look(); F.take();
      await F.step(3);
      W.ctl.goTo('hongju');   // a guided trip: it opens its own place on arrival
      if (await F.until(() => W.dialog.isOpen, 120)) await F.step(9);   // the green arrival flash (0.6 s) mostly gone
      return Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]));
    });
    if (file) await freeze(file, { zoom: 0.5, pitch: -20 }); else await step(1);
    const s = await page.evaluate(async () => {
      const F = window.__fx, W = window.__hs3d.world, scrim = document.getElementById('place-dialog');
      await F.step(38);   // 2.4 s after the dialog opened in all
      for (let k = 0; k < 50 && getComputedStyle(scrim).opacity !== '1'; k++) await new Promise((r) => setTimeout(r, 100));
      const closed = F.log.length, shown = [getComputedStyle(scrim).opacity, getComputedStyle(scrim).pointerEvents];
      window.__hs3d.closeDialogs();
      await F.step(16);   // in play again, standing there
      return { log: F.take(), closed, shown, held: W.held.has('hongju') };
    });
    const log = s.log, i0 = log.findIndex((e) => e.dialog), t0 = log[i0]?.t, since = (a, b) => (i0 < 0 ? [] : log.filter((e) => e.t - t0 >= a - 1e-6 && e.t - t0 <= b + 1e-6));
    const end = i0 < 0 ? -1 : log.findIndex((e, i) => i > i0 && e.sparkle === 0);
    return { log, from, place: log[i0]?.dialog || null, before: most(log.slice(0, Math.max(0, i0)), (e) => e.live), soon: most(since(0, 0.3), (e) => e.live), goneAfter: end < 0 ? null : +(log[end].t - t0).toFixed(2),
      late: most(since(2, 99), (e) => e.live), bursts: bursts(log), standing: most(log.slice(s.closed), (e) => e.live), held: s.held,
      shown: [log[i0]?.veil, ...s.shown].join(' / '), smooth: since(0, 0.9).length > 10 && since(0, 0.9).every((e) => e.drawn) };
  };
  await page.evaluate(() => window.__fx.hold());
  const { log: walked, ...a } = await arrive('effects-sparkle.png');
  moving.push(...walked); result.arrival = a;
  check(a.place === 'hongju' && a.before === 0 && a.soon > 30 && a.goneAfter !== null && a.goneAfter <= 2 && a.late === 0 && a.bursts === 1 && a.standing === 0 && a.held,
    `${name}: arriving at the end of a guided trip, ${a.soon} particles sparkle within 0.3 s of its dialog opening (> 30) and are gone after ${a.goneAfter} s (<= 2 s): one burst, and no more while the explorer goes on standing there (${JSON.stringify(a)})`);
  check(a.shown === '0 none / 1 / auto' && a.smooth, `${name}: the sparkle and the cheer are seen first: the place dialog opens out of sight and out of reach, every frame of those 0.9 s is drawn, then it shows (${a.shown}, ${a.smooth})`);

  // ---- a teleport into the place's reach: held (no arrival), no sparkle
  const jump = await page.evaluate(async () => {
    const F = window.__fx, W = window.__hs3d.world, q = W.byId.get('hongju').point;
    window.__hs3d.teleport(q[0], q[1] - 700); F.look(); await F.step(2);
    window.__hs3d.teleport(q[0], q[1] - 30); W.cam.tx = null; await F.step(12);
    return { held: W.held.has('hongju'), log: F.take() };
  });
  moving.push(...jump.log);
  check(jump.held && most(jump.log, (e) => e.live) === 0 && !jump.log.some((e) => e.dialog), `${name}: no sparkle after a teleport into the reach of a place (at most ${most(jump.log, (e) => e.live)} particles over ${jump.log.length} frames)`);

  // ---- the car and the planes set off from a road at least 800 m long and 500 m from every place
  const road = await page.evaluate(() => {
    const W = window.__hs3d.world, far = (q) => W.places.every((p) => Math.hypot(p.point[0] - q[0], p.point[1] - q[1]) > 500);
    for (const e of W.graph.edges) {
      if (e.len < 800) continue;
      const pts = [40, e.len / 2, e.len - 40].map((s) => W.graph.at(e, s));
      if (!pts.every(far) || pts.some((q) => W.waterGuard.blocked(q)) || !window.__hs3d.teleport(pts[0][0], pts[0][1])) continue;
      return { from: pts[0], stop: W.graph.at(e, 440), air: W.byId.get('hongju').point.slice(), len: Math.round(e.len) };
    }
    return null;
  });
  check(!!road, `${name}: a long road away from every place to set off from (${road ? road.len + ' m' : 'none'})`);
  if (road) {
    // set off in `mode` for `to`, facing it (a plane takes off the way the explorer faces) -> whether the mode was accepted
    const heading = (to) => Math.atan2(to[0] - road.from[0], road.from[1] - to[1]);
    const setOff = (mode, to) => page.evaluate(([mode, from, to, h]) => {
      const H = window.__hs3d, W = H.world;
      W.target = null; H.teleport(from[0], from[1]); W.player.heading = h;
      const ok = H.setMode(mode).ok;
      W.target = to; window.__fx.look();
      return ok;
    }, [mode, road.from, to, heading(to)]);

    // ---- the car: up to speed (the shot), on to the stop 400 m along the road, then 1.2 s at rest
    const carOk = await setOff('car', road.stop);
    await take(); await step(26);
    await freeze('effects-dust.png', { yaw: heading(road.stop) + Math.PI - 0.7, pitch: -10, zoom: 0.25 });   // from ahead: the rear wheels and the puffs behind them
    const stopped = await page.evaluate(async () => { const F = window.__fx, P = window.__hs3d.world.player, r = await F.until(() => P.speed === 0, 160); await F.step(24); return r; });
    const drive = await take(), quick = drive.findIndex((e) => e.ratio > 0.35), rest = drive.findIndex((e, i) => i > quick && e.ratio === 0);
    moving.push(...drive);
    const c = { ok: carOk, stopped, slow: most(drive.slice(0, Math.max(0, quick)), (e) => e.live), dust: most(drive, (e) => e.dust), others: most(drive, (e) => e.live - e.dust), top: +most(drive, (e) => e.ratio).toFixed(2),
      atRest: rest < 0 ? null : most(drive.filter((e) => e.t - drive[rest].t >= 0.9 - 1e-6), (e) => e.live), frames: drive.length };
    result.car = c;
    check(c.ok && c.stopped && c.slow === 0 && c.dust > 0 && c.others === 0 && c.atRest === 0,
      `${name}: a car raises dust above 0.35 of its top speed (up to ${c.dust} puffs at ${c.top}), none below it and none left 0.9 s after it stopped (${JSON.stringify(c)})`);

    // ---- the slow plane: up to speed (the shot), the landing (걷기) and 1.7 s on the ground; then the jet, up to speed
    const slowOk = await setOff('slowplane', road.air);
    await step(50);
    await freeze('effects-trail.png', { yaw: heading(road.air) + Math.PI - 0.7, pitch: -18, zoom: 0.25 });
    const landing = await page.evaluate(async () => {
      const F = window.__fx, W = window.__hs3d.world;
      W.target = null;
      const ok = await F.until(() => window.__hs3d.setMode('walk').ok, 60);   // refused over water
      const down = ok && await F.until(() => W.player.mode === 'walk', 200);
      await F.step(34);
      return { ok, down };
    });
    const flight = await take(), fast = flight.findIndex((e) => e.ratio > 0.5), down = flight.findIndex((e) => e.mode === 'walk');
    const jetOk = await setOff('plane', road.air);
    await step(28); const jet = await take();
    moving.push(...flight, ...jet);
    const p = { ok: slowOk && jetOk, landing, slow: most(flight.slice(0, Math.max(0, fast)), (e) => e.live), cloud: most(flight, (e) => e.cloud), others: most([...flight, ...jet], (e) => e.live - e.cloud), top: +most(flight, (e) => e.ratio).toFixed(2), up: Math.round(most(flight, (e) => e.up)),
      onGround: down < 0 ? null : most(flight.filter((e) => e.t - flight[down].t >= 0), (e) => e.live), jet: { slow: most(jet.filter((e) => e.ratio <= 0.5), (e) => e.live), cloud: most(jet, (e) => e.cloud), top: +most(jet, (e) => e.ratio).toFixed(2) }, frames: flight.length + jet.length };
    result.plane = p;
    check(p.ok && p.landing.down && p.slow === 0 && p.cloud > 0 && p.others === 0 && p.onGround === 0 && p.jet.slow === 0 && p.jet.cloud > 0,
      `${name}: a plane flying above half its top speed leaves cloud trails (the slow plane up to ${p.cloud} particles at ${p.top}, ${p.up} m up; the jet ${p.jet.cloud} at ${p.jet.top}), none on the take-off below it and none on the ground after the landing (${JSON.stringify(p)})`);

    // ---- the frame time: the same flight again and again, its first 0.7 s left out (up to half speed), motion on and off
    // in turn; turning it off clears the trail of the flight before at once
    const ms = { on: [], off: [] }, medians = { on: [], off: [] }, cleared = [];
    let undrawn = 0;
    for (const motion of ['on', 'off', 'on', 'off', 'on', 'off']) {
      const r = await setting('motion', motion);
      if (motion === 'off') cleared.push({ before: r.before, after: r.after, reduced: r.reduced });
      await setOff('slowplane', road.air);
      await step(14); const first = await take();
      await step(40); const log = await take(), times = log.map((e) => e.ms);
      undrawn += log.filter((e) => !e.drawn).length;
      ms[motion].push(...times); medians[motion].push(Math.round(median(times)));
      (motion === 'on' ? moving : still).push(...first, ...log);
    }
    const on = median(ms.on), off = median(ms.off), over = +((on / off - 1) * 100).toFixed(1);
    result.frameTime = { on: +on.toFixed(1), off: +off.toFixed(1), over, medians, undrawn };
    check(on <= off * 1.15 && undrawn === 0,
      `${name}: the median frame over 2 s of flight takes ${on.toFixed(1)} ms with the effects on and ${off.toFixed(1)} ms with them off (${over > 0 ? '+' : ''}${over} %, <= 15 %; flight by flight ${medians.on.join(' / ')} and ${medians.off.join(' / ')} ms)`);

    // ---- 움직임 줄이기, on since the last flight: a fast car, the jet and the arrival too
    const quietCar = await setOff('car', road.stop); await step(18);
    const quietJet = await setOff('plane', road.air); await step(20);
    still.push(...await take());
    const { log: again, ...b } = await arrive(null);
    still.push(...again);
    const topOf = (mode) => +most(still.filter((e) => e.mode === mode), (e) => e.ratio).toFixed(2), amps = (log) => [...new Set(log.map((e) => e.amp))];
    const q = { cleared, car: quietCar && topOf('car'), slowplane: topOf('slowplane'), plane: quietJet && topOf('plane'), arrived: b.place, live: most(still, (e) => e.live), wind: amps(still), windOn: amps(moving), frames: still.length };
    result.reduced = q;
    check(q.cleared.every((e) => e.before > 0 && e.after === 0 && e.reduced) && q.car > 0.35 && q.slowplane > 0.5 && q.plane > 0.5 && q.arrived === 'hongju' && b.shown === 'none / 1 / auto' && q.live === 0 && q.wind.join() === '0' && q.windOn.join() === '0.9',
      `${name}: 움직임 줄이기 clears the trail in the air at once (${q.cleared.map((e) => `${e.before} -> ${e.after}`).join(', ')}); then a fast car, both planes and an arrival raise ${q.live} particles over ${q.frames} frames, and the trees' wind amplitude is ${q.wind.join('/')} (${q.windOn.join('/')} m with motion on) (${JSON.stringify(q)})`);
    const back = await setting('motion', 'on');
    check(!back.reduced && !back.paused, `${name}: 움직임 줄이기 off again after the effects (${JSON.stringify(back)})`);
  }
  await setting('quality', home.quality);
  await page.evaluate(async (h) => {
    const W = window.__hs3d.world;
    W.target = null; window.__hs3d.teleport(h.at[0], h.at[1]);
    window.__hs3d.setCamera(h.cam);
    window.__fx.look(h);
    await window.__fx.thaw();
  }, home);
  return result;
}

// The bytes of the files a page fetched (their paths under SUB), read from dist/: as the smoke's server sends them, and
// with the text files gzipped as GitHub Pages sends them (an estimate: zlib's default level)
const TEXT = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt']);
function logFirstLoad(name, paths) {
  const files = paths.map((p) => {
    const rel = decodeURIComponent(p).slice(SUB.length), file = path.join(ROOT, rel.endsWith('/') || rel === '' ? path.join(rel, 'index.html') : rel);
    const body = fs.readFileSync(file);
    return { rel: rel || 'index.html', raw: body.length, wire: TEXT.has(path.extname(file).toLowerCase()) ? zlib.gzipSync(body).length : body.length };
  });
  const raw = files.reduce((n, f) => n + f.raw, 0), wire = files.reduce((n, f) => n + f.wire, 0), mb = (n) => (n / 1048576).toFixed(1) + ' MB';
  const big = files.sort((a, b) => b.wire - a.wire).slice(0, 6).map((f) => `${f.rel} ${mb(f.wire)}`).join(', ');
  console.log(`  ${name} first load: ${files.length} files until __hs3d.ready, ${mb(raw)} (${raw} bytes) as served here, about ${mb(wire)} (${wire} bytes) with the text files gzipped; largest: ${big}`);
}

const PART = process.env.SMOKE_PART || '';   // 'play': only driving past a place, flying and the bottom-left corner (a minute a viewport); 'late': the title and then all from the low-fps card on; 'eyes': only the 1인칭 view
async function run(browser, site, spec) {
  const { name, viewport, touch } = spec;
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, locale: 'ko-KR' });
  // the clipboard, so 접속 주소 복사 really copies and checkTalk reads the address back
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(site).origin });
  // SwiftShader draws far under 20 fps: without its session flag the low-frame-rate card would come up in the middle of
  // the other checks. checkLiteCard clears it to bring the card on purpose; every load (the reloads too) sets it again
  await ctx.addInitScript((KEY) => { try { sessionStorage.setItem(KEY, '1'); } catch {} }, SEEN_KEY);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  page.on('console', (m) => { if (m.type() !== 'error') return; console.log(`  [${name} console.error] ${m.text().slice(0, 300)}`); if (m.text().includes('THREE.WebGLProgram')) errors.push(m.text().slice(0, 300)); });   // a shader that does not compile
  const shot = (file) => page.screenshot({ path: path.join(OUT, `${name}-${file}.png`) });
  // the 2D's walking and riding sheets, should any still be fetched (the 3D figures need none)
  const sheets = [];
  let booted = false;
  page.on('request', (r) => { const file = r.url().split('/').pop(); if (/^(walk-cycle|motion)-/.test(file)) sheets.push(file); });
  // the first load (spec §13-1 aims at about 10 MB; logged, no gate): every file answered before the game was ready
  const firstLoad = [];
  if (spec.firstLoad) page.on('response', (r) => { const u = new URL(r.url()); if (!booted && r.status() === 200 && /^https?:$/.test(u.protocol) && u.pathname.startsWith(SUB)) firstLoad.push(u.pathname); });

  if (spec.keysWhileLoading) {
    // M5: action keys (quality, time, camera) pressed while the world is still loading must be ignored, not throw
    await page.addInitScript(() => {
      const codes = ['KeyQ', 'KeyT', 'KeyC', 'KeyE', 'Digit3'];
      let n = 0;
      const id = setInterval(() => {
        // stop at the last loading step: from there on the game is live and keys act normally
        if (window.__hs3d || document.getElementById('loading')?.hidden || document.getElementById('loading-step')?.textContent === '첫 화면을 그리는 중') { clearInterval(id); return; }
        const code = codes[n++ % codes.length];
        window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
        window.__keysWhileLoading = n;
      }, 40);
    });
  }
  const t0 = Date.now();
  await page.goto(site, { waitUntil: 'load' });
  // the loading screen (sizes and fonts) while the world is being built
  const loading = await page.evaluate(() => { const l = document.getElementById('loading'); return !!l && !l.hidden && getComputedStyle(l).display !== 'none' && !window.__hs3d; });
  if (loading) { await checkUi(page, name, 'loading screen', touch); await shot('0-loading'); } else console.log(`  ${name}: the loading screen was gone before it could be measured`);
  let ready = false;
  try { await page.waitForFunction(() => window.__hs3d && window.__hs3d.ready === true, null, { timeout: READY_MS, polling: 500 }); ready = true; } catch {}
  booted = true;
  check(ready, `${name}: __hs3d.ready within ${READY_MS / 1000} s (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  if (spec.firstLoad) logFirstLoad(name, firstLoad);
  if (!ready) {
    await shot('not-ready').catch(() => {});
    check(errors.length === 0, `${name}: no pageerror (${errors.join(' | ').slice(0, 400)})`);
    await ctx.close();
    return;
  }
  if (PART === 'eyes') { await checkEyes(page, name, spec, shot); check(errors.length === 0, `${name}: no pageerror (${errors.join(' | ').slice(0, 400)})`); await ctx.close(); return; }
  if (PART === 'play') {   // the short way: driving past, flying and the corner alone
    await page.evaluate(() => window.__hs3d.closeDialogs());
    await sleep(1500);
    await checkCorner(page, name); await checkPlanting(page, name); await checkFlight(page, name, spec, shot); await driveArrival(page, name, shot, spec.touch);
    check(errors.length === 0, `${name}: no pageerror${errors.length ? ' — ' + errors.join(' | ').slice(0, 600) : ''}`);
    await ctx.close();
    return;
  }
  await checkBootFacing(page, name, 'at boot (a first run)');
  // let the ground levels, terrain chunks and trees stream in
  await page.waitForFunction(() => window.__hs3d.info().groundLevels >= 2, null, { timeout: 120000, polling: 1000 }).catch(() => {});
  await sleep(4000);
  const info = await page.evaluate(() => window.__hs3d.info());
  console.log(`  ${name} info: ${JSON.stringify(info)}`);
  await checkMenu(page, name, spec, shot);
  check(info.buildings > 2000 && info.realBuildings >= 2000, `${name}: buildings ${info.buildings} (real ${info.realBuildings})`);
  check(info.places === 223, `${name}: 223 mapped places (${info.places})`);
  check(info.npcs >= 50, `${name}: NPCs placed (${info.npcs})`);
  check(info.lamps > 0, `${name}: street lamps (${info.lamps})`);
  check(info.terrainChunks > 0, `${name}: terrain chunks built (${info.terrainChunks})`);
  if (spec.keysWhileLoading) {
    const k = await page.evaluate(() => ({ n: window.__keysWhileLoading || 0, q: window.__hs3d.info().quality.mode }));
    check(k.n > 0 && errors.length === 0, `${name}: ${k.n} action keys pressed while loading were ignored without errors (quality ${k.q})`);
  }
  if (PART !== 'late') {
  if (!await checkJournal(page, name, spec, shot)) { check(errors.length === 0, `${name}: no pageerror (${errors.join(' | ').slice(0, 400)})`); await ctx.close(); return; }
  await checkMap(page, name, spec, shot);
  await checkTalk(page, name, spec, shot);
  await checkEyes(page, name, spec, shot);
  if (spec.guided) { await checkGuided(page, name); await checkRoom(page, name); }
  await checkWardrobeFx(page, name, spec, shot, sheets);
  if (spec.effects) {
    await checkEffects(page, name).catch(async (e) => {
      check(false, `${name}: the effects checks ran through (${String(e && e.stack || e).slice(0, 400)})`);
      await page.evaluate(() => window.__fx?.thaw?.()).catch(() => {});
    });
  }
  }
  if (PART === 'late') await page.evaluate(() => { const d = window.__hs3d.world.state.discovered; if (!d.includes('library')) d.push('library'); });   // as the checks left out here do
  await checkLiteCard(page, name, spec, shot);
  if (spec.motion) {
    await checkNoBlank(page, name);
    await checkMotion(page, name, spec).catch(async (e) => {
      check(false, `${name}: the motion checks ran through (${String(e && e.stack || e).slice(0, 400)})`);
      await page.keyboard.up('KeyW').catch(() => {}); await page.keyboard.up('KeyD').catch(() => {});
      await page.evaluate(() => { const W = window.__hs3d.world, M = window.__motion; M?.thaw?.(); if (M) M.gen++; W.player.speedSetting = W.state.speed; }).catch(() => {});
    });
  }
  await shot('1-start');
  if (spec.quick) {
    // touch tablet: nothing in the bottom left, and a short still touch in the stick zone taps the map
    await checkCorner(page, name);
    const tapped = await page.evaluate(() => {
      const c = document.getElementById('c'), x = Math.round(innerWidth * 0.2), y = Math.round(innerHeight * 0.62), W = window.__hs3d.world;
      const ev = (type) => c.dispatchEvent(new PointerEvent(type, { pointerId: 51, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true }));
      W.target = null;
      ev('pointerdown'); ev('pointerup');   // back to back: a SwiftShader frame can outlast the 400 ms tap window
      return { target: !!W.target, dialog: !document.getElementById('place-dialog').hidden };
    });
    check(tapped.target || tapped.dialog, `${name}: a short touch in the stick zone reached the map (${tapped.target ? 'walk target set' : tapped.dialog ? 'place opened' : 'nothing'})`);
    await page.evaluate(() => { window.__hs3d.world.target = null; window.__hs3d.closeDialogs(); });   // stop the tap's walk
    await checkUi(page, name, 'start', spec.touch);
    await checkHudLayout(page, name, 'start');
    await checkHud(page, name, spec, shot);
    const car = await page.evaluate(() => window.__hs3d.setMode('car').ok);
    await sleep(2500);
    if (car) { await checkUi(page, name, 'car (turn buttons)', spec.touch); await shot('3-mode-car'); }
    await driveArrival(page, name, shot, spec.touch);
    await page.evaluate(() => { window.__hs3d.closeDialogs(); window.__hs3d.setMode('walk'); });
    check(errors.length === 0, `${name}: no pageerror${errors.length ? ' — ' + errors.join(' | ').slice(0, 600) : ''}`);
    // the context-lost screen at this viewport too (sizes and fonts). It covers the whole screen in place of play, so
    // there is no stick under it: like the desktop and phone check below, the stick-zone rule does not apply
    const gone = await page.evaluate(async () => {
      const gl = document.getElementById('c').getContext('webgl2') || document.getElementById('c').getContext('webgl'), ext = gl && gl.getExtension('WEBGL_lose_context');
      if (!ext) return { ext: false };
      ext.loseContext();
      await new Promise((r) => setTimeout(r, 1500));
      const el = document.getElementById('lost');
      return { ext: true, visible: !el.hidden && getComputedStyle(el).display !== 'none', paused: window.__hs3d.info().running === false };
    });
    check(gone.ext && gone.visible && gone.paused, `${name}: #lost visible and the loop paused after WEBGL_lose_context (${JSON.stringify(gone)})`);
    await shot('6-context-lost');
    await checkUi(page, name, 'context lost');
    check(errors.length === 0, `${name}: still no pageerror after context loss${errors.length ? ' — ' + errors.join(' | ').slice(0, 600) : ''}`);
    await ctx.close();
    return;
  }
  await checkUi(page, name, 'start', spec.touch);
  await checkHudLayout(page, name, 'start');
  await checkCorner(page, name);
  await checkPlanting(page, name);
  await checkFlight(page, name, spec, shot);

  // floating stick (walking)
  const drag = await dragStick(page, name);
  check(drag.shown, `${name}: stick drawn while dragging`);
  check(drag.stickHidden, `${name}: stick hidden after release`);
  check(drag.moved > 1, `${name}: stick drag moved the player ${drag.moved.toFixed(1)} m`);
  await shot('2-after-walk');

  // the six travel modes
  for (const mode of MODES) {
    const r = await page.evaluate((m) => { const res = window.__hs3d.setMode(m); const t = document.getElementById('toast'); return { ok: !!(res && res.ok), toast: t && t.classList.contains('show') ? t.textContent : '', mode: window.__hs3d.player.mode, pending: window.__hs3d.player.pending }; }, mode);
    check(r.ok || r.toast.length > 0, `${name}: setMode('${mode}') ${r.ok ? 'accepted' : 'refused'} -> mode ${r.mode}${r.pending ? ' (landing as ' + r.pending + ')' : ''}${r.toast ? ' · toast "' + r.toast + '"' : ''}`);
    await sleep(mode === 'plane' || mode === 'car' ? 6000 : 2500);
    if (mode === 'car' || mode === 'plane' || mode === 'bike') await shot(`3-mode-${mode}`);
    if (mode === 'car') await checkUi(page, name, 'car (turn buttons)', spec.touch);
  }
  // camera and time presets render
  await page.evaluate(() => { window.__hs3d.toggleCamera(); window.__hs3d.applyTime('night'); });
  await sleep(4000);
  await shot('4-plane-follow-night');
  await page.evaluate(() => { window.__hs3d.setCamera('tilt'); window.__hs3d.applyTime('day'); window.__hs3d.setMode('walk'); });
  await sleep(9000);
  // the place dialog (opened as a tap on a pin would): a real photo, then Escape closes it with the focus back on the map
  const pin = await page.evaluate(() => { window.__hs3d.openPlace('library'); const d = document.getElementById('place-dialog'); return { open: !d.hidden, text: d.textContent.slice(0, 80), kind: document.getElementById('place-kind').textContent }; });
  check(pin.open && pin.kind === '실제 사진', `${name}: place dialog opens with "${pin.kind}" (${pin.text.replace(/\s+/g, ' ')})`);
  await sleep(1500);
  await shot('5-place-dialog');
  await checkUi(page, name, 'place dialog');
  await page.keyboard.press('Escape');
  const esc = await page.evaluate(() => ({ open: window.__hs3d.world.dialog.isOpen, paused: window.__hs3d.ctl.paused(), focus: document.activeElement?.id }));
  check(!esc.open && !esc.paused && esc.focus === 'c', `${name}: Escape closes the place dialog into play, focus on the map (${JSON.stringify(esc)})`);
  // real terrain data (a place not found yet: its quiz asks to go there first)
  const terrain = await page.evaluate(() => { window.__hs3d.openPlace('sanga-stream'); return document.getElementById('place-kind').textContent; });
  for (let i = 0; i < 8; i++) {   // page through to the quiz step
    const label = await page.evaluate(() => { const b = document.querySelector('#place-footer .btn.primary'); if (!b) return ''; const t = b.textContent; if (/다음|퀴즈/.test(t)) b.click(); return t; });
    if (!/다음|퀴즈/.test(label)) break;
    await sleep(300);
  }
  const step = await page.evaluate(() => ({ view: document.getElementById('place-panel').dataset.view, go: document.querySelector('#place-footer .btn.primary')?.textContent, options: document.querySelectorAll('#place-body .quiz .options button').length }));
  check(terrain === '실제 지형 자료' && step.view === 'quiz' && step.go === '여기로 가기' && step.options === 0, `${name}: "${terrain}" on a terrain picture; a place not found yet asks to go there before its quiz (${JSON.stringify(step)})`);
  await checkUi(page, name, 'quiz step');
  await checkPlaceLayout(page, name, 'quiz step');
  await shot('5b-quiz-step');
  // a school: an illustration, 학교 사진·자료 with the school's facts and links
  const SCHOOL = PLACES.find((p) => p.schoolStory && !p.remote);
  const school = await page.evaluate((id) => {
    window.__hs3d.openPlace(id);
    const r = { kind: document.getElementById('place-kind').textContent, button: document.getElementById('place-sources').textContent };
    document.getElementById('place-sources').click();
    return { ...r, facts: [...document.querySelectorAll('#place-body .src .facts span')].map((e) => e.textContent), links: [...document.querySelectorAll('#place-body .src a')].map((a) => a.textContent) };
  }, SCHOOL.id);
  check(school.kind === '이해를 돕는 삽화' && school.button === '학교 사진·자료' && school.facts.length > 0 && school.links.includes('학교 누리집 ↗') && school.links.includes('장소 자료 원문 ↗'), `${name}: a school (${SCHOOL.name}) shows "${school.kind}" and 학교 사진·자료 with ${school.facts.join(' / ')} and ${school.links.length} links`);
  await sleep(300);
  await checkUi(page, name, 'school sources');
  await checkPlaceLayout(page, name, 'school sources');
  await shot('5c-school-sources');
  // 발견 수첩 보기 on the reward opens the menu at the 수첩 (a found place, replayed: its quiz answered right)
  const toJournal = await page.evaluate(async () => {
    const W = window.__hs3d.world;
    window.__hs3d.openPlace('library');
    for (let i = 0; i < 8 && !document.querySelector('#place-body .quiz .options button'); i++) document.querySelector('#place-footer .btn.primary')?.click();
    const q = W.dialog.place.quiz;
    document.querySelector(`#place-body .quiz .options button[data-answer="${q.answer}"]`)?.click();
    document.getElementById('quiz-finish')?.click();
    const reward = document.getElementById('place-panel').dataset.view;
    document.getElementById('reward-journal')?.click();
    const r = { reward, place: W.dialog.isOpen, menu: !document.getElementById('menu').hidden, tab: document.getElementById('tab-journal').getAttribute('aria-selected'), paused: W.ctl.paused() };
    document.getElementById('menu-go').click();
    return r;
  });
  check(toJournal.reward === 'reward' && !toJournal.place && toJournal.menu && toJournal.tab === 'true' && toJournal.paused, `${name}: 발견 수첩 보기 on the reward opens the menu at the 수첩 (${JSON.stringify(toJournal)})`);
  await checkHud(page, name, spec, shot);
  await driveArrival(page, name, shot, spec.touch);
  await page.evaluate(() => { window.__hs3d.closeDialogs(); window.__hs3d.setMode('walk'); });

  if (spec.tour) {
    // the west coast at 남당항 (sea to the west, ferry button) and the town of 홍성읍 from further out
    const coast = await page.evaluate(() => { const W = window.__hs3d.world; return window.__hs3d.teleport(W.docks.namdang[0] + 30, W.docks.namdang[1]); });
    await sleep(8000);
    const ferry = await page.evaluate(() => { window.__hs3d.closeDialogs(); const b = document.getElementById('ferry-btn'); return { shown: !b.hidden, text: b.textContent }; });
    check(!!coast && ferry.shown, `${name}: ferry button near 남당항 ("${ferry.text}")`);
    await sleep(1500);
    await shot('7-west-coast-namdang');
    await checkUi(page, name, 'ferry and talk buttons', spec.touch);
    await checkHudLayout(page, name, 'ferry and talk buttons');
    await page.evaluate(() => { const W = window.__hs3d.world, p = W.byId.get('hongju').point; window.__hs3d.teleport(p[0], p[1] + 150); W.view.zoom = 3.2; W.view.pitchAdj = -8; });
    await sleep(10000);
    await page.evaluate(() => window.__hs3d.closeDialogs());
    await sleep(1500);
    await shot('8-hongseong-eup');
    await page.evaluate(() => { const W = window.__hs3d.world; W.view.zoom = 1; W.view.pitchAdj = 0; });
  }

  check(errors.length === 0, `${name}: no pageerror${errors.length ? ' — ' + errors.join(' | ').slice(0, 600) : ''}`);

  // WebGL context loss pauses the loop and shows #lost
  const lost = await page.evaluate(async () => {
    const gl = document.getElementById('c').getContext('webgl2') || document.getElementById('c').getContext('webgl');
    const ext = gl && gl.getExtension('WEBGL_lose_context');
    if (!ext) return { ext: false };
    ext.loseContext();
    await new Promise((r) => setTimeout(r, 1500));
    const el = document.getElementById('lost');
    return { ext: true, visible: !el.hidden && getComputedStyle(el).display !== 'none', paused: window.__hs3d.info().running === false };
  });
  check(lost.ext && lost.visible, `${name}: #lost visible after WEBGL_lose_context`);
  check(lost.paused, `${name}: render loop paused after context loss`);
  await shot('6-context-lost');
  await checkUi(page, name, 'context lost');
  check(errors.length === 0, `${name}: still no pageerror after context loss${errors.length ? ' — ' + errors.join(' | ').slice(0, 600) : ''}`);
  await ctx.close();
}

// The frozen 2D, copied to dist/2d/ by npm run build: /hongseong-adventure/2d/ serves its page (title 홍성 모험 수첩,
// v1.3.6), which loads its map with every request under the sub-path (server.misses, checked in main) and no page error.
async function check2d(browser, site) {
  const name = '2d';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, locale: 'ko-KR' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error') console.log(`  [${name} console.error] ${m.text().slice(0, 300)}`); });
  const res = await page.goto(site + '2d/', { waitUntil: 'load' }).catch(() => null);
  const status = res ? res.status() : 0;
  let map = false;
  try { await page.waitForFunction(() => document.getElementById('map-loading')?.hidden === true, null, { timeout: 60000, polling: 250 }); map = true; } catch {}
  await sleep(1500);
  const r = await page.evaluate(() => ({ path: location.pathname, title: document.title, version: document.querySelector('.area-pill .demo-tag')?.textContent || '', canvas: !!document.getElementById('map') }));
  check(status === 200 && r.path === '/hongseong-adventure/2d/' && r.title.startsWith('홍성 모험 수첩') && r.version === 'v1.3.6', `${name}: ${r.path} serves the 2D page (HTTP ${status}, title "${r.title}", ${r.version})`);
  check(map && r.canvas, `${name}: the 2D map loads under the sub-path (#map-loading hidden)`);
  await page.screenshot({ path: path.join(OUT, `${name}-0-boot.png`) });
  check(errors.length === 0, `${name}: no pageerror${errors.length ? ' — ' + errors.join(' | ').slice(0, 600) : ''}`);
  await ctx.close();
}

// The start choice (phase 2b Task 3: boot.js, game/view-choice.js) at 1280 x 760, in contexts of its own: which files
// each path fetches (the 2D paths: neither the 3D game chunk nor anything under data/ or models/, no 3D script but the
// entry), the stored choice localStorage['hongseong-view-v1'], and the progress both games share
// (localStorage['hongseong-adventure-v1']: found in the 3D shows in the 2D's count and 수첩 badge; a story place and the
// 수첩 note made in the 2D show in the 3D).
async function checkViews(browser, site) {
  const name = 'views';
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const entry = html.match(/<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"/)?.[1] || '';
  const entryCode = entry ? fs.readFileSync(path.join(ROOT, entry), 'utf8') : '';
  const game = entryCode.match(/["'`](?:\.\/|assets\/)(main-[\w-]+\.js)["'`]/)?.[1] || '';   // boot.js's import('./main.js')
  const scripts = [...html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="([^"]+\.js)"/g)].map((m) => m[1]);
  check(!!entry && !!game && JSON.stringify(scripts) === JSON.stringify(['./' + entry]) && entryCode.length < 20000,
    `${name}: the page loads one small script, the entry ${entry} (${(entryCode.length / 1024).toFixed(1)} kB), and no modulepreload; the game is its own chunk assets/${game} (scripts: ${scripts.join(', ')})`);
  const GAME = SUB + 'assets/' + game, FEATURES = SUB + 'data/features.json', ENTRY = SUB + entry;
  // nothing of the 3D game: no game chunk, no world data or models, no 3D script but the entry
  const heavy = (list) => list.filter((p) => p === GAME || p.startsWith(SUB + 'data/') || p.startsWith(SUB + 'models/') || (p.startsWith(SUB + 'assets/') && p.endsWith('.js') && p !== ENTRY));
  const on2d = (u) => new URL(u).pathname === SUB + '2d/';
  const errors = [];
  async function open(opts = {}, init = []) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, locale: 'ko-KR', ...opts });
    await ctx.addInitScript((KEY) => { try { sessionStorage.setItem(KEY, '1'); } catch {} }, SEEN_KEY);   // the card only on purpose (step 9)
    for (const fn of init) await ctx.addInitScript(fn);
    const page = await ctx.newPage(), reqs = [];
    page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
    page.on('console', (m) => { if (m.type() === 'error') console.log(`  [${name} console.error] ${m.text().slice(0, 300)}`); });
    page.on('request', (r) => reqs.push(new URL(r.url()).pathname));
    return { ctx, page, reqs };
  }
  const ready3d = (page) => page.waitForFunction(() => window.__hs3d && window.__hs3d.ready === true, null, { timeout: READY_MS, polling: 250 }).then(() => true, () => false);
  const ready2d = (page) => page.waitForFunction(() => document.getElementById('map-loading')?.hidden === true, null, { timeout: 60000, polling: 250 }).then(() => true, () => false);
  // a visit that should land on the 2D: boot.js replaces the page with ./2d/ before the root's load
  async function to2d(page, url) {
    await page.goto(url, { waitUntil: 'commit' }).catch(() => {});
    await page.waitForURL(on2d, { waitUntil: 'load', timeout: 30000 }).catch(() => {});
    return on2d(page.url()) && await ready2d(page);
  }
  const stored = (page) => page.evaluate((K) => { try { return localStorage.getItem(K); } catch { return 'blocked'; } }, VIEW_KEY);
  const saved = (page) => page.evaluate((K) => JSON.parse(localStorage.getItem(K) || '{}'), SAVE_KEY);
  const count2d = (page) => page.evaluate(() => ({ path: location.pathname, title: document.title, count: document.getElementById('discovery-count')?.textContent, badge: document.getElementById('journal-badge')?.textContent, badgeShown: !document.getElementById('journal-badge')?.hidden }));
  // the 2D's own count (app2d/game.js update): the places of its region found; the 수첩 badge: every place found
  const local2d = (ids, region = 'county') => PLACES.filter((p) => !p.remote && (p.region || 'naepo') === region && ids.includes(p.id)).length;

  const A = await open();
  let { page, reqs } = A, from;
  // 1. ?view=3d: the 3D, no choice stored; the game chunk and the world data are fetched (the control for the 2D paths)
  from = reqs.length;
  await page.goto(site + '?view=3d', { waitUntil: 'load' });
  let ok = await ready3d(page), got = reqs.slice(from);
  check(ok && new URL(page.url()).pathname === SUB && await stored(page) === null && got.includes(GAME) && got.includes(FEATURES),
    `${name}: ?view=3d opens the 3D with no choice stored, fetching ${game} and data/features.json (${got.length} requests)`);
  // fix wave M1: once applied, ?view= leaves the address (history.replaceState), so a later reload or Back to this entry
  // decides by the stored choice instead of applying ?view=3d again (step 8b)
  check(page.url() === site, `${name}: once applied, ?view=3d leaves the page address (${page.url()})`);
  // progress made in the 3D: two places found on a physical visit, saved at once
  const found = await page.evaluate(() => {
    const W = window.__hs3d.world, got = [];
    for (const p of W.places) {
      if (got.length >= 2) break;
      for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs();
      if (!window.__hs3d.teleport(p.point[0] + 8, p.point[1] + 8)) continue;
      window.__hs3d.openPlace(p.id);
      if (W.dialog.isOpen && W.dialog.place?.id === p.id && W.state.discovered.includes(p.id)) got.push(p.id);
    }
    for (let i = 0; i < 4 && W.ctl.paused(); i++) window.__hs3d.closeDialogs();
    return got;
  });
  const save3d = await saved(page);
  check(found.length === 2 && found.every((id) => save3d.discovered?.includes(id)), `${name}: the 3D finds ${found.join(', ')} on a physical visit and saves them (${save3d.discovered?.length} found, ${save3d.coins} coins)`);

  // 2. ?view=2d: the 2D page, the choice remembered, nothing of the 3D game fetched; it shows the 3D's progress
  from = reqs.length;
  ok = await to2d(page, site + '?view=2d');
  got = reqs.slice(from);
  let c = await count2d(page);
  check(ok && c.title.startsWith('홍성 모험 수첩') && await stored(page) === '2d' && heavy(got).length === 0,
    `${name}: ?view=2d lands on ${c.path} ("${c.title}") and remembers 2d; no 3D game fetched${heavy(got).length ? ' — fetched ' + heavy(got).join(', ') : ''}`);
  check(c.count === String(local2d(save3d.discovered || [])) && c.badge === String(save3d.discovered?.length) && c.badgeShown,
    `${name}: the 2D reads the 3D's progress: 발견 ${c.count} (the 2D count), 수첩 badge ${c.badge} (${found.join(', ')})`);
  await page.screenshot({ path: path.join(OUT, `${name}-1-2d-from-3d.png`) });
  // progress made in the 2D: a story place found from its 수첩, and the 수첩 note (the 2D saves the whole state on it)
  const NOTE2 = '2D에서 적었어요. 3D에서도 보여요!';
  const story = PLACES.find((p) => p.remote).id;
  const made = await page.evaluate(async ([id, note]) => {
    const tick = () => new Promise((r) => setTimeout(r, 300)), $ = (i) => document.getElementById(i);
    if (!$('journal-button')) return { story: false, badge: null };   // not on the 2D page
    $('journal-button').click(); await tick();
    document.querySelector(`[data-place="${id}"]`)?.click(); await tick();
    const story = !!$('place-dialog')?.open;
    document.querySelector('#place-dialog [data-close]')?.click(); await tick();
    $('journal-button').click(); await tick();
    const ta = $('my-note');
    if (ta) { ta.value = note; ta.dispatchEvent(new Event('input', { bubbles: true })); }
    return { story, badge: $('journal-badge')?.textContent };
  }, [story, NOTE2]);
  const save2d = await saved(page);
  check(made.story && save2d.discovered?.includes(story) && save2d.note === NOTE2 && found.every((id) => save2d.discovered.includes(id)),
    `${name}: in the 2D, the story place ${story} is found from the 수첩 and the note is written; the 2D saves both (badge ${made.badge})`);

  // 3. a later plain visit: the 2D again, still nothing of the 3D game fetched
  from = reqs.length;
  ok = await to2d(page, site);
  got = reqs.slice(from);
  check(ok && await stored(page) === '2d' && heavy(got).length === 0 && got.includes(ENTRY), `${name}: a later plain visit to ${SUB} opens the 2D again (only the entry ran${heavy(got).length ? ' — fetched ' + heavy(got).join(', ') : ''})`);

  // 4. ?view=3d: the 3D again, the choice cleared; it shows the 2D's story place and note
  from = reqs.length;
  await page.goto(site + '?view=3d', { waitUntil: 'load' });
  ok = await ready3d(page);
  const back = ok ? await page.evaluate(() => { const W = window.__hs3d.world; document.getElementById('tab-journal').click(); return { found: W.state.discovered, note: document.getElementById('journal-note')?.value, path: location.pathname }; }) : { found: [] };
  check(ok && back.path === SUB && await stored(page) === null && back.found.includes(story) && found.every((id) => back.found.includes(id)) && back.note === NOTE2,
    `${name}: ?view=3d opens the 3D and clears the choice; it shows the 2D's progress (${story} found, the 수첩 note "${back.note}")`);
  await page.screenshot({ path: path.join(OUT, `${name}-2-3d-from-2d.png`) });

  // 5. the next plain visit stays 3D
  from = reqs.length;
  await page.goto(site, { waitUntil: 'load' });
  ok = await ready3d(page);
  got = reqs.slice(from);
  check(ok && new URL(page.url()).pathname === SUB && await stored(page) === null && got.includes(GAME), `${name}: the next plain visit stays 3D`);

  // 5b. fix wave I1, the back/forward cache: a 3D page kept in it while the child plays the 2D, then brought back by
  // Back, holds the game state from before the 2D. Headless Chromium here never keeps a page in that cache, so this
  // dispatches the page's own events as a browser fires them: pagehide (persisted) as the page goes into the cache, then
  // the 2D's progress and the remembered choice written meanwhile, a save the old page's game would make, and pageshow
  // (persisted) as it comes back. From the pagehide on, the page saves nothing (nor does its reload's own pagehide and
  // visibilitychange), and the pageshow reloads it, which lands on the 2D with the 2D's progress intact. What this
  // cannot show: that a real browser keeps the page and fires these events in this order (pinned by the spec only).
  const NOTE_BF = '2D에서 이어서 적었어요.';
  const kept = await page.evaluate(([SAVE, VIEW, note, places]) => {
    dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    // the 2D's progress, saved by the 2D as the whole state: a place found there (its coins with it) and the 수첩 note
    const s = JSON.parse(localStorage.getItem(SAVE)), [id, coins] = places.find(([id]) => !s.discovered.includes(id));
    s.discovered.push(id); s.coins += coins; s.note = note;
    localStorage.setItem(SAVE, JSON.stringify(s));
    localStorage.setItem(VIEW, '2d');   // as 가벼운 2D로 열기 left it
    window.__hs3d.applyTime('dusk');   // the old page's game saves here (applyTime then save)
    const after = JSON.parse(localStorage.getItem(SAVE));
    return { id, coins: s.coins, note: after.note, found: after.discovered.includes(id), after: after.coins };
  }, [SAVE_KEY, VIEW_KEY, NOTE_BF, PLACES.map((p) => [p.id, p.coins])]);
  check(kept.note === NOTE_BF && kept.found && kept.after === kept.coins, `${name}: a 3D page put in the back/forward cache saves nothing more (the 2D's ${kept.id}, note and ${kept.coins} coins stay: ${JSON.stringify(kept)})`);
  from = reqs.length;
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await page.waitForURL(on2d, { waitUntil: 'load', timeout: 30000 }).catch(() => {});
  ok = on2d(page.url()) && await ready2d(page);
  got = reqs.slice(from);
  const bf = await saved(page);
  check(ok && got.includes(ENTRY) && heavy(got).length === 0 && await stored(page) === '2d' && bf.note === NOTE_BF && bf.discovered?.includes(kept.id) && bf.coins === kept.coins,
    `${name}: brought back from the cache (pageshow, persisted), the 3D page reloads, the entry runs again and opens the 2D, and the 2D's progress survives (${kept.id} ${bf.discovered?.includes(kept.id) ? 'found' : 'lost'}, note ${JSON.stringify(bf.note)}, ${bf.coins} coins; at ${new URL(page.url()).pathname})`);
  // the 3D again for step 6: ?view=3d clears the choice (and leaves the address)
  await page.goto(site + '?view=3d', { waitUntil: 'load' });
  ok = await ready3d(page);
  check(ok && page.url() === site && await stored(page) === null, `${name}: ?view=3d opens the 3D again for the next step`);

  // 6. 설정 › 가벼운 2D로 열기: remembers the 2D and opens ./2d/ (pressed as a child would); the 3D's progress goes along
  const addr = await page.evaluate(() => { document.getElementById('tab-settings')?.click(); return document.getElementById('lite-addr')?.textContent || ''; });
  const has = (await saved(page)).discovered?.length;   // step 4's places and the one the 2D found in step 5b
  from = reqs.length;
  await page.click('#open-2d', { timeout: 30000 }).catch(() => {});
  await page.waitForURL(on2d, { waitUntil: 'load', timeout: 30000 }).catch(() => {});
  ok = on2d(page.url()) && await ready2d(page);
  got = reqs.slice(from);
  c = await count2d(page);
  check(ok && await stored(page) === '2d' && heavy(got).length === 0 && c.badge === String(has),
    `${name}: 설정 › 가벼운 2D로 열기 opens ${c.path} and remembers 2d; the 2D still shows ${c.badge} found`);

  // 7. the teacher's way back, the address beside the row: the 3D, the choice cleared
  ok = false;
  if (addr) { await page.goto(addr, { waitUntil: 'load' }); ok = await ready3d(page); }
  check(ok && addr === site + '?view=3d' && new URL(page.url()).pathname === SUB && await stored(page) === null, `${name}: the address beside the row (${addr}) brings the 3D back and clears the choice`);

  // 8. the low-frame-rate card's 가벼운 2D로 열기: 화질 낮음, the session flag cleared, play until it comes, then its link
  await page.evaluate((KEY) => {
    document.getElementById('tab-settings')?.click();
    document.querySelector('[data-setting="quality"] [data-value="low"]')?.click();
    sessionStorage.removeItem(KEY);
    document.getElementById('menu-go')?.click();
  }, SEEN_KEY).catch(() => {});
  const card = await page.waitForFunction(() => !document.getElementById('lite-dialog').hidden, null, { timeout: 60000, polling: 250 }).then(() => true, () => false);
  if (card) {
    await page.click('#lite-open');
    await page.waitForURL(on2d, { waitUntil: 'load', timeout: 30000 }).catch(() => {});
  }
  ok = card && on2d(page.url()) && await ready2d(page);
  check(ok && await stored(page) === '2d', `${name}: the low-fps card's 가벼운 2D로 열기 opens the 2D and remembers it (card ${card ? 'shown' : 'never came'})`);

  // 8b. fix wave M1: Back from there returns to step 7's entry, opened as the teacher's ?view=3d address. It loads again
  // (no back/forward cache here) at the address it was left with, without ?view=3d, so the remembered 2D opens the 2D
  // instead of being cleared
  await page.goBack({ waitUntil: 'commit' }).catch(() => {});
  await page.waitForURL(on2d, { waitUntil: 'load', timeout: 30000 }).catch(() => {});
  ok = on2d(page.url()) && await ready2d(page);
  check(ok && await stored(page) === '2d', `${name}: Back from the light 2D to the entry opened with ?view=3d opens the 2D again and keeps the choice (at ${page.url()}, stored ${await stored(page)})`);
  await A.ctx.close();

  // 9. no WebGL2 (getContext('webgl2') -> null): the root lands on the 2D, not remembered, nothing of the 3D game fetched
  const B = await open({}, [() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return type === 'webgl2' ? null : get.call(this, type, ...rest); };
  }]);
  ok = await to2d(B.page, site);
  check(ok && await stored(B.page) === null && !B.reqs.includes(GAME) && !B.reqs.includes(FEATURES) && heavy(B.reqs).length === 0 && B.reqs.includes(ENTRY),
    `${name}: without WebGL2 the root lands on ${new URL(B.page.url()).pathname}, unremembered, with no request for ${game} or data/features.json${heavy(B.reqs).length ? ' — fetched ' + heavy(B.reqs).join(', ') : ''}`);
  await B.page.screenshot({ path: path.join(OUT, `${name}-3-no-webgl2.png`) });
  // ...and ?view=3d on that device: the 3D page cannot draw, so #fatal says so (the WebGL message, not the network one)
  // with its way out, 가벼운 2D로 열기 (./2d/, not remembered: the next plain visit decides again), followed as a child would
  await B.page.goto(site + '?view=3d', { waitUntil: 'load' });
  const fatal = await B.page.waitForFunction(() => !document.getElementById('fatal').hidden, null, { timeout: 60000, polling: 250 }).then(() => true, () => false);
  const fs3d = await B.page.evaluate(() => {
    const a = document.querySelector('#fatal a'), r = a?.getBoundingClientRect();
    return { text: document.getElementById('fatal-text')?.textContent, link: a?.textContent, href: a?.getAttribute('href'), id: a?.id, w: r && Math.round(r.width), h: r && Math.round(r.height), loading: !document.getElementById('loading').hidden };
  });
  check(fatal && fs3d.text?.startsWith('이 기기에서는 3D 화면을 열 수 없어요') && fs3d.link === '가벼운 2D로 열기' && fs3d.href === './2d/' && fs3d.w >= 44 && fs3d.h >= 44 && !fs3d.loading,
    `${name}: without WebGL2, ?view=3d ends on #fatal with 가벼운 2D로 열기 (${JSON.stringify(fs3d)})`);
  await checkUi(B.page, name, 'fatal screen');
  await B.page.screenshot({ path: path.join(OUT, `${name}-4-fatal.png`) });
  await B.page.click('#fatal a', { timeout: 10000 }).catch(() => {});
  await B.page.waitForURL(on2d, { waitUntil: 'load', timeout: 30000 }).catch(() => {});
  ok = on2d(B.page.url()) && await ready2d(B.page);
  check(ok && await stored(B.page) === null, `${name}: the fatal screen's 가벼운 2D로 열기 lands on ${new URL(B.page.url()).pathname} under the sub-path, the choice not remembered`);
  await B.ctx.close();

  // 10. blocked storage (both storages throw, as with blocked site data): the 3D still boots; without WebGL2, the 2D
  const blockStorage = () => {
    for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { configurable: true, get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } });
  };
  const C = await open({}, [blockStorage]);
  await C.page.goto(site, { waitUntil: 'load' });
  ok = await ready3d(C.page);
  check(ok && new URL(C.page.url()).pathname === SUB && C.reqs.includes(GAME), `${name}: with storage blocked the root still boots the 3D`);
  await C.ctx.close();
  const D = await open({}, [blockStorage, () => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...r) { return t === 'webgl2' ? null : get.call(this, t, ...r); }; }]);
  ok = await to2d(D.page, site);
  check(ok && heavy(D.reqs).length === 0, `${name}: with storage blocked and no WebGL2 the root lands on the 2D, nothing of the 3D game fetched`);
  await D.ctx.close();
  check(errors.length === 0, `${name}: no pageerror${errors.length ? ' — ' + errors.join(' | ').slice(0, 600) : ''}`);
}

async function main() {
  if (!fs.existsSync(path.join(ROOT, 'index.html'))) { console.error('dist/index.html missing: run npm run build first'); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serve(ROOT);
  const site = `http://127.0.0.1:${server.address().port}${SUB}`;
  const only = process.env.SMOKE_ONLY ? process.env.SMOKE_ONLY.split(',') : null;
  // a UTF-8 locale for the browser: without one (LANG unset) Linux Chromium saves the Korean download names as "download"
  const env = { ...process.env, LANG: /utf-?8/i.test(process.env.LANG || '') ? process.env.LANG : 'C.UTF-8' };
  const browser = await chromium.launch({ env, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  try {
    if (!only || only.includes('2d')) await check2d(browser, site);
    if (!only || only.includes('views')) await checkViews(browser, site);
    for (const spec of [
      { name: 'desktop', viewport: { width: 1280, height: 760 }, touch: false, tour: true, guided: true, ferryNote: true, firstLoad: true, motion: 'all', effects: true },
      { name: 'phone', viewport: { width: 390, height: 844 }, touch: true, tour: true, motion: 'stop' },
      { name: 'tablet', viewport: { width: 1024, height: 768 }, touch: true, quick: true, keysWhileLoading: true, guided: true },
      { name: 'landscape', viewport: { width: 844, height: 390 }, touch: true, quick: true },
    ].filter((s) => !only || only.includes(s.name))) await run(browser, site, spec);
  } finally {
    await browser.close();
    server.close();
  }
  const misses = server.misses;
  check(misses.length === 0, `every request stayed under ${SUB} and found its file${misses.length ? ` — ${misses.length} did not: ${[...new Set(misses)].slice(0, 12).join(', ')}` : ''}`);
  console.log(`screenshots: ${OUT}`);
  if (failures.length) { console.log(`\n${failures.length} check(s) failed`); process.exit(1); }
  console.log('\nsmoke: all checks passed');
}

main().catch((e) => { console.error(e); process.exit(1); });
