// Loads what the actors need from files: the villagers' drawings (the far view and the talk dialog's portraits: one small
// sheet made by tools/3d/shrink.py) and the two pokju car models (public/models). The cars come after the first picture:
// they are a megabyte, and most explorers start on foot. The player's characters, the bicycle and the near villagers are
// sculpted in code (world/figure).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PEOPLE_CELLS, PEOPLE_SIZE } from '../assets/people-cells.js';

const PEOPLE = new URL('../assets/people.webp', import.meta.url).href;
const BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || './';

const image = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image ' + src)); i.src = src; });

export function sheetTexture(picture) {
  const t = new THREE.Texture(picture); t.needsUpdate = true;
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}

/** One car model's scene ('car' | 'supercar'), or null when it did not arrive. */
export async function loadCar(name) {
  try { return (await new GLTFLoader().loadAsync(`${BASE}models/${name}.glb`)).scene; } catch { return null; }
}

/** {people: {texture, size, cells}}; cells: a villager's sprite name -> [x, y, w, h] on the sheet. */
export async function loadActorAssets() {
  const picture = await image(PEOPLE);
  return { people: { texture: sheetTexture(picture), size: PEOPLE_SIZE, cells: PEOPLE_CELLS } };
}
