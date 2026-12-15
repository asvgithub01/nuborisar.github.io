import * as THREE from 'three';
import { A } from './assets.js';
import { parseMesh, smoothNormals } from './dani.js';

// Atrezo y objetos del usuario (Meshy), preparados con tools/fbx-pack.py y tools/fbx-tex.mjs en assets/props/:
// cada malla viene centrada en x/z, apoyada en y = 0 y con el lado mayor de 1 m, así que la escala es directamente su tamaño en metros.
const geos = {}, mats = {};
export const hasProp = (k) => !!(A.props && A.props[k]);
export function propGeo(k) { if (geos[k]) return geos[k]; const { pos, uv, idx, n } = parseMesh(A.props[k].buf), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, idx, n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return geos[k] = g; }
export function propMat(k, opts) { if (!opts && mats[k]) return mats[k]; const t = A.props[k].tex, m = new THREE.MeshStandardMaterial({ map: t.d, normalMap: t.n, roughnessMap: t.r, roughness: 1, metalness: 0, ...opts }); if (!opts) mats[k] = m; return m; }
// copia de un modelo con su lado mayor de `size` metros; el origen queda en el centro de su base
export function prop(k, size = 1, opts) { const m = new THREE.Mesh(propGeo(k), propMat(k, opts)); m.scale.setScalar(size); m.castShadow = true; m.receiveShadow = true; return m; }
