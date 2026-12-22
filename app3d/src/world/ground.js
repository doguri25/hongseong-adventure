// The painted ground: four pictures of the same map, each finer and smaller than the one before, laid over the
// terrain in its material. The base covers the county once. The others follow the camera as a torus of 8 x 8 tiles: a
// tile that comes into the window takes the slot of the one that left on the far side, so moving only ever paints and
// uploads the few new tiles (in a worker, ground-worker.js), never a whole picture.
import * as THREE from 'three';
import { clouded, airUniforms } from '../render/air.js';
import { BOUNDS, M_LON, M_LAT } from '../frame.js';
import { paintRegion, makeMasks, makePatterns, makeIndex, pickIndex, slimFeatures, slimBuildings, noiseCanvas, MEADOW_COLOR } from './paint.js';

export const W = (BOUNDS[2] - BOUNDS[0]) * M_LON;
export const H = (BOUNDS[3] - BOUNDS[1]) * M_LAT;
export const N = 8;            // tiles along one side of a level
export const REACH = 3;        // tiles from the focus a level is used for (its window reaches at least 3.3)
const HOLD = 0.7;              // tiles the focus may leave the middle of the window before the window follows
const FADE = 0.9;              // tiles over which a level gives way to the coarser one
// tile: metres a side; off: metres above the ground where the level has faded out (the jet uses the mid level alone)
export const LEVELS = { mid: { tile: 1000, off: Infinity }, road: { tile: 320, off: 900 }, near: { tile: 128, off: 260 } };
const FLIGHT_PX = 5e5;         // pixels uploaded in one frame at most
const IN_FLIGHT = 6;           // tiles the worker has waiting while playing
const MIP_EVERY = 16;          // tiles uploaded before the mipmaps are made again (they are made at a batch's end too)

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mod = (a, n) => ((a % n) + n) % n;

// How strongly a level shows at a height above the ground (m): 0 = off, and then it is not painted either.
export function levelStrength(name, mode, fly = 0) {
  if (name === 'mid') return 1;
  if (mode === 'plane') return 0;
  const { off } = LEVELS[name];
  return 1 - smoothstep(off * 0.62, off, fly);
}

// The first tile (along one axis) of the window round focus f (m); prev: the window it has now, kept while f stays near
// its middle, so walking to and fro over a tile's edge does not paint the same tiles again and again.
export function windowOrigin(f, tile, prev = null) {
  const at = f / tile;
  return prev !== null && Math.abs(at - (prev + N / 2)) <= HOLD ? prev : Math.round(at) - N / 2;
}

// The largest rectangle of finished tiles round the focus: [i0, j0, i1, j1) in tiles, or null when the focus itself is on
// a missing one. o: [i, j] of the window; has(i, j): the tile is finished; at: [x, y] of the focus in tiles.
export function finishedRect(o, has, at, n = N) {
  const r = [o[0], o[1], o[0] + n, o[1] + n], missing = [];
  for (let j = o[1]; j < o[1] + n; j++) for (let i = o[0]; i < o[0] + n; i++) if (!has(i, j)) missing.push([i, j]);
  for (;;) {
    const left = missing.filter(([i, j]) => i >= r[0] && i < r[2] && j >= r[1] && j < r[3]);
    if (!left.length) return r;
    // give up the side with the most missing tiles on its edge, and among equals the one with the most room to the focus
    const room = [at[0] - r[0] - 1, at[1] - r[1] - 1, r[2] - 1 - at[0], r[3] - 1 - at[1]];
    const gaps = [left.filter((t) => t[0] === r[0]), left.filter((t) => t[1] === r[1]), left.filter((t) => t[0] === r[2] - 1), left.filter((t) => t[1] === r[3] - 1)].map((l) => l.length);
    let best = -1;
    for (let s = 0; s < 4; s++) if (room[s] >= 0 && (best < 0 || gaps[s] > gaps[best] || (gaps[s] === gaps[best] && room[s] > room[best]))) best = s;
    if (best < 0) return null;
    r[best] += best < 2 ? 1 : -1;
  }
}

const FRAG_HEAD = `uniform sampler2D uBase, uMid, uRoad, uNear, uDetail;
uniform vec4 uMidRect, uRoadRect, uNearRect; uniform vec2 uCounty; uniform vec4 uStrength;
float levelFade(vec2 p, vec4 r, float w) { vec2 a = min(p - r.xy, r.zw - p); return smoothstep(0.0, w, min(a.x, a.y)); }
`;
const FRAG_BODY = `
  vec2 gp = vec2(vMapUv.x * uCounty.x, (1.0 - vMapUv.y) * uCounty.y);
  vec3 gcol = diffuseColor.rgb;
  gcol = mix(gcol, texture2D(uBase, vec2(gp.x / uCounty.x, gp.y / uCounty.y)).rgb, uStrength.x);
${[['Mid', 'y', 'mid'], ['Road', 'z', 'road'], ['Near', 'w', 'near']].map(([n, c, k]) => `  gcol = mix(gcol, texture2D(u${n}, gp / ${(LEVELS[k].tile * N).toFixed(1)}).rgb, levelFade(gp, u${n}Rect, ${(LEVELS[k].tile * FADE).toFixed(1)}) * uStrength.${c});`).join('\n')}
  diffuseColor.rgb = gcol * mix(.86, 1.1, texture2D(uDetail, vMapUv * 380.0).r) * mix(.92, 1.05, texture2D(uDetail, vMapUv * 41.0).r);`;

// One picture: its texture, which tile each slot holds, and the tiles on their way.
class Level {
  constructor(name, w, h, aniso) {
    this.name = name; this.base = name === 'base';
    this.tx = this.base ? W / N : LEVELS[name].tile; this.ty = this.base ? H / N : LEVELS[name].tile;
    this.pw = w / N; this.ph = h / N;
    const t = this.tex = new THREE.DataTexture(null, w, h);
    t.source.dataReady = false;   // memory only: every pixel comes in with a tile
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
    t.wrapS = t.wrapT = this.base ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.generateMipmaps = true; t.mipmapsAutoUpdate = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    this.rect = new THREE.Vector4(0, 0, 0, 0); this.half = [0, 0, 0, 0];   // the rectangle it shows (m), and how far that reaches from the focus
    this.o = null; this.strength = 0; this.painted = null;
    this.clear();
  }

  clear() { this.held = new Array(N * N).fill(null); this.shown = new Array(N * N).fill(false); this.asked = new Map(); this.dirty = []; this.painted = null; this.half.fill(0); this.version = (this.version || 0) + 1; }
  slot(i, j) { return mod(j, N) * N + mod(i, N); }
  outside(i, j) { return !this.base && ((i + 1) * this.tx <= 0 || i * this.tx >= W || (j + 1) * this.ty <= 0 || j * this.ty >= H); }   // no land there to see it
  has(i, j) { const s = this.slot(i, j), h = this.held[s]; return this.outside(i, j) || (this.shown[s] && h !== null && h[0] === i && h[1] === j); }
  wants(i, j) { return this.o !== null && i >= this.o[0] && i < this.o[0] + N && j >= this.o[1] && j < this.o[1] + N; }

  follow(x, y) { this.o = this.base ? [0, 0] : [windowOrigin(x, this.tx, this.o && this.o[0]), windowOrigin(y, this.ty, this.o && this.o[1])]; }

  // the tiles to paint, nearest to the focus first
  missing(x, y) {
    const out = [], ax = x / this.tx - 0.5, ay = y / this.ty - 0.5;
    for (let j = this.o[1]; j < this.o[1] + N; j++) for (let i = this.o[0]; i < this.o[0] + N; i++) {
      const s = this.slot(i, j), h = this.held[s];
      if (this.outside(i, j) || (h && h[0] === i && h[1] === j) || this.asked.has(`${i},${j}`)) continue;
      out.push([i, j, Math.max(Math.abs(i - ax), Math.abs(j - ay))]);
    }
    return out.sort((a, b) => a[2] - b[2]);
  }

  // the rectangle it may show now: finished tiles only, at most REACH from the focus; it shrinks at once and grows softly
  settle(x, y, dt) {
    const at = [x / this.tx, y / this.ty], key = `${this.version},${this.o},${Math.floor(at[0])},${Math.floor(at[1])}`;
    if (key !== this.key) { this.key = key; this.painted = finishedRect(this.o, (i, j) => this.has(i, j), at); }
    const r = this.painted;
    const reach = REACH * this.tx, k = 1 - Math.exp(-5 * dt);
    const to = r ? [x - r[0] * this.tx, y - r[1] * this.ty, r[2] * this.tx - x, r[3] * this.ty - y].map((d) => Math.min(reach, Math.max(0, d))) : [0, 0, 0, 0];
    for (let a = 0; a < 4; a++) this.half[a] = to[a] < this.half[a] ? to[a] : this.half[a] + (to[a] - this.half[a]) * k;
    this.rect.set(x - this.half[0], y - this.half[1], x + this.half[2], y + this.half[3]);
  }
}

export class Ground {
  constructor(renderer, field, features, buildings, { low = false, sizes, texts = null } = {}) {
    this.renderer = renderer; this.field = field; this.low = low;
    const S = sizes || (low ? { base: 2048, near: 1024 } : { base: 4096, near: 2048 });
    this.features = features; this.buildings = buildings; this.texts = texts;   // texts: the data files as they came, quicker to hand to the worker than what was made of them
    const aniso = Math.min(low ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
    const L = this.levels = {
      base: new Level('base', S.base, Math.round(S.base * H / W / N) * N, aniso),
      mid: new Level('mid', 2048, 2048, aniso), road: new Level('road', S.near, S.near, aniso), near: new Level('near', S.near, S.near, aniso),
    };
    const detail = new THREE.CanvasTexture(noiseCanvas((w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), 256, 16, 3.1));
    detail.wrapS = detail.wrapT = THREE.RepeatWrapping; detail.anisotropy = aniso;
    const uniforms = this.uniforms = {
      uBase: { value: L.base.tex }, uMid: { value: L.mid.tex }, uRoad: { value: L.road.tex }, uNear: { value: L.near.tex }, uDetail: { value: detail },
      uMidRect: { value: L.mid.rect }, uRoadRect: { value: L.road.rect }, uNearRect: { value: L.near.rect },
      uCounty: { value: new THREE.Vector2(W, H) }, uStrength: { value: new THREE.Vector4(0, 0, 0, 0) },
    };
    this.material = clouded(new THREE.MeshStandardMaterial({ color: new THREE.Color(MEADOW_COLOR), roughness: 0.96, metalness: 0 }));
    // the vertex UVs only reach the fragment stage through a map; give the material a tiny placeholder so vMapUv exists
    this.material.map = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.material.map.needsUpdate = true;
    this.material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms); airUniforms(s);
      s.fragmentShader = FRAG_HEAD + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>' + FRAG_BODY);
    };

    this.t = typeof performance !== 'undefined' ? performance.now() : 0;
    this.arrived = []; this.worker = null; this.fallback = null; this.drawn = 0; this.run = 0;
    this.src = new THREE.Texture(); this.data = new THREE.DataTexture(null, 1, 1); this.at = new THREE.Vector2();
    this._startWorker();
  }

  _startWorker() {
    let w = null;
    try {
      if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') throw new Error('no worker');
      w = new Worker(new URL('./ground-worker.js', import.meta.url), { type: 'module' });
    } catch (e) { this._useFallback(); return; }
    this.worker = w;
    w.onmessage = (e) => { if (e.data.type === 'unsupported') this._useFallback(); else if (e.data.type === 'painted') this.arrived.push(e.data); };
    w.onerror = () => this._useFallback();
    const field = this.field;
    w.postMessage({
      type: 'init', ...(this.texts ? { texts: this.texts } : { features: slimFeatures(this.features), buildings: slimBuildings(this.buildings) }),
      grid: { w: field.w, h: field.h, cell: field.cell }, data: field.data,
    });
    this.texts = null;
  }

  // no worker, or its canvases do not work: the same tiles on the main thread, one a frame
  _useFallback() {
    if (this.fallback) return;
    if (this.worker) { this.worker.terminate(); this.worker = null; }
    const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    this.fallback = { mk, index: makeIndex(slimFeatures(this.features), slimBuildings(this.buildings)), masks: null, patterns: null, canvases: new Map() };
    for (const L of Object.values(this.levels)) L.asked.clear();
  }

  _paintHere(m) {
    const F = this.fallback;
    if (!F.masks) {
      F.masks = makeMasks({ w: this.field.w, h: this.field.h, cell: this.field.cell }, this.field.data, F.mk);
      F.patterns = makePatterns(F.mk);
    }
    const key = `${m.w}x${m.h}`; let c = F.canvases.get(key);
    if (!c) F.canvases.set(key, c = F.mk(m.w, m.h));
    paintRegion(c.getContext('2d'), m.x0, m.y0, m.wx, m.wy, { ...pickIndex(F.index, m.x0, m.y0, m.x0 + m.wx, m.y0 + m.wy), masks: F.masks, patterns: F.patterns, fine: m.fine, lines: m.lines, mk: F.mk });
    this._upload({ ...m, canvas: c });
  }

  _ask(L, i, j) {
    const m = { type: 'paint', run: this.run, level: L.name, i, j, x0: i * L.tx, y0: j * L.ty, wx: L.tx, wy: L.ty, w: L.pw, h: L.ph, fine: L.name === 'near', lines: L.name === 'road' };
    L.asked.set(`${i},${j}`, true);
    if (this.worker) this.worker.postMessage(m); else this._paintHere(m);
  }

  _upload(m) {
    const L = this.levels[m.level];
    if (m.run !== this.run || !L.asked.delete(`${m.i},${m.j}`) || !L.wants(m.i, m.j)) return 0;   // the window has moved on
    const s = L.slot(m.i, m.j);
    L.held[s] = [m.i, m.j]; L.shown[s] = false; L.dirty.push(s); L.version++;
    const src = m.pixels ? this.data : this.src;   // from the worker, or a canvas painted here
    src.image = m.pixels ? { data: m.pixels, width: m.w, height: m.h } : m.canvas;
    this.at.set(mod(m.i, N) * L.pw, mod(m.j, N) * L.ph);
    this.renderer.copyTextureToTexture(src, L.tex, null, this.at);
    this.drawn++;
    return m.w * m.h;
  }

  // Mipmaps once for a batch of new tiles, which show from then on (three.js would make them for every tile). One level a
  // frame, or all of them (the loading screen).
  _mips(all = false) {
    for (const L of Object.values(this.levels)) {
      if (!L.dirty.length || (L.asked.size && L.dirty.length < MIP_EVERY)) continue;
      const gl = this.renderer.getContext();
      this.renderer.state.bindTexture(gl.TEXTURE_2D, this.renderer.properties.get(L.tex).__webglTexture);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.renderer.state.unbindTexture();
      for (const d of L.dirty) L.shown[d] = true;
      L.dirty.length = 0; L.version++;
      if (!all) return;
    }
  }

  // every tile round the focus at once, for the loading screen: the worker paints while the rest of the world is built
  // (without a worker a few at a time: here on the page they would hold everything up)
  warm(at, mode, fly = 0) { this.warmed = [at[0], at[1], mode, fly]; this._request(...this.warmed, this.worker ? Infinity : 4); }

  // all that have come, whatever they cost (the loading screen again)
  flush() { if (!this.worker && this.warmed) this._request(...this.warmed, 4); while (this.arrived.length) this._upload(this.arrived.shift()); this._mips(true); }

  // the picture is lost with the context: paint it again
  restore() { this._drop(); for (const L of Object.values(this.levels)) { L.clear(); L.strength = 0; } this.uniforms.uStrength.value.set(0, 0, 0, 0); }

  // forget the tiles on their way (after a jump they are all of the old place)
  _drop() { this.run++; this.worker?.postMessage({ type: 'drop' }); this.arrived.length = 0; for (const L of Object.values(this.levels)) L.asked.clear(); }

  _request(x, y, mode, fly, most) {
    const L = this.levels; let busy = 0, stale = 0;
    for (const l of Object.values(L)) { l.follow(x, y); busy += l.asked.size; for (const k of l.asked.keys()) { const [i, j] = k.split(','); if (!l.wants(+i, +j)) stale++; } }
    if (stale > IN_FLIGHT) { this._drop(); busy = 0; }
    const order = L.base.shown.includes(false) ? ['base', 'mid', 'road', 'near'] : ['near', 'road', 'mid', 'base'];
    for (const name of order) {
      if (busy >= most) break;
      if (name !== 'base' && !levelStrength(name, mode, fly)) continue;
      for (const [i, j] of L[name].missing(x, y)) { this._ask(L[name], i, j); if (++busy >= most) break; }
    }
  }

  // camTarget: [x, y] game frame; mode: walk|bike|car|supercar|slowplane|plane|boat; flyHeight: metres above ground
  update(camTarget, mode, flyHeight = 0) {
    const now = typeof performance !== 'undefined' ? performance.now() : this.t + 16;
    const dt = Math.min(0.1, Math.max(0, (now - this.t) / 1000)); this.t = now;
    const [x, y] = camTarget, L = this.levels;
    const slow = Math.max(1, Math.min(3, dt * 30));   // a device that draws few frames gets more done in each, or the ground would lag behind
    let px = 0;
    while (this.arrived.length && px < FLIGHT_PX * slow) px += this._upload(this.arrived.shift());
    this._mips();
    this._request(x, y, mode, flyHeight, this.worker ? Math.round(IN_FLIGHT * slow) : 1);
    const u = this.uniforms.uStrength.value, k = 1 - Math.exp(-4 * dt);
    if (!L.base.shown.includes(false)) { L.base.painted = true; u.x += (1 - u.x) * k; if (u.x > 0.995) u.x = 1; }
    for (const [name, c] of [['mid', 'y'], ['road', 'z'], ['near', 'w']]) {
      const l = L[name]; l.settle(x, y, dt);
      l.strength += (levelStrength(name, mode, flyHeight) - l.strength) * k; u[c] = l.strength;
    }
    L.base.strength = u.x;
  }

  dispose() {
    if (this.worker) this.worker.terminate();
    for (const l of Object.values(this.levels)) l.tex.dispose();
    this.material.dispose();
  }
}
