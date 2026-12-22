// The 58 villagers (20 m tall) with a "···" bubble. Positions come from app2d/npcs.js createNpcs (game frame). Near the
// player each is a 3D figure (figure/folk.js) that turns to the player and waves; farther off, its drawing on a card.
import * as THREE from 'three';
import { createNpcs } from '#game/npcs.js';
import { project, toRender } from '../frame.js';
import { RESIDENT_ROLES } from './actor-assets.js';
import { tiltFor, lookDown, lieOnGround, footShadeMaterial, discGeometry } from './actors.js';
import { Figure, isBuilt } from './figure/figure.js';
import { FOLK } from './figure/folk.js';
import { createPose, idlePose, holdPose } from './figure/motion.js';

export const NPC_HEIGHT = 20, TALK_RADIUS = 80, BUBBLE_SHOW = 450;
// a figure shows from FIGURE_NEAR in to FIGURE_FAR out (two distances, so walking along the line does not flicker); it
// turns to the player within WATCH and waves on each arrival within TALK_RADIUS (again only once the player has left
// BUBBLE_SHOW). One new figure per frame at most, and one look sculpted ahead every AHEAD seconds.
export const FIGURE_NEAR = 520, FIGURE_FAR = 600, WATCH = 170;
const TURN = 5, AHEAD = 0.25, SHADE = 6.2, SCALE = NPC_HEIGHT / 24;
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const hash = (str) => { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };   // 0..1

// places need .point = projected [x,y]; navigator is the walking-road navigator (app2d/navigation.js)
export function buildNpcs(places, navigator) { return createNpcs(places, navigator, project); }

function bubbleTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,252,240,.96)'; g.strokeStyle = '#4a6b50'; g.lineWidth = 6;
  g.beginPath(); g.roundRect(6, 6, 116, 62, 28); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(48, 66); g.lineTo(64, 90); g.lineTo(78, 66); g.closePath(); g.fillStyle = 'rgba(255,252,240,.96)'; g.fill();
  g.beginPath(); g.moveTo(48, 67); g.lineTo(64, 90); g.lineTo(78, 67); g.stroke();
  g.fillStyle = '#4a6b50'; for (const x of [40, 64, 88]) { g.beginPath(); g.arc(x, 37, 7, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// One cell of a sheet on a sprite `height` m tall: `cell` is {rect: [x, y, w, h], pivot: [x, y], cellHeight} in sheet pixels.
function showCell(sprite, tex, size, cell, height) {
  const [x, y, w, h] = cell.rect, W = size[0], H = size[1], k = height / cell.cellHeight;
  tex.repeat.set(w / W, h / H); tex.offset.set(x / W, 1 - (y + h) / H);
  sprite.scale.set(w * k, h * k, 1); sprite.center.set((cell.pivot[0] - x) / w, 1 - (cell.pivot[1] - y) / h);
}

export class NpcLayer {
  constructor(scene, npcs, assets, field, { reduced = false } = {}) {
    this.npcs = npcs; this.reduced = reduced; this.field = field;
    this.sunShadow = true; this.shade = { geometry: discGeometry(), material: footShadeMaterial() };   // a round shade under each figure where the quality draws no sun shadows (main.js)
    this.pose = createPose(); this.ahead = 0; this.looks = [...new Set(npcs.map((n) => FOLK[n.sprite] || FOLK['local-guide']))];
    this.group = new THREE.Group(); this.group.name = 'npcs'; scene.add(this.group);
    const bubbleMat = new THREE.SpriteMaterial({ map: bubbleTexture(), transparent: true, depthWrite: false, fog: false });
    const cache = new Map();   // one texture+material per sprite name (clones share the sheet image)
    const materialFor = (name) => {
      if (cache.has(name)) return cache.get(name);
      let src, cell;
      if (name.startsWith('resident-')) {
        const i = Math.max(0, RESIDENT_ROLES.indexOf(name.slice(9)));
        src = assets.npc; const fr = src.cells[i];
        cell = { rect: fr.rect, pivot: [fr.rect[0] + fr.rect[2] / 2, fr.rect[1] + fr.rect[3]], cellHeight: fr.rect[3] };
      } else {
        src = assets.atlas; const r = src.cells[name] || src.cells['local-guide'];
        cell = { rect: r, pivot: [r[0] + r[2] / 2, r[1] + r[3]], cellHeight: r[3] };
      }
      const tex = src.texture.clone(); tex.needsUpdate = true;
      const sprite = new THREE.Sprite();   // only used to compute scale/centre once
      showCell(sprite, tex, src.size, cell, NPC_HEIGHT);
      const entry = { material: new THREE.SpriteMaterial({ map: tex, alphaTest: 0.45, fog: true }), scale: sprite.scale.clone(), center: sprite.center.clone(), frame: { image: src.texture.image, rect: cell.rect } };
      cache.set(name, entry);
      return entry;
    };
    this.items = npcs.map((npc) => {
      const e = materialFor(npc.sprite), [X, Z] = toRender(npc.point[0], npc.point[1]), y = field.renderY(npc.point[0], npc.point[1]);
      const sprite = new THREE.Sprite(e.material); sprite.scale.copy(e.scale); sprite.center.copy(e.center); sprite.position.set(X, y - 0.1, Z); sprite.renderOrder = 3;
      const bubble = new THREE.Sprite(bubbleMat); bubble.scale.set(9, 6.75, 1); bubble.center.set(0.5, 0); bubble.renderOrder = 9; bubble.visible = false;
      bubble.position.set(X, y + NPC_HEIGHT + 2, Z);
      this.group.add(sprite, bubble);
      const r = hash(npc.id ?? `${npc.point[0]},${npc.point[1]}`), home = Math.PI + (r - 0.5) * 1.6;   // roughly south: toward the camera as the game opens
      return { npc, sprite, bubble, y, X, Z, frame: e.frame, look: FOLK[npc.sprite] || FOLK['local-guide'], figure: null, shade: null, seed: r * 40, home, facing: home, armed: null };
    });
  }

  // the keyed sheet canvas and the [x, y, w, h] cell of this NPC's sprite (the talk dialog's portrait), or null
  frame(npc) { return this.items.find((it) => it.npc === npc || it.npc.id === npc?.id)?.frame || null; }

  // nearest NPC within the talk radius, else null
  nearest(player, radius = TALK_RADIUS) {
    let best = null;
    for (const it of this.items) {
      const d = Math.hypot(it.npc.point[0] - player.x, it.npc.point[1] - player.y);
      if (d <= radius && (!best || d < best.distance)) best = { npc: it.npc, distance: d };
    }
    return best;
  }

  _figure(it) {
    const f = it.figure = new Figure(it.look, { seed: it.seed, share: true });
    f.group.position.set(it.X, it.y, it.Z); f.group.scale.setScalar(SCALE); f.group.visible = false; this.group.add(f.group);
    const s = it.shade = new THREE.Mesh(this.shade.geometry, this.shade.material);
    s.scale.set(SHADE, 1, SHADE); s.position.set(it.X, it.y + 0.3, it.Z); s.visible = false; this.group.add(s);
    lieOnGround(s.quaternion, this.field, it.npc.point[0], it.npc.point[1], false, 0);
    return f;
  }

  // cam: sim/camera.js's {position, target, yaw}: the figures lean away from it as the player's does
  update(player, t, cam = null, dt = 0) {
    const reduced = !!this.reduced, tilt = tiltFor(lookDown(cam)), yaw = cam?.yaw || 0;
    let wanted = null, best = Infinity;
    for (const it of this.items) {
      const dx = player.x - it.npc.point[0], dy = player.y - it.npc.point[1], d = Math.hypot(dx, dy), show = d < BUBBLE_SHOW;
      const near = d < (it.figure?.group.visible ? FIGURE_FAR : FIGURE_NEAR);
      if (near && !it.figure && d < best) { best = d; wanted = it; }
      const f = near ? it.figure : null;
      if (it.figure) { it.figure.group.visible = near; it.shade.visible = near && !this.sunShadow; }
      it.sprite.visible = !f;
      // the greeting: armed when the player is outside TALK_RADIUS at the start, re-armed once beyond BUBBLE_SHOW
      if (it.armed === null) it.armed = d > TALK_RADIUS; else if (d >= BUBBLE_SHOW) it.armed = true;
      if (it.armed && d <= TALK_RADIUS && f) { it.armed = false; if (!reduced) f.play('wave', t); }
      if (f) {
        const goal = d < WATCH && d > 1 ? Math.atan2(dx, -dy) : it.home;
        it.facing += wrapAngle(goal - it.facing) * (reduced ? 1 : 1 - Math.exp(-TURN * dt));
        f.group.rotation.y = -it.facing;
        // the arm that waves lets go of what it carries for the moment (Figure.apply mixes the gesture over the pose)
        f.apply(holdPose(idlePose(this.pose, t, it.seed, reduced), it.look.hold), t, { still: reduced });
        f.tipFrom(tilt, it.facing, yaw);
      }
      it.bubble.visible = show;
      if (show) it.bubble.position.y = it.y + NPC_HEIGHT + 2 + (reduced ? 0 : Math.sin(t * 2.2 + it.X) * 0.8) + (d <= TALK_RADIUS ? 1.5 : 0);
    }
    if (wanted) this._figure(wanted);
    else if (this.looks.length && t >= this.ahead) { this.ahead = t + AHEAD; const look = this.looks.pop(); if (!isBuilt(look, look.gear)) new Figure(look, { share: true }); }
  }
}
