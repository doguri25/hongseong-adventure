// What makes water look like water, shared by the sea and the lakes (world/water.js) and by the streams, which are part
// of the painted ground (world/ground.js): the ripples, the light that dances on a shallow bed, and what the surface
// mirrors - the sky with its clouds, the sun or the moon, and the hills behind the far bank.
import * as THREE from 'three';
import { AIR, isAirLite } from './air.js';

const SIZE = 256;
export const REACH = 420, INLAND = 25;   // m from the shore at which the water has its deep colour, and how far the picture of the lie of the land goes on over land
/** A tiling picture of ripples: red and green are their slope, blue their height, alpha the net of light they throw on the bed. */
export function waveTexture(size = SIZE) {
  let seed = 90210; const rnd = () => ((seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
  const sin = Float32Array.from({ length: size }, (_, i) => Math.sin(i / size * 2 * Math.PI)), quarter = size / 4, mask = size - 1;
  const sx = new Float32Array(size * size), sy = new Float32Array(size * size), hh = new Float32Array(size * size);
  for (let n = 0; n < 44; n++) {   // waves of every length and direction, the short ones lower
    const k = 2.5 * Math.pow(1.066, n * 1.05) + rnd(), a = rnd() * 2 * Math.PI, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), len = Math.hypot(kx, ky) || 1, amp = Math.pow(len, -1.85), phase = Math.floor(rnd() * size);
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) { const at = kx * x + ky * y + phase, c = sin[(at + quarter) & mask] * amp; sx[i] += c * kx; sy[i] += c * ky; hh[i] += sin[at & mask] * amp; }
  }
  const spread = (v) => { let s = 0; for (const x of v) s += x * x; return Math.sqrt(s / v.length) || 1; }, ks = 44 / ((spread(sx) + spread(sy)) / 2), kh = 44 / spread(hh);
  const C = 7, cell = size / C, dots = Array.from({ length: C * C }, () => [rnd(), rnd()]), data = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    // the net: how much nearer the nearest of the scattered dots is than the next (none at all on the line between two)
    const px = (x + sx[i] * ks * 0.06) / cell, py = (y + sy[i] * ks * 0.06) / cell, cx = Math.floor(px), cy = Math.floor(py); let a = 9, b = 9;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const d = dots[((cy + v + C) % C) * C + (cx + u + C) % C], q = Math.hypot(cx + u + d[0] - px, cy + v + d[1] - py); if (q < a) { b = a; a = q; } else if (q < b) b = q; }
    const line = Math.max(0, 1 - (b - a) * 2.1), put = (v) => Math.max(0, Math.min(255, Math.round(v)));
    data[i * 4] = put(128 + sx[i] * ks); data[i * 4 + 1] = put(128 + sy[i] * ks); data[i * 4 + 2] = put(128 + hh[i] * kh); data[i * 4 + 3] = put(255 * line * line);
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = isAirLite() ? 1 : 2; t.needsUpdate = true;
  return t;
}

// uLie: the lie of the land, red the way to the shore (world/water.js), green the root of its height over uLieTop; uLieMap: from the world to
// that picture; uCountyMap: from the world to the painted base map uBase; uHillLight: the light the hills stand in
export const WATERY = {
  uWaves: { value: null }, uFlow: { value: 0 }, uLie: { value: null }, uLieMap: { value: new THREE.Vector4(0, 0, 1, 1) }, uLieTop: { value: 1 }, uBase: { value: null }, uCountyMap: { value: new THREE.Vector4(0, 0, 1, 1) }, uHillLight: { value: new THREE.Color(1, 1, 1) },
};
const SKY = { uTop: 'uSkyTop', uHor: 'uSkyHor', uSun: 'uSkySun', uSunCol: 'uSkySunCol', uNight: 'uSkyNight', uCloud: 'uSkyCloud' };
let sky = {};
/** The sky dome's own uniforms: the water mirrors what the dome shows, at any time of day. */
export function waterySky(uniforms) { sky = Object.fromEntries(Object.entries(SKY).map(([k, n]) => [n, uniforms[k]])); }
export function wateryLight(T) {
  const c = new THREE.Color(T.sunCol).multiplyScalar(T.sun * Math.max(0.3, Math.sin(THREE.MathUtils.degToRad(T.elev))) * 0.7).add(new THREE.Color(T.hemiSky).multiplyScalar(T.hemi));
  WATERY.uHillLight.value.copy(c.multiplyScalar(1 / Math.PI));
}
/** For a material's onBeforeCompile. */
export function wateryUniforms(sh) { WATERY.uWaves.value ||= waveTexture(); Object.assign(sh.uniforms, WATERY, AIR, sky); }

// wateryAt() first, outside of every branch: it takes the sizes of a pixel that the reads inside one need.
export const wateryHead = () => `${isAirLite() ? '#define WATER_LITE\n' : ''}#define LIE_REACH ${REACH.toFixed(1)}
#define LIE_INLAND ${INLAND.toFixed(1)}
#ifndef AIR_CLOUDS
uniform sampler2D uAirNoise; uniform vec4 uAirDrift;   // else render/air.js declares them
#endif
uniform sampler2D uWaves, uLie, uBase; uniform vec4 uLieMap, uCountyMap; uniform float uFlow, uLieTop, uSkyNight, uSkyCloud; uniform vec3 uSkyTop, uSkyHor, uSkySun, uSkySunCol, uHillLight;
vec3 wAt; vec2 wDx, wDy; float wFar, wF;   // wF: how much of what one sees is mirrored
void wateryAt() { wAt = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz; wDx = dFdx(wAt.xz); wDy = dFdy(wAt.xz); wFar = length(vViewPosition); }
vec4 ripple(vec2 way, float metres) { return textureGrad(uWaves, wAt.xz / metres + way * uFlow, wDx / metres, wDy / metres); }
// m from the shore: below 0 on land; far out where the map ends
float shoreOff() { vec2 u = wAt.xz * uLieMap.zw + uLieMap.xy, q = abs(u - 0.5); return max(q.x, q.y) > 0.499 ? LIE_REACH : textureLod(uLie, u, 0.0).r * (LIE_REACH + LIE_INLAND) - LIE_INLAND; }
// the bright net the ripples throw on the bed: where two of them, drifting apart, both have a line
float netOfLight(float metres) { return min(ripple(vec2(.021, .013), metres).a, textureGrad(uWaves, wAt.zx / metres * .83 - vec2(.017, -.019) * uFlow, wDx / metres, wDy / metres).a); }

vec3 mirroredSky(vec3 d) {
  float h = max(d.y, 0.0), sd = max(dot(d, uSkySun), 0.0), dusk = clamp(1.0 - abs(uSkyNight - 0.35) / 0.3, 0.0, 1.0);
  vec3 col = mix(uSkyHor, uSkyTop, pow(h, 0.45)); col = mix(col, uSkyTop * 0.82, smoothstep(0.45, 1.0, h) * 0.6);
  col = mix(col, mix(col, vec3(0.90, 0.40, 0.52), 0.45), dusk * smoothstep(0.02, 0.18, h) * (1.0 - smoothstep(0.18, 0.55, h)));
  col += uSkySunCol * (pow(sd, 32.0) * mix(0.3, 0.2, uSkyNight) + pow(sd, 6.0) * mix(0.12, 0.05, uSkyNight));
  vec2 cp = d.xz / (h + 0.1);
  float n = textureLod(uAirNoise, cp * 0.052 + uAirDrift.xy * 3.0, 1.0).r * 0.62 + textureLod(uAirNoise, cp * 0.17 + uAirDrift.xy * 5.0, 2.0).g * 0.26 + 0.06, cover = 0.60 - (uSkyCloud - 0.28) * 0.35;
  vec3 cloud = mix(uSkyHor, vec3(1.0), 0.72 - 0.66 * uSkyNight) * 0.96 + uSkySunCol * 0.4 * dusk;
  return mix(col, min(cloud, vec3(1.0)), smoothstep(cover - 0.03, cover + 0.12, n) * smoothstep(0.02, 0.2, h) * 0.9);
}
// the hills in the mirror: the way the reflection takes is followed over the lie of the land until it runs into it
vec4 mirroredLand(vec3 d) {
  #ifndef WATER_LITE
  if (d.y < 0.5) {
    float t = 12.0 * (1.0 + 0.4 * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453)), was = 0.0, h = 0.0, brush = -1.0; vec3 top = wAt;
    for (int i = 0; i < 10; i++) {
      vec3 p = wAt + d * t; h = textureLod(uLie, p.xz * uLieMap.zw + uLieMap.xy, 0.0).g; h *= h * uLieTop;
      if (h > p.y + 0.5) {
        for (int k = 0; k < 3; k++) { float m = (was + t) * 0.5; vec3 q = wAt + d * m; float g = textureLod(uLie, q.xz * uLieMap.zw + uLieMap.xy, 0.0).g; if (g * g * uLieTop > q.y + 0.5) t = m; else was = m; }
        p = wAt + d * t; vec3 land = textureLod(uBase, p.xz * uCountyMap.zw + uCountyMap.xy, 1.5).rgb * uHillLight;
        return vec4(mix(land * 0.82, uSkyHor, clamp(1.0 - exp(-(t + wFar) / 6500.0), 0.0, 0.85)), 1.0);
      }
      float by = (h - p.y) / t; if (by > brush) { brush = by; top = p; }
      was = t; t *= 1.72;
    }
    // it went just over the top of a hill: some of it, so that the edge is as soft as the small ripples make it
    brush = smoothstep(-0.10, 0.0, brush) * smoothstep(0.5, 0.3, d.y); if (brush > 0.0) return vec4(mix(textureLod(uBase, top.xz * uCountyMap.zw + uCountyMap.xy, 1.5).rgb * uHillLight * 0.82, uSkyHor, clamp(1.0 - exp(-(length(top - wAt) + wFar) / 6500.0), 0.0, 0.85)), brush);
  }
  #endif
  return vec4(0.0);
}
// lit: the light that comes back out of the water; glint: the sun's and the lamp's on the ripples; n: its normal in the world
vec3 waterLight(vec3 lit, vec3 glint, vec3 n, float dull, vec4 bank) {
  vec3 v = normalize(cameraPosition - wAt), r = reflect(-v, n);
  float blur = clamp(wFar / 2600.0, 0.0, 1.0); r.y = abs(r.y) + 0.02 + 0.13 * blur; r = normalize(r);   // far off one sees the sides of the waves that lean this way
  float F = wF = mix(0.045, 1.0, pow(1.0 - clamp(dot(v, n), 0.0, 1.0), 4.6)) * (1.0 - 0.35 * blur) * (1.0 - dull);
  vec3 sky = mirroredSky(r); if (F > 0.07) { vec4 land = mirroredLand(r); sky = mix(sky, land.rgb, land.a * smoothstep(0.07, 0.13, F)); } sky = mix(sky, bank.rgb, bank.a);
  return lit * (1.0 - F) + glint * (1.0 - dull) + sky * F;
}
`;
