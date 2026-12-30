import { canFilm, knowsHouse, proof, sleepers } from './continuidad.js';
import { initGamepad } from './gamepad.js';
import { shaftCell } from './lift.js';
import { enterMoon, descentTick, moonEnd } from './moon.js';
import { initTouch, initFullscreen } from './touch.js';
import * as THREE from 'three';
import { loadAll, glowTex } from './assets.js';
import { makePost } from './post.js';
import { AudioSys } from './audio.js';
import { buildWorld, addPickup } from './world.js';
import { makePlayer } from './player.js';
import { LOUD } from './acecho.js';
import { makeEnemies } from './enemies.js';
import { makeGore } from './gore.js';
import { makeInventory, ITEMS } from './items.js';
import { setupCutscenes } from './cutscenes.js';
import { setupTwist } from './giro.js';
import { setupWater } from './agua.js';
import { getNote, VARIANTS, photoCanvas } from './story.js';
import { clamp, wait, later, pauseTimers } from './util.js';
import { setupScore } from './puntos.js';
import { setupCredits } from './creditos.js';

const $ = (id) => document.getElementById(id);
const G = window.G = { state: 'load', flags: {}, traps: [], decoys: [], updaters: new Set(), notesRead: [], taken: new Set(), vlogs: 0, variant: 'linaje', selfie: false, selfieNV: false, time: 0, objective: '' };
const inp = { keys: {}, mx: 0, my: 0, jx: 0, jz: 0 };

const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;   /* la mitad de lecturas por píxel que PCFSoft; la suavidad la da shadow.radius */ renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const scene = G.scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000); scene.fog = new THREE.FogExp2(0x020303, 0.045); scene.add(new THREE.AmbientLight(0x8090a8, 0.035));
const camera = G.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.06, 300); scene.add(camera);
G.moonEnd = moonEnd; G.renderer = renderer; G.audio = new AudioSys(); G.post = makePost(renderer, scene, camera);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); G.post.resize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

// ---------- UI helpers ----------
G.toast = (t) => { const d = document.createElement('div'); d.textContent = t; $('toast').appendChild(d); later(() => d.remove(), 4600); };
G.setObjective = (t) => { if (G.objective === t) return; G.objective = t; $('obj').innerHTML = `<small>OBJETIVO</small>${t}`; $('obj').style.opacity = 1; };
G.lock = () => { if (!G.touch && !G.pad.active && G.state === 'play' && !G.inv.isOpen) $('c').requestPointerLock?.()?.catch?.(() => { }); };
G.flash = () => { G.player.pt.intensity = 30; };
// explosión de dinamita: mata lo que haya a 6 m, te hiere si estás cerca y lo oye toda la cueva
const boomL = new THREE.PointLight(0xffb060, 0, 45, 1.3); boomL.position.set(0, -60, 0); scene.add(boomL); let boomT = 0; G.fxLight = boomL;   /* la usa también la sirena del sheriff (G.fxBusy): así no hay que añadir luces */
G.explode = (pos) => { const P = G.player, A = G.audio; A.play('crack', { pos }); A.play('shotgun', { pos, vol: 1.6 }); A.play('rumble'); boomL.position.set(pos.x, pos.y + 0.9, pos.z); boomT = 0.6;
  for (const e of [...G.enemies.list]) if ((e.stalk ? G.enemies.center(e).distanceTo(pos) : Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z)) < 6) G.enemies.damage(e, 500, { shot: true, push: 2, by: 'bomba' });
  const dp = Math.hypot(P.pos.x - pos.x, P.pos.z - pos.z); if (dp < 6) P.hurt(85 * (1 - dp / 6)); P.shake = Math.max(P.shake, clamp(1.4 - dp / 14, 0, 1)); G.noise(pos, 140, true); };
let heardT = 0; G.onHeard = () => { G.flags.heard=true; heardT = 2.2; };
G.onBite = () => { if (G.player.bites === 3) later(() => { G.audio.play('cough'); G.bark('(tos) …¿Por qué brilla lo que acabo de toser?'); }, 4000); };
G.noise = (pos, r, byPlayer) => { if(G.moon)return; if (byPlayer) G.player.noise = Math.max(G.player.noise, r); if (G.state === 'play') { G.enemies.hear(pos, r, byPlayer); if (byPlayer && r >= 20 && (G.flags.vlog_camp || G.test) && !G.selfie) G.enemies.summon(pos, r); } };

// ---------- notas ----------
// cada autor escribe con su letra: fuente, tinta, tamaño y pulso distintos
const SCRIPT = '"Segoe Script","Bradley Hand",cursive', PRINT = '"Segoe Print","Ink Free",cursive', INK = '"Ink Free","Bradley Hand ITC",cursive', LUCIDA = '"Lucida Handwriting","Segoe Script",cursive', TYPE = '"Courier New",Courier,monospace';
const HANDS = {
  luna_ruth:{f:'Georgia,serif',c:'#251a16',z:19,r:-.6,lh:1.42},
  luna_cordel:{f:PRINT,c:'#142233',z:18,r:.4,lh:1.35},
  luna_prueba:{f:TYPE,c:'#302027',z:17,r:0,lh:1.4},
  diario: { f: PRINT, c: '#1a2a5a', z: 20, r: -1.2 }, equipo: { f: INK, c: '#222', z: 19, ls: '-0.03em', lh: 1.3, r: 0.8 }, ranger: { f: TYPE, c: '#1a1a1a', z: 17, lh: 1.5, r: 0.4 },
  nido: { f: '"Mistral","Bradley Hand ITC","Ink Free",cursive', c: '#3a1a14', z: 26, lh: 1.25, r: -2.4 }, ids: { f: '"MV Boli","Ink Free",cursive', c: '#2a2a2a', z: 20, r: 1.5 },
  electricista: { f: '"Kristen ITC","Segoe Print",cursive', c: '#14306a', z: 18, r: -0.6 }, buzon: { f: LUCIDA, c: '#1c1a2a', z: 17, lh: 1.7, r: 0.9 }, familia: { f: 'Gabriola,Georgia,serif', c: '#2a2218', z: 26, r: 0 },
  compra: { f: '"Bradley Hand ITC","Segoe Script",cursive', c: '#30203a', z: 23, r: -1.6 }, martha: { f: '"Bradley Hand ITC","Segoe Script",cursive', c: '#30203a', z: 22, r: 1.1 },
  dibujo: { f: '"Comic Sans MS","Ink Free",cursive', c: '#b01818', z: 26, tt: 'uppercase', ls: '0.05em', r: -3 },
  lab1: { f: SCRIPT, c: '#0e2a22', z: 18, ls: '-0.02em', r: 0.5 }, lab2: { f: SCRIPT, c: '#0e2a22', z: 23, lh: 1.3, r: -2.8 }, labfoto: { f: TYPE, c: '#1a1a1a', z: 16, r: 0.6 },
  mina: { f: '"Viner Hand ITC","Lucida Handwriting",cursive', c: '#3a2a16', z: 19, r: -0.9 }, final: { f: '"Tempus Sans ITC","Trebuchet MS",sans-serif', c: '#2a1c10', z: 21, tt: 'uppercase', ls: '0.14em', lh: 1.7, r: 0 },
};
let reading = null;
G.read = (id) => { const n = getNote(id, G.variant); if (!n) return; reading = id; $('reader').classList.toggle('archive',id.startsWith('luna_')); G.state = 'read'; document.exitPointerLock?.(); G.audio.play('paper'); if (!G.notesRead.includes(id)) G.notesRead.push(id);
  $('photo').classList.toggle('hide', !n.photo); if (n.photo) $('photo').src = photoCanvas(n.photo).toDataURL('image/jpeg', 0.85);
  $('paper').classList.toggle('hide', !n.hand); { const h = HANDS[id] || { f: SCRIPT, c: '#1c1a2a', z: 21, r: -1.2 }, st = $('paper').style; st.fontFamily = h.f; st.color = h.c; st.fontSize = h.z + 'px'; st.lineHeight = h.lh || 1.55; st.letterSpacing = h.ls || 'normal'; st.textTransform = h.tt || 'none'; st.transform = `rotate(${h.r}deg)`; }
  $('paper').innerHTML = `<h3 style="text-transform:none;letter-spacing:normal">${n.title}</h3>` + (n.hand || ''); $('rsub').textContent = n.photo ? n.text : (n.hand || ''); $('rsub').style.fontStyle = n.photo ? 'italic' : 'normal'; $('reader').classList.remove('hide'); $('paper').scrollTop=$('rsub').scrollTop=0;
  const more=id.startsWith('luna_') && $('paper').scrollHeight>$('paper').clientHeight;
  $('rhint').textContent=(more?(G.touch?'DESLIZA PARA LEER · ':'RUEDA PARA LEER · '):'')+(G.touch?'TOCA PARA CERRAR':'[E] / [ESPACIO] CERRAR'); };
function closeRead() { $('reader').classList.add('hide'); const id = reading; reading = null; G.state = 'play'; G.lock(); onRead(id); }
function foundKey() {
  const f=G.flags;
  G.setObjective(knowsHouse(f)?'Vuelve a la casa y abre la puerta':f.knowKey?'Encuentra la casa del forestal':'Averigua qué abre la llave');
  if(f.knowKey) {
    G.bark(knowsHouse(f) ? (f.triedDoor ? '¡La casa! La cerró él. Por eso no abría. «Detrás de los libros.» Vale. Me llevo la llave.' : 'La casa que he visto. Es de esa casa. «Detrás de los libros.» Vale. Me llevo la llave.') : '¿Una casa? ¿Aquí abajo? Este hombre deliraba… o no. Me llevo la llave, por si acaso.');
  } else G.bark(knowsHouse(f)?'Una llave. Apuesto lo que sea a que es de la casa.':'Una llave. ¿Qué puerta va a haber aquí abajo?');
}
function onRead(id) {
  const f = G.flags;
  if(G.moon)return; checkProof(); // releer el archivo de la mina no cambia el objetivo de la sima
  if (id === 'diario') G.queueVlog('camp', 0.8);
  if (id === 'ranger' && !f.knowKey) {
    f.knowKey=f.knowShelf=true;
    if(!G.inv.has('llave')) G.setObjective('Recoge la llave junto al forestal');
    else if(!f.zone_z_living && !G.world.secret.open) foundKey();
    G.queueVlog('water', 5);
  }
  if (id==='electricista' && f.zone_z_end && !f.fuse && !G.inv.has('fusible'))
    G.setObjective('Busca el fusible al fondo de la última sala de las Profundidades');
  if (id === 'martha' && !G.world.secret.open) { f.knowShelf = true; G.bark('La estantería del dormitorio se mueve. Detrás hay algo.'); G.setObjective('Mueve la estantería del dormitorio'); }
  if (id === 'lab1' && !f.readLab) { f.readLab = true; G.audio.play('tension'); if(!G.inv.has('cizalla') && !f.gate) G.setObjective('Coge la cizalla y abre la verja de la mina, al este de la casa'); G.queueVlog('lab', 1.5); }
}

// ---------- interacción ----------
function label(it) {
  if (it.kind === 'moon' || (it.label && (it.kind==='note'||it.id==='luna_hacha'))) return it.label;
  if (it.kind === 'descent') return G.touch?'Mantén USAR 2 s · Descender sin retorno':'Mantén 2 s · Descender sin retorno';
  switch (it.kind) {
    case 'trap': return it.end < 0 ? 'Recoger la trampa' : 'Mover este extremo';
    case 'pickup': return `Coger ${ITEMS[it.item].n}${it.n > 1 ? ' ×' + it.n : ''}`;
    case 'note': return 'Examinar';
    case 'door': return it.door.locked ? 'Puerta (cerrada con llave)' : it.door.open ? 'Cerrar puerta' : 'Abrir puerta';
    case 'lamp': return it.lamp.lit ? 'Apagar lámpara' : 'Encender lámpara de aceite';
    case 'tv': return G.world.tv.on ? 'Apagar televisor' : 'Encender televisor';
    case 'secret': return G.flags.knowShelf ? 'Mover la estantería' : 'Estantería';
    case 'gate': return 'Verja encadenada';
    case 'fusebox': return 'Caja de fusibles';
    case 'liftDoor': return it.door.open ? 'Cerrar puertas del montacargas' : 'Abrir puertas del montacargas';
    case 'elevator': return G.world.lift.door.open ? 'Cerrar puertas desde el panel' : 'Subir en el montacargas';
  }
}
// extremo de trampa que llevas en la mano: sigue al jugador hasta que lo clavas con E
function carryEnd() { const c = G.carry; if (!c) return; const P = G.player, e = c.end ? c.t.b : c.t.a; if (c.t.dead) { G.carry = null; return; } e.x = P.pos.x - Math.sin(P.yaw) * 1.1; e.z = P.pos.z - Math.cos(P.yaw) * 1.1; c.t.cool = 1; c.t.layout(); }
function fixEnd() { const c = G.carry, W = G.world, e = c.end ? c.t.b : c.t.a, o = c.end ? c.t.a : c.t.b, len = Math.hypot(e.x - o.x, e.z - o.z);
  if (W.dist(e.x, e.z) < 0.3 || W.blocked(e.x, e.z, 0.05)) return G.toast('Aquí no se puede clavar');
  if (len > 7) return G.toast('La cuerda no da para tanto (7 m)'); if (len < 0.6) return G.toast('Demasiado cerca del otro extremo');
  for (const i of c.t.inters) i.on = true; G.carry = null; G.audio.play('pickup'); G.player.emit(4); G.toast('Extremo clavado'); }
function interact(it) {
  if (!it || !it.on || G.twist?.locked) return;
  if (it.kind === 'moon') return G.moon.interact(it);
  if (it.kind === 'descent') return;
  const W = G.world, A = G.audio, P = G.player, inv = G.inv;
  switch (it.kind) {
    case 'trap': { const t = it.trap; if (it.end < 0) { const id='trampa_'+t.type; t.dead = true; t.off(); scene.remove(t.obj); G.traps = G.traps.filter(q => q !== t); inv.add(id, 1); A.play('pickup'); P.emit(2.5); G.toast('+ ' + ITEMS[id].n); } else { G.carry = { t, end: it.end }; for (const i of t.inters) i.on = false; A.play('pickup'); G.toast('Llévalo adonde quieras y pulsa '+(G.pad.active?'✕':'E')+' para clavarlo'); } break; }
    case 'pickup':
      if(it.id==='luna_hacha'){
        if(!inv.has('hacha'))inv.add('hacha',1);
        G.buildEnd();P.weapon='hacha';P.nv=false;it.on=false;G.taken.add(it.id);it.obj.removeFromParent();
        A.play('clack');G.toast('Hacha de Harlan · En el mango: «Lavadero, caja 06».');break;
      }
      if (it.id === 'p_pistola') { it.on = false; G.taken.add(it.id); if (it.obj) scene.remove(it.obj); A.play('clack', { pos: it.pos }); P.emit(4); G.toast('Revólver oxidado: no sirve'); G.bark('Oxidado y roto. Esto no dispara ni de broma.'); break; }   /* el del agente muerto: lo coge y lo tira */
      if (it.id === 'p_sh_linterna') { it.on = false; G.taken.add(it.id); it.obj?.removeFromParent(); A.play('pickup'); P.emit(2.5); P.batt = 100; inv.add('pilas', 2); G.flags.shLight = true; G.toast('+ Linterna del sheriff (pilas nuevas ×2)'); break; }
      inv.add(it.item, it.n); it.on = false; G.taken.add(it.id); it.obj?.removeFromParent(); A.play('pickup'); P.emit(2.5); G.toast(`+ ${ITEMS[it.item].n}${it.n > 1 ? ' ×' + it.n : ''}`);
      if (it.item === 'trampa_flash') { G.toast(G.pad.active?'Trampa de destello · L3 para elegir · □ para girar':G.touch?'Trampa de destello · Colócala desde la mochila':'Trampa de destello · T para colocar · R para girar'); }
      if (it.item === 'hacha') { P.weapon = 'hacha'; G.toast(G.pad.active?'L1/R1 cambiar · R2 golpear':'[1] empuñar / guardar · CLIC golpear'); }
      if (it.item === 'cizalla') {
        if(!G.flags.sms) G.setObjective('Sal del laboratorio y busca cobertura junto a la ventana de la casa');
        else if(G.flags.sheriff) G.setObjective('Abre la verja de la mina, al este de la casa');
        specimenBreak();
      }
      if (it.item === 'fusible') {
        G.noise(P.pos, 26, true); A.play('locked'); G.bark('Lo tengo. …Eso ha sonado demasiado.');
        if(G.flags.zone_z_end || G.flags.readLab || G.notesRead.includes('electricista'))
          G.setObjective('Lleva el fusible al montacargas de la mina');
        else G.toast('Fusible principal · Conserva esta pieza');
      }
      if (it.item === 'llave') foundKey(); if (it.item === 'piedra' && !G.flags.tRock) { G.flags.tRock = true; G.toast(G.pad.active?'L1/R1 elegir piedra · R2 lanzar: van al ruido':'[4] empuñar piedra · CLIC lanzar: van al ruido'); } break;
    case 'note': if (!it.keep) { it.on = false; G.taken.add(it.id); if (it.obj) scene.remove(it.obj); } G.read(it.note); break;
    case 'door': { const d = it.door; if (d.locked) { if (inv.has('llave')) { d.locked = false; A.play('locked', { pos: d.pos }); G.toast('Has usado la llave'); } else { A.play('locked', { pos: d.pos }); P.emit(8); G.flags.triedDoor = true; G.bark(G.flags.knowKey ? 'Cerrada. Claro. La cerró el forestal… y la llave se quedó con él.' : 'Cerrada. Alguien tuvo que llevarse la llave.'); G.setObjective(G.flags.knowKey ? 'La llave de la casa la tenía el agente forestal. Vuelve a por ella.' : 'La casa está cerrada con llave. Busca quién se la llevó.'); return; } }
      d.set(!d.open); A.play(d.open ? 'door' : 'shut', { pos: d.pos }); G.noise(d.pos, 9, true); if (d.id === 'd_front' && d.open && !G.flags.clock) clockEvent(); break; }
    case 'lamp': if (!it.lamp.lit && !inv.has('mechero') && false) return; it.lamp.set(!it.lamp.lit); A.play('lighter'); P.emit(2.5); break;
    case 'tv': W.tv.on = !W.tv.on; W.tv.src.on = W.tv.on; W.tv.screen.visible = W.tv.on; A.play('flick'); if (W.tv.on) { W.tv.stop = A.loop('static', W.tv.pos, 0.35); G.bark('Si esto suena, vendrán aquí. Y no a por mí.'); } else W.tv.stop?.(); break;
    case 'secret': if (W.secret.open) return; if (!G.flags.knowShelf) { A.play('locked', { pos: it.pos }); P.emit(3); G.bark('Libros viejos y polvo. Pesa una barbaridad; no pienso moverla sin un motivo.'); return; } W.secret.open = true; W.setCol(W.secret.col, false); it.on = false; A.play('shelf', { pos: it.pos }); A.play('rumble', { pos: it.pos, vol: 0.4 }); G.noise(it.pos, 12, true); G.bark('Detrás de los libros…'); G.enemies.spawn('specimen', W.cell.spawn.x, W.cell.spawn.z, { sleep: true, rot: 3 }); break;
    case 'gate': if (!inv.has('cizalla')) { A.play('locked', { pos: it.pos }); P.emit(8); G.bark('Una cadena gruesa. Necesito algo para cortarla.'); if (!G.flags.readLab) G.setObjective('La verja de la mina está encadenada. La casa esconde algo.'); return; }
      // No dejar que el jugador se salte el rescate sin saberlo.
      if(!G.flags.sheriff && !G.flags.declinedHelp) {
        const sms=G.flags.sms;
        G.choice(sms?'El 411 te ha citado donde caíste. ¿Renuncias al rescate?':'La casa tenía una ventana. ¿Intentas pedir ayuda antes de entrar en la mina?',[
          {label:sms?'VOLVER A LA SIMA':'BUSCAR COBERTURA',fn:()=>{
            G.setObjective(sms?'Vuelve al agujero por donde caíste: allí te recogen':'Busca cobertura en la casa, junto a la ventana');
            G.lock();
          }},
          {label:'SEGUIR SOLO',fn:()=>{G.flags.declinedHelp=true; interact(it); G.lock();}}
        ]); return;
      }
      openGate(); A.play('trap', { pos: it.pos }); A.play('door', { pos: it.pos }); G.noise(it.pos, 16, true); G.setObjective('Atraviesa la mina hasta el montacargas'); break;
    case 'fusebox': if (G.flags.fuse) return; if (!inv.has('fusible')) { A.play('dry'); G.bark('Falta el fusible principal.'); G.setObjective(G.notesRead.includes('electricista')?'Busca el fusible al fondo de la última sala de las Profundidades':'Falta el fusible. Busca el parte del electricista al otro lado del nido'); return; } inv.take('fusible'); setFuse(); G.queueVlog('mine',1.2); A.play('flick'); A.play('elevator', { pos: it.pos, vol: 0.4 }); G.noise(it.pos, 18, true); G.setObjective('Sube al montacargas'); break;
    case 'liftDoor': {
      const {door,threshold}=W.lift;
      if(door.open && threshold(P.pos))return G.toast('Despeja el umbral para cerrar');
      door.set(!door.open);
      A.play(door.open?'door':'shut',{pos:door.pos});G.noise(door.pos,9,true);
      if(G.flags.fuse)G.setObjective(door.open?'Entra en la jaula y cierra las puertas':
        W.lift.inside(P.pos.x,P.pos.z)?'Usa el panel interior del montacargas':'Abre las puertas y entra en el montacargas');
      break;
    }
    case 'elevator': if (!it.accessible(P.pos)) return;
      if (W.lift.door.open) return interact(W.inter.find(i=>i.kind==='liftDoor'));
      if (W.lift.door.t>0) return G.toast('Espera al cierre de las puertas');
      if (!G.flags.fuse) { G.bark('No tiene corriente. La caja de fusibles está ahí al lado.'); return; }
      G.choice(P.bites>=3?'El pañuelo brilla. Hale avisó: si ya toses, subir propagará la infección.':G.flags.sheriff?'La sima está sellada. Solo queda el pozo.':'La sima de la caída sigue abierta. Volar el pozo no cerrará esa entrada.', [{ label: 'SUBIR Y PUBLICARLO TODO', fn: () => G.escape('publicar') }, ...(inv.has('dinamita') ? [{ label: 'SUBIR Y VOLAR EL POZO', fn: () => G.escape('sellar') }] : []), { label: 'TODAVÍA NO' }]); break;
  }
}
function openGate() { const W = G.world; G.flags.gate = true; W.setCol(W.gateCol, false); W.gate.rotation.y += 1.35; W.gate.position.z -= 2.6; W.gate.position.x += 1.2; W.inter.find(i => i.id === 'gate').on = false; }
function setFuse() { G.flags.fuse = true; G.world.lift.button.material.color.setHex(0x67e88b); G.world.fuseLight.material.color.setRGB(0.2, 3, 0.4); }
function breakCell() { const W = G.world; delete G.flags.cellPending; G.flags.cell = true; W.cell.cols.forEach(c => W.setCol(c, false)); W.cell.bars.rotation.x = 0.0; W.cell.bars.visible = false; }
function specimenBreak(ms = 1400) { const W = G.world, e = G.enemies.list.find(e => e.id === 'specimen'); if (G.flags.cell || G.flags.cellPending) return; G.flags.cellPending=true; later(() => { if (G.state === 'ending' || G.flags.cell) return; breakCell(); G.audio.play('bang', { pos: W.cell.spawn }); G.audio.play('trap', { pos: W.cell.spawn }); G.audio.play('sting', { vol: 0.7 }); G.player.shake = 0.8; if (e && e.state !== 'dead') { e.C.g.position.y = W.floorY(e.pos.x, e.pos.z); G.enemies.hunt(e, G.player.pos); } G.bark('¡La celda!'); }, ms); }
G.specimenBreak = specimenBreak;
function clockEvent() { G.flags.clock = true; const W = G.world; let n = 0; const ring = () => { if (n++ >= 4 || G.state === 'ending') return; G.audio.play('chime', { pos: W.clockPos, vol: 1 }); G.noise(W.clockPos, 34, false); later(ring, 1700); }; later(ring, 900); later(() => G.bark('¡El reloj! Calla, calla, calla… Cierra la puerta. Cierra la puerta.'), 2400); if(!G.world.secret.open) G.setObjective('Registra la casa. No hagas ruido.'); }

// ---------- zonas / eventos ----------
function onZone(id) {
  const A = G.audio, W = G.world, N = W.N, P = G.player, f = G.flags;
  switch (id) {
    case 'z_first': G.bark('Madre mía, cómo suena todo. La campanita, los cazos…'); G.toast(G.pad.active ? 'Tu equipo te delata. Abre la mochila [△] y silencia lo que puedas.' : G.touch ? 'Toca MOCHILA y silencia tu equipo.' : 'Tu equipo te delata. Abre la mochila [TAB] y silencia lo que puedas.'); break;
    case 'z_camp': G.bark('Un campamento. Aquí ha habido gente.'); G.setObjective('Registra el campamento abandonado'); break;
    case 'z_fork': spawnFirst(); A.play('farclick', { pos: N.G, vol: 1 }); G.bark('Chasquidos. Como… como un sónar.'); if(!f.knowKey && !f.sms) G.setObjective('Encuentra una salida'); break;
    case 'z_water': G.bark('Agua. Esto va a sonar una barbaridad.'); break;
    case 'z_nest': A.play('tension'); if(sleepers(G)) G.queueVlog('nest', 2); break;
    case 'z_g': G.queueVlog('rock', 2.5); break; // id de guardado del vídeo de los chasquidos
    case 'z_house': A.play('tension'); A.play('moan', { vol: 0.8 }); { const k = G.inv.has('llave'); G.bark(k ? (f.knowKey ? 'No. No puede ser. Es verdad. La casa del informe… existe. Y yo tengo la llave.' : 'No. No puede ser. ¿Una casa? La llave… la llave tiene que ser de ahí.') : f.knowKey ? 'No. No puede ser. La casa del forestal. Existe. Y me he dejado la llave atrás.' : 'No. No puede ser. Eso es… ¿una casa?'); G.setObjective(k ? 'Abre la casa con la llave' : 'Entra en la casa'); } break;
    case 'z_living': G.queueVlog('house', 3); break;
    case 'z_lab': A.play('tension'); G.bark('Un laboratorio. Detrás de la pared, todo este tiempo.'); break;
    case 'z_deep': A.play('tension'); G.bark('Esto baja. Y no sale en ningún mapa.'); break;
    case 'z_deep2': A.play('moan', { vol: 0.8 }); G.bark('Madre mía. Aquí cabe una catedral. Y cuelgan… no mires arriba.'); break;
    case 'z_deep3': A.play('tension'); if(f.zone_z_nest) G.bark('Otro nido. ¿Cuántos hay aquí abajo?'); break;
    case 'z_mine': G.bark('Una mina. Raíles. Esto tiene que subir a alguna parte.'); break;
    case 'z_end': G.setObjective(f.fuse ? 'Sube al montacargas' : 'Pon en marcha el montacargas'); if(f.fuse) G.queueVlog('mine', 1.2); break;
  }
}
const R = (...names) => names.map(n => G.world.N[n]);
function spawnFirst() { if (G.flags.first) return; G.flags.first = true; G.enemies.spawn('e1', G.world.N.G.x, G.world.N.G.z, { mode: 'circle', r: 3.4 }); }
// criaturas de las Profundidades: se ponen cuando la zona termina de cargarse por detrás
function spawnDeep() {
  const E = G.enemies, W = G.world, N = W.N; if (E.list.some(e => e.id === 'd1')) return;
  const at = (n, a0, r0 = 2) => { for (let r = r0; r < 9; r += 0.7) for (let k = 0; k < 10; k++) { const a = a0 + k * 0.63, x = n.x + Math.cos(a) * r, z = n.z + Math.sin(a) * r; if (W.navOk(x, z) && W.dist(x, z) > 1.4) return [x, z]; } return [n.x, n.z]; };
  const put = (id, n, a, o, r) => { const [x, z] = at(n, a, r); return E.spawn(id, x, z, o); };
  put('d1', N.S2, 1.2, { mode: 'circle', r: 4 }, 3); put('d2', N.S3, 3.5, { mode: 'still' }); put('d3', N.S4, 0.3, { mode: 'circle', r: 6 }, 5); put('d4', N.S4, 3.4, { mode: 'still' }, 6);
  put('d5', N.S6, 0.6, { sleep: true, rot: 1 }); put('d6', N.S6, 2.7, { sleep: true, rot: 4 }); put('d7', N.S6, 4.8, { sleep: true, rot: 2.4 }, 3); put('d8', N.S7, 2, { mode: 'circle', r: 3 });
  const spot = (n, a0) => { for (let r = 1.5; r < 7; r += 0.75) for (let k = 0; k < 10; k++) { const a = a0 + k * 0.63, x = n.x + Math.cos(a) * r, z = n.z + Math.sin(a) * r; if (!W.navOk(x, z)) continue; const h = W.ceilY(x, z) - W.floorY(x, z); if (h > 2.6 && h < 5.5 && W.dist(x, z) > 1.2) return [x, z]; } return null; };
  [['d9', N.S1, 1], ['d10', N.S5, 2], ['d11', N.S8, 4]].forEach(([id, n, a]) => { const p = spot(n, a); if (p) E.spawn(id, p[0], p[1], { hide: 'techo' }); });
  if ((G.flags.diff | 0) >= 2) { put('d20', N.S3, 0.5, { mode: 'circle', r: 3 }, 3); put('d21', N.S5, 4, { mode: 'still' }); put('d22', N.S7, 5, { mode: 'still' }, 3); }
  /* los Primeros (infectados de 1831): dos en lo más hondo */
  put('d30', N.S4, 5.2, { old: true, mode: 'circle', r: 4 }, 4); put('d31', N.S8, 1, { old: true, mode: 'still' }, 3);
  for (const e of E.list) if (/^d\d/.test(e.id) && (G.deadIds || []).includes(e.id)) E.kill(e);
  for (const it of W.inter) if (it.on && (G.taken.has(it.id) || (G.flags.noArms && it.kind === 'pickup' && ['balas', 'cartuchos'].includes(it.item)))) { it.on = false; if (it.obj) scene.remove(it.obj); }
}
function spawnAll(diff = 0) {
  G.gore.clear(); G.flags.gore = G.flags.gore || 0; G.player.bloody();
  const E = G.enemies, N = G.world.N, H = G.world.HOUSE;
  E.spawn('e2', N.E.x + 3, N.E.z - 4, { mode: 'still' });
  E.spawn('e3', N.F.x - 5, N.F.z - 5.5, { sleep: true, rot: 0.8 }); E.spawn('e4', N.F.x - 7.3, N.F.z + 1, { sleep: true, rot: 1.6 }); E.spawn('e5', N.F.x - 2, N.F.z + 7.3, { sleep: true, rot: 3 }); E.spawn('e5b', N.F2.x + 2.6, N.F2.z - 2.4, { sleep: true, rot: -2 });
  E.spawn('e6', H.x0 + 10, H.z1 + 7, { mode: 'circle', r: 4 });
  E.spawn('e7', N.EH.x, N.EH.z, { mode: 'still' });
  E.spawn('e8', N.K.x - 3, N.K.z - 2, { mode: 'circle', r: 3 });
  { const p = [[4, 2], [-4, 2], [3, -4], [-3, -4], [0, 5]].map(([a, b]) => [N.I.x + a, N.I.z + b]).find(([x, z]) => G.world.navOk(x, z)) || [N.I.x, N.I.z]; E.spawn('v1', p[0], p[1], { old: true, mode: 'circle', r: 3 }); }   /* uno de 1831 en la cueva de arriba */
  // escondidos: busca cerca de cada sitio un punto con techo a mano (para colgarse) o pegado a la pared (para agazaparse)
  const W = G.world, spot = (n, techo, a0) => { for (let r = 1.5; r < 7; r += 0.75) for (let k = 0; k < 10; k++) { const a = a0 + k * 0.63, x = n.x + Math.cos(a) * r, z = n.z + Math.sin(a) * r; if (!W.navOk(x, z) || W.inHouse(x, z)) continue; const h = W.ceilY(x, z) - W.floorY(x, z), d = W.dist(x, z); if (techo ? h > 2.6 && h < 5.5 && d > 1.2 : d > 0.85 && d < 1.5) return [x, z]; } return null; };
  // difícil y muy difícil: más criaturas repartidas por la cueva
  if (diff >= 2) { const at = (n, a0, r0 = 2.5) => { for (let r = r0; r < 9; r += 0.7) for (let k = 0; k < 10; k++) { const a = a0 + k * 0.63, x = n.x + Math.cos(a) * r, z = n.z + Math.sin(a) * r; if (W.navOk(x, z) && !W.inHouse(x, z) && W.dist(x, z) > 1.4) return [x, z]; } return [n.x, n.z]; };
    [['x1', N.E, 4, { mode: 'circle', r: 3 }], ['x2', N.H, 1, { mode: 'still' }], ['x3', N.J, 2.5, { mode: 'circle', r: 3 }], ['x4', N.I, 5, { mode: 'still' }], ['x5', N.E2, 3, { mode: 'circle', r: 3 }], ['x6', N.F, 1, { sleep: true, rot: 2 }]].forEach(([id, n, a, o]) => { const [x, z] = at(n, a); E.spawn(id, x, z, o); }); }
  if (W.deepReady) spawnDeep(); else W.onDeep = spawnDeep;
  [['h1', N.DE, 1, 0.5], ['h2', N.FH, 1, 2], ['h3', N.J, 1, 4], ['h4', N.H, 1, 3.3], ['h5', N.E2, 1, 1], ['h6', N.DF, 0, 0], ['h7', N.I, 0, 2.5], ['h9', N.F2, 0, 1.2]].forEach(([id, n, techo, a]) => { const p = spot(n, techo, a); if (p) E.spawn(id, p[0], p[1], { hide: techo ? 'techo' : 'suelo' }); });
}
function checkProof() {
  if(!G.flags.proved && proof(G.flags,G.notesRead)) {
    G.flags.proved=true; G.bark('Con esto no podrán decir que es un montaje.');
  }
}
G.afterVlog = (id) => { G.toast('Vlog guardado en el móvil'); if (id === 'sheriff') { for (const t of ['(respira fuerte) Uff…', 'Fuuah, me va a explotar el corazón. Pensaba que no lo contaba. Estoy puto alucinando, joder. Perdón, mamá, por las palabrotas.', 'Si salgo. Primero hay que salir, Dani.']) G.say(t, { whisper: true });   /* con G.say y no G.bark: son tres seguidas y ninguna puede perderse */ } if (id === 'camp' && !G.flags.first) { spawnFirst(); G.audio.play('farscreech', { pos: G.world.N.D }); G.setObjective('Encuentra una salida'); } checkProof(); };
// ---------- miedo de Dani: de 0 a 1. Nunca baja de un mínimo dentro de la cueva, sube de golpe con los sustos y con lo que ve, y tarda en bajar.
// Mueve el pulso, el temblor de la vista y lo que dice.
const SCARED = { caida: ['No, no, no, no. Esto no puede estar pasando.', 'Respira. Respira, Dani, respira… no puedo respirar.', 'Me tiemblan las manos. No me paran de temblar las manos.', 'Quiero salir de aquí. Por favor. Quiero salir de aquí.'],
  colgado: ['¡Dios! ¡Dios, Dios, Dios! Hay… hay gente colgada. Hay gente colgada del techo.', 'No mires. No mires arriba. No mires, no mires.', 'Otro. Hay otro. Los cuelgan… los cuelgan como en una despensa.', 'Lleva mochila. Era… era un senderista. Como yo. Era como yo.', 'Voy a vomitar. Ay, madre. Voy a vomitar.', 'Así voy a acabar yo. Así voy a acabar.'],
  golpe: ['¡Perdón! Perdón, perdón, perdón…', '¿Qué estoy haciendo? ¿Qué coño estoy haciendo?', 'Se mueve. Ay, que se mueve. No, es… es por el golpe. Es por el golpe.', 'Lo siento. Lo siento mucho, tío.'] };
G.fear = 0; let scareCd = 0, calmT = 6, calmN = 0; let sightTimer = 0;
G.scare = (k, kind, force) => { G.fear = Math.max(G.fear, k); if (!kind || (scareCd > 0 && !force) || G.selfie || G.enemies.hunting) return; const L = SCARED[kind], key = 'sc_' + kind, i = (G.flags[key] || 0); G.flags[key] = i + 1; scareCd = 9; if (kind === 'colgado') G.say(L[i % L.length], { whisper: true }); else G.bark(L[i % L.length]); };
/* al matar una criatura Dani flipa: frase según cómo la ha matado, un momento después y cuando ya nadie le persigue */
const KILLED = {
  hacha: ['La… la he matado. Yo. Con un hacha. Madre mía, la he matado.', 'No se mueve. ¿Está muerta? Dime que está muerta. Vale. Está muerta.', 'Tengo su sangre en las manos. Está caliente. Qué asco, qué asco, qué asco.', 'Se pueden matar. Sangran y se mueren, como todo. Vale. Vale, vale, vale.', 'Otra. He matado a otra a hachazos. ¿En qué me estoy convirtiendo aquí abajo?', 'No puedo dejar de mirarla. Hace un segundo quería comerme y ahora… nada.'],
  trampa: ['¡Ha funcionado! Joder, ha funcionado. La trampa se la ha cargado.', 'Ni se ha enterado. Ha pasado por encima y… ya está. Madre mía.', 'Yo no la he tocado. Ha sido la trampa. Bueno… la trampa la puse yo. La he matado yo.', 'Funciona. Las estacas funcionan. Necesito más. Necesito muchas más.'],
  bomba: ['¡La ha reventado! Hay… hay trozos por todas partes. Voy a vomitar.', 'Me pitan los oídos. ¿La he matado? La he matado. Y lo ha oído la cueva entera.', 'Dinamita. He matado a un bicho de esos con dinamita. Esto no se lo cree nadie.'],
  tiro: ['Le he dado. Le he dado y ha caído. No me lo creo. Ha caído.', 'Está muerta. De un tiro. Me tiembla tanto la mano que no sé ni cómo he acertado.', 'Una menos. Una menos… ¿Cuántas quedan? No. No quiero saberlo.', 'Nunca había disparado a nada vivo. Nunca. Y ahora mírame.'],
};
let killQ = null;
G.onKill = (by) => { G.fear = Math.max(G.fear, 0.9); if (!killQ) killQ = { by, t: 1.4, n: 0 }; killQ.n++; };
function killTick(dt) { if (!killQ) return; killQ.t -= dt; if (killQ.t > 0 || G.selfie || G.enemies.hunting || !G.player.alive) { if (killQ.t < -40) killQ = null; return; }
  const L = KILLED[killQ.by] || KILLED.tiro, key = 'kl_' + killQ.by, i = G.flags[key] || 0, many = killQ.n > 1; G.flags[key] = i + 1; killQ = null; scareCd = 9;
  G.bark(many ? 'Más de una. Me he cargado a más de una de golpe. No… no me lo creo. Sigo vivo.' : L[i % L.length]); }
/* modo construcción: la trampa equipada se ve en verde (o rojo si no cabe) donde miras; clic la coloca */
const BUILD = { trampa_flash:'flash', trampa_estacas: 'estacas', trampa_latas: 'latas', trampa_dinamita: 'dinamita' };
G.buildEnd = () => { if (G.build) { G.scene.remove(G.build.g); G.build = null; } };
G.buildStart = (id) => { const same = G.build && G.build.id === id; G.buildEnd(); if (same || !G.inv.has(id)) return;
  const mat = new THREE.MeshBasicMaterial({ color: 0x40ff70, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }), g = new THREE.Group(), type = BUILD[id], add = (geo, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  if (type === 'estacas') { add(new THREE.PlaneGeometry(2.1, 1.5), 0, 0.03, 0).rotation.x = -Math.PI / 2; for (const [x, z] of G.inv.STAKES) add(new THREE.ConeGeometry(0.03, 0.55, 6), x, 0.25, z); }
  else { const h = type === 'dinamita' ? 0.3 : 0.5; add(new THREE.CylinderGeometry(0.025, 0.025, h, 6), -0.9, h / 2, 0); add(new THREE.CylinderGeometry(0.025, 0.025, h, 6), 0.9, h / 2, 0); add(new THREE.BoxGeometry(1.8, 0.015, 0.015), 0, h * 0.8, 0); add(new THREE.PlaneGeometry(1.8, 1.1), 0, 0.03, 0).rotation.x = -Math.PI / 2; add(new THREE.BoxGeometry(0.2, 0.14, 0.14), 0, type === 'dinamita' ? 0.08 : h * 0.8 - 0.14, 0); }
  G.scene.add(g); G.build = { id, type, g, mat, rot: 0, yaw: 0, ok: false, pos: new THREE.Vector3() }; G.player.weapon = null; G.toast(G.pad.active?'R2: colocar · L1/R1: girar · ○: guardar':G.touch?'ATACAR: colocar · PILAS: girar · PAUSA: guardar':'CLIC: colocar · R o rueda: girar · ESC o clic derecho: guardar'); };
G.buildCycle = () => { const ids = Object.keys(BUILD).filter((k) => G.inv.has(k)); if (!ids.length) { G.toast('No llevas trampas'); return; } const i = G.build ? ids.indexOf(G.build.id) : -1; if (i >= ids.length - 1) G.buildEnd(); else G.buildStart(ids[i + 1]); };
G.buildPlace = () => { const b = G.build; if (!b) return; if (!b.ok) { G.audio.play('locked', { vol: 0.4 }); G.toast('Aquí no cabe'); return; }
  const p = b.pos.clone(), rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw), wire = b.type !== 'estacas'; G.inv.take(b.id);
  G.inv.placeTrap(b.type, p, false, wire && new THREE.Vector3(p.x - rx * 0.9, 0, p.z - rz * 0.9), wire && new THREE.Vector3(p.x + rx * 0.9, 0, p.z + rz * 0.9), b.yaw); G.toast('Trampa colocada'); if (!G.inv.has(b.id)) G.buildEnd(); };
function buildTick() { const b = G.build; if (!b) return; const P = G.player, W = G.world; if (!G.inv.has(b.id) || !P.alive || G.selfie || P.weapon) { G.buildEnd(); return; }
  const d = P.dir(), hl = Math.hypot(d.x, d.z) || 1, dist = d.y < -0.05 ? clamp(P.eyeCur * hl / -d.y, 1.2, 4.5) : 4.5, x = P.pos.x + d.x / hl * dist, z = P.pos.z + d.z / hl * dist, rx = Math.cos(P.yaw + b.rot), rz = -Math.sin(P.yaw + b.rot);
  b.yaw = P.yaw + b.rot; b.pos.set(x, W.floorY(x, z), z);
  b.ok = W.navOk(x, z) && !W.blocked(x, z, 0.25) && W.navLine(P.pos.x, P.pos.z, x, z) && !W.blocked(x - rx * 0.9, z - rz * 0.9, 0.1) && !W.blocked(x + rx * 0.9, z + rz * 0.9, 0.1) && !G.traps.some((t) => !t.dead && Math.hypot(t.pos.x - x, t.pos.z - z) < 0.9);
  b.g.position.copy(b.pos); b.g.rotation.y = b.yaw; b.mat.color.setHex(b.ok ? 0x40ff70 : 0xff4030); }
function fearTick(dt) { killTick(dt); buildTick(); const P = G.player, W = G.world; scareCd -= dt; const floor = G.enemies.hunting ? 0.85 : 0.3; G.fear = Math.max(floor, G.fear - dt * 0.035);
  // recién caído: no para de hablar solo, aterrado
  if (!G.test && calmN < SCARED.caida.length) { calmT -= dt; if (calmT <= 0 && !G.selfie && !G.enemies.hunting) { calmT = 16 + calmN * 9; calmN++; G.scare(0.9, 'caida'); } }
  sightTimer -= dt;
  if (sightTimer > 0 || G.selfie || G.enemies.hunting || G.post.u.uFade.value > 0.15) return;
  sightTimer = 0.12;
  for (const b of W.bodies || []) {
    if (!b.u || Math.hypot(b.x - P.pos.x, b.z - P.pos.z) > 18) continue;
    const key = 'seen_' + b.x.toFixed(2) + '_' + b.z.toFixed(2);
    if (G.flags[key] || !inSight(b.u.mesh, P, W)) continue;
    G.flags[key] = true;
    G.audio.play('sting', { vol: 0.55 }); P.shake = Math.max(P.shake, 0.5);
    G.scare(1, 'colgado', true);
    sightTimer = 5; break;
  }
}

// La cuerda, los pies o pasar por debajo a oscuras no cuentan. Proyectar el
// cuerpo animado con la misma cámara que se dibuja, incluido el cabeceo.
const sightRay = new THREE.Raycaster();
function inSight(mesh, P, W) {
  camera.updateMatrixWorld(); mesh.updateWorldMatrix(true, false);
  const box = mesh.geometry.boundingBox, p = new THREE.Vector3(), eye = camera.position;
  for (const height of [0.35, 0.16, 0.55]) {
    box.getCenter(p); p.y = THREE.MathUtils.lerp(box.min.y, box.max.y, height);
    p.applyMatrix4(mesh.matrixWorld);
    const screen = p.clone().project(camera);
    if (Math.abs(screen.x) > 0.94 || Math.abs(screen.y) > 0.93 || Math.abs(screen.z) > 1) continue;
    const l = p.distanceTo(eye), dir = p.clone().sub(eye).normalize();
    const lit = (P.nv && l < 14) || (P.spot.intensity > 1 && l < 11 && dir.dot(camera.getWorldDirection(new THREE.Vector3())) > Math.cos(P.spot.angle)) ||
      (P.lighterOn && l < 5) || (P.torchOn && l < 10) ||
      (P.flares || []).some(f => f.m.position.distanceTo(p) < 8) || W.sources.some(s => s.on && l < 12 && s.pos.distanceTo(p) < 5);
    if (!lit) continue;
    // Primero la cueva; después sólo obstáculos sólidos en el tramo visible.
    let clear = true;
    for (let t = 0.2; t < l - 0.15; t += 0.2) {
      const x = eye.x + dir.x * t, y = eye.y + dir.y * t, z = eye.z + dir.z * t;
      if (W.dist(x, z) < 0 || W.ceilY(x, z) < y || W.floorY(x, z) > y) { clear = false; break; }
    }
    if (!clear) continue;
    sightRay.set(eye, dir); sightRay.near = 0.08; sightRay.far = l - 0.12;
    const hits = [];
    for (const root of scene.children) if (root !== camera) root.traverseVisible(o => {
      if (!hits.length && o.isMesh && o !== mesh && !o.material.transparent && o.material.depthWrite !== false)
        sightRay.intersectObject(o, false, hits);
    });
    if (!hits.length) return true;
  }
  return false;
}

let bagHint = false;
function guide(P, W) {
  if (P.flashOn) bagHint = false;
  let msg = '', action = '';
  if (!G.selfie && P.alive) {
    if (!P.crouch && W.lowPass(P.pos.x, P.pos.z, 2.6)) {
      action = 'crouch';
      msg = G.pad.active ? '[○] Agáchate para pasar' : G.touch ? 'Toca AGACHAR para pasar' : '[C] Agáchate para pasar';
    } else if (bagHint) {
      action = 'bag';
      msg = G.pad.active ? '[△] Busca la linterna en la mochila' : G.touch ? 'Toca MOCHILA y busca la linterna' : '[TAB] Busca la linterna en la mochila';
    }
  }
  const el = $('guide');
  if (el.textContent !== msg) { el.textContent = msg; el.dataset.action = action; }
}
// cola de selfies automáticos: Dani saca el móvil cuando no hay nada cazándole
G.vlogQ = []; G.queueVlog = (id, delay = 2) => { if (G.flags['vlog_' + id] || G.vlogQ.some(q => q.id === id)) return; G.vlogQ.push({ id, t: delay }); };
function pendingVlog() {
  return G.vlogQ.find(q=>canFilm(G,q.id));
}
function vlogTick(dt) {
  if(!G.vlogQ.length || G.selfie || !G.player.alive || G.player.phone<=3)return;
  // Una escena pendiente en otra sala no debe tapar a la actual.
  const q=pendingVlog(); if(!q)return;
  q.t=Math.max(0,q.t-dt);
  if(q.t || G.enemies.hunting || (G.enemies.nearest??99)<6 || G.flags.cellPending)return;
  G.vlogQ.splice(G.vlogQ.indexOf(q),1); G.vlog(q.id);
}

// ---------- tienda de campaña: guardar ----------
G.camp = async () => {
  const P = G.player, W = G.world; if (W.inWater(P.pos.x, P.pos.z)) return G.toast('No puedes montar la tienda en el agua');
  if (G.enemies.list.some(e => e.state !== 'dead' && e.state !== 'sleep' && e.pos.distanceTo(P.pos) < 16)) return G.toast('Hay algo demasiado cerca. Aquí no.');
  G.state = 'cut'; P.frozen = true; G.audio.play('zip'); await G.fade(1, 1.2); G.audio.play('zip'); await wait(1300); P.health = Math.min(100, P.health + 30); P.stamina = 1; const ok=save(); await G.fade(0, 1.5); P.frozen = false; G.state = 'play'; G.toast(ok===false?'No se pudo guardar la partida':G.test?'Descanso · prueba sin guardado':'Has descansado. Partida guardada.'); G.lock();
};
function save() {
  if (G.moon) { if(!G.test)G.stat('guardados'); return G.moon.save(); }
  const P = G.player, W = G.world; if (G.test) return; G.stat('guardados');
  const s = { v: 1, variant: G.variant, pos: [P.pos.x, P.pos.z], yaw: P.yaw, health: P.health, batt: P.batt, phone: P.phone, weapon: P.weapon, bites: P.bites, upg: P.upg, inv: G.inv.items, flags: G.flags, taken: [...G.taken], notes: G.notesRead, vlogs: G.vlogs, vlogQ:G.vlogQ, objective: G.objective,
    dead: G.enemies.list.filter(e => e.state === 'dead').map(e => e.id), doors: W.doors.filter(d => d.id).map(d => [d.id, d.open, d.locked]), lamps: W.lamps.filter(l => l.lit).map(l => l.id), secret: W.secret.open, traps: G.traps.map(t => [t.type, t.pos.x, t.pos.y, t.pos.z, ...(t.a ? [t.a.x, t.a.z, t.b.x, t.b.z] : [null, null, null, null, t.yaw])]) };
  localStorage.setItem('edlt_save', JSON.stringify(s));
}
function applySave(s) {
  const P = G.player, W = G.world; G.variant = VARIANTS.includes(s.variant) ? s.variant : VARIANTS[0]; G.deadIds = s.dead; if (s.pos[1] > 150) W.stream(true); P.pos.set(s.pos[0], W.floorY(s.pos[0], s.pos[1]), s.pos[1]); P.yaw = s.yaw; P.health = s.health; P.batt = s.batt; P.phone = s.phone; P.weapon = s.weapon; P.bites = s.bites; Object.assign(P.upg, s.upg); G.inv.items = { linterna: 1, mechero: 1, movil: 1, antorcha: 1, ...s.inv }; G.flags = s.flags; G.notesRead = s.notes; G.vlogQ=s.vlogQ||[]; if (s.notes.includes('martha') || s.notes.includes('ranger') || s.secret) G.flags.knowShelf = true; G.vlogs = s.vlogs; G.taken = new Set(s.taken);
  for (const it of W.inter) if (G.taken.has(it.id)) { it.on = false; if (it.obj) scene.remove(it.obj); }
  for (const [id, open, locked] of s.doors) { const d = W.doors.find(d => d.id === id); if (d) { d.locked = locked; d.set(open); d.t = open ? 1 : 0; d.apply(d.t); } }
  // Una partida anterior al nuevo montacargas podía guardarse sobre los barrotes.
  if(shaftCell(W.N.K,P.pos.x,P.pos.z) && W.blocked(P.pos.x,P.pos.z))
    P.pos.set(W.N.K.x,W.terrainY(W.N.K.x,W.N.K.z),W.N.K.z);
  for (const l of W.lamps) if (s.lamps.includes(l.id)) l.set(true);
  if (s.secret) { W.secret.open = true; W.secret.slide.t = 1; W.secret.slide.apply(1); W.setCol(W.secret.col, false); W.inter.find(i => i.id === 'secret').on = false; }
  if (G.flags.gate) openGate(); if (G.flags.fuse) setFuse(); if (G.flags.cell) breakCell();
  for (const z of W.zones) z.done = !!G.flags['zone_'+z.id];
  if(G.flags.fuse && !G.flags.vlog_mine) G.queueVlog('mine',1.2);
  if (G.flags.first) { G.flags.first = false; spawnFirst(); } if (s.secret && !s.dead.includes('specimen')) { const e = G.enemies.spawn('specimen', W.cell.spawn.x, W.cell.spawn.z, { sleep: !G.flags.cell, rot: 3 }); }
  for (const e of G.enemies.list) if (s.dead.includes(e.id)) G.enemies.kill(e);
  if(G.flags.cellPending || (!G.flags.cell && s.secret && G.inv.has('cizalla'))) {
    delete G.flags.cellPending;
    specimenBreak();
  }
  for (const [type, x, y, z, ax, az, bx, bz, yw] of s.traps) G.inv.placeTrap(type, new THREE.Vector3(x, y, z), true, ax != null && new THREE.Vector3(ax, 0, az), ax != null && new THREE.Vector3(bx, 0, bz), yw ?? 0);
  G.setObjective(s.objective || 'Encuentra una salida');
}

// ---------- arranque de partida ----------
G.startPlay = async (fresh) => {
  G.descent=0; for(const k in inp.keys)inp.keys[k]=false;
  G.state = 'play'; $('game').classList.remove('hide'); G.post.setScene(scene); G.audio.startAmbience(); G.audio.setReverb(0.55); G.player.frozen = false;
  bagHint = fresh;
  if (fresh) { G.setObjective('Encuentra una salida'); G.fade(0, 2.5);
    later(() => { if (bagHint && !G.twist?.locked) G.bark('Linterna. ¿Dónde está la linterna…?'); }, 1500); }
  else G.fade(0, 1.5);
  G.lock();
};
function newGame(load, test, diff = 0, arms = true) {
  G.test = !!test; if (test) return testGame();
  $('menu').classList.add('hide'); G.audio.init();
  G.inv.items = { linterna: 1, mechero: 1, movil: 1, antorcha: 1, tienda: 1, spray: 4, venda: 1, pilas: 1 };
  if (load?.chapter==='luna') return enterMoon(G,load);
  if (!load) G.flags.diff = diff; spawnAll(load ? (load.flags.diff | 0) : diff);
  // modo sigilo: sin hacha, revólver ni escopeta por el mapa; a cambio empiezas con material para una trampa
  // de normal en adelante hay menos material repartido: 3 estacas, 2 cartuchos de dinamita y 3 pilas menos
  if (!load && diff >= 1) for (const it of G.world.inter) if (['p_d_estaca', 'p_fh_estaca', 'p_h_estaca2', 'p_k_dinamita', 'p_f2_dinamita', 'p_c_pilas', 'p_e_pilas', 'p_eh_pilas'].includes(it.id)) { it.on = false; G.taken.add(it.id); if (it.obj) scene.remove(it.obj); }
  if (!load && !arms) { G.flags.noArms = true; for (const it of G.world.inter) if (it.kind === 'pickup' && ['pistola', 'balas', 'escopeta', 'cartuchos'].includes(it.item)) { it.on = false; G.taken.add(it.id); if (it.obj) scene.remove(it.obj); } Object.assign(G.inv.items, { cuerda: 1, estaca: 2 }); }
  if (!load) G.statBegin();   /* contadores de la puntuación a cero */
  if (load) { applySave(load); G.post.u.uFade.value = 1; G.startPlay(false); }
  else { let last = localStorage.getItem('edlt_lastvar'); const pool = VARIANTS.filter(v => v !== last); G.variant = pool[Math.random() * pool.length | 0] || VARIANTS[0]; localStorage.setItem('edlt_lastvar', G.variant); if (DBG && DBG !== 'intro') { G.variant = VARIANTS.includes(DBG) ? DBG : G.variant; G.startPlay(true); } else G.intro(); }
}

// ---------- modo prueba: todo el equipo, inmortal, sin gastar pilas y con atajos a cada zona (no guarda partida)
function testGame() {
  $('menu').classList.add('hide'); G.audio.init(); const N = G.world.N;
  G.inv.items = {}; for (const k in ITEMS) if(k!=='trampa_flash') G.inv.items[k] = ['linterna', 'mechero', 'antorcha', 'movil', 'hacha', 'pistola', 'escopeta', 'tienda', 'llave', 'cizalla', 'fusible', 'dinamita', 'campana'].includes(k) ? 1 : k === 'balas' ? 60 : 20;
  spawnAll(); spawnFirst(); G.variant = VARIANTS[0]; G.flags.knowShelf = true; G.statBegin();
  const go = (n) => { if (G.twist?.locked) return; G.world.stream(true); let x = n.x, z = n.z; for (let r = 0; r < 12 && G.world.blocked(x, z, 0.5); r += 0.5) for (let a = 0; a < 6.28; a += 0.5) { const qx = n.x + Math.cos(a) * r, qz = n.z + Math.sin(a) * r; if (!G.world.blocked(qx, qz, 0.5)) { x = qx; z = qz; break; } } G.tp(x, z); pause(false); };
  const bar = $('tpbar'); bar.classList.remove('hide'); bar.innerHTML = '<div style="letter-spacing:.3em;font-size:11px;opacity:.6;margin-bottom:2px">MODO PRUEBA · IR A</div>';
  { const b=document.createElement('button');b.className='btn';b.style.color='#a9ebff';b.textContent='OJOS DE LUNA';
    b.onclick=()=>{pause(false);enterMoon(G,null,true);};bar.appendChild(b); }
  // Mismo h1 de la partida normal. No resucitarlo ni cambiar su IA para la prueba.
  {
    const b=document.createElement('button');
    b.className='btn'; b.style.color='#ffad88'; b.textContent='ACECHO';
    b.onclick=()=>{
      if (G.twist?.locked) return;
      const e=G.enemies.list.find(e=>e.id==='h1' && e.state!=='dead');
      if (!e) return G.toast('Ya no queda criatura en esa galería.');
      go({x:N.DE.x,z:N.DE.z-2.2});
      const P=G.player, d=G.enemies.center(e).clone().sub(P.pos);
      d.y-=P.eyeCur; P.yaw=Math.atan2(-d.x,-d.z); P.pitch=Math.atan2(d.y,Math.hypot(d.x,d.z));
      P.nv=false; if (!P.flashOn) P.setLight('flash');
      G.toast('Camina un par de pasos y para. Fíjate en el polvo. Si el ruido cruza la marca, puede saltar.');
    };
    bar.appendChild(b);
  }
  [['Caída', N.A], ['Campamento', N.C], ['Bifurcación', N.D], ['Galería', N.G], ['Lago', N.E], ['Nido', N.F], ['Casa', { x: G.world.HOUSE.x0 - 3, z: (G.world.HOUSE.z0 + G.world.HOUSE.z1) / 2 }], ['Mina', {x:N.I.x+2,z:N.I.z}], ['Montacargas', N.K], ['Profundidades', N.S2], ['La sima', N.S4], ['Nido hondo', N.S6], ['Lo más hondo', N.S7]].forEach(([t, n]) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = t.toUpperCase(); b.onclick = () => go(n); bar.appendChild(b); });
  { const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'ESCENA DEL SHERIFF'; b.style.color = '#e0b050'; b.onclick = () => { go(N.A); G.twist.demo(); }; bar.appendChild(b); }
  { const b = document.createElement('button'); b.className = 'btn'; b.style.color = '#e0b050'; const on = () => localStorage.getItem('edlt_shcine') === '1', pinta = () => { b.textContent = 'SHERIFF: CÁMARA ' + (on() ? 'GUIADA' : 'LIBRE'); }; pinta(); b.onclick = () => { localStorage.setItem('edlt_shcine', on() ? '0' : '1'); pinta(); }; bar.appendChild(b); }   /* libre: te mueves durante la escena; guiada: como antes, clavado y con zoom */
  { const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'FINAL Y PUNTUACIÓN'; b.style.color = '#e0b050'; b.onclick = () => { if(G.twist?.locked)return; pause(false); G.ending('publicar'); }; bar.appendChild(b); }
  $('testtag').classList.remove('hide'); G.startPlay(true); later(() => { if (!G.moon && !G.twist?.locked) G.toast('MODO PRUEBA · Equipo completo, inmortal y sin gastar pilas. ' + (G.pad.active?'OPTIONS':G.touch?'PAUSA':'[ESC]')+' para saltar de zona.'); }, 9000);
}

// ---------- entrada ----------
addEventListener('keydown', (e) => {
  if (e.code === 'Tab') e.preventDefault(); if (e.repeat) return; inp.keys[e.code] = true;
  if (e.code === 'F1') e.preventDefault();
  action(e.code);
});
function action(code) {
  const P = G.player;
  if (G.state === 'pause') { if (code === 'Escape') pause(false); return; }
  if (code === 'Escape' && G.state !== 'play' && pausable()) return pause(true);
  if ((G.state === 'intro' || G.state === 'vlog' || G.cine) && code === 'Enter') { G.skip = true; G.audio.hush(); return; }
  if (G.state === 'read') { if (['KeyE', 'Space', 'Escape', 'Enter'].includes(code)) closeRead(); return; }
  if (G.state !== 'play') return;
  if (G.inv.isOpen) { if (code === 'Tab' || code === 'Escape' || code === 'KeyI') G.inv.close(); return; }
  if (G.moon && code === 'KeyV') { G.moon.selfie(); return; }
  if (G.twist?.locked && !['KeyC','ControlLeft','KeyH','F1','Escape'].includes(code)) return;
  switch (code) {
    case 'Tab': case 'KeyI':
      bagHint = false; $('guide').textContent = ''; $('guide').dataset.action = '';
      G.inv.open(); break;
    case 'KeyE': if (G.carry) fixEnd(); else if (P.target) interact(P.target); break;
    case 'KeyF': P.setLight('flash'); break;
    case 'KeyG': P.setLight('lighter'); break;
    case 'KeyX': P.setLight('torch'); break;
    case 'KeyR': if (G.build) G.build.rot += Math.PI / 4; else P.reload(); break;
    case 'KeyT': G.buildCycle(); break;
    case 'KeyH': case 'F1': pause(true); break;
    case 'KeyC': case 'ControlLeft': if (P.crouch && G.world.lowPass(P.pos.x, P.pos.z)) G.toast('El techo está demasiado bajo'); else P.crouch = !P.crouch; break;
    case 'KeyQ': if (P.phone > 0) { P.nv = !P.nv; G.audio.play('beep'); } else G.toast('El móvil no tiene batería'); break;
    case 'KeyV': if (G.player.phone <= 3) G.toast('El móvil no tiene batería'); else if (G.enemies.hunting) G.toast('Ahora no. Te están cazando.'); else if (pendingVlog()) pendingVlog().t = 0; else G.vlog('free'); break;
    case 'Digit1': if (G.inv.has('hacha')) P.equip('hacha'); break; case 'Digit2': if (G.inv.has('pistola')) P.equip('pistola'); break; case 'Digit3': if (G.inv.has('spray')) P.equip('spray'); break; case 'Digit4': if (G.inv.has('piedra')) P.equip('piedra'); break; case 'Digit5': if (G.inv.has('bengala')) P.equip('bengala'); break; case 'Digit6': if (G.inv.has('escopeta')) P.equip('escopeta'); break;
    case 'Escape': if (G.build) G.buildEnd(); else pause(true); break;
  }
}
addEventListener('keyup', (e) => { inp.keys[e.code] = false; });
addEventListener('blur', () => { inp.keys = {}; });
initTouch(G, inp); initFullscreen($('bfull'), $('bfull2'));
addEventListener('mousemove', (e) => { if (document.pointerLockElement === $('c')) { inp.mx += e.movementX; inp.my += e.movementY; } });
$('c').addEventListener('mousedown', (e) => { if (G.state !== 'play') return; if (document.pointerLockElement !== $('c')) { G.lock(); return; } if (e.button === 2 && G.build) { G.buildEnd(); return; } if (e.button === 0) G.player.attack(); });
$('c').addEventListener('contextmenu', (e) => e.preventDefault());
// rueda: en modo construcción gira la trampa; si no, pasa de un objeto empuñable al siguiente (o al anterior)
const WIELD = ['hacha', 'pistola', 'escopeta', 'spray', 'piedra', 'bengala']; let wheelT = 0;
addEventListener('wheel', (e) => {
  if (!e.deltaY || G.state !== 'play' || G.inv.isOpen) return;
  const now = performance.now();
  if (!G.build && now - wheelT < 140) return;
  wheelT = now; cycle(Math.sign(e.deltaY));
}, { passive: true });
function cycle(dir) {
  if (G.state !== 'play' || G.twist?.locked || G.inv.isOpen) return;
  if (G.build) { G.build.rot += dir * Math.PI / 8; return; }
  const P = G.player, have = WIELD.filter(w => G.inv.has(w));
  if (!have.length || P.frozen || G.selfie) return;
  const i = have.indexOf(P.weapon), n = have.length;
  const w = have[i < 0 ? (dir > 0 ? 0 : n - 1) : (i + dir + n) % n];
  if (w !== P.weapon) { P.equip(w); G.toast(ITEMS[w].n); }
}
G.pad = initGamepad(G, action, cycle, pause);
let resumeState = null, animations = [];
const pausable = () => ['play','intro','vlog','cut'].includes(G.state) ||
  (G.state === 'ending' && $('ending').classList.contains('hide'));
// Con el ratón capturado Chrome puede consumir Esc sin enviar keydown.
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== $('c') && pausable() && G.state !== 'ending' &&
      !G.inv.isOpen && !G.noAutoPause) pause(true);
});
function pause(on) {
  if (on) {
    if (!pausable()) return;
    resumeState = G.state;
    G.state = 'pause';
    animations = document.getAnimations().filter(a => a.playState === 'running');
    for (const a of animations) a.pause();
    $('pause').classList.toggle('cinematic', resumeState !== 'play' || !!G.twist?.locked);
    $('pause').classList.remove('hide');
    document.exitPointerLock?.();
  } else {
    if (G.state !== 'pause') return;
    $('pause').classList.add('hide');
    G.state = resumeState;
    for (const a of animations) if (a.playState === 'paused') a.play();
    animations = [];
    G.lock();
  }
  inp.mx = inp.my = 0;
  pauseTimers(on);
  G.audio.pause(on);
}
$('bres').onclick = () => pause(false); $('bquit').onclick = () => location.reload(); $('bagain').onclick = () => { if (G.endKind && G.endKind !== 'muerte' && !G.credSeen) { G.credSeen = true; G.credits(() => location.reload()); } else location.reload(); };   /* al terminar la historia, los créditos antes de volver al menú */
$('breload').onclick = () => { sessionStorage.setItem('edlt_autoload', '1'); location.reload(); };
// ---------- dificultad: se pregunta al pulsar NUEVA PARTIDA; de normal en adelante se elige además con o sin armas de fuego
const DIFFS = [['FÁCIL', 'Con armas: hacha, trampas, revólver y escopeta. Todo el material.'], ['NORMAL', 'Menos material: 3 estacas, 2 de dinamita y 3 pilas menos.'], ['DIFÍCIL', 'Como normal, con más criaturas, un refuerzo más cuando haces ruido y más daño.'], ['MUY DIFÍCIL', 'Como difícil, pero si te tocan, mueres.']];
function askDiff() { const box = $('diffb'), show = (title, opts) => { $('difft').textContent = title; box.innerHTML = ''; for (const [label, sub, fn] of opts) { const b = document.createElement('button'); b.className = 'btn'; b.style.minWidth = '460px'; b.style.maxWidth = '92vw'; b.innerHTML = label + (sub ? '<br><small style="font-size:12px;letter-spacing:.04em;opacity:.7;text-transform:none">' + sub + '</small>' : ''); b.onclick = () => { G.audio.play?.('ui'); fn(); }; box.appendChild(b); } }, close = () => $('diff').classList.add('hide');
  const first = () => show('DIFICULTAD', [...DIFFS.map(([l, d], k) => [l, d, () => k === 0 ? (close(), newGame(null, false, 0, true)) : show(l, [['CON ARMAS', 'Hacha, trampas, revólver y escopeta.', () => { close(); newGame(null, false, k, true); }], ['SIN ARMAS DE FUEGO', 'Sigilo: solo hacha y trampas. Empiezas con material para una trampa.', () => { close(); newGame(null, false, k, false); }], ['VOLVER', '', first]])]), ['VOLVER', '', close]]);
  first(); $('diff').classList.remove('hide'); }
/* voz de Dani: dos voces grabadas, la sintética del navegador o ninguna; se recuerda entre partidas */
const VOCES = [['gaspar', 'GASPAR (GRAVE)'], ['alvaro', 'ÁLVARO (JOVEN)'], ['', 'SINTÉTICA'], ['off', 'DESACTIVADA']];
function setVoz(v) { const k = Math.max(0, VOCES.findIndex((x) => x[0] === v)); G.audio.voiceOn = VOCES[k][0] !== 'off'; G.audio.voz = VOCES[k][0] === 'off' ? '' : VOCES[k][0]; G.vozSel = VOCES[k][0]; $('bvoice').textContent = 'VOZ: ' + VOCES[k][1]; try { localStorage.setItem('edt_voz', VOCES[k][0]); } catch (e) { } }
$('bvoice').onclick = () => { const k = VOCES.findIndex((x) => x[0] === G.vozSel); setVoz(VOCES[(k + 1) % VOCES.length][0]); G.audio.hush(); if (G.audio.voiceOn) G.audio.speak('Respira. Respira, Dani, respira… no puedo respirar.', { whisper: true }); };
{ let v = 'gaspar'; try { v = localStorage.getItem('edt_voz') ?? 'gaspar'; } catch (e) { } setVoz(v); }

// ---------- bucle ----------
const clock = new THREE.Clock(), FAR_CAVE = 58; let dust;
// contador de FPS siempre a la vista: media del último medio segundo y el peor fotograma (en ms)
const fps = { n: 0, t: performance.now(), last: performance.now(), worst: 0, el: $('fps') };
function frame() { requestAnimationFrame(frame); const now = performance.now(); fps.worst = Math.max(fps.worst, now - fps.last); fps.last = now; fps.n++; if (now - fps.t >= 500) { const v = fps.n * 1000 / (now - fps.t); G.fps = v; fps.el.textContent = v.toFixed(0) + ' FPS · peor ' + fps.worst.toFixed(0) + ' ms'; fps.el.style.color = v >= 50 ? '#7fd08a' : v >= 30 ? '#e0b050' : '#e06050'; fps.n = 0; fps.t = now; fps.worst = 0;
    /* resolución automática: si no llega a 45 FPS baja la nitidez un escalón; si va sobrado, la recupera */
    if (G.state === 'play' && !G.noAutoRes && document.visibilityState === 'visible') { const pr = renderer.getPixelRatio(), top = Math.min(devicePixelRatio, 1.5); let np = pr; fps.slow = v < 45 ? (fps.slow || 0) + 1 : 0; fps.fast = v > 58 ? (fps.fast || 0) + 1 : 0; if (fps.slow >= 2 && pr > 0.5) { np = Math.max(0.5, pr - 0.15); fps.slow = 0; fps.cap = np; } else if (fps.fast >= 8 && pr < top && !(fps.cap && pr + 0.15 > fps.cap + 0.01 && fps.tries >= 2)) { np = Math.min(top, pr + 0.15); fps.fast = 0; fps.tries = (fps.tries || 0) + 1; } if (np !== pr) { renderer.setPixelRatio(np); renderer.setSize(innerWidth, innerHeight); G.post.resize(innerWidth, innerHeight); } fps.el.textContent += ' · nitidez ' + Math.round(np / top * 100) + '%'; } }
  const dt = Math.min(0.05, clock.getDelta()); G.pad.poll(dt); if (G.state === 'load' || G.state === 'menu') return; tick(dt);
  /* en la cueva la niebla lo tapa todo a partir de unos 50 m: lo de más allá ni se dibuja (antes se pintaba la cueva entera en cada fotograma) */
  { const far = G.post.rp.scene === scene ? FAR_CAVE : 300; if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); } }
  G.post.render(G.state === 'pause' ? 0 : dt); }
G.sim = (sec, keys = {}) => { for (let i = 0; i < sec * 30; i++) { Object.assign(inp.keys, keys); tick(1 / 30); } for (const k in keys) inp.keys[k] = false; };
G.interact = (id) => interact(G.world.inter.find(i => i.id === id));
function tick(dt) {
  if (G.world && !G.world.deepReady) G.world.stream(); if (G.carry) carryEnd();
  const live = G.state !== 'pause' && G.state !== 'read' && G.state !== 'choice' && !(G.state === 'play' && G.inv.isOpen);
  if (live) {
    G.time += dt; const P = G.player, W = G.world, A = G.audio, t = G.time;
    for (const u of [...G.updaters]) u(dt, t);
    P.update(dt, inp, t); inp.mx = inp.my = 0;
    if (G.state !== 'intro' || G.post.rp.scene === scene) { W.update(dt, t, camera.position); if (!G.selfieNV) G.enemies.update(dt, t); G.gore.update(dt); boomT = Math.max(0, boomT - dt); if (!G.fxBusy) boomL.intensity = 1400 * boomT * boomT; }
    if (G.state === 'play') {
      for (const z of W.zones) if (!z.done && Math.hypot(P.pos.x - z.x, P.pos.z - z.z) < z.r) { z.done = true; G.flags['zone_' + z.id] = true; onZone(z.id); }
      for (const d of G.decoys) { d.t -= dt; if (d.boom) { d.tick -= dt; if (d.tick <= 0) { d.tick = 0.45; A.play('spray', { pos: d.pos, vol: 0.5, p: 1.8 }); } if (d.t <= 0) { d.ring = 0; scene.remove(d.obj); G.explode(d.pos); } continue; } if (d.t <= 0 && d.ring > 0) { d.ring -= dt; d.tick -= dt; if (d.tick <= 0) { d.tick = 0.95; A.play(d.snd || 'alarm', { pos: d.pos }); G.noise(d.pos, d.r || 28, false); } if (d.ring <= 0) { scene.remove(d.obj); if (d.thenBoom) G.explode(d.pos); if (d.back) addPickup(W, 'dyn' + (G.dynN = (G.dynN || 0) + 1), d.back, 1, d.pos.x, d.pos.z); } } } G.decoys = G.decoys.filter(d => d.ring > 0);
      if (W.tv.on) { W.tv.nt = (W.tv.nt || 0) - dt; if (W.tv.nt <= 0) { W.tv.nt = 1.1; G.noise(W.tv.pos, 16, false); } W.tv.screen.material.color.setRGB(1.2 + Math.random(), 1.4 + Math.random(), 1.8 + Math.random()); }
      const tg = P.target; const key = G.pad.active ? '✕' : 'E';
      $('prompt').innerHTML = G.carry || tg ? `<b>${key}</b>${G.carry ? 'Clavar el extremo aquí' : label(tg)}` : '';
      $('noise').firstChild.style.width = clamp(P.noise / 18 * 100, 0, 100) + '%'; $('hp').firstChild.style.width = P.health + '%'; $('st').firstChild.style.width = P.stamina * 100 + '%';
      $('hudR').innerHTML = `<span>${P.crouch ? '▼ AGACHADO' : ''}</span><span style="opacity:${P.flashOn ? 1 : 0.45}">LINTERNA ${P.batt | 0}% · ${G.inv.count('pilas')} pilas${G.pad.active ? ' [□]' : G.touch ? '' : ' [R]'}</span>${G.inv.has('antorcha') ? `<span style="opacity:${P.torchOn ? 1 : 0.45}">ANTORCHA${G.pad.active ? ' [→]' : G.touch ? '' : ' [X]'}</span>` : ''}<span style="opacity:${P.nv ? 1 : 0.45}">MÓVIL ${P.phone | 0}%</span>` + (P.weapon && !G.twist?.locked ? `<span>${ITEMS[P.weapon].n}${P.weapon === 'pistola' ? ' · ' + G.inv.count('balas') : P.weapon === 'escopeta' ? ' · ' + G.inv.count('cartuchos') : P.weapon === 'piedra' || P.weapon === 'bengala' ? ' · ' + G.inv.count(P.weapon) : P.weapon === 'spray' ? ' · ' + G.inv.count('spray') : ''}</span>` : '');
      heardT -= dt; $('heard').style.opacity = heardT > 0 ? 1 : 0; $('cross').style.opacity = P.nv ? 0 : 1;
      G.post.u.uNV.value = P.nv ? 1 : 0;
      if (G.moon) { buildTick(); G.moon.tick(dt); }
      else if (!G.twist?.locked) { vlogTick(dt); fearTick(dt); guide(P, W); descentTick(G,dt,inp); }
      else { $('guide').textContent = ''; $('guide').dataset.action = ''; $('prompt').textContent = ''; }
    }
    const near = G.enemies.nearest ?? 99, fear = clamp(1 - near / 14, 0, 1); G.post.u.uFear.value += (fear - G.post.u.uFear.value) * Math.min(1, dt * 2); G.post.u.uDamage.value = Math.max(P.dmgFx, P.health < 35 ? 0.35 + 0.15 * Math.sin(t * 4) : 0);
    A.hbRate = G.state === 'play' ? (near < 14 || G.enemies.hunting ? 60 + fear * 80 + (G.enemies.hunting ? 25 : 0) : P.health < 35 ? 70 : G.fear > 0.55 ? 62 + G.fear * 50 : 0) : 0;
    A.tension = G.state === 'play' && P.alive && !G.selfie ? (G.enemies.hunting ? 1 : G.enemies.alarm > 0 ? 0.55 : 0) : 0;
    A.listener(camera); A.update(dt, G.post.rp.scene === scene && G.state !== 'ending', P.pos, !!G.moon);
    if (dust) { dust.material.opacity = P.flashOn && !P.nv && !G.selfie ? 0.28 : 0.0; dust.rotation.z = t * 0.03; }
  } else inp.mx = inp.my = 0;
}

const DBG = new URLSearchParams(location.search).get('dbg'); if (DBG) { G.noAutoPause = true; G.audio.voiceOn = false; }
// ---------- carga ----------
(async () => {
  await loadAll(renderer, (p) => $('loadbar').style.width = (p * 100) + '%');
  $('noise').style.setProperty('--jump', LOUD / 18 * 100 + '%');
  G.world = buildWorld(scene); G.player = makePlayer(G); G.enemies = makeEnemies(G); G.gore = makeGore(G); G.inv = makeInventory(G); setupCutscenes(G); setupTwist(G); setupWater(G); setupScore(G); setupCredits(G);
  { const n = 260, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const z = -1.8 - Math.random() * 7, a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * -z * 0.42; pos[i * 3] = Math.cos(a) * r + 0.1; pos[i * 3 + 1] = Math.sin(a) * r - 0.1; pos[i * 3 + 2] = z; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dust = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), color: 0xcfc8b8, size: 0.02, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); dust.frustumCulled = false; camera.add(dust); }
  renderer.compile(scene, camera);
  $('load').classList.add('hide'); let sv = null; try { sv = JSON.parse(localStorage.getItem('edlt_save')); } catch (e) { }
  $('bcont').disabled = !sv; $('bnew').onclick = () => askDiff(); $('btest').onclick = () => newGame(null, true); $('bcont').onclick = () => newGame(sv);
  if (sessionStorage.getItem('edlt_autoload') && sv) { sessionStorage.removeItem('edlt_autoload'); G.state = 'menu'; $('menu').classList.remove('hide'); $('bcont').textContent = 'CARGAR ÚLTIMA PARTIDA'; }
  else { G.state = 'menu'; $('menu').classList.remove('hide'); }
  frame(); if (DBG) newGame(null);
  G.tp = (x, z, yaw) => { G.player.pos.set(x, G.world.floorY(x, z), z); if (yaw !== undefined) G.player.yaw = yaw; G.player.pitch = 0; };
})().catch(e => { console.error(e); $('load').firstElementChild.textContent = 'ERROR: ' + e.message; });
