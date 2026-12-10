import * as THREE from 'three';
import { deadHiker, hangedHiker } from './muertos.js';
import { A, mat, spawn, boxUV, canvasTex, glowTex, parts, has } from './assets.js';
import { extraDecor } from './decor2.js';
import { fbm, clamp, sat, mulberry } from './util.js';
import { buildHouse } from './house.js';
import { skull, bonePile } from './huesos.js';
import { flareMesh } from './hands.js';
export { skull, bonePile };

// NZ0: filas de la cueva original (z < 160). Las de más al sur son las Profundidades, que se calculan y se construyen por detrás mientras juegas (W.stream)
export const CS = 0.5, OX = 10, OZ = 40, NX = 420, NZ = 390, NZ0 = 240;
export const N = {
  A: { x: 30, z: 100, r: 7, y: 0 }, B: { x: 48, z: 95, r: 3, y: -1 }, C: { x: 66, z: 104, r: 8.5, y: -2 }, D: { x: 86, z: 98, r: 4.5, y: -3 },
  DE: { x: 88, z: 84, r: 2.6, y: -4.5 }, E: { x: 94, z: 70, r: 9.5, y: -6.1 }, E2: { x: 112, z: 58, r: 5.5, y: -6.2 },
  DF: { x: 88, z: 114, r: 2.6, y: -4 }, F: { x: 98, z: 128, r: 10, y: -5 }, F2: { x: 116, z: 140, r: 5, y: -5.5 },
  G: { x: 104, z: 98, r: 3, y: -4.5 }, H: { x: 138, z: 98, r: 22, y: -6 }, EH: { x: 116, z: 74, r: 2.6, y: -6 }, FH: { x: 118, z: 122, r: 2.6, y: -5.5 },
  I: { x: 166, z: 98, r: 3.2, y: -6, mine: 1 }, J: { x: 184, z: 91, r: 2.8, y: -5.5, mine: 1 }, K: { x: 200, z: 96, r: 6, y: -5, mine: 1 },
  // las Profundidades: se entra por el fondo de la galería sur (F2)
  S1: { x: 122, z: 164, r: 3, y: -7.5, deep: 1 }, S2: { x: 130, z: 182, r: 8.5, y: -9.5, deep: 1 }, S3: { x: 106, z: 192, r: 6.5, y: -10.5, deep: 1 }, S4: { x: 154, z: 198, r: 12, y: -11.5, deep: 1 },
  S5: { x: 176, z: 184, r: 4, y: -10.5, deep: 1 }, S6: { x: 190, z: 202, r: 7.5, y: -11.5, deep: 1 }, S7: { x: 138, z: 222, r: 6.5, y: -13, deep: 1 }, S8: { x: 116, z: 212, r: 2.8, y: -12, deep: 1 },
};
const SEG = [['A', 'B', 2.6], ['B', 'C', 2.6], ['C', 'D', 2.8], ['D', 'DE', 2.4], ['DE', 'E', 2.4], ['E', 'E2', 2.6], ['D', 'DF', 2.4], ['DF', 'F', 2.4], ['F', 'F2', 2.5], ['D', 'G', 2.6], ['G', 'H', 2.6], ['E', 'EH', 2.4], ['EH', 'H', 2.4], ['F', 'FH', 2.4], ['FH', 'H', 2.4], ['H', 'I', 2.8], ['I', 'J', 2.8, 1], ['J', 'K', 2.8, 1],
  ['F2', 'S1', 2.4, 0, 1], ['S1', 'S2', 2.5, 0, 1], ['S2', 'S3', 2.4, 0, 1], ['S2', 'S4', 2.8, 0, 1], ['S4', 'S5', 2.5, 0, 1], ['S5', 'S6', 2.5, 0, 1], ['S4', 'S7', 2.6, 0, 1], ['S3', 'S8', 2.3, 0, 1], ['S8', 'S7', 2.3, 0, 1]];
export const HOUSE = { x0: 128, z0: 93, x1: 148, z1: 103, y: -6 };
export const WATER_Y = -5.78;

export function buildWorld(scene) {
  const W = { scene, cols: [], inter: [], zones: [], lamps: [], doors: [], anim: [], N, HOUSE };
  const D = new Float32Array(NX * NZ), YF = new Float32Array(NX * NZ), YC = new Float32Array(NX * NZ), D0 = new Float32Array(NX * NZ0);   // D0: la cueva original sin las Profundidades (para repartir el atrezo igual que siempre)
  const prims = [];
  for (const k in N) { const n = N[k]; prims.push({ ax: n.x, az: n.z, bx: n.x, bz: n.z, r: n.r, ya: n.y, yb: n.y, mine: n.mine, deep: n.deep }); }
  for (const [a, b, r, mine, deep] of SEG) prims.push({ ax: N[a].x, az: N[a].z, bx: N[b].x, bz: N[b].z, r, ya: N[a].y, yb: N[b].y, mine, deep });
  for (const p of prims) { p.dx = p.bx - p.ax; p.dz = p.bz - p.az; p.l2 = p.dx * p.dx + p.dz * p.dz; }

  // ---------- campo de distancias + alturas ----------
  const field = (ja, jb) => { for (let j = ja; j < jb; j++) for (let i = 0; i < NX; i++) {
    const x = OX + i * CS, z = OZ + j * CS; let best = -1e9, bp = null, ws = 0, ys = 0, best0 = -1e9, bp0 = null;
    for (const p of prims) {
      let t = p.l2 > 0 ? ((x - p.ax) * p.dx + (z - p.az) * p.dz) / p.l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = x - (p.ax + p.dx * t), ez = z - (p.az + p.dz * t), dist = Math.sqrt(ex * ex + ez * ez), v = p.r - dist;
      if (v > best) { best = v; bp = p; } if (!p.deep && v > best0) { best0 = v; bp0 = p; }
      if (dist < p.r + 14) { const w = 1 / Math.pow(Math.max(dist - p.r * 0.6, 0.4), 3); ws += w; ys += w * (p.ya + (p.yb - p.ya) * t); }
    }
    const k = j * NX + i; if (j < NZ0) D0[k] = best0 < -6 ? best0 : best0 + (fbm(x * 0.13, z * 0.13) - 0.5) * 2 * (bp0.mine ? 0.25 : Math.min(2.6, 0.32 * bp0.r)) + (fbm(x * 0.6 + 40, z * 0.6) - 0.5) * (bp0.mine ? 0.15 : 0.7);
    if (best < -6) { D[k] = best; continue; }
    const amp = bp.mine ? 0.25 : Math.min(2.6, 0.32 * bp.r);
    let d = best + (fbm(x * 0.13, z * 0.13) - 0.5) * 2 * amp + (fbm(x * 0.6 + 40, z * 0.6) - 0.5) * (bp.mine ? 0.15 : 0.7);
    let yf = (ws > 0 ? ys / ws : 0) + (fbm(x * 0.22 + 7, z * 0.22) - 0.5) * (bp.mine ? 0.15 : 0.9) + (fbm(x * 1.3, z * 1.3 + 3) - 0.5) * 0.14;
    // aplanar bajo la casa
    const hx = Math.max(HOUSE.x0 - 3 - x, 0, x - HOUSE.x1 - 1), hz = Math.max(HOUSE.z0 - 1 - z, 0, z - HOUSE.z1 - 1), hd = Math.sqrt(hx * hx + hz * hz);
    if (hd < 5) yf = yf + (HOUSE.y - yf) * (1 - sat(hd / 5));
    yf += 0.55 * Math.pow(1 - sat(d / 1.6), 2);
    let h = 0;
    if (d > 0) {
      h = Math.min(bp.mine ? 3.1 : 15, 2.6 * Math.pow(d, 0.55)) * (0.8 + 0.4 * fbm(x * 0.2 + 90, z * 0.2));
      if (!bp.mine) h -= Math.max(0, fbm(x * 0.8, z * 0.8 + 50) - 0.6) * 5 * sat(d / 3);
      h = Math.max(h, Math.min(2.2, d * 2.5));
    }
    D[k] = d; YF[k] = yf; YC[k] = yf + h;
  } };
  field(0, NZ0 + 2);
  const bil = (arr, x, z) => {
    const gx = clamp((x - OX) / CS, 0, NX - 1.001), gz = clamp((z - OZ) / CS, 0, NZ - 1.001), i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * NX + i;
    return (arr[k] * (1 - u) + arr[k + 1] * u) * (1 - v) + (arr[k + NX] * (1 - u) + arr[k + NX + 1] * u) * v;
  };
  W.dist = (x, z) => bil(D, x, z);
  W.dist0 = (x, z) => { const gx = clamp((x - OX) / CS, 0, NX - 1.001), gz = (z - OZ) / CS; if (gz >= NZ0 - 1.001) return -9; const i = gx | 0, j = Math.max(0, gz) | 0, u = gx - i, v = Math.max(0, gz) - j, k = j * NX + i; return (D0[k] * (1 - u) + D0[k + 1] * u) * (1 - v) + (D0[k + NX] * (1 - u) + D0[k + NX + 1] * u) * v; };
  W.terrainY = (x, z) => bil(YF, x, z);
  W.ceilY = (x, z) => bil(YC, x, z);
  W.inHouse = (x, z) => x > HOUSE.x0 - 2.3 && x < HOUSE.x1 && z > HOUSE.z0 && z < HOUSE.z1 && (x > HOUSE.x0 || (z > HOUSE.z0 + 3 && z < HOUSE.z0 + 7));
  W.floorY = (x, z) => W.inHouse(x, z) ? HOUSE.y + 0.18 : bil(YF, x, z);
  W.inWater = (x, z) => x > 78 && x < 122 && z < 84 && bil(YF, x, z) < WATER_Y - 0.06;
  W.surface = (x, z) => { if (W.inHouse(x, z)) return 'wood'; if (W.inWater(x, z)) return 'water';
    if (x > 74 && x < 126 && z < 88 && bil(YF, x, z) < WATER_Y + 0.3) return 'mud';
    if (Math.hypot(x - N.F.x, z - N.F.z) < 9 && fbm(x * 1.5, z * 1.5) > 0.45) return 'bone'; if (N.S6 && Math.hypot(x - N.S6.x, z - N.S6.z) < 9 && fbm(x * 1.5, z * 1.5) > 0.45) return 'bone';
    if (N.K && Math.hypot(x - N.K.x, z - N.K.z) < 2.4) return 'metal'; if (x > 160 && z < OZ + NZ0 * CS) return 'gravel';
    const f = fbm(x * 0.3, z * 0.3); if (z >= OZ + NZ0 * CS) return f > 0.6 ? 'mud' : 'rock'; return f > 0.56 ? 'rock' : f < 0.4 ? 'gravel' : 'sand'; };

  // ---------- material triplanar de roca ----------
  const caveMat = (vc) => {
    const m = new THREE.MeshStandardMaterial({ color: vc ? 0xffffff : 0xb8b0a8, roughness: 0.85, vertexColors: vc });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { tRock: { value: A.tex.dark_rock_02.d }, tRockN: { value: A.tex.dark_rock_02.n }, tFloor: { value: A.tex.gravel_floor_02.d }, tFloorN: { value: A.tex.gravel_floor_02.n } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNrm;').replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vWPos=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz; vWNrm=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);
        #else
          vWPos=(modelMatrix*vec4(transformed,1.0)).xyz; vWNrm=normalize(mat3(modelMatrix)*objectNormal);
        #endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNrm; uniform sampler2D tRock,tRockN,tFloor,tFloorN;')
        .replace('#include <map_fragment>', `
          vec3 wn=normalize(vWNrm); vec3 bw=pow(abs(wn),vec3(4.0)); bw/=(bw.x+bw.y+bw.z);
          vec2 uvx=vWPos.zy*0.33, uvy=vWPos.xz*0.33, uvz=vWPos.xy*0.33; float upF=smoothstep(0.6,0.85,wn.y);
          vec4 triCol=texture2D(tRock,uvx)*bw.x+mix(texture2D(tRock,uvy),texture2D(tFloor,uvy*1.6)*vec4(0.75,0.72,0.7,1.0),upF)*bw.y+texture2D(tRock,uvz)*bw.z;
          diffuseColor.rgb*=triCol.rgb*1.25;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor*=mix(0.62,1.0,smoothstep(0.02,0.25,triCol.g));')
        .replace('#include <normal_fragment_maps>', `
          vec3 tnx=texture2D(tRockN,uvx).xyz*2.0-1.0, tnz=texture2D(tRockN,uvz).xyz*2.0-1.0;
          vec3 tny=mix(texture2D(tRockN,uvy).xyz,texture2D(tFloorN,uvy*1.6).xyz,upF)*2.0-1.0;
          tnx=vec3(tnx.xy+wn.zy,abs(tnx.z)*wn.x); tny=vec3(tny.xy+wn.xz,abs(tny.z)*wn.y); tnz=vec3(tnz.xy+wn.xy,abs(tnz.z)*wn.z);
          vec3 worldN=normalize(tnx.zyx*bw.x+tny.xzy*bw.y+tnz.xyz*bw.z);
          normal=normalize((viewMatrix*vec4(worldN,0.0)).xyz);`);
    };
    return m;
  };
  const rockMat = caveMat(true); W.rockMatI = caveMat(false);

  // ---------- malla por chunks ----------
  const CH = 30, grad = (arr, i, j) => { const i0 = Math.max(i - 1, 0), i1 = Math.min(i + 1, NX - 1), j0 = Math.max(j - 1, 0), j1 = Math.min(j + 1, NZ - 1); return [(arr[j * NX + i1] - arr[j * NX + i0]) / ((i1 - i0) * CS), (arr[j1 * NX + i] - arr[j0 * NX + i]) / ((j1 - j0) * CS)]; };
  const chunk = (ci, cj) => {
    const pos = [], nor = [], col = [], idx = [], map = new Map();
    const vert = (i, j, c) => {
      const key = (j * NX + i) * 2 + c; let v = map.get(key); if (v !== undefined) return v; v = pos.length / 3; map.set(key, v); const k = j * NX + i;
      const inside = D[k] > 0; pos.push(OX + i * CS, c && inside ? YC[k] : YF[k], OZ + j * CS);
      const [gx, gz] = grad(c ? YC : YF, i, j), s = c ? -1 : 1, l = Math.hypot(gx, 1, gz); nor.push(-gx * s / l, s / l, -gz * s / l);
      const ao = (0.42 + 0.58 * sat(D[k] / 2.5)) * (0.75 + 0.5 * fbm((OX + i * CS) * 0.35, (OZ + j * CS) * 0.35 + (c ? 31 : 0), 3)); col.push(ao, ao * 0.98, ao * 0.95); return v;
    };
    for (let j = cj; j < Math.min(cj + CH, NZ - 1); j++) for (let i = ci; i < Math.min(ci + CH, NX - 1); i++) {
      const k = j * NX + i; if (Math.max(D[k], D[k + 1], D[k + NX], D[k + NX + 1]) <= 0) continue;
      const a = vert(i, j, 0), b = vert(i, j + 1, 0), c = vert(i + 1, j, 0), d = vert(i + 1, j + 1, 0); idx.push(a, b, c, c, b, d);
      const a2 = vert(i, j, 1), b2 = vert(i, j + 1, 1), c2 = vert(i + 1, j, 1), d2 = vert(i + 1, j + 1, 1); idx.push(a2, c2, b2, c2, d2, b2);
    }
    if (!idx.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, rockMat); m.receiveShadow = true; m.castShadow = true; scene.add(m);
  };
  for (let cj = 0; cj < NZ0; cj += CH) for (let ci = 0; ci < NX - 1; ci += CH) chunk(ci, cj);

  // ---------- colisiones y navegación ----------
  const navBase = new Uint8Array(NX * NZ), navCnt = new Uint8Array(NX * NZ);
  for (let k = 0; k < NX * NZ; k++) navBase[k] = D[k] > 0.8 ? 1 : 0;
  const rasterCol = (c, dv) => {
    let i0 = Math.ceil((c.x0 - 0.1 - OX) / CS), i1 = Math.floor((c.x1 + 0.1 - OX) / CS), j0 = Math.ceil((c.z0 - 0.1 - OZ) / CS), j1 = Math.floor((c.z1 + 0.1 - OZ) / CS);
    if (i0 > i1) i0 = i1 = Math.round(((c.x0 + c.x1) / 2 - OX) / CS); if (j0 > j1) j0 = j1 = Math.round(((c.z0 + c.z1) / 2 - OZ) / CS);
    for (let j = Math.max(0, j0); j <= Math.min(NZ - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(NX - 1, i1); i++) navCnt[j * NX + i] += dv;
  };
  W.addCol = (x0, z0, x1, z1, opt = {}) => { const c = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), on: true, nav: opt.nav !== false, ...opt }; W.cols.push(c); if (c.nav) rasterCol(c, 1); return c; };
  W.setCol = (c, on) => { if (c.on === on) return; c.on = on; if (c.nav) rasterCol(c, on ? 1 : -1); };
  W.blocked = (x, z, r = 0.35) => {
    if (bil(D, x, z) < 0.55) return true;
    for (const c of W.cols) if (c.on && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return true;
    return false;
  };
  const walk = (i, j) => i >= 0 && j >= 0 && i < NX && j < NZ && navBase[j * NX + i] === 1 && navCnt[j * NX + i] === 0;
  W.navOk = (x, z) => walk(Math.round((x - OX) / CS), Math.round((z - OZ) / CS));
  const nearest = (x, z) => {
    const ci = Math.round((x - OX) / CS), cj = Math.round((z - OZ) / CS); if (walk(ci, cj)) return [ci, cj];
    for (let r = 1; r < 14; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if ((Math.abs(di) === r || Math.abs(dj) === r) && walk(ci + di, cj + dj)) return [ci + di, cj + dj];
    return null;
  };
  W.navLine = (x0, z0, x1, z1) => { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.3); for (let s = 1; s < n; s++) { const t = s / n; if (!W.navOk(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; } return true; };
  const gS = new Float32Array(NX * NZ), came = new Int32Array(NX * NZ), stamp = new Uint32Array(NX * NZ); let stampN = 0;
  W.findPath = (sx, sz, tx, tz) => {
    const s = nearest(sx, sz), t = nearest(tx, tz); if (!s || !t) return null; const sk = s[1] * NX + s[0], tk = t[1] * NX + t[0]; stampN++;
    const heap = [], hf = []; const push = (k, f) => { let i = heap.length; heap.push(k); hf.push(f); while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; heap[i] = heap[p]; hf[i] = hf[p]; i = p; } heap[i] = k; hf[i] = f; };
    let popF = 0; const pop = () => { popF = hf[0]; const top = heap[0], lk = heap.pop(), lf = hf.pop(); const n = heap.length; if (n) { let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && hf[c + 1] < hf[c]) c++; if (hf[c] >= lf) break; heap[i] = heap[c]; hf[i] = hf[c]; i = c; } heap[i] = lk; hf[i] = lf; } return top; };
    const hfn = (k) => { const dx = Math.abs(k % NX - t[0]), dz = Math.abs((k / NX | 0) - t[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    gS[sk] = 0; came[sk] = -1; stamp[sk] = stampN; push(sk, hfn(sk)); let it = 0, found = false;
    while (heap.length && it++ < 500000) {
      const k = pop(); if (k === tk) { found = true; break; } if (popF - hfn(k) > gS[k] + 1e-3) continue; const i = k % NX, j = k / NX | 0, g = gS[k];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (!walk(ni, nj)) continue; if (di && dj && (!walk(ni, j) || !walk(i, nj))) continue;
        const nk = nj * NX + ni, ng = g + (di && dj ? 1.414 : 1); if (stamp[nk] === stampN && gS[nk] <= ng) continue; stamp[nk] = stampN; gS[nk] = ng; came[nk] = k; push(nk, ng + hfn(nk));
      }
    }
    if (!found) return null; const out = []; let k = tk, c = 0; while (k !== -1) { if (c++ % 3 === 0 || came[k] === -1) out.push({ x: OX + (k % NX) * CS, z: OZ + (k / NX | 0) * CS }); k = came[k]; }
    out.reverse(); out.push({ x: OX + t[0] * CS, z: OZ + t[1] * CS }); return out;
  };

  // ---------- utilidades de colocación ----------
  const rng = mulberry(1987); W.rng = rng;
  W.place = (name, x, z, rot = 0, opt = {}) => {
    const o = spawn(name, opt.s || 1); o.rotation.y = rot; o.position.set(x, (opt.y ?? W.floorY(x, z)) + (opt.dy || 0), z); if (opt.rx) o.rotation.x = opt.rx; if (opt.rz) o.rotation.z = opt.rz; (opt.parent || scene).add(o);
    if (opt.col !== false) { const b = new THREE.Box3().setFromObject(o); if (b.max.x - b.min.x > 0.25) o.userData.col = W.addCol(b.min.x + 0.05, b.min.z + 0.05, b.max.x - 0.05, b.max.z - 0.05); }
    return o;
  };
  const glint = glowTex(); W.glintMat = new THREE.SpriteMaterial({ map: glint, color: 0xfff2c8, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  W.addInter = (o) => { o.on = true; W.inter.push(o); return o; };
  W.zone = (id, x, z, r) => W.zones.push({ id, x, z, r, done: false });

  // ---------- estalagmitas / estalactitas ----------
  const coneG = (flip) => { const g = new THREE.ConeGeometry(0.42, 1.8, 8, 6); g.translate(0, 0.9, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), f = 1 + (fbm(p.getX(i) * 3 + y * 2, p.getZ(i) * 3 + y, 2) - 0.5) * 0.9; p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); } if (flip) g.rotateX(Math.PI); g.computeVertexNormals(); return g; };
  const mk = (g, list) => { const im = new THREE.InstancedMesh(g, W.rockMatI, list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); };
  const mites = [], tites = [], M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  const mineX = 160, nearNode = (x, z, r) => { for (const k in N) if (Math.hypot(x - N[k].x, z - N[k].z) < r) return true; return false; };
  for (let n = 0; n < 9000; n++) {
    const x = OX + rng() * NX * CS, z = OZ + rng() * NZ0 * CS, d = W.dist0(x, z); if (d < 0.7 || x > mineX) continue; const skip = Math.abs(W.dist(x, z) - d) > 0.3;   // junto a la boca de las Profundidades la pared ya no está donde estaba: ahí no se pone nada
    const inH = x > HOUSE.x0 - 6 && x < HOUSE.x1 + 4 && z > HOUSE.z0 - 4 && z < HOUSE.z1 + 4;
    if (d < 1.7 && rng() < 0.75) { let s = 0.35 + rng() * 1.1;
      // las que abultan cortan el paso (al jugador y a ellos), salvo donde taparían un pasillo: ahí se quedan en piedra pequeña
      if (s >= 0.6) { const gx = W.dist(x + 0.4, z) - W.dist(x - 0.4, z), gz = W.dist(x, z + 0.4) - W.dist(x, z - 0.4), gl = Math.hypot(gx, gz) || 1, rr = s * 0.3;
        if (d >= 0.75 && !nearNode(x, z, 2.2) && W.dist(x + gx / gl * (rr + 1.1), z + gz / gl * (rr + 1.1)) > d + 0.75) skip || W.addCol(x - rr, z - rr, x + rr, z + rr); else s = 0.5; }
      E.set((rng() - 0.5) * 0.25, rng() * 6.28, (rng() - 0.5) * 0.25); const mm = new THREE.Matrix4().compose(V.set(x, W.terrainY(x, z) - 0.1, z), Q.setFromEuler(E), S.set(s, s * (0.8 + rng() * 1.2), s)).clone(); skip || mites.push(mm); }
    else if (d > 5.5 && !inH && !nearNode(x, z, 4) && rng() < 0.05) { const s = 1.6 + rng() * 1.8; E.set(0, rng() * 6.28, 0); if (!skip) { mites.push(new THREE.Matrix4().compose(V.set(x, W.terrainY(x, z) - 0.2, z), Q.setFromEuler(E), S.set(s, s * 1.3, s)).clone()); W.addCol(x - s * 0.38, z - s * 0.38, x + s * 0.38, z + s * 0.38); } }
    if (d > 1.0 && !inH && rng() < 0.5) { const h = W.ceilY(x, z) - W.terrainY(x, z), len = Math.min(0.5 + rng() * 3.5, h - 2.5); if (len > 0.3) { const s = len / 1.8, w = 0.5 + rng() * 0.9; E.set(0, rng() * 6.28, 0); skip || tites.push(new THREE.Matrix4().compose(V.set(x, W.ceilY(x, z) + 0.15, z), Q.setFromEuler(E), S.set(w * Math.min(1.6, s + 0.4), s, w * Math.min(1.6, s + 0.4))).clone()); } }
  }
  mk(coneG(false), mites); mk(coneG(true), tites);

  // ---------- hongos bioluminiscentes ----------
  { const list = []; for (let n = 0; n < 2600 && list.length < 900; n++) { const x = OX + rng() * NX * CS, z = OZ + rng() * NZ0 * CS, d = W.dist0(x, z); if (d < 0.25 || d > 0.9 || x > mineX) continue; const h = W.ceilY(x, z) - W.terrainY(x, z), y0 = W.terrainY(x, z) + rng() * h * 0.8; const c = 4 + (rng() * 7 | 0); for (let i = 0; i < c; i++) { const s = 0.02 + rng() * 0.05; list.push(new THREE.Matrix4().compose(V.set(x + (rng() - 0.5) * 0.5, y0 + (rng() - 0.5) * 0.4, z + (rng() - 0.5) * 0.5), Q.identity(), S.set(s, s, s)).clone()); } }
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1.5, 1.0) }), list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.frustumCulled = false; scene.add(im); W.fungi = im; im.visible = false; }

  // ---------- agua ----------
  { const wn = A.tex.dirty_concrete.n.clone(); wn.repeat.set(14, 14); wn.needsUpdate = true; const wm = new THREE.MeshStandardMaterial({ color: 0x0a1513, roughness: 0.06, metalness: 0.5, transparent: true, opacity: 0.86, normalMap: wn, normalScale: new THREE.Vector2(0.25, 0.25) });
    const w = new THREE.Mesh(new THREE.PlaneGeometry(48, 46), wm); w.rotation.x = -Math.PI / 2; w.position.set(100, WATER_Y, 64); w.receiveShadow = true; scene.add(w); W.anim.push((dt) => { wn.offset.x += dt * 0.006; wn.offset.y += dt * 0.004; }); }

  // ---------- luz del agujero de caída ----------
  { const y0 = W.terrainY(N.A.x, N.A.z), y1 = W.ceilY(N.A.x, N.A.z); const g = new THREE.CylinderGeometry(0.9, 1.9, y1 - y0, 20, 1, true); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x4a6a9a, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })); m.position.set(N.A.x, (y0 + y1) / 2, N.A.z); scene.add(m);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1.0, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.8, 1.6) })); hole.rotation.x = Math.PI / 2; hole.position.set(N.A.x, y1 - 0.25, N.A.z); scene.add(hole);
    const moon = new THREE.SpotLight(0x6f8fc8, 14, 30, 0.22, 1, 1.2); moon.position.set(N.A.x, y1 - 0.5, N.A.z); moon.target.position.set(N.A.x, y0, N.A.z); scene.add(moon, moon.target); }

  // ---------- fuentes de luz fijas (pool de 3 luces puntuales para las más cercanas) ----------
  W.sources = []; W.lampPool = []; for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xff9a3c, 0, 13, 1.8); scene.add(l); W.lampPool.push(l); }
  W.addSource = (pos, color, int, on = true, flick = 0.15) => { const s = { pos, color: new THREE.Color(color), int, on, flick }; W.sources.push(s); return s; };
  W.addLamp = (x, z, y, id, lit = false) => {
    const o = spawn('vintage_oil_lamp', 1); o.position.set(x, y ?? W.floorY(x, z), z); scene.add(o); o.traverse(m => m.castShadow = false);
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glint, color: new THREE.Color(3, 1.4, 0.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); fl.scale.setScalar(0.22); fl.position.set(0, 0.2, 0); fl.visible = lit; o.add(fl);
    const pos = new THREE.Vector3(x, o.position.y + 0.3, z), lamp = { id, obj: o, flame: fl, lit, pos, src: W.addSource(pos, 0xff9a3c, 9, lit) }; W.lamps.push(lamp);
    lamp.set = (v) => { lamp.lit = v; fl.visible = v; lamp.src.on = v; };
    W.addInter({ id, kind: 'lamp', pos, lamp }); return lamp;
  };

  buildDecor(W);
  buildHouse(W);
  W.cull = []; extraDecor(W, rock);

  // ---------- las Profundidades, por detrás: unas filas del campo por fotograma, luego un trozo de malla por fotograma, y al final el atrezo
  let stJ = NZ0 + 2, stC = 0; const stList = []; for (let cj = NZ0; cj < NZ - 1; cj += CH) for (let ci = 0; ci < NX - 1; ci += CH) stList.push([ci, cj]); W.deepReady = false;
  W.stream = (all) => { if (W.deepReady) return;
    do {
      if (stJ < NZ) { const jb = Math.min(NZ, stJ + 10); field(stJ, jb); for (let k = stJ * NX; k < jb * NX; k++) navBase[k] = D[k] > 0.8 ? 1 : 0; stJ = jb; }
      else if (stC < stList.length) { let n = 0; while (stC < stList.length && n < 2) { const before = scene.children.length; chunk(stList[stC][0], stList[stC][1]); stC++; if (scene.children.length > before) n++; } }
      else { const dr = mulberry(4242), ml = [], tl = [], fl = [];
        for (let n = 0; n < 5200; n++) { const x = 92 + dr() * 110, z = 161 + dr() * 72, d = W.dist(x, z); if (d < 0.7) continue;
          if (d < 1.7 && dr() < 0.75) { let s = 0.35 + dr() * 1.1; if (s >= 0.6) { const gx = W.dist(x + 0.4, z) - W.dist(x - 0.4, z), gz = W.dist(x, z + 0.4) - W.dist(x, z - 0.4), gl = Math.hypot(gx, gz) || 1, rr = s * 0.3; if (d >= 0.75 && !nearNode(x, z, 2.2) && W.dist(x + gx / gl * (rr + 1.1), z + gz / gl * (rr + 1.1)) > d + 0.75) W.addCol(x - rr, z - rr, x + rr, z + rr); else s = 0.5; }
            E.set((dr() - 0.5) * 0.25, dr() * 6.28, (dr() - 0.5) * 0.25); ml.push(new THREE.Matrix4().compose(V.set(x, W.terrainY(x, z) - 0.1, z), Q.setFromEuler(E), S.set(s, s * (0.8 + dr() * 1.2), s)).clone()); }
          else if (d > 5.5 && !nearNode(x, z, 4) && dr() < 0.07) { const s = 1.6 + dr() * 2.2; E.set(0, dr() * 6.28, 0); ml.push(new THREE.Matrix4().compose(V.set(x, W.terrainY(x, z) - 0.2, z), Q.setFromEuler(E), S.set(s, s * 1.4, s)).clone()); W.addCol(x - s * 0.38, z - s * 0.38, x + s * 0.38, z + s * 0.38); }
          if (d > 1.0 && dr() < 0.55) { const h = W.ceilY(x, z) - W.terrainY(x, z), len = Math.min(0.5 + dr() * 4.5, h - 2.5); if (len > 0.3) { const s = len / 1.8, w = 0.5 + dr() * 0.9; E.set(0, dr() * 6.28, 0); tl.push(new THREE.Matrix4().compose(V.set(x, W.ceilY(x, z) + 0.15, z), Q.setFromEuler(E), S.set(w * Math.min(1.6, s + 0.4), s, w * Math.min(1.6, s + 0.4))).clone()); } } }
        mk(coneG(false), ml); mk(coneG(true), tl);
        for (let n = 0; n < 1500 && fl.length < 520; n++) { const x = 92 + dr() * 110, z = 161 + dr() * 72, d = W.dist(x, z); if (d < 0.25 || d > 0.9) continue; const h = W.ceilY(x, z) - W.terrainY(x, z), y0 = W.terrainY(x, z) + dr() * h * 0.8, c = 4 + (dr() * 7 | 0); for (let i = 0; i < c; i++) { const s = 0.02 + dr() * 0.05; fl.push(new THREE.Matrix4().compose(V.set(x + (dr() - 0.5) * 0.5, y0 + (dr() - 0.5) * 0.4, z + (dr() - 0.5) * 0.5), Q.identity(), S.set(s, s, s)).clone()); } }
        { const im = new THREE.InstancedMesh(W.fungi.geometry, W.fungi.material, fl.length); im.visible = false; fl.forEach((m, i) => im.setMatrixAt(i, m)); im.frustumCulled = false; scene.add(im); }
        buildDeep(W, dr); W.deepReady = true; if (W.onDeep) W.onDeep(); }
    } while (all && !W.deepReady); };

  W.update = (dt, time, camPos) => {
    for (const f of W.anim) f(dt, time);
    for (const o of W.cull) o.visible = Math.abs(o.position.x - camPos.x) + Math.abs(o.position.z - camPos.z) < 58;
    for (const d of W.doors) { const tgt = d.open ? 1 : 0; if (d.t !== tgt) { d.t = clamp(d.t + Math.sign(tgt - d.t) * dt * 1.6, 0, 1); d.apply(d.t); } }
    const lit = W.sources.filter(l => l.on).sort((a, b) => a.pos.distanceToSquared(camPos) - b.pos.distanceToSquared(camPos));
    W.lampPool.forEach((l, i) => { const s = lit[i]; if (s && s.pos.distanceToSquared(camPos) < 1600) { l.position.copy(s.pos); l.color.copy(s.color); l.intensity = s.int * (1 - s.flick + s.flick * Math.sin(time * 11 + i * 2) * Math.sin(time * 7.3)); } else l.intensity = 0; });
    W.glintMat.opacity = 0.25 + 0.3 * Math.abs(Math.sin(time * 2.2));
  };
  return W;
}

// ---------- pequeños constructores ----------
const stdc = (color, rough = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
const BONE = stdc(0xc9c0a8, 0.7), DARK = stdc(0x080808, 1);
// rocas escaneadas (Poly Haven) a la escala pedida; oscurecidas para casar con la cueva
const ROCKS = ['moon_rock_02', 'moon_rock_03', 'rock_07', 'rock_09', 'moon_rock_01', 'rock_moss_set_01'];
let rockParts = null;
export function rock(W, size, light = false) {
  if (!rockParts) { rockParts = []; for (const n of ROCKS) for (const p of parts(n)) { const m = p.mat.clone(); m.color.multiplyScalar(0.55); rockParts.push({ ...p, mat: m, tris: p.geo.index ? p.geo.index.count / 3 : p.geo.attributes.position.count / 3 }); } }
  if (!rockParts.length) { const d = new THREE.Mesh(new THREE.DodecahedronGeometry(size * 0.5, 0), W.rockMatI); d.castShadow = true; return d; }
  const pool = light ? rockParts.filter(p => p.tris < 7000) : rockParts, p = (pool.length ? pool : rockParts)[W.rng() * (pool.length || rockParts.length) | 0], o = new THREE.Mesh(p.geo, W.rockMatI);
  o.scale.setScalar(size / Math.max(p.size.x, p.size.y, p.size.z)); o.castShadow = !light; o.receiveShadow = true; return o;
}
// excursionista muerto (muertos.js); los espeleólogos del 87 y el guarda conservan el casco, caído junto a la cabeza
function corpse(W, x, z, rot, helmetColor = 0xc8a020) {
  const g = new THREE.Group(), y = W.floorY(x, z), R = W.rng;
  if (A.muertos) g.add(deadHiker(R));
  if (helmetColor) { const h = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 10, 0, 6.28, 0, 1.5), stdc(helmetColor, 0.45)); h.position.set(0.3 + R() * 0.15, 0.1, 0.22 + R() * 0.2); h.rotation.set(1.9 + R() * 0.5, R() * 6, 0.4); h.scale.set(1, 1.1, 1); g.add(h); }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.position.set(x, y, z); g.rotation.y = rot; W.scene.add(g); (W.bodies = W.bodies || []).push({ x: x - Math.sin(rot) * 0.8, z: z - Math.cos(rot) * 0.8, y: y + 0.2 }); return g;
}
function oldTent(W, x, z, rot, color = 0x4f5a3a) {
  const grp = new THREE.Group(), sh = new THREE.Shape(); sh.moveTo(-1.1, 0); sh.lineTo(0, 1.25); sh.lineTo(1.1, 0); sh.lineTo(-1.1, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 2.4, bevelEnabled: false, steps: 10 }); g.translate(0, 0, -1.2); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const zz = p.getZ(i), yy = p.getY(i), sag = 0.72 + 0.28 * Math.cos(zz * 2.4); p.setY(i, yy * (0.86 + 0.14 * sag) - (yy > 1 ? (1 - sag) * 0.16 : 0)); p.setX(i, p.getX(i) * (1 + 0.05 * Math.sin(zz * 5 + yy * 3))); }
  g.computeVertexNormals(); const cm = mat('denim_fabric_03', 0.9, 0.9, { side: THREE.DoubleSide }); cm.color.setHex(color).multiplyScalar(1.6);
  const m = new THREE.Mesh(g, [new THREE.MeshBasicMaterial({ visible: false }), cm]); grp.add(m);
  { const bs = new THREE.Mesh(new THREE.ShapeGeometry(sh), cm); bs.position.z = -1.19; bs.scale.y = 0.98; grp.add(bs); const fs2 = new THREE.Shape(); fs2.moveTo(-1.1, 0); fs2.lineTo(0, 1.25); fs2.lineTo(1.1, 0); fs2.lineTo(0.5, 0); fs2.lineTo(0.06, 0.98); fs2.lineTo(-0.38, 0); fs2.lineTo(-1.1, 0); const fr = new THREE.Mesh(new THREE.ShapeGeometry(fs2), cm); fr.position.z = 1.19; fr.scale.y = 0.98; grp.add(fr); const dark = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.1), new THREE.MeshBasicMaterial({ color: 0x010101 })); dark.position.set(0, 0.5, -0.2); grp.add(dark); }
  const pm = stdc(0x6a6458, 0.5, { metalness: 0.6 }), rm = stdc(0x8a7a5a, 1);
  for (const zz of [-1.22, 1.22]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.3, 6), pm); pole.position.set(0, 0.63, zz); pole.rotation.z = zz > 0 ? 0.06 : -0.03; grp.add(pole);
    for (const sx of [-1, 1]) { const L = 1.9, line = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, L, 4), rm); line.position.set(sx * 0.62, 0.6, zz + Math.sign(zz) * 0.55); line.rotation.set(Math.sign(zz) * 0.55, 0, sx * 0.72); grp.add(line); const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.006, 0.18, 5), pm); peg.position.set(sx * 1.25, 0.05, zz + Math.sign(zz) * 1.05); peg.rotation.z = sx * 0.4; grp.add(peg); } }
  const floorM = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.3), stdc(0x1c1e1a, 1)); floorM.rotation.x = -Math.PI / 2; floorM.position.y = 0.02; grp.add(floorM);
  const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.3, 5, 10), mat('denim_fabric_03', 2, 2, { color: 0x3a4658 })); bag.rotation.x = Math.PI / 2; bag.scale.set(1.2, 1, 0.55); bag.position.set(0.25, 0.1, 0.1); grp.add(bag);
  grp.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); grp.position.set(x, W.floorY(x, z) - 0.05, z); grp.rotation.y = rot; W.scene.add(grp);
  W.addCol(x - 0.9, z - 0.9, x + 0.9, z + 0.9); return grp;
}
function rockPile(W, x, z, id) {
  const g = new THREE.Group(); for (let i = 0; i < 7; i++) { const s = 0.1 + W.rng() * 0.11, r = rock(W, s, true); r.position.set((W.rng() - 0.5) * 0.6, -s * 0.08, (W.rng() - 0.5) * 0.6); r.rotation.set((W.rng() - 0.5) * 0.5, W.rng() * 6, (W.rng() - 0.5) * 0.5); r.castShadow = true; g.add(r); }
  g.position.set(x, W.floorY(x, z), z); W.scene.add(g); W.addInter({ id, kind: 'pickup', item: 'piedra', n: 3, pos: new THREE.Vector3(x, g.position.y + 0.15, z), obj: g });
}
function wallText(W, x, z, y, rotY, text, color = '#d8d8c8', size = 2.2) {
  const t = canvasTex(512, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = color; g.font = 'bold 74px "Segoe Print","Comic Sans MS",cursive'; g.textAlign = 'center'; const lines = text.split('\n'); lines.forEach((l, i) => { g.save(); g.translate(w / 2, h / 2 + (i - (lines.length - 1) / 2) * 84); g.rotate((i % 2 ? 1 : -1) * 0.04); g.globalAlpha = 0.85; g.fillText(l, 0, 20); g.restore(); }); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size / 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 1, depthWrite: false })); m.position.set(x, y, z); m.rotation.y = rotY; W.scene.add(m); return m;
}

// modelos de objetos recogibles
const ITEM_MODEL = { cinta: ['medical_tape', 2.2], botiquin: ['medical_box', 1], hacha: ['hatchet', 1], pistola: ['service_pistol', 1], balas: ['ammo_box', 0.6], cizalla: ['bolt_cutters_01', 1], despertador: ['alarm_clock_01', 1] };
export function itemVisual(item) {
  if (ITEM_MODEL[item]) { const o = spawn(ITEM_MODEL[item][0], ITEM_MODEL[item][1]); return o; }
  const g = new THREE.Group(), add = (geo, m, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; g.add(o); return o; };
  switch (item) {
    case 'pilas': add(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 10), stdc(0xb87333, 0.35, { metalness: 0.7 }), -0.02, 0.014, 0, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 10), stdc(0x222222, 0.4, { metalness: 0.5 }), 0.02, 0.014, 0.03, 0, Math.PI / 2 + 0.4); break;
    case 'escopeta': { const wood = stdc(0x4a2c18, 0.6), steel = new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.35, metalness: 0.8 });   // culata hacia +z, cañones hacia -z
      add(new THREE.BoxGeometry(0.042, 0.1, 0.3), wood, 0, 0.022, 0.3, 0.16); add(new THREE.BoxGeometry(0.04, 0.06, 0.12), wood, 0, 0.035, 0.1, 0.5); add(new THREE.BoxGeometry(0.048, 0.066, 0.2), steel, 0, 0.07, -0.04);
      for (const sx of [-0.0135, 0.0135]) add(new THREE.CylinderGeometry(0.0135, 0.0135, 0.56, 10), steel, sx, 0.082, -0.42, Math.PI / 2); add(new THREE.BoxGeometry(0.05, 0.034, 0.26), wood, 0, 0.056, -0.3);
      add(new THREE.TorusGeometry(0.026, 0.004, 5, 12, Math.PI), steel, 0, 0.036, 0.0, 0, Math.PI).rotation.y = Math.PI / 2; add(new THREE.BoxGeometry(0.006, 0.03, 0.008), steel, 0, 0.03, -0.005, 0.3); break; }
    case 'cartuchos': for (let i = 0; i < 5; i++) { const a = i * 1.3, x = Math.cos(a) * 0.035 * (i ? 1 : 0), z = Math.sin(a) * 0.035 * (i ? 1 : 0); add(new THREE.CylinderGeometry(0.0105, 0.0105, 0.05, 8), stdc(0xa01c14, 0.5), x, 0.027, z); add(new THREE.CylinderGeometry(0.0112, 0.0112, 0.012, 8), new THREE.MeshStandardMaterial({ color: 0xb08a3a, roughness: 0.35, metalness: 0.8 }), x, 0.006, z); } break;
    case 'bengala': { const f = flareMesh(false); f.position.set(0, 0.036, 0); f.rotation.y = 0.5; const f2 = flareMesh(false); f2.position.set(0.05, 0.036, 0.03); f2.rotation.y = 0.95; g.add(f, f2); g.traverse(o => o.castShadow = true); } break;
    case 'venda': add(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 14), stdc(0xe8e4d8, 0.95), 0, 0.035, 0, 0, Math.PI / 2); break;
    case 'tela': add(new THREE.BoxGeometry(0.28, 0.035, 0.2), stdc(0x6a5a4a, 1), 0, 0.02, 0); add(new THREE.BoxGeometry(0.22, 0.03, 0.18), stdc(0x7a6850, 1), 0.02, 0.05, 0.01, 0, 0.1); break;
    case 'cuerda': add(new THREE.TorusGeometry(0.13, 0.025, 8, 20), stdc(0xa89060, 1), 0, 0.03, 0, Math.PI / 2); add(new THREE.TorusGeometry(0.11, 0.025, 8, 20), stdc(0x9a8050, 1), 0.01, 0.07, 0, Math.PI / 2); break;
    case 'estaca': for (let i = 0; i < 3; i++) add(new THREE.ConeGeometry(0.025, 0.7, 6), stdc(0x5a4028, 1), i * 0.05 - 0.05, 0.03 + i * 0.01, 0, Math.PI / 2 + 0.05 * i, i * 0.15); break;
    case 'latas': if (has('can_rusted')) { for (let i = 0; i < 3; i++) { const c = spawn('can_rusted', 0.62); c.position.set(i * 0.085 - 0.08, i === 2 ? 0.035 : 0, (i % 2) * 0.07); if (i === 2) c.rotation.z = Math.PI / 2; c.rotation.y = i * 2.1; g.add(c); } break; } for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 12), stdc(0x8a8a82, 0.35, { metalness: 0.9 }), i * 0.08 - 0.08, 0.05, (i % 2) * 0.06); break;
    case 'llave': add(new THREE.TorusGeometry(0.018, 0.005, 6, 12), stdc(0xb09040, 0.3, { metalness: 1 }), 0, 0.006, 0, Math.PI / 2); add(new THREE.BoxGeometry(0.05, 0.006, 0.008), stdc(0xb09040, 0.3, { metalness: 1 }), 0.04, 0.006, 0); break;
    case 'fusible': add(new THREE.CylinderGeometry(0.02, 0.02, 0.09, 10), stdc(0xd8e8e8, 0.1, { metalness: 0.2, transparent: true, opacity: 0.7 }), 0, 0.02, 0, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10), stdc(0xb09040, 0.3, { metalness: 1 }), 0.045, 0.02, 0, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10), stdc(0xb09040, 0.3, { metalness: 1 }), -0.045, 0.02, 0, 0, Math.PI / 2); break;
    case 'powerbank': add(new THREE.BoxGeometry(0.07, 0.02, 0.14), stdc(0x15151a, 0.3), 0, 0.01, 0); break;
    case 'dinamita': for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 10), stdc(0x9a2018, 0.8), i * 0.042 - 0.042, 0.02, 0, Math.PI / 2); add(new THREE.BoxGeometry(0.14, 0.045, 0.03), stdc(0x111111, 0.9), 0, 0.02, 0); break;
    case 'spray': if (has('lubricant_spray')) { const c = spawn('lubricant_spray', 1.25); c.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.setRGB(1, 0.45, 0.4); } }); g.add(c); break; } add(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 12), stdc(0xb01818, 0.4), 0, 0.09, 0); break;
    case 'bomba_reloj': { const d = itemVisual('dinamita'); g.add(d); const c = spawn('alarm_clock_01'); c.position.set(0, 0.045, 0); c.scale.multiplyScalar(0.8); g.add(c); break; }
    case 'senuelo': add(new THREE.SphereGeometry(0.03, 10, 8), stdc(0xc8a040, 0.3, { metalness: 1 }), 0, 0.03, 0); add(new THREE.TorusGeometry(0.05, 0.006, 5, 14), stdc(0x8a7a5a, 1), 0.04, 0.008, 0.02, Math.PI / 2); break;
    case 'campana': add(new THREE.SphereGeometry(0.03, 10, 8), stdc(0xc8a040, 0.3, { metalness: 1 }), 0, 0.03, 0); break;
    default: add(new THREE.BoxGeometry(0.21, 0.004, 0.29), stdc(item === 'foto' ? 0xe8e6e0 : 0xd8cfae, 1), 0, 0.004, 0);
  }
  return g;
}
export function addPickup(W, id, item, n, x, z, opt = {}) {
  const o = itemVisual(item); const y = opt.y ?? W.floorY(x, z); o.position.set(x, y + (opt.dy || 0.01), z); o.rotation.y = opt.rot ?? W.rng() * 6.28; if (opt.rz) o.rotation.z = opt.rz; W.scene.add(o);
  const s = new THREE.Sprite(W.glintMat); s.scale.setScalar(0.16); s.position.y = 0.12; o.add(s);
  return W.addInter({ id, kind: 'pickup', item, n, pos: new THREE.Vector3(x, y + 0.1, z), obj: o });
}
export function addNote(W, id, note, x, z, opt = {}) {
  const o = itemVisual(opt.photo ? 'foto' : 'nota'); const y = opt.y ?? W.floorY(x, z); o.position.set(x, y + 0.012, z); o.rotation.y = opt.rot ?? W.rng() * 6.28; if (opt.wall) { o.rotation.set(Math.PI / 2, 0, 0); o.rotation.y = opt.rot || 0; o.rotation.order = 'YXZ'; }
  W.scene.add(o); const s = new THREE.Sprite(W.glintMat); s.scale.setScalar(0.2); s.position.y = 0.1; o.add(s);
  return W.addInter({ id, kind: 'note', note, pos: new THREE.Vector3(x, y + 0.1, z), obj: o });
}

// atrezo de las Profundidades (se llama cuando la zona ya está cargada): restos de una expedición vieja, un segundo nido y cosas que coger
function buildDeep(W, R) {
  const { N, scene } = W, free = (n, a0, r0 = 1.5) => { for (let r = r0; r < 9; r += 0.6) for (let k = 0; k < 10; k++) { const a = a0 + k * 0.63, x = n.x + Math.cos(a) * r, z = n.z + Math.sin(a) * r; if (!W.blocked(x, z, 0.45) && W.dist(x, z) > 1.3) return [x, z]; } return [n.x, n.z]; };
  const pick = (id, item, n, node, a0, r0) => { const [x, z] = free(node, a0, r0); return addPickup(W, id, item, n, x, z); };
  W.zone('z_deep', N.S1.x, N.S1.z, 3.5); W.zone('z_deep2', N.S4.x, N.S4.z, 8); W.zone('z_deep3', N.S6.x, N.S6.z, 6);
  // S2: campamento de la expedición del 87
  { const [x, z] = free(N.S2, 0.4, 2.5); oldTent(W, x, z, R() * 6, 0x5a4a34); const [cx, cz] = free(N.S2, 2.2, 2); corpse(W, cx, cz, R() * 6); pick('p_s2_pilas', 'pilas', 2, N.S2, 3.3); pick('p_s2_cuerda', 'cuerda', 2, N.S2, 4.4); pick('p_s2_botiquin', 'botiquin', 1, N.S2, 5.3, 3); pick('p_s2_beng', 'bengala', 2, N.S2, 1.2, 4); pick('p_s2_despertador', 'despertador', 1, N.S2, 5.9, 4); }
  // S3: sala lateral con estacas y latas
  { pick('p_s3_estaca', 'estaca', 3, N.S3, 0.5); pick('p_s3_latas', 'latas', 2, N.S3, 2.6); pick('p_s3_tela', 'tela', 2, N.S3, 4.2); const [cx, cz] = free(N.S3, 5.2, 2.5); corpse(W, cx, cz, R() * 6, 0); }
  // S4: la gran sima, con colgados
  if (A.muertos && A.muertos.colg_verde) { let n = 0; for (let i = 0; i < 80 && n < 4; i++) { const a = R() * 6.28, r = 2 + R() * 9, x = N.S4.x + Math.cos(a) * r, z = N.S4.z + Math.sin(a) * r, cy = W.ceilY(x, z), h = cy - W.floorY(x, z); if (W.dist(x, z) < 2.2 || h < 3.3 || h > 13 || W.blocked(x, z, 0.6)) continue;
      const g = hangedHiker(R, Math.max(0.35, h - 1.9 - (1.15 + R() * 0.3))); g.position.set(x, cy + 0.1, z); g.rotation.y = R() * 6.28; scene.add(g); W.addCol(x - 0.2, z - 0.2, x + 0.2, z + 0.2); const u = g.userData; (W.bodies = W.bodies || []).push({ x: g.position.x, z: g.position.z, y: W.floorY(g.position.x, g.position.z) + 1.35, u }); W.anim.push((dt, t) => { u.kick = (u.kick || 0) * Math.exp(-dt * 0.9); u.swing.rotation.x = (0.035 + u.kick * 0.045) * Math.sin((t || 0) * 0.9 + u.ph); u.swing.rotation.z = (0.025 + u.kick * 0.025) * Math.sin((t || 0) * 0.63 + u.ph * 2); }); n++; } }
  pick('p_s4_dinamita', 'dinamita', 1, N.S4, 1.0, 5); pick('p_s4_venda', 'venda', 2, N.S4, 3.6, 6); pick('p_s4_powerbank', 'powerbank', 1, N.S4, 5.0, 4);
  // S5 y S6: segundo nido, con huesos y lo que llevaban los que acabaron aquí
  { const f = N.S6; for (let i = 0; i < 12; i++) { const a = R() * 6.28, d = R() * 6, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d; if (W.dist(x, z) > 1) { bonePile(W, x, z, 6 + (R() * 7 | 0), 0.9); if (R() < 0.6) { const s = skull(); s.position.set(x + R() - 0.5, W.floorY(x, z) + 0.09, z + R() - 0.5); s.rotation.set(R() - 0.5, R() * 6, R() - 0.5); scene.add(s); } } }
    const [cx, cz] = free(f, 1.5, 2); corpse(W, cx, cz, R() * 6, 0xa02020); pick('p_s6_cartuchos', 'cartuchos', 4, f, 2.8); pick('p_s6_balas', 'balas', 4, f, 4.1); pick('p_s6_botiquin', 'botiquin', 1, f, 5.4); pick('p_s6_pilas', 'pilas', 2, f, 0.3, 3); pick('p_s5_spray', 'spray', 2, N.S5, 1); }
  // S7: lo más hondo
  { pick('p_s7_dinamita', 'dinamita', 1, N.S7, 0.8); pick('p_s7_beng', 'bengala', 3, N.S7, 2.9); pick('p_s7_cuerda', 'cuerda', 1, N.S7, 4.6); const [cx, cz] = free(N.S7, 5.6, 2.5); corpse(W, cx, cz, R() * 6); }
}
function buildDecor(W) {
  const { N, scene } = W, R = W.rng;
  // --- A: sala de la caída
  { const g = new THREE.Group(); for (let i = 0; i < 22; i++) { const s = 0.4 + R() * 1.0, r = rock(W, s), a = R() * 6.28, d = R() * 2.4; r.position.set(Math.cos(a) * d, (2.4 - d) * 0.24 - s * 0.14, Math.sin(a) * d); r.rotation.set((R() - 0.5) * 0.7, R() * 6, (R() - 0.5) * 0.7); g.add(r); } g.position.set(N.A.x, W.terrainY(N.A.x, N.A.z), N.A.z); scene.add(g); W.addCol(N.A.x - 1.3, N.A.z - 1.3, N.A.x + 1.3, N.A.z + 1.3); }
  addNote(W, 'n_poster', 'poster', N.A.x + 3.2, N.A.z + 2.5, { photo: 1 });
  rockPile(W, 'rk_a', N.A.x - 3, N.A.z - 2.5);
  addPickup(W, 'p_a_venda', 'venda', 1, N.A.x + 2.2, N.A.z - 3.2);
  // --- B
  wallText(W, 49.5, 92.6, W.floorY(49, 93.5) + 1.5, 0.2, 'NO HAGAS\nRUIDO', '#cfcfbf', 1.8);
  W.zone('z_first', 44, 96, 4);
  // --- C: campamento de 1987
  { const c = N.C; oldTent(W, c.x - 3.5, c.z - 3, 0.5); oldTent(W, c.x + 3.6, c.z - 3.8, -0.4, 0x6a3a2a);
    W.place('stone_fire_pit', c.x, c.z + 0.5, 0, { s: 0.9 }); W.place('wooden_crate_02', c.x - 4.6, c.z + 2.6, 0.3); W.place('wooden_crate_02', c.x - 4.2, c.z + 3.6, 1.1, { s: 0.8 }); W.place('Barrel_01', c.x + 4.6, c.z + 2.2, 0); W.place('old_military_crate', c.x + 1.2, c.z + 4.4, 0.2); W.place('vintage_suitcase', c.x - 1.6, c.z + 4.2, 1.2, { col: false }); W.place('wooden_ladder', c.x + 5.6, c.z - 0.6, 0.3, { rx: 0, rz: 0.25, col: false }); W.place('metal_jerrycan', c.x + 3.9, c.z + 3.2, 2, { col: false });
    W.addLamp(c.x + 1.2, c.z + 4.4, W.floorY(c.x + 1.2, c.z + 4.4) + 0.42, 'l_camp');
    corpse(W, c.x - 3.3, c.z - 2.6, 0.5, 0);
    addNote(W, 'n_diario', 'diario', c.x - 1.0, c.z + 1.8); addNote(W, 'n_equipo', 'equipo', c.x + 3.4, c.z - 2.4);
    addPickup(W, 'p_c_hacha', 'hacha', 1, c.x - 4.5, c.z + 2.6, { y: W.floorY(c.x - 4.6, c.z + 2.6) + 0.52, rz: 0 }); addPickup(W, 'p_c_cinta', 'cinta', 1, c.x + 1.0, c.z + 4.3, { y: W.floorY(c.x + 1.2, c.z + 4.4) + 0.42 });
    addPickup(W, 'p_c_pilas', 'pilas', 1, c.x + 3.2, c.z - 3.2); addPickup(W, 'p_c_tela', 'tela', 1, c.x - 2.6, c.z - 2.2); addPickup(W, 'p_c_latas', 'latas', 1, c.x + 0.9, c.z + 0.9); addPickup(W, 'p_c_cuerda', 'cuerda', 1, c.x + 5.2, c.z + 0.6);
    W.zone('z_camp', c.x, c.z, 6); }
  // --- D: bifurcación
  // excursionistas colgados por los pies: cerca de cada sitio se busca un punto con techo alto y apartado de la pared; la cabeza queda a la altura de la cara
  if (A.muertos && A.muertos.colg_verde) { const R = W.rng, list = [];
    const hang = (x, z) => { const cy = W.ceilY(x, z), h = cy - W.floorY(x, z), len = Math.max(0.35, h - 1.9 - (1.15 + R() * 0.3)), g = hangedHiker(R, len);
      g.position.set(x, cy + 0.1, z); g.rotation.y = R() * 6.28; W.scene.add(g); W.addCol(x - 0.2, z - 0.2, x + 0.2, z + 0.2); list.push([x, z]);
      const u = g.userData; (W.bodies = W.bodies || []).push({ x: g.position.x, z: g.position.z, y: W.floorY(g.position.x, g.position.z) + 1.35, u }); W.anim.push((dt, t) => { u.kick = (u.kick || 0) * Math.exp(-dt * 0.9); u.swing.rotation.x = (0.035 + u.kick * 0.045) * Math.sin((t || 0) * 0.9 + u.ph); u.swing.rotation.z = (0.025 + u.kick * 0.025) * Math.sin((t || 0) * 0.63 + u.ph * 2); }); };
    for (const [n, a0] of [[N.C, 1], [N.D, 4], [N.E, 2.5], [N.F, 0.6], [N.F, 3.6], [N.F2, 5], [N.K, 1.5]]) { let done = false;
      for (let r = 2; r < 8 && !done; r += 0.75) for (let k = 0; k < 10 && !done; k++) { const a = a0 + k * 0.63, x = n.x + Math.cos(a) * r, z = n.z + Math.sin(a) * r; if (W.inHouse(x, z) || W.dist(x, z) < 2 || W.inWater(x, z) || list.some(q => Math.hypot(q[0] - x, q[1] - z) < 5)) continue;
        const h = W.ceilY(x, z) - W.floorY(x, z); if (h < 3.3 || h > 9) continue; hang(x, z); done = true; } }
    hang(HOUSE.x0 - 6, HOUSE.z0 + 2.2);   // en la caverna de la casa, a un lado del camino a la puerta (techo alto: cuerda larga)
    W.hanged = list; }
  corpse(W, N.D.x + 1.5, N.D.z - 2.2, 2.2); addPickup(W, 'p_d_tela', 'tela', 1, N.D.x + 1.0, N.D.z - 1.4); rockPile(W, 'rk_d', N.D.x - 1.5, N.D.z + 2); addPickup(W, 'p_d_estaca', 'estaca', 1, N.D.x + 2.2, N.D.z + 1.6);
  W.zone('z_fork', N.D.x, N.D.z, 4);
  // --- E: galería inundada
  addPickup(W, 'p_a_beng', 'bengala', 2, N.A.x + 2.5, N.A.z + 2); addPickup(W, 'p_e_beng', 'bengala', 2, N.E.x - 4, N.E.z + 5); addPickup(W, 'p_f2_beng', 'bengala', 2, N.F2.x - 1, N.F2.z + 2); addPickup(W, 'p_k_beng', 'bengala', 2, N.K.x - 1, N.K.z + 3); addPickup(W, 'p_k_dinamita', 'dinamita', 1, N.K.x + 1.2, N.K.z + 2.6); addPickup(W, 'p_e_despertador', 'despertador', 1, N.E.x - 3.4, N.E.z + 4.2); addPickup(W, 'p_f2_dinamita', 'dinamita', 1, N.F2.x - 2.6, N.F2.z + 0.4);
  addPickup(W, 'p_e_pilas', 'pilas', 1, N.E.x - 5, N.E.z + 4); addPickup(W, 'p_e_cuerda', 'cuerda', 1, N.E.x + 6, N.E.z - 3); rockPile(W, 'rk_e', N.DE.x + 0.8, N.DE.z);
  W.zone('z_water', N.E.x, N.E.z + 6, 5);
  { const e = N.E2; corpse(W, e.x + 2, e.z - 1.5, -1, 0x355a35); addNote(W, 'n_ranger', 'ranger', e.x + 1.2, e.z - 0.6); addPickup(W, 'p_llave', 'llave', 1, e.x + 2.2, e.z - 0.9); addPickup(W, 'p_pistola', 'pistola', 1, e.x + 2.9, e.z - 2.1); addPickup(W, 'p_e2_balas', 'balas', 3, e.x + 2.6, e.z - 2.5); addPickup(W, 'p_e2_venda', 'venda', 1, e.x + 0.6, e.z + 1.6); }
  addPickup(W, 'p_eh_pilas', 'pilas', 1, N.EH.x, N.EH.z + 0.8); rockPile(W, 'rk_eh', N.EH.x + 3, N.EH.z + 1.5);
  // --- F: el nido
  { const f = N.F; for (let i = 0; i < 16; i++) { const a = R() * 6.28, d = R() * 8; const x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d; if (W.dist(x, z) > 1) { bonePile(W, x, z, 6 + (R() * 8 | 0), 0.9); if (R() < 0.6) { const s = skull(); s.position.set(x + R() - 0.5, W.floorY(x, z) + 0.09, z + R() - 0.5); s.rotation.set(R() - 0.5, R() * 6, R() - 0.5); scene.add(s); } } }
    // pila de pertenencias
    const g = new THREE.Group(); const cols = [0x8a2a2a, 0x2a4a7a, 0x3a6a3a, 0x7a6a2a, 0x555555, 0x7a3a6a]; for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.14 + R() * 0.05, 0.2 + R() * 0.15, 4, 10), mat('denim_fabric_03', 2, 2, { color: cols[i % 6] })); const a = R() * 6.28, d = R() * 1.1; b.position.set(Math.cos(a) * d, 0.12 + (1.1 - d) * 0.5 * R(), Math.sin(a) * d); b.rotation.set(R(), R() * 6, R()); b.castShadow = true; g.add(b); } g.position.set(f.x + 4.5, W.floorY(f.x + 4.5, f.z + 3), f.z + 3); scene.add(g); W.addCol(f.x + 3.8, f.z + 2.3, f.x + 5.2, f.z + 3.7);
    addNote(W, 'n_nido', 'nido', f.x + 3.4, f.z + 2.0); addNote(W, 'n_ids', 'ids', f.x + 3.3, f.z + 4.0, { photo: 1 });
    addPickup(W, 'p_f_cinta', 'cinta', 1, f.x + 5.4, f.z + 2.0); addPickup(W, 'p_f_venda', 'venda', 1, f.x + 3.6, f.z + 3.4); addPickup(W, 'p_f_power', 'powerbank', 1, f.x + 5.2, f.z + 4.2); addPickup(W, 'p_f_tela', 'tela', 2, f.x + 4.4, f.z + 1.6);
    W.zone('z_nest', f.x, f.z, 9);
    const e = N.F2; W.place('old_military_crate', e.x + 1.5, e.z + 1.5, 0.7); addPickup(W, 'p_fusible', 'fusible', 1, e.x + 1.5, e.z + 1.5, { y: W.floorY(e.x + 1.5, e.z + 1.5) + 0.36 }); addPickup(W, 'p_f2_pilas', 'pilas', 2, e.x - 1, e.z + 2); bonePile(W, e.x, e.z, 14, 2); corpse(W, e.x - 1.8, e.z - 0.5, 1, 0xa0a0a0); addNote(W, 'n_electricista', 'electricista', e.x - 1.0, e.z + 0.2); }
  rockPile(W, 'rk_fh', N.FH.x, N.FH.z + 0.8); addPickup(W, 'p_fh_estaca', 'estaca', 1, N.FH.x + 4, N.FH.z - 3);
  // --- G
  W.zone('z_g', N.G.x, N.G.z, 3); wallText(W, 109, 95.2, W.floorY(109, 96.4) + 1.6, 0.0, 'ELLOS\nOYEN', '#a01010', 1.6);
  // --- H: caverna de la casa — valla y buzón
  { const h = W.HOUSE; W.zone('z_house', h.x0 - 8, 98, 6);
    const post = new THREE.BoxGeometry(0.09, 1.0, 0.09), pm = mat('weathered_plank_siding', 0.3, 1);
    for (let i = 0; i < 9; i++) { if (i === 4) continue; const z = h.z0 - 1 + i * 1.5; const p = new THREE.Mesh(post, pm); p.position.set(h.x0 - 6, W.floorY(h.x0 - 6, z) + 0.45, z); p.rotation.z = (R() - 0.5) * 0.25; p.castShadow = true; scene.add(p); }
    const mb = new THREE.Group(); const mp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), pm); mp.position.y = 0.55; const bx = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.45), stdc(0x5a1a14, 0.6, { metalness: 0.4 })); bx.position.y = 1.18; mb.add(mp, bx); mb.position.set(h.x0 - 6, W.floorY(h.x0 - 6, 99.6), 99.6); mb.traverse(o => o.castShadow = true); scene.add(mb);
    addNote(W, 'n_buzon', 'buzon', h.x0 - 6.25, 99.6, { y: mb.position.y + 1.3 });
    addPickup(W, 'p_h_estaca', 'estaca', 2, h.x0 - 5.6, h.z0 - 1.6); addPickup(W, 'p_h_estaca2', 'estaca', 1, h.x1 + 3, h.z1 + 2); rockPile(W, 'rk_h', h.x0 - 9, 104); rockPile(W, 'rk_h2', h.x1 + 5, 92);
    W.place('Barrel_01', h.x0 + 3, h.z0 - 1.2, 0); W.place('wooden_crate_02', h.x0 + 4.2, h.z0 - 1.3, 0.4); }
  // --- mina: puntales, raíles, verja
  { const wm = mat('weathered_plank_siding', 0.5, 2), rm = mat('rusty_metal_02', 4, 0.2), path = [N.I, N.J, N.K];
    for (let s = 0; s < 2; s++) { const a = path[s], b = path[s + 1], L = Math.hypot(b.x - a.x, b.z - a.z), ang = Math.atan2(b.x - a.x, b.z - a.z);
      for (let d = 1.5; d < L - (s ? 5 : 0); d += 3.2) { const x = a.x + (b.x - a.x) * d / L, z = a.z + (b.z - a.z) * d / L, y = W.floorY(x, z), g = new THREE.Group();
        for (const sd of [-1, 1]) { const p = new THREE.Mesh(boxUV(0.2, 2.5, 0.2, 1), wm); p.position.set(sd * 1.5, 1.25, 0); p.rotation.z = -sd * 0.05; g.add(p); } const top = new THREE.Mesh(boxUV(3.5, 0.22, 0.22, 1), wm); top.position.y = 2.55; g.add(top);
        g.position.set(x, y - 0.05, z); g.rotation.y = ang; g.traverse(o => { o.castShadow = o.receiveShadow = true; }); scene.add(g); }
      for (const sd of [-0.45, 0.45]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, L), rm); const mx = (a.x + b.x) / 2 + Math.cos(ang) * sd, mz = (a.z + b.z) / 2 - Math.sin(ang) * sd; r.position.set(mx, (W.floorY(a.x, a.z) + W.floorY(b.x, b.z)) / 2 + 0.06, mz); r.rotation.y = ang; r.rotation.x = -Math.atan2(W.floorY(b.x, b.z) - W.floorY(a.x, a.z), L); r.rotation.order = 'YXZ'; scene.add(r); } }
    // verja
    const gx = N.I.x + 3.5, gy = W.floorY(gx, 97.4), gate = new THREE.Group(), bm = stdc(0x2a2420, 0.6, { metalness: 0.8 });
    if (has('large_iron_gate')) { for (const zz of [-1.62, 1.62]) { const gt = spawn('large_iron_gate', 1.1); gt.rotation.y = Math.PI / 2; gt.position.set(0, 0, zz); gate.add(gt); } } else { for (let i = 0; i < 16; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.2, 6), bm); b.position.set(0, 1.6, -3 + i * 0.4); gate.add(b); } for (const y of [0.3, 1.6, 2.9]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 6.4), bm); b.position.y = y; gate.add(b); } }
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 12), stdc(0x6a6a6a, 0.4, { metalness: 1 })); chain.position.set(-0.05, 1.2, 0); gate.add(chain);
    gate.position.set(gx, gy, 97.2); gate.rotation.y = 0.37; gate.traverse(o => o.castShadow = true); scene.add(gate); W.gate = gate; W.gateCol = W.addCol(gx - 0.9, 93.5, gx + 0.9, 101.5);
    W.addInter({ id: 'gate', kind: 'gate', pos: new THREE.Vector3(gx - 0.3, gy + 1.2, 97.2), r: 2.2 });
    wallText(W, gx - 1.5, 94.9, gy + 2.0, 0.5, 'MINA BLACKWOOD Nº6\nCLAUSURADA 1931', '#b8a070', 2.2);
    const j = N.J; W.place('wooden_crate_02', j.x + 1.2, j.z - 1.6, 0.2); W.place('Barrel_01', j.x - 0.5, j.z - 1.9, 0); addPickup(W, 'p_dinamita', 'dinamita', 2, j.x + 1.2, j.z - 1.6, { y: W.floorY(j.x + 1.2, j.z - 1.6) + 0.52 }); addNote(W, 'n_mina', 'mina', j.x + 0.2, j.z + 1.4); addPickup(W, 'p_j_estaca', 'estaca', 2, j.x - 1.4, j.z + 1.6); addPickup(W, 'p_j_venda', 'venda', 1, j.x + 2, j.z + 1.2);
    W.zone('z_mine', j.x, j.z, 4);
    // ascensor
    const k = N.K, ky = W.floorY(k.x + 2, k.z), cage = new THREE.Group(), cm = mat('rusty_metal_02', 1, 1, { metalness: 0.6 });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 9, 0.1), cm); p.position.set(x, 4.5, z); cage.add(p); } const fl = new THREE.Mesh(boxUV(2.1, 0.1, 2.1, 1), mat('metal_grate_rusty', 1, 1, { metalness: 0.5 })); fl.position.y = 0.05; cage.add(fl); const tp = new THREE.Mesh(boxUV(2.1, 0.08, 2.1, 1), cm); tp.position.y = 2.5; cage.add(tp);
    for (const z of [-1, 1]) { const s = new THREE.Mesh(new THREE.BoxGeometry(2, 1.1, 0.03), stdc(0x2a2420, 0.6, { metalness: 0.7, wireframe: true })); s.position.set(0, 0.65, z); cage.add(s); }
    cage.position.set(k.x + 2, ky, k.z); cage.traverse(o => { o.castShadow = o.receiveShadow = true; }); scene.add(cage); W.cage = cage;
    if (has('utility_box_01')) W.place('utility_box_01', k.x + 0.6, k.z - 1.55, 0, { col: false }); else { const fb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.4), stdc(0x3a4a3a, 0.5, { metalness: 0.6 })); fb.position.set(k.x + 0.6, ky + 1.3, k.z - 1.4); fb.castShadow = true; scene.add(fb); }
    W.fuseLight = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0x220000 })); W.fuseLight.position.set(k.x + 0.6, ky + 1.2, k.z - 1.3); scene.add(W.fuseLight);
    W.addInter({ id: 'fusebox', kind: 'fusebox', pos: new THREE.Vector3(k.x + 0.5, ky + 1.3, k.z - 1.4), r: 2 }); W.addInter({ id: 'elevator', kind: 'elevator', pos: new THREE.Vector3(k.x + 2, ky + 1.2, k.z), r: 2.2 });
    W.addLamp(k.x - 2, k.z + 2.5, undefined, 'l_mine'); addNote(W, 'n_final', 'final', k.x - 1.6, k.z + 1.6); W.zone('z_end', k.x, k.z, 5); corpse(W, k.x - 2.5, k.z + 2, 2, 0xc8a020); }
}
