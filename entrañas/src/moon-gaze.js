import { A } from './assets.js';
import * as THREE from 'three';
import { mulberry } from './util.js';

// Los postigos: dos avisos, un intervalo de inmovilidad y un respiro.
// Los habitantes no oyen ni atraviesan paredes. La ronda acude al último
// punto señalado, no a la posición actual de Dani.
// Versión de distancia del vigía v3, sin arma, con el origen en la mirada.
export function resident(){
  return A.glb['luna-sombra'].scene.children[0].geometry;
}

export function makeGaze(G,M,W,E){
  const P=G.player,A=G.audio,R=mulberry(195205);
  const eyes=[],look=new THREE.Object3D();
  for(const s of [-1,1])for(let i=0;i<12;i++){
    const d=27.75+i*3.5;
    const count=i===5?3:1+Math.floor(R()*2.5);
    for(let k=0;k<count;k++){
      const offset=(k-(count-1)/2)*.62+R()*.33-.16;
      eyes.push([s*(23.13+R()*.54),.91+R()*.56,-d+offset,s]);
    }
  }
  for(const [x,y,z] of W.shutters)eyes.push([x,y,z,0]);
  const glint=new THREE.MeshBasicMaterial({color:0xb6e5ff,fog:false});
  const black=new THREE.MeshBasicMaterial({color:0x010407});
  const masks=new THREE.InstancedMesh(resident(),black,eyes.length);
  const sparks=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,5),glint,eyes.length*2);
  W.root.add(masks,sparks);
  for(const m of [masks,sparks])m.visible=m.frustumCulled=false;
  const gaze=M.gaze=W.gaze={phase:'idle',dim:0,level:0,wait:4,age:0,grace:0};
  const {smoothstep,damp}=THREE.MathUtils;
  const start=()=>{
    gaze.phase='warning';gaze.age=0;gaze.level=0;
    A.play('shutter',{p:.85});
  };
  const end=(alarm=false)=>{
    gaze.phase='idle';gaze.wait=alarm?28:18+R()*12;gaze.age=gaze.level=0;
    sparks.visible=masks.visible=false;
  };
  // Sólo el mirador de prueba puede forzar el ciclo. Usa las mismas reglas.
  gaze.demo=()=>{end();gaze.wait=.9;gaze.grace=1.6;};
  let lx=0,lz=0;
  const ivory=new THREE.Color(0xffe6c1),cold=new THREE.Color(0x9bdcff),tint=new THREE.Color();
  const traits=eyes.map(()=>[R(),R(),R(),R()]);
  function showFaces(open){
    let n=0,visible=false;
    for(const [x,y,z,s] of eyes){
      if(!s && (P.pos.z<z || Math.abs(P.pos.x-x)>1.86*(P.pos.z-z)))continue;
      // El límite navegable del barranco (x=16) no es un muro óptico.
      // Recortar el rayo allí y comprobar también la altura del pretil.
      const k=s?(s*15.97-P.pos.x)/(x-P.pos.x):1;
      const u=P.pos.x+k*(x-P.pos.x),v=P.pos.z+k*(z-P.pos.z);
      const h=P.eyeCur+k*(y-P.eyeCur);
      if(!visible && Math.abs(z-P.pos.z)<(s?13:10) &&
        (!s || h>(Math.abs(v+47.5)<2.5?.71:1.13)) &&
        W.clear(P.pos.x,P.eyeCur,P.pos.z,u,h,v))visible=true;
      const a=s?Math.atan2(P.pos.x-x,P.pos.z-z):0;
      const c=Math.cos(a),b=Math.sin(a);
      const [lean,width,iris,delay]=traits[n/2];
      const scale=s?1:.76;
      look.rotation.y=a;
      const lid=open*smoothstep(gaze.age,2.61+delay*.52,2.79+delay*.52);
      const tilt=(lean-.5)*.37;
      look.position.set(x,y,z);
      look.rotation.order='YXZ';look.rotation.z=tilt;
      look.scale.set(.84+.31*width,s?(y+.46)/1.44:.34,1).multiplyScalar(scale);
      look.updateMatrix();masks.setMatrixAt(n/2,look.matrix);
      tint.copy(ivory).lerp(cold,iris).multiplyScalar(lid*(.24+.69*iris));
      for(const side of [-1,1]){
        const size=s?.026:.019;
        sparks.setColorAt(n,tint);
        look.position.set(x+(b*.158+side*c*.066)*scale,y+.061*side*tilt,z+(c*.158-side*b*.066)*scale);
        look.scale.set(size,.72*size*lid,size*.62);
        look.updateMatrix();sparks.setMatrixAt(n++,look.matrix);
      }
    }
    for(const m of [masks,sparks]){
      m.count=m===masks?n/2:n;m.visible=true;m.instanceMatrix.needsUpdate=true;
    }
    if(sparks.instanceColor)sparks.instanceColor.needsUpdate=true;
    glint.color.setHex(0xc9f0ff).multiplyScalar((1.9+gaze.level*3)*open);
    return visible;
  }
  gaze.update=dt=>{
    gaze.grace=Math.max(0,gaze.grace-dt);
    const d=-P.pos.z,inStreet=d>32&&d<62;
    if(!inStreet || E.hunting || E.watched || E.alarm || !P.alive){
      if(gaze.phase!=='idle')end();
      gaze.dim=damp(gaze.dim,0,6,dt);return;
    }
    if(gaze.phase==='idle'){
      gaze.dim=damp(gaze.dim,0,4,dt);
      if(d<34 || d>60 || G.build || G.inv.isOpen || G.selfie)return;
      gaze.wait-=dt;
      if(gaze.wait>0)return;
      start();
    }
    const last=gaze.age;
    gaze.age+=dt;
    const t=gaze.age;
    if(last<1.6 && t>=1.6)A.play('shutter',{p:.62});
    gaze.dim=smoothstep(t,.06,2.54);
    const dist=Math.hypot(P.pos.x-lx,P.pos.z-lz);
    lx=P.pos.x;lz=P.pos.z;
    if(t<2.6)return;
    if(last<2.6)A.play('heart',{vol:.75});
    if(t>7.1){
      G.toast('Han abierto los postigos. Muévete.');
      A.play('stepwood',{p:.6});gaze.grace=2.4;end();return;
    }
    gaze.phase='open';
    gaze.visible=showFaces(smoothstep(t,2.59,2.85));
    gaze.light=P.flashOn||P.torchOn||P.lighterOn||P.nv;
    const moving=dist>dt*.19 || P.swing>0;
    const gain=gaze.visible && (gaze.light||moving);
    gaze.level=THREE.MathUtils.clamp(gaze.level+dt*(gain?(gaze.light?1.32:1.04):-.74),0,1);
    if(gaze.level>=1){
      const response=E.signalStreet(P.pos);
      A.play('shutter',{p:1.21});A.play('tension',{vol:.38});
      G.toast(response?'Te han señalado. Cambia de escondite.':'Las ventanas se han cerrado. Nadie responde.');
      end(true);
    }
  };
}
