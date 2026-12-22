// What the finished picture and its depth can still add, on the high preset: the shade where things stand close together
// (under eaves, at the foot of a wall or a tree), and in the water the trees, houses and people that stand behind it.
// Both are worked out at half size, one or the other for each dot (the picture's alpha says how much water there is:
// 1 is none, see world/water.js and world/ground.js), and laid on together.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { WATERY } from './watery.js';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const COMMON = `
uniform sampler2D tColor, tDepth; uniform mat4 uProj, uBack; uniform vec2 uTexel, uFull; varying vec2 vUv;
float farOf(float d) { float z = d * 2.0 - 1.0; return uProj[3][2] / (z + uProj[2][2]); }   // m along the view, from the depth
vec3 placeOf(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * vec2(uBack[0][0], uBack[1][1]) * z, -z); }
vec3 placeAt(vec2 uv) { uv = (floor(uv * uFull) + 0.5) / uFull; return placeOf(uv, farOf(textureLod(tDepth, uv, 0.0).r)); }   // of the dot of the full picture there
`;
const HALF = COMMON + `
uniform sampler2D uWaves; uniform mat4 uWorld; uniform vec3 uUp; uniform float uFlow;
void main() {
  float d = textureLod(tDepth, vUv, 0.0).r; if (d >= 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float water = 1.0 - textureLod(tColor, vUv, 0.0).a; vec3 p = placeAt(vUv); float z = -p.z;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (water > 0.3) {
    if (z > 1500.0) { gl_FragColor = vec4(0.0); return; }   // far off the hills alone are mirrored (render/watery.js)
    // follow the mirrored way until it goes behind something in the picture
    vec3 w = (uWorld * vec4(p, 1.0)).xyz; vec2 s = (textureLod(uWaves, w.xz / 37.0 + vec2(.016, .009) * uFlow, z / 170.0).xy - 0.5) * 0.05;
    vec3 n = normalize(uUp + (transpose(mat3(uWorld)) * vec3(s.x, 0.0, s.y))), r = reflect(normalize(p), n);
    if (dot(r, uUp) < 0.02) r = normalize(r + uUp * (0.04 - dot(r, uUp)));
    float len = 1.2 + z * 0.012, t = len * (0.8 + turn * 0.45), was = 0.0, hit = 0.0; vec2 at = vUv;
    for (int i = 0; i < 18; i++) {
      vec3 q = p + r * t; if (q.z > -1.0) break;
      vec4 c = uProj * vec4(q, 1.0); at = c.xy / c.w * 0.5 + 0.5; if (at.x < 0.0 || at.x > 1.0 || at.y > 1.0 || at.y < 0.0) break;
      float behind = -q.z - farOf(textureLod(tDepth, at, 0.0).r);
      if (behind > 0.0 && behind < (t - was) * 1.6 + 4.0) {
        float a = was, b = t; for (int k = 0; k < 4; k++) { float m = (a + b) * 0.5; vec3 g = p + r * m; vec4 e = uProj * vec4(g, 1.0); vec2 u = e.xy / e.w * 0.5 + 0.5; if (-g.z > farOf(textureLod(tDepth, u, 0.0).r)) { b = m; at = u; } else a = m; }
        hit = 1.0; break;
      }
      was = t; t += len; len *= 1.3;
    }
    vec4 seen = textureLod(tColor, at, 0.0); vec2 edge = min(at, 1.0 - at);
    hit *= smoothstep(0.0, 0.08, edge.x) * smoothstep(0.0, 0.1, edge.y) * smoothstep(0.35, 0.8, seen.a);   // not the water itself
    gl_FragColor = vec4(min(seen.rgb, vec3(2.0)), -hit); return;
  }
  float reach = 17.0, wide = reach * uProj[1][1] * 0.5 / z, fade = 1.0 - smoothstep(420.0, 1000.0, z);
  if (fade <= 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  // the way the surface faces, from the nearer neighbour on either side
  vec3 l = placeAt(vUv - vec2(uTexel.x, 0.0)), rr = placeAt(vUv + vec2(uTexel.x, 0.0)), b = placeAt(vUv - vec2(0.0, uTexel.y)), u = placeAt(vUv + vec2(0.0, uTexel.y));
  vec3 dx = abs(l.z - p.z) < abs(rr.z - p.z) ? p - l : rr - p, dy = abs(b.z - p.z) < abs(u.z - p.z) ? p - b : u - p, n = normalize(cross(dx, dy));
  float shade = 0.0, aspect = uTexel.x / uTexel.y; wide = clamp(wide, 3.0 * uTexel.y, 0.16);
  for (int i = 0; i < 11; i++) {
    float k = (float(i) + 0.5 + turn * 0.5) / 11.5, a = float(i) * 2.39996 + turn * 6.28318; vec2 o = vec2(cos(a) * aspect, sin(a)) * wide * k;
    vec3 v = placeAt(vUv + o) - p; float len = length(v) + 0.01;
    shade += max(0.0, dot(v, n) / len - 0.10) * smoothstep(reach * 1.7, reach * 0.4, len);
  }
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - fade * clamp(shade / 11.0 * 6.0, 0.0, 0.8));
}`;
const LAY = COMMON + `
uniform sampler2D tHalf; uniform vec3 uUp;
void main() {
  vec4 c = texture2D(tColor, vUv); float d = textureLod(tDepth, vUv, 0.0).r, z = farOf(d), water = 1.0 - c.a; gl_FragColor = vec4(c.rgb, 1.0);
  if (d >= 1.0) return;
  bool wet = water > 0.3; vec4 sum = vec4(0.0); float all = 0.0; vec2 h = uTexel;   // uTexel: of the half-size picture
  vec2 side = sign(fract(vUv / h) - 0.5);   // the dot itself and the three nearest: as one does between four
  for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
    vec2 at = (floor(vUv / h) + 0.5 + vec2(float(i), float(j)) * side) * h; vec4 s = textureLod(tHalf, at, 0.0); if ((s.a <= 0.0) != wet) continue;
    float w = exp(-abs(farOf(textureLod(tDepth, at, 0.0).r) - z) / (1.0 + z * 0.02)) * (i + j == 0 ? 1.8 : 1.0);
    sum += wet ? vec4(s.rgb * -s.a, -s.a) * w : s * w; all += w;
  }
  if (all <= 0.0) return;
  if (wet) {
    vec3 v = -normalize(placeOf(vUv, z)); float F = min(0.82, 0.13 + 0.95 * pow(1.0 - clamp(dot(v, uUp), 0.0, 1.0), 3.2)), k = clamp(sum.a / all, 0.0, 1.0);
    if (sum.a > 0.0) gl_FragColor.rgb = mix(c.rgb, sum.rgb / sum.a, k * F * smoothstep(0.3, 0.8, water));
  } else { float s = sum.a / all; gl_FragColor.rgb = c.rgb * mix(vec3(s * 0.92, s * 0.97, s) , vec3(1.0), s) ; }
}`;

export class MirrorPass extends Pass {
  constructor(camera, w, h) {
    super(); this.camera = camera; this.needsSwap = true;
    this.half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    const shared = { tColor: { value: null }, tDepth: { value: null }, uProj: { value: camera.projectionMatrix }, uBack: { value: camera.projectionMatrixInverse }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uFull: { value: new THREE.Vector2(1, 1) } };
    const make = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    this.work = make(HALF, { ...shared, uTexel: { value: new THREE.Vector2() }, uWaves: WATERY.uWaves, uFlow: WATERY.uFlow, uWorld: { value: camera.matrixWorld } });
    this.lay = make(LAY, { ...shared, uTexel: { value: new THREE.Vector2() }, tHalf: { value: this.half.texture } });
    this.quads = [new FullScreenQuad(this.work), new FullScreenQuad(this.lay)];
    this.setSize(w, h);
  }

  setSize(w, h) {
    const a = Math.max(1, Math.ceil(w / 2)), b = Math.max(1, Math.ceil(h / 2)); this.half.setSize(a, b); this.work.uniforms.uFull.value.set(w, h);
    this.work.uniforms.uTexel.value.set(1 / a, 1 / b); this.lay.uniforms.uTexel.value.set(1 / a, 1 / b);
  }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.work.uniforms; u.tColor.value = readBuffer.texture; u.tDepth.value = readBuffer.depthTexture; u.uUp.value.set(0, 1, 0).transformDirection(this.camera.matrixWorldInverse);
    renderer.setRenderTarget(this.half); this.quads[0].render(renderer);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quads[1].render(renderer);
  }

  dispose() { this.half.dispose(); this.work.dispose(); this.lay.dispose(); for (const q of this.quads) q.dispose(); }
}
