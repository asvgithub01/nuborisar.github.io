import { stone, worn } from './field-gear.js';
import * as THREE from 'three';
import { GEAR } from './player.js';
import { itemVisual } from './world.js';
import { spawn, has } from './assets.js';
import { fpsMesh } from './hands.js';
import { torchMesh } from './antorcha.js';
import { prop, hasProp } from './props.js';
import { getNote } from './story.js';

export const ITEMS = {
  linterna: { n: 'Linterna', i: '🔦', d: 'Tu luz principal. Gasta pilas: cámbialas aquí o con [R].', act: 'Encender / apagar [F]', act2: 'Cambiar pilas [R]' },
  mechero: { n: 'Mechero', i: '🔥', d: 'Luz débil que no gasta pilas. Se apaga si corres.', act: 'Encender / apagar [G]' },
  antorcha: { n: 'Antorcha', i: '🔥', d: 'Un palo con trapos empapados. Alumbra todo lo que te rodea con una luz cálida que tiembla. No gasta pilas.', act: 'Encender / apagar [X]' },
  movil: { n: 'Móvil', i: '📱', d: 'Cámara infrarroja para ver a oscuras y grabar vlogs. Se recarga con una batería externa.', act: 'Infrarrojos [Q]' },
  pilas: { n: 'Pilas', i: '🔋', d: 'Un par de pilas. Recargan la linterna por completo.', act: 'Cambiar pilas' },
  powerbank: { n: 'Batería externa', i: '🔌', d: 'Recarga el móvil (cámara infrarroja).', act: 'Cargar móvil' },
  venda: { n: 'Venda', i: '🩹', d: 'Cura heridas leves.', act: 'Usar' },
  botiquin: { n: 'Botiquín', i: '⛑️', d: 'Cura por completo.', act: 'Usar' },
  cinta: { n: 'Cinta americana', i: '🩶', d: 'Fija todo lo que tintinea. Aquí abajo vale más que la comida.' },
  tela: { n: 'Trapos', i: '🧣', d: 'Tela vieja. Sirve para acolchar el equipo.' },
  cuerda: { n: 'Cuerda', i: '🪢', d: 'Unos metros de cuerda de escalada.' },
  estaca: { n: 'Estacas', i: '🪵', d: 'Madera astillada y afilada.' },
  latas: { n: 'Latas vacías', i: '🥫', d: 'Hacen mucho ruido si se golpean.' },
  campana: { n: 'Campana antiosos', i: '🔔', d: 'La que llevabas colgada. Atada a una cuerda sirve de señuelo.' },
  senuelo: { n: 'Señuelo de campana', i: '🛎️', d: 'La campana atada a una cuerda. Lánzala: tintinea unos segundos donde caiga y los atrae allí. Después puedes recogerla.', act: 'Lanzar' },
  bomba_reloj: { n: 'Bomba con despertador', i: '⏰', d: 'Dinamita atada al despertador. Déjala: a los 8 segundos suena y los atrae, y 5 segundos después explota con todos encima.', act: 'Dar cuerda y dejar' },
  trampa_dinamita: { n: 'Trampa explosiva', i: '💥', d: 'Un cartucho con un cordel tenso. Revienta a lo que lo pise y a todo lo que tenga cerca. Lo oirá toda la cueva.', act: 'Colocar' },
  piedra: { n: 'Piedras', i: '🪨', d: 'Lánzalas lejos: ellos van al ruido. [4] para empuñar.', act: 'Empuñar' },
  bengala: { n: 'Bengalas', i: '🎇', d: 'Arde un minuto con luz roja. Lánzala lejos para ver lo que la linterna no alcanza. Su siseo atrae a lo que esté cerca. [5]', act: 'Empuñar' },
  hacha: { n: 'Hacha de mano', i: '🪓', d: 'Dos golpes bastan. Son frágiles. [1]', act: 'Empuñar' },
  pistola: { n: 'Revólver del sheriff', i: '🔫', d: 'Mata de un tiro. Lo oirá toda la cueva. [2]', act: 'Empuñar' },
  balas: { n: 'Balas', i: '⁍', d: 'Munición del revólver.' },
  escopeta: { n: 'Escopeta de dos cañones', i: '🔫', d: 'Barre lo que tengas delante a pocos metros. El estampido atrae a todo lo que haya en la cueva. [6]', act: 'Empuñar' },
  cartuchos: { n: 'Cartuchos', i: '▮', d: 'Munición de la escopeta.' },
  spray: { n: 'Espray antiosos', i: '🧴', d: 'Aturde unos segundos a lo que tengas delante. [3]', act: 'Empuñar' },
  tienda: { n: 'Tienda de campaña', i: '⛺', d: 'Móntala en un lugar tranquilo para descansar y GUARDAR la partida.', act: 'Montar y guardar' },
  despertador: { n: 'Despertador de cuerda', i: '⏰', d: 'Déjalo en el suelo: sonará a los 10 segundos y los atraerá.', act: 'Dar cuerda y dejar' },
  trampa_estacas: { n: 'Trampa de estacas', i: '⚔️', d: 'Mata a lo que la pise. Un solo uso.', act: 'Colocar' },
  trampa_flash: { n: 'Trampa de destello', i:'📸', d:'Al cruzar el cordel, el vigía queda deslumbrado 4 s. Afecta también a quienes miren el destello de cerca. Funciona a oscuras. Un solo uso.', act:'Colocar' },
  trampa_latas: { n: 'Alarma de latas', i: '🎐', d: 'Cuerda tensa con latas: suena cuando la tocan y atrae a los demás allí.', act: 'Colocar' },
  llave: { n: 'Llave de la casa', i: '🗝️', d: 'La llevaba el guarda forestal.' },
  fusible: { n: 'Fusible principal', i: '🧪', d: 'Del montacargas de la mina.' },
  cizalla: { n: 'Cizalla', i: '✂️', d: 'Corta cadenas.' },
  dinamita: { n: 'Dinamita', i: '🧨', d: 'Cartuchos con mecha. Enciende uno y déjalo: explota a los 6 segundos. Guarda uno si quieres volar el pozo.', act: 'Encender y dejar' },
};
const MOON_RECIPES = [
  { out:'trampa_flash', need:{trampa_latas:1,pilas:1}, alt:' · adaptar alarma' },
  { out:'trampa_flash', need:{cuerda:1,latas:1,pilas:1} }
];
const MOON_HINTS={
  trampa_latas:'Aquí solo te avisa a ti. Puedes convertirla en una trampa de destello con una pila.',
  latas:'Con cuerda y una pila puedes montar una trampa de destello.',
  trampa_dinamita:'Explota al tensar el cordel. Los vigías no oyen la explosión, pero pueden ver los cuerpos.',
  senuelo:'El tintineo no atrae a los vigías. Si ven volar la campana seguirán su trayectoria.',
  hacha:'Por la espalda, si aún no te han visto, basta un golpe. También sirve para arrancar tablas. [1]',
  piedra:'Lánzala dentro del campo de visión del vigía para desviar su mirada. El ruido no sirve. [4]'
};
const RECIPES = [
  { out: 'trampa_estacas', need: { estaca: 1, cuerda: 1 } },
  { out: 'trampa_latas', need: { cuerda: 1, latas: 1 } },
  { out: 'senuelo', need: { campana: 1, cuerda: 1 } },
  { out: 'trampa_dinamita', need: { dinamita: 1, cuerda: 1 } },
  { out: 'bomba_reloj', need: { dinamita: 1, despertador: 1 } },
];
// ---------- miniaturas de la mochila: la imagen que haya dado el usuario o, si no, una foto del propio modelo 3D (se hace una vez por objeto)
const THUMB_IMG = { cuerda: 'assets/props/mini_cuerda.png' }, THUMB_3D = ['trampa_flash','pilas', 'powerbank', 'venda', 'botiquin', 'cinta', 'tela', 'cuerda', 'estaca', 'latas', 'campana', 'senuelo', 'bomba_reloj', 'bengala', 'balas', 'cartuchos', 'spray', 'despertador', 'llave', 'fusible', 'cizalla', 'dinamita'];
const thumbs = {}; let TH = null;
function thumbObject(id) {
  if (id === 'linterna') return fpsMesh('linterna', true); if (id === 'hacha') return fpsMesh('hacha', true); if (id === 'mechero' && has('vintage_lighter')) return spawn('vintage_lighter'); if (id === 'antorcha') { const g = new THREE.Group(), t = torchMesh(false); t.rotation.z = -0.85; g.add(t); return g; }   // tumbada, para que llene la casilla
  if (id === 'pistola' && hasProp('revolver')) return prop('revolver'); if (id === 'escopeta' && hasProp('escopeta')) return prop('escopeta'); if (id === 'tienda' && hasProp('tienda_naranja')) return prop('tienda_naranja');
  if (id === 'piedra') return stone();
  if (id === 'trampa_estacas') { const g = new THREE.Group(), w = worn('wood'); for (let i = 0; i < 7; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.55, 6), w); c.position.set((i % 4) * 0.2 - 0.3, 0.27, (i > 3 ? 0.2 : 0) + (i % 2) * 0.05); c.rotation.z = (i % 3 - 1) * 0.18; g.add(c); } return g; }
  return THUMB_3D.includes(id) ? itemVisual(id) : null;
}
function thumb(G, id) {
  if (id in thumbs) return thumbs[id]; if (THUMB_IMG[id]) return thumbs[id] = THUMB_IMG[id];
  let o = null; try { o = thumbObject(id); } catch (e) { console.warn('miniatura', id, e); } if (!o) return thumbs[id] = null;
  const S = 128, R = G.renderer; if (!TH) { TH = { rt: new THREE.WebGLRenderTarget(S, S), scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50), key: new THREE.DirectionalLight(0xffffff, 3), cv: document.createElement('canvas') }; TH.cv.width = TH.cv.height = S; TH.scene.add(new THREE.AmbientLight(0xffffff, 1.5), TH.key, TH.key.target); }
  const hold = new THREE.Group(); hold.add(o); TH.scene.add(hold); hold.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(hold), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3()), r = Math.max(sz.length() * 0.5, 1e-4), mn = Math.min(sz.x, sz.y, sz.z), mx = Math.max(sz.x, sz.y, sz.z);
  // desde dónde se mira: lo plano, de frente a su cara ancha; lo demás, en tres cuartos
  const d = new THREE.Vector3(0.55, 0.5, 1); if (mn < mx * 0.45) { if (mn === sz.y) d.set(0.2, 1, 0.5); else if (mn === sz.x) d.set(1, 0.22, 0.3); else d.set(0.3, 0.22, 1); } d.normalize();
  TH.cam.position.copy(c).addScaledVector(d, r * 4); TH.cam.up.set(0, 1, 0); TH.cam.lookAt(c); TH.cam.left = TH.cam.bottom = -r * 0.92; TH.cam.right = TH.cam.top = r * 0.92; TH.cam.far = r * 10; TH.cam.near = r * 0.05; TH.cam.updateProjectionMatrix();
  TH.key.position.copy(c).addScaledVector(d, r * 4).add(new THREE.Vector3(r * 2, r * 3, r)); TH.key.target.position.copy(c); TH.key.target.updateMatrixWorld();
  const oldRT = R.getRenderTarget(), oldCol = R.getClearColor(new THREE.Color()), oldA = R.getClearAlpha(), buf = new Uint8Array(S * S * 4);
  R.setRenderTarget(TH.rt); R.setClearColor(0x000000, 0); R.clear(); R.render(TH.scene, TH.cam); R.readRenderTargetPixels(TH.rt, 0, 0, S, S, buf); R.setRenderTarget(oldRT); R.setClearColor(oldCol, oldA); TH.scene.remove(hold);
  const cx = TH.cv.getContext('2d'), im = cx.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = ((S - 1 - y) * S + x) * 4, b = (y * S + x) * 4; for (let k = 0; k < 3; k++) im.data[b + k] = Math.pow(buf[a + k] / 255, 1 / 2.2) * 255; im.data[b + 3] = buf[a + 3]; }
  cx.putImageData(im, 0, 0); return thumbs[id] = TH.cv.toDataURL('image/png');
}
const needTxt = (need) => Object.entries(need).map(([k, v]) => `${v}× ${ITEMS[k].n}`).join(' + ') || 'nada';

export function makeInventory(G) {
  const inv = { items: {}, sel: null, isOpen: false }, $ = (id) => document.getElementById(id);
  inv.count = (id) => inv.items[id] || 0; inv.has = (id, n = 1) => inv.count(id) >= n;
  inv.add = (id, n = 1) => { inv.items[id] = inv.count(id) + n; };
  inv.take = (id, n = 1) => { inv.items[id] = inv.count(id) - n; if (inv.items[id] <= 0) { delete inv.items[id]; if (inv.sel === id) inv.sel = null; } };
  const hasAll = (need) => Object.entries(need).every(([k, v]) => inv.has(k, v)), takeAll = (need) => Object.entries(need).forEach(([k, v]) => inv.take(k, v));

  function placeSpot() { const P = G.player, x = P.pos.x - Math.sin(P.yaw) * 1.5, z = P.pos.z - Math.cos(P.yaw) * 1.5; if (G.world.dist(x, z) < 1 || G.world.blocked(x, z, 0.2)) { G.toast('Aquí no hay sitio'); return null; } return new THREE.Vector3(x, G.world.floorY(x, z), z); }
  // Trampas. Las de cuerda (latas, dinamita) van entre dos estacas, a y b: cada extremo se puede coger y clavar en otro sitio, y salta quien cruce la cuerda. Todas se pueden recoger.
  let trapN = 0; const UP = new THREE.Vector3(0, 1, 0), TV = new THREE.Vector3();
  inv.STAKES = []; for (let r = 0; r < 3; r++) { const n = r === 1 ? 5 : 6; for (let i = 0; i < n; i++) inv.STAKES.push([(i - (n - 1) / 2) * 0.27, (r - 1) * 0.26]); }
  inv.placeTrap = (type, pos, quiet, a, b, yaw) => {
    const W = G.world, g = new THREE.Group(), t = { type, pos: pos.clone(), obj: g, cool: 0, inters: [] }, wood = worn('wood');
    const inter = (end) => t.inters.push(W.addInter({ id: 'trap' + (trapN++), kind: 'trap', trap: t, end, pos: new THREE.Vector3(), r: 2.2 }));
    inter(-1);
    if (type === 'estacas') { t.yaw = yaw ?? G.player.yaw; for (const [x, z] of inv.STAKES) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.55, 6), wood); s.position.set(x + (Math.random() - 0.5) * 0.06, 0.22, z + (Math.random() - 0.5) * 0.06); s.rotation.set((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5); s.castShadow = true; g.add(s); } g.rotation.y = t.yaw; g.position.copy(pos); t.inters[0].pos.set(pos.x, pos.y + 0.3, pos.z); }
    else { const yaw = G.player.yaw, rx = Math.cos(yaw), rz = -Math.sin(yaw), L = 0.9, h = type === 'dinamita' ? 0.3 : 0.5;
      t.a = a || new THREE.Vector3(pos.x - rx * L, 0, pos.z - rz * L); t.b = b || new THREE.Vector3(pos.x + rx * L, 0, pos.z + rz * L); t.h = h;
      t.posts = [0, 1].map(() => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, h, 6), wood); g.add(p); return p; });
      t.line = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 4), worn('cloth')); g.add(t.line);
      t.load = itemVisual(type === 'flash' ? 'trampa_flash' : type === 'dinamita' ? 'dinamita' : 'latas'); g.add(t.load); inter(0); inter(1); }
    t.layout = () => { if (!t.a) return; const A = t.a, B = t.b, h = t.h; A.y = W.floorY(A.x, A.z); B.y = W.floorY(B.x, B.z);
      t.posts[0].position.set(A.x, A.y + h / 2, A.z); t.posts[1].position.set(B.x, B.y + h / 2, B.z);
      const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, my = (A.y + B.y) / 2 + h * 0.8; TV.set(B.x - A.x, B.y - A.y, B.z - A.z); const len = TV.length() || 0.01;
      t.line.position.set(mx, my, mz); t.line.scale.y = len; t.line.quaternion.setFromUnitVectors(UP, TV.multiplyScalar(1 / len));
      t.pos.set(mx, W.floorY(mx, mz), mz); t.load.position.set(mx, type === 'dinamita' ? t.pos.y + 0.02 : my - 0.14, mz); t.load.rotation.y = Math.atan2(B.x - A.x, B.z - A.z) + Math.PI / 2;
      t.inters[0].pos.set(mx, my, mz); t.inters[1].pos.set(A.x, A.y + h, A.z); t.inters[2].pos.set(B.x, B.y + h, B.z); };
    t.hit = (p) => { if (!t.a) { const dx = p.x - t.pos.x, dz = p.z - t.pos.z, c = Math.cos(t.yaw), s = Math.sin(t.yaw); return Math.abs(dx * c - dz * s) <= 1.05 && Math.abs(dx * s + dz * c) <= 0.75; } const dx = t.b.x - t.a.x, dz = t.b.z - t.a.z, u = Math.max(0, Math.min(1, ((p.x - t.a.x) * dx + (p.z - t.a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(t.a.x + dx * u - p.x, t.a.z + dz * u - p.z) <= 0.55; };
    t.off = () => { for (const i of t.inters) { i.on = false; const k = W.inter.indexOf(i); if (k >= 0) W.inter.splice(k, 1); } t.inters.length = 0; };
    t.layout(); G.scene.add(g); G.traps.push(t); if (!quiet) { G.audio.play('pickup'); G.player.emit(4); G.stat?.('trampas'); }
    return t;
  };
  inv.use = (id) => {
    const P = G.player, A = G.audio;
    switch (id) {
      case 'pilas': P.reload(); break;
      case 'linterna': P.setLight('flash'); break;
      case 'linterna2': P.reload(); break;
      case 'mechero': P.setLight('lighter'); break;
      case 'antorcha': P.setLight('torch'); inv.close(); break;
      case 'movil': if (P.phone > 0) { P.nv = !P.nv; A.play('beep'); inv.close(); } else G.toast('El móvil no tiene batería'); break;
      case 'powerbank': inv.take(id); P.phone = Math.min(100, P.phone + 70); A.play('beep'); G.toast('Móvil cargado'); break;
      case 'venda': if (P.health >= 100) return G.toast('No estás herido'); inv.take(id); P.health = Math.min(100, P.health + 35); A.play('tape', { vol: 0.5 }); P.emit(3); break;
      case 'botiquin': inv.take(id); P.health = 100; A.play('zip'); P.emit(3); break;
      case 'hacha': case 'pistola': case 'escopeta': case 'spray': case 'piedra': case 'bengala': P.weapon = id; inv.close(); break;
      case 'tienda': inv.close(); G.camp(); break;
      case 'despertador': { const p = placeSpot(); if (!p) return; inv.take(id); const o = spawn('alarm_clock_01'); o.position.copy(p); G.scene.add(o); G.decoys.push({ pos: p, t: 10, ring: 16, obj: o, tick: 0 }); A.play('zip'); P.emit(4); G.toast('Sonará en 10 segundos. Aléjate.'); inv.close(); break; }
      case 'dinamita': { const p = placeSpot(); if (!p) return; inv.take(id); const o = itemVisual('dinamita'); o.position.copy(p); G.scene.add(o); G.decoys.push({ pos: p, t: 6, ring: 1, obj: o, tick: 0, boom: true }); A.play('lighter'); P.emit(4); G.toast('Mecha encendida: 6 segundos. ¡Corre!'); inv.close(); break; }
      case 'bomba_reloj': { const p = placeSpot(); if (!p) return; inv.take(id); const o = itemVisual('bomba_reloj'); o.position.copy(p); G.scene.add(o); G.decoys.push({ pos: p, t: 8, ring: 5, obj: o, tick: 0, thenBoom: true }); A.play('zip'); P.emit(4); G.toast('Sonará en 8 segundos y explotará 5 después. Aléjate.'); inv.close(); break; }
      case 'senuelo': { inv.take(id); const m = itemVisual('campana'); m.scale.setScalar(1.6); m.position.copy(G.camera.position); G.scene.add(m); P.proj.push({ m, v: P.dir().clone().multiplyScalar(13).add(new THREE.Vector3(0, 3, 0)), bell: true }); A.play('swing', { vol: 0.5 }); inv.close(); break; }
      case 'trampa_flash': case 'trampa_estacas': case 'trampa_latas': case 'trampa_dinamita': G.buildStart(id); inv.close(); break;
    }
    inv.render();
  };
  inv.render = () => {
    const P = G.player; $('grid').innerHTML = '';
    const ids = Object.keys(inv.items); for (let i = 0; i < Math.max(18, ids.length); i++) { const id = ids[i], d = document.createElement('div'); d.className = 'slot' + (id && id === inv.sel ? ' sel' : ''); if (id) { const im = thumb(G, id); d.innerHTML = (im ? `<img src="${im}" alt="">` : ITEMS[id].i) + (inv.items[id] > 1 ? `<em>${inv.items[id]}</em>` : ''); d.title = ITEMS[id].n; d.onclick = () => { inv.sel = id; G.audio.play('ui'); inv.render(); }; }
      $('grid').appendChild(d); }
    const base=inv.sel && ITEMS[inv.sel];
    const item=G.moon && MOON_HINTS[inv.sel]?{...base,d:MOON_HINTS[inv.sel]}:base;
    // En táctil y con mando no mostramos atajos de teclado.
    const s = (G.pad.active || G.touch) && item ? { ...item,
      d: item.d.replace(' o con [R]', '').replace(/ \[4\] para empuñar\.| \[\d\]/g, ''),
      act: item.act?.replace(/ \[\w\]/g, ''), act2: item.act2?.replace(/ \[\w\]/g, '')
    } : item;
    $('det').innerHTML = s ? `<b>${s.n}</b><br>${s.d}<br>` + (inv.sel === 'linterna' ? `<i>Carga: ${P.batt | 0}% · ${P.flashOn ? 'encendida' : 'apagada'} · ${inv.count('pilas')} ${inv.count('pilas') === 1 ? 'pila' : 'pilas'} de repuesto</i><br>` : inv.sel === 'movil' ? `<i>Batería: ${P.phone | 0}%</i><br>` : '') + (s.act ? `<button class="sbtn" id="useb">${s.act}</button>` : '') + (s.act2 ? `<button class="sbtn" id="useb2">${s.act2}</button>` : '') : '<span style="opacity:.5">Selecciona un objeto.</span>'; if (s && s.act) $('useb').onclick = () => inv.use(inv.sel); if (s && s.act2) $('useb2').onclick = () => inv.use(inv.sel + '2');
    $('gear').innerHTML = ''; for (const k in GEAR) { const g = GEAR[k], r = document.createElement('div'); r.className = 'row'; r.innerHTML = `<div><b>${g.n}</b><small>${P.upg[k] ? 'Silenciado.' : g.d + (Object.keys(g.need).length ? ' Necesitas: ' + needTxt(g.need) + '.' : '')}</small></div>` + (P.upg[k] ? '<span class="ok">✓ EN SILENCIO</span>' : `<button class="sbtn" ${hasAll(g.need) ? '' : 'disabled'}>${g.fix}</button>`); if (!P.upg[k]) r.querySelector('button').onclick = () => { takeAll(g.need); P.upg[k] = true; G.audio.play(k === 'campana' ? 'bell' : 'tape'); P.emit(k === 'campana' ? 6 : 5); if (k === 'campana') inv.add('campana'); G.toast(`${g.n}: silenciado`); if (Object.values(P.upg).every(Boolean)) G.bark('Ya está. No suena nada. Soy un fantasma.'); inv.render(); }; $('gear').appendChild(r); }
    $('craft').innerHTML = ''; for (const rc of (G.moon?[...MOON_RECIPES,...RECIPES]:RECIPES)) { const r = document.createElement('div'); r.className = 'row'; r.innerHTML = `<div><b>${ITEMS[rc.out].i} ${ITEMS[rc.out].n}${rc.alt || ''}</b><small>${needTxt(rc.need)}</small></div><button class="sbtn" ${hasAll(rc.need) ? '' : 'disabled'}>Fabricar</button>`; r.querySelector('button').onclick = () => { takeAll(rc.need); inv.add(rc.out); G.audio.play('tape', { vol: 0.6 }); G.player.emit(5); inv.sel = rc.out; inv.render(); }; $('craft').appendChild(r); }
    $('notelist').innerHTML = G.notesRead.length ? '' : '<span style="opacity:.4;font-size:13px">Aún no has encontrado nada.</span>'; for (const n of G.notesRead) { const a = document.createElement('a'); a.textContent = '· ' + getNote(n, G.variant).title; a.onclick = () => { inv.close(true); G.read(n); }; $('notelist').appendChild(a); }
  };
  inv.open = () => { inv.isOpen = true; $('inv').classList.remove('hide'); inv.render(); G.audio.play('zip', { vol: 0.4 }); G.player.emit(3); document.exitPointerLock?.(); };
  inv.close = (keepUnlocked) => { inv.isOpen = false; $('inv').classList.add('hide'); if (!keepUnlocked) G.lock(); };
  return inv;
}
