import * as THREE from 'three';
import { buildMoonWorld } from './moon-world.js';
import { makeGaze } from './moon-gaze.js';
import { makeWatch } from './moon-watch.js';
import { makeGore } from './gore.js';
import { itemVisual } from './world.js';
import { recordings } from './moon-record.js';
import { reels } from './moon-script.js';
import { filmStrip } from './moon-film.js';

const $=id=>document.getElementById(id);
const SAVE='edlt_save';
const intro='Pasa sin que te vean · Observa al vigía desde la tapia';
function objective(f) {
  if(!f.passedBell)return intro;
  if(!f.project)return 'Encuentra la cabina de CANDIL al otro lado del pueblo';
  if(!f.west || !f.east)return 'Orienta los espejos del patio · '+(+!!f.west + +!!f.east)+'/2'+(f.west?' · Falta el este':f.east?' · Falta el oeste':'');
  return 'Una sola carga · Elige un circuito bajo el ojo de piedra';
}
function record(G,arrival=false){
  const P=G.player;
  return {chapter:'luna',v:2,variant:G.variant,flags:arrival?{...G.flags,luna:true}:G.flags,
    pos:arrival?[0,0]:[P.pos.x,P.pos.z],yaw:arrival?0:P.yaw,crouch:!arrival&&P.crouch,
    health:P.health,batt:P.batt,phone:P.phone,bites:P.bites,upg:P.upg,weapon:P.weapon,inv:G.inv.items,
    notes:G.notesRead,taken:arrival?[]:[...G.taken],vlogs:G.vlogs,
    guards:arrival?[]:G.enemies.list.map(e=>({id:e.id,hp:e.hp,pos:e.pos.toArray(),yaw:e.yaw,cursor:e.cursor})),
    traps:arrival?[]:G.traps.filter(t=>!t.dead).map(t=>[t.type,t.pos.toArray(),t.a?.toArray(),t.b?.toArray(),t.yaw])};
}
function write(G,data,backup=false) {
  if(G.test)return true;
  try {
    const old=localStorage.getItem(SAVE);
    if(backup && old && JSON.parse(old).chapter!=='luna')localStorage.setItem('edlt_mina_backup',old);
    localStorage.setItem(SAVE,JSON.stringify(data));return true;
  } catch(e) {console.warn('Guardado de la sima',e);return false;}
}
function pausePanel(G,title,body,options) {
  G.state='choice';document.exitPointerLock?.();
  const panel=$('moonPanel'),keys=$('moonBtns');
  $('moonTitle').textContent=title;$('moonBody').textContent=body;keys.replaceChildren();
  panel.classList.remove('hide');
  const close=()=>{panel.classList.add('hide');$('moonFilm').hidden=true;G.state='play';G.lock();};
  for(const [text,fn] of options){
    const b=document.createElement('button');b.className='btn';b.textContent=text;
    b.onclick=()=>{close();fn?.();};keys.append(b);
  }
  keys.firstElementChild?.focus({preventScroll:true});
}

// Mantener la acción mirando a la cornisa. Tanto teclado como táctil pueden
// soltar antes de tiempo. Nunca iniciar la transición por colisión.
export function descentTick(G,dt,inp){
  const P=G.player;
  if(P.target?.kind!=='descent' || !P.alive || G.selfie || G.carry || G.build ||
    G.enemies.hunting || G.inv.isOpen || !(inp.keys.KeyE || G.pad.use)){
    G.descent=0;return;
  }
  G.descent=(G.descent||0)+dt;
  $('guide').textContent='Sin retorno · '+Math.min(100,Math.floor(G.descent*50))+' %';
  if(G.descent>=2){G.descent=0;inp.keys.KeyE=false;enterMoon(G);}
}

function playFall(G) {
  const P=G.player,cam=G.camera,u=G.post.u;
  G.state='cut';P.frozen=true;P.vm.visible=false;G.selfie=true;
  const entry=cam.position.clone(),q=cam.quaternion.clone();
  $('game').classList.add('hide');G.audio.play('crack');
  const light=G.fxLight,baseColor=light.color.clone();
  G.fxBusy=true;light.color.setHex(0x9ec5df);
  const lip=new THREE.Vector3(100,G.world.floorY(98.58,186)+.33,186);
  const dive=q.clone().setFromEuler(new THREE.Euler(-1.48,P.yaw,.03,'YXZ'));
  let elapsed=0,broken=false;
  return new Promise(resolve=>{
    const update=dt=>{
      elapsed+=dt;
      const t=Math.min(1,elapsed/1.94),a=Math.max(0,(t-.28)/.72);
      if(!broken && a>0){G.audio.play('rockfall');broken=true;}
      cam.position.copy(entry).lerp(lip,THREE.MathUtils.smoothstep(t,0,.49));
      cam.position.y-=7.4*a*a;
      cam.quaternion.slerpQuaternions(q,dive,THREE.MathUtils.smoothstep(t,.02,.56));
      cam.rotateZ(.06*Math.sin(t*7)+a*a*1.66);
      // Luz rasante del móvil. La mano se recoge pero la pared sigue visible.
      light.position.copy(cam.position);light.position.y-=.14;
      light.intensity=2.3*THREE.MathUtils.smoothstep(t,.07,.29)*(1-THREE.MathUtils.smoothstep(t,.55,.81));
      u.uFade.value=THREE.MathUtils.smoothstep(t,.56,.81);
      if(t>=1){light.color.copy(baseColor);light.intensity=0;G.fxBusy=false;}
      if(t>=1){G.updaters.delete(update);G.selfie=false;G.audio.play('splash');G.audio.play('thud');resolve();}
    };
    G.updaters.add(update);
  });
}

export async function enterMoon(G,load=null,direct=false) {
  if(G.moon || G.entering || G.twist?.locked || !G.player.alive)return;
  const P=G.player,A=G.audio;
  let W,E;
  G.entering=true;
  try {
    W=buildMoonWorld();E=makeWatch(G,W);
    for(const it of W.inter)if(it.kind==='pickup')it.obj.add(itemVisual(it.item));
    if(!load) {
      const archive=G.scoreMap();
      const checkpoint=record(G,true);
      checkpoint.flags.st={...G.flags.st,mina:archive};
      if(!write(G,checkpoint,true))throw new Error('No se pudo guardar');
      G.flags.st=checkpoint.flags.st;
    }
  }catch(err){
    G.entering=false;console.error(err);G.toast('No se pudo preparar la sima. La partida no ha cambiado.');
    if(G.state==='menu')$('menu').classList.remove('hide');
    return;
  }
  G.buildEnd();G.carry=null;A.hush();
  if(!load&&!direct)await playFall(G);
  const scene=G.scene;
  // Se conservan cámara, equipo y posprocesado, no el mundo ni su reloj de IA.
  G.world.tv.stop?.();G.updaters.clear();G.updaters.add(G.scoreTick);G.twist=null;
  G.vlogQ=[];G.decoys=[];G.traps=[];G.skip=false;G.cine=false;G.fxBusy=false;
  scene.clear();scene.add(G.camera,G.fxLight,W.root);G.fxLight.intensity=0;
  scene.background=new THREE.Color(0x07121d);scene.fog=new THREE.FogExp2(0x060e19,.048);
  G.world=W;W.scene=scene;G.enemies=E;P.changeWorld(W);G.gore=makeGore(G);
  G.post.setScene(scene);G.post.u.uFade.value=1;G.post.u.uGlitch.value=0;
  if(load){
    G.variant=load.variant;G.flags=load.flags;G.notesRead=load.notes;G.vlogs=load.vlogs;G.inv.items=load.inv;
    for(const k of ['health','batt','phone','bites','upg','weapon'])P[k]=load[k];
    for(const data of load.guards){
      const e=E.list.find(o=>o.id===data.id);if(!e)continue;
      e.pos.fromArray(data.pos);e.yaw=data.yaw;e.hp=data.hp;e.cursor=data.cursor;
      if(e.hp<=0)e.state='dead';
      e.actor.pose(e,0,1,0);
    }
    const v=a=>a?new THREE.Vector3().fromArray(a):null;
    for(const [type,pos,a,b,yaw] of load.traps)G.inv.placeTrap(type,v(pos),true,v(a),v(b),yaw);
  }
  if(G.test&&!load)G.inv.add('trampa_flash',3);
  G.taken=new Set(load?.taken||[]);
  const f=G.flags;f.luna=true;
  for(const it of W.inter)if(G.taken.has(it.id)){
    it.on=false;it.obj?.removeFromParent();
  }
  W.powerUpdate(f,0);W.showFile(f.cacheOpen);
  if(f.project){W.gate.position.y=7;W.gateBox.on=false;}
  Object.assign(P,{target:null,crouch:!!load?.crouch,yaw:load?.yaw??0,pitch:0,nv:false,torchOn:false,
    flashOn:false,lighterOn:false,headTop:1.55,noise:0,shake:0,stamina:1,cd:0,swing:0});
  P.vel.set(0,0,0);P.pos.set(load?.pos[0]??0,0,load?.pos[1]??0);
  P.bloody();G.fear=.3;
  const M=G.moon={time:f.passedBell?10:0,rang:!!f.passedBell,stopped:!!f.passedBell};
  M.save=()=>write(G,record(G));
  M.interact=it=>actions(G,it);
  W.update=(dt,t)=>W.animate(dt,t,f,(E.hunting||E.alarm)&&!W.cutAt(P.pos.z),-P.pos.z,G.camera);
  makeGaze(G,M,W,E);
  recordings(G,M);
  M.tick=dt=>{M.gaze.update(dt);lesson(G,M,W,dt);M.recordTick(dt);};
  G.entering=false;G.setObjective(objective(f));
  $('toast').replaceChildren();$('guide').textContent='';$('guide').dataset.action='';
  $('subs').style.opacity=0;$('hud').firstElementChild.textContent='EXPOSICIÓN';
  $('heard').textContent='TE HAN VISTO';
  $('moonStealth').textContent='SIGILO · No oyen. Si se llena la barra te persiguen. Rompe la línea de visión y cambia de escondite. Dos golpes de postigo: apaga tu luz y no te muevas hasta que se abran. Destello: 4 s. Bonus por pasar sin matar y sin ser visto.';
  $('pause').querySelector('.keys').textContent=G.touch?'SELFIE: grabar a cubierto.':'V: selfie · T: trampas · Esc: guardar';
  document.body.classList.add('luna');$('pause').classList.add('hide');
  const auto=document.createElement('button');auto.className='btn';auto.id='moonAuto';
  const label=()=>auto.textContent='Selfies: '+(M.auto?'automáticos':'solo a mano');
  auto.onclick=()=>{M.auto=!M.auto;f.manualVideos=!M.auto;label();};
  label();
  if(G.test)moonShortcuts(G,auto);
  else $('bres').parentElement.insertBefore(auto,$('bres'));
  G.startPlay(false);A.setReverb(.38);
  if(!load)G.toast('LOS QUE MIRAN  ·  La segunda sima');
}

function moonShortcuts(G,auto){
  const bar=$('tpbar');bar.replaceChildren();
  const title=document.createElement('div');title.textContent='PRUEBA · LOS QUE MIRAN';bar.append(title);
  for(const [title,x,d] of [['Escalera',0,0],['Banco',-1.6,3.15],['Muro',-3,11],['Pueblo',0,32],['Mirador',-14.6,47.5],['Postigos',-14.6,47.5],['Luz del pueblo',-5,33.6],['Lavadero',-9.76,41.64],['Negativo',12.4,46],['Proyector',0,57.6],['Luz del patio',-3.14,62.53],['Patio',-1,67],['Oeste',-10.4,74],['Este',10.4,81],['Final',-2,91.6]]){
    const b=document.createElement('button');b.className='btn';b.textContent=title;
    b.onclick=()=>{
      if(d>7)G.flags.passedBell=true;
      if(d>61)G.flags.project=true;
      if(d>90)G.flags.west=G.flags.east=true;
      G.moon.deferAuto();G.setObjective(objective(G.flags));G.tp(x,-d,title==='Mirador'?Math.PI/2:0);
      if(title==='Postigos'){
        G.player.yaw=Math.PI/2;G.player.pitch=-.044;
        G.moon.gaze.demo();
      }
      if(title==='Banco'||title==='Lavadero')G.player.pitch=-.37;
      G.player.vel.set(0,0,0);
      $('bres').click();
    };bar.append(b);
  }
  const damage=document.createElement('button');damage.className='btn';
  function paintDamage(){
    const mode=G.moon.liveDamage?'DAÑO REAL':'INMORTAL';
    damage.textContent='Prueba: '+mode;$('testtag').textContent='PRUEBA · '+mode;
  }
  damage.onclick=()=>{G.moon.liveDamage=!G.moon.liveDamage;paintDamage();};
  paintDamage();bar.append(damage);
  bar.append(auto);
  const preview=document.createElement('select');preview.className='btn';
  preview.add(new Option('Probar selfie…',''));
  reels.forEach((v,i)=>preview.add(new Option((i+1)+' · '+v.title,v.id)));
  preview.onchange=()=>{
    if(!preview.value)return;
    const id=preview.value,index=preview.selectedIndex-1;preview.value='';
    // Ensayar la toma con su fondo real, sin avanzar los objetivos.
    const [x,d]=[[0,0],[2,17],[-14.6,47.5],[-10,46.8],[12.4,46],[0,57.6],[-10.4,74],[-2,91.6]][index];
    const P=G.player,home=P.pos.clone(),yaw=P.yaw,pitch=P.pitch;
    $('bres').click();
    G.tp(x,-d,0);
    G.vlog(id,true).finally(()=>{G.moon.deferAuto();P.pos.copy(home);P.yaw=yaw;P.pitch=pitch;});
  };
  bar.append(preview);
}
function lesson(G,M,W,dt){
  const A=G.audio,P=G.player,E=G.enemies,f=G.flags;
  M.time+=dt;
  const t=M.time, d=-P.pos.z;
  W.bell.position.set(1.1,.04+Math.max(0,1.8-3.1*t*t)+Math.abs(Math.sin(t*7))*Math.max(0,1-t*.54),-2.8-Math.min(1,t/1.94)*1.58);
  W.bell.rotation.z=Math.min(1,t/1.94)*4.95;
  if(!M.rang && t>.79){A.play('bell',{pos:W.bell.position,vol:2.1});M.rang=true;}
  if(!M.stopped && t>1.45){A.play('clack',{pos:W.bell.position});M.stopped=true;}
  W.reflex.visible=W.reflexHalo.visible=!f.passedBell&&t>2.9;
  W.reflex.position.set(2.6*Math.cos(t*1.6),1.57+.39*Math.sin(t*2),-10.7);
  W.reflexHalo.position.copy(W.reflex.position);
  if(!f.passedBell && (d>7.5 || t>8.5)){
    f.passedBell=true;G.setObjective(objective(f));
    G.toast('No oyen. Ocúltate tras la piedra. La oscuridad no basta.');
  }
  if(d>=31&&d<65&&!f.citySeen){
    f.citySeen=true;M.vista=5;
    G.toast('Distrito de los lavaderos · Escóndete para evitar que avisen a la otra orilla.');
  }
  M.vista=Math.max(0,(M.vista||0)-dt);
  let msg='';
  if(!f.passedBell)msg=t<2.8?'No oye la campana.':'Sigue el reflejo. Si se llena la barra, te perseguirá.';
  else if(d<9 && !P.crouch)msg=G.pad.active?'[○] Agáchate detrás del muro':G.touch?'Toca AGACHAR para ocultarte tras el muro':'[C] Agáchate detrás del muro';
  else if(M.vista)msg='Mira a la izquierda, al otro lado de los lavaderos.';
  else if(d<29 && !f.moonHint && d>14){f.moonHint=true;G.toast('Linterna a los ojos de cerca: solo ganarás unos segundos.');}
  else if(d>31 && d<62 && !f.villageHint){
    f.villageHint=true;G.toast('Apaga las luces para cortar los avisos. Busca la cabina bajo el ojo de piedra.');
  }
  if(f.passedBell && W.cutAt(P.pos.z) && !msg)msg='Sin luz · A corta distancia aún te ven';
  if(P.target)msg='';
  const level=E.light(),selfLight=P.flashOn||P.torchOn||P.nv||P.lighterOn;
  const phase=E.hunting?'hunt':E.watched?'seen':E.alarm?'search':'safe';
  if(E.striking)msg='¡Retrocede!';
  else if(E.hunting)msg='Corre tras una esquina. No te quedes ahí.';
  else if(E.watched)msg=selfLight?'Apaga tu luz y ponte a cubierto.':'Agáchate tras piedra o sal de su vista.';
  else if(E.alarm)msg='Te buscan. Cambia de escondite sin que te vean.';
  else if(M.phase==='search'||M.phase==='hunt')G.toast('Has despistado a la patrulla.');
  M.phase=phase;
  const visibility=level==='sombra'?'PENUMBRA':level==='expuesto'?'ILUMINADO':level==='luz'?'LUZ PROPIA':'OCULTO';
  const hud=$('hud').firstElementChild;
  const gaze=M.gaze,closing=gaze.phase==='warning',open=gaze.phase==='open';
  if(closing)msg='Se cierran los postigos. Apaga tu luz y quédate quieto.';
  if(open)msg=!gaze.visible?'A cubierto. Espera.':gaze.light?'Apaga tu luz. Te están viendo.':
    gaze.level>.03?'¡No te muevas!':'Puedes mirar. No des un paso.';
  const status=closing?'POSTIGOS':open?'TE MIRAN':E.hunting?'PERSECUCIÓN':E.watched?'TE VEN':E.alarm?'RASTREO':visibility;
  if(hud.textContent!==status)hud.textContent=status;
  if(document.body.dataset.sight!==phase)document.body.dataset.sight=phase;
  if(open || closing)document.body.dataset.sight=gaze.level>.5?'hunt':'seen';
  if(!msg && !M.auto && !P.target && M.available())msg=G.pad.active?'[R3] Grabar vídeo':G.touch?'SELFIE · Puedes grabar':'[V] Grabar vídeo';
  $('guide').textContent=msg;
  $('noise').firstChild.style.width=Math.round((open?gaze.level:E.exposure)*100)+'%';
  $('heard').style.opacity=E.hunting?1:0;
}
function actions(G,it){
  const f=G.flags,A=G.audio;
  if(!it.on)return;
  if(it.sector!==undefined)return G.world.flip(G,it);
  if(G.enemies.hunting)return G.toast('Pierde de vista a los vigías primero.');
  switch(it.id){
    case 'luna_tablas':{
      const P=G.player;
      if(!G.inv.has('hacha'))return G.toast('Necesitas un hacha. Busca el banco junto a la primera tapia.');
      if(P.cd>0||G.build)return;
      P.weapon='hacha';P.swing=1;P.cd=.84;P.nv=false;A.play('swing');
      const W=G.world;
      it.on=false;
      let t=0,hit=false;
      const split=dt=>{
        t+=dt;
        if(t<.27)return;
        if(!hit){
          A.play('bang',{pos:it.pos});A.play('crack',{pos:it.pos,vol:.54});P.shake=.21;
          hit=true;f.cacheOpen=true;
        }
        const u=Math.min(1,(t-.27)/.44);
        W.boards.position.y=.76-u*u*.69;W.boards.rotation.x=1.5*u;
        if(u>=1){G.updaters.delete(split);W.showFile(true);G.toast('Tras las tablas hay un parte de CANDIL.');}
      };
      G.updaters.add(split);break;
    }
    case 'film':
      f.film=true;it.on=false;G.taken.add(it.id);A.play('pickup');
      G.toast('Negativo de Harlan · La cabina puede revelarlo');break;
    case 'project': {
      A.play('pump',{p:.7});A.play('shelf',{vol:.53});
      f.project=true;G.setObjective(objective(f));
      const saved=G.moon.save();
      const last=f.film?'Harlan tira dos veces del cordel. La vigía cierra la compuerta aunque él sigue fuera.':'Los vigías cierran la compuerta desde dentro. Falta el negativo de una casa del este.';
      pausePanel(G,'CANDIL   /   16 MM',last+'\n\nTu caída abrió un paso desde la mina. Orienta los dos espejos del patio para cargar la batería de emergencia.',[
        ['Entrar en el patio'],['Volver a proyectar',()=>actions(G,it)]
      ]);
      filmStrip($('moonFilm'),!!f.film);
      if(!G.test)G.toast(saved?'Punto de control · Cabina':'No se ha podido guardar');
      break;
    }
    case 'west':case 'east':
      f[it.id]=true;it.on=false;G.taken.add(it.id);
      A.play('clack');A.play('shelf',{vol:.47});A.play('chime',{vol:.32});
      G.setObjective(objective(f)); G.toast(f.west&&f.east?'Carga completa. Solo un circuito.':'El haz desorienta a los vigías junto al espejo.');
      break;
    case 'seal':case 'send':{
      if(!f.west || !f.east)return G.toast('Falta orientar '+(!f.west&&!f.east?'los dos espejos':!f.west?'el espejo oeste':'el espejo este'));
      const seal=it.id==='seal';
      if(seal)A.play('closeCord',{vol:.96});
      pausePanel(G,seal?'01   /   COMPUERTA':'02   /   CORREO',
        seal?'Desde la mina dan dos tirones al cordel. Significa «Cierra aunque yo siga fuera».\n\nSi cierras, los infectados no entrarán en el pueblo. Tú te quedarás aquí. No habrá energía para enviar las pruebas.':'El tubo subirá el móvil'+(f.film?' y el negativo':'')+', pero no cabes tú. Sin batería, la compuerta seguirá abierta. Los infectados podrán entrar en el pueblo.',[
          ['Volver al patio'],[seal?'Cerrar la compuerta':'Enviar las pruebas',()=>{
            A.play(seal?'rumble':'elevator');
            if(seal)A.play('shut',{p:.55,vol:1.55});
            G.ending(seal?'oscuras':'prueba');
          }]
        ]);break;
    }
  }
}

export function moonEnd(kind,G){
  const f=G.flags;
  if(G.moon&&kind==='muerte')return ['OTRO DESAPARECIDO',
    'Una luz recorre los balcones del distrito. Cuando se enciende la última, las patrullas vuelven a sus puestos. Al otro lado de la sima, la ciudad sigue con su día.\n\nLa próxima vez, rompe la línea de visión y cambia de escondite antes de que registren el primero.'];
  if(kind==='oscuras'){
    const fate=G.player.bites
      ? 'Un vigía descubre la mordedura en tu brazo. Te encierran en la enfermería. Antes de irse, te ata un cordel a la muñeca.'
      : f.moonKills
        ? 'Has salvado el pueblo, pero no te perdonan la sangre derramada. Te quitan las armas y te dejan al cuidado de la compuerta. Te atan el cordel a la muñeca.'
        : 'Esa noche los Ojos de Luna te hacen sitio en su mesa. Al terminar, una mujer te lleva al puesto de guardia y te ata el cordel a la muñeca.';
    return ['A OSCURAS',
      'Bajas la compuerta de acero. Los infectados se quedan en la mina. El pueblo está a salvo y tú te has quedado bajo tierra, sin salida.\n\n'+
      'La batería se agota. Las luces se apagan. Tu móvil y las pruebas de CANDIL nunca llegarán a la superficie.\n\n'+fate+
      '\n\nHoras después, desde el lado de los infectados, alguien tira del cordel una sola vez.'+
      (G.notesRead.includes('luna_cordel')?' Ya conoces la señal: «Abre. Vuelvo a casa».':' En la pared lees lo que significa: «Abre. Vuelvo a casa».')];
  }
  if(kind==='prueba')return ['PRUEBA DE VIDA',
    'Algo golpea el buzón de la estación abandonada. Dentro hay un móvil cubierto de polvo blanco. '+
    (f.film?'La película que lo acompaña muestra a Harlan vivo en 1952, dos años después de su muerte oficial. El informe de CANDIL se desmorona.':'Sin el negativo de Harlan, en el condado nadie se pone de acuerdo sobre las imágenes.')+
    (G.notesRead.includes('luna_prueba')?' Entre las fotos hay una página firmada por Ruth. El nombre del ensayo está escrito encima de una huella de sangre.':'')+
    (G.vlogs?' Los vídeos de Rastro Oculto permiten identificar al dueño.':'')+
    '\n\nEn los últimos segundos, unas manos reconstruyen el muro piedra a piedra. A tu espalda se oye un chasquido. Corte.'];
}
