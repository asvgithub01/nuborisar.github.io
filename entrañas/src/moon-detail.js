// Conjunto secundario: todo el mobiliario reutiliza la biblioteca cargada
// por la mina. Las ruinas de piedra se complementan con restos humanos de 1950.
import * as THREE from 'three';
import { spawn, has, canvasTex, mat, glowTex } from './assets.js';
import { mulberry } from './util.js';

export function detailMoon(W,tools){
  const {mesh,block,add,root,iron,timber,slate,calcite,silver}=tools;
  const rng=mulberry(195204), V=THREE.Vector3, pi=Math.PI;
  const shade=new THREE.MeshBasicMaterial({map:glowTex(),transparent:true,opacity:.81,color:0x010407,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const ground=(x,d,w,b,y=.028)=>add(new THREE.PlaneGeometry(w,b),shade,x,y,d,-pi/2);
  function relic(name,x,z,width,y=0,yaw=0) {
    if(!has(name))return;
    const o=spawn(name), bounds=new THREE.Box3().setFromObject(o);
    const size=bounds.getSize(new V());
    o.scale.multiplyScalar(width/Math.max(size.x,size.y,size.z));
    o.rotation.y+=yaw;bounds.setFromObject(o);
    const center=bounds.getCenter(new V());o.position.add(new V(x-center.x,y-bounds.min.y,-z-center.z));
    o.traverse(m=>{if(m.isMesh)m.castShadow=false;});
    if(y<.09)ground(x,z,width*1.6,width*1.2);
    root.add(o);
  }
  for(const [name,x,d,w,y,a] of [
    ['vintage_suitcase',-2.8,5.1,.71,0,.2],['wooden_bucket_01',-6.1,14.01,.57],
    ['wooden_crate_02',-4.8,14,.86],['rubber_boots',-4.47,13.2,.39,0,1.3],
    ['vintage_oil_lamp',-4.8,14,.35,.86],
    ['wooden_bucket_01',-7.9,37.42,.5],['Barrel_01',-11.94,37,1.09],['wooden_bucket_01',-13.2,46,.45],
    ['wooden_crate_01',-11.7,51.25,.78],['Barrel_01',-12.5,55.02,1.01],
    ['vintage_suitcase',10.35,33.52,1,0,-.55],['wooden_bucket_01',11.92,33.73,.63],
    ['painted_wooden_chair_01',10.4,48,.94,0,.91],['old_military_crate',12.46,49.8,.85],
    ['vintage_video_camera',-.94,59.94,.39,1,.41],['old_gas_mask',.86,59.66,.25,1,-1.15],
    ['portable_generator',3.3,64,1.21,0,.04],['metal_jerrycan',4.4,63.73,.72,0,.25],
    ['metal_tool_chest',-3.85,63.55,1.32],['cardboard_box_01',-5.01,63.44,.69],
    ['old_military_crate',-11.4,76,.72],['old_military_crate',11.65,83,.92],
    ['power_box_01',-3.36,94.37,1.59],['metal_jerrycan',3.61,93.65,.88,0,-.29],
    ['wooden_ladder',-6.62,96.24,3.8,0,.07]
  ]){
    relic(name,x,d,w,y,a);
    if(w>.65 && !y && !W.blocked(x,-d,.05))W.solid(x,d,w*.63,w*.57,w*.84);
  }
  // Piedras de coronación y escombros en la base de las tapias.
  for(const b of W.walls){
    const w=b.x1-b.x0,h=b.z1-b.z0;
    if(b.h>8||w<.35||h<.32)continue;
    const x=(b.x0+b.x1)*.5,d=-(b.z0+b.z1)*.5;
    ground(x,d,w*1.52+1,h*1.52+1);
    for(let i=0;i<Math.min(16,w*2);i++){
      const u=x+w*(rng()-.5),z=d-h*.5-rng()*.27,s=.033+rng()*.078;
      add(new THREE.IcosahedronGeometry(s,0),i%4?slate:calcite,u,.012,z,rng(),rng());
    }
  }
  // Estratos del fondo: ocultar los ángulos de las galerías con roca quebrada.
  for(const [edge,lo,hi] of [[5.6,-4,9],[8,11,30],[16,31,65],[13,66,97]]){
    for(const side of [-1,1])for(let d=lo;d<hi;d+=2.6){
      const size=1+rng()*1.35;
      const shape=new THREE.DodecahedronGeometry(1,1);
      const p=shape.attributes.position;
      for(let j=0;j<p.count;j++){
        const a=p.getX(j),b=p.getY(j),c=p.getZ(j);
        p.setXYZ(j,.93*a*(.88+.12*Math.cos(b*7+c)),b*size,c*1.72);
      }
      shape.computeVertexNormals();
      add(shape,slate,side*(edge+.68),.98,d,.25*rng(),.13,.14);
    }
  }
  // Puentes colgantes fuera del plano de juego, hogar sobre hogar en altura.
  for(const [d,span,y] of [[17,8,6.45],[39,16,7.1],[55,16,6.25],[79,13,7.3]]){
    const curve=x=>y+1.9*(x/span)**2;
    for(let i=0;i<2*span;i++){
      const x=-span+i+.5;
      block(timber,x,curve(x),d,.98,.15,1.61,0,0,3.8*x/span**2);
      if(i%2===0)block(timber,x,curve(x)+.55,d-.74,.12,1.2,.125);
      for(const k of [.31,1.05])block(iron,x,curve(x)+k,d-.74,1.1,.045,.045,0,0,3.8*x/span**2);
      if(i%4===0){
        const len=.9+rng()*2;
        block(iron,x,curve(x)-len/2,d,.032,len,.032);
        add(new THREE.TorusGeometry(.164,.019,6,16),calcite,x,curve(x)-len,d);
      }
    }
  }
  // Línea de calcita y círculos grabados: sendero discreto hacia el patio.
  for(let i=0;i<8;i++){
    const d=[4,12,21,29,33,57,68,91][i],x=[0,3,-2,0,0,0,0,0][i];
    for(const r of [.49,.58])add(new THREE.TorusGeometry(r,.012,4,36),calcite,x,.015,d,pi/2);
    for(let j=0;j<3;j++)block(calcite,x+(j-1)*.125,.015,d,.044,.014,.39-.09*Math.abs(j-1));
  }
  // Lamas: la rueda abre y cierra franjas de luz. Sólo la franja iluminada
  // permite distinguir a Dani a distancia, nunca a través de un obstáculo.
  const beamMap=canvasTex(192,256,c=>{
    const f=c.createLinearGradient(0,0,192,0);
    for(const [x,a] of [[0,0],[.27,.47],[.53,1],[.74,.44],[1,0]])f.addColorStop(x,'rgba(189,224,255,'+a+')');
    c.fillStyle=f;c.fillRect(0,0,192,256);c.globalCompositeOperation='destination-in';
    const g=c.createLinearGradient(0,0,0,256);
    for(const [x,a] of [[0,0],[.22,.93],[.74,.39],[1,0]])g.addColorStop(x,'rgba(255,255,255,'+a+')');
    c.fillStyle=g;c.fillRect(0,0,192,256);
  });
  const beamMat=new THREE.MeshBasicMaterial({map:beamMap,side:THREE.DoubleSide,transparent:true,opacity:.096,blending:THREE.AdditiveBlending,depthWrite:false});
  for(const [x,d,w] of [[-1.6,8,4],[4.5,16,3],[-1.42,35,6],[1.6,42,5],[-8,45,7],[-2,55,6],[9,72,6],[-8,84,5],[2,93,5]]) {
    const circuit=W.powerAt(d);
    if(!circuit.beam){circuit.beam=beamMat.clone();W.glow(d,{material:circuit.beam});}
    for(let i=0;i<4;i++){
      const plane=new THREE.PlaneGeometry(w,17),p=plane.attributes.position;
      for(let j=0;j<4;j++)p.setX(j,p.getX(j)*(p.getY(j)>0?.34:.95));
      add(plane,circuit.beam,x+rng()*2,6.85,d+i*.32,0,-.03+i*.42,.29);
    }
  }
  const moving=new THREE.Group();root.add(moving);
  const slit=new THREE.MeshBasicMaterial({color:0x90dfff,map:beamMap,transparent:true,opacity:.56,blending:THREE.AdditiveBlending,depthWrite:false});
  for(const i of [-1,0,1]){
    const b=mesh(new THREE.PlaneGeometry(2.42,21),slit,i*2.7,.044,0,moving);
    b.rotation.x=-pi/2;
    const v=mesh(new THREE.PlaneGeometry(2.26,16),beamMat,i*2.7+1.52,7,0,moving); v.rotation.z=-.22;
  }
  W.sunStripe=(x,z)=>!W.cutAt(-79)&&Math.abs(z+79)<10&&[-1,0,1].some(i=>Math.abs(x-moving.position.x-i*2.7)<1);
  W.movingSun=t=>{moving.visible=!W.cutAt(-79);moving.position.set(8.15*Math.sin(t*.38),0,-79);};
}
