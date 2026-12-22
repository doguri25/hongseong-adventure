// The times of day (pure): the sky's, the sun's and the lamps' settings for each.
import * as THREE from 'three';

// shade: how dark the clouds' shadows are; lantern: how bright the explorer's own light is
export const TIMES = {
  day: { label: '낮', top: 0x2468cc, hor: 0xa6d0f2, sunCol: 0xfff1d6, elev: 52, az: 140, sun: 3.1, hemiSky: 0xeef0f2, hemiGround: 0x8b8468, hemi: 1.15, fog: 0xb2d3ec, night: 0, dusk: 0, windows: 0, lamps: 0, bloom: 0.2, exposure: 1.22, cloud: 0.28, shade: 0.42, lantern: 0 },
  dusk: { label: '노을', top: 0x35508f, hor: 0xf4b07a, sunCol: 0xffb888, elev: 10, az: 250, sun: 2.6, hemiSky: 0xd6b4b4, hemiGround: 0x6b5a58, hemi: 1.1, fog: 0xe3ae8a, night: 0.3, dusk: 1, windows: 0.45, lamps: 1.6, bloom: 0.24, exposure: 1.18, cloud: 0.35, shade: 0.3, lantern: 0.35 },
  night: { label: '밤', top: 0x050b1e, hor: 0x1f3156, sunCol: 0xa8bcff, elev: 38, az: 200, sun: 0.62, hemiSky: 0x44548c, hemiGround: 0x232639, hemi: 0.6, fog: 0x1b2843, night: 1, dusk: 0, windows: 1.6, lamps: 4.0, bloom: 0.55, exposure: 1.5, cloud: 0.2, shade: 0.35, lantern: 1 },
};

export function sunDirection(T, out = new THREE.Vector3()) {
  const el = THREE.MathUtils.degToRad(T.elev), az = THREE.MathUtils.degToRad(T.az);
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}
