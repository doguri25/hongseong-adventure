// Sky dome. Horizon-to-zenith gradient with a warm band around the sun at dusk, the sun with its glow or a cratered moon,
// stars and the Milky Way at night, high thin streaks of ice cloud and heaped clouds below them, lit from the sun's side
// and dark underneath. The clouds are read from the shared picture of render/air.js (their shadows on the land are too).
uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uDark;
uniform float uNight; uniform float uCloud; uniform float uTime; uniform float uDim; uniform float uLin;
uniform sampler2D uAirNoise; uniform vec4 uAirDrift;
varying vec3 vDir;

float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float heap(vec2 p) { return texture2D(uAirNoise, p * 0.052 + uAirDrift.xy * 3.0).r * 0.62 + texture2D(uAirNoise, p * 0.17 + uAirDrift.xy * 5.0).g * 0.26; }

void main() {
  vec3 d = normalize(vDir), sunDir = normalize(uSun);
  float h = clamp(d.y, 0.0, 1.0), sd = max(dot(d, sunDir), 0.0);
  float dusk = clamp(1.0 - abs(uNight - 0.35) / 0.3, 0.0, 1.0);          // 1 at sunset, 0 at noon and at night

  vec3 col = mix(uHor, uTop, pow(h, 0.45));
  col = mix(col, uTop * 0.82, smoothstep(0.45, 1.0, h) * 0.6);           // deeper overhead
  // dusk: a pink middle band and a warm glow along the horizon on the sun's side
  float az = max(dot(normalize(d.xz + 1e-4), normalize(sunDir.xz + 1e-4)), 0.0);
  col = mix(col, mix(col, vec3(0.90, 0.40, 0.52), 0.45), dusk * smoothstep(0.02, 0.18, h) * (1.0 - smoothstep(0.18, 0.55, h)));

  // stars, two sizes, and the Milky Way
  if (uNight > 0.5 && d.y > 0.0) {
    float up = smoothstep(0.0, 0.22, d.y) * smoothstep(0.5, 1.0, uNight);
    for (int k = 0; k < 2; k++) {
      vec2 sp = d.xz / (d.y + 0.35) * (k == 0 ? 62.0 : 118.0); vec2 id = floor(sp), sf = fract(sp) - 0.5; float s = hash(id + float(k) * 91.0);
      vec2 off = (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.6;
      float star = step(k == 0 ? 0.955 : 0.93, s) * smoothstep(k == 0 ? 0.20 : 0.26, 0.0, length(sf - off));
      col += mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.88, 0.7), hash(id + 5.0)) * star * up * (k == 0 ? 1.25 : 0.55) * (0.6 + 0.4 * sin(uTime * (1.6 + s) + s * 40.0));
    }
    float across = dot(d, normalize(vec3(0.62, 0.42, -0.66))) * 3.4, way = exp(-across * across);
    col += vec3(0.30, 0.36, 0.56) * way * up * (0.15 + 0.6 * texture2D(uAirNoise, d.xz / (d.y + 0.4) * 0.3).g) * 0.55;
  }

  // sun (by day) or moon (at night), with a soft halo
  vec3 glow = uSunCol * dusk * pow(az, 3.0) * exp(-h * 9.0) * 0.5;
  float disc = smoothstep(mix(0.99935, 0.99925, uNight), mix(0.99965, 0.99935, uNight), sd);
  glow += uSunCol * (pow(sd, 220.0) * 0.5 * (1.0 - uNight) + pow(sd, 32.0) * mix(0.26, 0.16, uNight) + pow(sd, 6.0) * mix(0.1, 0.05, uNight));
  col = 1.0 - (1.0 - min(col, vec3(1.0))) * (1.0 - min(glow, vec3(0.82)));   // light on light, never past white: only the disc itself is brighter
  vec3 side = normalize(cross(sunDir, vec3(0.0, 1.0, 0.0))); vec2 face = vec2(dot(d, side), dot(d, cross(side, sunDir))) / 0.037;
  float seas = texture2D(uAirNoise, face * 0.055 + 0.31).r;
  col = mix(col + uSunCol * disc * mix(2.6, 0.7, dusk) * (1.0 - uNight), vec3(0.98, 0.97, 0.90) * mix(0.72, 1.35, smoothstep(0.36, 0.58, seas)), disc * step(0.5, uNight));

  // clouds
  if (d.y > 0.0) {
    vec2 cp = d.xz / (d.y + 0.1); vec2 toSun = normalize(sunDir.xz + 1e-4);
    vec2 along = vec2(dot(cp, vec2(0.82, 0.57)), dot(cp, vec2(-0.57, 0.82)));
    #ifndef LITE
    float ice = texture2D(uAirNoise, along * vec2(0.035, 0.16) + uAirDrift.xy * 1.5 + 0.4).g * texture2D(uAirNoise, cp * 0.03 + 0.7).r;
    col = mix(col, mix(uHor, vec3(1.0), 0.65 * (1.0 - uNight)) + uSunCol * dusk * 0.35, smoothstep(0.24, 0.44, ice) * smoothstep(0.06, 0.4, d.y) * 0.4 * (1.0 - 0.7 * uNight));
    #endif
    float n = heap(cp) + texture2D(uAirNoise, cp * 0.9 + uAirDrift.xy * 7.0).b * 0.12, cover = 0.60 - (uCloud - 0.28) * 0.35;
    float c = smoothstep(cover, cover + 0.09, n) * smoothstep(0.02, 0.2, d.y);
    #ifdef LITE
    float lit = clamp(0.8 - (n - cover - 0.06) * 2.2, 0.0, 1.0);
    #else
    float lit = clamp(0.52 + (n - heap(cp + toSun * 0.7) - 0.06) * 4.2 - (n - cover - 0.06) * 1.6, 0.0, 1.0);
    #endif
    vec3 base = mix(uHor, vec3(1.0), 0.72 - 0.66 * uNight);
    vec3 cc = mix(base * mix(vec3(0.76, 0.82, 0.91), vec3(0.74, 0.60, 0.70), dusk), base * 1.02 + uSunCol * (0.16 + 0.5 * dusk) * (1.0 - 0.7 * uNight), lit);
    cc += uSunCol * pow(sd, 9.0) * (1.0 - c * 0.7) * 0.55;                   // a silver edge towards the sun
    col = mix(col, min(cc, vec3(1.02)), c * 0.94);
  }
  col = mix(uDark, col, uDim);
  if (uLin > 0.5) col = pow(max(col, vec3(0.0)), vec3(2.2));   // baking the reflection map: light, not display colours
  gl_FragColor = vec4(col, 1.0);
}
