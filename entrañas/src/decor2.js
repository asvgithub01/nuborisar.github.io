import * as THREE from 'three';
import { has, spawn } from './assets.js';

// Atrezo extra con modelos escaneados de Poly Haven (CC0): rocas por toda la cueva, campamento, nido, mina, casa y laboratorio.
export function extraDecor(W, rock) {
  const { N, scene } = W, R = W.rng, H = W.HOUSE, HY = H.y + 0.18, box = new THREE.Box3();
  // coloca un modelo apoyado en el suelo (da igual dónde tenga el origen)
  const put = (name, x, z, rot = 0, o = {}) => {
    if (!has(name)) return null; const m = spawn(name, o.s || 1); m.rotation.set(o.rx || 0, rot, o.rz || 0); m.position.set(x, 0, z); scene.add(m); m.updateMatrixWorld(true); box.setFromObject(m);
    m.position.y = (o.y ?? W.floorY(x, z)) - box.min.y + (o.dy || 0); if (o.col) W.addCol(box.min.x + 0.05, box.min.z + 0.05, box.max.x - 0.05, box.max.z - 0.05); if (o.cull !== false) W.cull.push(m); return m;
  };
  const hang = (name, x, y, z, rot = 0, s = 1) => { if (!has(name)) return null; const m = spawn(name, s); m.position.set(x, y, z); m.rotation.y = rot; scene.add(m); W.cull.push(m); return m; };
  const HX = (lx) => H.x0 + lx, HZ = (lz) => H.z0 + lz, nearHouse = (x, z) => x > H.x0 - 3 && x < H.x1 + 3 && z > H.z0 - 3 && z < H.z1 + 3;

  // --- rocas pegadas a las paredes y guijarros sueltos por todas las galerías
  { let n = 0; for (let i = 0; i < 9000 && n < 190; i++) { const x = 12 + R() * 196, z = 44 + R() * 112, d = W.dist0(x, z); if (d < 0.1 || d > 1.2 || nearHouse(x, z) || W.inWater(x, z)) continue;
      const s = Math.min(0.3 + R() * R() * 1.5, 0.45 + d * 1.1), r = rock(W, s); r.position.set(x, W.terrainY(x, z) - s * 0.2, z); r.rotation.set((R() - 0.5) * 0.6, R() * 6.28, (R() - 0.5) * 0.6); scene.add(r); W.cull.push(r); n++; if (Math.abs(W.dist(x, z) - d) > 0.3) r.scale.setScalar(0.001);
      // las rocas grandes cortan el paso (antes se atravesaban y se veía a través); donde estrecharían un pasillo se quedan en piedra pequeña
      else if (s >= 0.65) { const gx = W.dist(x + 0.4, z) - W.dist(x - 0.4, z), gz = W.dist(x, z + 0.4) - W.dist(x, z - 0.4), gl = Math.hypot(gx, gz) || 1, rr = s * 0.36; if (W.dist(x + gx / gl * (rr + 1.3), z + gz / gl * (rr + 1.3)) > d + 0.9) W.addCol(x - rr, z - rr, x + rr, z + rr); else r.scale.multiplyScalar(0.55 / s); } }
    n = 0; for (let i = 0; i < 6000 && n < 150; i++) { const x = 12 + R() * 196, z = 44 + R() * 112, d = W.dist0(x, z); if (d < 0.5 || nearHouse(x, z)) continue;
      const s = 0.07 + R() * 0.16, r = rock(W, s, true); r.position.set(x, W.terrainY(x, z) - s * 0.15, z); r.rotation.set((R() - 0.5), R() * 6.28, (R() - 0.5)); scene.add(r); W.cull.push(r); n++; if (Math.abs(W.dist(x, z) - d) > 0.3) r.scale.setScalar(0.001); } }

  // --- sala de la caída: bloques grandes del derrumbe
  put('boulder_01', N.A.x - 1.2, N.A.z + 1.9, 0.8, { s: 0.9, dy: -0.15 }); put('boulder_01', N.A.x + 2.1, N.A.z - 1.5, 3.6, { s: 0.6, dy: -0.1 });

  // --- campamento de 1987
  { const c = N.C, fy = (x, z) => W.floorY(x, z);
    put('vintage_radio_transceiver', c.x - 4.2, c.z + 3.6, 2.2, { y: fy(c.x - 4.2, c.z + 3.6) + 0.37 }); put('Lantern_01', c.x - 2.4, c.z - 1.7, 0.6); put('wooden_bucket_01', c.x + 1.5, c.z + 0.4, 1);
    put('long_life_food', c.x - 0.9, c.z - 0.4, 0.7); put('russian_food_cans_01', c.x + 0.6, c.z + 1.5, 2.3); put('can_rusted', c.x - 1.2, c.z + 0.9, 1, { rz: Math.PI / 2, dy: -0.01 }); put('can_rusted', c.x + 1.3, c.z - 0.6, 2.4);
    put('rubber_boots', c.x + 2.6, c.z - 2.5, 2.0); put('cardboard_box_01', c.x - 5.2, c.z + 1.2, 0.5); put('picke_dirty_01', c.x - 4.95, c.z + 2.0, 0.4, { rz: 1.25 }); put('modified_thermos', c.x - 0.6, c.z + 2.3, 1.5, { rz: Math.PI / 2 });
    put('vintage_video_camera', c.x - 1.35, c.z + 1.65, 2.6); put('propane_tank', c.x + 4.9, c.z + 3.3, 0, { col: true }); put('sledgehammer_01', c.x + 5.3, c.z + 1.6, 1.1, { rz: 1.45 }); put('cement_bag', c.x + 4.0, c.z + 4.3, 0.6); }

  // --- bifurcación y galería inundada
  put('picke_dirty_01', N.D.x + 2.3, N.D.z - 2.6, 1.7, { rz: 1.5 }); put('Lantern_01', N.D.x + 0.9, N.D.z - 2.9, 2, { rz: 1.4, dy: 0.02 });
  put('Lantern_01', N.E2.x + 1.5, N.E2.z - 2.0, 0.3); put('modified_thermos', N.E2.x + 2.8, N.E2.z - 0.6, 0.9, { rz: Math.PI / 2 }); put('rubber_boots', N.E2.x + 0.9, N.E2.z + 0.7, 5);

  // --- nido: lo que les quitaron a los desaparecidos
  { const f = N.F, px = f.x + 4.5, pz = f.z + 3;
    for (const [dx, dz, r, s] of [[-0.9, -0.5, 0.3, 1], [0.8, 0.6, 2.1, 0.9], [0.1, -1.0, 4, 1.1], [-0.6, 0.9, 1.2, 0.85], [1.0, -0.6, 5.2, 1]]) put('trashbag', px + dx, pz + dz, r, { s });
    put('cardboard_box_01', px + 1.4, pz + 0.9, 0.9, { rx: 0.5 }); put('vintage_suitcase', px - 1.3, pz - 1.1, 0.4, { rx: Math.PI / 2, s: 0.5 }); put('rubber_boots', px - 1.5, pz + 0.3, 3.3); put('rubber_boots', px + 0.4, pz + 1.5, 1.2, { rz: 1.4 });
    put('vintage_video_camera', px - 0.3, pz + 1.3, 0.2, { rz: 1.2 }); put('modified_thermos', px + 1.6, pz - 0.2, 2, { rz: 1.5 });
    const e = N.F2; put('wooden_crate_01', e.x + 2.9, e.z + 0.4, 1.1, { col: true }); put('cement_bag', e.x - 2.2, e.z + 1.6, 0.4); put('sledgehammer_01', e.x - 2.0, e.z - 1.6, 2.2, { rz: 1.5 }); }

  // --- mina: herramientas, lámparas colgadas de los puntales y el generador del montacargas
  { const j = N.J, k = N.K, path = [N.I, N.J, N.K];
    put('picke_dirty_01', j.x - 1.6, j.z - 1.9, 0.3, { rz: 1.2 }); put('sledgehammer_01', j.x + 2.2, j.z - 0.6, 2.9, { rz: 1.45 }); put('wooden_crate_01', j.x - 2.0, j.z + 2.3, 0.5, { col: true }); put('cement_bag', j.x + 0.2, j.z - 2.2, 0.1); put('cement_bag', j.x + 0.25, j.z - 2.15, 0.5, { dy: 0.17 }); put('propane_tank', j.x + 2.6, j.z + 2.0, 0);
    for (let s = 0; s < 2; s++) { const a = path[s], b = path[s + 1], L = Math.hypot(b.x - a.x, b.z - a.z); let n = 0; for (let d = 1.5; d < L - (s ? 5 : 0); d += 3.2) if (n++ % 2 === 0) { const x = a.x + (b.x - a.x) * d / L, z = a.z + (b.z - a.z) * d / L; hang('hanging_industrial_lamp', x, W.floorY(x, z) + 2.4, z, R() * 6, 0.7); } }
    const ky = W.floorY(k.x + 2, k.z); put('portable_generator', k.x - 0.6, k.z - 1.9, 0.4, { col: true }); put('metal_tool_chest', k.x - 2.2, k.z - 1.6, -0.2, { col: true }); put('old_tyre', k.x - 3.2, k.z + 0.2, 0.7, { rx: Math.PI / 2 }); }

  // --- casa: detalles cotidianos
  { const o = { y: HY, cull: false };
    put('throw_pillows_01', HX(3.4), HZ(6.55), Math.PI, { ...o, dy: 0.42, s: 0.9 }); put('cigarette_pack', HX(2.9), HZ(4.8), 0.7, { ...o, dy: 0.5, rx: Math.PI / 2 });
    hang('hanging_picture_frame_01', HX(0.13), HY + 1.6, HZ(1.0), Math.PI / 2); hang('hanging_picture_frame_01', HX(1.9), HY + 1.55, HZ(9.87), Math.PI, 0.8); hang('vintage_telephone_wall_clock', HX(6.86), HY + 1.4, HZ(4.2), -Math.PI / 2);
    put('rubber_duck_toy', HX(8.3), HZ(7.2), 2.2, { ...o, s: 0.45 }); put('plastic_bottle_gallon', HX(12.6), HZ(0.5), 0.3, o); put('plastic_bottle_gallon', HX(12.9), HZ(0.75), 1.9, { ...o, rz: Math.PI / 2 }); put('long_life_food', HX(10.9), HZ(2.2), 0.4, { ...o, dy: 0.56 });
    put('cardboard_box_01', HX(8.0), HZ(4.4), 0.2, o); put('rubber_boots', HX(0.6), HZ(6.2), 1.5, o);
    // laboratorio
    put('WoodenTable_01', HX(15.6), HZ(0.6), 0, { ...o, col: true }); put('chemistry_set', HX(15.6), HZ(0.6), 0, { ...o, dy: 0.56, s: 0.9 }); put('bunsen_burner', HX(14.75), HZ(0.75), 0, { ...o, dy: 0.56 });
    put('wheelchair_01', HX(16.1), HZ(4.4), -2.3, { ...o, col: true }); hang('security_camera_01', HX(19.7), HY + 2.35, HZ(9.7), Math.PI * 1.25); hang('power_box_01', HX(19.86), HY + 1.4, HZ(4.6), -Math.PI / 2);
    put('plastic_bottle_gallon', HX(18.4), HZ(9.5), 1, o); put('metal_tool_chest', HX(19.5), HZ(4.0), -Math.PI / 2, { ...o, col: true }); }
  // exterior de la casa
  put('old_tyre', H.x0 - 2.6, H.z0 + 1.2, 0.3, { rx: Math.PI / 2 }); put('wooden_bucket_01', H.x0 - 1.4, H.z1 - 1.5, 0); put('propane_tank', H.x1 + 0.6, H.z0 + 2.2, 0, { col: true }); put('wooden_crate_01', H.x0 + 6, H.z1 + 0.9, 0.3, { col: true });
}
