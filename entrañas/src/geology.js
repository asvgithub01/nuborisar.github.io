import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat } from './assets.js';
import { mulberry } from './util.js';

// Depósitos de calcita. Una sola malla por lote como antes: base ensanchada,
// surcos verticales, punta roma hacia arriba y dos gotas laterales en el techo.
export function calcite(ceiling) {
  const pos = [], idx = [], rng = mulberry(ceiling ? 872 : 678);
  function spur(x, z, h, width, n, profile) {
    const start = pos.length / 3, lean = (rng() - 0.5) * 0.13;
    for (let j = 0; j < profile.length; j++) {
      const [y, r] = profile[j];
      for (let i = 0; i < n; i++) {
        const a = i * Math.PI * 2 / n, t = y / 1.8;
        const groove = 1 + 0.11 * Math.sin(3 * a + t) + 0.14 * Math.cos(5 * a + 0.9 * t);
        const d = width * r * groove * (0.9 + rng() * 0.2);
        pos.push(x + Math.cos(a) * d + lean * t, y * h, z + Math.sin(a) * d * 0.89 + 0.035 * Math.sin(t * 4));
        if (j === 0) continue;
        const a0 = start + j * n + i, a1 = start + j * n + (i + 1) % n;
        idx.push(a0 - n, a0, a1 - n, a0, a1, a1 - n);
      }
    }
    const last = pos.length / 3 - n;
    for (let i = 1; i < n - 1; i++) idx.push(last, last + i + 1, last + i, start, start + i, start + i + 1);
  }
  spur(0, 0, 1, 1, 11, ceiling ?
    [[-0.18,0.49],[0.14,0.42],[0.3,0.29],[0.53,0.24],[0.89,0.147],[1.22,0.108],[1.53,0.047],[1.8,0.012]] :
    [[-0.16,0.46],[0.12,0.41],[0.34,0.32],[0.62,0.24],[0.77,0.25],[1.13,0.186],[1.49,0.13],[1.74,0.084],[1.8,0.035]]);
  const mini = [[-0.12,0.23],[0.44,0.16],[1.14,0.073],[1.8,0.018]];
  spur(0.22, 0.07, ceiling ? 0.62 : 0.41, 0.83, 6, mini);
  if (ceiling) spur(-0.15, -0.21, 0.36, 0.69, 5, mini);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
  if (ceiling) geo.rotateX(Math.PI);
  geo.computeVertexNormals(); return geo;
}

// Dos lotes por galería. Las coordenadas locales tienen +Z a lo largo de la vía.
// Traviesas y carriles siguen la cota real; no modifican el recorrido ni las colisiones.
export function mineFrames(W, path) {
  const rng = mulberry(1831);
  const oak = mat('weathered_plank_siding', 1, 1, { vertexColors: true });
  const rust = mat('rusty_metal_02', 1, 1, { metalness: 0.36, roughness: 0.74 });
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], L = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z), wood = [], iron = [];
    const floor = d => W.floorY(a.x + (b.x - a.x) * d / L, a.z + (b.z - a.z) * d / L);
    const timber = (length, w, depth, x, y, z, angle) => {
      const g = new RoundedBoxGeometry(length, w, depth, 1, 0.017);
      const uv = g.attributes.uv, p = g.attributes.position, tint = [], k = 0.88 + rng() * 0.39;
      const offset = rng(), strip = rng();
      for (let j = 0; j < uv.count; j++) {
        uv.setXY(j, offset + uv.getX(j) * length * 0.47, strip + uv.getY(j) * w * 0.49);
        const shade = k * (0.76 + 0.25 * Math.cos(Math.PI * p.getX(j) / length));
        tint.push(shade * 1.26, shade * 1.07, shade * 0.89);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
      wood.push(g.rotateZ(angle).translate(x, y, z));
    };
    const metal = (w, h, depth, x, y, z, pitch = 0) => {
      const g = new THREE.BoxGeometry(w, h, depth).toNonIndexed(), uv = g.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * Math.max(w, depth), uv.getY(j) * Math.max(h, depth));
      iron.push(g.rotateX(pitch).translate(x, y, z));
    };
    for (let d = 1.5; d < L - (i === 2 ? 5 : 0); d += 3.2) {
      const y = floor(d), tilt = 0.014 * (rng() - 0.5);
      timber(3.55, 0.26, 0.31, 0, y + 2.55, d, tilt);
      for (const side of [-1, 1]) {
        timber(2.69, 0.24, 0.25, side * 1.49, y + 1.12, d, Math.PI / 2 + side * 0.053);
        timber(0.92, 0.155, 0.19, side * 1.11, y + 2.12, d, -side * 0.79);
        metal(0.26, 0.086, 0.28, side * 1.44, y + 2.32, d);
        metal(0.27, 0.105, 0.28, side * 1.54, y + 0.19, d);
        metal(0.17, 0.39, 0.034, side * 1.42, y + 2.44, d - 0.15);
        for (const dy of [2.33, 2.55]) {
          const bolt = new THREE.CylinderGeometry(0.034, 0.034, 0.39, 6).toNonIndexed();
          iron.push(bolt.rotateX(Math.PI / 2).translate(side * 1.42, y + dy, d));
        }
      }
    }
    const n = Math.ceil(L / 0.72), step = L / n;
    for (let j = 0; j < n; j++) {
      const z = j * step, y = floor(z), dy = floor(z + step) - y;
      const pitch = -Math.atan2(dy, step), length = Math.hypot(dy, step) + 0.008;
      timber(1.38 + rng() * 0.14, 0.095, 0.17, (rng() - 0.5) * 0.07, y - 0.005, z, 0);
      for (const x of [-0.45, 0.45]) {
        metal(0.14, 0.025, 0.15, x, y + 0.05, z);
        metal(0.037, 0.075, length, x, y + dy / 2 + 0.076, z + step / 2, pitch);
        metal(0.072, 0.025, length, x, y + dy / 2 + 0.117, z + step / 2, pitch);
      }
    }
    for (const [parts, material] of [[wood, oak], [iron, rust]]) {
      const m = new THREE.Mesh(mergeGeometries(parts), material);
      m.position.set(a.x, 0, a.z); m.rotation.y = yaw;
      m.castShadow = m.receiveShadow = true; W.scene.add(m);
    }
  }
}
