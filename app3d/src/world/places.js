// Place pins, light columns and name labels (spike/3d-naepo makePlaces) for the mapped places.
import * as THREE from 'three';
import { project, toRender } from '../frame.js';

export const TYPE_COLOR = { public: '#2f73c0', nature: '#3d9a4e', heritage: '#b5523b', daily: '#e0952b', school: '#7a58c4', culture: '#c4508a', intangible: '#b5523b', food: '#e0952b' };
export const LABEL_RANGE = { plane: 3200, slowplane: 1700, default: 950 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// places with a map position (not the remote ones)
export const mappedPlaces = (all) => all.filter((p) => Number.isFinite(p.lon) && Number.isFinite(p.lat) && !p.remote);

// Brand font for the labels; resolves whether or not the fonts load (labels then fall back to sans-serif).
export function loadLabelFonts() {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return Promise.resolve(false);
  const faces = [['400', new URL('#game/assets/NanumSquareRoundR.woff2', import.meta.url).href], ['700', new URL('#game/assets/NanumSquareRoundB.woff2', import.meta.url).href]];
  return Promise.all(faces.map(([weight, url]) => new FontFace('NanumRound', `url(${url})`, { weight }).load().then((f) => document.fonts.add(f)))).then(() => true, () => false);
}

function labelSprite(text, color) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = '700 44px NanumRound, sans-serif';
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 56;
  c.width = w; c.height = 84; g.font = font;
  g.fillStyle = 'rgba(251,246,230,.95)'; g.strokeStyle = color; g.lineWidth = 5; g.beginPath(); g.roundRect(3, 3, w - 6, 78, 22); g.fill(); g.stroke();
  g.fillStyle = '#233629'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, 45);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: 0xe4e4e4, depthTest: false, transparent: true, fog: false, opacity: 0 }));
  s.userData.aspect = w / 84; s.renderOrder = 10;
  // before everything of the world, but behind one's own dashboard (world/cockpit.js has the first DEEP of the depth)
  s.material.depthTest = true; s.material.onBeforeCompile = (k) => { k.vertexShader = k.vertexShader.replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>\n  gl_Position.z = -0.95 * gl_Position.w;'); }; s.material.customProgramCacheKey = () => 'place-label';
  return s;
}

// The pins, one drawing each for the kinds of places, side by side: white where the pin takes its place's colour.
const ICONS = ['public', 'nature', 'heritage', 'daily', 'school', 'culture', 'other'], ICON_OF = { intangible: 'heritage', food: 'daily' };
const iconOf = (type) => { const i = ICONS.indexOf(ICON_OF[type] || type); return i < 0 ? ICONS.length - 1 : i; };
const DRAW = {   // about (0, 0), 44 across
  public: (g) => { g.beginPath(); g.moveTo(0, -22); g.lineTo(23, -8); g.lineTo(-23, -8); g.fill(); for (const x of [-16, -5.5, 5, 15.5]) g.fillRect(x - 3, -5, 6, 19); g.fillRect(-23, 16, 46, 6); },
  nature: (g) => { for (const [y, w] of [[-24, 13], [-13, 18], [0, 23]]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 17); g.lineTo(-w, y + 17); g.fill(); } g.fillRect(-4, 16, 8, 8); },
  heritage: (g) => { g.beginPath(); g.moveTo(-27, -4); g.quadraticCurveTo(-13, -7, -11, -18); g.lineTo(11, -18); g.quadraticCurveTo(13, -7, 27, -4); g.lineTo(24, 2); g.lineTo(-24, 2); g.fill(); for (const x of [-16, -5.3, 5.3, 16]) g.fillRect(x - 2.6, 3, 5.2, 14); g.fillRect(-22, 17, 44, 5); },
  daily: (g) => { g.beginPath(); g.moveTo(-22, -18); g.lineTo(22, -18); g.lineTo(26, -4); g.lineTo(-26, -4); g.fill(); g.fillRect(-21, -1, 42, 21); g.globalCompositeOperation = 'destination-out'; g.fillRect(-14, 5, 11, 15); g.fillRect(3, 5, 12, 8); g.globalCompositeOperation = 'source-over'; },
  school: (g) => { g.beginPath(); g.moveTo(0, -20); g.lineTo(28, -7); g.lineTo(0, 6); g.lineTo(-28, -7); g.fill(); g.beginPath(); g.moveTo(-16, 2); g.lineTo(0, 10); g.lineTo(16, 2); g.lineTo(16, 13); g.quadraticCurveTo(0, 23, -16, 13); g.fill(); g.fillRect(22, -5, 4, 19); },
  culture: (g) => { g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 10 : 24, a = i * Math.PI / 5; g[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, -Math.cos(a) * r); } g.closePath(); g.fill(); },
  other: (g) => { g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill(); },
};
function pinTexture() {
  const n = ICONS.length, c = document.createElement('canvas'); c.width = 128 * n; c.height = 160; const g = c.getContext('2d');
  ICONS.forEach((name, i) => {
    const pin = (r) => { g.beginPath(); g.arc(0, 0, r, Math.PI * 0.82, Math.PI * 0.18); g.lineTo(0, 94 * r / 58); g.closePath(); g.fill(); };
    g.save(); g.translate(128 * i + 64, 62);
    g.fillStyle = 'rgba(0,0,60,1)'; pin(58);            // blue: the dark rim
    g.fillStyle = 'rgba(0,255,0,1)'; pin(54);           // green: the pale edge
    g.fillStyle = 'rgba(255,0,0,1)'; pin(47);           // red: the place's colour, lighter towards the top
    const shine = g.createLinearGradient(0, -47, 0, 60); shine.addColorStop(0, 'rgba(255,0,255,.5)'); shine.addColorStop(0.55, 'rgba(255,0,255,0)'); g.fillStyle = shine; pin(47);
    const icon = document.createElement('canvas'); icon.width = icon.height = 128; const q = icon.getContext('2d'); q.translate(64, 64); q.scale(1.18, 1.18); q.fillStyle = 'rgba(0,255,0,1)'; DRAW[name](q);
    g.drawImage(icon, -64, -65); g.restore();
  });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.premultiplyAlpha = true;
  return t;
}
const PIN_VS = `attribute vec3 at; attribute vec3 tint; attribute float icon;
uniform float uTime, uBob; varying vec2 vUv; varying vec3 vTint;
#include <fog_pars_vertex>
void main() {
  vec3 p = at; p.y += 20.0 + uBob * sin(uTime * 2.0 + at.x) * 1.2;
  float s = clamp(distance(cameraPosition, p) * 0.03, 9.0, 60.0);
  vec4 mvPosition = viewMatrix * vec4(p, 1.0); mvPosition.xy += position.xy * vec2(s, s * 1.25);
  gl_Position = projectionMatrix * mvPosition; vUv = vec2((icon + uv.x) / ${ICONS.length}.0, uv.y); vTint = tint;
  #include <fog_vertex>
}`;
const PIN_FS = `uniform sampler2D map; varying vec2 vUv; varying vec3 vTint;
#include <fog_pars_fragment>
void main() {
  vec4 m = texture2D(map, vUv); if (m.a < 0.02) discard; vec3 k = m.rgb / m.a;
  vec3 body = mix(vTint, vec3(1.0), 0.45 * min(1.0, k.b * 2.0) * k.r);
  gl_FragColor = vec4(mix(mix(vTint * 0.16, vec3(1.0, 0.97, 0.9), k.g), body, k.r), m.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class PlaceLayer {
  // places: app2d/content.js place objects with lon/lat. `this.places` are copies with point, x, y, ring added.
  constructor(scene, places, collider, field, { reduced = false } = {}) {
    this.field = field; this.reduced = reduced;
    this.group = new THREE.Group(); this.group.name = 'places'; scene.add(this.group);
    this.places = []; this.items = []; this.byId = new Map();
    for (const src of places) {
      const point = project([src.lon, src.lat]), [x, y] = point, [X, Z] = toRender(x, y), groundY = field.renderY(x, y), color = TYPE_COLOR[src.type] || '#d0675f';
      const place = Object.assign({}, src, { point, x, y, ring: collider ? collider.containing(x, y) : null });
      this.places.push(place);
      const item = { place, X, Z, groundY, color, label: null };
      this.items.push(item); this.byId.set(place.id, item);
    }
    // every pin is one draw, every light column another
    const n = this.items.length, at = new Float32Array(n * 3), tint = new Float32Array(n * 3), icon = new Float32Array(n), c = new THREE.Color(), m = new THREE.Matrix4();
    const beam = this.beams = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.4, 1.4, 70, 12, 1, true).translate(0, 35, 0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }), Math.max(1, n));
    this.items.forEach((it, i) => {
      c.set(it.color); at.set([it.X, it.groundY, it.Z], i * 3); tint.set([c.r, c.g, c.b], i * 3); icon[i] = iconOf(it.place.type);
      beam.setMatrixAt(i, m.makeTranslation(it.X, it.groundY, it.Z)); beam.setColorAt(i, c);
    });
    beam.count = n; beam.renderOrder = 8;
    const geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv); geo.instanceCount = n;
    for (const [name, a, k] of [['at', at, 3], ['tint', tint, 3], ['icon', icon, 1]]) geo.setAttribute(name, new THREE.InstancedBufferAttribute(a, k));
    this.pins = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, uTime: { value: 0 }, uBob: { value: 1 } }]), vertexShader: PIN_VS, fragmentShader: PIN_FS, transparent: true, depthWrite: false, fog: true }));
    this.pins.material.uniforms.map.value = pinTexture(); this.pins.frustumCulled = false; this.pins.renderOrder = 9;
    this.group.add(beam, this.pins);
  }

  /** The pin under a tap: ndc {x, y} of the tap, the camera; aspect of the picture. The nearest one to the camera, or null. */
  pick(ndc, camera) {
    const v = new THREE.Vector3(), up = new THREE.Vector3(), right = new THREE.Vector3(), a = new THREE.Vector3(); let best = null, bd = Infinity;
    right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
    for (const it of this.items) {
      v.set(it.X, it.groundY + 20, it.Z); const d = camera.position.distanceTo(v); if (d > bd) continue;
      const s = clamp(d * 0.03, 9, 60);
      a.copy(v).addScaledVector(up, s * 0.78).project(camera); if (a.z > 1) continue;
      const x = a.x, y = a.y, rx = Math.abs(a.copy(v).addScaledVector(up, s * 0.78).addScaledVector(right, s * 0.5).project(camera).x - x), ry = Math.abs(a.copy(v).addScaledVector(up, s * 1.4).project(camera).y - y);
      if (Math.abs(ndc.x - x) <= rx && Math.abs(ndc.y - y) <= ry) { best = it; bd = d; }
    }
    return best;
  }

  /** A place's own render spot and pin colour ({place, X, Z, groundY, color, ...}) by its id; undefined if unmapped. */
  item(id) { return this.byId.get(id); }

  // camera: with it, name plates that would cover each other give way to the nearer one (first: the id that always shows)
  update(cam, player, t, camera = null, first = null) {
    this.pins.material.uniforms.uTime.value = t; this.pins.material.uniforms.uBob.value = this.reduced ? 0 : 1;
    let made = 0;   // two name plates a frame: each is a drawing and an upload
    const range = LABEL_RANGE[player.mode] || LABEL_RANGE.default, target = cam.target, camPos = cam.position;
    for (const it of this.items) {
      const cd = Math.hypot(it.X - target[0], it.Z - target[2]), show = cd < range;
      if (show && !it.label && made++ < 2) {   // built on first use so the font is ready and 223 canvases are not made up front
        it.label = labelSprite(it.place.short || it.place.name, it.color); it.label.position.set(it.X, it.groundY + 34, it.Z); this.group.add(it.label);
      }
      it.near = show; it.cd = cd;
      if (it.label && show) {
        const k = Math.hypot(camPos[0] - it.X, camPos[1] - it.label.position.y, camPos[2] - it.Z) * 0.045;
        it.label.scale.set(k * 0.9 * it.label.userData.aspect, k * 0.9, 1);
      }
    }
    if (camera && (this.sorted = (this.sorted ?? 0) + 1) % 5 === 1) this._sortLabels(camera, first);
    const dt = Math.min(0.1, Math.max(0, t - (this.t ?? t))); this.t = t;
    for (const it of this.items) if (it.label) {
      const m = it.label.material, want = it.near && !it.covered ? 1 : 0;
      m.opacity = camera && !this.reduced ? Math.max(0, Math.min(1, m.opacity + Math.sign(want - m.opacity) * dt * 5)) : want;
      it.label.visible = m.opacity > 0.01;
    }
  }

  // which plates have room on the screen: the nearest first, those already showing a little ahead so that none flickers
  _sortLabels(camera, first) {
    const v = this._v ||= new THREE.Vector3(), kept = [], high = 0.045 * 0.9 / Math.tan(camera.fov * Math.PI / 360), list = this.items.filter((it) => it.label && it.near);
    for (const it of list) it.rank = it.place.id === first ? -1 : it.cd * (it.label.material.opacity > 0.5 ? 0.8 : 1);
    list.sort((a, b) => a.rank - b.rank);
    for (const it of list) {
      v.copy(it.label.position).project(camera); if (v.z > 1) { it.covered = false; continue; }
      const w = high * it.label.userData.aspect / camera.aspect * 0.96, box = [v.x - w / 2, v.y - high / 2, v.x + w / 2, v.y + high / 2];
      it.covered = kept.some((k) => box[0] < k[2] && box[2] > k[0] && box[1] < k[3] && box[3] > k[1]);
      if (!it.covered) kept.push(box);
    }
  }
}
