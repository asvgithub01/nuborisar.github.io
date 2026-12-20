// Circuitos de alumbrado y enclaves de la historia del cordel.
import * as THREE from 'three';
import { boxUV, canvasTex } from './assets.js';
import { mulberry } from './util.js';

const zones=['muro','pueblo','patio'];
const section=d=>d<31?0:d<65?1:2;
export function circuits(W){
  const lamps=zones.map(()=>({lights:[],sprites:[],material:new THREE.MeshBasicMaterial({color:0xffb467})}));
  const switches=[],lit=new THREE.Color(0xff9b45).multiplyScalar(1.55),black=new THREE.Color(0x191c1e);
  let mask=0;
  W.cutAt=z=>!!(mask & (1<<section(-z)));
  W.powerAt=d=>lamps[section(d)];
  W.connect=(d,light)=>W.powerAt(d).lights.push([light,light.intensity]);
  W.glow=(d,sprite)=>W.powerAt(d).sprites.push([sprite,sprite.material.opacity]);
  W.breakers=switches;
  W.powerUpdate=(flags,dt)=>{
    mask=flags.blackout||0;
    for(const [index,c] of lamps.entries()){
      const off=!!(mask & (1<<index));
      c.level=dt?THREE.MathUtils.damp(c.level??1,off?0:1,12,dt):off?0:1;
      c.material.color.copy(black).lerp(lit,c.level);
      for(const [l,p] of c.lights)l.intensity=p*(.025+c.level*.975);
      for(const [s,p] of c.sprites)s.material.opacity=p*c.level;
    }
    for(const {handle,index,it} of switches){
      const off=!!(mask & (1<<index));
      handle.rotation.x=(.5-lamps[index].level)*1.38;
      it.label=(off?'Encender':'Apagar')+' luces del '+zones[index];
    }
  };
  W.flip=(G,it)=>{
    G.flags.blackout=(G.flags.blackout||0)^(1<<it.sector);
    mask=G.flags.blackout;
    G.audio.play('pump',{p:.83,pos:it.pos});G.audio.play('flick',{p:.69});
    G.toast(mask&(1<<it.sector)?'Luces apagadas · A corta distancia aún te ven.':'Luces encendidas · Los vigías te ven desde más lejos.');
  };
}

export function evidence(W,{block,mesh,add,root,iron,timber,black,silver,interact,textSign}){
  const R=mulberry(92052),pi=Math.PI;
  const tag=(str,x,y,d,w,h)=>textSign(str,x,y,d,w,h,true,R);
  const brass=new THREE.MeshStandardMaterial({color:0xb08959,roughness:.43,metalness:.4});
  const red=new THREE.MeshStandardMaterial({color:0x9c301a,roughness:.6});
  const grip=new THREE.MeshBasicMaterial({color:0xffb749});
  const rope=new THREE.MeshStandardMaterial({color:0x8e482c,roughness:.96});
  const page=new THREE.MeshStandardMaterial({map:canvasTex(256,320,c=>{
    c.fillStyle='#d9bf92';c.fillRect(0,0,256,320);
    c.fillStyle='#8c2715';c.fillRect(23,29,133,8);c.fillRect(23,40,78,4);
    for(let i=0;i<24;i++){c.fillStyle='#291807aa';if(i%6)c.fillRect(23,56+9*i,122+R()*84,2);}
    c.strokeStyle='#9d2618';c.lineWidth=4;c.strokeRect(146,235,84,38);
    c.fillStyle='#801709';c.font='bold 15px monospace';c.fillText('CANDIL',159,260);
    for(let i=0;i<710;i++){c.fillStyle='#41241122';c.fillRect(R()*256,R()*320,R()*4,2);}
  })});
  const dot=(o,y=.22)=>{
    const glow=new THREE.Sprite(W.glintMat);glow.scale.setScalar(.135);
    glow.position.set(.13,y,.06);o.add(glow);
  };
  function paper(id,label,x,y,d){
    const sheet=mesh(new THREE.PlaneGeometry(.354,.443),page,x,y,d);
    sheet.rotation.z=-.055;dot(sheet,.15);
    add(new THREE.SphereGeometry(.017,8,6),brass,x,y+.188,d-.01);
    const it=interact(id,x,y,d-.065,label,2.38);
    Object.assign(it,{kind:'note',note:id,keep:true});
    return it;
  }
  // Cuadros de dos posiciones en la cara del muro accesible desde la entrada.
  for(const [x,d] of [[4.29,7.53],[-1.42,14.4],[-5,35.28],[5,53.27],[-3.14,64.3],[4.5,76.26]]){
    const index=d===64.3?2:section(d);
    block(iron,x,1.43,d,.62,.94,.18);
    block(black,x,1.43,d-.103,.5,.81,.029);
    block(iron,x,2.086,d,.043,.48,.04);
    tag('LUZ  /  '+zones[index].toUpperCase(),x,1.71,d-.13,.46,.126);
    for(const s of [-1,1])block(brass,x+s*.185,1.35,d-.154,.052,.44,.066);
    for(let i=0;i<3;i++)block(silver,x+.076*(i-1),1.094,d-.123,.046,.017,.01);
    const handle=new THREE.Group();handle.position.set(x,1.35,-d+.18);root.add(handle);
    mesh(boxUV(.058,.058,.248),brass,0,0,-.116,handle);
    mesh(new THREE.CylinderGeometry(.052,.052,.302,12).rotateZ(pi/2),grip,0,0,-.23,handle);
    const it=interact('luz_'+d,x,1.39,d-.27,'Alumbrado',2.52);
    it.sector=index;W.breakers.push({handle,index,it});
  }
  // Banco ante la primera tapia. No afecta al paso lateral del tutorial.
  block(timber,-1.67,.773,4.92,1.53,.125,.68);
  W.solid(-1.67,4.92,1.53,.68,.84);
  for(const x of [-2.26,-1.08])block(iron,x,.371,4.92,.1,.74,.56);
  tag('H. WELLS  /  1950',-1.67,.78,4.57,1.06,.118);
  const axe=interact('luna_hacha',-1.67,.99,4.86,'Coger el hacha de Harlan',2.36);
  const hook=new THREE.Group();hook.position.set(-1.67,.853,-4.88);hook.rotation.y=1.19;root.add(hook);dot(hook,.13);hook.scale.setScalar(1.33);
  Object.assign(axe,{kind:'pickup',item:'hacha',n:1,obj:hook});
  block(timber,1.66,.814,5.225,.91,.72,.125);
  paper('luna_ruth','Leer la carta de Ruth',1.66,.828,5.145);
  tag('R.  /  1952',1.67,1.136,5.15,.52,.094);
  paper('luna_cordel','Leer los apuntes de Harlan',.64,1.18,14.34);
  // Los seis cuencos cosidos del relato de Ruth, frente al segundo lavadero.
  // El alambre continúa por ambos lados de la grieta de la primera pieza.
  const clay=new THREE.MeshStandardMaterial({color:0xb98460,roughness:.88,side:THREE.DoubleSide});
  const bowl=[[.001,0],[.086,0],[.128,.059],[.147,.12],[.133,.128],[.094,.06],[.001,.035]];
  const profile=bowl.map(v=>new THREE.Vector2(...v));
  for(let i=0;i<6;i++){
    const u=-11.47+i*.566,z=38+.044*Math.sin(i*2),y=1.301;
    add(new THREE.LatheGeometry(profile,20),clay,u,y,z);
    add(new THREE.TorusGeometry(.144,.009,6,20),brass,u,y+.121,z,pi/2);
    if(i===2){
      block(black,u,y+.069,z-.118,.008,.127,.013,.42,0,.06);
      for(let j=0;j<3;j++)block(brass,u,y+.05+.028*j,z-.119-.013*j,.056,.009,.014,0,0,.09);
    }
  }
  // Sello del ensayo. Los tablones se rompen con el hacha, sin gastar el arma.
  const x=-9.76,d=43.59;
  block(iron,x,.79,d,1.28,.94,.113);
  block(black,x,.79,d-.062,1.12,.8,.026);
  tag('CANDIL   /   06',x,1.133,d-.084,.93,.144);
  W.file=paper('luna_prueba','Leer el parte del ensayo 06',x,.759,d-.112);
  W.file.on=false;
  // Marcas de un hachazo antiguo. En la madera más reciente alguien ha
  // cortado cinco cabos y ha dejado uno anudado a la anilla.
  for(let i=0;i<5;i++){
    const u=x-.45+i*.151,len=.13+R()*.17;
    add(new THREE.CylinderGeometry(.012,.009,len,6),rope,u,.31-len*.5,d-.14,0,0,.11*R());
    for(const s of [-1,1])block(rope,u+s*.01,.31-len,d-.14,.008,.041,.009,0,0,s*.42);
  }
  const boards=W.boards=new THREE.Group();root.add(boards);boards.position.set(x,.76,-d+.17);
  for(const s of [-1,1]){
    const plank=mesh(boxUV(1.27,.241,.077),timber,0,0,s*.044,boards);
    plank.rotation.z=s*.401;
    for(const side of [-1,1])mesh(new THREE.CylinderGeometry(.024,.024,.021,8).rotateX(pi/2),iron,.52*side,0,-.049,plank);
  }
  dot(boards,.04);
  W.cache=interact('luna_tablas',x,.832,d-.27,'Arrancar las tablas con el hacha',2.47);
  // El cordel pasa por una anilla vieja. Un segundo anillo, pequeño, es de boda.
  for(const [cx,y,depth] of [[x+.47,.743,d-.31],[-2.65,1.41,93.31],[.05,1.2,14.34]]){
    add(new THREE.TorusGeometry(.117,.014,7,30),iron,cx,y,depth);
    add(new THREE.TorusGeometry(.041,.009,7,24),brass,cx,y-.143,depth-.025);
    for(const s of [-1,1])add(new THREE.CylinderGeometry(.01,.012,y-.173,6),rope,cx+s*.025,(y-.173)/2,depth-.041,0,0,s*.049);
    for(let i=0;i<2;i++)add(new THREE.TorusGeometry(.032,.009,5,12),red,cx,y-.242-i*.09,depth-.041,pi/2);
  }
  W.showFile=opened=>{boards.visible=W.cache.on=!opened;W.file.on=!!opened;};
  W.showFile(false);
}
