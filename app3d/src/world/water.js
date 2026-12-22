import * as THREE from 'three';
import { clouded, airUniforms } from '../render/air.js';
import { BOUNDS, CX, CY, M_LON, M_LAT, VEX, toRender, project } from '../frame.js';

const lerp = (a, b, t) => a + (b - a) * t;

export function noiseCanvas(size, scale, seed) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size);
  const n = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453; return s - Math.floor(s); };
  const val = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, m = size / scale, w = (v) => ((v % m) + m) % m;
    const a = n(w(xi), w(yi)), b = n(w(xi + 1), w(yi)), c2 = n(w(xi), w(yi + 1)), d = n(w(xi + 1), w(yi + 1)), u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return lerp(lerp(a, b, u), lerp(c2, d, u), v);
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0, amp = 0.5, f = 1 / scale;
    for (let o = 0; o < 4; o++) { v += val(x * f, y * f) * amp; amp *= 0.5; f *= 2; }
    const k = (y * size + x) * 4, b = Math.round(v * 255);
    img.data[k] = img.data[k + 1] = img.data[k + 2] = b; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// height noise -> tangent-space normal map
export function normalMapFromHeight(canvas) {
  const size = canvas.width, g = canvas.getContext('2d'), d = g.getImageData(0, 0, size, size), o = g.createImageData(size, size);
  const h = (a, b) => d.data[(((b + size) % size) * size + ((a + size) % size)) * 4];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const nx = (h(x - 1, y) - h(x + 1, y)) / 255 * 2, ny = (h(x, y - 1) - h(x, y + 1)) / 255 * 2, k = (y * size + x) * 4;
    o.data[k] = 128 + nx * 127; o.data[k + 1] = 128 + ny * 127; o.data[k + 2] = 255; o.data[k + 3] = 255;
  }
  g.putImageData(o, 0, 0);
  return canvas;
}

export const REACH = 420, INLAND = 25;   // m from the shore at which the water has its deep colour, and how far the map goes on over land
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

const FS = `#ifndef AIR_CLOUDS
uniform sampler2D uAirNoise;   // else render/air.js declares it
#endif
uniform sampler2D uWaves, uDepth; uniform vec4 uDepthMap; uniform float uFlow; uniform vec3 uSea, uShallow;
float wFoam; vec3 wAt;
vec3 waves() {   // the water's normal in the world, calmer far off where the ripples are finer than a pixel
  vec2 p = wAt.xz; vec2 a = texture2D(uWaves, p / 46.0 + vec2(uFlow * .012, uFlow * .007)).xy + texture2D(uWaves, p.yx / 71.0 - vec2(uFlow * .009, -uFlow * .006)).xy - 1.0;
  vec2 b = texture2D(uWaves, p / 340.0 - vec2(uFlow * .002, uFlow * .0026)).xy * 2.0 - 1.0;
  float far = length(wAt - cameraPosition), calm = 1.0 / (1.0 + far / 1400.0);
  vec2 n = a * .34 * calm + b * .2 * (0.35 + 0.65 * calm); return normalize(vec3(n.x, 1.0, n.y));
}
`;
const COLOR = `
  wAt = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
  float off = max(0.0, texture2D(uDepth, wAt.xz * uDepthMap.zw + uDepthMap.xy).r * ${(REACH + INLAND).toFixed(1)} - ${INLAND.toFixed(1)});   // m from the shore
  float big = texture2D(uAirNoise, wAt.xz / 700.0 + uFlow * .002).r;
  diffuseColor.rgb = mix(uShallow, uSea, smoothstep(6.0, 300.0, off + (big - 0.5) * 160.0 * smoothstep(0.0, 120.0, off)));
  { // foam: a ragged lace at the shore that comes and goes, and lines that roll in
    float lace = texture2D(uAirNoise, wAt.xz / 90.0 + uFlow * vec2(.004, -.003)).b;
    float roll = fract(off / 34.0 + uFlow * .07 + big * 2.2), edge = 1.0 - smoothstep(0.0, 9.0 + 5.0 * sin(uFlow * .5 + big * 20.0), off);
    wFoam = edge * smoothstep(0.40, 0.60, lace + edge * 0.26) + smoothstep(0.84, 0.98, roll) * smoothstep(105.0, 20.0, off) * smoothstep(0.44, 0.62, lace) * 0.7;
    wFoam *= 1.0 / (1.0 + length(wAt - cameraPosition) / 5200.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.96, 0.98), min(wFoam, 1.0) * 0.85); }`;

// Sea plane at Y = 0 plus flat lake meshes. lakeLevels = [{feature, level}] from carveWater. The colour follows the depth,
// two sizes of ripples run across each other and the shore has foam.
export function createWater(scene, lakeLevels = [], field = null) {
  const normal = new THREE.CanvasTexture(normalMapFromHeight(noiseCanvas(256, 8, 9.7)));
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  const depth = field ? new THREE.DataTexture(shoreMap(field, lakeLevels), field.w, field.h, THREE.RedFormat) : new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat);
  depth.magFilter = depth.minFilter = THREE.LinearFilter; depth.unpackAlignment = 1; depth.needsUpdate = true;
  const span = field ? [field.w * field.cell, field.h * field.cell] : [1, 1], half = field ? field.cell / 2 : 0;
  const uniforms = { uWaves: { value: normal }, uDepth: { value: depth }, uDepthMap: { value: new THREE.Vector4((CX + half) / span[0], (CY + half) / span[1], 1 / span[0], 1 / span[1]) }, uFlow: { value: 0 }, uSea: { value: new THREE.Color(0x14507e) }, uShallow: { value: new THREE.Color(0x3fa7ad) } };
  const mat = clouded(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms); airUniforms(sh);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', FS + 'void main() {').replace('#include <map_fragment>', COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.8, min(wFoam, 1.0));')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(waves(), 0.0)).xyz);')
      .replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(1.5));\n#include <opaque_fragment>')   /* the sun on the ripples sparkles, it does not blind */;
  };
  const meshes = [];

  const [x0, y0] = project([BOUNDS[0], BOUNDS[3]]), [x1, y1] = project([BOUNDS[2], BOUNDS[1]]);
  const margin = 30000, W = x1 - x0 + 2 * margin, H = y1 - y0 + 2 * margin;
  const seaGeo = new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(seaGeo, mat);
  sea.position.set((x0 + x1) / 2 - CX, 0, (y0 + y1) / 2 - CY); sea.receiveShadow = true; sea.renderOrder = 0;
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
    m.position.y = level * VEX - 0.2; m.receiveShadow = true;
    scene.add(m); meshes.push(m);
  }

  return {
    meshes, material: mat, uniforms,
    update(t) { uniforms.uFlow.value = t; },
    dispose() {
      for (const m of meshes) { scene.remove(m); m.geometry.dispose(); }
      mat.dispose(); normal.dispose(); depth.dispose();
    },
  };
}
