import * as THREE from 'three';
import { A } from './assets.js';
import { parseMesh, smoothNormals } from './dani.js';

// Sheriff Blackwood (modelo del usuario, Meshy): el cuerpo en el suelo («caido», con su revólver) sale de tools/sheriff-muerto.py; el sheriff vivo es el animado de más abajo.
// «guarda» es el otro modelo del usuario: el agente muerto junto al lago, el del revólver oxidado.
const geos = {}, mats = {};
function geo(k) {
  if (geos[k]) return geos[k]; const { pos, uv, idx, n } = parseMesh(A.sheriff[k]), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, idx, n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingBox(); return geos[k] = g;
}
const mat = (k) => mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ map: A.sheriff[k].d, normalMap: A.sheriff[k].n, roughnessMap: A.sheriff[k].r, roughness: 1, metalness: 0 }));
export const hasSheriff = () => !!(A.sheriff && A.sheriff.caido && A.sheriff.tex && A.sheriff.tex.d);

// ---- sheriff animado: las cinco animaciones del usuario (asomarse, mirar, erguirse, desenfundar, caer), sacadas con tools/sheriff-anim.py.
// Cada fotograma trae, por hueso, la matriz de piel ya en ejes del juego; el revólver es un «hueso» más (todo ceros mientras está enfundado).
// La piel se calcula aquí, vértice a vértice: es poca malla, solo sale en una escena, y así la escena puede deformar después la figura.
export const hasActor = () => !!(A.sheriff && A.sheriff.anim);
export function sheriffActor() {
  const S = A.sheriff.anim, R = S.rig, NB = R.bones.length, N12 = NB * 12, an = new Float32Array(S.anim), sk = new Uint8Array(S.skin), fps = R.fps;
  const mk = (buf, tex, nor) => { const { pos, uv, idx, n } = parseMesh(buf), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, idx, n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, normalMap: nor || null, roughness: 0.85, metalness: 0 })); m.frustumCulled = false; return { m, rest: Float32Array.from(pos), n }; };
  const body = mk(S.mesh, S.tex.d, S.tex.n), gun = mk(S.arma, S.tex.g), CL = {}; let o = 0; for (const c of R.clips) { CL[c.n] = { o, n: c.frames, dur: (c.frames - 1) / fps }; o += c.frames; }
  const M = new Float32Array(N12), g0 = (NB - 1) * 12; let first = true;
  const X = { body: body.m, gun: gun.m, clips: CL, n: body.n, gn: gun.n, local: new Float32Array(body.n * 3), gunLocal: new Float32Array(gun.n * 3), gunOn: false };
  // postura: segundo t de un clip; mix < 1 la funde con la que había (para no saltar al cambiar de clip)
  X.pose = (clip, t, mix = 1) => { const c = CL[clip], f = Math.max(0, Math.min(c.n - 1, t * fps)), i0 = Math.floor(f), i1 = Math.min(c.n - 1, i0 + 1), k = f - i0, a = (c.o + i0) * N12, b = (c.o + i1) * N12, w = first ? 1 : mix; first = false;
    for (let i = 0; i < N12; i++) { const v = an[a + i] + (an[b + i] - an[a + i]) * k; M[i] += (v - M[i]) * (i >= g0 ? 1 : w); } X.gunOn = Math.abs(M[g0]) + Math.abs(M[g0 + 1]) + Math.abs(M[g0 + 2]) > 0.3; };
  X.skin = () => { const L = X.local, r = body.rest;
    for (let i = 0, p = 0; i < body.n; i++, p += 3) { const x = r[p], y = r[p + 1], z = r[p + 2]; let ox = 0, oy = 0, oz = 0; for (let j = 0; j < 4; j++) { const w = sk[i * 8 + 4 + j]; if (!w) continue; const m = sk[i * 8 + j] * 12, ww = w / 255; ox += ww * (M[m] * x + M[m + 1] * y + M[m + 2] * z + M[m + 3]); oy += ww * (M[m + 4] * x + M[m + 5] * y + M[m + 6] * z + M[m + 7]); oz += ww * (M[m + 8] * x + M[m + 9] * y + M[m + 10] * z + M[m + 11]); } L[p] = ox; L[p + 1] = oy; L[p + 2] = oz; }
    if (X.gunOn) { const GL = X.gunLocal, q = gun.rest, m = g0; for (let i = 0, p = 0; i < gun.n; i++, p += 3) { const x = q[p], y = q[p + 1], z = q[p + 2]; GL[p] = M[m] * x + M[m + 1] * y + M[m + 2] * z + M[m + 3]; GL[p + 1] = M[m + 4] * x + M[m + 5] * y + M[m + 6] * z + M[m + 7]; GL[p + 2] = M[m + 8] * x + M[m + 9] * y + M[m + 10] * z + M[m + 11]; } } };
  // dónde queda un hueso: en la postura actual o (con clip y t) en un fotograma concreto
  X.bone = (name, out, clip, t) => { const h = R.heads[name], b = R.bones.indexOf(name) * 12, D = clip ? an : M, m = clip ? (CL[clip].o + Math.max(0, Math.min(CL[clip].n - 1, Math.round(t * fps)))) * N12 + b : b; return out.set(D[m] * h[0] + D[m + 1] * h[1] + D[m + 2] * h[2] + D[m + 3], D[m + 4] * h[0] + D[m + 5] * h[1] + D[m + 6] * h[2] + D[m + 7], D[m + 8] * h[0] + D[m + 9] * h[1] + D[m + 10] * h[2] + D[m + 11]); };
  return X;
}
// de pie en el origen, mirando a +z, 1,8 m de alto
// el cuerpo en el suelo: ya viene tumbado, con el revólver (pieza aparte, «arma») en la mano derecha
export function sheriffBody() { const g = new THREE.Group(), m = new THREE.Mesh(geo('caido'), mat('tex')), a = new THREE.Mesh(geo('caidoArma'), new THREE.MeshStandardMaterial({ map: A.sheriff.atex, roughness: 0.45, metalness: 0.6 })); m.castShadow = a.castShadow = true; m.receiveShadow = true; a.name = 'arma'; a.geometry.computeBoundingSphere(); g.add(m, a); g.userData.arma = a; return g; }
// tendido boca arriba, con la cabeza en el origen y los pies hacia -z (igual que los excursionistas muertos)
export function guardaBody() {
  const g = geo('guarda'), m = new THREE.Mesh(g, mat('gtex')), hold = new THREE.Group(), H = g.boundingBox.max.y - g.boundingBox.min.y, s = 1.78 / H;
  m.scale.setScalar(s); m.rotation.x = -Math.PI / 2; m.position.set(0, -g.boundingBox.min.z * s + 0.01, 0); m.castShadow = true; m.receiveShadow = true; hold.add(m); return hold;
}
