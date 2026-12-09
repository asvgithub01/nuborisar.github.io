import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { A } from './assets.js';
import { parseMesh, smoothNormals } from './dani.js';
import { clamp } from './util.js';

// Criatura. A cuatro patas usa el modelo escaneado (Meshy) con el esqueleto y las animaciones hechas en Blender
// (galope, acecho, aullido, salto de ataque y dos posturas agachadas), sacadas con tools/quad-export.py.
// Cuando se yergue para escuchar se cambia al modelo de pie: el de cuatro patas se alza sobre las traseras, el de pie
// arranca doblado hacia delante y se funden uno en otro a mitad del gesto.
const RAW = { pelvis: [0.10, 0.80, -0.28], chest: [-0.06, 0.86, -0.03], neck: [-0.2, 0.95, 0.33], eyeR: [-0.306, 1.036, 0.617], eyeL: [-0.204, 1.039, 0.619] };
const YAW = 0.435, cy = Math.cos(YAW), sy = Math.sin(YAW), rot = ([x, y, z]) => [x * cy + z * sy, y, -x * sy + z * cy];
const OX = (rot(RAW.pelvis)[0] + rot(RAW.chest)[0] + rot(RAW.neck)[0]) / 3, OZ = (rot(RAW.pelvis)[2] + rot(RAW.neck)[2]) / 2;
const FEET_Z = -0.5, STAND_Z = -0.38;
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

let shared;
function build() {
  if (shared) return shared; const { pos, uv, idx, n } = parseMesh(A.quad.buf), tex = A.quad.tex, R = A.quad.rig, NB = R.bones.length, an = new Float32Array(A.quad.anim), sk = new Uint8Array(A.quad.skin);
  // de ejes de Blender (z arriba) a los del juego (y arriba)
  const conv = (a) => { for (let i = 0; i < a.length; i += 7) { let y = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = -y; y = a[i + 4]; a[i + 4] = a[i + 5]; a[i + 5] = -y; } };
  const rest = Float32Array.from(R.rest); conv(rest); conv(an); rest[1] += R.off;
  // la raíz no se mueve por el suelo (lo hace el juego): se guarda cuánto avanza cada fotograma y solo se le deja la altura
  const CL = {}; let o = 0;
  for (const c of R.clips) { const fwd = new Float32Array(c.frames), x0 = an[o * NB * 7], z0 = an[o * NB * 7 + 2];
    for (let f = 0; f < c.frames; f++) { const k = (o + f) * NB * 7; fwd[f] = Math.hypot(an[k] - x0, an[k + 2] - z0); an[k] = rest[0]; an[k + 1] += R.off; an[k + 2] = rest[2]; for (let j = 3; j < 7; j++) an[k + j] = rest[j]; }
    CL[c.n] = { o, n: c.frames, fwd }; o += c.frames; }
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { si[i * 4 + k] = sk[i * 8 + k]; sw[i * 4 + k] = sk[i * 8 + 4 + k] / 255; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, idx, n), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.MeshStandardMaterial({ map: tex.d, normalMap: tex.n, roughnessMap: tex.r, roughness: 1, metalness: 0, color: 0xb8b8b8, emissive: 0x070605, side: THREE.DoubleSide, alphaHash: true });
  const mt = A.monster.tex, smat = new THREE.MeshStandardMaterial({ map: mt.d, normalMap: mt.n, roughnessMap: mt.r, roughness: 1, metalness: 0, color: 0xb8b8b8, emissive: 0x070605, alphaHash: true });
  return shared = { geo, mat, smat, rest, an, CL, NB, bones: R.bones, eyeMat: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.15, 0.05) }) };
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), AXX = new THREE.Vector3(1, 0, 0), AXY = new THREE.Vector3(0, 1, 0), AXZ = new THREE.Vector3(0, 0, 1);

// ---------- modelo de pie (esqueleto de Mixamo en T): se coloca por código apuntando cada hueso a una dirección ----------
function makeStand(S) {
  const sc = SkeletonUtils.clone(A.monster.scene), SR = new THREE.Group(); SR.add(sc); let mesh; sc.traverse((o) => { if (o.isSkinnedMesh) mesh = o; }); sc.scale.setScalar(1 / mesh.scale.x);   // el modelo viene en centímetros
  mesh.material = S.smat.clone(); mesh.castShadow = true; mesh.frustumCulled = false;
  const B = {}; sc.traverse((o) => { if (o.name.startsWith('mixamorig')) B[o.name.slice(9)] = o; if (o.name === 'headfront') B.front = o; });
  SR.updateMatrixWorld(true);
  // de pie sobre el suelo y mirando a +z
  let up = B.Head.getWorldPosition(new THREE.Vector3()).sub(B.Hips.getWorldPosition(_v)).normalize(); SR.quaternion.setFromUnitVectors(up, AXY); SR.updateMatrixWorld(true);
  const f = B.front.getWorldPosition(new THREE.Vector3()).sub(B.Head.getWorldPosition(_v)).setY(0).normalize(); SR.quaternion.premultiply(_q.setFromUnitVectors(f, AXZ)); SR.updateMatrixWorld(true);
  const wp = (b) => b.getWorldPosition(new THREE.Vector3()), unit = B.Hips.parent.getWorldScale(new THREE.Vector3()).y;
  SR.position.set(-wp(B.Hips).x, -Math.min(wp(B.LeftToeBase).y, wp(B.RightToeBase).y) + 0.02, STAND_Z - wp(B.Hips).z); SR.updateMatrixWorld(true);
  const side = wp(B.LeftArm).x > 0 ? 1 : -1;
  // reposo de cada hueso: su giro y hacia dónde sale su hijo
  const kid = { Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', Head: 'HeadTop_End' };
  for (const s of ['Left', 'Right']) Object.assign(kid, { [s + 'Arm']: s + 'ForeArm', [s + 'ForeArm']: s + 'Hand', [s + 'UpLeg']: s + 'Leg', [s + 'Leg']: s + 'Foot', [s + 'Foot']: s + 'ToeBase' });
  const rest = {}; for (const k in kid) rest[k] = { q: B[k].quaternion.clone(), r: B[kid[k]].position.clone().normalize() };
  const hip0 = B.Hips.position.clone(), hipW = wp(B.Hips), L = { th: wp(B.LeftUpLeg).distanceTo(wp(B.LeftLeg)), sh: wp(B.LeftLeg).distanceTo(wp(B.LeftFoot)), an: wp(B.LeftFoot).y, up: wp(B.LeftUpLeg).y };
  const footDir = {}; for (const s of ['Left', 'Right']) footDir[s] = wp(B[s + 'ToeBase']).sub(wp(B[s + 'Foot'])).normalize();
  const hipPQ = B.Hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  // giro acumulado de un hueso dentro de la criatura (hasta SR incluido)
  const wq = (o, out) => { out.identity(); for (let p = o; p && p !== SR.parent; p = p.parent) out.premultiply(p.quaternion); return out; };
  const aim = (k, x, y, z) => { const b = B[k], r = rest[k]; wq(b.parent, _q); _d.set(x, y, z).normalize(); _v.copy(r.r).applyQuaternion(r.q).applyQuaternion(_q); _q2.setFromUnitVectors(_v, _d); b.quaternion.copy(_q).invert().multiply(_q2).multiply(_q).multiply(r.q); };
  // ojos (solo en infrarrojo)
  const eyes = []; for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), S.eyeMat); const p = wp(B.front); p.x += s * 0.034; p.z -= 0.012; B.Head.worldToLocal(p); e.position.copy(p); e.scale.setScalar(1 / B.Head.getWorldScale(_v).y); B.Head.add(e); e.visible = false; eyes.push(e); }
  // f: doblado hacia delante (1 al fundirse con el de cuatro patas); r: brazos al frente; h: encorvado
  const pose = (f, r, h, look, tilt, time, ph) => {
    const br = Math.sin(time * 1.7 + ph), t1 = 0.32 + 0.8 * f, t2 = 0.3 + 0.75 * f, lean = 0.2 + 0.2 * h + 0.7 * f - 0.15 * r + 0.012 * br;
    // caderas: bajan lo que acortan las piernas dobladas y se echan atrás al doblarse
    const drop = L.up - (L.an + L.th * Math.cos(t1) * 0.99 + L.sh * Math.cos(t2));
    _v.set(0, -drop, -0.2 * f + 0.05).applyQuaternion(hipPQ).divideScalar(unit); B.Hips.position.copy(hip0).add(_v);
    for (const s of ['Left', 'Right']) { const sd = (s === 'Left' ? 1 : -1) * side;
      aim(s + 'UpLeg', sd * 0.16, -Math.cos(t1), Math.sin(t1)); aim(s + 'Leg', sd * 0.02, -Math.cos(t2), -Math.sin(t2)); const fd = footDir[s]; aim(s + 'Foot', fd.x, fd.y, fd.z); }
    aim('Spine', 0, Math.cos(lean), Math.sin(lean)); aim('Spine1', 0, Math.cos(lean + 0.12), Math.sin(lean + 0.12)); aim('Spine2', 0, Math.cos(lean + 0.25), Math.sin(lean + 0.25));
    const na = lean * 0.45 + 0.25; aim('Neck', 0, Math.cos(na), Math.sin(na)); const ha = 0.12 + 0.25 * f; aim('Head', 0, Math.cos(ha), Math.sin(ha));
    B.Head.quaternion.multiply(_q.setFromEuler(_e.set(0, look * 0.8, tilt)));
    for (const s of ['Left', 'Right']) { const sd = (s === 'Left' ? 1 : -1) * side, sw = 0.03 * Math.sin(time * 1.3 + sd + ph);
      _v2.set(sd * 0.24, -0.95, 0.14 + 0.55 * f + sw).normalize().lerp(_v.set(sd * 0.12, -0.1, 1), r); aim(s + 'Arm', _v2.x, _v2.y, _v2.z);
      _v2.set(sd * 0.04, -0.9, 0.3 + 0.7 * f + sw).normalize().lerp(_v.set(-sd * 0.06, 0.12, 1), r); aim(s + 'ForeArm', _v2.x, _v2.y, _v2.z); }
  };
  return { g: SR, mesh, eyes, pose };
}

export function makeCreature() {
  const S = build(), NB = S.NB, mesh = new THREE.SkinnedMesh(S.geo, S.mat.clone()); mesh.castShadow = true; mesh.frustumCulled = false;
  const bones = S.bones.map((b, i) => { const o = new THREE.Bone(); o.name = b.n; o.position.fromArray(S.rest, i * 7); o.quaternion.fromArray(S.rest, i * 7 + 3); return o; });
  S.bones.forEach((b, i) => { if (b.p >= 0) bones[b.p].add(bones[i]); }); mesh.add(bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
  const BN = Object.fromEntries(S.bones.map((b, i) => [b.n, i]));
  // g (la criatura) > piv (se alza y vuelca sobre las patas traseras) > inner (endereza el escaneo, que viene girado) > malla
  const g = new THREE.Group(), piv = new THREE.Group(), inner = new THREE.Group(); piv.position.set(0, 0.04, FEET_Z); inner.position.set(-OX, -0.04, -OZ - FEET_Z); inner.rotation.y = YAW; inner.add(mesh); piv.add(inner); g.add(piv);
  const stand = makeStand(S); g.add(stand.g); stand.g.visible = false;
  // ojos (solo visibles en infrarrojo), anclados a la cabeza
  const eyes = [...stand.eyes], head = bones[BN.Cabeza]; for (const k of ['eyeL', 'eyeR']) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), S.eyeMat); e.position.fromArray(RAW[k]); head.worldToLocal(e.position); head.add(e); e.visible = false; eyes.push(e); }
  const C = { g, mesh, stand, bones, eyes, anim: 'idle', up: 1, u: 1, speed: 0, ph: Math.random() * 6.28, hunch: 0.5, lunge: 0, tilt: 0, reach: 0, look: 0, squat: 0, sq: 0, mouth: 0, die: 0, dd: 0, one: null, root: 0, pw: Math.random() * 200, pg: Math.random() * 20 };
  const P0 = new Float32Array(NB * 7), P1 = new Float32Array(NB * 7); let lastX = null, lastZ = 0;
  // fotograma t (con decimales) de una animación; en bucle el último fotograma es igual al primero
  const samp = (name, t, loop, out) => { const c = S.CL[name], a = S.an; let f = loop ? ((t % (c.n - 1)) + c.n - 1) % (c.n - 1) : clamp(t, 0, c.n - 1); const f0 = Math.floor(f), f1 = Math.min(c.n - 1, f0 + 1), k = f - f0, o0 = (c.o + f0) * NB * 7, o1 = (c.o + f1) * NB * 7;
    for (let i = 0; i < NB * 7; i += 7) { for (let j = 0; j < 3; j++) out[i + j] = a[o0 + i + j] + (a[o1 + i + j] - a[o0 + i + j]) * k;
      const s = a[o0 + i + 3] * a[o1 + i + 3] + a[o0 + i + 4] * a[o1 + i + 4] + a[o0 + i + 5] * a[o1 + i + 5] + a[o0 + i + 6] * a[o1 + i + 6] < 0 ? -1 : 1; for (let j = 3; j < 7; j++) out[i + j] = a[o0 + i + j] + (a[o1 + i + j] * s - a[o0 + i + j]) * k; }
    return c.fwd[f0] + (c.fwd[f1] - c.fwd[f0]) * k; };
  const blend = (a, b, w) => { if (w <= 0) return; for (let i = 0; i < NB * 7; i += 7) { for (let j = 0; j < 3; j++) a[i + j] += (b[i + j] - a[i + j]) * w; const s = a[i + 3] * b[i + 3] + a[i + 4] * b[i + 4] + a[i + 5] * b[i + 5] + a[i + 6] * b[i + 6] < 0 ? -1 : 1; for (let j = 3; j < 7; j++) a[i + j] += (b[i + j] * s - a[i + j]) * w; } };
  C.setAnim = (n) => { C.anim = n; C.up = n === 'idle' ? 1 : 0; };
  // lanza una animación de una vez (fotogramas f0..f1 a 30 por segundo × rate); C.root da lo que avanza la raíz en cada tick
  C.play = (clip, f0, f1, rate = 1) => { C.one = { clip, f0, len: f1 - f0, t: 0, rate, fw: 0 }; };
  C.tick = (dt, time) => {
    const gx = g.position.x, gz = g.position.z; if (lastX !== null && dt > 1e-4) { const sp = Math.min(9, Math.hypot(gx - lastX, gz - lastZ) / dt); C.speed += (sp - C.speed) * Math.min(1, dt * 8); } lastX = gx; lastZ = gz; if (C.fixSpeed !== undefined) C.speed = C.fixSpeed;
    C.sq += (C.squat - C.sq) * Math.min(1, dt * 3.5); C.dd += (C.die - C.dd) * Math.min(1, dt * 4.5);
    const sq = C.sq, dd = C.dd, rise = clamp(C.lunge * 1.2 + C.reach, 0, 1), ut = C.die ? 0 : Math.max(C.up, rise) * (1 - sq);
    C.u += clamp(ut - C.u, -dt * (C.die ? 5 : 2.4), dt * (rise > 0 ? 4 : 1.9)); const U = C.u; C.root = 0;
    const fq = sm((0.62 - U) / 0.24), fs = 1 - fq;   // cuánto se ve cada modelo
    mesh.visible = fq > 0.01; stand.g.visible = fs > 0.01; mesh.material.opacity = fq; stand.mesh.material.opacity = fs;
    if (mesh.visible) {
      // andar (acecho) y correr (galope) según la velocidad; parado se queda a medio paso respirando
      const wg = sm((C.speed - 1.9) / 1.6); C.pw += dt * 30 * C.speed / 0.8; C.pg += dt * 30 * Math.max(0.7, C.speed / 4.6);
      samp('acecho', C.pw, true, P0); if (wg > 0) { samp('galope', C.pg, true, P1); blend(P0, P1, wg); }
      const low = Math.max(sq, dd); if (low < 1) { samp('agachado', 0, false, P1); blend(P0, P1, clamp((C.hunch - 0.5) * 0.9, 0, 0.7) * (1 - low)); } if (low > 0) { samp('dormido', 0, false, P1); blend(P0, P1, low); }
      const o = C.one; if (o) { o.t += dt * 30 * o.rate; const fw = samp(o.clip, o.f0 + o.t, false, P1); C.root = fw - o.fw; o.fw = fw; blend(P0, P1, clamp(Math.min(o.t / 4, (o.len - o.t) / 6), 0, 1) * (1 - dd)); if (o.t >= o.len) C.one = null; }
      for (let i = 0; i < NB; i++) { const b = bones[i]; b.position.fromArray(P0, i * 7); b.quaternion.fromArray(P0, i * 7 + 3).normalize(); }
      // cabeza: mirar a los lados (giro vertical en el mundo) y ladearla; respiración en el tórax; mandíbula
      const lk = C.look + (1 - low) * 0.2 * Math.sin(time * 0.7 + C.ph);
      if (Math.abs(lk) > 0.002 || C.tilt) { _q.identity(); for (let i = 0; i <= BN['Cuello.02']; i++) _q.multiply(bones[i].quaternion); _q2.setFromAxisAngle(AXY, lk * 0.9); _q3.copy(_q).invert().multiply(_q2).multiply(_q); head.quaternion.premultiply(_q3); head.quaternion.multiply(_q2.setFromAxisAngle(AXZ, C.tilt)); }
      bones[BN.Torax].quaternion.multiply(_q.setFromAxisAngle(AXX, 0.014 * Math.sin(time * 1.7 + C.ph)));
      if (C.mouth) bones[BN.Mandibula].quaternion.multiply(_q.setFromAxisAngle(AXX, C.mouth * 0.5));
      // se alza sobre las patas traseras mientras se funde con el modelo de pie; muerto, vuelca de lado
      piv.rotation.set(-sm(U / 0.62) * 0.62, 0, dd * 1.4); piv.position.y = 0.04 + dd * 0.16;
    }
    if (stand.g.visible) stand.pose(sm((1 - U) / 0.55), clamp(C.lunge * 1.35 + C.reach, 0, 1), C.hunch, C.look, C.tilt, time, C.ph);
  };
  C.showEyes = (v) => eyes.forEach((e) => e.visible = v);
  return C;
}
