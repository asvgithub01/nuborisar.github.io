import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, boxUV, canvasTex } from './assets.js';

const V=THREE.Vector3, half=1.5, height=22;
export function shaftCell(k,x,z){
  return Math.abs(x-k.x-2)<half && Math.abs(z-k.z)<half;
}

export function buildLift(W){
  const k=W.N.K,x=k.x+2,z=k.z,y=W.terrainY(x,z),front=x-1;
  const cage=W.cage=new THREE.Group(), shaft=new THREE.Group();
  for(const g of [cage,shaft]){g.position.set(x,y,z);W.scene.add(g);}
  const iron=mat('rusty_metal_02',1,1,{metalness:.54,roughness:.65,color:0x706357});
  const ochre=mat('rusty_metal_02',1,1,{metalness:.32,color:0xe9a33e});
  const steel=mat('metal_grate_rusty',1,1,{metalness:.51});
  const grid=mat('rock_wall_10',1,1,{color:0x736c60,side:THREE.DoubleSide});
  // Cada pieza móvil conserva su lote. Las guías y el brocal no viajan.
  function batch(parent){
    const sets=new Map();
    function beam(m,a,b,c,w,h,d,rx=0,rz=0){
      const g=boxUV(w,h,d,1.15).rotateX(rx).rotateZ(rz).translate(a,b,c);
      if(!sets.has(m))sets.set(m,[]);
      sets.get(m).push(g);
    }
    beam.flush=()=>{
      for(const [m,gs] of sets){
        const o=new THREE.Mesh(mergeGeometries(gs),m);
        o.castShadow=o.receiveShadow=true;parent.add(o);
      }
    };
    return beam;
  }
  // Cuatro paños arrancan en los propios vértices del techo recortado.
  const ribs=batch(shaft),panels=[];
  for(let n=0;n<4;n++){
    const g=new THREE.PlaneGeometry(3,height,6,1).rotateY(n*Math.PI/2);
    const {position:p,uv}=g.attributes;
    for(let i=0;i<p.count;i++){
      const a=p.getX(i)-half*Math.sin(n*Math.PI/2),c=p.getZ(i)-half*Math.cos(n*Math.PI/2);
      const b=p.getY(i)<0?W.ceilY(x+a,z+c)-y-.018:height;
      p.setXYZ(i,a,b,c);uv.setXY(i,uv.getX(i)*1.3,b*.43);
    }
    g.computeVertexNormals();panels.push(g);
  }
  grid.emissiveMap=grid.map;grid.emissive.setHex(0x465b71);
  const walls=new THREE.Mesh(mergeGeometries(panels),grid);walls.receiveShadow=true;shaft.add(walls);
  for(const s of [-1,1]){
    for(const t of [-1,1])ribs(iron,s*1.28,height/2,t*1.28,.116,height,.116);
    for(let h=3.15;h<height;h+=2.1){
      ribs(iron,s*1.37,h,0,.17,.19,2.88);
      ribs(iron,0,h,s*1.37,2.88,.19,.17);
      ribs(ochre,s*1.28,h+.18,-1.27,.13,.16,.13);
    }
    ribs(iron,0,1.48,s*1.25,.17,2.96,.14);
    ribs(iron,0,height*.5+1,s*1.25,.096,height-2,.091);
  }
  ribs.flush();
  const sky=new THREE.Mesh(new THREE.PlaneGeometry(3,3),new THREE.MeshBasicMaterial({color:0x9dbbd3}));
  sky.rotation.x=Math.PI/2;sky.position.y=height;shaft.add(sky);

  const beam=batch(cage);
  beam(steel,0,.054,0,2.12,.13,2.12);
  for(const s of [-1,1]){
    for(const t of [-1,1])beam(iron,s,1.27,t,.103,2.45,.103);
    for(const h of [.21,1.04,2.36]){
      beam(iron,0,h,s,2,.096,.092);
      if(s>0 || h>2)beam(iron,s,h,0,.092,.096,2);
    }
    beam(iron,0,1.26,s*1.09,.16,2.38,.13);
    beam(iron,0,12.15,s*.84,.034,19.5,.034);
    beam(ochre,0,2.35,s*.84,.2,.17,.14);
    for(const t of [-1,1])beam(iron,t*.79,2.09,s,.068,.62,.066,0,t*-.68);
    for(let i=-6;i<=6;i++)beam(iron,i*.145,1.26,s,.024,2.13,.027);
    beam(ochre,0,.62,s,2.05,.08,.056,0,s*.38);
    W.addCol(x-1.05,z+s-.05,x+1.05,z+s+.05,{wall:true});
  }
  // Testero y pupitre del operador. El centro del techo queda abierto.
  for(let i=-6;i<=6;i++)beam(iron,1,1.28,i*.145,.03,2.16,.024);
  beam(iron,.923,1.42,0,.153,.56,.4);
  // El esmalte del panel es mate: a medio metro el foco quemaba el rótulo.
  const enamel=mat('rusty_metal_02',1,1,{color:0x49351d,roughness:1,metalness:0});
  beam(enamel,.839,1.42,0,.033,.518,.35);
  for(const s of [-1,1])beam(iron,0,2.39,s*.84,2.1,.12,.14);
  beam(ochre,-1.055,2.29,0,.087,.162,2.12);
  beam.flush();
  W.addCol(x+.94,z-1,x+1.05,z+1,{wall:true});
  const plate=canvasTex(512,128,c=>{
    c.fillStyle='#241f19';c.fillRect(0,0,512,128);
    c.strokeStyle=c.fillStyle='#f0c470';c.lineWidth=5;c.strokeRect(5,5,502,118);
    c.textAlign='center';c.font='bold 80px Georgia';c.fillText('SUBIR  ↑',256,91);
  });
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(.31,.084),new THREE.MeshBasicMaterial({map:plate}));
  sign.position.set(.819,1.59,0);sign.rotation.y=-Math.PI/2;cage.add(sign);
  const button=new THREE.Mesh(new THREE.CylinderGeometry(.087,.087,.055,20),new THREE.MeshBasicMaterial({color:0x9c331b}));
  button.rotation.z=Math.PI/2;button.position.set(.8,1.394,0);cage.add(button);
  // Dos verjas de tijera. Se pliegan hacia las jambas sin invadir el pasillo.
  const leaves=[];
  for(const s of [-1,1]){
    const leaf=new THREE.Group();leaf.position.set(-1,0,s*.952);cage.add(leaf);
    const bar=batch(leaf);
    for(let j=0;j<=4;j++)bar(iron,0,1.221,-s*j*.234,.046,2.062,.026);
    for(let j=0;j<4;j++)for(let row=0;row<3;row++)for(const d of [-1,1])
      bar(iron,d*.022, .54+row*.67,-s*(j+.5)*.234,.019,.711,.024,d*.336);
    bar(ochre,0,1.22,-s*.924,.078,2.11,.056);
    bar(ochre,0,1.2,-s*.813,.073,.25,.056);
    for(const h of [1.08,1.32])bar(ochre,0,h,-s*.871,.067,.034,.14);
    bar.flush();leaves.push(leaf);
  }
  const col=W.addCol(front-.048,z-.96,front+.048,z+.96,{wall:true});
  const door={
    id:'lift_doors',pos:new V(front,y+1.41,z),open:false,locked:false,t:0,
    set(open){this.open=open;W.setCol(col,!open||this.t<.8);},
    apply(t){
      for(const leaf of leaves)leaf.scale.z=1-.91*THREE.MathUtils.smoothstep(t,0,1);
      W.setCol(col,!this.open||t<.8);
    }
  };
  const lift=W.lift={
    door,button,base:y+.119,rise:0,
    inside:(px,pz)=>px>=front+.41&&px<x+.95&&Math.abs(pz-z)<.95,
    threshold:p=>Math.abs(p.x-front)<.41&&Math.abs(p.z-z)<1.32,
    start(G){
      const P=G.player;
      let t=0;
      const pitch=P.pitch;
      // El jugador ya está congelado por la cinemática de escape.
      const ride=dt=>{
        t=Math.min(t+dt,5.5);
        lift.rise=14*THREE.MathUtils.smoothstep(t,0,5.5);
        cage.position.y=y+lift.rise;
        P.pitch=THREE.MathUtils.lerp(pitch,1.39,THREE.MathUtils.smoothstep(t,0,1.7));
        if(t===5.5)G.updaters.delete(ride);
      };
      G.updaters.add(ride);
    }
  };
  W.addInter({id:door.id,kind:'liftDoor',door,pos:door.pos,r:2.1});
  W.addInter({id:'elevator',kind:'elevator',pos:new V(x+.79,y+1.42,z),r:2.08,
    accessible:p=>lift.inside(p.x,p.z)});
}
