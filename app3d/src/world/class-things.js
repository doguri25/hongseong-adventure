// What lies in the world for a class: flags at the places won, the shared chests (their ring shows where two must stand),
// the small boxes under their pillars of light and the specialties of 홍성 to pick up. All instanced, and only what is
// near the camera is handed to the GPU. A 돌발 미션 that calls everybody to a place has a tall pillar of light there and a
// low curtain of light round it. A game's decoration: nothing here is a real thing at a real place.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toRender } from '../frame.js';
import { ARRIVE } from '../class/surprise.js';

const FAR = { box: 3200, chest: 4200, pick: 1100, flag: 5000, name: 2000 };   // m from the camera; name: whose flag it is
const POLE = 58, FOOT = 12, NAMES = 12;   // m: over the top of the pole, where the name goes, and how low on it it may slide; the nearest flags that have one
export const PAIR = 55;   // m: how near a shared chest two must stand
const C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), WHITE = new THREE.Color(0xffffff);

// parts [[geometry, hex, x, y, z, rx, ry, rz]] as one geometry with vertex colours
function made(parts) {
  return mergeGeometries(parts.map(([g, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0]) => {
    const q = (g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    q.deleteAttribute('uv'); C.set(hex);
    const n = q.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([C.r, C.g, C.b], i * 3);
    q.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return q;
  }));
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function chest(w, h, d, wood, dark, metal, open = false) {
  const lid = new THREE.CylinderGeometry(d / 2, d / 2, w, 14, 1, false, 0, Math.PI), band = new THREE.CylinderGeometry(d / 2 + 0.4, d / 2 + 0.4, w * 0.09, 14, 1, false, 0, Math.PI);
  const back = open ? -1.9 : 0, put = (g, x, hex) => { g.rotateZ(Math.PI / 2).translate(0, 0, -d / 2); g.rotateX(back); return [g, hex, x, h, d / 2]; };   // hinged at the back edge
  const parts = [[box(w, h, d), wood, 0, h / 2, 0], [box(w * 1.03, h * 0.16, d * 1.05), dark, 0, h * 0.08, 0], ...[-0.36, 0.36].map((k) => [box(w * 0.09, h * 1.02, d * 1.04), metal, k * w, h / 2, 0]), put(lid, 0, wood), put(band, -0.36 * w, metal), put(band.clone(), 0.36 * w, metal)];
  if (open) parts.push([box(w * 0.9, h * 0.2, d * 0.86), 0xffe08a, 0, h * 0.98, 0], ...[[-0.25, 0.1], [0.1, -0.15], [0.28, 0.18]].map(([x, z]) => [new THREE.IcosahedronGeometry(h * 0.18), 0xffcf4a, x * w, h * 1.12, z * d]));
  else parts.push([box(w * 0.13, h * 0.3, d * 0.08), metal, 0, h * 0.95, -d * 0.53]);
  return made(parts);
}
const shine = (stops) => {   // a strip of light, bright at the foot
  const c = document.createElement('canvas'); c.width = 2; c.height = 64;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 64, 0, 0);
  for (const [at, a] of stops) gr.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = gr; g.fillRect(0, 0, 2, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};

export class ClassThings {
  constructor(scene, field, { reduced = false } = {}) {
    this.field = field; this.reduced = reduced; this.group = new THREE.Group(); this.group.name = 'class-things'; scene.add(this.group);
    this.boxes = []; this.chests = []; this.picks = []; this.flags = []; this.named = []; this.dirty = true; this.at = -1;
    const solid = new THREE.MeshLambertMaterial({ vertexColors: true }), light = new THREE.MeshBasicMaterial({ map: shine([[0, 0.75], [0.35, 0.3], [1, 0]]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false });
    // a pillar shows the way from afar: next to the camera it thins out instead of covering the picture
    const thin = (m) => { m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAway;').replace('#include <project_vertex>', '#include <project_vertex>\nvAway = smoothstep(60., 420., -mvPosition.z);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAway;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= mix(.12, 1., vAway);');
    }; return m; };
    thin(light);
    const ring = new THREE.MeshBasicMaterial({ color: 0xffd45e, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const pillar = (r, h) => new THREE.CylinderGeometry(r * 0.75, r, h, 12, 1, true).translate(0, h / 2, 0);
    const inst = (name, geo, mat, n, shadow = false) => { const m = this[name] = new THREE.InstancedMesh(geo, mat, n); m.name = name; m.count = 0; m.frustumCulled = false; m.castShadow = shadow; this.group.add(m); return m; };
    inst('mBox', chest(17, 9, 12, 0xa9713c, 0x6f4522, 0xe6c35a), solid, 256, true);
    inst('mGold', chest(17, 9, 12, 0xd5443f, 0x8f2430, 0xffd95e), solid, 96, true);
    inst('mChest', chest(34, 17, 23, 0x8a5a9e, 0x573470, 0xffd45e), solid, 48, true);
    inst('mOpen', chest(34, 17, 23, 0x8a5a9e, 0x573470, 0xffd45e, true), solid, 48, true);
    inst('mBeam', pillar(5, 150), light, 352).renderOrder = 4;
    inst('mGlow', pillar(11, 260), light, 48).renderOrder = 4;
    inst('mRing', new THREE.RingGeometry(PAIR - 3, PAIR, 56).rotateX(-Math.PI / 2), ring, 48).renderOrder = 2;
    inst('mBag', made([[new THREE.CylinderGeometry(4.6, 3.6, 4.2, 14), 0xc98f4e, 0, 2.4, 0], [new THREE.TorusGeometry(4.5, 0.55, 6, 18), 0x8f5d2b, 0, 4.4, 0, Math.PI / 2]]), solid, 120, true);
    inst('mFood', new THREE.IcosahedronGeometry(3.7, 1).scale(1, 0.72, 1).translate(0, 5.4, 0), new THREE.MeshLambertMaterial(), 120);
    inst('mPole', made([[new THREE.CylinderGeometry(0.7, 0.9, 54, 8), 0xf4f1e6, 0, 27, 0], [new THREE.SphereGeometry(1.7, 10, 8), 0xffd45e, 0, 55, 0], [new THREE.CylinderGeometry(4, 4.6, 1.6, 14), 0xc9c4b5, 0, 0.8, 0]]), solid, 240, true);
    const cloth = new THREE.PlaneGeometry(24, 15, 8, 1).translate(12.6, 45, 0), p = cloth.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / 24) * Math.PI * 2) * 1.6);
    cloth.computeVertexNormals();
    const gold = thin(light.clone()); gold.color.set(0xffd45e);
    this.beacon = new THREE.Mesh(mergeGeometries([pillar(20, 1500), new THREE.CylinderGeometry(ARRIVE, ARRIVE, 90, 48, 1, true).translate(0, 25, 0)]), gold); this.beacon.name = 'mission-beacon'; this.beacon.visible = false; this.beacon.renderOrder = 4; this.group.add(this.beacon);
    inst('mCloth', cloth, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 240, true);
  }
  _spot(o) { const [X, Z] = toRender(o.x, o.y); return Object.assign(o, { X, Z, Y: this.field.renderY(o.x, o.y), turn: ((o.x * 7 + o.y * 13) % 628) / 100 }); }
  /** boxes [{x, y, gold}], chests [{key, area, x, y}], picks [{x, y, name, color}]: once, at the start. */
  place({ boxes = [], chests = [], picks = [] }) { this.boxes = boxes.map((b) => this._spot(b)); this.chests = chests.map((b) => this._spot(b)); this.picks = picks.map((b) => this._spot(b)); this.dirty = true; }
  /** flags [{x, y, color, name, mine}]: all of them, whenever they change. this.named: those near enough for a name, nearest first, with top = [X, Y, Z], foot (that Y low on the pole) and away (m). */
  setFlags(flags) { this.flags = flags.map((f) => this._spot(f)); this.dirty = true; }
  /** Where a mission calls to, {x, y}, or null. */
  setBeacon(at) { this.beacon.visible = !!at; if (at && (at.x !== this.goal?.x || at.y !== this.goal?.y)) { this.goal = at; const o = this._spot({ ...at }); this.beacon.position.set(o.X, o.Y, o.Z); } }
  take(o) { o.gone = true; this.dirty = true; }
  open(key) { const c = this.chests.find((x) => x.key === key); if (c && !c.opened) { c.opened = true; this.dirty = true; } return c; }
  clear() { this.boxes = []; this.picks = []; this.chests = []; this.dirty = true; }

  update(cam, t) {
    const [x, , z] = cam.position, near = (o, r) => (o.X - x) ** 2 + (o.Z - z) ** 2 < r * r;
    if (this.dirty || t - this.at > 0.5) { this.dirty = false; this.at = t; this._fill(near, x, z); }
    if (this.reduced || !this.shownPicks?.length) return;
    this.shownPicks.forEach((o, i) => { this._put(this.mFood, i, o, o.turn + t * 1.4, 0.6 + Math.sin(t * 2.4 + o.turn) * 0.6); });   // the food turns and bobs over its basket
    this.mFood.instanceMatrix.needsUpdate = true;
  }
  _put(mesh, i, o, turn = o.turn, up = 0) { mesh.setMatrixAt(i, M.compose(P.set(o.X, o.Y + up, o.Z), Q.setFromAxisAngle(UP, turn), S)); }
  _fill(near, x, z) {
    const fill = (mesh, list, each) => { const n = Math.min(list.length, mesh.instanceMatrix.count); for (let i = 0; i < n; i++) each(mesh, i, list[i]); mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; };
    const put = (m, i, o) => this._put(m, i, o), tint = (color) => (m, i, o) => { this._put(m, i, o); m.setColorAt(i, typeof color === 'function' ? C.set(color(o)) : color); };
    const boxes = this.boxes.filter((b) => !b.gone && near(b, FAR.box)), chests = this.chests.filter((b) => near(b, FAR.chest)), shut = chests.filter((c) => !c.opened);
    fill(this.mBox, boxes.filter((b) => !b.gold), put); fill(this.mGold, boxes.filter((b) => b.gold), put);
    fill(this.mBeam, boxes, tint((b) => (b.gold ? 0xff5d4a : 0xffd98a)));
    fill(this.mChest, shut, put); fill(this.mOpen, chests.filter((c) => c.opened), put); fill(this.mGlow, shut, tint(() => 0xc58cff));
    fill(this.mRing, shut, (m, i, o) => { m.setMatrixAt(i, M.compose(P.set(o.X, o.Y + 1.2, o.Z), Q.identity(), S)); });
    this.shownPicks = this.picks.filter((b) => !b.gone && near(b, FAR.pick)).slice(0, 120);
    fill(this.mBag, this.shownPicks, put); fill(this.mFood, this.shownPicks, tint((o) => o.color));
    const flags = this.flags.filter((f) => near(f, FAR.flag));
    fill(this.mPole, flags, put); fill(this.mCloth, flags, tint((f) => f.color ?? WHITE));
    this.named = flags.filter((f) => f.name && near(f, FAR.name));
    for (const f of this.named) { f.away = Math.hypot(f.X - x, f.Z - z); f.top ||= [f.X, f.Y + POLE, f.Z]; f.foot = f.Y + FOOT; }
    this.named.sort((a, b) => a.away - b.away); this.named.length = Math.min(this.named.length, NAMES);
  }
}
