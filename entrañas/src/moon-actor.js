import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { A, glowTex } from './assets.js';

const {damp,smoothstep}=THREE.MathUtils, PI=Math.PI;
// Tiempo desde que levanta el codo hasta el contacto. La IA usa el mismo
// reloj que la mano, incluso si un fotograma atraviesa el punto de impacto.
export const BLUE={model:'vigia-v3',scale:1.97,hp:100,speed:4.24,wind:.37,damage:34,cool:1.29};
export const BLACK={model:'vigia-v3',scale:2.1,hp:160,speed:3.75,wind:.55,damage:46,cool:1.68};

export function watcher(root,type){
  const heavy=type===BLACK;
  const g=new THREE.Group(),body=clone(A.glb[type.model].scene);
  const blade=A.glb.daga.scene.clone();
  blade.name='Obsidiana';
  const shade=new THREE.Mesh(new THREE.PlaneGeometry(1.7,1.3),
    new THREE.MeshBasicMaterial({map:glowTex(),color:0x000104,opacity:.93,transparent:true,depthWrite:false}));
  root.add(g,shade);g.add(body);shade.rotation.x=-PI/2;
  body.updateMatrixWorld(true);
  // Un filo de reflejo sobre la obsidiana, no una luz nueva en la mano.
  blade.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material;
    m.metalness=.16;m.roughness=.64;
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float edge=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),2.4);
        outgoingLight+=vec3(.014,.032,.05)*(.27+edge*2.9);
        #include <opaque_fragment>`);
    };
  });
  // El rig v3 tiene ejes locales distintos para cada articulación.
  // Expresar los giros en ejes de la pose T y pasarlos al padre en reposo.
  const joints={},shine={value:1};
  body.traverse(o=>{
    if(o.isSkinnedMesh){
      // Cada vigía debe poder cerrar sus propios ojos sin apagar los de otro.
      o.material=o.material.clone();
      o.castShadow=o.receiveShadow=true;
      o.material.metalness=.02;
      o.material.roughness=.91;
      o.material.emissive.setHex(0x090c11);
      if(heavy)o.material.color.multiply(new THREE.Color(.69,.73,.81));
      // El gris del GLB está separado en dos materiales. Sólo el primero
      // contiene los ojos. La máscara sigue el giro de la cabeza y la caída.
      if(o.material.name==='Piel gris'){
        o.material.onBeforeCompile=shader=>{
          shader.vertexShader='varying float iris;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            vec3 delta=(vec3(abs(position.x),position.yz)-vec3(.037,.861,.084))*vec3(1.,1.43,1.);
            iris=1.-smoothstep(.007,.018,length(delta));`);
          shader.uniforms.uGlint=shine;
          shader.fragmentShader='uniform float uGlint; varying float iris;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
            outgoingLight=mix(outgoingLight,outgoingLight*.055,max(-uGlint,0.)*iris);
            outgoingLight+=vec3(.05,.46,.74)*iris*iris*max(uGlint,0.);
            #include <opaque_fragment>`);
        };
      }
      o.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.47,0),1.25);
    }
    if(!o.isBone)return;
    const bind=o.getWorldQuaternion(new THREE.Quaternion());
    const inv=o.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    joints[o.name]={o,bind,inv};
  });
  const rot=new THREE.Euler();
  function turn(name,x,y=0,z=0){
    const {o,inv,bind}=joints[name];
    o.quaternion.setFromEuler(rot.set(x,y,z,'YXZ')).premultiply(inv).multiply(bind);
  }
  // Agarre centrado en el mango (origen del GLB); la hoja sale por el pulgar.
  // El v3 incluye las tres falanges. Cerrar los dedos desde la pose T,
  // dejando el pulgar por fuera; la mano izquierda queda entreabierta.
  for(const finger of ['Index','Middle','Ring','Pinky']){
    for(let i=1;i<=3;i++){
      turn('RightHand'+finger+i,0,0,[0,1.37,1.22,1.12][i]);
      turn('LeftHand'+finger+i,0,0,[0,-.29,-.34,-.16][i]);
    }
  }
  turn('RightHandThumb1',1.05,.06,.36);
  turn('RightHandThumb2',.57,-.14,.36);
  blade.position.set(-.454,.684,-.016);
  blade.rotation.set(PI/2,0,PI/2);
  blade.scale.setScalar(.92);
  body.add(blade);joints.RightHand.o.attach(blade);
  body.scale.setScalar(type.scale);
  const legs=['Left','Right'];
  let stride=0,walk=0,run=0,fall=0,cover=0,warn=0;
  return {g,pose(e,t,dt,step){
    const dead=e.state==='dead', hunt=e.state==='hunt';
    const age=e.bite>0?type.cool-e.bite:10;
    const load=smoothstep(age,0,type.wind*.63)*(1-smoothstep(age,type.wind*.63,type.wind));
    const stab=smoothstep(age,type.wind*.6,type.wind)*(1-smoothstep(age,type.wind+.06,type.wind+.43));
    if(dead)fall=Math.min(1,fall+dt*1.72);
    run=damp(run,hunt?1:0,7,dt);
    cover=damp(cover,e.blind>0&&!dead?1:0,14,dt);
    shine.value=heavy?-1:(1-fall)*(1-cover);
    warn=damp(warn,e.signal>0&&!dead?1:0,10,dt);
    walk=damp(walk,step>0?1:0,14,dt);
    stride+=step*PI/(.65+run*.26);
    const drop=smoothstep(fall,0,1), swing=Math.sin(stride)*walk;
    const breath=Math.sin(t*(2.45+run*2)+e.cursor)*.015*(1-drop);
    const lean=.08+run*.12+breath+.23*stab-.1*load-.26*cover;
    const twist=-(heavy?.56:.35)*load+(heavy?.54:.38)*stab;
    shade.position.copy(e.pos);shade.position.y+=.028;
    g.position.copy(e.pos);
    g.rotation.set(0,e.yaw,0,'YXZ');
    // La caída pivota sobre la pelvis, no sobre los pies.
    body.rotation.set(-1.51*drop,0,.24*drop,'ZXY');
    body.position.set(0,(.036*Math.abs(swing)-.029*walk-.09*stab)*(1-drop)+.205*drop,.19*stab-.08*load+.58*drop);
    turn('Hips',0,-.12*swing,.042*swing);
    turn('Spine02',lean*.57,.19*swing+twist*.55,.08*cover);
    turn('Spine',lean*.43,twist*.45,.09*load-.07*stab);
    turn('neck',-.09*run-.17*cover,.34*e.look);
    turn('Head',.045+breath+.21*cover-.14*stab,.66*e.look-twist*.75,.065*Math.sin(t*1.6)+.28*drop);
    for(let i=0;i<2;i++){
      const side=legs[i],s=i?-1:1;
      const lift=Math.max(0,s*Math.cos(stride))*walk;
      const hip=-s*swing*(.39+run*.15)-.28*lift-.11*walk-.21*stab-.39*drop;
      const knee=.09+.13*walk+lift*(.52+.46*run)+.31*stab+drop*(i?.7:.24);
      turn(side+'UpLeg',hip,0,-s*.073);
      turn(side+'Leg',knee);
      turn(side+'Foot',-hip-knee+.25*lift);
    }
    // Mano libre: contrapeso, aviso visual y protección ante el destello.
    turn('LeftArm',.39*swing-.12-.55*warn-.85*cover+.18*stab,.23*cover,
      -1.12+.28*warn+.19*stab+.32*drop);
    // En T el eje X sigue el antebrazo: la flexión es en Y, no torsión de muñeca.
    turn('LeftForeArm',-.14,-.27-.42*run-1.14*warn-1.72*cover-.21*load,-.48*cover);
    turn('LeftHand',-.09,-.13-.27*cover,.12);
    // El azul adelanta la punta; el negro carga el brazo hacia fuera y corta en diagonal.
    const shoulder=-.17-.24*swing-.35*load-(heavy?1.32:1.36)*stab;
    const elbow=(.43+.28*run)*(1-stab)+.69*load;
    turn('RightArm',shoulder,-.17*stab-.25*load,1.17-(heavy?.84:.35)*load+.21*stab-.35*drop);
    turn('RightForeArm',-.16,elbow);
    turn('RightHand',-.05+.15*load+1.44*stab,-.25*(1-stab),-.05);
  }};
}
