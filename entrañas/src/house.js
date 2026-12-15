import * as THREE from 'three';
import { mat, spawn, boxUV } from './assets.js';
import { addPickup, addNote } from './world.js';
import { photoCanvas } from './story.js';

// La casa de los Hale: salón, cocina, dormitorio y un laboratorio oculto tras la estantería.
export function buildHouse(W) {
  const H = W.HOUSE, scene = W.scene, Y = H.y + 0.18, WH = 2.7, T = 0.2;
  const X = (lx) => H.x0 + lx, Z = (lz) => H.z0 + lz;
  const paper = mat('decrepit_wallpaper'), siding = mat('weathered_plank_siding'), conc = mat('concrete_wall_008'), wood = mat('old_wood_floor'), dconc = mat('dirty_concrete'), plaster = mat('worn_plaster_wall'), roofM = mat('rusty_metal_02'), doorM = mat('weathered_plank_siding', 1, 1, { color: 0x8a6a4a });
  const g = new THREE.Group(); scene.add(g);
  const box = (geo, m, x, y, z, sh = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; g.add(o); return o; };
  // muro: mA = cara +x/+z, mB = cara -x/-z
  const wall = (x0, z0, x1, z1, mA, mB, y0 = 0, y1 = WH, col = true) => {
    const alongZ = Math.abs(x1 - x0) < 0.01, len = alongZ ? Math.abs(z1 - z0) : Math.abs(x1 - x0), edge = mB;
    const geo = alongZ ? boxUV(T, y1 - y0, len) : boxUV(len, y1 - y0, T), mats = alongZ ? [mA, mB, edge, edge, edge, edge] : [edge, edge, edge, edge, mA, mB];
    box(geo, mats, X((x0 + x1) / 2), Y + (y0 + y1) / 2, Z((z0 + z1) / 2));
    if (col && y0 < 1) alongZ ? W.addCol(X(x0) - T / 2, Z(z0), X(x0) + T / 2, Z(z1), { wall: true }) : W.addCol(X(x0), Z(z0) - T / 2, X(x1), Z(z0) + T / 2, { wall: true });
  };
  /* franja de 1,3 m alrededor de la casa que ellos no pisan (menos el paso hacia la puerta): pegados a la pared, desde dentro se les veían las patas y la cabeza atravesándola */
  W.apron = (x, z) => { const m = 1.3; if (x < H.x0 - m || x > H.x1 + m || z < H.z0 - m || z > H.z1 + m) return false; if (x > H.x0 - 0.05 && x < H.x1 + 0.05 && z > H.z0 - 0.05 && z < H.z1 + 0.05) return false; return !(x < H.x0 && z > Z(4.3) && z < Z(5.7)); };
  const wallDoorZ = (x, z0, z1, gaps, mA, mB) => { let c = z0; for (const [a, b] of gaps) { wall(x, c, x, a, mA, mB); wall(x, a, x, b, mA, mB, 2.1, WH, false); c = b; } wall(x, c, x, z1, mA, mB); };
  // suelos y techo
  box(boxUV(14, 0.2, 10), wood, X(7), Y - 0.1, Z(5)); box(boxUV(6, 0.2, 10), dconc, X(17), Y - 0.1, Z(5)); box(boxUV(20, 0.1, 10), plaster, X(10), Y + WH + 0.05, Z(5));
  // exteriores
  wallDoorZ(0, 0, 10, [[4.35, 5.65]], paper, siding); wall(20, 0, 20, 10, siding, conc);
  wall(0, 0, 14, 0, paper, siding); wall(14, 0, 20, 0, conc, siding); wall(0, 10, 14, 10, siding, paper); wall(14, 10, 20, 10, siding, conc);
  // interiores
  wallDoorZ(7, 0, 10, [[1.85, 3.15], [6.85, 8.15]], paper, paper); wall(7, 5, 14, 5, paper, paper); wallDoorZ(14, 0, 10, [[6.85, 8.15]], conc, paper);
  // tejado a dos aguas
  { const run = 5.6, rise = 2.1, len = Math.hypot(run, rise), ang = Math.atan2(rise, run);
    for (const s of [-1, 1]) { const r = box(boxUV(21, 0.08, len + 0.4), roofM, X(10), Y + WH + 0.1 + rise / 2, Z(5) + s * (run / 2 - 0.1)); r.rotation.x = s * ang; }
    for (const lx of [0, 20]) { const sh = new THREE.Shape(); sh.moveTo(-5.1, 0); sh.lineTo(0, rise); sh.lineTo(5.1, 0); const geo = new THREE.ShapeGeometry(sh); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2); const t = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: siding.map, normalMap: siding.normalMap, roughness: 1, side: THREE.DoubleSide })); t.position.set(X(lx), Y + WH + 0.1, Z(5)); t.rotation.y = Math.PI / 2; g.add(t); } }
  // porche
  box(boxUV(2.2, 0.18, 4), wood, X(-1.1), Y - 0.09, Z(5)); for (const z of [3.15, 6.85]) { box(boxUV(0.12, WH, 0.12), siding, X(-2.05), Y + WH / 2, Z(z)); W.addCol(X(-2.15), Z(z) - 0.08, X(-1.95), Z(z) + 0.08); } const pr = box(boxUV(2.6, 0.08, 4.4), roofM, X(-1.1), Y + WH + 0.05, Z(5)); pr.rotation.z = 0.12;
  // ventanas tapiadas (falsas)
  const glass = new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.08, metalness: 0.6 });
  const win = (lx, lz, alongZ, out) => { const wg = alongZ ? new THREE.BoxGeometry(0.06, 1.2, 1.1) : new THREE.BoxGeometry(1.1, 1.2, 0.06); const dx = alongZ ? out * 0.11 : 0, dz = alongZ ? 0 : out * 0.11; box(wg, glass, X(lx) + dx, Y + 1.5, Z(lz) + dz, false); for (let i = 0; i < 3; i++) { const b = box(alongZ ? boxUV(0.04, 0.16, 1.5) : boxUV(1.5, 0.16, 0.04), siding, X(lx) + dx * 1.5, Y + 1.15 + i * 0.36, Z(lz) + dz * 1.5); b.rotation[alongZ ? 'x' : 'z'] = (i - 1) * 0.12 + 0.05; }
    box(alongZ ? boxUV(0.05, 1.3, 1.2) : boxUV(1.2, 1.3, 0.05), siding, X(lx) - dx, Y + 1.5, Z(lz) - dz, false); };
  win(0, 2.2, true, -1); win(0, 7.8, true, -1); win(3.5, 0, false, -1); win(10.5, 0, false, -1); win(3.5, 10, false, 1); win(10.5, 10, false, 1);

  // puertas
  const door = (id, lx, lz0, locked, swing = 1, material = doorM) => {
    const pivot = new THREE.Group(); pivot.position.set(X(lx), Y, Z(lz0)); const p = new THREE.Mesh(boxUV(0.06, 2.08, 1.28, 1.3), material); p.position.set(0, 1.04, 0.65); p.castShadow = p.receiveShadow = true; pivot.add(p);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: 0xb09040, metalness: 1, roughness: 0.3 })); knob.position.set(0.06, 1.0, 1.15); const k2 = knob.clone(); k2.position.x = -0.06; pivot.add(knob, k2); g.add(pivot);
    const col = W.addCol(X(lx) - 0.1, Z(lz0), X(lx) + 0.1, Z(lz0 + 1.3));
    const d = { id, pivot, open: false, locked, t: 0, col, pos: new THREE.Vector3(X(lx), Y + 1.1, Z(lz0 + 0.65)), apply: (t) => { pivot.rotation.y = -swing * t * 1.85; }, set: (o) => { d.open = o; W.setCol(col, !o); } };
    W.doors.push(d); W.addInter({ id, kind: 'door', door: d, pos: d.pos, r: 2.0 }); return d;
  };
  W.frontDoor = door('d_front', 0, 4.35, true, -1); door('d_kitchen', 7, 1.85, false, -1); door('d_bed', 7, 6.85, false, -1);

  const P = (name, lx, lz, rot = 0, opt = {}) => W.place(name, X(lx), Z(lz), rot, { y: Y, ...opt });
  const top = (o) => new THREE.Box3().setFromObject(o).max.y;   // altura del tablero de un mueble: lo que va encima se apoya ahí
  const frame = (id, note, lx, lz, rotY, w = 0.5, h = 0.38) => { const t = new THREE.CanvasTexture(photoCanvas(note)); t.colorSpace = THREE.SRGBColorSpace; const f = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.03), new THREE.MeshStandardMaterial({ color: 0x2a1c10, roughness: 0.6 })); const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })); p.position.z = 0.017; f.add(b, p); f.position.set(X(lx), Y + 1.55, Z(lz)); f.rotation.y = rotY; f.rotation.z = (W.rng() - 0.5) * 0.08; g.add(f); W.addInter({ id, kind: 'note', note, pos: f.position.clone(), keep: true, r: 2.2 }); };

  // --- salón
  P('Sofa_01', 3.4, 6.6, Math.PI); const cty = top(P('CoffeeTable_01', 3.4, 4.9, 0)); P('ArmChair_01', 1.2, 3.2, 0.9); P('painted_wooden_cabinet', 3.4, 0.5, 0);
  const cab = new THREE.Box3().setFromObject(scene.children[scene.children.length - 1]); const tv = P('Television_01', 3.4, 0.5, 0, { y: cab.max.y, col: false }); W.tv = { obj: tv, on: false, pos: new THREE.Vector3(X(3.4), cab.max.y + 0.25, Z(0.9)) };
  W.tv.src = W.addSource(W.tv.pos, 0x9ab8ff, 5, false, 0.6); W.addInter({ id: 'tv', kind: 'tv', pos: W.tv.pos, r: 2.2 });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.28), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.8, 2.2) })); scr.position.copy(W.tv.pos); scr.position.z = Z(0.5) + 0.2; scr.visible = false; g.add(scr); W.tv.screen = scr;
  P('vintage_grandfather_clock_01', 6.45, 9.5, Math.PI); W.clockPos = new THREE.Vector3(X(6.45), Y + 1.2, Z(9.5));
  frame('n_familia', 'familia', 6.88, 5, -Math.PI / 2, 0.6, 0.45); frame('n_recorte', 'recorte', 0.12, 8.6, Math.PI / 2, 0.42, 0.55);
  addNote(W, 'n_compra', 'compra', X(3.3), Z(4.9), { y: cty }); addPickup(W, 'p_h_power', 'powerbank', 1, X(3.75), Z(5.0), { y: cty }); W.addLamp(X(2.95), Z(4.85), cty, 'l_living', true, 12);
  // --- la luz de la casa son las lámparas de aceite, una por cuarto, encendidas sobre los muebles
  // escopeta del dormitorio, apoyada junto a la cama, y sus cinco cartuchos
  addPickup(W, 'p_escopeta', 'escopeta', 1, X(8.35), Z(7.5), { y: Y }); addPickup(W, 'p_cartuchos', 'cartuchos', 5, X(8.75), Z(7.2), { y: Y });
  // --- cocina
  const ty = top(P('WoodenTable_01', 10.4, 2.5, 0)); P('painted_wooden_chair_01', 10.4, 1.4, 0); P('painted_wooden_chair_01', 10.4, 3.6, Math.PI); P('painted_wooden_chair_01', 11.9, 2.6, -1.9, { rz: 0, col: false }); P('electric_stove', 13.3, 0.55, 0); P('Barrel_01', 7.6, 0.6, 0, { s: 0.8 });
  W.addLamp(X(10.55), Z(2.2), ty, 'l_kitchen', true, 12);
  addNote(W, 'n_martha', 'martha', X(10.2), Z(2.4), { y: ty }); addPickup(W, 'p_k_pilas', 'pilas', 2, X(10.8), Z(2.7), { y: ty }); addPickup(W, 'p_k_cinta', 'cinta', 1, X(9.9), Z(2.75), { y: ty }); addPickup(W, 'p_k_latas', 'latas', 1, X(13.0), Z(1.6), { y: Y });
  // --- dormitorio
  P('GothicBed_01', 9.6, 8.6, Math.PI); P('ClassicNightstand_01', 11.6, 9.5, Math.PI); const ns = new THREE.Box3().setFromObject(scene.children[scene.children.length - 1]);
  addPickup(W, 'p_despertador', 'despertador', 1, X(11.45), Z(9.42), { y: ns.max.y }); W.addLamp(X(11.76), Z(9.56), ns.max.y, 'l_bed', true, 12); addPickup(W, 'p_b_tela', 'tela', 2, X(9.2), Z(6.2), { y: Y }); addPickup(W, 'p_b_venda', 'venda', 1, X(12.6), Z(9.4), { y: Y });
  frame('n_dibujo', 'dibujo', 9.6, 5.12, 0, 0.45, 0.34); P('vintage_suitcase', 7.9, 9.3, 0.4, { col: false });
  // estantería-puerta secreta
  const shelf = spawn('wooden_bookshelf_worn', 1); { const b = new THREE.Box3().setFromObject(shelf), sz = b.getSize(new THREE.Vector3()); const s = Math.min(2.2 / sz.y, 1.7 / Math.max(sz.x, sz.z)) ; shelf.scale.setScalar(s * 1.05); shelf.rotation.y = -Math.PI / 2; const b2 = new THREE.Box3().setFromObject(shelf); shelf.position.set(X(14) - T / 2 - (b2.max.x) - 0.02, Y - b2.min.y, Z(7.5)); g.add(shelf); }
  const sCol = W.addCol(X(13.2), Z(6.8), X(14.1), Z(8.2)); W.secret = { obj: shelf, open: false, t: 0, z0: shelf.position.z, col: sCol };
  W.doors.push({ get open() { return W.secret.open; }, t: 0, apply: (t) => { shelf.position.z = W.secret.z0 - t * 1.75; } });
  W.addInter({ id: 'secret', kind: 'secret', pos: new THREE.Vector3(X(13.4), Y + 1.2, Z(7.5)), r: 2.2 });
  // --- laboratorio
  P('metal_office_desk', 17, 9.3, Math.PI); const dk = new THREE.Box3().setFromObject(scene.children[scene.children.length - 1]); const dy = dk.max.y;
  P('vintage_microscope', 16.5, 9.4, 2.6, { y: dy, col: false }); addNote(W, 'n_lab1', 'lab1', X(17.2), Z(9.2), { y: dy }); addNote(W, 'n_labfoto', 'labfoto', X(17.75), Z(9.35), { y: dy, photo: 1 });
  P('steel_frame_shelves_01', 19.5, 6.2, -Math.PI / 2, { s: 0.1 }); P('steel_frame_shelves_01', 19.5, 8.2, -Math.PI / 2, { s: 0.1 }); P('old_military_crate', 15.25, 2.2, 0.1); const cr = new THREE.Box3().setFromObject(scene.children[scene.children.length - 1]);
  addPickup(W, 'p_cizalla', 'cizalla', 1, X(15.3), Z(2.2), { y: cr.max.y, rot: 0.6 }); addPickup(W, 'p_lab_balas', 'balas', 4, X(18.8), Z(6.0), { y: Y }); addPickup(W, 'p_lab_botiquin', 'botiquin', 1, X(18.9), Z(8.0), { y: Y }); addNote(W, 'n_lab2', 'lab2', X(15.2), Z(5.2), { y: Y });
  P('old_gas_mask', 16.2, 9.2, 0.5, { y: dy, col: false }); W.addLamp(X(16.85), Z(9.55), dy, 'l_lab', true, 12);
  const redPos = new THREE.Vector3(X(17), Y + 2.45, Z(5)); W.addSource(redPos, 0xff1808, 2.2, true, 0.5); const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.2, 0.1) })); bulb.position.copy(redPos); g.add(bulb);
  // celda del espécimen
  const bars = new THREE.Group(), bm = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.5, metalness: 0.9 });
  for (let i = 0; i <= 12; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, WH, 6), bm); b.position.set(X(17 + i * 0.25), Y + WH / 2, Z(3.3)); bars.add(b); } for (let i = 0; i < 13; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, WH, 6), bm); b.position.set(X(17), Y + WH / 2, Z(i * 0.26)); bars.add(b); }
  bars.traverse(o => o.castShadow = true); g.add(bars); W.cell = { bars, cols: [W.addCol(X(17), Z(3.2), X(20), Z(3.4)), W.addCol(X(16.9), Z(0), X(17.1), Z(3.3))], spawn: { x: X(18.6), z: Z(1.5) }, exit: { x: X(16), z: Z(5) } };
  W.zone('z_living', X(3.5), Z(5), 2.5); W.zone('z_lab', X(16), Z(7.5), 1.6);
}
