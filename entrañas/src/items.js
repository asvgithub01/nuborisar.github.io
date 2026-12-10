import * as THREE from 'three';
import { GEAR } from './player.js';
import { itemVisual } from './world.js';
import { spawn } from './assets.js';
import { getNote } from './story.js';

export const ITEMS = {
  linterna: { n: 'Linterna', i: '🔦', d: 'Tu luz principal. Gasta pilas: cámbialas aquí o con [R].', act: 'Encender / apagar [F]', act2: 'Cambiar pilas [R]' },
  mechero: { n: 'Mechero', i: '🔥', d: 'Luz débil que no gasta pilas. Se apaga si corres.', act: 'Encender / apagar [G]' },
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
  campana: { n: 'Campana antiosos', i: '🔔', d: 'La que llevabas colgada. Sirve para una alarma o para un señuelo.' },
  senuelo: { n: 'Señuelo de campana', i: '🛎️', d: 'La campana atada a una cuerda. Lánzala: tintinea unos segundos donde caiga y los atrae allí. Después puedes recogerla.', act: 'Lanzar' },
  trampa_dinamita: { n: 'Trampa explosiva', i: '💥', d: 'Un cartucho con un cordel tenso. Revienta a lo que lo pise y a todo lo que tenga cerca. Lo oirá toda la cueva.', act: 'Colocar' },
  piedra: { n: 'Piedras', i: '🪨', d: 'Lánzalas lejos: ellos van al ruido. [4] para empuñar.', act: 'Empuñar' },
  bengala: { n: 'Bengalas', i: '🎇', d: 'Arde un minuto con luz roja. Lánzala lejos para ver lo que la linterna no alcanza. Su siseo atrae a lo que esté cerca. [5]', act: 'Empuñar' },
  hacha: { n: 'Hacha de mano', i: '🪓', d: 'Dos golpes bastan. Son frágiles. [1]', act: 'Empuñar' },
  pistola: { n: 'Revólver del guarda', i: '🔫', d: 'Mata de un tiro. Lo oirá toda la cueva. [2]', act: 'Empuñar' },
  balas: { n: 'Balas', i: '⁍', d: 'Munición del revólver.' },
  escopeta: { n: 'Escopeta de dos cañones', i: '🔫', d: 'Barre lo que tengas delante a pocos metros. El estampido atrae a todo lo que haya en la cueva. [6]', act: 'Empuñar' },
  cartuchos: { n: 'Cartuchos', i: '▮', d: 'Munición de la escopeta.' },
  spray: { n: 'Espray antiosos', i: '🧴', d: 'Aturde unos segundos a lo que tengas delante. [3]', act: 'Empuñar' },
  tienda: { n: 'Tienda de campaña', i: '⛺', d: 'Móntala en un lugar tranquilo para descansar y GUARDAR la partida.', act: 'Montar y guardar' },
  despertador: { n: 'Despertador de cuerda', i: '⏰', d: 'Déjalo en el suelo: sonará a los 10 segundos y los atraerá.', act: 'Dar cuerda y dejar' },
  trampa_estacas: { n: 'Trampa de estacas', i: '⚔️', d: 'Mata a lo que la pise. Un solo uso.', act: 'Colocar' },
  trampa_latas: { n: 'Alarma de latas', i: '🎐', d: 'Cuerda tensa con latas: suena cuando la tocan y atrae a los demás allí.', act: 'Colocar' },
  llave: { n: 'Llave de la casa', i: '🗝️', d: 'La llevaba el guarda forestal.' },
  fusible: { n: 'Fusible principal', i: '🧪', d: 'Del montacargas de la mina.' },
  cizalla: { n: 'Cizalla', i: '✂️', d: 'Corta cadenas.' },
  dinamita: { n: 'Dinamita', i: '🧨', d: 'Cartuchos con mecha. Enciende uno y déjalo: explota a los 6 segundos. Guarda uno si quieres volar el pozo.', act: 'Encender y dejar' },
};
const RECIPES = [
  { out: 'trampa_estacas', need: { estaca: 2, cuerda: 1 } },
  { out: 'trampa_latas', need: { cuerda: 1, latas: 1 } },
  { out: 'trampa_latas', need: { cuerda: 1, campana: 1 }, alt: ' (con campana)' },
  { out: 'senuelo', need: { campana: 1, cuerda: 1 } },
  { out: 'trampa_dinamita', need: { dinamita: 1, cuerda: 1 } },
];
const needTxt = (need) => Object.entries(need).map(([k, v]) => `${v}× ${ITEMS[k].n}`).join(' + ') || 'nada';

export function makeInventory(G) {
  const inv = { items: {}, sel: null, isOpen: false }, $ = (id) => document.getElementById(id);
  inv.count = (id) => inv.items[id] || 0; inv.has = (id, n = 1) => inv.count(id) >= n;
  inv.add = (id, n = 1) => { inv.items[id] = inv.count(id) + n; };
  inv.take = (id, n = 1) => { inv.items[id] = inv.count(id) - n; if (inv.items[id] <= 0) { delete inv.items[id]; if (inv.sel === id) inv.sel = null; } };
  const hasAll = (need) => Object.entries(need).every(([k, v]) => inv.has(k, v)), takeAll = (need) => Object.entries(need).forEach(([k, v]) => inv.take(k, v));

  function placeSpot() { const P = G.player, x = P.pos.x - Math.sin(P.yaw) * 1.5, z = P.pos.z - Math.cos(P.yaw) * 1.5; if (G.world.dist(x, z) < 1 || G.world.blocked(x, z, 0.2)) { G.toast('Aquí no hay sitio'); return null; } return new THREE.Vector3(x, G.world.floorY(x, z), z); }
  inv.placeTrap = (type, pos, quiet) => {
    const g = new THREE.Group();
    if (type === 'estacas') for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.55, 6), new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 1 })); s.position.set((i % 3 - 1) * 0.25, 0.22, ((i / 3 | 0) - 1) * 0.25); s.rotation.set((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5); s.castShadow = true; g.add(s); }
    else if (type === 'dinamita') { const d = itemVisual('dinamita'); d.position.y = 0.02; g.add(d); const m = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 1 }); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6), m); p.position.set(s * 0.8, 0.15, 0); g.add(p); } const l = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1.6, 4), new THREE.MeshStandardMaterial({ color: 0x8a7a5a })); l.rotation.z = Math.PI / 2; l.position.y = 0.2; g.add(l); }
    else { const m = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 1 }); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), m); p.position.set(s * 0.9, 0.25, 0); g.add(p); } const l = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.8, 4), new THREE.MeshStandardMaterial({ color: 0xa89060 })); l.rotation.z = Math.PI / 2; l.position.y = 0.4; g.add(l); const cans = itemVisual('latas'); cans.position.y = 0.26; g.add(cans); g.rotation.y = G.player.yaw; }
    g.position.copy(pos); G.scene.add(g); G.traps.push({ type, pos: pos.clone(), obj: g, cool: 0 }); if (!quiet) { G.audio.play('pickup'); G.player.emit(4); }
  };
  inv.use = (id) => {
    const P = G.player, A = G.audio;
    switch (id) {
      case 'pilas': P.reload(); break;
      case 'linterna': P.setLight('flash'); break;
      case 'linterna2': P.reload(); break;
      case 'mechero': P.setLight('lighter'); break;
      case 'movil': if (P.phone > 0) { P.nv = !P.nv; A.play('beep'); inv.close(); } else G.toast('El móvil no tiene batería'); break;
      case 'powerbank': inv.take(id); P.phone = Math.min(100, P.phone + 70); A.play('beep'); G.toast('Móvil cargado'); break;
      case 'venda': if (P.health >= 100) return G.toast('No estás herido'); inv.take(id); P.health = Math.min(100, P.health + 35); A.play('tape', { vol: 0.5 }); P.emit(3); break;
      case 'botiquin': inv.take(id); P.health = 100; A.play('zip'); P.emit(3); break;
      case 'hacha': case 'pistola': case 'escopeta': case 'spray': case 'piedra': case 'bengala': P.weapon = id; inv.close(); break;
      case 'tienda': inv.close(); G.camp(); break;
      case 'despertador': { const p = placeSpot(); if (!p) return; inv.take(id); const o = spawn('alarm_clock_01'); o.position.copy(p); G.scene.add(o); G.decoys.push({ pos: p, t: 10, ring: 16, obj: o, tick: 0 }); A.play('zip'); P.emit(4); G.toast('Sonará en 10 segundos. Aléjate.'); inv.close(); break; }
      case 'dinamita': { const p = placeSpot(); if (!p) return; inv.take(id); const o = itemVisual('dinamita'); o.position.copy(p); G.scene.add(o); G.decoys.push({ pos: p, t: 6, ring: 1, obj: o, tick: 0, boom: true }); A.play('lighter'); P.emit(4); G.toast('Mecha encendida: 6 segundos. ¡Corre!'); inv.close(); break; }
      case 'senuelo': { inv.take(id); const m = itemVisual('campana'); m.scale.setScalar(1.6); m.position.copy(G.camera.position); G.scene.add(m); P.proj.push({ m, v: P.dir().clone().multiplyScalar(13).add(new THREE.Vector3(0, 3, 0)), bell: true }); A.play('swing', { vol: 0.5 }); inv.close(); break; }
      case 'trampa_estacas': case 'trampa_latas': case 'trampa_dinamita': { const p = placeSpot(); if (!p) return; inv.take(id); inv.placeTrap(id === 'trampa_estacas' ? 'estacas' : id === 'trampa_dinamita' ? 'dinamita' : 'latas', p); G.toast('Trampa colocada'); inv.close(); break; }
    }
    inv.render();
  };
  inv.render = () => {
    const P = G.player; $('grid').innerHTML = '';
    const ids = Object.keys(inv.items); for (let i = 0; i < Math.max(18, ids.length); i++) { const id = ids[i], d = document.createElement('div'); d.className = 'slot' + (id && id === inv.sel ? ' sel' : ''); if (id) { d.innerHTML = ITEMS[id].i + (inv.items[id] > 1 ? `<em>${inv.items[id]}</em>` : ''); d.onclick = () => { inv.sel = id; G.audio.play('ui'); inv.render(); }; } $('grid').appendChild(d); }
    const s = inv.sel && ITEMS[inv.sel]; $('det').innerHTML = s ? `<b>${s.n}</b><br>${s.d}<br>` + (inv.sel === 'linterna' ? `<i>Carga: ${P.batt | 0}% · ${P.flashOn ? 'encendida' : 'apagada'} · ${inv.count('pilas')} pilas de repuesto</i><br>` : inv.sel === 'movil' ? `<i>Batería: ${P.phone | 0}%</i><br>` : '') + (s.act ? `<button class="sbtn" id="useb">${s.act}</button>` : '') + (s.act2 ? `<button class="sbtn" id="useb2">${s.act2}</button>` : '') : '<span style="opacity:.5">Selecciona un objeto.</span>'; if (s && s.act) $('useb').onclick = () => inv.use(inv.sel); if (s && s.act2) $('useb2').onclick = () => inv.use(inv.sel + '2');
    $('gear').innerHTML = ''; for (const k in GEAR) { const g = GEAR[k], r = document.createElement('div'); r.className = 'row'; r.innerHTML = `<div><b>${g.n}</b><small>${P.upg[k] ? 'Silenciado.' : g.d + (Object.keys(g.need).length ? ' Necesitas: ' + needTxt(g.need) + '.' : '')}</small></div>` + (P.upg[k] ? '<span class="ok">✓ EN SILENCIO</span>' : `<button class="sbtn" ${hasAll(g.need) ? '' : 'disabled'}>${g.fix}</button>`); if (!P.upg[k]) r.querySelector('button').onclick = () => { takeAll(g.need); P.upg[k] = true; G.audio.play(k === 'campana' ? 'bell' : 'tape'); P.emit(k === 'campana' ? 6 : 5); if (k === 'campana') inv.add('campana'); G.toast(`${g.n}: silenciado`); if (Object.values(P.upg).every(Boolean)) G.bark('Ya está. No suena nada. Soy un fantasma.'); inv.render(); }; $('gear').appendChild(r); }
    $('craft').innerHTML = ''; for (const rc of RECIPES) { const r = document.createElement('div'); r.className = 'row'; r.innerHTML = `<div><b>${ITEMS[rc.out].i} ${ITEMS[rc.out].n}${rc.alt || ''}</b><small>${needTxt(rc.need)}</small></div><button class="sbtn" ${hasAll(rc.need) ? '' : 'disabled'}>Fabricar</button>`; r.querySelector('button').onclick = () => { takeAll(rc.need); inv.add(rc.out); G.audio.play('tape', { vol: 0.6 }); G.player.emit(5); inv.sel = rc.out; inv.render(); }; $('craft').appendChild(r); }
    $('notelist').innerHTML = G.notesRead.length ? '' : '<span style="opacity:.4;font-size:13px">Aún no has encontrado nada.</span>'; for (const n of G.notesRead) { const a = document.createElement('a'); a.textContent = '· ' + getNote(n, G.variant).title; a.onclick = () => { inv.close(true); G.read(n); }; $('notelist').appendChild(a); }
  };
  inv.open = () => { inv.isOpen = true; $('inv').classList.remove('hide'); inv.render(); G.audio.play('zip', { vol: 0.4 }); G.player.emit(3); document.exitPointerLock?.(); };
  inv.close = (keepUnlocked) => { inv.isOpen = false; $('inv').classList.add('hide'); if (!keepUnlocked) G.lock(); };
  return inv;
}
