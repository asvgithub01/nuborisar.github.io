import * as THREE from 'three';

// Dani, el youtuber: modelo del usuario (Meshy) con su esqueleto, pesos de piel, mandíbula e interior de boca hechos en Blender
// y exportados con tools/dani-export.py. Aquí se monta, se le fabrican los gestos de ojos y cejas como morphs y se anima.
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SCALE = 0.94;
export const BODY_YAW = 0;                    // el modelo anterior tenía el cuerpo girado respecto a la cabeza; este mira de frente
const BR = [-1, 0, 0], BF = [0, 0, 1];       // su derecha y su frente
// medidas de la cara (m, coordenadas del modelo): centro de cada ojo, cejas y comisuras de la boca
const EYES = [[-0.0335, 1.777], [0.0345, 1.777]], BROW_Y = 1.7925, MOUTH = [0.022, 1.706];

export function parseMesh(buf) {
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 0, 64))); let o = 64;
  const pos = new Float32Array(buf.slice(o, o + h.verts * 12)); o += h.verts * 12; const uv = new Float32Array(buf.slice(o, o + h.verts * 8)); o += h.verts * 8;
  return { pos, uv, idx: new Uint32Array(buf.slice(o, o + h.index * 4)), n: h.verts };
}

// normales suaves sin costuras: se acumulan por posición, no por vértice (los vértices están duplicados en los cortes de UV)
export function smoothNormals(pos, idx, n) {
  const key = new Map(), id = new Uint32Array(n); let c = 0;
  for (let i = 0; i < n; i++) { const k = Math.round(pos[i * 3] * 5e4) + ',' + Math.round(pos[i * 3 + 1] * 5e4) + ',' + Math.round(pos[i * 3 + 2] * 5e4); let v = key.get(k); if (v === undefined) key.set(k, v = c++); id[i] = v; }
  const acc = new Float32Array(c * 3), nor = new Float32Array(n * 3);
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, d = idx[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[d] - pos[a], vy = pos[d + 1] - pos[a + 1], vz = pos[d + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const v of [idx[t], idx[t + 1], idx[t + 2]]) { const k = id[v] * 3; acc[k] += nx; acc[k + 1] += ny; acc[k + 2] += nz; } }
  for (let i = 0; i < n; i++) { const k = id[i] * 3, l = Math.hypot(acc[k], acc[k + 1], acc[k + 2]) || 1; nor[i * 3] = acc[k] / l; nor[i * 3 + 1] = acc[k + 1] / l; nor[i * 3 + 2] = acc[k + 2] / l; }
  return nor;
}


// Los dos modelos llevan los dedos unidos. Curvamos sólo a partir de los
// nudillos, en reposo, antes del skinning; la muñeca no cambia de volumen.
export function curlHand(delta, pos, si, sw, bones, origin, axis, palm) {
  const d = new THREE.Vector3(...axis).normalize(), n = new THREE.Vector3(...palm);
  n.addScaledVector(d, -d.dot(n)).normalize();
  const v = new THREE.Vector3(), base = new THREE.Vector3(...origin);
  for (let i = 0; i < pos.length / 3; i++) {
    let w = 0;
    for (let k = 4*i; k < 4*i+4; k++) if (bones.includes(si[k])) w += sw[k];
    if (w < 0.01) continue;
    v.fromArray(pos, 3*i).sub(base);
    const len = v.dot(d) - 0.079;
    if (len <= 0) continue;
    const r = 0.052, a = Math.min(2.4, len / r), depth = v.dot(n);
    const forward = (r - depth) * Math.sin(a) - len, inward = (r - depth) * (1 - Math.cos(a));
    v.copy(d).multiplyScalar(forward).addScaledVector(n, inward).multiplyScalar(w).toArray(delta, 3*i);
  }
}

export function buildDani(buf, tex, rig, bocaBuf) {
  const { pos, uv, idx, n } = parseMesh(buf); let o = 64 + n * 20 + idx.length * 4;
  const si = new Uint16Array(new Uint8Array(buf.slice(o, o + n * 4))); o += n * 4; const sw = new Float32Array(buf.slice(o, o + n * 16));
  const RB = rig.bones, RI = Object.fromEntries(RB.map((b, i) => [b.n, i])), H = (k) => RB[RI[k]].h;
  // nombres cortos de los huesos que se animan
  const MAP = { hips: 'Hips', chest: 'Spine01', head: 'Head', jaw: 'Mandíbula', upLegR: 'RightUpLeg', legR: 'RightLeg', footR: 'RightFoot', upLegL: 'LeftUpLeg', legL: 'LeftLeg', footL: 'LeftFoot', armR: 'RightArm', foreR: 'RightForeArm', handR: 'RightHand', armL: 'LeftArm', foreL: 'LeftForeArm', handL: 'LeftHand' };
  const J = Object.fromEntries(Object.entries(MAP).map(([k, v]) => [k, H(v)]));
  // --- gestos: parpadeo (los párpados se juntan), cejas arriba y comisuras hacia abajo y atrás (miedo)
  const M = { blink: new Float32Array(n * 3), brow: new Float32Array(n * 3), sad: new Float32Array(n * 3) }, HI = RI.Head, JI = RI['Mandíbula'];
  for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; if (y < 1.66 || y > 1.83 || z < 0.1 || Math.abs(x) > 0.09) continue;
    let hw = 0; for (let k = 0; k < 4; k++) if (si[i * 4 + k] === HI || si[i * 4 + k] === JI) hw += sw[i * 4 + k]; if (hw < 0.5) continue;
    for (const [ex, ey] of EYES) { const e = 1 - ((x - ex) / 0.0165) ** 2; if (e <= 0 || z < 0.13) continue; const r = Math.sqrt(e), yt = ey + 0.0046 * r, ybt = ey - 0.004 * r, yc = ybt + 0.001, mk = sm(0, 0.25, e);
      M.blink[i * 3 + 1] = (y > yt ? (yc - yt) * Math.exp(-(y - yt) / 0.005) : y < ybt ? (yc - ybt) * Math.exp(-(ybt - y) / 0.004) : yc - y) * mk; }
    for (const sg of [-1, 1]) { const g = Math.exp(-((x - sg * 0.018) ** 2 + (y - BROW_Y) ** 2) / (0.017 * 0.017)) * sm(0.13, 0.17, z); M.brow[i * 3 + 1] += 0.0065 * g;
      const c = Math.exp(-((x - sg * MOUTH[0]) ** 2 + (y - MOUTH[1]) ** 2) / (0.016 * 0.016)) * sm(0.13, 0.18, z); M.sad[i * 3] += sg * 0.002 * c; M.sad[i * 3 + 1] -= 0.0045 * c; M.sad[i * 3 + 2] -= 0.002 * c; } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, idx, n), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  for (const [side, sign] of [['R', -1], ['L', 1]]) {
    const id = RI[MAP['hand' + side]];
    curlHand(M['grip' + side] = new Float32Array(pos.length), pos, si, sw, [id],
      RB[id].h, [sign * 0.31, -0.94, 0.18], [-sign, 0, 0]);
  }
  const names = Object.keys(M); geo.morphAttributes.position = names.map((k) => new THREE.BufferAttribute(M[k], 3)); geo.morphTargetsRelative = true;
  const material = new THREE.MeshStandardMaterial({ map: tex.d, normalMap: tex.n, roughnessMap: tex.r, roughness: 1, metalness: 0 });
  const mesh = new THREE.SkinnedMesh(geo, material); mesh.castShadow = true; mesh.frustumCulled = false; mesh.morphTargetInfluences = names.map(() => 0); mesh.morphTargetDictionary = Object.fromEntries(names.map((k, i) => [k, i]));
  const all = RB.map((b) => { const q = new THREE.Bone(); q.name = b.n; return q; }); RB.forEach((b, i) => { const p = b.p; all[i].position.set(b.h[0] - (p < 0 ? 0 : RB[p].h[0]), b.h[1] - (p < 0 ? 0 : RB[p].h[1]), b.h[2] - (p < 0 ? 0 : RB[p].h[2])); if (p >= 0) all[p].add(all[i]); });
  const B = Object.fromEntries(Object.entries(MAP).map(([k, v]) => [k, all[RI[v]]])), skel = new THREE.Skeleton(all);
  const { chest, head, hips } = B; mesh.add(hips); mesh.updateMatrixWorld(true); mesh.bind(skel);
  const g = new THREE.Group(); g.add(mesh); mesh.scale.setScalar(SCALE);
  // interior de la boca: dientes, lengua y mucosa, con el mismo esqueleto (solo se ve al abrir la mandíbula)
  if (bocaBuf) { const h = JSON.parse(new TextDecoder().decode(new Uint8Array(bocaBuf, 0, 64))); let q = 64; const bp = new Float32Array(bocaBuf.slice(q, q + h.verts * 12)); q += h.verts * 12; const bc = new Float32Array(bocaBuf.slice(q, q + h.verts * 12)); q += h.verts * 12; const bi = new Uint32Array(bocaBuf.slice(q, q + h.index * 4)); q += h.index * 4;
    const bs = new Uint16Array(new Uint8Array(bocaBuf.slice(q, q + h.verts * 4))); q += h.verts * 4; const bw = new Float32Array(bocaBuf.slice(q, q + h.verts * 16)), bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(bp, 3)); bg.setAttribute('color', new THREE.BufferAttribute(bc, 3)); bg.setAttribute('skinIndex', new THREE.BufferAttribute(bs, 4)); bg.setAttribute('skinWeight', new THREE.BufferAttribute(bw, 4)); bg.setIndex(new THREE.BufferAttribute(bi, 1)); bg.computeVertexNormals();
    const bm = new THREE.SkinnedMesh(bg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide })); bm.frustumCulled = false; bm.bind(skel, mesh.bindMatrix); mesh.add(bm); }
  // palo de selfie: sale de la mano y llega hasta la cámara
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 1, 8).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.5, metalness: 0.4 })); stick.frustumCulled = false; stick.visible = false; g.add(stick);
  const I = mesh.morphTargetInfluences, D = mesh.morphTargetDictionary, av = { g, mesh, bones: B, talk: 0, look: 0, fear: 0, camYaw: 0, mood: 0, walk: 0, distance: 0, wave: 0, reach: null, headYaw: 0 };
  let blinkT = 2, blink = 0, dart = 0, dartT = 1, gasp = 0; const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), jawAxis = new THREE.Vector3(...rig.jawAxis).normalize();
  // brazo con dos huesos hacia un punto (coordenadas del modelo): el codo cae hacia abajo, hacia fuera y algo hacia atrás
  const V = (a) => new THREE.Vector3(...a), brv = V(BR), bfv = V(BF), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qp = new THREE.Quaternion(), ta = new THREE.Vector3(), tb = new THREE.Vector3(), tc = new THREE.Vector3(), td = new THREE.Vector3();
  const ARM = {}; for (const [L, out] of [['R', 1], ['L', -1]]) { const S = V(J['arm' + L]), E = V(J['fore' + L]), Wr = V(J['hand' + L]), rest = S.clone().addScaledVector(brv, out * 0.082).add(v1.set(0, -0.518, 0.036)); ARM[L] = { S, Wr, out, rest, a: S.distanceTo(E), b: E.distanceTo(Wr), u0: E.clone().sub(S).normalize(), f0: Wr.clone().sub(E).normalize(), up: B['arm' + L], fo: B['fore' + L], hand: B['hand' + L], t: rest.clone(), goal: rest.clone() }; }
  av.arms = ARM;
  const armIK = (A, dt) => { A.t.lerp(A.goal, Math.min(1, dt * 7));
    chest.getWorldQuaternion(qp); mesh.getWorldQuaternion(qa); qp.premultiply(qa.invert());                                             // giro del pecho en coordenadas del modelo
    ta.copy(A.t).sub(A.S); const d = Math.min(ta.length(), (A.a + A.b) * 0.985), dir = ta.normalize(), ca = THREE.MathUtils.clamp((A.a * A.a + d * d - A.b * A.b) / (2 * A.a * d), -1, 1);
    tb.set(0, -1, 0).addScaledVector(brv, 0.34 * A.out).addScaledVector(bfv, -0.78); tb.addScaledVector(dir, -tb.dot(dir)).normalize();          // hacia dónde cae el codo
    tc.copy(dir).multiplyScalar(ca).addScaledVector(tb, Math.sqrt(1 - ca * ca)); qa.setFromUnitVectors(A.u0, tc);                            // hombro -> codo
    td.copy(dir).multiplyScalar(d).addScaledVector(tc, -A.a).normalize().applyQuaternion(qb.copy(qa).invert()); qb.setFromUnitVectors(A.f0, td);   // codo -> muñeca
    A.up.quaternion.copy(qp).invert().multiply(qa); A.fo.quaternion.copy(qb);
    // Muñeca suelta: la mano cuelga en vez de continuar el ángulo del codo.
    const lag = -A.out * Math.cos(ph - 0.64);
    ta.set(-0.31 * A.out, -0.94, 0.18).normalize();
    tb.set(0.048 * A.out, -1, 0.08 + 0.32 * lag).normalize().applyQuaternion(qp.copy(qa).multiply(qb).invert());
    A.hand.quaternion.identity().slerp(qp.setFromUnitVectors(ta, tb), A.relax);
  };
  let ph = 0; const qc = new THREE.Quaternion(), LEG = {}; for (const L of ['R', 'L']) { const Hp = V(J['upLeg' + L]), K = V(J['leg' + L]), F = V(J['foot' + L]); LEG[L] = { F, off: Hp.clone().sub(V(J.hips)), a: Hp.distanceTo(K), b: K.distanceTo(F), u0: K.clone().sub(Hp).normalize(), l0: F.clone().sub(K).normalize() }; }
  // sangre encima según lo que lleva pasado (k de 0 a 1): manchas pintadas en la textura sobre la cara, los brazos y sobre todo la ropa (camiseta y pantalón)
  let goreK = -1, goreTex = null;
  av.setGore = (k) => { k = Math.round(Math.min(1, Math.max(0, k)) * 10) / 10; if (k === goreK) return; goreK = k; if (!k) { material.map = tex.d; return; }
    const im = tex.d.image, c2 = document.createElement('canvas'); c2.width = im.width; c2.height = im.height; const c = c2.getContext('2d'); c.drawImage(im, 0, 0); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const face = [], cloth = [], arms = []; for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], ax = Math.abs(x);
      if (y > 1.67 && y < 1.81 && z > 0.15 && ax < 0.075) face.push(i); else if (ax < 0.2 && z > 0.12 && ((y > 1.12 && y < 1.52) || (y > 0.78 && y < 1.06))) cloth.push(i); else if (ax > 0.27 && y > 1.0 && y < 1.3) arms.push(i); }
    const W2 = im.width, blob = (list, big) => { if (!list.length) return; const i = list[(R() * list.length) | 0], u = uv[i * 2] * W2, v = (tex.d.flipY ? 1 - uv[i * 2 + 1] : uv[i * 2 + 1]) * im.height, r = W2 * (0.004 + R() * 0.012 * (0.5 + k)) * big;
      c.fillStyle = 'rgba(' + (62 + R() * 40 | 0) + ',2,2,' + (0.6 + R() * 0.38) + ')'; for (let q = 0; q < 6; q++) { c.beginPath(); c.arc(u + (R() - 0.5) * r * 1.7, v + (R() - 0.5) * r * 1.7, r * (0.35 + R() * 0.65), 0, 6.28); c.fill(); } for (let q = 0; q < 4; q++) { c.beginPath(); c.arc(u + (R() - 0.5) * r * 5, v + (R() - 0.5) * r * 5, r * (0.08 + R() * 0.16), 0, 6.28); c.fill(); } };
    for (let j = 0, m = Math.round(4 + k * 16); j < m; j++) blob(face, 1); for (let j = 0, m = Math.round(8 + k * 46); j < m; j++) blob(cloth, 1.9); for (let j = 0, m = Math.round(2 + k * 12); j < m; j++) blob(arms, 1.1);
    if (goreTex) goreTex.dispose(); goreTex = new THREE.CanvasTexture(c2); goreTex.colorSpace = tex.d.colorSpace; goreTex.flipY = tex.d.flipY; goreTex.wrapS = tex.d.wrapS; goreTex.wrapT = tex.d.wrapT; goreTex.anisotropy = tex.d.anisotropy; material.map = goreTex; };
  av.tick = (dt, time) => {
    const m = av.mood, tremble = m * (Math.sin(time * 37) * 0.5 + Math.sin(time * 23.3) * 0.5);
    // La distancia manda: 1,22 m por ciclo completo, con un 60 % de apoyo por pie.
    // El tobillo retrocede exactamente lo que avanza la raíz durante el contacto.
    { const wk = av.walk, cycle = 1.22 / SCALE, support = 0.60, stride = cycle * support;
      ph = 2 * Math.PI * av.distance / 1.22;
      const weight = Math.sin(ph - 0.32), twist = Math.cos(ph - 0.32);
      const dip = 0.5 + 0.5 * Math.cos(2 * (ph - 0.32));
      hips.position.set(J.hips[0] - 0.032 * weight * wk,
        J.hips[1] - 0.012 - 0.045 * m - (0.008 + 0.043 * dip) * wk + tremble * 0.0015, J.hips[2]);
      hips.rotation.set(0.05 * m, twist * 0.11 * wk, -weight * 0.036 * wk);
      for (const L of ['R', 'L']) {
        const G2 = LEG[L], u = (ph / (2 * Math.PI) + (L === 'R' ? 0 : 0.5)) % 1;
        const t = Math.max(0, (u - support) / (1 - support)), swing = t * t * (3 - 2 * t);
        const fz = stride * 0.5 - cycle * (u - swing);
        // Primero rueda el talón, luego despega la punta. Al aterrizar se invierte el giro.
        const toe = sm(0.43, 0.64, u) * (1 - sm(0.64, 0.86, u));
        const heel = 1 - sm(0, 0.095, u) + sm(0.85, 1, u);
        const roll = 0.5 * toe - 0.17 * heel;
        const lift = 0.063 * toe + 0.014 * heel + 0.079 * Math.sin(Math.PI * t) ** 2;
        ta.copy(G2.off).applyQuaternion(hips.quaternion).add(hips.position);
        tb.copy(G2.F);
        tb.x = (L === 'R' ? -1 : 1) * (0.117 - 0.032 * wk);
        tb.z = 0.08 + (fz + 0.048 * toe) * wk;
        tb.y += lift * wk;
        td.copy(tb).sub(ta); let d = td.length(); const max = (G2.a + G2.b) * 0.995; if (d > max) d = max; td.normalize(); const ca = THREE.MathUtils.clamp((G2.a * G2.a + d * d - G2.b * G2.b) / (2 * G2.a * d), -1, 1);
        tc.copy(bfv).addScaledVector(td, -bfv.dot(td)).normalize(); tc.multiplyScalar(Math.sqrt(1 - ca * ca)).addScaledVector(td, ca);       // muslo
        td.multiplyScalar(d).addScaledVector(tc, -G2.a).normalize();                                                                // espinilla
        qa.setFromUnitVectors(G2.u0, tc); qb.setFromUnitVectors(G2.l0, td); qc.setFromAxisAngle(brv, -roll * wk);
        B['upLeg' + L].quaternion.copy(hips.quaternion).invert().multiply(qa); B['leg' + L].quaternion.copy(qa).invert().multiply(qb); B['foot' + L].quaternion.copy(qb).invert().multiply(qc); } }
    // respiración: con miedo, rápida y entrecortada; de vez en cuando da un respingo
    gasp = Math.max(0, gasp - dt * 2.2); if (m > 0.5 && Math.random() < dt * 0.22) gasp = 1;
    const br = Math.sin(time * (1.6 + m * 5.5)); av.mood += (Math.max(av.fear, av.base || 0) - av.mood) * Math.min(1, dt * 3);
    chest.rotation.set(m * 0.13 + br * (0.012 + 0.022 * m) - gasp * 0.05 + tremble * 0.006 + (0.085 + 0.014 * Math.cos(ph * 2 + 3.4)) * av.walk, Math.sin(time * 0.7) * 0.03 - Math.cos(ph - 0.32) * 0.19 * av.walk, Math.sin(ph - 0.32) * 0.025 * av.walk + tremble * 0.004);
    // la mirada se le va a los lados cada poco cuando tiene miedo (golpes secos de cabeza, no un vaivén)
    dartT -= dt; if (dartT < 0) { dartT = m > 0.4 ? 0.5 + Math.random() * 1.3 : 3; dart = m > 0.4 ? (Math.random() - 0.5) * 0.9 * m : 0; }
    av.dartNow = (av.dartNow || 0) + (dart - (av.dartNow || 0)) * Math.min(1, dt * 11);
    head.rotation.set(-0.06 * av.walk - 0.1 * m + gasp * 0.07 + Math.sin(time * 2.1) * 0.035 * (1 - m) + av.talk * Math.sin(time * 9) * 0.03 + tremble * 0.016, THREE.MathUtils.clamp(Math.sin(time * 1.3) * 0.07 * (1 - m) + av.dartNow * (1 - Math.min(1, Math.abs(av.look))) + av.look * 0.85 + av.camYaw + av.headYaw + Math.cos(ph - 0.32) * 0.08 * av.walk, -1.05, 1.05), Math.sin(time * 0.9) * 0.03 + Math.cos(ph) * 0.02 * av.walk + tremble * 0.008);
    // brazos: el del palo de selfie se estira hacia la cámara; el otro saluda o gesticula al hablar. Con miedo se agarra a la correa de la mochila, encogido
    for (const L of ['R', 'L']) { const A = ARM[L], holds = av.reach && av.reach.side === L;
      const relaxed = !holds && !(L === 'R' && (av.wave || av.talk)) && m < 0.2;
      A.relax = (A.relax ?? 1) + ((relaxed ? 1 : 0) - (A.relax ?? 1)) * Math.min(1, dt * 10);
      I[D['grip' + L]] = 0.86 * A.relax;
      if (holds) A.goal.copy(av.reach.target);
      else if (av.wave > 0 && L === 'R') { A.goal.copy(A.S).addScaledVector(brv, A.out * (0.16 + 0.07 * Math.sin(time * 9))).addScaledVector(bfv, 0.2); A.goal.y += 0.08; }
      else if (L === 'R' && av.talk > 0 && m < 0.4 && Math.sin(time * 0.9 + 1) > -0.2) { A.goal.copy(A.S).addScaledVector(brv, A.out * (0.1 + 0.05 * Math.sin(time * 2.3))).addScaledVector(bfv, 0.26); A.goal.y += -0.24 + 0.06 * Math.sin(time * 3.1); }
      else { A.goal.copy(A.rest).addScaledVector(bfv, -A.out * Math.cos(ph + 0.29) * 0.176 * av.walk);
        A.goal.y += av.walk * (0.005 + 0.031 * Math.cos(ph + 0.29) ** 2); if (m > 0.02) { v1.copy(A.S).addScaledVector(brv, -A.out * 0.07).addScaledVector(bfv, 0.16); v1.y -= 0.13 - tremble * 0.006; A.goal.lerp(v1, m); } }
      armIK(A, dt); }
    blinkT -= dt; if (blinkT < 0) { blinkT = (m > 0.4 ? 0.7 : 2.4) + Math.random() * (m > 0.4 ? 1.6 : 2.6); blink = 0.16; } blink = Math.max(0, blink - dt);
    // boca: al hablar se abre y se cierra; con miedo se queda entreabierta, jadeando y con el labio temblando
    const jaw = Math.min(1, av.talk * (0.1 + 0.6 * Math.abs(Math.sin(time * 13) * Math.sin(time * 7.3))) + m * (0.2 + 0.1 * Math.max(0, br) + 0.05 * tremble) + gasp * 0.3);
    B.jaw.quaternion.setFromAxisAngle(jawAxis, jaw * rig.jawMax * (av.jawSign || 1));
    I[D.sad] = m; I[D.brow] = m * (0.85 + 0.15 * Math.sin(time * 3.3)) + gasp * 0.3; I[D.blink] = blink > 0 ? Math.sin(blink / 0.16 * Math.PI) : -0.45 * m - gasp * 0.2;
  };
  av.head = (v) => head.getWorldPosition(v).add(v1.set(0, 0.03 * SCALE, 0));
  // selfie: el brazo del lado de la cámara se estira hacia ella y el palo va de esa mano a la cámara (se llama desde la cámara de selfie)
  av.stick = (cam) => { if (!cam) { stick.visible = false; av.reach = null; return; } stick.visible = true; g.updateMatrixWorld(true);
    v1.copy(cam.position); mesh.worldToLocal(v1); const L = v1.dot(brv) > 0 ? 'R' : 'L', A = ARM[L];
    v2.copy(v1).sub(A.S); v2.y -= 0.62; v2.normalize().multiplyScalar((A.a + A.b) * 0.86).add(A.S); av.reach = { side: L, target: v2.clone() };
    A.hand.getWorldPosition(v1); const hx = v2.copy(v1).applyMatrix4(cam.matrixWorldInverse).x; g.worldToLocal(v1); v2.set(Math.sign(hx) * 0.2, -0.2, 0.03).applyQuaternion(cam.quaternion).add(cam.position); g.worldToLocal(v2); stick.position.copy(v1); v2.sub(v1); stick.scale.set(1, v2.length(), 1); stick.quaternion.setFromUnitVectors(up, v2.normalize()); };
  return av;
}
