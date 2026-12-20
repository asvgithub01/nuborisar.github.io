import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTex } from './assets.js';
import { mulberry } from './util.js';

// rama de conífera pintada: eje, ramillas alternas y agujas, con transparencia
export function branchTex() {
  const t = canvasTex(256, 512, (g, w, h) => { const r = mulberry(3); g.lineCap = 'round';
    const needles = (x0, y0, x1, y1, n, len) => { for (let i = 0; i < n; i++) { const k = i / n, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, a = Math.atan2(y1 - y0, x1 - x0) + (i % 2 ? 1 : -1) * (0.45 + r() * 0.5), l = len * (0.6 + r() * 0.6);
      g.strokeStyle = 'hsl(' + (95 + r() * 45) + ',' + (32 + r() * 25) + '%,' + (12 + r() * 20) + '%)'; g.lineWidth = 1.6 + r() * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } };
    for (let i = 0; i < 15; i++) { const k = i / 14, y = h - 14 - k * (h - 50), len = (1 - k * 0.78) * 112, sd = i % 2 ? 1 : -1; for (const s2 of [sd, -sd * 0.8]) { const x1 = w / 2 + s2 * len, y1 = y - len * 0.62 - 6;
      g.strokeStyle = '#2a1d12'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, y); g.lineTo(x1, y1); g.stroke(); needles(w / 2, y, x1, y1, 34, 17); } }
    g.strokeStyle = '#2a1d12'; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 20); g.stroke(); needles(w / 2, h - 10, w / 2, 14, 90, 20); });
  t.anisotropy = 8; return t;
}
// conífera: tronco que se afina y pisos de ramas (dos láminas cruzadas por rama) que caen más cuanto más abajo
export function pineGeo(rng) {
  const H = 14 + rng() * 6, trunk = new THREE.CylinderGeometry(0.05, 0.24 + rng() * 0.1, H, 8, 8); trunk.translate(0, H / 2, 0); const tp = trunk.attributes.position, bend = (rng() - 0.5) * 0.5;
  for (let i = 0; i < tp.count; i++) tp.setX(i, tp.getX(i) + Math.sin(tp.getY(i) / H * Math.PI) * bend); trunk.computeVertexNormals();
  const cards = []; let y = H * (0.3 + rng() * 0.1);
  while (y < H * 0.985) { const t = y / H, L = (1 - t) * (3.0 + rng() * 0.8) + 0.45, n = 5 + (rng() * 3 | 0), a0 = rng() * 6.28;
    for (let k = 0; k < n; k++) { const az = a0 + k / n * 6.283 + (rng() - 0.5) * 0.5, l = L * (0.75 + rng() * 0.4), droop = 0.15 + 0.5 * (1 - t) + (rng() - 0.5) * 0.25;
      for (const flat of [1, 0]) { const c = new THREE.PlaneGeometry(l * (flat ? 0.62 : 0.4), l, 1, 3); c.translate(0, l / 2, 0); const p = c.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) / l; p.setZ(i, p.getZ(i) + v * v * l * 0.16); }
        if (!flat) c.rotateY(Math.PI / 2); c.rotateX(Math.PI / 2 + droop); c.rotateY(az); c.translate(Math.sin(y / H * Math.PI) * bend, y + (rng() - 0.5) * 0.25, 0); cards.push(c); } }
    y += 0.5 + 0.55 * (1 - t) + rng() * 0.2; }
  const leaf = mergeGeometries(cards), lp = leaf.attributes.position, ln = leaf.attributes.normal; for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), z = lp.getZ(i), l = Math.hypot(x * 0.45, 1, z * 0.45); ln.setXYZ(i, x * 0.45 / l, 1 / l, z * 0.45 / l); }
  return { trunk, leaf };
}
