// Hongseong Adventure 3D: boots the whole county world from the game's own data and runs the game's movement and
// arrival rules under the pokju-style HUD (ui/hud.js, minimap.js, gauge.js), title menu (ui/menu.js), county map
// (ui/county-map.js, search.js), NPC talk, ferry, help, about and QR dialogs (ui/npc.js, ferry.js, help.js, qr.js) and
// the 2D sounds and voice (game/sound.js over #game/audio.js). Boot: fetch data -> height field (+ water carving) ->
// world layers -> road services -> actors, places, NPCs -> restore the session -> the title menu (paused) -> loop
// (simulate -> camera -> actors/world -> ground, props, buildings -> post render -> HUD -> auto quality every 2 s ->
// save every 2 s while moving). Since phase 2b this module is the game chunk: boot.js (the page's entry) imports it once
// the start choice (game/view-choice.js) is the 3D, so the light-2D path never fetches it, Three.js or the world data.
// Auto quality's frame windows also feed the low-frame-rate card (ui/lite-card.js), which offers the light 2D.
// Behind a class link (?room=, class/options.js) the same world runs 학급 접속: class/play.js, fetched only then, brings the
// room, the friends and the class's rules, its own start, 우리 반 and end screens in place of the menu, and only the
// places of the chosen 읍·면; nothing of it touches this device's own save.
import * as THREE from 'three';
import { BOUNDS, M_LON, M_LAT, project, unproject, toRender, fromRender } from './frame.js';
import { FILES, answer } from './data/early.js';
import { decodeFeatures, decodeBuildings, decodeHomes, decodeSteps } from './data/decode.js';
import { HeightField, carveWater, shoreRamp } from './world/heightfield.js';
import { Terrain } from './world/terrain.js';
import { Ground } from './world/ground.js';
import { createWater } from './world/water.js';
import { Buildings } from './world/buildings.js';
import { LANDMARKS } from './data/landmarks.js';
import { Props } from './world/props.js';
import { Greenery } from './world/greenery.js';
import { Banks } from './world/banks.js';
import { SpanLayer } from './world/spans.js';
import { Spans } from './sim/spans.js';
import { createGreenery } from './sim/greenery.js';
import { roadClearance, ROAD_WIDTH } from './sim/roads.js';
import { PlaceLayer, mappedPlaces, loadLabelFonts } from './world/places.js';
import { NpcLayer, buildNpcs } from './world/npcs.js';
import { Actors } from './world/actors.js';
import { Cockpit } from './world/cockpit.js';
import { EffectsLayer } from './world/effects.js';
import { loadActorAssets, loadCar } from './world/actor-assets.js';
import { createSky } from './render/sky.js';
import { TIMES } from './render/times.js';
import { airLite } from './render/air.js';
import { waterySky, wateryLight } from './render/watery.js';
import { createLighting } from './render/lighting.js';
import { createPost } from './render/post.js';
import { QUALITY, nextQuality, qualityState, autoStartKey, pixelRatio, watchContextLoss, rememberQuality } from './render/quality.js';
import { buildRoadGraph } from './sim/roadgraph.js';
import { createPlayer, stepPlayer, setMode as setPlayerMode, speedMax, waterSurface, TOAST } from './sim/player.js';
import { createCamera, stepCamera, lookInput } from './sim/camera.js';
import { arrivals, nearestVisitable, CAR_REACH, CONTACT } from './sim/arrival.js';
import { haltCar } from './sim/car.js';
import { createControls } from './input/controls.js';
import { loadSession, saveSession, resetSession, startPosition, restoreTravel, MODES, CAMERAS, EXTRA_KEY } from './game/session.js';
import { ferryDocks, startVoyage, advanceVoyage } from './game/ferry.js';
import { createHud } from './ui/hud.js';
import { createMinimap } from './ui/minimap.js';
import { createController } from './game/controller.js';
import { createTravel, startTrip, endTrip, accessLimit, tripStep, tripEnded, tripToast, FERRY_STOPPED } from './game/travel.js';
import { missionView } from './game/missions.js';
import { createPlaceDialog } from './ui/place-dialog.js';
import { createNpcDialog } from './ui/npc.js';
import { createFerryDialog, FERRY_HINT, VOYAGE_LABEL } from './ui/ferry.js';
import { createHelpDialog, createAboutDialog } from './ui/help.js';
import { createQrDialog } from './ui/qr.js';
import { createLiteCard, slowWatch } from './ui/lite-card.js';
import { writeView } from './game/view-choice.js';
import { createSound, unlockOnPress } from './game/sound.js';
import { createMenu } from './ui/menu.js';
import { createMapDialog, MAP_KINDS } from './ui/county-map.js';
import { createThumbs } from './ui/thumbs.js';
import { writeSave } from './game/files.js';
import { PLACES } from '#game/content.js';
import { classLink } from './class/options.js';
import { playPlaces } from './class/plan.js';
import { STORAGE_KEY } from '#game/core.js';
import { districtAt, distance, canVisit } from '#game/geography.js';
import { createNavigator } from './sim/walkgraph.js';
import { blocksWater } from '#game/water.js';
import { Waters } from './sim/water.js';
import { GameAudio, Narrator } from '#game/audio.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const isFlying = (m) => m === 'slowplane' || m === 'plane';
const isCar = (m) => m === 'car' || m === 'supercar';
const W = (BOUNDS[2] - BOUNDS[0]) * M_LON, H = (BOUNDS[3] - BOUNDS[1]) * M_LAT;
const MOVE_BOUNDS = [60, 60, W - 60, H - 60];
const QUALITY_ORDER = ['auto', 'high', 'medium', 'low'];
const TIME_ORDER = ['day', 'dusk', 'night'];
const HOLE = { walk: 34, bike: 34, car: 62, supercar: 62, boat: 62, slowplane: 110, plane: 110 };
const MODE_TOAST = {
  walk: '걸어서 다녀요', bike: '자전거로 바꿨어요. 걷기보다 두 배 빨라요.',
  car: '차도에서 출발해요. 길을 따라 알아서 달리고, 좌우 버튼으로 다음 갈림길에서 돌 방향을 골라요.',
  supercar: '슈퍼카로 바꿨어요. 차도를 따라 아주 빠르게 달려요.',
  slowplane: '느린 비행기로 바꿨어요', plane: '빠른 비행기로 바꿨어요',
};
const EVENT_TOAST = {
  'took-off:slowplane': '느린 비행기로 천천히 떠올라요. 마을을 내려다보기 좋아요.', 'took-off:plane': '비행기로 높이 날아올라요!',
  water: '물은 건널 수 없어요. 다리나 비행기를 이용해요.', 'no-route': '그곳까지 이어진 길을 찾지 못했어요',
  uturn: '차를 반대로 돌렸어요', 'dead-end': '길이 끝났어요. 아래로 누르고 있으면 차를 돌려요.', 'map-edge': '지도 끝이에요. 아래로 누르고 있으면 차를 돌려요.',
};
const FOG_MAX = 13000;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FLASH = { ok: '#35e08a', danger: '#ff5468' };
const MINIMAP_IMAGE = new URL('#game/assets/map-view-county-v13.webp', import.meta.url).href;   // covers [0,W] x [0,H]
const NO_VISIT = '장소 가까이에서 탐방할 수 있어요';
const SPEEDS = [0.75, 1, 1.4];

const CLASS = classLink(location.search);   // {room, regs, …} behind a class link, else null
const HINT = `왼쪽을 누른 채 끌면 움직여요. 장소 앞에서 ‘탐방’을 누르면 이야기가 열려요. 조작 방법은 ${CLASS ? '왼쪽 위 집 단추의 놀이 방법' : '설정'}에 있어요.`;
const classCode = CLASS && Promise.all([import('./class/play.js'), import('./ui/class.css')]);

// localStorage can be missing or throw (private mode, blocked site data): fall back to memory for this run
const memoryStore = () => { const m = new Map(); return { memory: true, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; };
const device = (() => { try { const s = window.localStorage; s.getItem('x'); return s; } catch { return memoryStore(); } })();
// a class starts everyone alike and leaves this device's own progress alone: a save in memory that takes over only the
// device's sound, motion and picture settings
const storage = CLASS ? (() => {
  const s = memoryStore(), take = (key, names) => { try { const v = JSON.parse(device.getItem(key)); s.setItem(key, JSON.stringify(Object.fromEntries(names.filter((n) => n in v).map((n) => [n, v[n]])))); } catch { /* nothing kept here yet */ } };
  take(STORAGE_KEY, ['sound', 'music', 'volume', 'motion', 'voiceURI']); take(EXTRA_KEY, ['camera', 'time', 'quality']);
  return s;
})() : device;

const hud = createHud(document, {
  onMode: (m) => chooseMode(m), onCamera: () => toggleCamera(),
  onCompass: () => { if (!live()) return; G.view.userYaw = 0; G.view.pitchAdj = 0; if (G.cam.mode !== 'tilt') useCamera('tilt'); },
  onZoom: (k) => { if (live()) G.view.zoom = clamp(G.view.zoom * k, 0.2, 4); },
  onTilt: (d) => { if (live()) G.view.pitchAdj = clamp(G.view.pitchAdj + d, -70, 70); },
  onTurn: (side) => { if (live() && isCar(G.player.mode)) { clearTarget(); G.turn = side; } },   // as the stick: no stale target
  onLift: (v) => G?.controls?.lift(v),   // 위로 / 아래로 in a plane
  onTalk: () => talk(), onFerry: () => ferry(), onVisit: () => visit(),
  onMap: () => { if (live() && !G.ctl.paused()) G.ctl.open('map'); },   // the minimap: 홍성군 전체 지도
  onHome: () => { if (live() && !G.ctl.paused()) G.ctl.open(CLASS ? (G.klass.E.st.over ? 'end' : 'klass') : 'menu'); },
  onJournal: () => { if (live() && !G.ctl.paused()) G.ctl.open(CLASS ? 'klass' : 'menu', { tab: 'journal' }); },   // the discovery chip
  onGuide: (id) => { if (live() && id) G.ctl.goTo(id); },
  onMissionOpen: () => { if (live()) { G.ctl.dayTick(Date.now()); refreshMission(); } },   // a new KST day refreshes the card
  onReload: () => { if (G) G.extra.quality = 'low'; rememberQuality(device, 'low'); location.reload(); },   // the pagehide save must not undo it
}, { storage: device });
hud.layout(innerWidth, innerHeight);   // the mission card's fold for this screen shape (hongseong-hud-v1), before boot

let G = null;   // the running game, set once the world is built
// player actions (keys, taps, HUD buttons) wait until boot has finished: before that the post chain does not exist
const live = () => !!(G && G.booted);

// ---------- boot helpers
const nextFrame = () => new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 60); });
let stepIndex = 0;
const STEPS = 15;
let between = null;   // runs between the steps: takes in the ground tiles the worker has painted meanwhile
async function step(text) { hud.loading(text, stepIndex++ / STEPS); await nextFrame(); between?.(); }

const texts = new Map();   // the data files as text, for the ground's worker
async function fetchAll(list) {
  let done = 0;
  hud.loading(`지도 자료를 받는 중 (0/${list.length})`, 0);
  return Promise.all(list.map(async ([url, kind, optional]) => {
    let v = null;
    try {
      const res = await answer(url);
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      if (kind === 'json') { const text = await res.text(); v = JSON.parse(text); texts.set(url, text); } else v = await res.blob();
    } catch (e) { if (!optional) throw e; console.warn('left out', url, e); }
    done++; hud.loading(`지도 자료를 받는 중 (${done}/${list.length})`, (done / list.length) * 2 / STEPS);
    return v;
  }));
}

// heights.webp -> metres. Decoded without colour conversion so the bytes stay exact.
async function decodeHeights(blob, grid) {
  let img;
  try { img = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }
  catch { img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(blob); }); }
  const w = img.width, h = img.height;
  if (w !== grid.w || h !== grid.h) throw new Error(`heights.webp ${w}x${h} does not match grid ${grid.w}x${grid.h}`);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, w, h).data;
  img.close?.();
  return decodeSteps(px, w, h);
}

// start(): the GPU begins on the shaders of everything in the scene so far, and the loading goes on meanwhile; done():
// resolves when they are ready (or after WAIT ms: then the first picture waits for the rest, as it would have without).
function shaderWarmer(renderer, scene, camera) {
  const WAIT = 6000, target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });   // a target like the post chain's: the shaders differ from the canvas's own
  const into = (f, t = target) => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(t); try { return f(); } finally { renderer.setRenderTarget(was); } };
  return {
    start() { into(() => renderer.compile(scene, camera)); },
    async done() { await Promise.race([into(() => renderer.compileAsync(scene, camera)), new Promise((r) => setTimeout(r, WAIT))]).catch(() => {}); target.dispose(); },
    // while playing: show(true) is how the scene is going to be. Its shaders are begun, and it stays so once they are ready
    async change(show) {
      const had = new Set(renderer.info.programs), t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), until = performance.now() + WAIT;
      show(true); try { into(() => renderer.compile(scene, camera), t); } finally { show(false); t.dispose(); }
      const fresh = renderer.info.programs.filter((p) => !had.has(p));
      while (fresh.some((p) => !p.isReady()) && performance.now() < until) await new Promise((r) => setTimeout(r, 50));
      show(true);
    },
  };
}

// ---------- boot
async function boot() {
  const canvas = $('c');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  } catch (e) {
    hud.fatal('이 기기에서는 3D 화면을 열 수 없어요. WebGL을 지원하는 최신 브라우저에서 열어 주세요.');
    throw e;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;   // keeps the colours of the land and the pictures; only what is brighter than white is bent
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;   // tick() says when
  renderer.info.autoReset = false;   // the post chain renders several passes; count a whole frame

  const fontsReady = loadLabelFonts();
  const [world, featJson, buildJson, heightBlob, homesJson] = await fetchAll(FILES);
  stepIndex = 2;

  await step('높이 자료를 푸는 중');
  const field = new HeightField(world.grid, await decodeHeights(heightBlob, world.grid));
  const features = decodeFeatures(featJson), buildingList = decodeBuildings(buildJson), homes = homesJson ? decodeHomes(homesJson) : [];   // without it the land is emptier, no more

  await step('바다와 호수를 파는 중');
  const sea = features.find((f) => f.tags.natural === 'water' && f.tags.water === 'sea');
  const lakes = features.filter((f) => f !== sea && blocksWater(f));
  // R2: carve before the terrain exists. The sea goes first, then the shore ramp puts the waterline on the OSM
  // coastline, then the lakes take their shore levels from the final land heights.
  carveWater(field, { sea });
  shoreRamp(field, sea);
  const lakeLevels = carveWater(field, { sea: null, lakes });

  const session = loadSession(storage), state = session.state, extra = session.extra;
  const fresh = !state.locations.county && !state.discovered.length;   // the title says 탐방 시작 instead of 이어하기
  // automatic quality starts lighter on touch and low-memory devices (render/quality.js autoStartKey)
  // (window.navigator: boot() has its own `navigator`, the walking-road navigator)
  const autoKey = autoStartKey({ coarse: matchMedia('(pointer: coarse)').matches, deviceMemory: window.navigator.deviceMemory });
  const qstate = qualityState(extra.quality, autoKey), Q = QUALITY[qstate.key];
  const low = qstate.key === 'low';
  document.documentElement.classList.toggle('q-low', low);   // ui/theme.css drops backdrop blur under html.q-low
  renderer.shadowMap.enabled = qstate.shadow > 0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 1, 42000);
  airLite(low);
  const sky = createSky(scene, renderer); waterySky(sky.uniforms);
  const lighting = createLighting(scene); lighting.lampOn(!low);
  lighting.sun.castShadow = qstate.shadow > 0;

  await step('지형과 땅 그림을 준비하는 중');
  const ground = new Ground(renderer, field, features, [...buildingList, ...homes], { low, sizes: Q.ground, texts: ['features', 'buildings', 'homes'].map((n) => texts.get(`./data/${n}.json`) || null) });
  texts.clear();
  // painted in the worker while the rest is built, on screen with the first picture: begun where the game was left off
  ground.warm(startPosition(state, { bounds: world.bounds, start: world.start }), 'walk');
  between = () => ground.flush();
  const terrain = new Terrain(scene, field, ground.material, QUALITY[qstate.props].terrainLod);
  const water = createWater(scene, lakeLevels, field);
  // the light the first picture has, so that the shaders are made for it: the GPU's compilers work beside the rest of the loading
  const light = sky.applyTime(TIMES[extra.time] ? extra.time : 'day'); lighting.setTime(light); wateryLight(light);
  const shaders = shaderWarmer(renderer, scene, camera);

  await step('건물을 세우는 중');
  const roads = roadClearance(features);
  const everywhere = mappedPlaces(PLACES), mapped = CLASS ? playPlaces(everywhere, CLASS.regs) : everywhere;
  const placePoints = everywhere.map((p) => { const [x, y] = project([p.lon, p.lat]); return { x, y }; });
  const buildings = new Buildings(scene, field, buildingList, features, placePoints, { quality: qstate.props, homes, landmarks: LANDMARKS, roads });
  const collider = buildings.collider;
  shaders.start();

  await step('장소 표시를 다는 중');
  await fontsReady;
  const placeLayer = new PlaceLayer(scene, mapped, collider, field, { reduced: REDUCED || state.motion === false });
  const places = placeLayer.places;

  await step('차도를 잇는 중');
  const graph = buildRoadGraph(features);
  await step('걷는 길을 잇는 중');
  const navigator = createNavigator(features);
  await step('물길을 살피는 중');
  const waterGuard = new Waters(features);
  const waterY = waterSurface(waterGuard, lakeLevels), spans = waterGuard.spans = new Spans(features, waterY, (x, y) => field.renderY(x, y), (x, y) => waterGuard._wide([x, y]));
  navigator.join(graph.across(), (p, q) => !waterGuard.clip(p, q).blocked);   // routes cross from one carriageway to the other
  const footing = spans.footing(field);   // what one stands on: the ground, or a bridge over it
  const services = { field: footing, navigator, water: waterGuard, waterY, graph, collider, bounds: MOVE_BOUNDS };

  await step('나무와 가로등을 심는 중');
  const villagers = buildNpcs(places, navigator).filter((n) => !CLASS || CLASS.regs.includes(n.district));
  const props = new Props(scene, field, features, collider, graph, QUALITY[qstate.props].props, { hole: buildings.hole, townRings: buildings.townRings, roads });
  const greenery = new Greenery(scene, field, createGreenery({
    field, density: props.density, clearance: roadClearance(features, { all: true }).clearance, collider, isWater: props.isWater, shore: props.shore, edges: graph.edges, widths: ROAD_WIDTH,
    homes: [...homes, ...buildingList.filter((b) => b.ring.length >= 4)], keep: [...placePoints.map((p) => [p.x, p.y]), ...villagers.map((n) => n.point)],
  }), { wind: props.wind, hole: buildings.hole, budget: QUALITY[qstate.props].props });

  const banks = new Banks(scene, field, waterGuard, collider, props.wind), spanLayer = new SpanLayer(scene, spans);

  await step('탐험가와 탈것을 준비하는 중');
  const reduced = REDUCED || state.motion === false;
  const assets = await loadActorAssets();
  const cockpit = new Cockpit(scene);
  const actors = new Actors(scene, { character: state.character, outfit: state.equipped?.outfit, equipped: state.equipped, reduced, waterY: services.waterY });
  // the arrival sparkle (at the place layer's own spots), dust and trails: half as many on the low geometry budget
  const effects = new EffectsLayer(scene, { reduced, quality: qstate.props, places: placeLayer });
  const npcLayer = new NpcLayer(scene, villagers, assets, footing, { reduced });
  actors.sunShadow = npcLayer.sunShadow = qstate.shadow > 0;

  shaders.start();
  await step('이어서 할 곳을 찾는 중');
  const [sx, sy] = startPosition(state, { water: waterGuard, collider, bounds: world.bounds, start: world.start });
  ground.warm([sx, sy], 'walk');   // the start may lie beside the water or a wall the place was left at
  buildings.settle(sx, sy, qstate.props === 'low' ? 1200 : 2000);   // the town round the explorer; the rest follows between frames
  const player = createPlayer({ x: sx, y: sy, mode: 'walk', movementMode: state.movementMode, speedSetting: state.speed });
  player.h = footing.renderY(sx, sy);
  const held = new Set();
  arrivals(places, [sx, sy], [sx, sy], held, 'walk', collider);   // places in reach at the start do not reopen at once
  const cam = createCamera(extra.camera);
  const byId = new Map(places.map((p) => [p.id, p]));
  const minimap = createMinimap($('minimap-canvas'), { image: MINIMAP_IMAGE, world: { w: W, h: H }, places, found: () => state.discovered });
  const pierAt = (id) => { const p = everywhere.find((q) => q.id === id); return project([p.lon, p.lat]); };
  const docks = ferryDocks(waterGuard, pierAt('namdang'), pierAt('tourmap-jukdo'));

  // the 2D sounds and voice (P4 / P13): heard from the first key or pointer press; the Narrator's change flips every
  // read-aloud button back when the speech ends (P25). Their errors (after a press, often in a dialog) top it (M4)
  const soundError = (m) => hud.toast(m, 4200, { over: true });
  const audio = new GameAudio(() => state, soundError);
  const narrator = new Narrator(() => state, () => { G?.dialog?.refreshVoice(); G?.panels?.npc.refreshVoice(); }, soundError);
  const sound = createSound(audio, { narrator });

  const post = { current: null };
  G = {
    audio, narrator, sound, travel: createTravel(), note: null,
    renderer, scene, camera, shaders, sky, lighting, ground, terrain, water, buildings, collider, props, greenery, banks, placeLayer, places, npcLayer, actors, cockpit, effects, minimap,
    field: footing, features, graph, navigator, waterGuard, spans, spanLayer, services, world, state, extra, player, cam, held, docks, byId, post,
    Q, qstate, autoKey, view: null, missionPoint: null, turn: null, voyage: null, timeKey: extra.time, running: false,
    frameTimes: [], lastCheck: 0, slow: slowWatch(), pausedAt: 0, momentUntil: 0, announcedAt: -1, fps: 0, passed: null, saveAt: 0, hudAt: 0, waterNoteAt: -1e9, passSoundAt: -1e9, flyH: 0, speedFx: 0, tapRing: null, rendered: false,
  };
  Object.defineProperties(G, {   // the trip (game/travel.js) as the debug hook and the smoke see it
    target: { get: () => G.travel.target, set: (v) => { if (v) startTrip(G.travel, v); else clearTarget(); } },
    ferryPending: { get: () => G.travel.ferry, set: (v) => { G.travel.ferry = !!v; } } });

  // controls: the floating stick is drawn by the HUD; taps hit pins first, then the terrain
  const controls = createControls(canvas, { onTap: tap, onAction: action, onStick: (s) => hud.stick(s) });
  G.controls = controls;
  G.view = controls.read().view;   // live object: the camera eases userYaw in follow mode

  // dialogs pause the simulation; closing resumes play. Story-only places (no point) open their story on goTo (P19)
  const ctl = G.ctl = createController({ state, places, stories: CLASS ? [] : PLACES.filter((p) => p.remote), services: controllerServices(), save, sound, narrator });
  const changed = () => { refreshStats(); refreshMission(); save(); };
  const shell = { root: $('app'), returnFocus: canvas, onClose: () => ctl.close(), ctl };
  const klass = G.klass = CLASS ? (await classCode)[0].createClassPlay({
    G, link: CLASS, hud, shell, notify, teleport, retrip: setTarget, settings: settingsView, setting: applySetting, budget: () => G.qstate.props, reduced: () => reducedMotion(),
    landed: () => { if (G.voyage) { G.voyage = null; hud.setVoyage(null); setPlayerMode(player, 'walk', services); } },
  }) : null;
  G.dialog = createPlaceDialog(document, {
    root: $('app'), returnFocus: canvas, getState: () => state, onChange: () => { refreshStats(); save(); },
    onGo: (p) => ctl.goTo(p.id), onJournal: () => ctl.open(CLASS ? 'klass' : 'menu', { tab: 'journal' }), onClose: () => ctl.close(), game: klass?.game,
    onAnswer: (r) => (r.correct ? notify('정답!', klass ? (r.gain ? `+${r.gain}점` : '') : r.coins ? `+${r.coins}금화` : '복습 완료', 'ok') : klass ? notify('아쉬워요', r.gain ? `${r.gain}점` : '', 'danger') : notify('다시 생각해 봐요', '', 'danger')),
    sound: ctl.sound, narrator: ctl.narrator,   // P21: one wiring point for GameAudio / Narrator
  });
  // the controller's npc, ferry, help, about and qr dialogs (P26: 자료 출처 is the help at its sources tab)
  G.panels = {
    npc: createNpcDialog(document, { ...shell, getState: () => state, places, frame: (n) => npcLayer.frame(n), changed }),
    // 배 타고 출발: the queued arrivals are dropped (they would pause the boarding, M2), then the boat leaves
    ferry: createFerryDialog(document, { ...shell, onBoard: () => { ctl.close(true); if (nearPier()) boardFerry(false); else ctl.goTo('tourmap-jukdo'); } }),
    help: createHelpDialog(document, { ...shell, settings: settingsView, setting: applySetting }),
    about: createAboutDialog(document, shell),
    qr: createQrDialog(document, { ...shell, toast: (m) => hud.toast(m) }),
    lite: createLiteCard(document, { ...shell, lite: leaveForLite }),   // the low-frame-rate card (spec §9)
    ...klass?.panels,   // join, klass, pop, end, and the villagers' talk in place of the one above
  };
  unlockOnPress(window, sound, () => state);
  document.addEventListener('click', (e) => { if (e.target.closest?.('button')) sound.press(); });   // the 2D click on every button
  G.thumbs = createThumbs(renderer, actors);
  G.menu = createMenu(document, {
    root: $('app'), returnFocus: canvas, getState: () => state, places, ctl, thumbs: G.thumbs,
    current: () => ({ mode: G.voyage ? 'boat' : player.mode, pending: player.pending }),
    settings: settingsView, setting: applySetting, dress, reset: resetProgress, importSave: importProgress,
    changed, lite: leaveForLite, onClose: () => ctl.close(),
  });
  // 홍성군 전체 지도 with 장소 찾기 and 주변 찾기 (P23): the controller's map, search and nearby kinds
  G.mapDialog = createMapDialog(document, {
    root: $('app'), returnFocus: canvas, places, list: CLASS ? places : undefined, coins: !CLASS, districts: world.districts, image: minimap.image || MINIMAP_IMAGE,
    getState: () => state, player: () => player, where: whereLabel, reachable, ctl, onClose: () => ctl.close(),
  });

  // restore the travel mode: the shared travelSpeed wins over a stale 3D-only one (falls back to walking when, say, a
  // car has no road nearby)
  const travel = restoreTravel(state, extra);
  if (travel !== 'walk') { const r = setPlayerMode(player, travel, services); if (!r.ok) hud.toast(r.toast); }
  // a loaded save or a new game (both boot here) starts the explorer or rider facing the camera, its front on screen as
  // before player.facing existed: facing = camera yaw + π. The first frame's
  // camera looks along player.heading in follow mode, north in tilt mode, turned by view.userYaw (sim/camera.js). After
  // setPlayerMode, which faces a ground mode along its heading; the first step spins it round (sim/player.js turnBody)
  if (player.mode === 'walk' || player.mode === 'bike') player.facing = (cam.mode === 'tilt' ? 0 : player.heading) + G.view.userYaw + Math.PI;
  ctl.dayTick();   // a new KST day (or a first run) gets its three missions
  hud.setMode(player.mode, player.pending);
  hud.setCamera(cam.mode);
  applyMotion();   // html.reduce-motion and the layers' bobbing follow the game's own motion setting (and REDUCED)
  refreshStats();
  refreshMission();

  await step('그림자와 빛을 맞추는 중');
  resize();
  post.current = createPost(renderer, scene, camera, qstate);
  resize();
  applyTime(G.timeKey, true);
  addEventListener('resize', resize);
  watchContextLoss(canvas, {
    onLost: () => { G.running = false; hud.lost(true); save(); },
    onRestored: () => { hud.lost(false); G.ground.restore(); applyTime(G.timeKey); start(); },
  });
  document.addEventListener('visibilitychange', () => { sound.visibility(document.hidden, state); if (document.hidden) save(); else if (live()) ctl.dayTick(); });
  // a page put in the back/forward cache (persisted) saves its last and then nothing more: the light 2D may run and save
  // meanwhile, and this state is stale from then on (boot.js reloads the page if it comes back)
  addEventListener('pagehide', (e) => { save(); if (e.persisted) G.resetting = true; });

  await step('첫 화면을 그리는 중');
  hud.loading('첫 화면을 그리는 중', 1);
  tick(1 / 60, performance.now() / 1000, 1 / 60, false);   // the land round the explorer is made, and so are its shaders, before anything is drawn
  await shaders.done();
  ground.flush();
  G.booted = true;
  G.hintPending = true;   // the controls hint waits until the title closes into play
  if (klass) klass.begin(); else ctl.open('menu', { title: true, fresh });   // the title: paused, the world renders behind it
  start();
}

// ---------- loop
function start() {
  if (G.running) return;
  G.running = true; G.last = 0;
  requestAnimationFrame(frame);
}

function frame(now) {
  if (!G.running) return;
  requestAnimationFrame(frame);
  // behind a dialog or menu the picture barely changes: render at most 10 fps. Skipped and slowed frames stay out of
  // the auto-quality sampler (frameTimes is cleared when play resumes, see controllerServices.onPause)
  const paused = G.ctl.paused();
  if (paused && now - G.pausedAt < 100 && now > G.momentUntil) return;
  G.pausedAt = now;
  const raw = G.last ? now - G.last : 16.7;
  G.last = now;
  const dt = clamp(raw / 1000, 0.001, 0.05), t = now / 1000;
  // before the drawing: a step of the automatic quality resizes the canvas, which empties it
  if (!paused) {
    G.frameTimes.push(raw);
    if (now - G.lastCheck > 2000) { autoQuality(); G.lastCheck = now; }
  }
  tick(dt, t, paused ? clamp(raw / 1000, 0.001, 0.2) : dt);   // the game's step, and the figures': behind a dialog they settle by the clock
  if (!G.rendered) { G.rendered = true; ready(); }
}

// A place passed on the way never stops the explorer: it sparkles, and 탐방 names it and opens it when pressed, for a
// moment longer than it is in reach (a car is past it at once).
const PASSED = { car: 5000, supercar: 6000 }, PASS_SOUND = 4000;
function passed(place) {
  const now = performance.now();
  G.passed = { place, until: now + (PASSED[G.player.mode] || 2500) };
  G.effects.sparkle(place);
  if (now - G.passSoundAt > PASS_SOUND && !G.state.discovered.includes(place.id)) { G.passSoundAt = now; G.sound.play('arrival'); }
  refreshHud();
}

// An arrival (the end of a trip the child asked for): the place sparkles and the explorer cheers. The place's dialog opens at once (play stops, the notice and the
// sound start) but is seen MOMENT ms later, as it covers both; until it is there the world is drawn at the full rate.
const MOMENT = 900;
function arrived(place) {
  if (G.klass && !G.klass.arrive(place)) return;   // a class: nothing to try there now, so no dialog in the way
  G.effects.sparkle(place); G.actors.cheer();
  G.arriving = true; G.momentUntil = G.last + MOMENT + 300;
  try { G.ctl.onArrive(place, true); } finally { G.arriving = false; }
}

function tick(dt, t, still = dt, draw = true) {
  const { player, field, camera } = G;
  if (draw && !G.ctl.paused() && !G.klass?.frozen) simulate(dt);

  // camera
  G.cam.aspect = camera.aspect; G.cam.calm = reducedMotion();
  const cr = stepCamera(G.cam, player, dt, G.view, field);
  camera.position.set(cr.position[0], cr.position[1], cr.position[2]);
  if (cr.first) camera.quaternion.setFromEuler(turned.set(cr.seat.pitch, -cr.seat.yaw, cr.seat.roll, 'YXZ')).multiply(headTurn.setFromEuler(turned.set(-cr.look.down, -cr.look.yaw, 0, 'YXZ')));   // the head, in a seat that slopes and leans
  else camera.lookAt(cr.target[0], cr.target[1], cr.target[2]);
  camera.fov = cr.fov;
  camera.near = cr.first ? 1.6 : clamp(G.cam.dist * 0.03, 0.8, 30);
  camera.updateProjectionMatrix();
  const groundY = field.renderY(player.x, player.y);
  G.flyH = Math.max(0, player.h - groundY); G.high = G.flyH > (G.high ? 850 : 950);   // too high for the houses' small parts (two heights: a plane at its ceiling floats between)
  const fog = G.scene.fog;
  // spike fog, capped inside the terrain's 14 km streaming radius so dropped chunks never show the sea plane through
  fog.far = Math.min(6000 + G.cam.dist * 7 + G.flyH * 14, FOG_MAX); fog.near = Math.min(1300 + G.cam.dist * 2 + G.flyH * 4, fog.far * 0.6);
  const fast = player.mode === 'plane' ? clamp(player.speed / (78 * 16), 0, 1) : isCar(player.mode) ? clamp(player.speed / (78 * 8), 0, 1) * 0.4 : 0;
  G.speedFx = reducedMotion() ? 0 : damp(G.speedFx, fast * 0.85, 3, dt);
  G.post.current.setSpeed(G.speedFx);
  hud.compass(G.cam.yaw);
  hud.speed(player.speed, gaugeMax(), G.voyage ? 'boat' : player.mode);
  G.minimap.draw(player, G.travel.target || G.missionPoint, G.cam.yaw, G.klass?.minimapFriends, G.klass?.minimapFlags);

  // actors and world layers
  G.actors.update(player, cr, still, t, field);
  if (cr.first) {
    G.actors.hideOwn(player.mode); G.cockpit.dress(G.actors.character, G.actors.outfitId);
    G.cockpit.update(player.mode, cr.position, cr.seat, { steer: cr.steer, lift: cr.lift, speed: player.speed / speedMax(player), climb: cr.seat.pitch, bank: cr.seat.roll, height: G.flyH, heading: player.heading, phase: player.phase, aspect: camera.aspect }, dt, G.cam.calm);
  } else G.cockpit.hide();
  G.npcLayer.update(player, t, cr, still);
  G.placeLayer.update(cr, player, t, camera, G.travel.target?.id);
  G.effects.update(G.voyage ? null : player, dt, t);   // no dust or trails while the ferry sails
  const [gx, gy] = fromRender(G.cam.tx, G.cam.tz);
  G.ground.update([gx, gy], player.mode, G.flyH);
  // what is built as the explorer moves gets a few ms of each frame (more behind a dialog, where nothing moves,
  // and just after a jump, or where a frame is long anyway for the graphics card); what is near comes first
  const until = performance.now() + (!draw ? 60 : G.ctl.paused() ? 12 : Math.max(G.greenery.bare ? 8 : 3, Math.min(8, dt * 200)));
  G.terrain.update(camera.position, 8, until);
  const [X, Z] = toRender(player.x, player.y);
  holePoint.set(X, player.h + (player.mode === 'walk' || player.mode === 'bike' ? 12 : 7), Z);
  G.buildings.setHole(camera.position, cr.first ? camera.position : holePoint, HOLE[player.mode] || 62);   // nobody to be hidden behind a wall when seen through one's own eyes
  focusPoint.set(cr.target[0], cr.target[1], cr.target[2]);
  G.greenery.update(camera.position, focusPoint, G.voyage ? 1e4 : G.flyH, QUALITY[G.qstate.props].props, until);
  G.banks.update(focusPoint, QUALITY[G.qstate.props].props.near, G.voyage ? 1e4 : G.flyH, until);
  G.spanLayer.update(player.x, player.y);
  G.props.update(camera.position, QUALITY[G.qstate.props].props, focusPoint, until);
  G.buildings.update(camera.position, focusPoint, G.high, Math.max(until, performance.now() + 1.5));
  G.props.setWind(t, reducedMotion());
  G.lighting.follow([X, player.h, Z], G.flyH, G.cam.dist, G.qstate.shadow, { heading: player.heading, car: isCar(player.mode), first: cr.first });
  G.sky.update(camera.position, t);
  G.water.update(t);
  updateTapRing(dt);
  G.klass?.frame(still, t, camera, cr);

  if (!draw) return;
  // the shadows are drawn anew every other frame, but for a car: it would outrun its own
  G.renderer.shadowMap.needsUpdate = G.qstate.key === 'high' || player.speed > 60 || !(G.frames = (G.frames || 0) + 1 & 1);
  G.renderer.info.reset();
  G.post.current.aimSun(G.sky.sunDir); G.post.current.render(dt, t);

  if (t - G.hudAt > 0.25) { G.hudAt = t; refreshHud(); }
  if (G.player.moving || G.voyage) { if (t - G.saveAt > 2) { G.saveAt = t; save(); } }
}
const holePoint = new THREE.Vector3(), focusPoint = new THREE.Vector3(), turned = new THREE.Euler(), headTurn = new THREE.Quaternion();

// ---------- simulation
function simulate(dt) {
  const { player, services, travel } = G;
  const r = G.controls.read();
  const manual = Math.hypot(r.x, r.y) > 0.01;
  if (manual && travel.target) clearTarget();   // the stick or keys take over from a trip (as quietly as in 2D)
  const from = [player.x, player.y], modeBefore = player.mode, pendingBefore = player.pending;

  if (G.voyage) stepVoyage(dt);
  else {
    const input = lookInput(G.cam, player, G.view, { x: r.x, y: r.y, camYaw: G.cam.yaw, camMode: G.cam.mode === 'tilt' ? 'tilt' : 'follow', turn: G.turn, lift: r.lift, target: travel.target, maxAccess: accessLimit(travel) }, !!travel.target, dt);
    G.turn = null;
    const res = stepPlayer(player, input, services, dt);
    if (player.moving && (player.mode === 'walk' || player.mode === 'bike')) G.sound.footstep(performance.now());   // 2D cadence
    for (const e of res.events) onEvent(e);
    if (res.toast) hud.toast(res.toast);
    // the places entered (never while flying), then the trip's rule (game/travel.js): a guided trip opens its own place (on
    // the way or at the route end), the trip to the pier the ferry there; every other place is only passed
    const entered = arrivals(G.places, from, [player.x, player.y], G.held, player.mode, G.collider);
    const step = tripStep(travel, { entered, ended: tripEnded(travel, player, res.events), at: [player.x, player.y], access: player.routeAccess, flying: isFlying(player.mode), driving: isCar(player.mode), reach: reachable, nearPier: nearPier() });
    if (step.ended) clearTarget();
    if (step.note) hud.toast(step.note, 4200); else if (step.ferry) G.ctl.open('ferry');
    if (step.pass.length) passed(step.pass[0]);
    for (const p of step.open) { if (step.hold) holdHere(p); arrived(p); }
  }
  if (player.mode !== modeBefore || player.pending !== pendingBefore) { hud.setMode(player.mode, player.pending); save(); }
}

function onEvent(e) {
  const p = G.player;
  if (e === 'took-off') hud.toast(EVENT_TOAST['took-off:' + p.mode]);
  else if (e === 'landed') hud.toast(p.mode === 'walk' ? '땅에 내렸어요' : p.mode === 'bike' ? '땅에 내려 자전거로 바꿨어요' : '도로에 내려 차로 바꿨어요');
  else if (e === 'water') { const now = performance.now(); if (now - G.waterNoteAt > 3000) { G.waterNoteAt = now; hud.toast(EVENT_TOAST.water); } }
  else if (e === 'no-route') { clearTarget(); hud.toast(EVENT_TOAST['no-route']); }
  else if (EVENT_TOAST[e]) hud.toast(EVENT_TOAST[e]);
}

// The effects the game controller (game/controller.js) asks for; its JSDoc lists the hooks.
function controllerServices() {
  return {
    stopPlayer: () => {   // a dialog ends the trip; one to the pier says so when play resumes (M1)
      const ferryTrip = clearTarget().ferry;   // the ferry dialog itself (opened at the pier) is no interruption
      if (ferryTrip && G.ctl?.dialog?.kind !== 'ferry') G.note = FERRY_STOPPED;
      Object.assign(G.player, { speed: 0, vx: 0, vy: 0, turnRate: 0 }); if (G.player.car) haltCar(G.player.car); G.turn = null; },
    resetInput: () => { G.controls.reset(); hud.stick({ visible: false }); hud.closePicker(); },
    showDialog: (kind, data) => {   // a place returns what the visit earned (the controller's chime, P25)
      if (kind === 'place') { const r = G.dialog.open(data.place, { physical: !!data.physical, after: G.arriving && !reducedMotion() ? MOMENT : 0 }); rewardNotice(data.place, r); return r; }
      if (kind === 'menu') G.menu.open(data);
      else if (MAP_KINDS.includes(kind)) G.mapDialog.open(kind, data);
      else if (G.panels[kind]) G.panels[kind].open(data);
      else return false;
      return true;
    },
    hideDialog: (kind) => { if (kind === 'place') G.dialog.hide(); else if (kind === 'menu') G.menu.hide(); else if (MAP_KINDS.includes(kind)) G.mapDialog.hide(); else G.panels[kind]?.hide(); },
    onPause: (paused) => {
      if (paused) return;
      G.last = 0; G.frameTimes = []; G.lastCheck = performance.now();   // the slow paused frames must not look like a slow device
      refreshStats(); refreshMission();
      if (G.hintPending) { G.hintPending = false; hud.toast(HINT, 4200); }
      if (G.note) { hud.toast(G.note, 4200); G.note = null; }
    },
    setTarget: (point, place) => { setTarget(point, place); if (place) hud.toast(tripToast(place, G.player)); },   // 2D navigate
    atSea: () => !!G.voyage,
    setMode: (mode) => chooseMode(mode),
    reachable: (place) => reachable(place),
    holdReach: (place) => holdHere(place),
    ferryLeg: () => { const p = G.player, opt = ferryOption(); return G.voyage || isFlying(p.mode) || p.pending || opt === 'back' ? null : opt === 'out' ? 'board' : 'dock'; },
    toDock: () => { setTarget(G.docks.namdang, null, true); hud.toast(FERRY_HINT); },
    missionContext: () => (CLASS ? null : { player: G.player, navigator: G.navigator }),   // a class has its own missions
    announce: (place) => {
      if (G.announcedAt === G.last) return;   // several places entered in one step: one notice
      G.announcedAt = G.last;
      notify('도착!', place.name, 'ok');
    },
  };
}

// The big centre notice (ui/hud.js) and the grade pass's green / red flash (skipped when motion is reduced).
function notify(title, sub, tone = 'ok') {
  hud.notice(title, sub, tone);
  if (!reducedMotion()) G.post.current?.flash(FLASH[tone] || FLASH.ok);
}
// what a visit earned, as the place dialog opens (2D rewardLine order): a mission first, then a new discovery
function rewardNotice(place, r) {
  if (r?.mission) notify(r.mission.bonus ? '직행 미션 성공!' : '탐방 미션 완료!', r.mission.bonus ? `+${r.mission.bonus}금화` : place.name, 'ok');
  else if (r?.reward) notify('새로운 발견!', `+${r.reward.coins}금화`, 'ok');
}

// a trip (game/travel.js): a tapped point, a guided trip to a place, or the pier for the ferry; its end (arrived,
// stopped, replaced) -> what it was ({place, access, ferry})
function setTarget(p, place = null, ferry = false) { startTrip(G.travel, p, { place, ferry }, G.player); }
function clearTarget() { if (G.tapRing) G.tapRing.visible = false; return endTrip(G.travel, G.player); }

// ---------- modes
function chooseMode(mode) {
  if (!live()) return { ok: false };
  if (!MODES.includes(mode)) return { ok: false };
  if (G.voyage) { const m = '배를 타는 동안에는 탈것을 바꿀 수 없어요'; hud.toast(m); return { ok: false, toast: m }; }
  const p = G.player, from = p.mode, wasPending = p.pending, locked = G.klass?.locked(mode);
  if (locked) { hud.toast(locked); hud.setMode(from, wasPending); return { ok: false, toast: locked }; }   // a class's vehicles open one after another
  if (mode === from && !wasPending) return { ok: true };
  const r = setPlayerMode(p, mode, G.services);
  if (!r.ok) { hud.toast(r.toast); hud.setMode(p.mode, p.pending); return r; }
  clearTarget();
  let msg;
  if (p.pending) msg = '천천히 내려앉는 중이에요';
  else if (isFlying(mode) && !isFlying(from)) msg = null;   // the take-off toast follows on the next step
  else msg = MODE_TOAST[mode];
  if (msg) hud.toast(msg);
  hud.setMode(p.mode, p.pending);
  G.extra.travel = mode;
  save();
  return { ok: true, toast: msg || EVENT_TOAST['took-off:' + mode] };
}

// ---------- ferry (남당항 <-> 죽도)
function ferryOption() {
  const p = G.player;
  if (G.voyage || isFlying(p.mode) || p.pending) return null;
  const at = [p.x, p.y], jukdo = G.byId.get('tourmap-jukdo');
  if (!jukdo) return null;   // a class without 서부면 has no place on either side
  if (distance(at, G.docks.namdang) < 150) return 'out';
  if (distance(at, jukdo.point) < 650 && !G.waterGuard.blocked(at)) return 'back';
  return null;
}

const nearPier = () => !G.voyage && !isFlying(G.player.mode) && distance([G.player.x, G.player.y], G.docks.namdang) < 400;
// 배 타고 죽도로 (button or E at 남당항) opens the 2D ferry dialog first; 죽도에서 돌아가기 sails back at once
function ferry() {
  if (!live() || G.ctl.paused()) return;
  const opt = ferryOption();
  if (opt === 'out') G.ctl.open('ferry'); else if (opt === 'back') boardFerry(true);
}
function boardFerry(returning) {
  if (!live() || G.ctl.paused() || G.voyage) return;
  const p = G.player;
  clearTarget();
  G.voyage = startVoyage(returning, G.docks);
  setPlayerMode(p, 'boat', G.services);
  p.x = G.voyage.start[0]; p.y = G.voyage.start[1]; p.h = 0; p.speed = 0;
  hud.setMode('boat'); hud.setTurnHint(null); hud.setVoyage(VOYAGE_LABEL[returning ? 'back' : 'out']);
  G.sound.play('move');   // 2D startVoyage
  save();
}

function stepVoyage(dt) {
  const p = G.player, v = G.voyage, r = advanceVoyage(v, dt), px = p.x, py = p.y;
  p.x = r.x; p.y = r.y; p.heading = r.heading; p.h = 0;
  p.vx = (r.x - px) / dt; p.vy = (r.y - py) / dt; p.speed = Math.hypot(p.vx, p.vy); p.moving = true;
  if (!r.done) return;
  G.voyage = null;
  setPlayerMode(p, 'walk', G.services);
  p.h = G.field.renderY(p.x, p.y); p.moving = false;
  hud.setMode(p.mode); hud.setVoyage(null);
  arrivals(G.places, [p.x, p.y], [p.x, p.y], G.held, p.mode, G.collider);   // in reach on landing: held, as the 2D game does
  save();
  const place = G.byId.get(v.returning ? 'namdang' : 'tourmap-jukdo');
  if (place) { if (v.returning) passed(place); else arrived(place); }   // back at the pier the child has seen it: no stop
}

// ---------- NPCs
function nearNpc() { if (isFlying(G.player.mode)) return null; const n = G.npcLayer.nearest(G.player); return n ? n.npc : null; }
function talk() {
  if (!live() || G.ctl.paused()) return;
  const npc = nearNpc(); if (!npc) return;
  G.ctl.onNpc(npc);
}

// ---------- camera, time, quality (the C / T / Q keys cycle them with a toast; the menu's 설정 sets them quietly)
function toggleCamera(quiet = false) {
  if (live()) useCamera(CAMERAS[(CAMERAS.indexOf(G.cam.mode) + 1) % CAMERAS.length], quiet === true);
}
function setCamera(mode) { if (live() && CAMERAS.includes(mode) && G.cam.mode !== mode) useCamera(mode, true); }
const CAMERA_TOAST = { tilt: '북쪽이 위인 지도 화면이에요. 화면을 끌면 돌리고 기울여요.', follow: '탐험가 뒤를 따라가는 화면이에요. 화면을 끌면 둘러봐요.', first: '탐험가의 눈으로 보는 1인칭 화면이에요. 화면을 끌면 둘러봐요.' };
function useCamera(mode, quiet = false) {
  const c = G.cam, first = mode === 'first' || c.mode === 'first';
  if (first) { [G.view.zoom, G.zoomWas] = mode === 'first' ? [1, G.view.zoom] : [G.zoomWas || 1, null]; c.tx = null; c.seen = null; }   // into the eyes and out of them at once, not flying there; the zoom there is its own
  c.mode = mode; c.base = null; c.trip = false;
  G.view.userYaw = 0; G.view.pitchAdj = 0;
  G.extra.camera = mode;
  hud.setCamera(mode);
  if (!quiet) hud.toast(CAMERA_TOAST[mode]);
  save();
}

// lit: the sky and the lights are already so (while loading)
function applyTime(key, lit = false) {
  if (!G) return null;
  const k = TIMES[key] ? key : 'day', T = lit ? TIMES[k] : G.sky.applyTime(k);
  G.lighting.setTime(T); wateryLight(T);
  G.post.current?.setTime(T);
  G.buildings.setNight(T.windows);
  G.props.setNight(T.lamps, T.night > 0.5 ? 0.4 : T.dusk > 0.5 ? 0.12 : 0);
  G.timeKey = k; G.extra.time = k;
  lightLamp();
  return T;
}
// the lantern or the headlights, after sunset: on as soon as their shaders are there
let lampComing = false;
function lightLamp() {
  if (lampComing || !G.lighting.lampWaits()) return;
  lampComing = true; G.shaders.change(G.lighting.lampReady).catch(() => {}).finally(() => { lampComing = false; });
}
function setTime(key) {
  if (!live() || !TIME_ORDER.includes(key)) return null;
  const T = applyTime(key);
  save();
  return T;
}
function cycleTime() {
  const T = setTime(TIME_ORDER[(TIME_ORDER.indexOf(G?.timeKey) + 1) % TIME_ORDER.length]);
  if (T) hud.toast(`시간: ${T.label}`);
}

function qualityLabel() { return G.qstate.mode === 'auto' ? '자동' : QUALITY[G.qstate.mode].label; }

// Apply a new quality state (render/quality.js qualityState / nextQuality), rebuilding only what changed. The tree,
// lamp and terrain budgets follow G.qstate.props (props.update reads it every frame); the ground texture sizes and
// the facade textures stay as they were at boot.
function applyQuality(next) {
  const prev = G.qstate;
  if (next === prev) return;
  G.qstate = next; G.Q = QUALITY[next.key]; G.lighting.lampOn(next.key !== 'low'); lightLamp();
  document.documentElement.classList.toggle('q-low', next.key === 'low');
  const rebuild = next.msaa !== prev.msaa || next.mirror !== prev.mirror;
  if (rebuild) {   // the render target's multisampling and its depth are fixed at creation: a new post chain, the old one freed
    G.post.current.dispose();
    G.post.current = createPost(G.renderer, G.scene, G.camera, next);
    G.post.current.setTime(TIMES[G.timeKey]);
  }
  G.post.current.bloom.enabled = next.bloom;
  if ((next.shadow > 0) !== (prev.shadow > 0)) {
    G.renderer.shadowMap.enabled = G.lighting.sun.castShadow = G.actors.sunShadow = G.npcLayer.sunShadow = next.shadow > 0;
    G.klass?.setShadow(next.shadow > 0);
    if (!(next.shadow > 0)) { G.lighting.sun.shadow.map?.dispose(); G.lighting.sun.shadow.map = null; }
  }   // a new shadow map size is applied by lighting.follow
  if (next.props !== prev.props) { G.terrain.setLod(QUALITY[next.props].terrainLod); G.effects.setQuality(next.props); G.buildings.setQuality(next.props); }
  if (rebuild || next.scale !== prev.scale || next.key !== prev.key) resize();
}

function setQuality(mode) {
  if (!live() || !QUALITY_ORDER.includes(mode)) return false;
  G.extra.quality = mode;
  applyQuality(qualityState(mode, G.autoKey));
  save();
  return true;
}
function cycleQuality() {
  if (live() && setQuality(QUALITY_ORDER[(QUALITY_ORDER.indexOf(G.qstate.mode) + 1) % QUALITY_ORDER.length])) hud.toast(`화질: ${qualityLabel()}. 땅 그림 해상도는 다시 불러오면 바뀌어요.`);
}

// ---------- the menu's 설정 and 꾸미기 effects (ui/menu.js ctx)
const reducedMotion = () => REDUCED || G?.state.motion === false;
function applyMotion() {
  const r = reducedMotion();
  G.actors.reduced = G.placeLayer.reduced = G.npcLayer.reduced = G.effects.reduced = r;
  document.documentElement.classList.toggle('reduce-motion', r);
  G.klass?.setReduced(r);
}
function settingsView() {
  const s = G.state;
  return {
    sound: s.sound ? 'on' : 'off', music: s.music ? 'on' : 'off', volume: s.volume, voice: s.voiceURI, motion: s.motion ? 'on' : 'off',
    speed: String(s.speed), movement: s.movementMode, quality: G.qstate.mode, camera: G.cam.mode, time: G.timeKey,
  };
}
// one 설정 change, with the 2D rules (app2d/game.js showHelp: music on turns the sound on), heard at once (game/sound.js)
function applySetting(key, value) {
  const s = G.state, p = G.player;
  if (key === 'quality') return setQuality(value);
  if (key === 'camera') return setCamera(value);
  if (key === 'time') return setTime(value);
  if (key === 'sound') s.sound = value === 'on';
  else if (key === 'music') { s.music = value === 'on'; if (s.music) s.sound = true; }
  else if (key === 'volume') s.volume = clamp(Number(value) || 0, 0, 1);
  else if (key === 'voice') { s.voiceURI = String(value).slice(0, 300); G.ctl.narrator.cancel(); }
  else if (key === 'motion') { s.motion = value !== 'off'; applyMotion(); }
  else if (key === 'speed') { const v = Number(value); if (SPEEDS.includes(v)) s.speed = p.speedSetting = v; }
  else if (key === 'movement') { s.movementMode = p.movementMode = value === 'free' ? 'free' : 'roads'; clearTarget(); }
  else return false;
  G.sound.setting(key, s);
  save();
  return true;
}
// a character chosen or an outfit, 발자국 or 위치 고리 put on or taken off in 꾸미기: the explorer changes at once
function dress() { const a = G.actors, s = G.state; a.setCharacter(s.character); a.setOutfit(s.equipped.outfit || 'default'); a.setEffects(s.equipped); }
// 기록 지우고 처음부터 (2D reset): a fresh save keeping the 3D view settings; 이어하기 파일 불러오기, accepted in the 수첩 (2D
// importSave): the file's cleaned state replaces this device's (not in a page-memory store, gone on reload). Then a
// reload, and nothing saves the old state before it; a write that fails (storage blocked or full) is false (M5)
function resetProgress() { return rewrite(() => resetSession(storage, G.extra)); }
function importProgress(next) { return rewrite(() => !storage.memory && writeSave(storage, next)); }
function rewrite(write) {
  G.resetting = true;
  if (write()) { location.reload(); return true; }
  return (G.resetting = false);
}
// 가벼운 2D로 열기 (설정 or the low-frame-rate card), just before its link opens ./2d/: the save is written (the 2D reads
// the same hongseong-adventure-v1) and this device remembers the 2D until ?view=3d (game/view-choice.js)
function leaveForLite() { save(); writeView(storage, '2d'); }

function resize() {
  if (!G) return;
  const w = innerWidth, h = innerHeight, dpr = pixelRatio(G.Q, G.qstate.scale, w, h, devicePixelRatio);
  G.renderer.setPixelRatio(dpr); G.renderer.setSize(w, h, false);
  G.pausedAt = -Infinity;   // the canvas is empty now: drawn on the next frame, also behind a dialog
  G.camera.aspect = w / h; G.camera.updateProjectionMatrix();
  G.post.current?.setSize(w, h, dpr);
  hud.layout(w, h);
  G.minimap?.resize();
}

// automatic quality: on the median frame time of the last 2 s, resolution first, then bloom, MSAA, shadows and the
// geometry budget (render/quality.js nextQuality). The same window, at the quality it was drawn at, goes to the
// low-frame-rate watch first (ui/lite-card.js): 10 s under 20 fps with nothing lighter left offers the light 2D, once
// per session and only in play (the window is taken in play; an arrival may have paused the game since)
function autoQuality() {
  const times = G.frameTimes; G.frameTimes = [];
  if (!times.length) return;
  const med = times.slice().sort((a, b) => a - b)[Math.floor(times.length / 2)];
  G.fps = Math.round(1000 / med);
  if (document.hidden) return;
  if (G.slow.sample(times, med, G.qstate) && !CLASS && !G.ctl.paused() && G.panels.lite.due()) G.ctl.open('lite');
  if (times.length < 2) return;   // a very slow device still steps down every few seconds
  applyQuality(nextQuality(G.qstate, med));
}

// ---------- input
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function tap(cx, cy) {
  if (!live() || G.ctl.paused() || G.voyage) return;   // the ferry sails on its own: no target to set at sea
  const rect = G.renderer.domElement.getBoundingClientRect();
  ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
  ray.setFromCamera(ndc, G.camera);
  const pinHit = G.placeLayer.pick(ndc, G.camera);
  // a pin: 찾아가기 as on the 2D map (P30): in reach it opens as a visit (held), else the guided trip there
  if (pinHit) { G.ctl.goTo(pinHit.place.id); return; }
  const meshes = [...G.terrain.chunks.filter((c) => c.mesh).map((c) => c.mesh), ...G.spanLayer.group.children];
  const hit = ray.intersectObjects(meshes, false)[0];
  if (!hit) return;
  const [x, y] = fromRender(hit.point.x, hit.point.z);
  setTarget([x, y]);
  showTapRing(hit.point);
  G.sound.play('move');   // 2D walkTo
}

// a place opened as a visit where the player stands: the places in reach are held, so leaving the dialog does not fire
// an arrival for them again (2D openPlace)
function holdHere(place) { const p = G.player; arrivals(G.places, [p.x, p.y], [p.x, p.y], G.held, p.mode, G.collider); G.held.add(place.id); }

// a pin tapped while the player is already at the place counts as a visit
function reachable(place) {
  const p = G.player, d = Math.hypot(place.point[0] - p.x, place.point[1] - p.y);
  if (isFlying(p.mode) || G.voyage) return false;
  if (isCar(p.mode)) return d <= CAR_REACH;
  if (place.ring && G.collider.distance(place.ring, p.x, p.y) + 10 <= CONTACT) return true;   // touching its building
  return canVisit([p.x, p.y], place);
}

function showTapRing(point) {
  if (!G.tapRing) {
    G.tapRing = new THREE.Mesh(new THREE.RingGeometry(4.5, 6, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfffaf0, transparent: true, depthWrite: false }));
    G.tapRing.renderOrder = 5; G.scene.add(G.tapRing);
  }
  G.tapRing.position.set(point.x, point.y + 0.6, point.z); G.tapRing.userData.t = 0; G.tapRing.visible = true;
}
function updateTapRing(dt) {
  const r = G.tapRing; if (!r || !r.visible) return;
  r.userData.t += dt;
  const k = r.userData.t % 1.2;
  r.material.opacity = 0.9 * (1 - k / 1.2); r.scale.setScalar(1 + k * 0.8);
}

// 탐방 (button or E): stop and open the nearest place within visiting reach as a physical visit (the 2D 탐방하기 rule), or
// the one just driven past; in a plane the button gets down first
function visitable() {
  if (G.voyage || isFlying(G.player.mode)) return null;
  const near = nearestVisitable(G.places, G.player, G.collider, reachable), late = G.passed;
  return near || (late && performance.now() < late.until ? late.place : null);
}
function visit() {
  if (!live() || G.ctl.paused()) return;
  if (isFlying(G.player.mode)) { if (!G.player.pending) chooseMode('walk'); return; }
  const place = visitable();
  if (place) { G.passed = null; holdHere(place); G.ctl.open('place', { place, physical: true }); }
  else hud.toast(NO_VISIT, 2000);
}

function action(a) {
  if (!live() || G.ctl.paused() || G.klass?.frozen) return;   // the teacher has stopped the class: the keys too
  if (a === 'interact') { if (nearNpc()) talk(); else if (ferryOption()) ferry(); else visit(); }
  else if (a === 'camera') toggleCamera();
  else if (a === 'time') cycleTime();
  else if (a === 'quality') cycleQuality();
  else if (a.startsWith('mode:')) chooseMode(a.slice(5));
}

// ---------- HUD text, stats, saving
function refreshStats() {
  if (!G) return;
  if (G.klass) { G.klass.refreshStats(); return; }
  const ids = new Set(G.places.map((p) => p.id));
  hud.setStats({ coins: G.state.coins, found: G.state.discovered.filter((id) => ids.has(id)).length, total: G.places.length });
}

// the player's district (the where chip and the county map's 현재 위치)
function whereLabel() {
  const p = G.player, d = districtAt(unproject([p.x, p.y]), G.world.districts);
  return d ? `${d.county} ${d.name}` : '천수만 · 바다';
}
function refreshHud() {
  const p = G.player;
  hud.setWhere(whereLabel());
  hud.setTurnHint(isCar(p.mode) ? p.hint : null);
  const npc = G.voyage ? null : nearNpc();
  hud.setActions({ npc, ferry: ferryOption(), car: isCar(p.mode) && !!p.car && !p.pending, fly: isFlying(p.mode) && !p.pending && !G.voyage, visit: visitable() });
  refreshMission();
}

// the mission card and the minimap's mission pin
function refreshMission() {
  if (!G) return;
  const view = G.klass ? G.klass.card() : missionView(G.state, G.places);
  hud.setMission(view);
  G.missionPoint = view.target ? G.byId.get(view.target.id)?.point || null : null;
}

// the speedometer's full scale: this mode's top speed (78 x speed setting x factor); the ferry's crossing speed
function gaugeMax() {
  const v = G.voyage;
  return v ? distance(v.start, v.end) / v.duration : speedMax(G.player);
}

function save() {
  if (!G || G.resetting) return;
  saveSession(storage, G.state, G.extra, G.player, G.voyage);
}

// put the player (walking) at a game-frame point, on dry land outside buildings, camera snapped
function teleport(x, y) {
  if (G.voyage) return false;
  const [px, py] = startPosition({ locations: { county: unproject([x, y]) } }, { water: G.waterGuard, collider: G.collider, bounds: G.world.bounds, start: G.world.start });
  Object.assign(G.player, { mode: 'walk', pending: null, x: px, y: py, h: G.field.renderY(px, py), vx: 0, vy: 0, speed: 0, alt: 0, bank: 0, climb: 0, turnRate: 0, hint: null, route: null, routeKey: null, car: null });
  G.extra.travel = 'walk';
  clearTarget(); G.cam.tx = null; G.held.clear(); G.buildings.settle(px, py, 900); G.ground.warm([px, py], 'walk');
  arrivals(G.places, [px, py], [px, py], G.held, 'walk', G.collider);
  hud.setMode('walk'); save();
  return [px, py];
}

// The two car models, after the first picture (world/actor-assets.js): until they are here a plain car drives.
function loadCars() { for (const mode of ['car', 'supercar']) loadCar(mode).then((model) => G.actors.setCar(mode, model)); }

// ---------- ready: exposed once the first frame has rendered
function ready() {
  hud.loaded();
  setTimeout(loadCars, isCar(G.player.mode) ? 0 : 900);
  const ahead = () => { if (G.actors.prepare()) setTimeout(ahead, 400); };   // the bicycle and the helmet, before the first ride asks for them
  setTimeout(ahead, 1500);
  if (!G.ctl.paused()) {   // the title menu keeps the focus it was given
    try { G.renderer.domElement.focus({ preventScroll: true }); } catch {}
  }
  if (G.hintPending && !G.ctl.paused()) { G.hintPending = false; hud.toast(HINT, 4200); }
  window.__hs3d = {
    ready: true,
    player: G.player,
    setMode: chooseMode,
    applyTime: (k) => { const T = applyTime(k); save(); return T ? k : null; },
    toggleCamera, setCamera,
    openPlace: (id) => { const p = G.byId.get(id); if (p) G.ctl.open('place', { place: p, physical: reachable(p) }); return !!p; },
    closeDialogs: () => G.ctl.close(),
    ctl: G.ctl,
    menu: G.menu,
    get effects() { return G.effects; },   // read-only: the particle layer (effects.live) for the smoke
    teleport,   // debug/smoke hook, and class play's start and 「여기로 모여라」
    world: G,
    info: () => ({
      buildings: G.buildings.rings.length,
      realBuildings: G.buildings.realCount,
      lamps: G.props.lamps.count,
      lampsShown: G.props.lamps.shown,   // instanced near the camera now; lampsLit: those lit (night or dusk)
      lampsLit: G.props.headMat.emissiveIntensity > 0 ? G.props.lamps.shown : 0,
      places: G.places.length,
      npcs: G.npcLayer.items.length,
      trees: [...G.props.chunks.values()].reduce((s, c) => s + c.count, 0), greenery: G.greenery.count,
      terrainChunks: G.terrain.chunks.filter((c) => c.mesh).length,
      groundLevels: Object.values(G.ground.levels).filter((l) => l.painted).length,
      fps: G.fps,
      mode: G.player.mode,
      quality: { ...G.qstate },
      running: G.running,
      calls: G.renderer.info.render.calls,
      triangles: G.renderer.info.render.triangles,
    }),
  };
}

boot().catch((e) => {
  console.error(e);
  if ($('fatal').hidden) hud.fatal('3D 지도를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.');   // the WebGL message stays
});
