import * as THREE from 'three';
import { mat, glowTex } from './assets.js';

const V=THREE.Vector3, damp=THREE.MathUtils.damp, PI=Math.PI;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const at=(x,d)=>new V(x,0,-d);

// Máscara de hueso pulido y manto de tiras. Los ojos son geometría con
// prueba de profundidad, nunca iconos que delaten al guardián tras un muro.
function watcher(root,variant){
  const g=new THREE.Group(), spine=new THREE.Group(), head=new THREE.Group();
  root.add(g);g.add(spine);spine.add(head);head.position.set(0,1.81,.08);
  const robe=mat('denim_fabric_03',1,1,{color:[0x384657,0x48433a,0x39464c][variant],side:THREE.DoubleSide});
  const bone=mat('worn_plaster_wall',.16,.19,{color:0xe9e5d7,roughness:.72});
  const bindings=mat('weathered_plank_siding',.37,.28,{color:0x654632});
  const black=new THREE.MeshStandardMaterial({color:0x06080c,roughness:.32});
  const shade=new THREE.Mesh(new THREE.PlaneGeometry(1.84,1.24),new THREE.MeshBasicMaterial({map:glowTex(),color:0x000104,opacity:.93,transparent:true,depthWrite:false}));
  root.add(shade);shade.rotation.x=-PI/2;
  const eye=new THREE.MeshBasicMaterial({color:0xc2faff});
  function add(parent,geo,m,x,y,z){
    const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;parent.add(o);return o;
  }
  function oval(parent,m,x,y,z,sx,sy,sz) {
    const o=add(parent,new THREE.SphereGeometry(1,16,11),m,x,y,z);o.scale.set(sx,sy,sz);return o;
  }
  const arms=[],legs=[];
  const braid=mat('rusty_metal_02',.3,.27,{color:0xd19a64,metalness:.29});
  // Capucha estriada, collar de láminas y manto irregular sobre los hombros.
  const shroud=new THREE.CylinderGeometry(.169,.432,.49,42,6,true);
  const hv=shroud.attributes.position;
  for(let i=0;i<hv.count;i++){
    const a=Math.atan2(hv.getX(i),hv.getZ(i)),f=1+.086*Math.sin(13*a);
    hv.setXYZ(i,hv.getX(i)*f,hv.getY(i)+.08*Math.sin(3*a),hv.getZ(i)*f*.69);
  }
  shroud.computeVertexNormals();add(spine,shroud,robe,0,1.52,0);
  for(let i=0;i<3;i++) {
    const chain=add(spine,new THREE.TorusGeometry(.267+.022*i,.009,5,30),braid,0,1.55-.044*i,.024);
    chain.rotation.x=1.14;chain.scale.y=.91;
  }
  oval(spine,robe,0,1.22,0,.32,.49,.221);
  oval(spine,robe,0,1.49,-.05,.43,.224,.254);
  oval(head,robe,0,.023,-.035,.243,.319,.228);
  oval(head,bone,0,-.015,.082,.189,.251,.151);
  oval(head,black,0,-.119,.223,.022,.061,.011);
  for(const s of [-1,1]){
    const x=s*.083;
    const ring=add(head,new THREE.TorusGeometry(.078,.008,6,26),braid,x,.019,.225);
    ring.rotation.y=.23*s;
    for(let i=0;i<4;i++){
      const ray=add(head,new THREE.ConeGeometry(.012,.115,6),braid,s*(.122+i*.024),.126-i*.039,.189-i*.017);
      ray.rotation.z=-s*(.47+.31*i);
    }
    oval(head,black,x,.016,.214,.086,.073,.035).rotation.z=s*.2;
    oval(head,eye,x,.024,.241,.052,.049,.015);
    oval(head,black,x,.024,.255,.011,.035,.01);
    const arm=new THREE.Group(),fore=new THREE.Group(),leg=new THREE.Group();
    arm.position.set(s*.342,1.517,0);spine.add(arm);arm.add(fore);fore.position.y=-.431;
    oval(arm,robe,0,-.18,0,.118,.307,.139);
    add(fore,new THREE.CylinderGeometry(.076,.047,.46,10),bone,0,-.204,0);
    add(fore,new THREE.CylinderGeometry(.065,.059,.096,10),bindings,0,-.365,0);
    oval(fore,bone,0,-.475,.018,.048,.095,.073);
    for(let i=0;i<4;i++)oval(fore,bone,0,-.57+Math.abs(i-1.6)*.012,(i-1)*.031,.02,.092,.018).rotation.z=-s*.18;
    leg.position.set(s*.151,.91,0);g.add(leg);
    oval(leg,robe,0,-.405,0,.107,.48,.126);
    oval(leg,bindings,0,-.832,.05,.101,.082,.19);
    arms.push({arm,fore,s});legs.push({leg,s});
  }
  const mantle=new THREE.CylinderGeometry(.265,.425,1.09,36,6,true);
  const p=mantle.attributes.position;
  for(let i=0;i<p.count;i++){
    const a=Math.atan2(p.getX(i),p.getZ(i)),f=1+.088*Math.cos(12*a);
    p.setXYZ(i,p.getX(i)*f,p.getY(i)+(p.getY(i)<-.48?.09*Math.sin(7*a):0),p.getZ(i)*.78*f);
  }
  mantle.computeVertexNormals();add(spine,mantle,robe,0,.98,-.055);
  add(spine,new THREE.TorusGeometry(.29,.034,6,26),bindings,0,1.16,-.02).rotation.x=PI/2;
  const badge=add(spine,new THREE.TorusGeometry(.087,.012,6,24),bone,0,1.37,.249);
  badge.scale.y=.57;
  if(variant===2) add(head,new THREE.TorusGeometry(.292,.021,7,30),bindings,0,.081,-.18);
  let stride=0, fall=0,gesture=0;
  return {g,pose(e,t,dt,step){
    const panic=e.state==='hunt', dead=e.state==='dead', blind=e.blind>0;
    stride+=step*6;
    gesture=damp(gesture,blind||e.signal>0||e.detect>.12||e.bite>.62?1:0,9,dt);
    if(dead)fall=Math.min(1,fall+dt*1.94);
    shade.position.copy(e.pos).setY(.038);
    g.position.copy(e.pos);g.position.y=.23*fall;
    g.rotation.set(-fall*1.56,e.yaw,0,'YXZ');
    spine.position.y=.018*Math.sin(t*2.7)+Math.abs(Math.sin(stride))*.037;
    spine.rotation.x=blind?-.3:panic?.21:.07;
    head.rotation.x=(blind?-.24:.085)+.054*Math.sin(t*2);
    head.rotation.y=e.look;
    eye.color.setHex(dead||blind?0x101215:panic?0xff6532:e.detect>.14?0xffce81:0xb9f9ff);
    for(const {leg,s} of legs)leg.rotation.x=s*Math.sin(stride)*(panic?.52:.32);
    for(const {arm,fore,s} of arms){
      arm.rotation.z=s*(.129+.06*Math.sin(t*1.8+s)+.28*gesture);
      arm.rotation.x=-s*.25*Math.sin(stride)-.31*gesture;
      fore.rotation.x=-.19-.11*Math.sin(t*2+s)-gesture*(blind?1.99:1.55);
      fore.rotation.z=-s*gesture*.72;
    }
  }};
}

export function makeWatch(G,W) {
  const P=G.player,A=G.audio;
  const E={list:[],hunting:false,nearest:99,alarm:0,exposure:0,hear(){}};
  // Solape en la entrada al pueblo: el segundo vigía puede presenciar
  // una baja o encontrar al compañero al hacer la ronda.
  const routes=[[[1,12],[5.3,12],[5.3,17],[-2,17],[-3.4,22],[-4.7,25],[1.6,29.3],[1,35.6],[-3,33.4],[2,28.5],[-3.4,22]],
    [[-4.9,40],[-4.9,52],[.3,56.5],[5,46],[4.5,35],[0,34],[-9,40]],
    [[-4,75],[-9,72],[1,78],[7,81],[3,89],[-6,90],[-5,84]]];
  for(let i=0;i<routes.length;i++){
    const route=routes[i].map(([x,d])=>at(x,d));
    const e={id:'vigia'+i,pos:route[0].clone(),yaw:0,look:0,state:'patrol',route,cursor:1,
      detect:0,blind:0,immune:0,bite:0,signal:0,last:new V(),hp:100,path:[],seen:new Set(),actor:watcher(W.root,i),
      pathTime:0,wait:0,foot:0,search:0,signalSent:false};
    e.actor.pose(e,0,0,0);E.list.push(e);
  }
  const observes=(e,pos,h=1.18,range=14)=>{
    if(e.state==='dead'||e.blind>0)return false;
    const dx=pos.x-e.pos.x,dz=pos.z-e.pos.z,l=Math.hypot(dx,dz),a=e.yaw+e.look;
    if(l>range || l>.45 && (Math.sin(a)*dx+Math.cos(a)*dz)<.643*l)return false;
    return W.clear(e.pos.x,1.8,e.pos.z,pos.x,h,pos.z);
  };
  const revealed=()=>P.flashOn || P.torchOn || W.sunStripe(P.pos.x,P.pos.z);
  const shaded=()=>W.cutAt(P.pos.z) && !revealed() && !P.nv && !P.lighterOn;
  const exposed=e=>{
    const range=revealed()?24:P.nv||P.lighterOn?16:shaded()?8:14;
    return [P.eyeCur,P.eyeCur*.69,P.eyeCur*.51].some(y=>observes(e,P.pos,y,range));
  };
  E.visible=exposed;
  E.canHit=(e,dir,range)=>{
    const y=P.eyeCur;
    return [1.8,1.32,.93].some(h=>{
      const dx=e.pos.x-P.pos.x,dz=e.pos.z-P.pos.z,dy=h-y;
      if(range>3 && Math.abs(dir.y-dy/Math.hypot(dx,dy,dz))>.25)return false;
      return W.clear(P.pos.x,y,P.pos.z,e.pos.x,h,e.pos.z);
    });
  };
  const investigate=(e,pos)=>{
    e.state='search';e.search=7;e.last.copy(pos);e.pathTime=0;e.detect=.28;e.wait=0;
  };
  function alert(e,pos){
    if(e.state!=='hunt'){
      if(E.list.filter(w=>w.state==='hunt').length>=2){
        investigate(e,pos);return;
      }
      e.signal=.87;e.signalSent=false;e.pathTime=0;e.wait=0;
      A.play('tension',{vol:.25});
    }
    e.state='hunt';e.detect=1;e.last.copy(pos);e.search=7;
  }
  E.stun=(e,s)=>{if(e.state==='dead')return; e.blind=s;e.immune=s+4;e.detect=0;e.state='search';e.last.copy(e.pos);e.search=6;};
  E.damage=(e,n,how={})=>{
    if(e.state==='dead')return;
    const hidden=!exposed(e) && e.state!=='hunt';
    if(how.by==='hacha' && hidden)n=150;
    e.hp-=n;
    G.gore.burst(e.pos.clone().setY(1.3),0,1,7,1.9);
    if(e.hp>0){if(exposed(e))alert(e,P.pos);else investigate(e,e.pos);return;}
    e.state='dead';e.detect=0;e.signal=0;
    A.play('thud',{pos:e.pos,vol:.74});
    G.flags.kills=(G.flags.kills||0)+1;
    const st=G.flags.st,by=how.by||'tiro'; if(st)st.por[by]=(st.por[by]||0)+1;
    G.flags.moonKills=(G.flags.moonKills||0)+1;
    // Sólo un testigo con ángulo y línea de visión válidos conoce al atacante.
    let witness=false;
    for(const w of E.list)if(w!==e && observes(w,e.pos)){
      witness=true;
      w.seen.add(e.id);
      if(exposed(w))alert(w,P.pos);else investigate(w,e.pos);
    }
    if(!G.flags.firstWitness && witness){
      G.flags.firstWitness=true;G.toast('Otro vigía ha visto caer a su compañero.');
    }else if(!witness && hidden && !G.flags.firstHidden){
      G.flags.firstHidden=true;G.toast('Sin testigos. Si encuentran el cuerpo, registrarán la zona.');
    }
  };
  function move(e,dest,speed,dt){
    if(e.pathTime<=0){
      e.path=W.path(e.pos.x,e.pos.z,dest.x,dest.z);e.pathTime=.42;
    }
    let p=e.path[0];
    while(p && distance(p,e.pos)<.11){e.path.shift();p=e.path[0];}
    if(!p)return 0;
    const d=distance(p,e.pos),dx=(p.x-e.pos.x)/d,dz=(p.z-e.pos.z)/d;
    const diff=turn(e.yaw,Math.atan2(dx,dz));
    e.yaw+=diff*Math.min(1,dt*6.2);
    const step=Math.min(d,speed*dt*Math.max(.12,Math.cos(diff)));
    const x=e.pos.x+dx*step,z=e.pos.z+dz*step;
    if(W.blocked(x,z,.24)){e.pathTime=0;return 0;}
    e.pos.set(x,0,z); e.foot+=step;
    if(e.foot>.69){e.foot=0;A.play('stepsoft',{pos:e.pos,vol:.73,p:.65});}
    return step;
  }
  function sense(e,l,dt){
    if(e.blind>0)return;
    const beam=P.flashOn && l<6.2 && P.spot.intensity>3 &&
      P.dir().dot(e.pos.clone().setY(1.81).sub(G.camera.position).normalize())>.963;
    const flare=P.flares.find(f=>observes(e,f.m.position,f.m.position.y,19));
    const visible=exposed(e);
    const sunlight=W.mirrors.some(m=>m.ray.visible && distance(m.pivot.position,e.pos)<3.8);
    if(e.immune<=0 && (beam && visible || sunlight || flare && distance(flare.m.position,e.pos)<3.7)){
      E.stun(e,1.9);A.play('rattle',{pos:e.pos,vol:.55});
      if(!G.flags.firstDazzle){G.toast('Se cubre los ojos. ¡Muévete!');G.flags.firstDazzle=true;}
      return;
    }
    if(visible){
      const seconds=l<2.1 ? .42 : revealed() ? .65 : (P.crouch ? 1.46 : 1.04)*(shaded()?1.33:1);
      e.detect=Math.min(1,e.detect+dt*(1+.11*(G.flags.diff||0))/seconds);
      if(e.detect>=1) alert(e,P.pos);
      else {
        const a=Math.atan2(P.pos.x-e.pos.x,P.pos.z-e.pos.z);
        e.yaw+=turn(e.yaw,a)*Math.min(1,dt*4);
      }
    }else{
      if(e.state==='hunt')investigate(e,e.last);
      e.detect=Math.max(0,e.detect-.55*dt);
      if(flare && e.flare!==flare){
        investigate(e,flare.m.position);e.flare=flare;
      }
      if(e.state==='patrol'){
        for(const b of E.list)if(b.state==='dead'&&!e.seen.has(b.id)&&observes(e,b.pos,.28)){
          e.seen.add(b.id);investigate(e,b.pos);
          if(!G.flags.firstBody){G.flags.firstBody=true;G.toast('Han encontrado un cuerpo.');}
          break;
        }
        for(const p of P.proj)if(!p.flare && !e.seen.has(p.m.uuid) && observes(e,p.m.position,p.m.position.y)){
          e.seen.add(p.m.uuid);investigate(e,p.m.position);break;
        }
      }
    }
    if(e.signal>0 && e.signal<.5 && !e.signalSent){
      e.signalSent=true;
      for(const w of E.list)if(w!==e && w.state!=='hunt' && observes(w,e.pos,1.65,19)) investigate(w,e.last);
    }
    if(e.state==='hunt' && visible && l<1.58 && e.bite<=0){
      e.bite=1.38;P.hurt(20+4*(G.flags.diff||0));A.play('swing',{pos:e.pos});
    }
  }

  E.update=(dt,t)=>{
    if(G.state!=='play'||!P.alive)return;
    E.hunting=false;E.nearest=99;E.alarm=0;E.exposure=0;
    for(const e of E.list){
      if(e.state==='dead'){e.actor.pose(e,t,dt,0);continue;}
      for(const k of ['blind','immune','signal','bite','pathTime','wait','search'])e[k]=Math.max(0,e[k]-dt);
      if(!G.flags.passedBell && e===E.list[0]){
        e.look=0;e.yaw=G.moon.time<2.9?PI/2:Math.atan2(W.reflex.position.x-e.pos.x,W.reflex.position.z-e.pos.z);
        e.actor.pose(e,t,dt,0);continue;
      }
      const l=distance(e.pos,P.pos);E.nearest=Math.min(E.nearest,l);
      e.look=e.state==='patrol'?.32*Math.sin(t*1.35+e.cursor):e.state==='search'?.65*Math.sin(t*2.9):0;
      sense(e,l,dt);
      let step=0;
      if(e.blind<=0 && e.signal<.53){
        if(e.state==='hunt'){
          E.hunting=true;
          if(l>1.21) step=move(e,e.last,3.38,dt);
        } else if(e.state==='search'){
          E.alarm=1;
          if(e.search<=0){e.state='patrol';e.pathTime=0;}
          else if(distance(e.pos,e.last)>.73)step=move(e,e.last,1.64,dt);
          else e.yaw+=dt*.78;
        }else if(!e.wait && e.detect<.12){
          const p=e.route[e.cursor];
          if(distance(e.pos,p)<.65){
            e.cursor=(e.cursor+1)%e.route.length;e.wait=1.22;e.pathTime=0;
          }else step=move(e,p,1.14,dt);
        }
      }
      E.exposure=Math.max(E.exposure,e.detect);
      e.actor.pose(e,t,dt,step);
      for(const tr of G.traps){
        if(tr.cool>0||tr.dead||!tr.hit(e.pos))continue;
        if(tr.type==='latas'){A.play('cans',{pos:tr.pos});tr.cool=4;continue;}
        tr.dead=true;tr.obj.removeFromParent();
        if(tr.type==='flash'){
          const src=tr.load.position;
          W.discharge(src);A.play('clack',{pos:src,p:1.6});A.play('flick',{pos:src,p:.76});
          for(const w of E.list){
            if(w===e || observes(w,src,.48,5))E.stun(w,4);
          }
          G.toast('Destello · Cuatro segundos para pasar.');
        }else if(tr.type==='dinamita')G.explode(tr.pos);else E.damage(e,120,{by:'trampa'});
        break;
      }
    }
    G.traps=G.traps.filter(tr=>{tr.cool=Math.max(0,tr.cool-dt);if(tr.dead)tr.off();return !tr.dead;});
  };
  return E;
}
