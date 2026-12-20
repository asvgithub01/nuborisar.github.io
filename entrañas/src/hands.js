import * as THREE from 'three';
import { A } from './assets.js';
import { parseMesh, smoothNormals } from './dani.js';

// Antebrazos de Dani en primera persona: modelo escaneado (Meshy) sin huesos, con la mano abierta y el antebrazo a lo largo de +y.
// Aquí se le monta el esqueleto (antebrazo, muñeca, tres falanges por dedo y pulgar) y se cierra la mano por código sobre lo que lleve.
// Articulaciones medidas sobre la mano derecha (m). El dorso mira a +z, la palma a -z y el pulgar queda hacia -x. La izquierda es la misma malla en espejo.
const J = { fore: [0.095, 0, 0], hand: [0.097, 0.205, 0.008],
  i1: [0.070, 0.285, 0.008], i2: [0.068, 0.325, 0.009], i3: [0.068, 0.348, 0.009], i4: [0.068, 0.372, 0.009],
  m1: [0.096, 0.288, 0.010], m2: [0.096, 0.332, 0.012], m3: [0.096, 0.358, 0.012], m4: [0.096, 0.382, 0.012],
  r1: [0.120, 0.283, 0.010], r2: [0.121, 0.326, 0.011], r3: [0.121, 0.351, 0.011], r4: [0.121, 0.374, 0.011],
  p1: [0.143, 0.281, 0.003], p2: [0.147, 0.307, 0.001], p3: [0.149, 0.325, 0.001], p4: [0.150, 0.342, 0.000],
  t1: [0.072, 0.213, -0.006], t2: [0.045, 0.250, -0.022], t3: [0.033, 0.275, -0.036], t4: [0.025, 0.300, -0.036] };
const FING = ['i', 'm', 'r', 'p'];
// huesos: [nombre, padre]
const DEF = [['fore', null], ['hand', 'fore'], ['t1', 'hand'], ['t2', 't1'], ['t3', 't2']]; for (const f of FING) DEF.push([f + 1, 'hand'], [f + 2, f + 1], [f + 3, f + 2]);
const BI = Object.fromEntries(DEF.map((d, i) => [d[0], i]));
// tramos para repartir los pesos: [hueso, desde, hasta, radio]
const SEG = [['fore', J.fore, [0.097, 0.185, 0.008], 0.036], ['hand', J.hand, J.i1, 0.024], ['hand', J.hand, J.m1, 0.024], ['hand', J.hand, J.r1, 0.024], ['hand', J.hand, J.p1, 0.022], ['hand', J.i1, J.p1, 0.016],
  ['t1', J.t1, J.t2, 0.02], ['t2', J.t2, J.t3, 0.013], ['t3', J.t3, J.t4, 0.011]];
for (const f of FING) { const r = f === 'p' ? 0.0085 : 0.0105; SEG.push([f + 1, J[f + 1], J[f + 2], r], [f + 2, J[f + 2], J[f + 3], r * 0.95], [f + 3, J[f + 3], J[f + 4], r * 0.9]); }
const segD = (x, y, z, a, b) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz))); return Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t, z - a[2] - uz * t); };
// eje sobre el que se dobla el pulgar (perpendicular a él y al dorso)
const TA = new THREE.Vector3(-0.7, -0.44, 0).normalize(), AXY = new THREE.Vector3(0, 1, 0), AXZ = new THREE.Vector3(0, 0, 1), AXX = new THREE.Vector3(1, 0, 0), _q = new THREE.Quaternion();

// en la cueva casi no les llega luz (el foco de la linterna nace por delante): llevan un brillo propio que el jugador sube o baja con la luz que tenga
const MATS = []; export const setGlow = (k) => { for (const m of MATS) m.emissiveIntensity = k; };
// y un tope a la luz directa: con la llama de la antorcha (o el mechero) a un palmo, la mano y el arma se quemaban en blanco
export const capLight = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float mx = max(reflectedLight.directDiffuse.r, max(reflectedLight.directDiffuse.g, reflectedLight.directDiffuse.b)); if (mx > 0.75) reflectedLight.directDiffuse *= 0.75 / mx; float ms = max(reflectedLight.directSpecular.r, max(reflectedLight.directSpecular.g, reflectedLight.directSpecular.b)); if (ms > 0.5) reflectedLight.directSpecular *= 0.5 / ms; }'); };
// El rebote del haz llega desde arriba de la mano. Modular el relleno con
// la normal de piel y metal para no borrar el volumen de dedos y nudillos.
const bounce = shader => {
  capLight(shader);
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
    #include <emissivemap_fragment>
    float key = max(0.,dot(normal,normalize(vec3(0.52,0.83,0.24))));
    float edge = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
    totalEmissiveRadiance *= 0.23 + 1.24 * key;
    totalEmissiveRadiance += emissive.r * vec3(0.066,0.075,0.09) * edge * (0.25 + key);
  `);
};
const lit = (m) => { m.emissive = m.map ? new THREE.Color(1, 1, 1) : m.color.clone(); m.emissiveMap = m.map; m.emissiveIntensity = 0.06; m.onBeforeCompile = bounce; MATS.push(m); return m; };
export const glowOn = (o) => { o.traverse((m) => { if (m.isMesh && m.material && m.material.isMeshStandardMaterial) m.material = lit(m.material.clone()); }); return o; };
let shared;
function build() {
  if (shared) return shared; const { pos, uv, idx, n } = parseMesh(A.fps.hand), tex = A.fps.handTex;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), nd = new Float32Array(DEF.length), w = new Float32Array(DEF.length);
  for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    nd.fill(99); for (const [b, a, c, r] of SEG) { const d = segD(x, y, z, a, c) / r, k = BI[b]; if (d < nd[k]) nd[k] = d; }
    let m = 99; for (let k = 0; k < nd.length; k++) if (nd[k] < m) m = nd[k];
    for (let k = 0; k < nd.length; k++) { const t = 1 - (nd[k] - m) / 0.4; w[k] = t > 0 ? t * t : 0; }
    let tot = 0; for (let k = 0; k < 4; k++) { let b = 0; for (let j = 1; j < w.length; j++) if (w[j] > w[b]) b = j; si[i * 4 + k] = b; sw[i * 4 + k] = Math.max(0, w[b]); tot += sw[i * 4 + k]; w[b] = -1; } for (let k = 0; k < 4; k++) sw[i * 4 + k] /= tot; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, idx, n), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = lit(new THREE.MeshStandardMaterial({ map: tex.d, normalMap: tex.n, roughnessMap: tex.r, roughness: 1, metalness: 0, side: THREE.DoubleSide }));
  return shared = { geo, mat };
}

// Posturas: c = [nudillo, falange media, punta] en radianes para índice, corazón, anular y meñique; sp = abrir los dedos en abanico;
// t = pulgar [cruzar sobre la palma, acercar a la palma, girar, doblar 1ª, doblar 2ª]; w = muñeca [x, y, z]
export const POSES = {
  open: { c: [[0.08, 0.12, 0.08], [0.1, 0.14, 0.1], [0.12, 0.16, 0.1], [0.16, 0.2, 0.12]], sp: 0, t: [0, 0, 0, 0, 0], w: [0, 0, 0] },
  mango: { c: [[1.4, 1.22, 0.87], [1.45, 1.27, 0.87], [1.5, 1.27, 0.87], [1.55, 1.27, 0.92]], sp: 0, t: [1.1, 0.5, 0, 0.5, 0.7], w: [0, 0, 0] },        // mango fino (hacha)
  tubo: { c: [[1.4, 1.3, 0.9], [1.45, 1.35, 0.9], [1.5, 1.35, 0.9], [1.55, 1.35, 0.95]], sp: 0, t: [1.1, 0.5, 0, 0.5, 0.7], w: [0, 0, 0] },           // tubo grueso (linterna, bote)
  culata: { c: [[0.5, 1.15, 0.5], [1.25, 1.45, 0.7], [1.3, 1.5, 0.75], [1.35, 1.5, 0.8]], sp: 0, t: [0.8, 0.5, 0.3, 0.3, 0.6], w: [0, 0, 0] },          // pistola: índice en el gatillo
  linterna: { c: [[1.4, 1.3, 0.9], [1.45, 1.35, 0.9], [1.5, 1.35, 0.9], [1.55, 1.35, 0.95]], sp: 0, t: [0.7, 0.2, 0, 0.2, 0.2], w: [0, 0, 0] },        // linterna en la palma, pulgar estirado hacia el foco
  bote: { c: [[1.1, 1.0, 0.6], [1.15, 1.05, 0.6], [1.2, 1.05, 0.6], [1.25, 1.05, 0.65]], sp: 0, t: [0.9, 0.4, 0, 0.3, 0.4], w: [0, 0, 0] },              // bote de espray
  pinza: { c: [[0.85, 0.8, 0.5], [0.9, 0.85, 0.5], [0.95, 0.85, 0.5], [1.0, 0.9, 0.55]], sp: 0.6, t: [0.7, 0.5, 0, 0.3, 0.3], w: [0, 0, 0] },            // piedra en la palma
};

// mirror = true: mano izquierda. Devuelve el grupo (origen en el corte del antebrazo), los huesos y `grip`, un ancla en la palma donde colgar lo que lleve.
export function makeHand(mirror = false) {
  const { geo, mat } = build(), bones = {}, list = [];
  for (const [nm, par] of DEF) { const b = new THREE.Bone(); b.name = nm; const p = J[nm], q = par ? J[par] : [0, 0, 0]; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); bones[nm] = b; list.push(b); if (par) bones[par].add(b); }
  const mesh = new THREE.SkinnedMesh(geo, mat); mesh.frustumCulled = false; const inner = new THREE.Group(); inner.add(bones.fore); inner.add(mesh); inner.position.set(-J.fore[0], 0, 0); inner.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(list, list.map((b) => new THREE.Matrix4().makeTranslation(-J[b.name][0], -J[b.name][1], -J[b.name][2]))), new THREE.Matrix4());
  const flip = new THREE.Group(); flip.add(inner); if (mirror) flip.scale.x = -1; const g = new THREE.Group(); g.add(flip);
  // ancla en el centro de la palma, en coordenadas de la malla respecto a la muñeca
  const grip = new THREE.Group(); bones.hand.add(grip);
  const H = { g, mesh, bones, grip, mirror, cur: null };
  H.pose = (P, k = 1) => { const c = H.cur || (H.cur = JSON.parse(JSON.stringify(P))); if (c !== P) { for (let f = 0; f < 4; f++) for (let j = 0; j < 3; j++) c.c[f][j] += (P.c[f][j] - c.c[f][j]) * k; for (let j = 0; j < 5; j++) c.t[j] += (P.t[j] - c.t[j]) * k; for (let j = 0; j < 3; j++) c.w[j] += (P.w[j] - c.w[j]) * k; c.sp += (P.sp - c.sp) * k; }
    FING.forEach((f, i) => { bones[f + 1].rotation.set(-c.c[i][0], 0, (i - 1.5) * -0.1 * c.sp); bones[f + 2].rotation.x = -c.c[i][1]; bones[f + 3].rotation.x = -c.c[i][2]; });
    bones.t1.quaternion.setFromAxisAngle(AXY, -c.t[0]).multiply(_q.setFromAxisAngle(TA, c.t[1])).multiply(_q.setFromAxisAngle(J_T, c.t[2])); bones.t2.quaternion.setFromAxisAngle(TA, c.t[3]); bones.t3.quaternion.setFromAxisAngle(TA, c.t[4]);
    bones.hand.rotation.set(c.w[0], c.w[1], c.w[2]); };
  H.pose(POSES.open); return H;
}
const J_T = new THREE.Vector3(J.t2[0] - J.t1[0], J.t2[1] - J.t1[1], J.t2[2] - J.t1[2]).normalize();

// malla suelta de assets/fps (hacha, linterna) con su material
export function fpsMesh(name, world) { const { pos, uv, idx, n } = parseMesh(A.fps[name]), t = A.fps[name + 'Tex'], geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map: t.d, normalMap: t.n, roughnessMap: t.r, roughness: 1, metalness: 0.2 }); return new THREE.Mesh(geo, world ? m : lit(m)); }   // world: copia para dejar en el suelo, sin el brillo propio de lo que llevas en la mano

// Bengala (modelo del usuario): cuerpo, punta y frente de la punta, las tres piezas con la misma textura. Va a lo largo de z con la punta en -z (z = -0.197).
// Encendida, la punta brilla en rojo.
let flareGeo, flareBody, flareTip, flareFront; const FLARE_TIP = -0.197;
export function flareMesh(on) {
  flareGeo = flareGeo || [0, 1, 2].map((i) => { const { pos, uv, idx } = parseMesh(A.fps['beng' + i]), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals(); return g; });
  const t = A.fps.bengTex, base = () => new THREE.MeshStandardMaterial({ map: t.d, normalMap: t.n, roughnessMap: t.r, roughness: 1, metalness: 0, side: THREE.DoubleSide }); flareBody = flareBody || base();
  if (on && !flareTip) { flareTip = base(); flareTip.emissive.setRGB(1, 0.017, 0.005); flareTip.emissiveIntensity = 3; flareFront = base(); flareFront.emissive.setRGB(1, 0.15, 0.035); flareFront.emissiveIntensity = 5; }
  const g = new THREE.Group(), tip = on ? flareTip : flareBody, front = on ? flareFront : flareBody;
  g.add(new THREE.Mesh(flareGeo[0], flareBody), new THREE.Mesh(flareGeo[1], tip), new THREE.Mesh(flareGeo[2], front)); g.userData.tip = FLARE_TIP; return g;
}
