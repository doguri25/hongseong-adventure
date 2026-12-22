// The air between the eye and the land, shared by everything that is lit: haze that thins out with height and takes the
// sun's colour where one looks towards it, and the shadows of drifting clouds. The haze is written into Three.js's own
// fog chunks (import this module before the first material is made); the cloud shadows are for the materials that ask
// for them with clouded(). Everything costs one or two texture reads a pixel.
import * as THREE from 'three';

const SIZE = 256;
// A tiling picture of cloud: red and green are two different fractal noises, blue a finer one, alpha unused.
export function cloudNoise(size = SIZE) {
  const data = new Uint8Array(size * size * 4);
  const layer = (channel, base, octaves, seed) => {
    const sum = new Float32Array(size * size); let amp = 0.5, total = 0;
    for (let o = 0, f = base; o < octaves; o++, f *= 2, amp *= 0.5) {
      const grid = new Float32Array(f * f); let s = (seed + o * 7919) >>> 0;
      for (let i = 0; i < grid.length; i++) { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; grid[i] = ((s ^ (s >>> 13)) >>> 0) / 4294967296; }
      const step = f / size, ease = Float32Array.from({ length: size }, (_, x) => { const t = (x * step) % 1; return t * t * (3 - 2 * t); }), at = Int32Array.from({ length: size }, (_, x) => Math.floor(x * step));
      for (let y = 0, k = 0; y < size; y++) { const a = at[y] * f, b = ((at[y] + 1) % f) * f, v = ease[y]; for (let x = 0; x < size; x++, k++) { const i = at[x], j = (i + 1) % f, u = ease[x], p = grid[a + i] + (grid[a + j] - grid[a + i]) * u, q = grid[b + i] + (grid[b + j] - grid[b + i]) * u; sum[k] += (p + (q - p) * v) * amp; } }
      total += amp;
    }
    for (let k = 0; k < sum.length; k++) data[k * 4 + channel] = Math.round(sum[k] / total * 255);
  };
  layer(0, 4, 6, 11); layer(1, 8, 5, 77); layer(2, 32, 3, 301);
  for (let k = 3; k < data.length; k += 4) data[k] = 255;
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// drift: how far the clouds have moved (x, y), how dark their shadows are, how much of the sky they fill
export const AIR = { uAirNoise: { value: null }, uAirDrift: { value: new THREE.Vector4(0, 0, 0, 0) } };

let lite = false;
/** A game that starts on the low preset does without the clouds' shadows and has a plainer sky: call before anything is made. */
export function airLite(on) { lite = !!on; }
export const isAirLite = () => lite;

/** Let the clouds' shadows fall on a material: call before its first use, and airUniforms(shader) in its onBeforeCompile. */
export function clouded(material) { if (!lite) material.defines = { ...material.defines, AIR_CLOUDS: '' }; return material; }
export function airUniforms(sh) { Object.assign(sh.uniforms, AIR); }

const WORLD = '( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz';
THREE.ShaderChunk.fog_pars_fragment += `
#ifdef AIR_CLOUDS
  uniform sampler2D uAirNoise; uniform vec4 uAirDrift;
  float cloudLight() {
    vec2 w = cameraPosition.xz + ${WORLD}.xz;
    float n = texture2D( uAirNoise, w / 6400.0 + uAirDrift.xy ).r * 0.7 + texture2D( uAirNoise, w / 2300.0 + uAirDrift.xy * 1.7 ).g * 0.3;
    return 1.0 - uAirDrift.z * smoothstep( 0.52, 0.64, n );
  }
#endif
`;
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
		#ifdef AIR_CLOUDS
		directLight.color *= cloudLight();
		#endif`);
THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  vec3 fogTone = fogColor;
  #if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
    vec3 airTo = ${WORLD}; float airFar = length( airTo );
    float airHigh = clamp( ( cameraPosition.y + airTo.y ) / 520.0, 0.0, 1.0 );              // hilltops stand clear of it
    float airSun = max( dot( - normalize( vViewPosition ), directionalLights[ 0 ].direction ), 0.0 );
    fogTone = mix( fogColor * vec3( 0.86, 0.95, 1.06 ), fogColor + directionalLights[ 0 ].color * 0.07, airSun * airSun );
    fogTone += directionalLights[ 0 ].color * 0.09 * pow( airSun, 12.0 );
    fogFactor = max( fogFactor, 0.3 * ( 1.0 - exp( - airFar / 7000.0 ) ) ) * ( 1.0 - 0.45 * airHigh * ( 1.0 - fogFactor ) );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, min( fogTone, vec3( 0.92 ) ), fogFactor );
#endif
`;
