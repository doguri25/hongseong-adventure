// The many meshes of a vehicle as one: their colours, gloss, metal, light and lacquer go into the vertices, so that the
// whole of it is one draw (and one shader) in place of thirty.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const WHITE = new THREE.Color(1, 1, 1);

// surface: roughness, metalness, own light (0..1 of its colour), lacquer (clearcoat)
export function paintedMaterial(map = null) {
  const m = new THREE.MeshPhysicalMaterial({ map, vertexColors: true, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.08 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec4 surface; varying vec4 vSurface;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSurface = surface;');
    s.fragmentShader = 'varying vec4 vSurface;\n' + s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * vSurface.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * vSurface.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vSurface.z;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  material.clearcoat *= vSurface.w;');
  };
  return m;
}
let plainPaint = null;

/** group: the vehicle, upright and nose toward -Z once its own turn is taken off. keep: materials that stay as they are. */
export function merged(group, keep = null) {
  const turn = group.rotation.clone(), at = group.position.clone(), out = new THREE.Group(), buckets = new Map(), shown = group.visible, c = new THREE.Color();
  group.rotation.set(0, 0, 0); group.position.set(0, 0, 0); group.updateMatrixWorld(true);
  const rootInverse = group.parent ? group.parent.matrixWorld.clone().invert() : new THREE.Matrix4();
  group.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    const m = o.material, kept = keep?.includes(m), src = o.geometry, g = new THREE.BufferGeometry();
    const plain = src.index ? src.toNonIndexed() : src, n = plain.attributes.position.count;
    for (const k of m.map ? ['position', 'normal', 'uv'] : ['position', 'normal']) if (plain.attributes[k]) g.setAttribute(k, plain.attributes[k].clone());
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(rootInverse.clone().multiply(o.matrixWorld));
    if (o.matrixWorld.determinant() < 0) for (const k in g.attributes) { const t = g.attributes[k], s = t.itemSize; for (let i = 0; i < n; i += 3) for (let j = 0; j < s; j++) { const x = t.array[(i + 1) * s + j]; t.array[(i + 1) * s + j] = t.array[(i + 2) * s + j]; t.array[(i + 2) * s + j] = x; } }
    if (!kept) {
      const a = new Float32Array(n * 3), f = new Float32Array(n * 4), own = plain.attributes.color, lit = m.isMeshBasicMaterial ? 1 : 0;
      c.copy(m.color || WHITE); if (m.emissive) c.lerp(m.emissive, Math.min(0.6, m.emissiveIntensity || 0) * (m.emissive.getHex() ? 1 : 0));
      const shine = [m.roughness ?? 0.9, m.metalness ?? 0, lit || (m.emissive?.getHex() ? 0.5 : 0), m.clearcoat ?? 0];
      for (let i = 0; i < n; i++) { a[i * 3] = c.r * (own ? own.getX(i) : 1); a[i * 3 + 1] = c.g * (own ? own.getY(i) : 1); a[i * 3 + 2] = c.b * (own ? own.getZ(i) : 1); f.set(shine, i * 4); }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('surface', new THREE.BufferAttribute(f, 4));
    }
    const key = kept ? m.uuid : m.map?.uuid || '';
    if (!buckets.has(key)) buckets.set(key, { material: kept ? m : m.map ? paintedMaterial(m.map) : (plainPaint ||= paintedMaterial()), list: [] });
    buckets.get(key).list.push(g);
  });
  for (const { material, list } of buckets.values()) { const mesh = new THREE.Mesh(mergeGeometries(list), material); for (const g of list) g.dispose(); out.add(mesh); }
  group.rotation.copy(turn); group.position.copy(at); group.visible = shown; group.updateMatrixWorld(true);
  return out;
}
