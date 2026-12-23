import * as THREE from 'three';
import { sunDirection } from './times.js';

export function createLighting(scene) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x666666, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.8;
  // the explorer's lantern and the vehicles' headlights: one light, only after sunset (a light costs every lit pixel)
  const lamp = new THREE.PointLight(0xffc27a, 0, 420, 1.6); lamp.visible = false;
  scene.add(hemi, sun, sun.target, lamp);
  const dir = new THREE.Vector3(0, 1, 0);

  // ready: the shaders with one more light are made (every lit shader has to be made again for it); at the start they are
  // made with the light the first picture has, later main.js makes them beside the game and then calls lampReady
  let glow = 0, lit = true, ready = null;
  const show = () => { lamp.visible = lit && glow > 0 && !!ready; };
  const lampOn = (on) => { lit = on; show(); };
  const lampReady = (on) => { ready = on; show(); };
  const lampWaits = () => lit && glow > 0 && !ready;
  function setTime(T) {
    glow = T.lantern; if (ready === null) ready = lit && glow > 0; show();
    sunDirection(T, dir);
    sun.color.set(T.sunCol); sun.intensity = T.sun;
    hemi.color.set(T.hemiSky); hemi.groundColor.set(T.hemiGround); hemi.intensity = T.hemi;
  }
  const right = new THREE.Vector3(), up = new THREE.Vector3(), at = new THREE.Vector3();
  // The shadow box follows the player (and where a flying vehicle's shadow lands).
  function follow([X, Y, Z], heightAboveGround, camDist, shadowSize, ride = null) {
    if (lamp.visible) {   // ride: {heading, car, first}; a car's light falls on the road ahead, and so does the lantern seen from behind it
      const car = ride?.car, ahead = car ? 74 : ride?.first ? 42 : 5, a = ride?.heading || 0;
      lamp.position.set(X + Math.sin(a) * ahead, Y + (car ? 34 : 27), Z - Math.cos(a) * ahead);
      lamp.intensity = glow * (car ? 520 : 330) * Math.max(0, 1 - heightAboveGround / 400);
    }
    const groundY = Y - heightAboveGround;
    const off = Math.max(0, heightAboveGround) / Math.max(0.2, dir.y);
    const sx = X - dir.x * off * 0.5, sz = Z - dir.z * off * 0.5;
    const span = Math.ceil((300 + camDist * 0.9 + off * 0.6) / 40) * 40;   // in steps: a box that breathes makes the edges crawl
    const sc = sun.shadow.camera;
    if (sc.right !== span) { sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 10; sc.far = 4000; sc.updateProjectionMatrix(); }
    // moved in whole steps of the shadow picture's own dots, so that no edge shimmers as the explorer walks
    const px = 2 * span / (shadowSize || sun.shadow.mapSize.x);
    right.set(0, 1, 0).cross(dir).normalize(); up.crossVectors(dir, right);
    at.set(sx, groundY, sz); const a = at.dot(right), b = at.dot(up);
    at.addScaledVector(right, Math.round(a / px) * px - a).addScaledVector(up, Math.round(b / px) * px - b);
    sun.target.position.copy(at); sun.position.copy(at).addScaledVector(dir, 1800);
    if (shadowSize && sun.shadow.mapSize.x !== shadowSize) {
      sun.shadow.mapSize.set(shadowSize, shadowSize); sun.shadow.map?.dispose(); sun.shadow.map = null;
    }
  }
  return { sun, hemi, lamp, lampOn, lampReady, lampWaits, setTime, follow };
}
