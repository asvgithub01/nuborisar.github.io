import * as THREE from 'three';
import { watcher, BLUE, BLACK } from './moon-actor.js';

const V=THREE.Vector3, PI=Math.PI;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const at=(x,d)=>new V(x,0,-d);

export function makeWatch(G,W) {
  const P=G.player,A=G.audio;
  const E={list:[],hunting:false,nearest:99,alarm:0,exposure:0,hear(){}};
  // Solape en la entrada al pueblo: el segundo vigía puede presenciar
  // una baja o encontrar al compañero al hacer la ronda.
  const routes=[[[1,12],[5.3,12],[5.3,17],[-2,17],[-3.4,22],[-4.7,25],[1.6,29.3],[1,35.6],[-3,33.4],[2,28.5],[-3.4,22]],
    [[-4.9,40],[-4.9,47.5],[5,47.5],[-4.9,47.5],[-4.9,52],[.3,56.5],[5,46],[4.5,35],[0,34],[-9,40]],
    [[-4,75],[-9,72],[1,78],[7,81],[3,89],[-6,90],[-5,84]]];
  for(let i=0;i<routes.length;i++){
    const type=i===0?BLUE:BLACK;
    const route=routes[i].map(([x,d])=>at(x,d));
    const e={id:'vigia'+i,pos:route[0].clone(),yaw:0,look:0,state:'patrol',route,cursor:1,
      detect:0,blind:0,immune:0,bite:0,signal:0,last:new V(),type,hp:type.hp,path:[],seen:new Set(),actor:watcher(W.root,type),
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
  E.light=()=>revealed()?'expuesto':P.nv||P.lighterOn?'luz':shaded()?'sombra':'normal';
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
    const lost=e.state==='hunt';
    e.state='search';e.search=lost?10:7;e.last.copy(pos);e.pathTime=0;e.detect=lost?.64:.23;e.wait=0;
  };
  E.signalStreet=pos=>{
    const patrol=E.list.filter(e=>e.hp>0 && !e.blind && e.state==='patrol' &&
      e.pos.z>-65 && distance(pos,e.pos)<33)
      .sort((a,b)=>distance(pos,a.pos)-distance(pos,b.pos));
    // Sin corriente se pierde el relevo entre puestos; sólo acude la ronda local.
    const active=patrol.slice(0,W.cutAt(pos.z)?1:2);
    for(const e of active){
      investigate(e,pos);e.search=13;e.signal=.65;e.signalSent=true;
    }
    G.flags.moonAlerts=(G.flags.moonAlerts||0)+1;
    E.alarm=active.length?1:0;
    return active.length;
  };
  function alert(e,pos){
    if(e.state!=='hunt'){
      if(E.list.filter(w=>w.state==='hunt').length>=2){
        investigate(e,pos);return;
      }
      if(!E.list.some(w=>w.state==='hunt')){
        G.flags.moonAlerts=(G.flags.moonAlerts||0)+1;
      }
      e.signal=.87;e.signalSent=false;e.pathTime=0;e.wait=0;
      A.play('tension',{vol:.25});
    }
    e.state='hunt';e.detect=1;e.last.copy(pos);e.search=7;
  }
  E.stun=(e,s)=>{if(e.state==='dead')return; e.signal=e.bite=0;e.blind=s;e.immune=s+4;e.detect=0;e.state='search';e.last.copy(e.pos);e.search=6;};
  E.damage=(e,n,how={})=>{
    if(e.state==='dead')return;
    const hidden=!exposed(e) && e.state!=='hunt';
    if(how.by==='hacha' && hidden)n=e.hp;
    // Un guardián negro sobrevive al primer tiro frontal de pistola.
    if(e.type===BLACK && !hidden && how.pistol)n=100;
    e.hp-=n;
    G.gore.burst(e.pos.clone().setY(1.3),0,1,7,1.9);
    if(e.hp>0){if(exposed(e))alert(e,P.pos);else investigate(e,e.pos);return;}
    e.state='dead';e.detect=e.signal=e.bite=0;
    A.play('thud',{pos:e.pos,vol:.74});
    G.flags.kills=(G.flags.kills||0)+1;
    const st=G.flags.st,by=how.by||'tiro'; if(st)st.por[by]=(st.por[by]||0)+1;
    if(by==='trampa')G.flags.moonTrapKills=(G.flags.moonTrapKills||0)+1;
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
    e.pos.set(x,W.floorY(x,z),z); e.foot+=step;
    if(e.foot>(e.state==='hunt'?.91:.65)){e.foot=0;A.play('stepsoft',{pos:e.pos,vol:.73,p:.65});}
    return step;
  }
  function sense(e,l,dt){
    e.watching=false;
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
      E.watched=e.watching=true;
      const seconds=l<2.1 ? .49 : revealed() ? .82 : (P.crouch ? 2.12 : 1.48)*(shaded()?1.45:1);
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
      // Las galerías retransmiten la última posición vista. Apagar el
      // circuito corta el relevo, pero no los avisos entre testigos directos.
      const relay=!W.cutAt(e.pos.z) && -e.pos.z>31 && -e.pos.z<65;
      for(const w of E.list){
        if(w===e || w.state==='dead'||w.state==='hunt'||w.blind>0)continue;
        if(observes(w,e.pos,1.65,19) || (relay && !W.cutAt(w.pos.z) &&
            (w.pos.z>-65 || !W.gateBox.on) && distance(w.pos,e.pos)<25))investigate(w,e.last);
      }
    }
    if(e.state==='hunt' && visible && l<1.28 && e.bite<=0 && e.signal<=.15){
      e.bite=e.type.cool;
    }
  }

  function strike(e,dt,l){
    if(!e.bite)return;
    const {cool,wind,damage}=e.type,contact=cool-wind;
    const previous=e.bite;
    e.bite=Math.max(0,previous-dt);
    // Fijar dirección al lanzar el brazo: se puede esquivar de lado o retroceder.
    if(previous>contact+.16){
      e.yaw+=turn(e.yaw,Math.atan2(P.pos.x-e.pos.x,P.pos.z-e.pos.z))*Math.min(1,dt*9);
    }
    if(previous>contact+.12 && e.bite<=contact+.12)A.play('swing',{pos:e.pos,p:e.type===BLACK?.78:1.04});
    if(previous<=contact || e.bite>contact || l>(e.type===BLACK?1.52:1.43) || !P.alive)return;
    const forward=Math.sin(e.yaw)*(P.pos.x-e.pos.x)+Math.cos(e.yaw)*(P.pos.z-e.pos.z);
    if(forward<l*.72 || !W.clear(e.pos.x,1.3,e.pos.z,P.pos.x,P.eyeCur*.79,P.pos.z))return;
    P.hurt(damage+4*(G.flags.diff||0));A.play('hit',{pos:e.pos,vol:.68});
  }

  E.update=(dt,t)=>{
    if(G.state!=='play'||!P.alive)return;
    E.hunting=false;E.nearest=99;E.alarm=0;E.exposure=0;E.watched=false;E.striking=false;
    for(const e of E.list){
      const l=distance(e.pos,P.pos);
      // Tras la niebla sigue la simulación, no el dibujo de piel y daga.
      e.actor.g.visible=distance(e.pos,G.camera.position)<42;
      if(e.state==='dead'){e.actor.pose(e,t,dt,0);continue;}
      for(const k of ['blind','immune','signal','pathTime','wait','search'])e[k]=Math.max(0,e[k]-dt);
      if(!G.flags.passedBell && e===E.list[0]){
        e.look=0;e.yaw=G.moon.time<2.9?PI/2:Math.atan2(W.reflex.position.x-e.pos.x,W.reflex.position.z-e.pos.z);
        e.actor.pose(e,t,dt,0);continue;
      }
      E.nearest=Math.min(E.nearest,l);
      e.look=e.watching?0:e.state==='patrol'?.32*Math.sin(t*1.35+e.cursor):e.state==='search'?.65*Math.sin(t*2.9):0;
      // En la pausa ritual se vuelven hacia los balcones. Un ataque
      // del jugador o una persecución en curso tiene prioridad.
      if(W.gaze && (W.gaze.phase!=='idle'||W.gaze.grace>0) && e.state==='patrol' && !e.bite && !e.blind &&
         e.pos.z< -26 && e.pos.z> -65 && l>2){
        e.detect=0;e.watching=false;e.pathTime=0;
        e.yaw+=turn(e.yaw,e.pos.x>0?PI/2:-PI/2)*Math.min(1,dt*4);
        e.actor.pose(e,t,dt,0);
        continue;
      }
      strike(e,dt,l);
      sense(e,l,dt);
      let step=0;
      if(e.state==='hunt')E.hunting=true;
      if(e.state==='search' && e.signal>0)E.alarm=1;
      if(e.blind<=0 && e.signal<.53 && e.bite<e.type.cool-e.type.wind-.26){
        if(e.state==='hunt'){
          if(l>1.04) step=move(e,e.last,e.type.speed,dt);
        } else if(e.watching){
          // Mantener la mirada: continuar hacia el siguiente punto de ruta
          // hacía girarse al vigía durante los primeros fotogramas de aviso.
          e.pathTime=0;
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
      if(e.bite>e.type.cool-e.type.wind && l<1.6)E.striking=true;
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
