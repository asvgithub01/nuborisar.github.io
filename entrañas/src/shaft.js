import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTex, glowTex } from './assets.js';
import { pineGeo, branchTex } from './pines.js';
import { mulberry, fbm } from './util.js';

// El hueco sustituye 12×12 celdas del techo. El primer anillo coincide vértice a
// vértice con el perímetro de esa rejilla; los interiores forman roca fracturada.
export const HALF = 3;
function collar(W, H, radius) {
  const rand = mulberry(1931), p = [], idx = [], roots = [], sides = 48;
  const ring = Array.from({ length: sides }, (_, i) => {
    const t = (i % 12) / 6 - 1, side = Math.floor(i / 12);
    const x = [1, -t, -1, t][side], z = [t, 1, -t, -1][side], d = Math.hypot(x, z);
    const r = radius * (1 + 0.075 * Math.sin(i * Math.PI / 8) + 0.048 * Math.cos(i * Math.PI / 3) + 0.09 * (rand() - 0.5));
    return { x: x / d, z: z / d, d: d * HALF, r };
  });
  const rim = (angle) => {
    const x = Math.cos(angle), z = Math.sin(angle), s = Math.max(Math.abs(x), Math.abs(z));
    const u = (Math.abs(x) > Math.abs(z) ? (x > 0 ? 6 : 30) + Math.sign(x) * z / s * 6 :
      (z > 0 ? 18 : 42) - Math.sign(z) * x / s * 6) % sides;
    return THREE.MathUtils.lerp(ring[Math.floor(u)].r, ring[(Math.floor(u) + 1) % sides].r, u % 1);
  };
  for (let j = 0; j < 6; j++) ring.forEach(({ x, z, d, r }, i) => {
    const dist = [d, (d + r) / 2, r + 0.13, r - 0.06, r, r + 0.18][j];
    const y = [W.ceilY(H.x + x * d, H.z + z * d), H.y1 - rand() * 0.33,
      H.y1 - 0.34 + rand() * 0.3, H.y1 + rand() * 0.18, H.lip - 0.09, H.lip][j];
    p.push(H.x + x * dist, y, H.z + z * dist);
    const a = j * sides + i, b = j * sides + (i + 1) % sides;
    if (j) idx.push(a - sides, b - sides, a, b - sides, b, a);
    if (j !== 3 || rand() < 0.43) return;
    let foot = new THREE.Vector3(x * (r + 0.1), 0.23, z * (r + 0.1));
    const len = 0.25 + 0.75 * rand() ** 2;
    for (let k = 0; k < 5; k++) {
      const next = foot.clone().add(new THREE.Vector3((rand() - 0.5) * 0.2 - x * 0.043, -len / 5, (rand() - 0.5) * 0.2 - z * 0.043));
      const dir = next.clone().sub(foot), mid = next.clone().lerp(foot, 0.5);
      const twig = new THREE.CylinderGeometry(0.008 * (5 - k), 0.008 * (4 - k), dir.length() + 0.015, 5);
      twig.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize()));
      roots.push(twig.translate(mid.x, mid.y, mid.z)); foot = next;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals();
  const rock = new THREE.Mesh(g, W.rockMatI); rock.castShadow = rock.receiveShadow = true;
  const root = new THREE.Mesh(mergeGeometries(roots), new THREE.MeshStandardMaterial({ color: 0x473025, roughness: 0.95 }));
  root.position.set(H.x, H.y1, H.z); rock.add(root);
  return { rock, rim };
}

function night(H) {
  // Plano por encima de las copas. El bosque, no el cielo, recibe los destellos.
  const rng = mulberry(723), outside = new THREE.Group();
  outside.position.set(H.x, H.lip, H.z);
  const sky = canvasTex(768, 768, (ctx, w, h) => {
    const im = ctx.createImageData(w, h);
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = i / w, v = j / h, haze = fbm(u * 7, v * 13, 6);
      const d = Math.hypot(u - 0.63, v - 0.36);
      const light = 0.28 + 0.65 * haze + 0.45 * Math.exp(-d * 14);
      im.data[k++] = light * 84; im.data[k++] = light * 132; im.data[k++] = light * 179; im.data[k++] = 255;
    }
    ctx.putImageData(im, 0, 0);
    for (let i = 0; i < 1450; i++) {
      ctx.fillStyle = 'rgba(217,235,255,' + (0.18 + 0.65 * rng()) + ')';
      const size = 0.55 + rng() ** 5 * 1.35; ctx.fillRect(rng() * w, rng() * h, size, size);
    }
    const moon = ctx.createRadialGradient(w * 0.63, h * 0.36, 0, w * 0.63, h * 0.36, 42);
    moon.addColorStop(0, '#e1efff'); moon.addColorStop(0.125, '#c0dcf8'); moon.addColorStop(0.14, '#bde0ff55'); moon.addColorStop(1, '#aacaff00');
    ctx.fillStyle = moon; ctx.fillRect(0, 0, w, h);
  });
  const dome = new THREE.Mesh(new THREE.PlaneGeometry(88, 88), new THREE.MeshBasicMaterial({ map: sky, fog: false }));
  dome.rotation.x = Math.PI / 2; dome.position.y = 19; outside.add(dome);
  const tree = pineGeo(rng), n = 34, bark = new THREE.MeshBasicMaterial({ color: 0x12151c, fog: false });
  const needles = new THREE.MeshBasicMaterial({ map: branchTex(), color: 0x354153, fog: false, side: THREE.DoubleSide, alphaTest: 0.3 });
  const trunks = new THREE.InstancedMesh(tree.trunk, bark, n), crowns = new THREE.InstancedMesh(tree.leaf, needles, n);
  const treePivot = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, r = 5.3 + rng() * 12;
    treePivot.position.set(Math.sin(a) * r, -0.07, Math.cos(a) * r);
    treePivot.rotation.set(0.15 * (rng() - 0.5), a, 0.14 * (rng() - 0.5));
    treePivot.scale.setScalar(0.55 + rng() * 0.41); treePivot.updateMatrix();
    trunks.setMatrixAt(i, treePivot.matrix); crowns.setMatrixAt(i, treePivot.matrix);
  }
  outside.add(trunks, crowns); return outside;
}

export function buildShaft(W, scene, { x, z }) {
  const y0 = W.terrainY(x, z), y1 = W.ceilY(x, z), lip = y1 + 0.45;
  const moon = new THREE.SpotLight(0x9abff4, 34, 24, 0.56, 0.94, 1.25);
  moon.position.set(x - 0.25, lip, z - 0.3); moon.target.position.set(x + 0.6, y0, z + 1.1);
  const H = { x, z, y0, y1, lip, moon }, small = collar(W, H, 1.24), large = collar(W, H, 2.28);
  const exterior = night(H);
  // Haces sin pared cilíndrica: se atenúan en los bordes, en el suelo y al mirar de frente.
  const beam = canvasTex(128, 256, (ctx, w, h) => {
    for (let i = 0; i < w; i++) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      const a = Math.sin(i / w * Math.PI) ** 2 * (0.25 + fbm(i * 0.09, 6));
      for (const [t, k] of [[0, 0], [0.09, 1], [0.72, 0.4], [1, 0]]) g.addColorStop(t, 'rgba(255,255,255,' + a * k + ')');
      ctx.fillStyle = g; ctx.fillRect(i, 0, 1, h);
    }
  });
  const shafts = [], group = new THREE.Group(), height = y1 - y0;
  group.position.set(x, y0, z);
  for (let i = 0; i < 5; i++) {
    const geo = new THREE.PlaneGeometry(1.7 + i * 0.47, height);
    geo.rotateY(i * 1.89); geo.translate(Math.sin(i * 8) * 0.52, height / 2, Math.cos(i * 8) * 0.5);
    const v = geo.attributes.position;
    for (let k = 0; k < v.count; k++) if (v.getY(k) < 1) v.setXYZ(k, v.getX(k) * 1.5 + 0.8, 0, v.getZ(k) * 1.5 + 1.1);
    shafts.push(geo);
  }
  const shaft = new THREE.Mesh(mergeGeometries(shafts), new THREE.MeshBasicMaterial({
    map: beam, color: 0x8dbbfd, transparent: true, opacity: 0.043, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true }));
  group.add(shaft);
  const rng = mulberry(68), dust = [];
  for (let i = 0; i < 210; i++) dust.push(rng() * 4 - 1.7, rng() * (height - 0.4), rng() * 4 - 1.6);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(dust, 3));
  const motes = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTex(), size: 0.037,
    transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xb3d4ff }));
  group.add(motes); scene.add(moon, moon.target, small.rock, large.rock, group, exterior);
  H.set = big => {
    H.big = big; H.r = big ? 2.28 : 1.24; H.rim = (big ? large : small).rim;
    large.rock.visible = big; small.rock.visible = !big;
    group.scale.set(H.r / 2.28, 1, H.r / 2.28);
    moon.angle = big ? 0.59 : 0.41; moon.intensity = big ? 44 : 26;
    if (W.pile) for (const r of W.pile.children) r.visible = big || Math.hypot(r.position.x, r.position.z) < 1.5;
    if (H.extra) H.extra.visible = big;
  };
  H.update = (time, pos) => {
    exterior.visible = group.visible = Math.hypot(pos.x - x, pos.z - z) < 18;
    motes.rotation.y = time * 0.041; motes.position.y = 0.16 * Math.sin(time * 0.42);
  };
  H.set(false); return H;
}
