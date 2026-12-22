// Pictures for the menu cards (pokju's car-card thumbnails, js_polish.js carThumbStep): each vehicle model or character is
// rendered once with the main renderer into a small off-screen target, read back and kept as a 256 x 256 canvas.
// Lazy: nothing is drawn until a card asks (the first time 탈것 or 꾸미기 opens), then one picture per animation frame,
// each cached. After every picture the renderer gets its own render target, clear colour, auto-clear and exposure back,
// so the game's next frame sees no difference. Vehicles are clones that share the game's geometry and materials (nothing
// here is disposed); the characters and the bicycle are the studio's own, since each picture may dress them differently.
// A picture that fails stays a blank card.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { outfitColors } from '../world/outfit.js';
import { Figure } from '../world/figure/figure.js';
import { LOOKS } from '../world/figure/looks.js';
import { Bike, SEAT } from '../world/figure/bike.js';
import { createPose, idlePose, runPose, ridePose, HIP } from '../world/figure/motion.js';

export const THUMB_SIZE = 256;
const FOV = 30;

const BODIES = new Set(['walk', 'bike']);   // the cards that show the chosen character

/** Cache key for a picture: {kind:'vehicle', mode, character?, outfit?} | {kind:'character', id, outfit}. */
export function thumbKey(spec) {
  if (spec.kind === 'character') return `character:${spec.id}:${spec.outfit || 'default'}`;
  if (BODIES.has(spec.mode)) return `vehicle:${spec.mode}:${spec.character || 'explorer'}:${spec.outfit || 'default'}`;
  return `vehicle:${spec.mode}`;
}

// actors: world/actors.js Actors (its vehicle groups are the models drawn here)
export function createThumbs(renderer, actors, { raf = (f) => requestAnimationFrame(f) } = {}) {
  const S = THUMB_SIZE, cache = new Map(), waiting = new Map();
  let studio = null, scheduled = false;

  function setup() {
    const target = new THREE.WebGLRenderTarget(S, S);
    target.texture.colorSpace = THREE.SRGBColorSpace;
    target.isXRRenderTarget = true;   // tone-mapped and sRGB-encoded like the game's screen (pokju's trick)
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x323957);
    const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.04).texture;   // a studio, whatever the game's time of day
    scene.environmentIntensity = 0.7;
    pmrem.dispose(); room.dispose?.();
    const key = new THREE.DirectionalLight(0xfff4e6, 1.6); key.position.set(-5, 8, -6);
    const rim = new THREE.DirectionalLight(0x9fc4ff, 0.9); rim.position.set(6, 4, 7);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x454d78, toneMapped: false }));
    scene.add(key, rim, floor);
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 4000);
    return { target, scene, floor, camera, figures: {}, bike: null, pose: createPose(), buf: new Uint8Array(S * S * 4) };
  }

  // the subject sits at the origin; the camera looks at `centre` from `dir`, far enough that `radius` fills the view
  function frame(centre, radius, dir) {
    const cam = studio.camera, dist = radius / Math.sin(THREE.MathUtils.degToRad(FOV / 2)) * 0.86;
    cam.position.copy(dir).normalize().multiplyScalar(dist).add(centre);
    cam.near = Math.max(0.5, dist - radius * 3); cam.far = dist + radius * 4;
    cam.lookAt(centre); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  function floorAt(y, r) { studio.floor.position.set(0, y - 0.05, 0); studio.floor.scale.setScalar(r); }

  const box = new THREE.Box3(), centre = new THREE.Vector3(), size = new THREE.Vector3(), tmp = new THREE.Color();
  // a vehicle model: a clone (shared geometry and materials), seen from the front left, nose toward -Z as in the game
  function stageModel(group) {
    const g = group.clone(true);
    g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.visible = true; g.updateMatrixWorld(true);
    box.setFromObject(g); box.getCenter(centre); box.getSize(size);
    studio.scene.add(g);
    floorAt(box.min.y, Math.max(size.x, size.z) * 0.62);
    frame(centre, size.length() / 2, new THREE.Vector3(-0.62, 0.4, -0.7));
    return () => studio.scene.remove(g);
  }
  // a character in its outfit: standing (꾸미기), running (걷기) or riding, seen from the front left at eye height. The vehicle
  // cards show the picture at 4:3 (cropped top and bottom), so there the whole figure is kept inside that band
  function stageFigure(id, outfit, how) {
    const look = LOOKS[id] || LOOKS.explorer, gear = how === 'ride' ? 'helmet' : 'pith', f = studio.figures[look.id] ||= new Figure(look, { gear }), p = studio.pose, g = new THREE.Group();
    f.wear(gear); f.dress(outfitColors(outfit, look.palette));
    f.apply(how === 'run' ? runPose(p, 1.25, 1) : how === 'ride' ? ridePose(p, 1.2, 0.6, 0.1) : idlePose(p, 0), 0, { still: true });
    f.group.position.set(0, 0, 0); g.add(f.group);
    if (how === 'ride') {
      const b = studio.bike ||= new Bike();
      b.pose(1.2, 0.1); g.add(b.group); f.group.position.set(0, SEAT[1] - HIP, SEAT[2]);
    }
    studio.scene.add(g);
    floorAt(0, how === 'ride' ? 12 : 8);
    if (how === 'stand') frame(centre.set(0, 12.2, 0), 13.4, new THREE.Vector3(-0.36, 0.16, -1));
    else frame(centre.set(0, how === 'ride' ? 14.6 : 12.4, 0), how === 'ride' ? 22.6 : 20, new THREE.Vector3(-0.85, 0.2, -0.75));
    return () => { studio.scene.remove(g); };
  }

  function stage(spec) {
    if (spec.kind === 'character') return stageFigure(spec.id, spec.outfit, 'stand');
    if (BODIES.has(spec.mode)) return stageFigure(spec.character, spec.outfit, spec.mode === 'bike' ? 'ride' : 'run');
    const v = actors.vehicles[spec.mode];
    return v ? stageModel(v.group) : null;
  }

  function render(spec) {
    if (!studio) studio = setup();
    const unstage = stage(spec);
    if (!unstage) return null;
    const prev = { target: renderer.getRenderTarget(), exposure: renderer.toneMappingExposure, autoClear: renderer.autoClear, clear: renderer.getClearColor(tmp).getHex(), alpha: renderer.getClearAlpha() };
    try {
      renderer.toneMappingExposure = 1; renderer.autoClear = true;
      renderer.setRenderTarget(studio.target);
      renderer.render(studio.scene, studio.camera);
      renderer.readRenderTargetPixels(studio.target, 0, 0, S, S, studio.buf);
    } finally {
      renderer.setRenderTarget(prev.target);
      renderer.toneMappingExposure = prev.exposure; renderer.autoClear = prev.autoClear; renderer.setClearColor(prev.clear, prev.alpha);
      unstage();
    }
    // the target's rows run bottom-up
    const out = document.createElement('canvas'); out.width = out.height = S;
    const g = out.getContext('2d'), img = g.createImageData(S, S), row = S * 4;
    for (let y = 0; y < S; y++) img.data.set(studio.buf.subarray((S - 1 - y) * row, (S - y) * row), y * row);
    g.putImageData(img, 0, 0);
    return out;
  }

  const draw = (canvas, src) => { if (src) canvas.getContext('2d')?.drawImage(src, 0, 0, canvas.width, canvas.height); };

  function step() {
    scheduled = false;
    if (renderer.getContext().isContextLost?.()) return;   // tried again when a card next asks
    const [key, job] = waiting.entries().next().value || [];
    if (!key) return;
    waiting.delete(key);
    if (actors.vehicles[job.spec.mode]?.pending) { waiting.set(key, job); setTimeout(schedule, 150); return; }   // its model is still on its way
    let pic = null;
    try { pic = render(job.spec); } catch (e) { console.warn('thumbnail', key, e); }
    cache.set(key, pic);
    for (const c of job.canvases) draw(c, pic);
    schedule();
  }
  function schedule() { if (!scheduled && waiting.size) { scheduled = true; raf(step); } }

  return {
    /** Draw the picture for `spec` into `canvas`: now when it is cached, else once it has been rendered. */
    paint(canvas, spec) {
      const key = thumbKey(spec);
      if (cache.has(key)) { draw(canvas, cache.get(key)); return; }
      const job = waiting.get(key) || { spec, canvases: new Set() };
      job.canvases.add(canvas); waiting.set(key, job);
      schedule();
    },
    get size() { return cache.size; },
  };
}
