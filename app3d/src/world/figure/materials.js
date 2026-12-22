// Cel shading and ink outlines for the figures: one toon material (three soft tones, its vertex colours, a sky rim, a
// floor of its own light so a figure still reads at night) and one outline material (the back faces pushed out along the
// normals: a dark tint of each part's own colour, never thinner than about a pixel).
import * as THREE from 'three';

function ramp() {
  const n = 32, d = new Uint8Array(n * 4), ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1), v = 0.4 + 0.32 * ss(0.4, 0.5, x) + 0.28 * ss(0.62, 0.74, x);   // x = N·L * .5 + .5
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.round(v * 255); d[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, 1); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
let gradient = null;

export function toonMaterial(opts = {}) {
  gradient ||= ramp();
  const m = new THREE.MeshToonMaterial({ gradientMap: gradient, ...opts });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = m.userData.glow;
    s.fragmentShader = 'uniform float uGlow;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rimF = 1.0 - max(0.0, dot(normalize(normal), normalize(vViewPosition)));
      totalEmissiveRadiance += diffuseColor.rgb * (uGlow + smoothstep(0.62, 0.95, rimF) * (0.35 * max(0.0, normal.y) + 0.08));`)
      // light cloth in full sun stays under the bloom's threshold (render/post.js, 0.9), its three tones apart
      .replace('#include <opaque_fragment>', `float peakF = max(1e-4, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b))) * 0.88;
      outgoingLight *= 0.88 * (peakF < 0.5 ? 1.0 : (0.87 - 0.37 * exp((0.5 - peakF) / 0.37)) / peakF);
      #include <opaque_fragment>`);
  };
  m.userData.glow = { value: 0.16 };
  m.customProgramCacheKey = () => 'figure-toon';
  return m;
}

export function inkMaterial({ width = 0.13, minPx = 1.1 } = {}) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  m.userData = { width: { value: width }, px: { value: 0.002 }, minPx };
  m.onBeforeCompile = (s) => {
    s.uniforms.uInk = m.userData.width; s.uniforms.uPx = m.userData.px;
    s.vertexShader = 'uniform float uInk; uniform float uPx; attribute float ink;\n' + s.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        mvPosition.xyz -= normalize(transformedNormal) * max(uInk, uPx * -mvPosition.z) * ink;
        gl_Position = projectionMatrix * mvPosition;`)   // BackSide flips transformedNormal, hence the minus
      .replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = vColor.rgb * 0.16 + vec3(0.012, 0.005, 0.003);');
  };
  m.customProgramCacheKey = () => 'figure-ink';
  return m;
}
