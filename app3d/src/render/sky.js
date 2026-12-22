import * as THREE from 'three';
import { TIMES, sunDirection } from './times.js';
import skyFrag from '../shaders/sky.frag?raw';
import { AIR, cloudNoise, isAirLite } from './air.js';

const SKY_VS = 'varying vec3 vDir;\nvoid main(){ vDir = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }';



export function createSky(scene, renderer) {
  const uniforms = {
    uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color() }, uDark: { value: new THREE.Color(0x000000) },
    uNight: { value: 0 }, uCloud: { value: 0.25 }, uTime: { value: 0 }, uDim: { value: 1 }, uLin: { value: 0 },
  };
  AIR.uAirNoise.value ||= cloudNoise(); Object.assign(uniforms, AIR);
  const mat = new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: skyFrag, uniforms, defines: isAirLite() ? { LITE: '' } : {}, side: THREE.BackSide, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat);
  mesh.frustumCulled = false; mesh.renderOrder = 1000; scene.add(mesh);
  if (!scene.fog) scene.fog = new THREE.Fog(0xc6dceb, 1200, 5200);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const bakeScene = new THREE.Scene();
  const clone = new THREE.Mesh(mesh.geometry, mat);
  bakeScene.add(clone);
  let envRT = null; const WHITE = new THREE.Color(0.86, 0.85, 0.82);
  const sunDir = new THREE.Vector3();

  function applyTime(key) {
    const T = TIMES[key] || TIMES.day;
    sunDirection(T, sunDir);
    uniforms.uTop.value.set(T.top); uniforms.uHor.value.set(T.hor); uniforms.uSunCol.value.set(T.sunCol);
    uniforms.uSun.value.copy(sunDir); uniforms.uNight.value = T.night; uniforms.uCloud.value = T.cloud;
    scene.fog.color.set(T.fog); AIR.uAirDrift.value.z = T.shade;
    renderer.toneMappingExposure = T.exposure;
    // bake the sky into an environment map for paint, glass and water reflections (linear light when baking)
    // paler by day than the sky one sees: a pure blue one would paint every white wall blue
    uniforms.uLin.value = 1; clone.scale.setScalar(50);
    if (!T.night) { uniforms.uTop.value.lerp(WHITE, 0.42); uniforms.uHor.value.lerp(WHITE, 0.5); }
    const old = envRT;
    envRT = pmrem.fromScene(bakeScene, 0, 0.1, 1000);
    scene.environment = envRT.texture;
    old?.dispose();
    uniforms.uLin.value = 0; uniforms.uTop.value.set(T.top); uniforms.uHor.value.set(T.hor);
    return T;
  }
  function update(cameraPosition, t) { mesh.position.copy(cameraPosition); uniforms.uTime.value = t; AIR.uAirDrift.value.x = t * 0.0011; AIR.uAirDrift.value.y = t * 0.0004; }
  return { mesh, uniforms, sunDir, applyTime, update };
}
