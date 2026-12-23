// What the rider, the driver and the pilot see of their own vehicle in the 1인칭 view (sim/camera.js, mode 'first'): the
// handlebars and the basket, the wheel, the dashboard and the bonnet, the yoke and the dials, the jet's sticks and
// screens. Each is built on its first use, in metres about the eye at (0, 0, 0): -Z ahead, the horizon at y 0.
//
// It is drawn before everything else and into the first DEEP of the depth range: no tree or wall can stick into it,
// what lies behind it is not worked out at all, and the picture effects take it for a thing right before the lens.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { merged } from './merge.js';
import { LOOKS } from './figure/looks.js';
import { outfitColors, mixHex } from './outfit.js';

export const SCALE = 8, DEEP = 0.02;   // the world's people and cars are larger than life; so is this
const TAU = Math.PI * 2, V = (a) => new THREE.Vector3(...a), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---- the materials: plain ones, melted into one by merge.js ---- */
const mat = (color, roughness = 0.8, metalness = 0, clearcoat = 0) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat });
const lacquer = (color) => mat(color, 0.3, 0.12, 1), chrome = () => mat(0xdfe3e8, 0.16, 1), soft = (color) => mat(color, 0.9);
const lit = (color) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, roughness: 0.6 });

/* ---- the shapes ---- */
const mesh = (geometry, material, at = [0, 0, 0], turn = [0, 0, 0]) => { const m = new THREE.Mesh(geometry, material); m.position.set(...at); m.rotation.set(...turn); return m; };
const box = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const rod = (points, r, segs = 24, sides = 12) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(V)), segs, r, sides);
const disc = (r, h, segs = 32) => new THREE.CylinderGeometry(r, r, h, segs).rotateX(Math.PI / 2);   // facing the eye
const ring = (r, t, segs = 40) => new THREE.TorusGeometry(r, t, 10, segs);
// a smooth sheet through f(u, v) -> [x, y, z], u and v from 0 to 1, its face up (or toward the eye)
function sheet(f, nu = 24, nv = 12) {
  const p = [], ix = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; ix.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  const N = g.attributes.normal; let up = 0; for (let i = 0; i < N.count; i++) up += N.getY(i);
  if (up < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.setIndex(ix); g.computeVertexNormals(); }   // drawn toward the eye or away from it, its face is up
  return g;
}

/* ---- the dials: one drawing for all of a cockpit's faces, side by side, 256 dots each ---- */
const FACE = {
  speed(g) { ticks(g, -135, 135, 9); arc(g, 80, 135, '#ff6a4d'); say(g, '속도', 62, 26); },
  power(g) { ticks(g, -135, 135, 7); arc(g, -135, -80, '#48c7ff'); say(g, '힘', 62, 26); },
  gear(g) { say(g, 'D', 6, 150, '#ffcf4a'); },
  height(g) { ticks(g, 0, 330, 12); say(g, '높이', 58, 26); },
  turn(g) { g.strokeStyle = '#f3f6f8'; for (const a of [-60, -30, 0, 30, 60]) mark(g, a, 88, 112, a ? 5 : 9); say(g, '기울기', 62, 24); },
  // the card of the compass turns: 북 is where the north is
  compass(g) { ticks(g, 0, 330, 12, 96); ['북', '동', '남', '서'].forEach((t, i) => { g.save(); g.rotate(i * Math.PI / 2); say(g, t, -66, 40, i ? '#f3f6f8' : '#ff7a62'); g.restore(); }); },
  // a road map with the way ahead, for the screen between the seats
  map(g) {
    g.fillStyle = '#1d3a4a'; g.fillRect(-128, -128, 256, 256); g.fillStyle = '#2f5f4a'; g.fillRect(-128, -128, 90, 110); g.fillRect(30, 10, 98, 118); g.fillStyle = '#2b6f9b'; g.beginPath(); g.ellipse(78, -84, 58, 30, 0.3, 0, TAU); g.fill();
    g.lineCap = 'round'; for (const [c, w] of [['#0f2530', 30], ['#dfe8ec', 20]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(0, 140); g.lineTo(0, -140); g.moveTo(-140, 40); g.lineTo(140, 10); g.stroke(); }
    g.strokeStyle = '#25d0f0'; g.lineWidth = 12; g.beginPath(); g.moveTo(0, 60); g.lineTo(0, -140); g.stroke();
    g.fillStyle = '#ff4fb0'; g.beginPath(); g.moveTo(0, 30); g.lineTo(26, 92); g.lineTo(0, 78); g.lineTo(-26, 92); g.fill();
  },
};
const mark = (g, deg, a, b, w) => { const r = deg * Math.PI / 180, s = Math.sin(r), c = -Math.cos(r); g.lineWidth = w; g.beginPath(); g.moveTo(s * a, c * a); g.lineTo(s * b, c * b); g.stroke(); };
const ticks = (g, from, to, n, inner = 84) => { g.strokeStyle = '#f3f6f8'; for (let i = 0; i <= n; i++) mark(g, from + (to - from) * i / n, inner, 112, 7); };
const arc = (g, from, to, color) => { g.strokeStyle = color; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 112, (from - 90) * Math.PI / 180, (to - 90) * Math.PI / 180); g.stroke(); };
const say = (g, text, y, size, color = '#c4d2da') => { g.fillStyle = color; g.font = `700 ${size}px NanumRound, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, y); };
function faces(names, ground = '#10181f') {
  const c = document.createElement('canvas'); c.width = 256 * names.length; c.height = 256; const g = c.getContext('2d');
  names.forEach((n, i) => { g.save(); g.beginPath(); g.rect(256 * i, 0, 256, 256); g.clip(); g.translate(256 * i + 128, 128); g.fillStyle = ground; g.fillRect(-128, -128, 256, 256); FACE[n](g); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: t, color: 0xffffff, roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0 });
  const pick = (geometry, name) => { const uv = geometry.attributes.uv, k = names.indexOf(name); for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / names.length); return geometry; };
  return { texture: t, round: (name, r, at, turn) => mesh(pick(new THREE.CircleGeometry(r, 40), name), m, at, turn), flat: (name, w, h, at, turn) => mesh(pick(new THREE.PlaneGeometry(w, h), name), m, at, turn) };
}
const needle = (r, color = 0xff6a4d) => { const g = new THREE.Group(); g.add(mesh(box(r * 0.09, r * 0.95, 0.004, 0.002).translate(0, r * 0.32, 0), lit(color)), mesh(disc(r * 0.13, 0.008, 20), mat(0x222a30, 0.5))); return g; };
const bezel = (r, at, material) => mesh(ring(r, r * 0.09), material, at);

/* ---- the hands: a sleeve to the wrist, the hand closed about what it holds (at 0, 0, 0), the thumb on this side ---- */
function hand(side, look, elbow, { tilt = 0 } = {}) {
  const g = new THREE.Group(), skin = soft(look.skin), to = V(elbow).applyAxisAngle(new THREE.Vector3(0, 0, 1), -tilt), wrist = to.clone().normalize().multiplyScalar(0.075);
  const palm = mesh(new THREE.SphereGeometry(0.043, 20, 14).scale(1.05, 1.0, 0.95), skin, [0, 0, 0.012]); g.add(palm);
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.CapsuleGeometry(0.0135, 0.034, 4, 10).rotateX(0.5), skin, [side * (0.031 - i * 0.021), 0.027 - Math.abs(i - 1.4) * 0.003, -0.02]));
  g.add(mesh(new THREE.CapsuleGeometry(0.0145, 0.036, 4, 10).rotateZ(side * 1.15), skin, [-side * 0.036, 0.004, 0.035]));
  g.add(mesh(rod([[wrist.x * 0.4, wrist.y * 0.4, wrist.z * 0.4], wrist.toArray(), [to.x * 0.5, to.y * 0.5, to.z * 0.5]], 0.028, 8), skin));
  const cuff = to.clone().normalize().multiplyScalar(look.short ? 0.24 : 0.1);
  g.add(mesh(rod([cuff.toArray(), cuff.clone().lerp(to, 0.5).toArray(), to.toArray()], 0.046, 10, 16), soft(look.sleeve)), mesh(new THREE.TorusGeometry(0.043, 0.0105, 8, 24).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), to.clone().normalize())), soft(look.cuff), cuff.toArray()));
  g.rotation.z = tilt; g.userData.hand = side; return g;
}
const at = (o, p) => { o.position.set(...p); return o; };

/* ---- the vehicles: { still: what does not move, turning: what follows the hands, parts: {name: group} } ---- */
function bike(look) {
  const still = new THREE.Group(), turning = new THREE.Group(), frame = lacquer(0x58b98a), metal = chrome(), grip = soft(0x4a3326), wicker = soft(0xd99a4e), dark = soft(0xb0742f);
  const wheel = new THREE.Group();
  // the bars turn about the stem: the group's own (0, 0, 0)
  turning.add(mesh(rod([[0, -0.3, 0.02], [0, -0.1, 0.0], [0, 0.015, -0.01]], 0.022, 8), frame), mesh(box(0.075, 0.05, 0.06, 0.02), metal, [0, 0.01, -0.005]));
  for (const k of [1, -1]) {
    turning.add(mesh(rod([[0, 0.012, -0.005], [k * 0.12, 0.035, -0.03], [k * 0.25, 0.03, 0.0], [k * 0.345, 0.0, 0.085]], 0.0125, 26), metal));
    turning.add(mesh(rod([[k * 0.292, 0.018, 0.034], [k * 0.33, 0.006, 0.07], [k * 0.366, -0.008, 0.107]], 0.0195, 8), grip));
    turning.add(mesh(rod([[k * 0.2, 0.03, -0.025], [k * 0.26, 0.02, -0.035], [k * 0.33, -0.002, 0.02]], 0.0062, 10, 8), metal));   // the brake lever
    turning.add(mesh(rod([[k * 0.2, 0.028, -0.02], [k * 0.13, -0.03, -0.09], [k * 0.02, -0.17, -0.06]], 0.0045, 14, 6), grip));   // its cable
    turning.add(at(hand(k, look, [k * 0.13, -0.24, 0.36], { tilt: -k * 0.16 }), [k * 0.328, 0.016, 0.066]));
  }
  turning.add(mesh(new THREE.SphereGeometry(0.031, 20, 10, 0, TAU, 0, Math.PI / 2), metal, [0.165, 0.048, -0.018]), mesh(new THREE.SphereGeometry(0.008, 10, 8), mat(0xe5483a, 0.4), [0.165, 0.081, -0.018]));   // the bell
  // the basket before the bars: woven rows, two rims, a map rolled up in it
  const row = (y, k, r, m) => { const g = ring(1, r, 44).rotateX(Math.PI / 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), s = Math.hypot(x, z), e = (v) => Math.sign(v) * Math.abs(v) ** 0.42; P.setXYZ(i, e(x / s) * (0.17 * k + s - 1), P.getY(i), e(z / s) * (0.125 * k + s - 1)); } g.computeVertexNormals(); return mesh(g, m, [0, y, -0.235]); };
  for (let i = 0; i < 9; i++) turning.add(row(-0.035 - i * 0.021, 1 - i * 0.018, 0.0118, i % 2 ? wicker : soft(0xc98a42)));
  turning.add(row(-0.012, 1.03, 0.017, dark), mesh(box(0.3, 0.01, 0.21, 0.004), dark, [0, -0.2, -0.235]));
  turning.add(mesh(disc(0.026, 0.27, 20).rotateY(1.25), soft(0xfff3d6), [-0.02, -0.045, -0.25]), mesh(disc(0.0275, 0.03, 20).rotateY(1.25), soft(0xd2483a), [-0.02, -0.045, -0.25]), mesh(new THREE.SphereGeometry(0.052, 18, 12), soft(0xf08a2c), [0.095, -0.05, -0.2]));
  // the front wheel under the basket, and the mudguard over it
  wheel.add(mesh(ring(0.31, 0.02, 44).rotateY(Math.PI / 2), soft(0x3a3634))); for (let i = 0; i < 8; i++) wheel.add(mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.6, 5).rotateX(i * Math.PI / 8), metal));
  turning.add(mesh(new THREE.TorusGeometry(0.345, 0.03, 8, 30, 1.9).rotateY(Math.PI / 2).scale(1.4, 1, 1), frame, [0, -0.68, -0.36], [0.35, 0, 0]));
  return { still, turning, parts: { wheel: at(wheel, [0, -0.68, -0.36]) }, inTurning: ['wheel'], at: [0, -0.262, -0.66], lean: [0.12, 0, 0], tall: [0, -0.13, -0.42] };
}

// the inside of a car, the driver on the left: shared by both, each with its own colours, wheel and dials
function car(look, sport) {
  const still = new THREE.Group(), turning = new THREE.Group(), paint = lacquer(sport ? 0xf2c300 : 0xf2a8b5), dash = soft(sport ? 0x1d2126 : 0x39424d), low = soft(sport ? 0x15181c : 0xcdbb9a), trim = sport ? mat(0xe5483a, 0.45) : mat(0xe9dcc0, 0.6), dark = mat(0x16191d, 0.6), metal = chrome();
  const C = 0.37, W = 0.86, F = faces(['speed', 'power', 'gear', 'map']);   // the car's middle, half its width inside
  // the bonnet: a low dome falling away to the front, with its two creases (the sports car: the mudguards stand up on either side)
  still.add(mesh(sheet((u, v) => { const s = u * 2 - 1, a = Math.abs(s), y = -0.375 - 0.1 * v * v - 0.05 * a ** 4 + (sport ? 0.1 * Math.exp(-(((a - 0.8) / 0.16) ** 2)) * Math.sin(Math.PI * Math.min(1, v * 1.15 + 0.12)) - 0.035 : 0.014 * Math.exp(-(((a - 0.55) / 0.05) ** 2)) + 0.02 * (1 - s * s)); return [C + s * 0.92 * (1 - 0.1 * v * v), y, -1.0 - v * (sport ? 1.55 : 1.25)]; }, 56, 18), paint));
  if (sport) for (const k of [-1, 1]) still.add(mesh(box(0.16, 0.012, 0.3, 0.006), dark, [C + k * 0.3, -0.404, -1.55], [-0.04, 0, 0]));   // the vents
  for (const x of [-0.12, 0.5]) still.add(mesh(rod([[x + 0.34, -0.335, -1.02], [x, -0.322, -1.05], [x - 0.12, -0.33, -1.03]], 0.0065, 10, 6), dark));   // the wipers at rest
  // the dashboard: its top, a hood over the dials, the face with its vents, the screen between the seats
  still.add(mesh(sheet((u, v) => { const x = C + (u * 2 - 1) * W, hood = (sport ? 0.1 : 0.08) * Math.exp(-((x / 0.22) ** 4)) * Math.min(1, v * 1.7); return [x, -0.265 - 0.012 * (1 - v) + hood * 1 - 0.09 * Math.max(0, v - 0.86) / 0.14 * (hood > 0.02 ? 0.35 : 1), -1.02 + v * 0.4]; }, 90, 16), dash));
  still.add(mesh(box(W * 2, 0.34, 0.1, 0.04), dash, [C, -0.49, -0.69]), mesh(box(W * 2, 0.022, 0.03, 0.01), trim, [C, -0.405, -0.635]), mesh(box(W * 2, 0.3, 0.14, 0.05), low, [C, -0.66, -0.66]), mesh(box(W * 2, 0.9, 0.05, 0.02), dash, [C, -1.1, -0.72]), mesh(box(W * 2, 0.05, 1.2, 0.02), dark, [C, -1.3, -0.1]));
  still.add(mesh(box(0.4, 0.16, 0.05, 0.03), dark, [0, -0.29, -0.7]));
  for (const [x, w] of [[-0.36, 0.13], [0.3, 0.09], [0.78, 0.13]]) { still.add(mesh(box(w, 0.055, 0.02, 0.012), dark, [x, -0.352, -0.634])); for (let i = -1; i < 2; i++) still.add(mesh(box(w - 0.02, 0.005, 0.012, 0.002), mat(0x59626b, 0.6), [x, -0.352 + i * 0.015, -0.622])); }
  still.add(mesh(box(0.3, 0.17, 0.022, 0.014), dark, [0.5, -0.25, -0.67], [-0.1, -0.22, 0]), F.flat('map', 0.276, 0.146, [0.4975, -0.249, -0.6585], [-0.1, -0.22, 0]));
  const Z = -0.668, dials = sport ? [[0, 'speed', 0.074], [0.125, 'power', 0.044], [-0.125, 'gear', 0.044]] : [[-0.085, 'speed', 0.066], [0.085, 'power', 0.066]];
  for (const [x, name, R] of dials) still.add(F.round(name, R, [x, -0.262, Z + (name === 'speed' ? 0.003 : 0)]), bezel(R, [x, -0.262, Z], sport ? trim : metal));
  // the pillars, the roof, the mirror, the doors: seen when looking round, and at the edge of a wide picture
  const lining = soft(sport ? 0x23272c : 0xd9d2c4), pillar = (x0, x1) => mesh(rod([[x0, -0.3, -0.95], [(x0 + x1) / 2, 0.05, -0.76], [x1, 0.42, -0.46]], 0.034, 14, 10), dash);
  still.add(pillar(C - W - 0.12, C - W + 0.05), pillar(C + W + 0.12, C + W - 0.05), mesh(box(W * 2, 0.05, 1.7, 0.02), lining, [C, 0.44, 0.34]));
  still.add(mesh(box(0.23, 0.066, 0.03, 0.025), dark, [0.275, 0.19, -0.66], [0.12, -0.3, 0]), mesh(box(0.21, 0.05, 0.01, 0.02), mat(0xbfd6e4, 0.05, 0.9), [0.2715, 0.1885, -0.6455], [0.12, -0.3, 0]), mesh(rod([[0.285, 0.215, -0.67], [0.3, 0.32, -0.66], [0.31, 0.42, -0.6]], 0.01, 6, 8), dark));
  for (const k of [-1, 1]) { const x = C + k * (W + 0.05); still.add(mesh(box(0.1, 1.05, 1.9, 0.04), low, [x, -0.82, 0.18]), mesh(box(0.12, 0.035, 1.9, 0.016), dash, [x, -0.295, 0.18]), mesh(box(0.07, 0.75, 0.12, 0.03), lining, [x, 0.08, 0.35])); }
  // the wheel: a leather rim, spokes, the pad; the sports car's is flat below, with a mark at the top
  const rim = soft(sport ? 0x202327 : 0x4a3a2f), r = 0.182, at2 = (a, k = 1) => { const y = Math.cos(a) * r * k; return [Math.sin(a) * r * k, sport ? Math.max(y, -0.135) : y, 0]; };
  turning.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 28 }, (_, i) => V(at2(i / 28 * TAU))), true), 84, 0.0165, 12, true), rim));
  for (const a of sport ? [Math.PI / 2, -Math.PI / 2, Math.PI] : [Math.PI / 2 + 0.12, -Math.PI / 2 - 0.12, Math.PI]) { const e = at2(a, 0.98); turning.add(mesh(rod([[0, 0, 0.004], [e[0] * 0.5, e[1] * 0.5, -0.004], e], 0.0135, 8, 8), sport ? mat(0x4b545c, 0.35, 0.7) : metal)); }
  turning.add(mesh(disc(0.056, 0.03, 32), dark, [0, 0, 0.004]), mesh(ring(0.03, 0.004, 28), metal, [0, 0, 0.021]));
  if (sport) turning.add(mesh(box(0.024, 0.036, 0.036, 0.006), trim, [0, r, 0]));
  for (const k of [1, -1]) turning.add(at(hand(k, look, [k * 0.13, -0.26, 0.3], { tilt: -k * 0.75 }), at2(k * 0.98)));
  const parts = Object.fromEntries(dials.filter((d) => d[1] !== 'gear').map(([x, name, R]) => [name, at(needle(R, 0xffffff), [x, -0.262, Z + 0.007])]));
  return { still, turning, parts, textures: [F.texture], at: [0, sport ? -0.312 : -0.318, -0.53], lean: [-0.42, 0, 0], tall: [0, -0.035, -0.03], turns: 1.05 };
}

// the ball of the artificial horizon: blue above, earth below, a white line between
const horizonBall = (r) => { const g = new THREE.Group(); g.add(mesh(new THREE.SphereGeometry(r, 32, 16, 0, TAU, 0, Math.PI / 2), lit(0x2f8fdc)), mesh(new THREE.SphereGeometry(r, 32, 16, 0, TAU, Math.PI / 2, Math.PI / 2), lit(0x9a6236)), mesh(new THREE.CylinderGeometry(r * 1.004, r * 1.004, r * 0.05, 32, 1, true), lit(0xf4f7f9))); for (const a of [0.3, -0.3]) g.add(mesh(new THREE.TorusGeometry(Math.cos(a) * r * 1.002, r * 0.014, 6, 12, 0.7).rotateX(Math.PI / 2).rotateY(-Math.PI / 2 + 0.35), lit(0xf4f7f9), [0, Math.sin(a) * r, 0])); return g; };
const wings = (r, at) => { const g = new THREE.Group(); for (const k of [-1, 1]) g.add(mesh(box(r * 0.5, r * 0.07, 0.004, 0.002), lit(0xffc93a), [k * r * 0.5, 0, 0])); g.add(mesh(disc(r * 0.06, 0.004, 12), lit(0xffc93a))); g.position.set(...at); return g; };

// the slow plane: a yellow nose (it has no propeller), a cream panel with four round dials, the yoke, the wing overhead
function slowplane(look) {
  const still = new THREE.Group(), turning = new THREE.Group(), yellow = lacquer(0xf4c430), blue = lacquer(0x2d5ea8), white = lacquer(0xfbfaf4), panel = mat(0x54402f, 0.45, 0, 0.5), hood = soft(0x2b2f33), metal = chrome(), dark = mat(0x16191d, 0.6), F = faces(['speed', 'height', 'compass']);
  still.add(mesh(sheet((u, v) => { const a = (u - 0.5) * Math.PI * 1.1, r = 0.56 * (1 - 0.62 * v ** 2.2); return [Math.sin(a) * r * 1.15, -0.9 + Math.cos(a) * r * 0.92 - 0.02 * v, -0.95 - v * 1.35]; }, 40, 20), yellow));
  still.add(mesh(sheet((u, v) => { const a = (u - 0.5) * 0.36, r = 0.565 * (1 - 0.62 * v ** 2.2); return [Math.sin(a) * r * 1.15, -0.9 + Math.cos(a) * r * 0.92 - 0.02 * v, -0.95 - v * 1.35]; }, 8, 20), blue), mesh(new THREE.SphereGeometry(0.075, 20, 14), metal, [0, -0.72, -2.32]));
  // the panel under its hood
  still.add(mesh(sheet((u, v) => { const x = (u * 2 - 1) * 0.72; return [x, -0.262 - 0.13 * (x / 0.72) ** 4 - 0.2 * (1 - v) ** 1.3, -0.98 + v * 0.36]; }, 48, 6), hood), mesh(rod(Array.from({ length: 13 }, (_, i) => { const s = i / 6 - 1; return [s * 0.72, -0.266 - 0.13 * s ** 4, -0.625]; }), 0.014, 60, 8), hood));
  still.add(mesh(box(1.4, 0.5, 0.05, 0.03), panel, [0, -0.54, -0.69]), mesh(box(1.6, 1.0, 0.05, 0.03), hood, [0, -1.2, -0.75]), mesh(box(1.6, 0.05, 2.1, 0.02), hood, [0, -1.45, 0.25]));
  const Z = -0.662, R = 0.066, spots = { speed: [-0.345, -0.375], horizon: [-0.083, -0.352], height: [0.083, -0.352], compass: [0.345, -0.375] };
  for (const [name, [x, y]] of Object.entries(spots)) { if (name !== 'horizon') { if (name !== 'compass') still.add(F.round(name, R, [x, y, Z + 0.002])); } else still.add(wings(R, [x, y, Z + 0.034])); still.add(bezel(R, [x, y, Z + 0.006], metal)); }
  still.add(mesh(disc(0.012, 0.012, 16), mat(0xe5483a, 0.4), [0.215, -0.33, Z]), mesh(disc(0.012, 0.012, 16), mat(0x7cc04a, 0.4), [-0.215, -0.33, Z]));
  for (let i = 0; i < 5; i++) still.add(mesh(box(0.014, 0.03, 0.02, 0.005), metal, [-0.08 + i * 0.04, -0.455, Z + 0.01], [0.4, 0, 0]));
  // the frame of the windscreen, and the high wing over it
  for (const k of [-1, 1]) still.add(mesh(rod([[k * 0.74, -0.38, -0.98], [k * 0.66, 0.0, -0.9], [k * 0.5, 0.42, -0.72]], 0.019, 14, 8), white), mesh(rod([[k * 0.86, -0.75, -0.35], [k * 1.8, -0.1, -0.4], [k * 3.1, 0.62, -0.45]], 0.028, 8, 8), white), mesh(box(0.05, 1.05, 1.95, 0.02), soft(0xd9cdb2), [k * 0.74, -0.93, 0.27]), mesh(rod([[k * 0.735, -0.4, -0.7], [k * 0.735, -0.4, 0.2], [k * 0.735, -0.4, 1.2]], 0.028, 8, 10), hood), mesh(box(0.2, 0.05, 0.03, 0.012), dark, [k * 0.7, -0.62, -0.1]));
  still.add(mesh(box(9, 0.12, 1.15, 0.05), white, [0, 0.58, -0.15]), mesh(box(1.1, 0.03, 0.05, 0.012), white, [0, 0.42, -0.72]));
  // the yoke: a half wheel with two horns
  turning.add(mesh(rod([[0.17, 0.09, 0], [0.178, 0.0, 0], [0.12, -0.05, 0], [0, -0.055, 0], [-0.12, -0.05, 0], [-0.178, 0.0, 0], [-0.17, 0.09, 0]], 0.0165, 60), dark), mesh(box(0.1, 0.06, 0.03, 0.014), dark, [0, -0.05, 0]), mesh(disc(0.018, 0.3, 16), metal, [0, -0.05, -0.16]));
  for (const k of [1, -1]) turning.add(at(hand(k, look, [k * 0.12, -0.27, 0.3], { tilt: -k * 1.25 }), [k * 0.175, 0.045, 0]));
  const card = new THREE.Group(); card.add(F.round('compass', R, [0, 0, 0]));
  return { still, turning, textures: [F.texture], at: [0, -0.4, -0.5], lean: [-0.1, 0, 0], tall: [0, 0.0, -0.12], turns: 0.6, pull: 0.05,
    parts: { speed: at(needle(R, 0xffffff), [...spots.speed, Z + 0.006]), height: at(needle(R, 0xffffff), [...spots.height, Z + 0.006]), horizon: at(horizonBall(R * 0.97), [...spots.horizon, Z - 0.03]), compass: at(card, [...spots.compass, Z + 0.002]) }, fixed: mesh(box(0.008, 0.03, 0.004, 0.002), lit(0xffc93a), [spots.compass[0], spots.compass[1] + R * 0.8, Z + 0.01]) };
}

// the jet: a long white nose, two wide screens under a dark hood, the stick at the right hand and the power at the left
function plane(look) {
  const still = new THREE.Group(), turning = new THREE.Group(), white = lacquer(0xf6f7f9), blue = lacquer(0x2266c4), hood = soft(0x23282e), panel = mat(0x39424d, 0.6), dark = mat(0x0c1116, 0.35, 0, 1), metal = chrome(), orange = mat(0xf07a2a, 0.4), F = faces(['speed', 'height', 'compass', 'map'], '#0a1a26');
  still.add(mesh(sheet((u, v) => { const a = (u - 0.5) * Math.PI * 1.1, r = 0.66 * (1 - 0.8 * v ** 2); return [Math.sin(a) * r, -1.0 + Math.cos(a) * r - 0.06 * v, -0.95 - v * 2.3]; }, 40, 20), white), mesh(sheet((u, v) => { const a = (u - 0.5) * 0.5, r = 0.665 * (1 - 0.8 * v ** 2); return [Math.sin(a) * r, -1.0 + Math.cos(a) * r - 0.06 * v, -0.95 - v * 2.3]; }, 8, 20), blue));
  still.add(mesh(sheet((u, v) => { const x = (u * 2 - 1) * 0.8; return [x, -0.25 - 0.2 * Math.abs(x / 0.8) ** 3 - 0.2 * (1 - v) ** 1.3, -1.0 + v * 0.4]; }, 48, 6), hood), mesh(rod(Array.from({ length: 13 }, (_, i) => { const s = i / 6 - 1; return [s * 0.8, -0.255 - 0.2 * Math.abs(s) ** 3, -0.605]; }), 0.018, 60, 8), hood), mesh(box(1.5, 1.6, 0.05, 0.03), panel, [0, -1.1, -0.68]), mesh(box(1.5, 0.05, 1.2, 0.02), hood, [0, -1.5, -0.2]));
  // the two screens: the horizon between speed and height; the map with the compass beside it
  const Z = -0.65, R = 0.07; for (const k of [-1, 1]) still.add(mesh(box(0.37, 0.19, 0.03, 0.014), dark, [k * 0.2, -0.385, Z - 0.012]), mesh(box(0.38, 0.2, 0.02, 0.016), metal, [k * 0.2, -0.385, Z - 0.02]));
  still.add(wings(R * 0.95, [-0.2, -0.385, Z + 0.034]), mesh(ring(R * 0.98, 0.004), lit(0x25d0f0), [-0.2, -0.385, Z + 0.004]), F.round('speed', 0.043, [-0.335, -0.385, Z + 0.004]), F.round('height', 0.043, [-0.067, -0.385, Z + 0.004]), F.flat('map', 0.16, 0.16, [0.112, -0.385, Z + 0.004]));
  for (let i = 0; i < 6; i++) still.add(mesh(box(0.022, 0.012, 0.01, 0.003), i % 3 ? lit(0x25d0f0) : lit(0xffb03a), [-0.075 + i * 0.03, -0.505, Z + 0.02]));
  // the frame of the glass overhead: one bow before the pilot, one behind, the sills
  const bow = (z, w, h) => mesh(rod(Array.from({ length: 15 }, (_, i) => { const a = (i / 14 - 0.5) * Math.PI; return [Math.sin(a) * w, -0.36 + Math.cos(a) * h, z + 0.18 * (1 - Math.cos(a))]; }), 0.022, 50, 8), white);
  still.add(bow(-0.86, 0.68, 0.98), bow(0.5, 0.74, 1.0)); for (const k of [-1, 1]) still.add(mesh(box(0.14, 0.09, 1.9, 0.03), hood, [k * 0.72, -0.38, 0.05]), mesh(box(0.1, 0.5, 1.9, 0.04), panel, [k * 0.74, -0.66, 0.05]));
  // the stick and the power lever, one in each hand
  turning.add(mesh(rod([[0, -0.2, 0.0], [0, -0.08, 0.0], [0, 0.07, -0.012]], 0.0195, 10), dark), mesh(new THREE.SphereGeometry(0.012, 12, 10), orange, [0, 0.092, -0.006]), at(hand(1, look, [0.12, -0.24, 0.28], { tilt: -1.3 }), [0, 0.022, 0]));
  const lever = new THREE.Group(); lever.add(mesh(rod([[0, -0.2, 0.02], [0, -0.06, 0], [0, 0.0, 0]], 0.012, 8), metal), mesh(box(0.1, 0.034, 0.045, 0.016), orange), at(hand(-1, look, [-0.1, -0.22, 0.3], { tilt: 0.1 }), [0, 0.02, 0]));
  const card = new THREE.Group(); card.add(F.round('compass', 0.078, [0, 0, 0]));
  return { still, turning, textures: [F.texture], at: [0.31, -0.42, -0.5], lean: [-0.25, 0, 0], tall: [0, 0.0, -0.36], tilt: 0.28, pull: 0.12,
    parts: { speed: at(needle(0.043, 0xffffff), [-0.335, -0.385, Z + 0.006]), height: at(needle(0.043, 0xffffff), [-0.067, -0.385, Z + 0.006]), horizon: at(horizonBall(R * 0.96), [-0.2, -0.385, Z - 0.03]), compass: at(card, [0.29, -0.385, Z + 0.004]), lever: at(lever, [-0.31, -0.4, -0.5]) }, fixed: mesh(box(0.008, 0.026, 0.004, 0.002), lit(0xffc93a), [0.29, -0.385 + 0.07, Z + 0.01]) };
}

const BUILD = { bike, car: (l) => car(l, false), supercar: (l) => car(l, true), slowplane, plane };
export const hasCockpit = (mode) => !!BUILD[mode];

/** The colours of the hands and sleeves of a character in the outfit being worn. */
export function handsOf(character, outfit) {
  const look = LOOKS[character] || LOOKS.explorer, p = { ...look.palette, ...outfitColors(outfit, look.palette) }, fur = p.fur !== undefined;
  const dim = (c, k) => mixHex(c, 0x000000, k);   // close to the eye in full sun, pale cloth would glare
  return { skin: dim(p.skin ?? p.fur, 0.1), sleeve: dim(fur ? p.fur : p.shirt, fur ? 0.05 : 0.2), cuff: dim(fur ? p.furDark : p.vest, 0.1), short: character === 'boy' };
}

export class Cockpit {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.name = 'cockpit'; this.group.rotation.order = 'YXZ'; this.group.visible = false; scene.add(this.group);
    this.made = new Map(); this.rig = null; this.steer = 0; this.look = null; this.key = ''; this.lines = {};
  }

  /** Whose hands: a change of the character or the outfit takes the made ones down (they come back on their next use). */
  dress(character, outfit) {
    const key = `${character}|${outfit}`; if (key === this.key) return; this.key = key; this.look = handsOf(character, outfit);
    for (const r of this.made.values()) { this.group.remove(r.group); r.group.traverse((o) => o.isMesh && o.geometry.dispose()); r.textures.forEach((t) => t.dispose()); } this.made.clear(); this.rig = null;
  }

  _make(mode) {
    const d = BUILD[mode](this.look), group = new THREE.Group(), textures = d.textures || [], first = (o) => {
      o.traverse((m) => { if (!m.isMesh) return; m.renderOrder = -20; m.castShadow = m.receiveShadow = false; m.frustumCulled = false; m.onBeforeRender = (r) => r.getContext().depthRange(0, DEEP); m.onAfterRender = (r) => r.getContext().depthRange(0, 1); });
      return o;
    };
    const one = (o) => { const p = o.position.clone(), g = new THREE.Group(); o.position.set(0, 0, 0); g.add(...merged(o).children); g.position.copy(p); g.rotation.copy(o.rotation); return g; };
    const hands = d.turns ? d.turning.children.filter((o) => o.userData.hand) : []; for (const h of hands) d.turning.remove(h);   // on a wheel the hands go round with it, the arms do not
    if (d.fixed) d.still.add(d.fixed);
    const turning = one(d.turning), hold = new THREE.Group(), parts = {}; turning.rotation.order = 'YXZ'; hold.position.set(...d.at); hold.rotation.set(...d.lean); for (const h of hands) { const m = one(h); m.userData.tilt = h.rotation.z; turning.add(m); } hold.add(turning);   // hold: how the wheel stands; within it, it turns
    if (d.still.children.length) group.add(one(d.still)); group.add(hold);
    for (const [k, o] of Object.entries(d.parts)) { parts[k] = one(o); (d.inTurning?.includes(k) ? turning : group).add(parts[k]); }
    group.visible = false; this.group.add(first(group));
    const r = { mode, group, turning, hold, parts, textures, d, hands: turning.children.filter((o) => o.userData.tilt !== undefined) }; this.made.set(mode, r); return r;
  }

  /** The way the hands turn the vehicle (-1 left .. 1 right), its speed and power (0..1), its height, slope, bank, heading. */
  update(mode, eye, seat, { steer = 0, speed = 0, climb = 0, height = 0, bank = 0, heading = 0, phase = 0, aspect = 1.6, lift = 0 }, dt, reduced = false) {
    if (!BUILD[mode]) return this.hide();
    const r = this.made.get(mode) || this._make(mode), d = r.d; if (this.rig !== r) { if (this.rig) this.rig.group.visible = false; this.rig = r; r.group.visible = true; this.steer = 0; }
    this.group.visible = true; this.group.position.set(...eye); this.group.scale.setScalar(SCALE); this.group.rotation.set(seat.pitch, -seat.yaw, seat.roll);
    // a phone held upright sees less to the sides and more below: the whole stands a little farther off and lower
    const tall = clamp((1.15 - aspect) / 0.55, 0, 1), jog = mode === 'bike' && !reduced ? Math.sin(phase * 2) * 0.0035 * Math.min(1, speed * 3) : 0; r.group.position.set(d.tall[0] * tall, d.tall[1] * tall + jog, d.tall[2] * tall);
    this.steer += (steer - this.steer) * (1 - Math.exp(-9 * dt)); const s = this.steer, T = r.turning;
    if (mode === 'bike') T.rotation.y = -s * 0.42; else if (mode === 'plane') T.rotation.set(-lift * 0.16, 0, -s * d.tilt); else { T.rotation.z = -s * d.turns; for (const h of r.hands) h.rotation.z = h.userData.tilt + s * d.turns * 0.85; }
    if (d.pull) T.position.z = lift * d.pull * (mode === 'plane' ? 0.1 : 1);   // up: the yoke comes toward the pilot
    const P = r.parts, dial = (k) => (135 - 270 * clamp(k, 0, 1)) * Math.PI / 180;
    if (P.speed) P.speed.rotation.z = dial(speed);
    if (P.power) P.power.rotation.z = dial(0.12 + 0.75 * Math.abs(((speed * 3.2) % 1) * 0.6 + speed * 0.3));
    if (P.height) P.height.rotation.z = -height / 1000 * TAU;
    if (P.horizon) { P.horizon.rotation.order = 'ZXY'; P.horizon.rotation.set(clamp(climb, -0.6, 0.6), 0, -bank); }
    if (P.compass) P.compass.rotation.z = heading;
    if (P.lever) P.lever.rotation.x = 0.25 - speed * 0.5;
    if (P.wheel) P.wheel.rotation.x = -phase * 1.25;
  }

  hide() { this.group.visible = false; }
}
