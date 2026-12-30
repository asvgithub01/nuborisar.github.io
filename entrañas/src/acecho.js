import * as THREE from 'three';
import { A } from './assets.js';
import { mulberry } from './util.js';
import { routeToWall, climbPose } from './trepa.js';
import { makeDebris } from './acecho-polvo.js';

// Misma proyección, escala, vetas y óxido que caveMat. Proyectar el vértice
// YA deformado sobre la roca de apoyo: la trama continúa al otro lado del lomo.
// Cada animal necesita su mezcla, no copias de las texturas ni otra pasada.
function skin(C, normal, old) {
  const mat = C.mesh.material = C.mesh.material.clone();
  const cloak = { value: .997 };
  const faceBones = {value:new THREE.Vector2(
    C.bones.findIndex(b=>b.name==='Cabeza'),C.bones.findIndex(b=>b.name==='Mandibula'))};
  // Un único atlas por modelo. La tela es casi negra y la piel clara.
  // Umbrales de albedo lineal (el Primero lleva una piel más oscura).
  const skinRange = { value: old ? new THREE.Vector2(.014,.032) : new THREE.Vector2(.056,.116) };
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      cloak, skinRange, faceBones, support: { value: C.g.position }, inward: { value: normal },
      stone: { value: A.tex.dark_rock_02.d }, gravel: { value: A.tex.gravel_floor_02.d },
      veinMap: { value: A.tex.mossy_rock.d }
    });
    shader.vertexShader = 'varying vec3 skinPos; varying float faceWeight; uniform vec2 faceBones;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', `#include <project_vertex>
      skinPos=(modelMatrix*vec4(transformed,1.)).xyz;
      // Pesos de la cabeza y mandíbula de la propia animación.
      faceWeight=dot(skinWeight,vec4(equal(skinIndex,faceBones.xxxx))+vec4(equal(skinIndex,faceBones.yyyy)));`);
    shader.fragmentShader = `
      varying vec3 skinPos;
      varying float faceWeight;
      uniform float cloak;
      uniform vec2 skinRange;
      uniform vec3 support, inward;
      uniform sampler2D stone, gravel, veinMap;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      // Antes de la luz, la niebla y el tinte del material. Los jirones
      // conservan color, relieve, emisión y rugosidad durante todo el salto.
      // En la cara no hay tela. El filtro por color dejaba recortes rosas
      // en los párpados, la nariz y las encías, pero tapaba el ojo entero.
      float facial=smoothstep(.04,.65,faceWeight);
      float skinMask=smoothstep(skinRange.x,skinRange.y,sampledDiffuseColor.g);
      float camouflage=cloak*mix(skinMask,1.,facial);
      // Solo al tenerlo encima se distingue algo de piel entre las vetas.
      camouflage*=1.-.26*faceWeight*(1.-smoothstep(.75,1.9,length(vViewPosition)));
      vec3 p=skinPos-inward*dot(skinPos-support,inward);
      vec3 w=pow(abs(inward),vec3(4.));
      w/=w.x+w.y+w.z;
      vec3 vein=texture2D(veinMap,p.xz*.136+p.y*vec2(.057,.21)).rgb;
      vec3 top=texture2D(stone,p.xz*.42).rgb;
      // Misma mezcla de grava y roca que el suelo. En la bóveda no se
      // necesita la lectura extra de textura (inward es uniforme).
      if (inward.y>.62) {
        float upF=smoothstep(.62,.92,inward.y)*(.34+.54*smoothstep(.035,.25,vein.r));
        top=mix(top,texture2D(gravel,p.xz*.42*.88).rgb*vec3(.39,.35,.32),upF);
      }
      vec3 rock=texture2D(stone,p.zy*.42).rgb*w.x + top*w.y
               +texture2D(stone,p.xy*.42).rgb*w.z;
      float wet=1.-smoothstep(.07,.17,vein.r);
      rock*=mix(vec3(.89,1.02,1.13),vec3(1.34,1.13,.92),smoothstep(.14,.30,vein.g));
      rock*=1.28+1.16*vein.r-.24*wet;
      // Conservar en la roca las sombras del atlas (cuencas, boca) sin
      // recuperar su color ni recortar los bordes. Escala propia de cada piel.
      float detail=dot(sampledDiffuseColor.rgb,vec3(.30,.59,.11));
      rock*=mix(1.,.18+.86*smoothstep(0.,skinRange.y*3.,detail),facial);
      // En el haz de la linterna la piel está más cerca que el fondo.
      // Compensar el exceso de luz y el brillo húmedo sin borrar el relieve.
      diffuseColor.rgb=mix(diffuseColor.rgb,rock*.42,camouflage);
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.88,camouflage);
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      normal=normalize(mix(normal,mat3(viewMatrix)*inward,.36*camouflage));
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      totalEmissiveRadiance*=1.-camouflage;`);
  };
  return cloak;
}

const V = THREE.Vector3;
export const LOUD = 13; // andar 7-11, carrera 15-17; el agua y el equipo también cuentan.
const planar = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const ease = t => t*t*(3-2*t);
const busy = s => ['pounce','land','return','stun','dead','snap'].includes(s);

export function makeStalkers(G) {
  const W=G.world, A=G.audio, P=G.player;
  const fwd=new V(), right=new V(), matrix=new THREE.Matrix4(), rotation=new THREE.Quaternion();
  const up=new V(0,1,0), body=new V(), ray=new V(), spine=new V();
  const debris=makeDebris(G), rand=mulberry(0xacc5);
  let nextGasp=0;
  let nextShriek=0;
  const headPos=new V(), gaze=new V(), sight=new V();
  // Reflejo de sobresalto, no visión: no genera un estímulo de IA ni
  // cambia su destino. Una oportunidad por acercamiento, no por fotograma.
  function startle(e,dt,time,d2) {
    const s=e.stalk, C=e.C;
    if(s.cry>0) {
      s.cry=Math.max(0,s.cry-dt);
      C.cryJaw=Math.min(1,(1.28-s.cry)*11,s.cry*3.1)*(1.12+.09*Math.sin(time*32));
    }
    if(d2>25) { s.lookTime=0; s.tried=false; return; }
    if(s.tried || time<nextShriek || !s.posed || G.state!=='play' || !P.alive ||
        G.selfie || G.cine || G.twist?.locked || G.enemies.hunting ||
        !(e.state==='hidden' || e.state==='wander')) { s.lookTime=0; return; }
    C.eyes[0].parent.getWorldPosition(headPos);
    gaze.subVectors(headPos,G.camera.position);
    if(gaze.lengthSq()>2.35*2.35 ||
        gaze.normalize().dot(G.camera.getWorldDirection(sight))<.955) {
      s.lookTime=0; return;
    }
    s.lookTime=(s.lookTime||0)+dt;
    if(s.lookTime<.32 || !clear(G.camera.position,headPos))return;
    s.tried=true;
    if(Math.random()>=.42)return;
    s.cry=1.28; nextShriek=time+16; nextGasp=time+3;
    A.play('screech',{old:e.old,pos:headPos,vol:.89,p:1.12});
    P.shake=Math.max(P.shake,.17);
  }
  const height=(x,z)=>W.ceilY(x,z)-.045;

  // El techo y sus flancos son una sola superficie y=h(x,z). El eje +Y
  // local apunta hacia el hueco; +Z sigue la tangente incluso al trepar.
  function cling(e,dt) {
    const {x,z}=e.pos, s=e.stalk, n=s.normal, h=.4;
    e.pos.y=height(x,z);
    n.set(height(x+h,z)-height(x-h,z),-2*h,height(x,z+h)-height(x,z)).normalize();
    fwd.set(Math.sin(s.yaw),0,Math.cos(s.yaw));
    fwd.y=-n.dot(fwd)/n.y;
    right.crossVectors(n,fwd.normalize()).normalize();
    rotation.setFromRotationMatrix(matrix.makeBasis(right,n,fwd));
    e.C.g.quaternion.slerp(rotation, Math.min(1,dt*13));
  }

  function spawn(e) {
    if (e.id==='specimen' || W.inHouse(e.pos.x,e.pos.z)) return;
    if (!W.hasVault(e.pos.x,e.pos.z) || !W.navOk(e.pos.x,e.pos.z)) {
      const first=W.findPath(e.pos.x,e.pos.z,e.pos.x,e.pos.z,true)?.[0];
      if (!first) return;
      e.pos.x=e.home.x=first.x; e.pos.z=e.home.z=first.z;
    }
    const normal=new V();
    e.stalk={normal, yaw:e.C.g.rotation.y, cloak:skin(e.C,normal,e.old), hot:0, cool:0, pending:false};
    // Las mallas animadas no tienen una esfera estática válida de fábrica.
    // Una envolvente holgada incluye las extremidades y el ataque, también
    // al rotar en la pared. Three recorta por cámara y por sombra por separado.
    const mesh=e.C.mesh;
    mesh.boundingSphere=new THREE.Sphere(new V(0,.7,0),2.5);
    mesh.frustumCulled=true;
    e.C.up=e.C.u=0;
    cling(e,1);
  }

  function path(e,x,z) {
    e.path=W.findPath(e.pos.x,e.pos.z,x,z,true);
    // No bordear media cueva por un chasquido al otro lado de un macizo.
    if (e.path && e.path.length>18+4*Math.hypot(x-e.pos.x,z-e.pos.z)) e.path=null;
    // La primera celda es el origen redondeado: no dar un paso atrás
    // al recalcular el camino en mitad de una carrera.
    e.pi=e.path?.length>1 ? 1 : 0;
    e.repath=.42;
  }

  function hear(e,pos,r,byPlayer=true) {
    if (busy(e.state)) return;
    const s=e.stalk, loud=r>=LOUD;
    if ((e.state==='sleep'||e.state==='hidden') && planar(e.pos,pos)>r*.72) return;
    if (s.hot>0 && !loud) return;
    if (loud && s.cool<=0) {
      if (!s.hot && byPlayer) G.onHeard();
      s.hot=3.5;
    }
    const fresh=e.state!=='hunt' && e.state!=='investigate';
    s.detected=byPlayer;
    if (fresh) s.gasp=byPlayer && rand()<.58;
    // Copia del estímulo: al callarse Dani, el destino deja de cambiar.
    s.pending=true;
    e.target.set(pos.x,W.floorY(pos.x,pos.z),pos.z);
    e.state=s.hot>0?'hunt':'investigate';
    e.C.squat=0; e.C.hunch=.65;
    if (fresh) e.repath=0;
  }

  function move(e,dt,speed) {
    const s=e.stalk;
    while (e.path && e.pi<e.path.length && planar(e.pos,e.path[e.pi])<.13) e.pi++;
    if (!e.path || e.pi>=e.path.length) { e.path=null; return false; }
    const q=e.path[e.pi], d=planar(e.pos,q);
    const dx=q.x-e.pos.x,dz=q.z-e.pos.z;
    const step=Math.min(1,dt*speed/Math.hypot(d,height(q.x,q.z)-e.pos.y));
    const x=e.pos.x+dx*step,z=e.pos.z+dz*step;
    if (!W.hasVault(x,z,.49) || !W.navOk(x,z)) { e.path=null; return false; }
    for (const other of G.enemies.list) {
      if (!other.stalk || other===e || busy(other.state)) continue;
      const gap=planar(e.pos,other.pos);
      if (gap<1.12 && Math.hypot(x-other.pos.x,z-other.pos.z)<gap) {
        e.path=null; return false;
      }
    }
    e.pos.x=x; e.pos.z=z; s.yaw=Math.atan2(dx,dz);
    return true;
  }

  function center(e) {
    return body.set(0,e.old ? .83 : .64,0).applyQuaternion(e.C.g.quaternion).add(e.pos);
  }

  // Los tabiques, el perfil de roca y los cambios bruscos de altura
  // bloquean tanto un disparo como un salto. No basta comprobar la planta.
  function clear(a,b) {
    if (W.wallBetween(a.x,a.z,b.x,b.z)) return false;
    const n=Math.ceil(a.distanceTo(b)/.28);
    for(let i=1;i<n;i++) {
      const t=i/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,y=a.y+(b.y-a.y)*t;
      if(W.dist(x,z)<.35 || y>W.ceilY(x,z)+.04 || y<W.terrainY(x,z) || W.hitsSpur(x,y,z,.04)) return false;
    }
    return true;
  }

  function aim(e,dir,range,cos) {
    const p=center(e), eye=ray.copy(P.pos);
    eye.y+=P.eyeCur;
    const d=p.distanceTo(eye);
    return d<=range && clear(eye,p) && (d<.7 || eye.subVectors(p,eye).normalize().dot(dir)>cos);
  }

  function leap(e) {
    const s=e.stalk, b=e.target, a=e.pos;
    if (planar(a,b)>4.8 || W.inHouse(b.x,b.z) || W.apron(b.x,b.z) ||
        W.blocked(b.x,b.z,.18) || !W.navLine(a.x,a.z,b.x,b.z)) return false;
    // Un solo salto por punto de aterrizaje. Los otros acechan arriba.
    if (G.enemies.list.some(other=>other!==e && ['pounce','land'].includes(other.state) &&
        planar(other.target,b)<1.9)) return false;
    const goal=b.clone(); goal.y+=.62;
    if (!clear(center(e),goal)) return false;
    // Volumen del cuerpo en vuelo, no solo el rayo al objetivo.
    const steps=Math.ceil(a.distanceTo(b)/.2);
    for(let i=1;i<steps;i++) {
      const t=i/steps;
      if(W.hitsSpur(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,b.z*t+a.z*(1-t),.42)) return false;
    }
    // Aviso y destino fijos: se puede esquivar y se puede cebar con una piedra.
    s.anchor=a.clone(); s.start=e.C.g.quaternion.clone();
    s.end=new THREE.Quaternion().setFromAxisAngle(new V(0,1,0),Math.atan2(b.x-a.x,b.z-a.z));
    s.flight=.32+Math.min(.58,a.distanceTo(b)*.055);
    s.hot=0; s.pending=false; e.path=null;
    e.state='pounce'; e.t=.38+s.flight;
    e.C.play('ataque',12,50,1.26/e.t);
    if (s.detected) A.play('screech',{old:e.old,pos:a,vol:.85});
    return true;
  }

  function recover(e) {
    const s=e.stalk;
    e.state='return';
    s.route=routeToWall(W,e.pos,P.pos) || routeToWall(W,e.pos);
    s.climbing=false; e.pi=0; e.t=1.5;
    e.C.hunch=.6;
  }

  function retreat(e,dt,trap) {
    const s=e.stalk, route=s.route, p=e.pos, C=e.C;
    // Si una puerta ha cerrado la salida, no atravesarla ni volar.
    if (!route) { if (e.t<=0) recover(e); return; }
    if (!s.climbing) {
      let left=dt*4.4;
      while (left>0 && e.pi<route.path.length) {
        const q=route.path[e.pi], d=planar(p,q);
        if (d<.01 || (e.pi===0 && d<.36 && route.path.length>1)) { e.pi++; continue; }
        if (!W.navOk(q.x,q.z) && e.pi>0) { recover(e); return; }
        const step=Math.min(d,left), dx=(q.x-p.x)/d,dz=(q.z-p.z)/d;
        rotation.setFromAxisAngle(up,Math.atan2(dx,dz));
        if (C.g.quaternion.angleTo(rotation)>1.1) break;
        p.x+=dx*step; p.z+=dz*step; p.y=W.floorY(p.x,p.z);
        left-=step;
        if (step===d) e.pi++;
      }
      if (e.pi>=route.path.length) rotation.setFromAxisAngle(up,route.yaw);
      C.g.quaternion.rotateTowards(rotation,dt*10);
      trap(e);
      if (e.state!=='return' || e.pi<route.path.length || C.g.quaternion.angleTo(rotation)>.15) return;
      s.climbing=true; s.rise=0;
    }
    s.rise=Math.min(1,s.rise+dt*3.1/route.length);
    climbPose(route,s.rise,p,rotation);
    C.g.quaternion.slerp(rotation,1-Math.exp(-dt*19));
    C.fixSpeed=2.65;
    s.normal.copy(up).applyQuaternion(C.g.quaternion);
    if (s.rise===1) {
      s.yaw=route.yaw+Math.PI; s.cool=1.6; s.climbing=false; s.route=null;
      C.fixSpeed=undefined; cling(e,dt); debris.emit(e); listen(e);
    }
  }

  function listen(e) {
    e.state='listen'; e.t=4; e.path=null;
    e.stalk.breathAt=G.time+.65+rand()*1.7;
  }

  // Cápsula corta orientada con el lomo. La altura de la cabeza cambia
  // al agacharse; estar justo debajo en una bóveda alta no es contacto.
  function touches(e,x,z,pad=0) {
    const p=center(e);
    spine.set(0,0,1).applyQuaternion(e.C.g.quaternion);
    const dx=x-p.x,dz=z-p.z;
    const along=THREE.MathUtils.clamp((dx*spine.x+dz*spine.z)/
      Math.max(.01,spine.x**2+spine.z**2),-.45,.54);
    const head=P.pos.y+P.eyeCur+.13;
    return head+pad>=p.y+spine.y*along-(e.old ? .48 : .39) &&
      (dx-spine.x*along)**2+(dz-spine.z*along)**2<(.64+pad)**2 &&
      !W.wallBetween(p.x,p.z,x,z);
  }

  // El jugador no puede atravesar el torso. Puede retroceder o agacharse
  // para soltarse, incluso si se levantó justo debajo de una criatura.
  function blocked(x,z) {
    for(const e of G.enemies.list) {
      if (!e.stalk || (busy(e.state) && e.state!=='snap') ||
          Math.abs(e.pos.x-x)>2.2 || Math.abs(e.pos.z-z)>2.2) continue;
      if (touches(e,x,z) && (x-body.x)**2+(z-body.z)**2 <
          (P.pos.x-body.x)**2+(P.pos.z-body.z)**2) {
        if (!busy(e.state) && !e.stalk.cool && G.state==='play') contact(e);
        return true;
      }
    }
    return false;
  }

  function contact(e) {
    const s=e.stalk;
    // En un paso estrecho muerde desde el techo: no interpolar el modelo
    // hasta el centro de la cámara como si hubiera sitio para un salto.
    e.state='snap'; e.t=.46; e.path=null;
    s.pending=false; s.hot=0; s.detected=true; s.gasp=rand()<.58;
    e.C.squat=0; e.C.tilt=0;
    G.onHeard(); A.play('growl',{old:e.old,pos:e.pos,vol:.74});
    debris.emit(e);
  }

  function update(e,dt,time,trap,bite) {
    const s=e.stalk,C=e.C;
    s.cool=Math.max(0,s.cool-dt); s.hot=Math.max(0,s.hot-dt);
    let moving=false;
    if (!busy(e.state) && !s.cool && G.state==='play' && P.alive && !G.selfie &&
        Math.abs(P.pos.x-e.pos.x)<2.4 && Math.abs(P.pos.z-e.pos.z)<2.4 &&
        touches(e,P.pos.x,P.pos.z,.14)) contact(e);
    if (s.fall) {
      fall(e,dt);
    } else if (e.state==='snap') {
      C.mouth=Math.min(1,Math.max(0,e.t*6));
      if (e.t<=0) {
        if (touches(e,P.pos.x,P.pos.z,.16)) bite(e);
        s.cool=2.2; listen(e);
      }
    } else if (e.state==='pounce') {
      const t=THREE.MathUtils.clamp(1-e.t/s.flight,0,1);
      e.pos.lerpVectors(s.anchor,e.target,t);
      C.g.quaternion.slerpQuaternions(s.start,s.end,ease(t));
      if (e.t<=0) {
        e.state='land'; e.t=.85; C.hunch=1;
        if (s.detected) A.play('thud',{pos:e.pos,old:e.old});
        trap(e);
        if (e.state==='land' && planar(e.pos,P.pos)<1.55 && Math.abs(e.pos.y-P.pos.y)<1 &&
            W.navLine(e.pos.x,e.pos.z,P.pos.x,P.pos.z) && !W.wallBetween(e.pos.x,e.pos.z,P.pos.x,P.pos.z)) bite(e);
      }
    } else if (e.state==='land' || e.state==='stun') {
      if (e.state==='stun') C.tilt=Math.sin(time*30)*.4;
      if (e.t<=0) { C.tilt=0; recover(e); }
    } else if (e.state==='return') {
      moving=true;
      retreat(e,dt,trap);
    } else {
      // Tras investigar se queda en el último punto oído. Sin patrullas ni
      // vuelta a casa. «wander» solo permite retirar refuerzos lejanos.
      if (e.state==='listen' && e.t<=0) e.state='wander';
      if (e.state==='hunt' && !s.hot) e.state='investigate';
      if (e.state==='hunt' || e.state==='investigate') {
        if (s.hot && leap(e)) {
          C.tilt=0;
        } else {
          if (s.pending && e.repath<=0) {
            path(e,e.target.x,e.target.z); s.pending=false;
          }
          moving=move(e,dt,s.hot?6.3:2.9);
          if (!moving && !s.pending) { s.hot=0; listen(e); }
          if (moving) {
            cling(e,dt);
            e.stepT-=dt;
            if (e.stepT<=0) { debris.emit(e); e.stepT=.19+rand()*.21; }
          }
        }
      }
      if (e.state!=='pounce') {
        C.hunch=moving ? .55 : 1.02;
        C.tilt=e.state==='listen' ? .36*Math.sin(time*2.7+e.ph0):0;
      }
    }
    if (e.state==='listen' && s.detected && s.gasp && time>=s.breathAt && time>=nextGasp &&
        e.pos.distanceToSquared(G.camera.position)<81 && G.state==='play' && !G.selfie) {
      s.gasp=false; nextGasp=time+9+rand()*7;
      A.play('gasp',{old:e.old,pos:e.pos,vol:.83});
    }
    const grounded=!s.fall && (e.state==='land' || e.state==='stun' || (e.state==='return' && !s.climbing));
    if (grounded && s.normal.y<0) {
      // Un único muestreo al tocar tierra. La pose no cambia; solo se
      // orienta la proyección de la piel hasta volver a agarrarse.
      const {x,z}=e.pos, h=.4;
      s.normal.set(W.floorY(x-h,z)-W.floorY(x+h,z),2*h,W.floorY(x,z-h)-W.floorY(x,z+h)).normalize();
    }
    const strength=e.state==='return' ? .94 : grounded ? .997 : busy(e.state) ? 0 : moving ? .94 : .997;
    // En el suelo solo hay 0,85 s antes de despegar otra vez.
    const rate=grounded || strength<s.cloak.value ? 8 : 1.7;
    s.cloak.value+=(strength-s.cloak.value)*Math.min(1,dt*rate);
    // En reposo solo queda la respiración. No recalcular los huesos de
    // animales distantes cada fotograma. Ataques y movimiento a ritmo real.
    s.poseDt=(s.poseDt||0)+dt;
    const d2=e.pos.distanceToSquared(G.camera.position);
    if(d2<25 || s.cry || s.tried || s.lookTime) startle(e,dt,time,d2);
    if (!moving && !busy(e.state) && s.posed) {
      if (d2>900 || (d2>100 && s.poseDt<.1)) return;
    }
    const focus=d2<225 && !G.selfie && P.alive && e.state!=='stun' && e.state!=='sleep';
    const poseDt=Math.min(s.poseDt,.1);
    // Si Dani pasa a su espalda, pivotar sobre el mismo agarre. Proyectar
    // en el plano de apoyo, no en el suelo: también vale boca abajo.
    if (focus && !moving && !busy(e.state)) {
      fwd.subVectors(G.camera.position,e.pos).projectOnPlane(s.normal);
      if (fwd.lengthSq()>.16) {
        fwd.normalize();
        right.crossVectors(s.normal,fwd);
        rotation.setFromRotationMatrix(matrix.makeBasis(right,s.normal,fwd));
        C.g.quaternion.rotateTowards(rotation,poseDt*3.8);
        fwd.set(0,0,1).applyQuaternion(C.g.quaternion);
        s.yaw=Math.atan2(fwd.x,fwd.z);
      }
    }
    C.tick(poseDt,time,focus ? G.camera.position : null);
    s.posed=true; s.poseDt=0;
  }

  // Los impactos interrumpen el salto. Al recuperarse vuelven a agarrarse
  // sobre el punto de caída; un cadáver nunca queda pegado a la bóveda.
  function knockDown(e,instant=false) {
    const s=e.stalk, C=e.C;
    const from=e.pos.clone(), spin=C.g.quaternion.clone();
    s.hot=0; s.cloak.value=0; s.pending=false; e.path=null;
    C.one=null; C.mouth=C.cryJaw=s.cry=0; C.squat=C.sq=0; s.gasp=false;
    s.route=null; s.climbing=false; C.fixSpeed=undefined;
    e.target.set(from.x,W.floorY(from.x,from.z),from.z);
    const facing=fwd.set(0,0,1).applyQuaternion(spin);
    s.yaw=Math.atan2(facing.x,facing.z);
    s.end=new THREE.Quaternion().setFromAxisAngle(up,s.yaw);
    const drop=Math.max(0,from.y-e.target.y);
    s.fall=instant || drop<.12 ? null : {from,spin,t:0,duration:Math.min(.8,Math.sqrt(drop/12))};
    e.pos.copy(s.fall ? from : e.target);
    C.g.quaternion.copy(s.fall ? spin : s.end);
  }

  function fall(e,dt) {
    const s=e.stalk,f=s.fall;
    if (!f) return;
    f.t=Math.min(1,f.t+dt/f.duration);
    e.pos.lerpVectors(f.from,e.target,f.t*f.t);
    e.C.g.quaternion.slerpQuaternions(f.spin,s.end,ease(f.t));
    if (f.t===1) { s.fall=null; A.play('thud',{pos:e.pos,old:e.old}); }
  }

  return {spawn,hear,update,aim,knockDown,center,fall,blocked,debris};
}
