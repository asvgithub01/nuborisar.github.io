import * as THREE from 'three';

// Dani, el youtuber: modelo escaneado (Meshy) sin huesos. Aquí se le pone esqueleto (cuerpo, pecho, cabeza)
// y se le fabrican los gestos de la cara como morphs: mandíbula, labios cerrados, parpadeo, comisuras y cejas.
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SCALE = 0.94;
// articulaciones medidas sobre el modelo (m). El cuerpo está girado unos 43° respecto a la cabeza: BR es su derecha y BF su frente
const J = { root: [0, 0, 0], hips: [-0.062, 0.97, -0.043], chest: [-0.04, 1.12, -0.04], head: [0, 1.635, 0],
  upLegR: [-0.152, 0.97, 0.04], legR: [-0.2, 0.524, -0.025], footR: [-0.226, 0.132, -0.038], upLegL: [0.028, 0.97, -0.126], legL: [0.024, 0.524, -0.183], footL: [0.005, 0.129, -0.223],
  armR: [-0.225, 1.515, 0.075], foreR: [-0.338, 1.3, 0.08], handR: [-0.162, 1.333, 0.145], armL: [0.125, 1.52, -0.19], foreL: [0.149, 1.291, -0.31], handL: [0.162, 1.343, -0.105] };
const TIP = { R: [-0.05, 1.375, 0.175], L: [0.15, 1.375, 0.0] };            // puños sobre las correas
const PARENT = { hips: 'root', chest: 'hips', head: 'chest', upLegR: 'hips', legR: 'upLegR', footR: 'legR', upLegL: 'hips', legL: 'upLegL', footL: 'legL', armR: 'chest', foreR: 'armR', handR: 'foreR', armL: 'chest', foreL: 'armL', handL: 'foreL' };
const NAMES = Object.keys(J), BI = Object.fromEntries(NAMES.map((k, i) => [k, i])), BR = [-0.735, 0, 0.678], BF = [0.678, 0, 0.735];
export const BODY_YAW = Math.atan2(BF[0], BF[2]);
// distancia de un punto a un segmento
const seg = (x, y, z, a, b) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz))); return Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t, z - a[2] - uz * t); };
const HANDS = [[-0.08, 1.405, 0.185], [0.143, 1.4, 0.015]];                 // puños sobre las correas (derecha, izquierda)
// línea inferior de los dientes (por donde se abre la boca) y borde del labio superior
const yB = (x) => { const a = Math.abs(x); return a < 0.0207 ? 1.685 + 0.0015 * (a / 0.0207) ** 2 : 1.6865 + 0.009 * Math.min(1, (a - 0.0207) / 0.0133); }, YT = 1.6957;
const EYES = [[-0.0335, 1.761], [0.0368, 1.761]];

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

export function buildDani(buf, tex) {
  const { pos, uv, idx, n } = parseMesh(buf);
  // color de la textura en cada vértice: separa piel y pelo (cálidos) de la mochila gris que toca la nuca
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(tex.d.image, 0, 0, 512, 512); const px = cx.getImageData(0, 0, 512, 512).data;
  const warm = (i) => { const u = Math.min(511, Math.max(0, Math.floor(uv[i * 2] * 512))), v = Math.min(511, Math.max(0, Math.floor((1 - uv[i * 2 + 1]) * 512))), k = (v * 512 + u) * 4; return px[k] > px[k + 2] + 2; };
  const rgb = (i) => { const u = Math.min(511, Math.max(0, Math.floor(uv[i * 2] * 512))), v = Math.min(511, Math.max(0, Math.floor((1 - uv[i * 2 + 1]) * 512))), k = (v * 512 + u) * 4; return [px[k], px[k + 1], px[k + 2]]; };
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), mouth = new Float32Array(n * 2), w = new Float32Array(NAMES.length), armW = new Float32Array(n), hard = new Uint8Array(n);
  const ARMS = [['R', 1, [...TIP.R]], ['L', -1, [...TIP.L]]]; for (const a of ARMS) { const h = J['hand' + a[0]]; a[2] = a[2].map((v, k) => v + (v - h[k]) * 0.6); }
  const M = { jaw: new Float32Array(n * 3), close: new Float32Array(n * 3), blink: new Float32Array(n * 3), sad: new Float32Array(n * 3), brow: new Float32Array(n * 3) };
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], ax = Math.abs(x);
    // --- pesos: cabeza (con el cuello fundido), pecho (todo lo de cintura para arriba, mochila incluida) y raíz
    let hw = 0; if (y > 1.55 && Math.hypot(x / 0.125, (z - 0.005) / 0.15) < 1 && (z > 0.03 || warm(i))) hw = sm(1.595, 1.665, y + 0.35 * z);
    const cw = (1 - hw) * sm(0.95, 1.3, y); w.fill(0); w[BI.head] = hw; w[BI.chest] = cw; w[BI.hips] = 1 - hw - cw;
    const [cr, cg, cb] = rgb(i), skin = cr > 55 && cr - cb > 0.2 * cr && cr >= cg, light = cr + cg + cb > 330, blue = cb > cr + 30;
    // piernas: por debajo de la cadera, cada lado a su pierna (muslo, espinilla y pie según la altura); la esterilla azul de detrás no cuenta
    if (y < 1.0 && (!blue || y < 0.3)) { const rx = x - J.hips[0], rz = z - J.hips[2], sd = rx * BR[0] + rz * BR[2], fw = rx * BF[0] + rz * BF[2];
      if (fw > -0.2 || y < 0.8) { const li = 1 - sm(0.86, 1.0, y), dl = (L) => { const H = J['upLeg' + L], K = J['leg' + L], F = J['foot' + L]; return Math.min(seg(x, y, z, H, K), seg(x, y, z, K, F), seg(x, y, z, F, [F[0] + BF[0] * 0.16, 0.03, F[2] + BF[2] * 0.16]), seg(x, y, z, F, [F[0] - BF[0] * 0.06, 0.02, F[2] - BF[2] * 0.06])); }, sr = y > 0.8 ? sm(-0.02, 0.02, sd) : sm(-0.012, 0.012, dl('L') - dl('R')); for (let k = 0; k < w.length; k++) w[k] *= 1 - li;
        for (const [sv, L] of [[sr, 'R'], [1 - sr, 'L']]) { const ky = J['leg' + L][1], ay = J['foot' + L][1], shin = 1 - sm(ky - 0.04, ky + 0.04, y), foot = 1 - sm(ay - 0.03, ay + 0.02, y); w[BI['upLeg' + L]] += li * sv * (1 - shin); w[BI['leg' + L]] += li * sv * (shin - foot); w[BI['foot' + L]] += li * sv * foot; } } }
    // brazos: la piel cercana al antebrazo y a la mano va entera con ellos (la correa que agarran no); la manga, con caída suave hacia el torso
    else if (y > 1.15 && y < 1.62 && hw === 0) for (const [L, out, tip] of ARMS) { const S = J['arm' + L], E = J['fore' + L], Wr = J['hand' + L];
      const dU = seg(x, y, z, S, E), dF = seg(x, y, z, E, Wr), dH = seg(x, y, z, Wr, tip), outside = ((x - S[0]) * BR[0] + (z - S[2]) * BR[2]) * out > -0.05;
      const kU = (skin || light) && outside ? Math.max(0, 1 - dU / 0.1) : 0, kF = skin ? Math.max(0, 1 - dF / 0.075) : 0, kH = skin ? Math.max(0, 1 - dH / 0.085) : 0, km = Math.max(kU, kF, kH); if (km <= 0) continue;
      const firm = skin && (kF > 0 || kH > 0 || kU > 0.25), tU = ((x - S[0]) * (E[0] - S[0]) + (y - S[1]) * (E[1] - S[1]) + (z - S[2]) * (E[2] - S[2])) / ((E[0] - S[0]) ** 2 + (E[1] - S[1]) ** 2 + (E[2] - S[2]) ** 2), aw = (firm ? 1 : Math.min(1, kU * 7)) * (kF + kH > kU ? 1 : sm(-0.12, 0.3, tU)), t = kU * kU + kF * kF + kH * kH; for (let k = 0; k < w.length; k++) w[k] *= 1 - aw;
      w[BI['arm' + L]] += aw * kU * kU / t; w[BI['fore' + L]] += aw * kF * kF / t; w[BI['hand' + L]] += aw * kH * kH / t; armW[i] = aw; hard[i] = firm && kF + kH > kU ? 1 : 0; break; }
    // los cuatro huesos con más peso
    { let tot = 0; for (let k = 0; k < 4; k++) { let b = 0; for (let j = 1; j < w.length; j++) if (w[j] > w[b]) b = j; si[i * 4 + k] = b; sw[i * 4 + k] = Math.max(0, w[b]); tot += sw[i * 4 + k]; w[b] = -1; } for (let k = 0; k < 4; k++) sw[i * 4 + k] /= tot; }
    if (hw < 0.5 || z < 0.02 || y < 1.6 || y > 1.81) continue;
    // --- mandíbula: gira sobre la articulación; el corte es brusco en la línea de los dientes y suave hacia las mejillas
    const yb = yB(x), s = 1 - sm(yb - 0.0018, yb + 0.0006, y), m = 1 - sm(0.029, 0.04, ax), sg = 1 - sm(1.655, 1.7, y), lat = 1 - sm(0.04, 0.08, ax) * sm(1.64, 1.69, y);
    const wj = (m * s + (1 - m) * sg * lat) * sm(0, 0.055, z) * sm(1.615, 1.64, y + 0.2 * z);
    if (wj > 0) { const a = 0.2 * wj, dy = y - 1.722, dz = z - 0.015; M.jaw[i * 3 + 1] = dy * Math.cos(a) - dz * Math.sin(a) - dy; M.jaw[i * 3 + 2] = dy * Math.sin(a) + dz * Math.cos(a) - dz; }
    mouth[i * 2] = Math.min(s, 1 - 0.5 * sm(0.016, 0.028, ax) * (1 - sm(0.002, 0.008, yb - y))); mouth[i * 2 + 1] = (1 - sm(0.036, 0.044, ax)) * sm(0.025, 0.045, z);   // la sombra llega hasta las comisuras, que quedan más atrás
    // --- labios cerrados: la franja de dientes se aplasta en una línea y los labios la tapan
    const m2 = (1 - sm(0.035, 0.043, ax)) * sm(0.03, 0.07, z); if (m2 > 0) { const ym = yb + (YT - yb) * 0.3; let d = 0, f = 0;
      if (y > YT) d = (ym - YT) * Math.exp(-(y - YT) / 0.01); else if (y < yb) d = (ym - yb) * Math.exp(-(yb - y) / 0.01); else { d = ym - y; f = 1; }
      M.close[i * 3 + 1] = d * m2; M.close[i * 3 + 2] = 0.004 * f * m2; }
    // --- cara de miedo: quita la sonrisa. La línea de la boca pasa de curva hacia arriba a curva hacia abajo,
    // las comisuras bajan y entran, y las mejillas (que la sonrisa sube) caen
    { const mw = (1 - sm(0.046, 0.072, ax)) * sm(0.03, 0.07, z), yF = 1.6872 - 0.0055 * Math.min(1.35, ax / 0.034) ** 2; let d;
      if (y > YT) d = (yF - YT) * Math.exp(-(y - YT) / 0.012); else if (y < yb) d = (yF - yb) * Math.exp(-(yb - y) / 0.012); else d = yF - y;
      M.sad[i * 3 + 1] = d * mw - M.close[i * 3 + 1]; M.sad[i * 3 + 2] = (y <= YT && y >= yb ? 0.004 * mw : 0) - M.close[i * 3 + 2];
      for (const sg2 of [-1, 1]) { const g = Math.exp(-((x - sg2 * 0.0345) ** 2 + (y - 1.6955) ** 2) / (0.02 * 0.02)) * sm(0.03, 0.07, z); M.sad[i * 3] -= sg2 * 0.0055 * g;
        const c = Math.exp(-((x - sg2 * 0.047) ** 2 + (y - 1.722) ** 2) / (0.024 * 0.024)) * sm(0.03, 0.07, z); M.sad[i * 3 + 1] -= 0.0045 * c; M.sad[i * 3 + 2] -= 0.0035 * c; } }
    // --- párpados y cejas
    for (const [ex, ey] of EYES) { const e = 1 - ((x - ex) / 0.0165) ** 2; if (e <= 0 || z < 0.05) continue; const r = Math.sqrt(e), yt = ey + 0.0043 * r, ybt = ey - 0.0037 * r, yc = ybt + 0.001, mk = sm(0, 0.25, e);
      M.blink[i * 3 + 1] = (y > yt ? (yc - yt) * Math.exp(-(y - yt) / 0.005) : y < ybt ? (yc - ybt) * Math.exp(-(ybt - y) / 0.004) : yc - y) * mk; }
    for (const sg2 of [-1, 1]) { const g = Math.exp(-((x - sg2 * 0.02) ** 2 + (y - 1.781) ** 2) / (0.016 * 0.016)) * sm(0.06, 0.09, z); M.brow[i * 3 + 1] += 0.006 * g; }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, idx, n), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setAttribute('aMouth', new THREE.BufferAttribute(mouth, 2)); 
  // las manos venían fundidas con las correas: se quitan los triángulos que unen mano y correa para que el brazo pueda separarse
  const keep = []; for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if ((hard[a] || hard[b] || hard[c]) && Math.min(armW[a], armW[b], armW[c]) < 0.2) continue; keep.push(a, b, c); }
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1));
  const names = Object.keys(M); geo.morphAttributes.position = names.map((k) => new THREE.BufferAttribute(M[k], 3)); geo.morphTargetsRelative = true;
  const uJaw = { value: 0 }, material = new THREE.MeshStandardMaterial({ map: tex.d, normalMap: tex.n, roughnessMap: tex.r, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  // interior de la boca: la franja que se estira al abrir la mandíbula se pinta oscura
  material.onBeforeCompile = (sh) => { sh.uniforms.uJaw = uJaw;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aMouth; varying vec2 vMouth;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMouth = aMouth;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vMouth; uniform float uJaw;').replace('#include <map_fragment>', '#include <map_fragment>\nfloat jb = smoothstep(0.04, 0.3, vMouth.x) * (1.0 - smoothstep(0.7, 0.96, vMouth.x)) * vMouth.y;\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.015, 0.015), jb * clamp(uJaw * 6.0, 0.0, 1.0));'); };
  const mesh = new THREE.SkinnedMesh(geo, material); mesh.castShadow = true; mesh.frustumCulled = false; mesh.morphTargetInfluences = names.map(() => 0); mesh.morphTargetDictionary = Object.fromEntries(names.map((k, i) => [k, i]));
  const B = {}; for (const k of NAMES) { const b = B[k] = new THREE.Bone(), p = PARENT[k]; b.name = k; if (p) { b.position.set(J[k][0] - J[p][0], J[k][1] - J[p][1], J[k][2] - J[p][2]); B[p].add(b); } }
  const { root, chest, head, hips } = B; mesh.add(root); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(NAMES.map((k) => B[k])));
  // palo de selfie: sale del puño que agarra la correa y llega hasta la cámara
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 1, 8).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.5, metalness: 0.4 })); stick.frustumCulled = false; stick.visible = false;
  const g = new THREE.Group(); g.add(mesh); mesh.scale.setScalar(SCALE); g.add(stick);
  // tapas de camisa bajo los puños: al separar la mano de la correa queda un hueco por el que se veía la mochila
  { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d'); cx.fillStyle = '#c4c9cf'; cx.fillRect(0, 0, 64, 64); let sd = 7; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 260; i++) { cx.fillStyle = ['#8e9bab', '#a3adb9', '#e6e8ea', '#7f8c9c'][i % 4]; cx.beginPath(); cx.ellipse(rn() * 64, rn() * 64, 1 + rn() * 2.2, 0.7 + rn(), rn() * 3.14, 0, 6.3); cx.fill(); }
    const pt = new THREE.CanvasTexture(cv); pt.colorSpace = THREE.SRGBColorSpace; pt.wrapS = pt.wrapT = THREE.RepeatWrapping; pt.repeat.set(3, 2);
    const pm = new THREE.MeshStandardMaterial({ map: pt, roughness: 1 }); pm.onBeforeRender = () => pm.color.copy(material.color);
    HANDS.forEach((h, i) => { const dx = h[0] - J.chest[0], dz = h[2] - J.chest[2], l = Math.hypot(dx, dz), rad = [0.112, 0.094][i], p = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), pm);   // disco aplastado justo por debajo de la tela
      p.scale.set(1, 1.25, 0.17); p.rotation.y = Math.atan2(dx, dz); p.position.set(dx / l * rad, h[1] - 0.01 - J.chest[1], dz / l * rad); B.chest.add(p); }); }
  const I = mesh.morphTargetInfluences, D = mesh.morphTargetDictionary, av = { g, mesh, bones: B, talk: 0, look: 0, fear: 0, camYaw: 0, mood: 0, walk: 0, wave: 0, reach: null, headYaw: 0 };
  let blinkT = 2, blink = 0; const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  // brazo con dos huesos hacia un punto (coordenadas del modelo): el codo cae hacia abajo y hacia fuera
  const V = (a) => new THREE.Vector3(...a), brv = V(BR), bfv = V(BF), ID = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), ta = new THREE.Vector3(), tb = new THREE.Vector3(), tc = new THREE.Vector3(), td = new THREE.Vector3();
  const ARM = {}; for (const [L, out] of [['R', 1], ['L', -1]]) { const S = V(J['arm' + L]), E = V(J['fore' + L]), Wr = V(J['hand' + L]); ARM[L] = { S, Wr, out, a: S.distanceTo(E), b: E.distanceTo(Wr), u0: E.clone().sub(S).normalize(), f0: Wr.clone().sub(E).normalize(), up: B['arm' + L], fo: B['fore' + L], hand: B['hand' + L], w: 0, t: Wr.clone(), goal: Wr.clone() }; }
  av.arms = ARM;
  const armIK = (A, dt) => { A.t.lerp(A.goal, Math.min(1, dt * 7)); if (A.w < 0.002) { A.up.quaternion.identity(); A.fo.quaternion.identity(); return; }
    ta.copy(A.t).sub(A.S); const d = Math.min(ta.length(), (A.a + A.b) * 0.97), dir = ta.normalize(), ca = THREE.MathUtils.clamp((A.a * A.a + d * d - A.b * A.b) / (2 * A.a * d), -1, 1);
    tb.set(0, -1, 0).addScaledVector(brv, 0.7 * A.out).addScaledVector(bfv, -0.25); tb.addScaledVector(dir, -tb.dot(dir)).normalize();          // hacia dónde cae el codo
    tc.copy(dir).multiplyScalar(ca).addScaledVector(tb, Math.sqrt(1 - ca * ca)); qa.setFromUnitVectors(A.u0, tc);                            // hombro -> codo
    td.copy(dir).multiplyScalar(d).addScaledVector(tc, -A.a).normalize().applyQuaternion(qb.copy(qa).invert()); qb.setFromUnitVectors(A.f0, td);   // codo -> muñeca
    A.up.quaternion.slerpQuaternions(ID, qa, A.w); A.fo.quaternion.slerpQuaternions(ID, qb, A.w); };
  let ph = 0, lastX = null, lastZ = 0, spd = 0; const qc = new THREE.Quaternion(), LEG = {}; for (const L of ['R', 'L']) { const H = V(J['upLeg' + L]), K = V(J['leg' + L]), F = V(J['foot' + L]); LEG[L] = { F, off: H.clone().sub(V(J.hips)), a: H.distanceTo(K), b: K.distanceTo(F), u0: K.clone().sub(H).normalize(), l0: F.clone().sub(K).normalize() }; }
  // sangre encima según lo que lleva pasado (k de 0 a 1): manchas pintadas en la textura sobre la cara, el pecho y los brazos
  let goreK = -1, goreTex = null;
  av.setGore = (k) => { k = Math.round(Math.min(1, Math.max(0, k)) * 10) / 10; if (k === goreK) return; goreK = k; if (!k) { material.map = tex.d; return; }
    const im = tex.d.image, c2 = document.createElement('canvas'); c2.width = im.width; c2.height = im.height; const c = c2.getContext('2d'); c.drawImage(im, 0, 0); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const pick = []; for (let i = 0; i < pos.length / 3; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], f = (x - J.chest[0]) * BF[0] + (z - J.chest[2]) * BF[2]; if ((y > 1.6 && y < 1.83 && z > 0.02 && warm(i)) || (y > 1.05 && y < 1.5 && f > 0.03)) pick.push(i); }
    const n = Math.round(5 + k * 30), W2 = im.width; for (let j = 0; j < n && pick.length; j++) { const i = pick[(R() * pick.length) | 0], u = uv[i * 2] * W2, v = (tex.d.flipY ? 1 - uv[i * 2 + 1] : uv[i * 2 + 1]) * im.height, r = W2 * (0.004 + R() * 0.012 * (0.5 + k));
      c.fillStyle = 'rgba(' + (70 + R() * 40 | 0) + ',2,2,' + (0.55 + R() * 0.4) + ')'; for (let q = 0; q < 5; q++) { c.beginPath(); c.arc(u + (R() - 0.5) * r * 1.6, v + (R() - 0.5) * r * 1.6, r * (0.35 + R() * 0.65), 0, 6.28); c.fill(); } c.fillRect(u - r * 0.15, v, r * 0.3, r * (1 + R() * 3)); }
    if (goreTex) goreTex.dispose(); goreTex = new THREE.CanvasTexture(c2); goreTex.colorSpace = tex.d.colorSpace; goreTex.flipY = tex.d.flipY; goreTex.wrapS = tex.d.wrapS; goreTex.wrapT = tex.d.wrapT; goreTex.anisotropy = tex.d.anisotropy; material.map = goreTex; };
  av.tick = (dt, time) => {
    // andar: cada pie se apoya en un punto del suelo y el cuerpo avanza sobre él (dos huesos hacia el tobillo), al ritmo de la velocidad real
    { const wk = av.walk, gx = g.position.x, gz = g.position.z; let v = 0; if (lastX !== null && dt > 1e-4) v = Math.hypot(gx - lastX, gz - lastZ) / dt; lastX = gx; lastZ = gz; spd += ((v > 0.15 ? Math.min(v, 4) : 1.15 * wk) / SCALE - spd) * Math.min(1, dt * 6);
      if (wk < 0.01) { hips.position.y = J.hips[1]; hips.position.x = J.hips[0]; hips.rotation.set(0, 0, 0); for (const L of ['R', 'L']) { B['upLeg' + L].quaternion.identity(); B['leg' + L].quaternion.identity(); B['foot' + L].quaternion.identity(); } }
      else { const stride = THREE.MathUtils.clamp(0.44 + 0.2 * spd, 0.35, 0.9); ph += dt * spd * 0.6 / stride * 6.2832;
        // la cadera baja lo justo para que la pierna llegue estirada al apoyar el talón, sube al pasar sobre el pie de apoyo y se carga hacia ese lado
        const LL = LEG.R.a + LEG.R.b, drop = LL - Math.sqrt(LL * LL - stride * stride * 0.25), up = Math.cos(ph * 2 + 2.513);
        hips.position.y = J.hips[1] - (0.01 + drop * (0.775 - 0.225 * up)) * wk; hips.position.x = J.hips[0] - 0.02 * Math.sin(ph - 0.31) * wk; hips.rotation.set(0, Math.sin(ph) * 0.09 * wk, Math.cos(ph) * 0.035 * wk);
        for (const L of ['R', 'L']) { const G2 = LEG[L], u = ((ph / 6.2832 + (L === 'R' ? 0 : 0.5)) % 1 + 1) % 1; let fz, lift = 0; if (u < 0.6) fz = 1 - 2 * u / 0.6; else { const t = (u - 0.6) / 0.4, e = t * t * (3 - 2 * t); fz = -1 + 2 * e; lift = Math.sin(Math.PI * t); }
          ta.copy(G2.off).applyQuaternion(hips.quaternion).add(hips.position);                                                    // cadera
          tb.copy(G2.F).addScaledVector(bfv, fz * stride * 0.5 * wk); tb.y += lift * 0.1 * wk + Math.max(0, -fz - 0.55) * 0.06 * wk;   // tobillo
          td.copy(tb).sub(ta); let d = td.length(); const max = (G2.a + G2.b) * 0.995; if (d > max) d = max; td.normalize(); const ca = THREE.MathUtils.clamp((G2.a * G2.a + d * d - G2.b * G2.b) / (2 * G2.a * d), -1, 1);
          tc.copy(bfv).addScaledVector(td, -bfv.dot(td)).normalize(); tc.multiplyScalar(Math.sqrt(1 - ca * ca)).addScaledVector(td, ca);       // muslo
          td.multiplyScalar(d).addScaledVector(tc, -G2.a).normalize();                                                                // espinilla
          qa.setFromUnitVectors(G2.u0, tc); qb.setFromUnitVectors(G2.l0, td); qc.setFromAxisAngle(brv, (lift * 0.35 + Math.max(0, -fz - 0.35) * 0.8 - Math.max(0, fz - 0.55) * 0.75) * wk);
          B['upLeg' + L].quaternion.copy(hips.quaternion).invert().multiply(qa); B['leg' + L].quaternion.copy(qa).invert().multiply(qb); B['foot' + L].quaternion.copy(qb).invert().multiply(qc); } } }
    // brazos: el que sujeta el palo de selfie se estira hacia la cámara; el otro saluda o gesticula al hablar, y con miedo no suelta la correa
    for (const L of ['R', 'L']) { const A = ARM[L], holds = av.reach && av.reach.side === L; let on = 0;
      if (holds) { on = 1; A.goal.copy(av.reach.target); }
      else if (av.wave > 0 && L === 'R') { on = 1; A.goal.copy(A.Wr).addScaledVector(brv, A.out * (0.2 + 0.07 * Math.sin(time * 9))).addScaledVector(bfv, 0.1); A.goal.y += 0.2; }
      else if (L === 'R' && av.talk > 0 && av.mood < 0.4 && Math.sin(time * 0.9 + 1) > -0.2) { on = 1; A.goal.copy(A.Wr).addScaledVector(brv, A.out * (0.1 + 0.05 * Math.sin(time * 2.3))).addScaledVector(bfv, 0.13); A.goal.y += 0.03 + 0.06 * Math.sin(time * 3.1); }
      A.w += (on - A.w) * Math.min(1, dt * 5); armIK(A, dt); }
    const br = Math.sin(time * (1.6 + av.fear * 2.5)); av.mood += (Math.max(av.fear, av.base || 0) - av.mood) * Math.min(1, dt * 3);
    chest.rotation.set(av.mood * 0.06 + br * 0.012 + (0.085 + 0.014 * Math.cos(ph * 2 + 3.4)) * av.walk, Math.sin(time * 0.7) * 0.03 - Math.sin(ph) * 0.15 * av.walk, -Math.cos(ph) * 0.045 * av.walk);   // al andar: algo echado hacia delante por la mochila y los hombros al contrario que la cadera
    head.rotation.set(-0.06 * av.walk + Math.sin(time * 2.1) * 0.035 + av.talk * Math.sin(time * 9) * 0.03 + av.fear * Math.sin(time * 31) * 0.008 + av.mood * 0.04, THREE.MathUtils.clamp(Math.sin(time * 1.3) * 0.07 + av.look * 0.85 + av.camYaw + av.headYaw + Math.sin(ph) * 0.07 * av.walk, -1.05, 1.05), Math.sin(time * 0.9) * 0.03 + Math.cos(ph) * 0.02 * av.walk);
    blinkT -= dt; if (blinkT < 0) { blinkT = (av.fear ? 1.2 : 2.4) + Math.random() * 2.6; blink = 0.16; } blink = Math.max(0, blink - dt);
    const jaw = av.talk * (0.12 + 0.5 * Math.abs(Math.sin(time * 13) * Math.sin(time * 7.3))) + av.mood * 0.12;
    I[D.jaw] = jaw; uJaw.value = jaw; I[D.close] = 0.12 + av.mood * 0.88 - av.talk * 0.1; I[D.sad] = av.mood; I[D.brow] = av.mood; I[D.blink] = blink > 0 ? Math.sin(blink / 0.16 * Math.PI) : -0.35 * av.mood;
  };
  av.head = (v) => head.getWorldPosition(v).add(v1.set(0, 0.055 * SCALE, 0));
  // selfie: el brazo del lado de la cámara se estira hacia ella y el palo va de esa mano a la cámara (se llama desde la cámara de selfie)
  av.stick = (cam) => { if (!cam) { stick.visible = false; av.reach = null; return; } stick.visible = true; g.updateMatrixWorld(true);
    v1.copy(cam.position); mesh.worldToLocal(v1); const L = v1.dot(brv) > ARM.R.S.dot(brv) * 0.2 + ARM.L.S.dot(brv) * 0.8 ? 'R' : 'L', A = ARM[L];
    v2.copy(v1).sub(A.S); v2.y -= 0.62; v2.normalize().multiplyScalar((A.a + A.b) * 0.86).add(A.S); av.reach = { side: L, target: v2.clone() };
    A.hand.getWorldPosition(v1); const hx = v2.copy(v1).applyMatrix4(cam.matrixWorldInverse).x; g.worldToLocal(v1); v2.set(Math.sign(hx) * 0.2, -0.2, 0.03).applyQuaternion(cam.quaternion).add(cam.position); g.worldToLocal(v2); stick.position.copy(v1); v2.sub(v1); stick.scale.set(1, v2.length(), 1); stick.quaternion.setFromUnitVectors(up, v2.normalize()); };
  return av;
}
