import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const A = { models: {}, tex: {}, glb: {}, props: {} };
// atrezo y objetos del usuario en assets/props (ver props.js)
const PROPS = ['seta', 'tienda_militar', 'tienda_naranja', 'casco', 'mochilas', 'cuerda', 'mochila_nino', 'mochila_vieja', 'tela', 'cartuchos', 'fusible', 'dinamita', 'revolver', 'escopeta', 'piramide'];

const MODELS = ['Sofa_01', 'ArmChair_01', 'WoodenTable_01', 'painted_wooden_chair_01', 'GothicBed_01', 'ClassicNightstand_01', 'Television_01', 'wooden_bookshelf_worn', 'painted_wooden_cabinet', 'vintage_grandfather_clock_01', 'CoffeeTable_01', 'electric_stove', 'metal_office_desk', 'steel_frame_shelves_01', 'vintage_microscope', 'Barrel_01', 'wooden_crate_02', 'old_military_crate', 'vintage_suitcase', 'metal_jerrycan', 'wooden_ladder', 'stone_fire_pit', 'vintage_oil_lamp', 'old_gas_mask', 'service_pistol', 'medical_box', 'medical_tape', 'vintage_flashlight', 'vintage_lighter', 'ammo_box', 'bolt_cutters_01', 'alarm_clock_01',
  'boulder_01', 'rock_07', 'rock_09', 'moon_rock_01', 'moon_rock_02', 'moon_rock_03', 'rock_moss_set_01', 'fern_02', 'tree_stump_01', 'dead_tree_trunk', 'grass_medium_01', 'shrub_03', 'dry_branches_medium_01', 'can_rusted', 'russian_food_cans_01', 'lubricant_spray', 'long_life_food', 'rubber_boots', 'wooden_bucket_01', 'vintage_radio_transceiver', 'vintage_video_camera', 'Lantern_01', 'cardboard_box_01', 'modified_thermos', 'wooden_crate_01', 'cement_bag', 'propane_tank', 'old_tyre', 'utility_box_01', 'power_box_01', 'large_iron_gate', 'portable_generator', 'hanging_industrial_lamp', 'metal_tool_chest', 'wheelchair_01', 'chemistry_set', 'bunsen_burner', 'security_camera_01', 'hanging_picture_frame_01', 'rubber_duck_toy', 'throw_pillows_01', 'plastic_bottle_gallon', 'cigarette_pack', 'vintage_telephone_wall_clock'];
const TEX = ['dark_rock_02', 'gravel_floor_02', 'decrepit_wallpaper', 'old_wood_floor', 'weathered_plank_siding', 'dirty_concrete', 'rusty_metal_02', 'pine_bark', 'forest_leaves_02', 'concrete_wall_008', 'worn_plaster_wall', 'rock_wall_10', 'denim_fabric_03', 'metal_grate_rusty', 'forest_floor', 'mossy_rock'];
const GLBS = [];

export async function loadAll(renderer, onProgress) {
  const total = MODELS.length + TEX.length * 3 + GLBS.length + 10 + PROPS.length * 4 - 2;  // el fusible solo trae albedo
  let done = 0;
  const tick = () => onProgress(++done / total);
  const gl = new GLTFLoader(), tl = new THREE.TextureLoader();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const loadTex = (url, srgb) => new Promise(res => tl.load(url, t => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; tick(); res(t);
  }, undefined, () => { tick(); res(null); }));
  const jobs = [];
  for (const n of TEX) jobs.push((async () => {
    const [d, nr, r] = await Promise.all([loadTex(`assets/tex/${n}_diff.jpg`, true), loadTex(`assets/tex/${n}_nor.jpg`), loadTex(`assets/tex/${n}_rough.jpg`)]);
    A.tex[n] = { d, n: nr, r };
  })());
  for (const n of MODELS) jobs.push(gl.loadAsync(`assets/models/${n}/${n}.gltf`).then(g => {
    g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material.map) o.material.map.anisotropy = aniso;
      /* cristal "de verdad" (transmission): three vuelve a pintar toda la escena en otro lienzo cada vez que hay uno a la vista. Se deja como cristal translúcido normal */
      if (o.material.transmission > 0) { o.material.transmission = 0; o.material.transparent = true; o.material.opacity = Math.min(o.material.opacity, 0.32); o.material.depthWrite = false; } } });
    A.models[n] = g.scene; tick();
  }).catch(e => { console.warn('modelo', n, e); tick(); }));
  for (const n of GLBS) jobs.push(gl.loadAsync(`assets/models/${n}.glb`).then(g => { A.glb[n] = g; tick(); }));
  // criatura a cuatro patas (modelo del usuario, Meshy): malla reducida con tools/quad-decimate.mjs; el esqueleto se monta en quad.js
  jobs.push((async () => {
    const [d, nr, r, buf] = await Promise.all([loadTex('assets/quad/diff.jpg', true), loadTex('assets/quad/nor.jpg'), loadTex('assets/quad/rough.jpg'), fetch('assets/quad/mesh.bin').then(x => x.arrayBuffer())]);
    for (const t of [d, nr, r]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; const [rig, anim, skin] = await Promise.all([fetch('assets/quad/rig.json').then(x => x.json()), fetch('assets/quad/anim.bin').then(x => x.arrayBuffer()), fetch('assets/quad/skin.bin').then(x => x.arrayBuffer())]);
    const [md, mn, mr, mbuf] = await Promise.all([loadTex('assets/quad/muerto_diff.jpg', true), loadTex('assets/quad/muerto_nor.jpg'), loadTex('assets/quad/muerto_rough.jpg'), fetch('assets/quad/muerto.bin').then(x => x.arrayBuffer())]);
    const [vd, vn, vr, vbuf] = await Promise.all([loadTex('assets/quad/viejo_muerto_diff.jpg', true), loadTex('assets/quad/viejo_muerto_nor.jpg'), loadTex('assets/quad/viejo_muerto_rough.jpg'), fetch('assets/quad/viejo_muerto.bin').then(x => x.arrayBuffer())]);
    A.quad = { buf, rig, anim, skin, tex: { d, n: nr, r }, dead: { buf: mbuf, d: md, n: mn, r: mr }, dead2: { buf: vbuf, d: vd, n: vn, r: vr } };
    { const V = 'assets/quad/viejo/', [d2, n2, r2, b2, rig2, an2, sk2] = await Promise.all([loadTex(V + 'diff.jpg', true), loadTex(V + 'nor.jpg'), loadTex(V + 'rough.jpg'), fetch(V + 'mesh.bin').then(x => x.arrayBuffer()), fetch(V + 'rig.json').then(x => x.json()), fetch(V + 'anim.bin').then(x => x.arrayBuffer()), fetch(V + 'skin.bin').then(x => x.arrayBuffer())]);
      for (const t of [d2, n2, r2]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; A.quad.viejo = { buf: b2, rig: rig2, anim: an2, skin: sk2, tex: { d: d2, n: n2, r: r2 } }; } tick();
  })());
  // antebrazos, hacha y linterna en primera persona (modelos del usuario, Meshy): mallas y texturas preparadas con tools/glb-pack.mjs; el esqueleto de la mano se monta en hands.js
  jobs.push((async () => {
    const set3 = async (p) => { const [d, nr, r] = await Promise.all([loadTex('assets/fps/' + p + '_diff.jpg', true), loadTex('assets/fps/' + p + '_nor.jpg'), loadTex('assets/fps/' + p + '_rough.jpg')]); for (const t of [d, nr, r]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return { d, n: nr, r }; }, bin = (f) => fetch('assets/fps/' + f).then(x => x.arrayBuffer());
    const [hand, handTex, hacha, hachaTex, linterna, linternaTex, beng0, beng1, beng2, bengTex] = await Promise.all([bin('manos_mano_r.bin'), set3('manos_mat0'), bin('hacha_hacha.bin'), set3('hacha_mat0'), bin('lint_linterna.bin'), set3('lint_mat0'), bin('beng_bengala.bin'), bin('beng_bengala_1.bin'), bin('beng_bengala_2.bin'), set3('beng_mat0')]);
    A.fps = { hand, handTex, hacha, hachaTex, linterna, linternaTex, beng0, beng1, beng2, bengTex }; tick();
  })());
  // huesos del nido (modelos del usuario, Meshy); se reparten en huesos.js
  jobs.push((async () => { const ks = ['femur_entero', 'femur_partido', 'costilla', 'vertebra', 'craneo_entero', 'craneo_roto'], r = await Promise.all(ks.map(async (k) => ({ buf: await fetch('assets/huesos/' + k + '_geometry_0.bin').then(q => q.arrayBuffer()), tex: await loadTex('assets/huesos/' + k + '_mat0_diff.jpg', true) }))); A.huesos = {}; ks.forEach((k, i) => A.huesos[k] = r[i]); tick(); })());
  // excursionistas muertos (modelos del usuario, Meshy), reducidos con tools/glb-pack.mjs; se colocan y se varían en muertos.js
  jobs.push((async () => { const one = async (p) => { const [d, nr, r, buf] = await Promise.all([loadTex('assets/muertos/' + p + '_mat0_diff.jpg', true), loadTex('assets/muertos/' + p + '_mat0_nor.jpg'), loadTex('assets/muertos/' + p + '_mat0_rough.jpg'), fetch('assets/muertos/' + p + '_mesh0.bin').then(x => x.arrayBuffer())]); for (const q of [d, nr, r]) q.wrapS = q.wrapT = THREE.ClampToEdgeWrapping; return { buf, tex: { d, n: nr, r } }; };
    const [arriba, lado, colg_verde, colg_azul, colg_rojo] = await Promise.all(['arriba', 'lado', 'colg_verde', 'colg_azul', 'colg_rojo'].map(one)); A.muertos = { arriba, lado, colg_verde, colg_azul, colg_rojo }; tick(); })());
  // Dani, el youtuber (modelo del usuario, Meshy): malla reducida con tools/avatar-decimate.mjs; el esqueleto se monta en dani.js
  jobs.push((async () => {
    const [d, nr, r, buf] = await Promise.all([loadTex('assets/dani/diff.jpg', true), loadTex('assets/dani/nor.jpg'), loadTex('assets/dani/rough.jpg'), fetch('assets/dani/mesh.bin').then(x => x.arrayBuffer())]), [rig, boca] = await Promise.all([fetch('assets/dani/rig.json').then(x => x.json()), fetch('assets/dani/boca.bin').then(x => x.arrayBuffer())]);
    for (const t of [d, nr, r]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; A.dani = { buf, rig, boca, tex: { d, n: nr, r } }; tick();
  })());
  // letra de las pintadas de las paredes (si no carga, se pinta con una de las del sistema)
  if (typeof FontFace !== 'undefined') jobs.push(new FontFace('Pesadilla', 'url(assets/fonts/pesadilla.ttf)').load().then(f => document.fonts.add(f)).catch(() => console.warn('fuente de las pintadas no cargada')));
  /* fotografías de la historia (imágenes del usuario): cartel, retrato de familia y sujeto del laboratorio */
  /* sheriff Blackwood (su cuerpo caído) y el agente muerto del lago */
  jobs.push((async () => { const S = 'assets/sheriff/', bin = (k) => fetch(S + k + '.bin').then(x => x.arrayBuffer()); const [caido, caidoArma, guarda, d, n, r, ca, gd, gn, gr] = await Promise.all([bin('caido'), bin('caido_arma'), bin('guarda'), loadTex(S + 'caido_diff.jpg', true), loadTex(S + 'caido_nor.jpg'), loadTex(S + 'caido_rough.jpg'), loadTex(S + 'caido_arma.jpg', true), loadTex(S + 'guarda_diff.jpg', true), loadTex(S + 'guarda_nor.jpg'), loadTex(S + 'guarda_rough.jpg')]);
    for (const t of [d, n, r, gd, gn, gr]) if (t) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; A.sheriff = { caido, caidoArma, guarda, tex: { d, n, r }, atex: ca, gtex: { d: gd, n: gn, r: gr } };
    /* el sheriff vivo: malla con pesos, revólver y cinco animaciones */
    try { const Q = S + 'anim/', [mesh, skin, arma, anim, rig, ad, an, ag] = await Promise.all([bin('anim/mesh'), bin('anim/skin'), bin('anim/arma'), bin('anim/anim'), fetch(Q + 'rig.json').then(x => x.json()), loadTex(Q + 'a_diff.jpg', true), loadTex(Q + 'a_nor.jpg'), loadTex(Q + 'arma_diff.jpg', true)]); A.sheriff.anim = { mesh, skin, arma, anim, rig, tex: { d: ad, n: an, g: ag } }; } catch (e) { console.warn('sheriff animado', e); } })().catch(e => console.warn('sheriff', e)));
  A.fotos = {}; for (const k of ['joven', 'familia', 'celda']) jobs.push(new Promise((res) => { const im = new Image(); im.onload = () => { A.fotos[k] = im; tick(); res(); }; im.onerror = () => { tick(); res(); }; im.src = 'assets/fotos/' + k + '.jpg'; }));
  for (const k of PROPS) jobs.push((async () => { const [d, nr, r, buf] = await Promise.all([loadTex('assets/props/' + k + '_diff.jpg', true), k === 'fusible' ? null : loadTex('assets/props/' + k + '_nor.jpg'), k === 'fusible' ? null : loadTex('assets/props/' + k + '_rough.jpg'), fetch('assets/props/' + k + '.bin').then(x => { tick(); return x.ok ? x.arrayBuffer() : null; })]);
    if (!buf || !d) { console.warn('prop', k, 'no cargado'); return; } for (const t of [d, nr, r]) if (t) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; A.props[k] = { buf, tex: { d, n: nr, r } }; })());
  await Promise.all(jobs);
}

// Material PBR con textura repetida (rx, ry repeticiones por unidad de UV)
export function mat(name, rx = 1, ry = rx, opts = {}) {
  const t = A.tex[name];
  const c = (x) => { if (!x) return null; const k = x.clone(); k.repeat.set(rx, ry); k.needsUpdate = true; return k; };
  return new THREE.MeshStandardMaterial({ map: c(t.d), normalMap: c(t.n), roughnessMap: c(t.r), roughness: 1, ...opts });
}

export function spawn(name, scale = 1) {
  const src = A.models[name];
  if (!src) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshStandardMaterial({ color: 0x554433 })); return m; }
  const o = src.clone(true); o.scale.setScalar(scale); return o;
}

// Caja con UVs escaladas a metros (para muros/suelos con textura tileada)
export function boxUV(w, h, d, tile = 2) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile); }
  return g;
}

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function glowTex() {
  return canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
}

export const has = (n) => !!A.models[n];
const _bb = {}, _parts = {};
export function bbox(name) { if (!_bb[name]) { const b = new THREE.Box3().setFromObject(A.models[name]); _bb[name] = b.getSize(new THREE.Vector3()); } return _bb[name]; }
// copia escalada para que su lado mayor mida 'size' metros
export function fit(name, size) { if (!A.models[name]) return spawn(name); const s = bbox(name); return spawn(name, size / Math.max(s.x, s.y, s.z)); }
// piezas sueltas de un modelo (muchos de Poly Haven son un set de variantes en fila): geometría centrada y apoyada en y=0
export function parts(name) {
  if (_parts[name]) return _parts[name]; const src = A.models[name], out = []; if (!src) return out; src.updateMatrixWorld(true);
  src.traverse(o => { if (!o.isMesh) return; const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(new THREE.Vector3()); g.translate(-c.x, -b.min.y, -c.z); g.computeBoundingBox(); g.computeBoundingSphere(); out.push({ geo: g, mat: o.material, size: g.boundingBox.getSize(new THREE.Vector3()) }); });
  return _parts[name] = out;
}
// muchas copias con InstancedMesh. list: [{x,y,z,ry,rx,rz,s}] (s = tamaño en metros del lado mayor si fitSize, si no escala)
export function scatter(parent, name, list, { fitSize = false, tint, shadow = true } = {}) {
  const ps = parts(name); if (!ps.length || !list.length) return; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  ps.forEach((pt, k) => { const mine = list.filter((_, i) => i % ps.length === k); if (!mine.length) return; let material = pt.mat; if (tint !== undefined) { material = pt.mat.clone(); material.color.multiply(new THREE.Color(tint)); }

    const im = new THREE.InstancedMesh(pt.geo, material, mine.length), big = Math.max(pt.size.x, pt.size.y, pt.size.z);
    mine.sort((a, b) => a.z - b.z);
    mine.forEach((it, i) => { e.set(it.rx || 0, it.ry || 0, it.rz || 0); m.compose(p.set(it.x, it.y, it.z), q.setFromEuler(e), sc.setScalar(fitSize ? (it.s || 1) / big : (it.s || 1))); im.setMatrixAt(i, m); });
    // Una sola tirada por pieza. Deslizar el tramo de matrices solo cuando cambia una planta.
    const all = im.instanceMatrix.array.slice();
    let start = 0, end = 0;
    im.userData.windowZ = z => {
      const was = start, last = end;
      while (start < mine.length && mine[start].z < z - 38) start++;
      while (end < mine.length && mine[end].z < z + 6) end++;
      if (start === was && end === last) return;
      im.count = end - start;
      im.instanceMatrix.array.set(all.subarray(start * 16, end * 16));
      im.instanceMatrix.needsUpdate = true;
    };
    im.count = 0; im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; parent.add(im);
  });
}
