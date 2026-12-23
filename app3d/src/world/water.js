import * as THREE from 'three';
import { clouded } from '../render/air.js';
import { WATERY, REACH, INLAND, wateryHead, wateryUniforms } from '../render/watery.js';
import { BOUNDS, CX, CY, M_LON, M_LAT, VEX, toRender, project } from '../frame.js';

export { REACH, INLAND };
// How far the shore is, over the whole county: the picture runs from INLAND m inside the land (0) to REACH m out (255), so
// that the shore itself lies where the land dips under the water, between two of its dots.
export function shoreMap(field, lakeLevels) {
  const { w, h, cell, data } = field, deep = new Float32Array(w * h), d = new Float32Array(w * h);
  for (let i = 0; i < deep.length; i++) deep[i] = -data[i];   // m of water over the ground, below 0 on land
  for (const { feature, level } of lakeLevels) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of feature.points) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    for (let j = Math.max(0, Math.floor(y0 / cell)); j <= Math.min(h - 1, Math.ceil(y1 / cell)); j++) for (let i = Math.max(0, Math.floor(x0 / cell)); i <= Math.min(w - 1, Math.ceil(x1 / cell)); i++) { const n = j * w + i; if (level - data[n] > 0.05) deep[n] = Math.max(deep[n], level - data[n]); }
  }
  // where a wet dot has a dry one beside it, the shore is where the ground crosses the level; from there on, plain distance
  for (let j = 0, n = 0; j < h; j++) for (let i = 0; i < w; i++, n++) {
    const a = deep[n]; let best = 1e9; const see = (b) => { if ((b > 0) !== (a > 0)) best = Math.min(best, cell * Math.abs(a) / Math.max(1e-3, Math.abs(a) + Math.abs(b))); };
    if (i > 0) see(deep[n - 1]); if (i < w - 1) see(deep[n + 1]); if (j > 0) see(deep[n - w]); if (j < h - 1) see(deep[n + w]);
    d[n] = a > 0 ? best : best < 1e9 ? -best : -INLAND;
  }
  // twice over the map: from the top left with the dots before, then from the bottom right with those after
  const C = cell, D = cell * 1.4142, from = (n, m, step) => { d[n] = Math.min(d[n], Math.max(0, d[m]) + step); };
  for (let j = 0, n = 0; j < h; j++) for (let i = 0; i < w; i++, n++) {
    if (d[n] <= 0) continue;
    if (i > 0) from(n, n - 1, C);
    if (j > 0) { from(n, n - w, C); if (i > 0) from(n, n - w - 1, D); if (i < w - 1) from(n, n - w + 1, D); }
  }
  const out = new Uint8Array(w * h), k = 255 / (REACH + INLAND);
  for (let j = h - 1, n = w * h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--, n--) {
    if (d[n] > 0) {
      if (i < w - 1) from(n, n + 1, C);
      if (j < h - 1) { from(n, n + w, C); if (i < w - 1) from(n, n + w + 1, D); if (i > 0) from(n, n + w - 1, D); }
    }
    out[n] = Math.max(0, Math.min(255, (Math.max(-INLAND, d[n]) + INLAND) * k));
  }
  return out;
}

// The map the water's shader reads: red is shoreMap, green the root of the land's height over `top` (fine where it is low).
export function lieOfTheLand(field, lakeLevels) {
  const shore = shoreMap(field, lakeLevels), out = new Uint8Array(shore.length * 2); let top = 1;
  for (const v of field.data) if (v > top) top = v;
  for (let i = 0; i < shore.length; i++) { out[i * 2] = shore[i]; out[i * 2 + 1] = Math.round(Math.sqrt(Math.max(0, field.data[i]) / top) * 255); }
  return { data: out, top: top * VEX };
}

const HEAD = `uniform vec3 uSea, uShallow; float wFoam, wClear; vec3 wN;
`;
const COLOR = `
  wateryAt();
  bool calm = abs(wAt.y) > .02;   // a lake, not the sea: no swells and no surf, and it is soon deep
  float at = shoreOff(); if (at < -2.6) { gl_FragColor = vec4(0.0); return; }   // over land there is none
  float off = max(0.0, at), big = texture2D(uAirNoise, wAt.xz / 700.0 + uFlow * .002).r, near = smoothstep(150.0, 20.0, off);
  vec2 slope = (ripple(vec2(.016, .009), 37.0).xy + textureGrad(uWaves, wAt.zx / 61.0 - vec2(.011, -.008) * uFlow, wDx.yx / 61.0, wDy.yx / 61.0).yx - 1.0) * .30 + (ripple(vec2(-.003, .0035), 390.0).xy - 0.5) * .30;
  float deep = calm ? smoothstep(4.0, 130.0, off + (big - 0.5) * 40.0 * smoothstep(0.0, 50.0, off)) * .8 : smoothstep(8.0, 290.0, off + (big - 0.5) * 170.0 * smoothstep(0.0, 120.0, off));
  float swell = 0.0; wFoam = 0.0;
  if (off < 150.0 && !calm) {
  // swells that rise and break as they come in, then run up the sand; the foam is a fine net, torn by a coarser noise
  float torn = textureGrad(uAirNoise, wAt.xz / 130.0 + uFlow * vec2(.003, -.002), wDx / 130.0, wDy / 130.0).g, part = textureGrad(uAirNoise, wAt.xz / 330.0 - uFlow * .003, wDx / 330.0, wDy / 330.0).r;
  float beat = off / 34.0 + uFlow * .085 + big * 3.4 + torn * 0.35, crest = fract(beat); swell = near * smoothstep(0.50, 0.92, crest) * smoothstep(1.0, 0.94, crest) * smoothstep(0.36, 0.6, part);
  if (swell > 0.0 || part > 0.36 || off < 12.0) {
  float lace = ripple(vec2(.006, .004), 13.0).a * 0.6 + textureGrad(uWaves, wAt.zx / 23.0 + vec2(.003, .005) * uFlow, wDx.yx / 23.0, wDy.yx / 23.0).a * 0.55, wash = 2.0 + 5.0 * (0.5 + 0.5 * sin(uFlow * .55 + big * 24.0));
  float froth = smoothstep(0.62, 0.30, abs(torn - 0.5) * 2.4) * (0.35 + lace);
  wFoam = swell * smoothstep(0.45, 1.0, froth + swell * 0.5) * smoothstep(105.0, 45.0, off) * 0.9 + near * smoothstep(0.92, 0.70, crest) * smoothstep(0.30, 0.70, crest) * smoothstep(0.36, 0.6, part) * lace * 0.30;
  wFoam = max(wFoam, smoothstep(wash + 4.0, wash - 0.5, off) * smoothstep(0.25, 0.95, froth + 0.5 * smoothstep(wash - 2.5, wash, off)) * 0.85);
  wFoam = min(wFoam, 1.0) / (1.0 + wFar / 4200.0);
  } }
  slope *= (0.55 + 0.45 * smoothstep(0.0, 60.0, off)) * (calm ? .7 : 1.0); wN = normalize(vec3(slope.x, 1.0, slope.y));
  diffuseColor.rgb = mix(uShallow, uSea, deep) * (1.0 + 0.35 * swell);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.96, 0.97), wFoam * 0.9);
  wClear = (1.0 - smoothstep(-6.0, calm ? 13.0 : 72.0, off)) * (1.0 - wFoam * 0.92); wClear = mix(1.0, wClear, smoothstep(-2.6, -0.2, at));   // how much of the bed shows, and all of it where the land is no higher than the sea`;

// Sea plane at Y = 0 plus flat lake meshes. lakeLevels = [{feature, level}] from carveWater. The bed shows through at the
// shore, the colour follows the depth, ripples of three sizes run across each other and the swells break on the beach.
export function createWater(scene, lakeLevels = [], field = null) {
  const lie = field ? lieOfTheLand(field, lakeLevels) : { data: new Uint8Array([255, 0]), top: 1 }, map = new THREE.DataTexture(lie.data, field ? field.w : 1, field ? field.h : 1, THREE.RGFormat);
  map.magFilter = map.minFilter = THREE.LinearFilter; map.unpackAlignment = 1; map.needsUpdate = true;
  const span = field ? [field.w * field.cell, field.h * field.cell] : [1, 1], half = field ? field.cell / 2 : 0;
  WATERY.uLie.value = map; WATERY.uLieMap.value.set((CX + half) / span[0], (CY + half) / span[1], 1 / span[0], 1 / span[1]); WATERY.uLieTop.value = lie.top;
  const uniforms = { uSea: { value: new THREE.Color(0x0f4766) }, uShallow: { value: new THREE.Color(0x4a9a98) } };
  const mat = clouded(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    // laid over the bed; what stays in the picture's alpha is how little of the water there is (render/post.js finds it by that)
    transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }));
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms); wateryUniforms(sh);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', wateryHead() + HEAD + 'void main() {').replace('#include <map_fragment>', COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness + 0.16 * clamp(wFar / 3000.0, 0.0, 1.0), 0.8, wFoam);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);')
      .replace('#include <opaque_fragment>', `outgoingLight = waterLight(totalDiffuse * (1.0 - wClear), min(reflectedLight.directSpecular, vec3(2.2)), wN, wFoam, vec4(0.0)) * smoothstep(-2.6, -0.2, at);
  wF *= smoothstep(-2.6, -0.2, at); diffuseColor.a = 1.0 - wClear * (1.0 - wF); outgoingLight /= max(diffuseColor.a, 0.02);
#include <opaque_fragment>`);
  };
  const meshes = [];

  const [x0, y0] = project([BOUNDS[0], BOUNDS[3]]), [x1, y1] = project([BOUNDS[2], BOUNDS[1]]);
  const margin = 30000, W = x1 - x0 + 2 * margin, H = y1 - y0 + 2 * margin;
  const seaGeo = new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(seaGeo, mat);
  sea.position.set((x0 + x1) / 2 - CX, 0, (y0 + y1) / 2 - CY); sea.receiveShadow = true; sea.renderOrder = -2;
  scene.add(sea); meshes.push(sea);

  for (const { feature, level } of lakeLevels) {
    let r = feature.points.map((p) => toRender(p[0], p[1]));
    if (r.length > 3 && Math.hypot(r[0][0] - r.at(-1)[0], r[0][1] - r.at(-1)[1]) < 0.5) r.pop();
    if (r.length < 3) continue;
    const shape = new THREE.Shape(r.map((p) => new THREE.Vector2(p[0], -p[1])));
    for (const hole of feature.holes || []) {
      const hr = hole.map((p) => toRender(p[0], p[1]));
      if (hr.length > 3 && Math.hypot(hr[0][0] - hr.at(-1)[0], hr[0][1] - hr.at(-1)[1]) < 0.5) hr.pop();
      if (hr.length >= 3) shape.holes.push(new THREE.Path(hr.map((p) => new THREE.Vector2(p[0], -p[1]))));
    }
    const g = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.y = level * VEX - 0.2; m.receiveShadow = true; m.renderOrder = -1;
    scene.add(m); meshes.push(m);
  }

  return {
    meshes, material: mat, uniforms,
    update(t) { WATERY.uFlow.value = t; },
    dispose() {
      for (const m of meshes) { scene.remove(m); m.geometry.dispose(); }
      mat.dispose(); map.dispose();
    },
  };
}
