import * as THREE from 'three';
import { A } from './assets.js';
import { parseMesh, smoothNormals } from './dani.js';
import { clamp } from './util.js';

// Criatura a cuatro patas: modelo escaneado (Meshy) sin huesos. Aquí se le monta el esqueleto y se anima por código:
// cada mano y cada pie se apoyan en un punto del suelo y el cuerpo avanza sobre ellos; para escuchar se yergue sobre las patas traseras.
// Articulaciones medidas sobre el modelo tal como viene (m): está a medio paso y girado unos 25° respecto a su eje.
const RAW = { pelvis: [0.10, 0.80, -0.28], chest: [-0.06, 0.86, -0.03], neck: [-0.2, 0.95, 0.33], head: [-0.235, 1.02, 0.44], top: [-0.25, 1.09, 0.52],
  shR: [-0.41, 0.88, 0.17], elR: [-0.547, 0.536, 0.021], wrR: [-0.586, 0.144, 0.185], tipR: [-0.763, 0.042, 0.335],
  shL: [0.02, 0.87, 0.31], elL: [0.134, 0.5, 0.419], wrL: [0.08, 0.135, 0.63], tipL: [0.171, 0.04, 0.851],
  hipR: [-0.05, 0.78, -0.33], knR: [-0.275, 0.356, -0.372], anR: [-0.186, 0.156, -0.848], toeR: [-0.35, 0.03, -0.70],
  hipL: [0.25, 0.76, -0.30], knL: [0.426, 0.442, -0.113], anL: [0.724, 0.19, -0.544], toeL: [0.772, 0.05, -0.366],
  eyeR: [-0.306, 1.036, 0.617], eyeL: [-0.204, 1.039, 0.619] };
const YAW = 0.435, FACE = -0.44, cy = Math.cos(YAW), sy = Math.sin(YAW);
const J = {}; for (const k in RAW) { const [x, y, z] = RAW[k]; J[k] = [x * cy + z * sy, y, -x * sy + z * cy]; }
const OX = (J.pelvis[0] + J.chest[0] + J.neck[0]) / 3, OZ = (J.pelvis[2] + J.neck[2]) / 2; for (const k in J) { J[k][0] -= OX; J[k][2] -= OZ; }
// huesos: [nombre, padre, articulación]
const DEF = [['pelvis', null, 'pelvis'], ['chest', 'pelvis', 'chest'], ['neck', 'chest', 'neck'], ['head', 'neck', 'head']];
for (const S of ['L', 'R']) DEF.push(['arm' + S, 'chest', 'sh' + S], ['fore' + S, 'arm' + S, 'el' + S], ['hand' + S, 'fore' + S, 'wr' + S], ['thigh' + S, 'pelvis', 'hip' + S], ['shin' + S, 'thigh' + S, 'kn' + S], ['foot' + S, 'shin' + S, 'an' + S]);
const BI = Object.fromEntries(DEF.map((d, i) => [d[0], i])), JOF = Object.fromEntries(DEF.map((d) => [d[0], d[2]]));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// tramos para repartir los pesos: [hueso, desde, hasta, radio]
const SEG = [['pelvis', mix(J.pelvis, J.chest, -0.7), mix(J.pelvis, J.chest, 0.5), 0.21], ['pelvis', J.pelvis, J.hipL, 0.17], ['pelvis', J.pelvis, J.hipR, 0.17],
  ['chest', mix(J.pelvis, J.chest, 0.5), J.neck, 0.21], ['chest', J.chest, J.shL, 0.15], ['chest', J.chest, J.shR, 0.15],
  ['neck', J.neck, J.head, 0.09], ['head', J.head, mix(J.head, J.top, 1.8), 0.125], ['head', J.head, mix(J.eyeL, J.eyeR, 0.5), 0.11]];
for (const S of ['L', 'R']) SEG.push(['arm' + S, J['sh' + S], J['el' + S], 0.08], ['fore' + S, J['el' + S], J['wr' + S], 0.055], ['hand' + S, J['wr' + S], mix(J['wr' + S], J['tip' + S], 1.3), 0.06],
  ['thigh' + S, J['hip' + S], J['kn' + S], 0.11], ['shin' + S, J['kn' + S], J['an' + S], 0.07], ['foot' + S, J['an' + S], mix(J['an' + S], J['toe' + S], 1.4), 0.06]);
const segD = (x, y, z, a, b) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz))); return Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t, z - a[2] - uz * t); };

let shared;
function build() {
  if (shared) return shared; const { pos, uv, idx, n } = parseMesh(A.quad.buf), tex = A.quad.tex;
  for (let i = 0; i < n; i++) { const x = pos[i * 3], z = pos[i * 3 + 2]; pos[i * 3] = x * cy + z * sy - OX; pos[i * 3 + 2] = -x * sy + z * cy - OZ; }
  // color de la textura: el taparrabos (oscuro) va entero con la pelvis
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(tex.d.image, 0, 0, 512, 512); const px = cx.getImageData(0, 0, 512, 512).data;
  const dark = (i) => { const u = Math.min(511, Math.max(0, Math.floor(uv[i * 2] * 512))), v = Math.min(511, Math.max(0, Math.floor((1 - uv[i * 2 + 1]) * 512))), k = (v * 512 + u) * 4; return px[k] + px[k + 1] + px[k + 2] < 150; };
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), nd = new Float32Array(DEF.length), w = new Float32Array(DEF.length);
  for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (dark(i) && z < J.chest[2] && y > 0.25 && Math.hypot(x - J.pelvis[0], z - J.pelvis[2]) < 0.6) { si[i * 4] = BI.pelvis; sw[i * 4] = 1; continue; }
    nd.fill(99); for (const [b, a, c, r] of SEG) { const d = segD(x, y, z, a, c) / r, k = BI[b]; if (d < nd[k]) nd[k] = d; }
    let m = 99; for (let k = 0; k < nd.length; k++) if (nd[k] < m) m = nd[k];
    for (let k = 0; k < nd.length; k++) { const t = 1 - (nd[k] - m) / 0.45; w[k] = t > 0 ? t * t : 0; }
    let tot = 0; for (let k = 0; k < 4; k++) { let b = 0; for (let j = 1; j < w.length; j++) if (w[j] > w[b]) b = j; si[i * 4 + k] = b; sw[i * 4 + k] = Math.max(0, w[b]); tot += sw[i * 4 + k]; w[b] = -1; } for (let k = 0; k < 4; k++) sw[i * 4 + k] /= tot; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, idx, n), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.MeshStandardMaterial({ map: tex.d, normalMap: tex.n, roughnessMap: tex.r, roughness: 1, metalness: 0, color: 0xb8b8b8, emissive: 0x070605, side: THREE.DoubleSide });
  return shared = { geo, mat, eyeMat: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.15, 0.05) }) };
}

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]), AXX = new THREE.Vector3(1, 0, 0), AXY = new THREE.Vector3(0, 1, 0), AXZ = new THREE.Vector3(0, 0, 1);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3(), Jw = new THREE.Vector3(), T = new THREE.Vector3(), T2 = new THREE.Vector3(), pole = new THREE.Vector3();
const Qp = new THREE.Quaternion(), Qc = new THREE.Quaternion(), Qa = new THREE.Quaternion(), Qf = new THREE.Quaternion(), Qh = new THREE.Quaternion(), Qt = new THREE.Quaternion(), Pp = new THREE.Vector3(), Pc = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
// dos huesos hacia un punto: deja en _c la dirección del primero y en _d la del segundo
const ik = (O, P, l1, l2, pl) => { _d.subVectors(P, O); let L = _d.length(); const max = (l1 + l2) * 0.995, min = Math.abs(l1 - l2) + 0.02; if (L > max) { _d.multiplyScalar(max / L); L = max; } else if (L < min) { _d.multiplyScalar(min / (L || 1)); L = min; }
  const n = _a.copy(_d).divideScalar(L), ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sa = Math.sqrt(1 - ca * ca);
  _b.copy(pl).addScaledVector(n, -pl.dot(n)).normalize(); _c.copy(n).multiplyScalar(l1 * ca).addScaledVector(_b, l1 * sa); _d.sub(_c); _c.normalize(); _d.normalize(); };
// punto de apoyo a lo largo del ciclo: f va de +1 (delante) a -1 (detrás) apoyado y vuelve por el aire
const step = (p) => { const u = ((p / 6.2832) % 1 + 1) % 1; if (u < 0.55) return [1 - 2 * u / 0.55, 0]; const v = (u - 0.55) / 0.45, e = v * v * (3 - 2 * v); return [-1 + 2 * e, Math.sin(Math.PI * v)]; };
const limb = (root, a, b, c) => { const A0 = V(J[a]), B0 = V(J[b]), C0 = V(J[c]); return { off: A0.clone().sub(V(J[root])), a: A0.distanceTo(B0), b: B0.distanceTo(C0), u0: B0.clone().sub(A0).normalize(), l0: C0.clone().sub(B0).normalize() }; };
// postura neutra de apoyo (la del modelo es asimétrica: se usa la media de los dos lados)
const NH = { x: (Math.abs(J.wrL[0]) + Math.abs(J.wrR[0])) / 2, y: (J.wrL[1] + J.wrR[1]) / 2, z: (J.wrL[2] + J.wrR[2]) / 2 }, NF = { x: (Math.abs(J.anL[0]) + Math.abs(J.anR[0])) / 2 * 0.85, y: (J.anL[1] + J.anR[1]) / 2, z: (J.anL[2] + J.anR[2]) / 2 + 0.08 };
const UP = { y: 0.84, pitch: -1.08 };

export function makeCreature() {
  const S = build(), mesh = new THREE.SkinnedMesh(S.geo, S.mat); mesh.castShadow = true; mesh.frustumCulled = false;
  const B = {}; for (const [k, p, j] of DEF) { const b = B[k] = new THREE.Bone(); b.name = k; if (p) { const q = J[JOF[p]]; b.position.set(J[j][0] - q[0], J[j][1] - q[1], J[j][2] - q[2]); B[p].add(b); } else b.position.set(...J[j]); }
  mesh.add(B.pelvis); const g = new THREE.Group(); g.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(DEF.map((d) => B[d[0]])));
  // ojos (solo visibles en infrarrojo), anclados a la cabeza
  const eyes = []; for (const k of ['eyeL', 'eyeR']) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), S.eyeMat); e.position.set(J[k][0] - J.head[0], J[k][1] - J.head[1], J[k][2] - J.head[2] - 0.004); B.head.add(e); e.visible = false; eyes.push(e); }
  const offC = V(J.chest).sub(V(J.pelvis)), ARM = { L: limb('chest', 'shL', 'elL', 'wrL'), R: limb('chest', 'shR', 'elR', 'wrR') }, LEG = { L: limb('pelvis', 'hipL', 'knL', 'anL'), R: limb('pelvis', 'hipR', 'knR', 'anR') };
  const C = { g, mesh, bones: B, eyes, anim: 'idle', up: 1, u: 1, speed: 0, ph: Math.random() * 6.28, hunch: 0.5, lunge: 0, tilt: 0, reach: 0, look: 0, squat: 0, sq: 0, mouth: 0, die: 0, dd: 0 };
  let lastX = null, lastZ = 0;
  C.setAnim = (n) => { C.anim = n; C.up = n === 'idle' ? 1 : 0; };
  // gira un hueso para que su eje de reposo (r0, heredado del padre Qpar) apunte a dir; deja en out su giro en el espacio de la criatura
  const point = (bone, Qpar, r0, dir, out) => { _v.copy(r0).applyQuaternion(Qpar); out.setFromUnitVectors(_v, dir).multiply(Qpar); bone.quaternion.copy(Qpar).invert().multiply(out); };
  C.tick = (dt, time) => {
    const gx = g.position.x, gz = g.position.z; if (lastX !== null && dt > 1e-4) { const sp = Math.min(9, Math.hypot(gx - lastX, gz - lastZ) / dt); C.speed += (sp - C.speed) * Math.min(1, dt * 8); } lastX = gx; lastZ = gz;
    C.sq += (C.squat - C.sq) * Math.min(1, dt * 3.5); C.dd += (C.die - C.dd) * Math.min(1, dt * 4.5);
    const sq = C.sq, dd = C.dd, rise = clamp(C.lunge * 1.2 + C.reach, 0, 1), r = clamp(C.lunge * 1.35 + C.reach, 0, 1), ut = C.die ? 0 : Math.max(C.up, rise) * (1 - sq);
    C.u += clamp(ut - C.u, -dt * (C.die ? 5 : 2.2), dt * (rise > 0 ? 4 : 1.5)); const U = C.u * C.u * (3 - 2 * C.u), Q = 1 - U;
    const amp = clamp(C.speed / 0.45, 0, 1), stride = clamp(0.3 + 0.09 * C.speed, 0.3, 0.8), fast = clamp((C.speed - 2.5) / 3, 0, 1);
    C.ph += dt * C.speed / (stride / 0.55) * 6.2832; const ph = C.ph, br = Math.sin(time * 1.7 + C.ph * 0.01);
    // pelvis
    let py = (J.pelvis[1] + amp * (0.012 + 0.02 * fast) * Math.sin(ph * 2) - 0.05 * fast - 0.34 * sq) * Q + (UP.y + 0.012 * br) * U; py += (0.25 - py) * dd;
    Pp.set(0, py, J.pelvis[2] - 0.1 * U + 0.3 * C.lunge + 0.04 * sq);
    Qp.setFromEuler(_e.set(U * (UP.pitch + 0.35 * C.lunge) + 0.2 * dd + 0.1 * sq, Q * amp * 0.07 * Math.sin(ph), Q * amp * 0.04 * Math.cos(ph) + 0.3 * dd));
    B.pelvis.position.copy(Pp); B.pelvis.quaternion.copy(Qp);
    // tronco, cuello y cabeza (la cara del modelo mira algo hacia su izquierda: FACE la endereza)
    B.chest.quaternion.setFromEuler(_e.set(-0.12 * U + 0.06 * (C.hunch - 0.5) + 0.012 * br + 0.12 * sq, -Q * amp * 0.06 * Math.sin(ph), 0)); Qc.copy(Qp).multiply(B.chest.quaternion); Pc.copy(offC).applyQuaternion(Qp).add(Pp);
    const idle = Q * (1 - sq) * (1 - dd) * 0.2 * Math.sin(time * 0.7 + C.ph * 0.13);
    B.neck.quaternion.setFromEuler(_e.set(0.55 * U + 0.2 * (C.hunch - 0.5) + 0.5 * sq + 0.35 * dd - 0.12 * fast, FACE * 0.55 + (C.look + idle) * 0.6 + 0.5 * dd, 0));
    B.head.quaternion.setFromEuler(_e.set(0.5 * U + 0.15 * sq - 0.1 * r, FACE * 0.45 + (C.look + idle) * 0.4, C.tilt + 0.3 * dd));
    for (const sd of [1, -1]) { const s = sd > 0 ? 'L' : 'R';
      // pata trasera
      let G = LEG[s], [fz, lift] = step(ph + (sd > 0 ? 0 : Math.PI)); Jw.copy(G.off).applyQuaternion(Qp).add(Pp);
      T.set(sd * NF.x * (1 + 0.5 * dd - 0.25 * U), NF.y + lift * (0.1 + 0.08 * fast) * amp, NF.z + 0.3 * U + 0.3 * C.lunge * 0.5 + 0.1 * sq + fz * stride * 0.5 * amp - 0.15 * dd); pole.set(sd * 0.55, 0, 1);
      ik(Jw, T, G.a, G.b, pole); point(B['thigh' + s], Qp, G.u0, _c, Qa); point(B['shin' + s], Qa, G.l0, _d, Qf);
      Qh.setFromAxisAngle(AXX, 0.55 * lift * amp); B['foot' + s].quaternion.copy(Qf).invert().multiply(Qh);
      // mano (va con la pata contraria): apoyada a cuatro patas, colgando al erguirse y por delante al abalanzarse
      G = ARM[s]; [fz, lift] = step(ph + (sd > 0 ? Math.PI : 0) + 0.5); Jw.copy(G.off).applyQuaternion(Qc).add(Pc);
      T.set(sd * NH.x * (1 + 0.6 * dd), NH.y + lift * (0.09 + 0.1 * fast) * amp, NH.z + fz * stride * 0.5 * amp - 0.14 * sq + 0.1 * dd);
      if (U > 0.001) { T2.set(Jw.x + sd * 0.1, Jw.y - (G.a + G.b) * 0.9, Jw.z + 0.16 + 0.025 * Math.sin(time * 1.3 + sd)); T.lerp(T2, U); }
      if (r > 0.001) { T2.set(Jw.x - sd * 0.05, Jw.y + 0.04, Jw.z + (G.a + G.b) * 0.92); T.lerp(T2, r); }
      pole.set(sd * 0.6, 0.1, -1); ik(Jw, T, G.a, G.b, pole); point(B['arm' + s], Qc, G.u0, _c, Qa); point(B['fore' + s], Qa, G.l0, _d, Qf);
      const free = Math.max(U, r); Qh.setFromAxisAngle(AXX, 0.6 * lift * amp * Q); if (free > 0.001) { Qt.setFromAxisAngle(AXX, 0.8 - 1.2 * r).premultiply(Qf); Qh.slerp(Qt, free); }
      B['hand' + s].quaternion.copy(Qf).invert().multiply(Qh);
    }
  };
  C.showEyes = (v) => eyes.forEach((e) => e.visible = v);
  return C;
}
