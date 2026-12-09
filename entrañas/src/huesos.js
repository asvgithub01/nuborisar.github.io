import * as THREE from 'three';
import { A } from './assets.js';
import { parseMesh, smoothNormals } from './dani.js';

// Huesos del nido (modelos del usuario, Meshy, reducidos con tools/glb-pack.mjs): fémur entero y partido, costilla, vértebra y dos cráneos.
// Los montones se dibujan con instancias (una malla por tipo de hueso y zona) para que cientos de huesos sean media docena de llamadas.
const geos = {}, mats = {};
function geo(k) { if (geos[k]) return geos[k]; const { pos, uv, idx, n } = parseMesh(A.huesos[k].buf), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, idx, n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingBox(); return geos[k] = g; }
const mat = (k) => mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ map: A.huesos[k].tex, color: 0xb8b0a0, roughness: 0.85, metalness: 0 }));
// tipo, hasta qué tirada sale, giro para dejarlo tumbado, altura del centro sobre el suelo, tamaño
const KINDS = [['femur_entero', 0.26, Math.PI / 2, 0.04, 1], ['femur_partido', 0.46, Math.PI / 2, 0.035, 1], ['costilla', 0.78, Math.PI / 2, 0.05, 1.35], ['vertebra', 1.01, 0, 0.02, 1.15]];
const fields = new Map(), CAP = 260, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
let sk = 0;
export function skull() { const k = sk++ % 3 === 2 ? 'craneo_roto' : 'craneo_entero', m = new THREE.Mesh(geo(k), mat(k)), g = new THREE.Group(); m.position.y = 0.01; m.castShadow = true; m.receiveShadow = true; g.add(m); return g; }
export function bonePile(W, x, z, n = 8, r = 1) {
  const key = Math.round(x / 30) + ':' + Math.round(z / 30); let f = fields.get(key);
  if (!f || f.scene !== W.scene) { f = { scene: W.scene, im: KINDS.map(([k]) => { const im = new THREE.InstancedMesh(geo(k), mat(k), CAP); im.count = 0; im.castShadow = true; im.receiveShadow = true; W.scene.add(im); return im; }) }; fields.set(key, f); }
  for (let i = 0; i < n; i++) { const p = W.rng(), s = 0.85 + W.rng() * 0.3, bx = x + (W.rng() - 0.5) * r * 2, lean = (W.rng() - 0.5) * 0.5, bz = z + (W.rng() - 0.5) * r * 2, tilt = (W.rng() - 0.5) * 0.4, yaw = W.rng() * 6.28;   // siete tiradas por hueso, las mismas que antes, para no mover el resto del mundo
    const ki = KINDS.findIndex(q => p < q[1]), [, , flat, h, size] = KINDS[ki], im = f.im[ki]; if (im.count >= CAP) continue;
    E.set(flat + tilt, yaw, lean, 'YXZ'); Q.setFromEuler(E); V.set(bx, W.floorY(bx, bz) + h * s * size, bz); S.setScalar(s * size); M.compose(V, Q, S); im.setMatrixAt(im.count++, M); im.instanceMatrix.needsUpdate = true; im.boundingSphere = null; }
}
