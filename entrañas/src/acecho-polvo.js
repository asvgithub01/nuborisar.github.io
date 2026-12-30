import * as THREE from 'three';
import { glowTex } from './assets.js';
import { mulberry } from './util.js';

// Dos lotes compartidos para toda la cueva. No se crean objetos ni se
// disparan eventos de ruido al caer. Solo se dibujan las partículas vivas.
export function makeDebris(G) {
  const rand=mulberry(0x5ca7), W=G.world;
  const local=new THREE.Object3D(), tint=new THREE.Color();
  function batch(name,geometry,material,capacity) {
    const mesh=new THREE.InstancedMesh(geometry,material,capacity);
    mesh.name=name; mesh.count=0; mesh.visible=false; mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    G.scene.add(mesh);
    return {mesh,next:0,pool:Array.from({length:capacity},()=>({life:0}))};
  }
  const dust=batch('Polvo de acecho',new THREE.PlaneGeometry(1,1),
    new THREE.MeshBasicMaterial({map:glowTex(),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.34}),48);
  const chips=batch('Calcita de acecho',new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshStandardMaterial({roughness:.91,flatShading:true}),24);
  let live=false;

  function emit(e) {
    const n=e.stalk.normal,p=e.pos;
    if (p.distanceToSquared(G.camera.position)>144) return;
    live=true;
    for(let i=0;i<6;i++) {
      const grit=i<2,b=grit?chips:dust,q=b.pool[b.next++%b.pool.length];
      q.x=p.x+n.x*.31+(rand()-.5)*.49;
      q.z=p.z+n.z*.31+(rand()-.5)*.49;
      q.y=Math.min(p.y+n.y*.23,W.ceilY(q.x,q.z))-.1;
      q.floor=W.floorY(q.x,q.z)+.02;
      q.vx=n.x*.34+(rand()-.5)*.62;
      q.vz=n.z*.34+(rand()-.5)*.62;
      q.vy=-.45-rand()*1.25;
      q.life=q.span=grit?2:1.1+rand()*.62;
      q.size=grit ? .013+rand()*.016:.115+rand()*.175;
      q.spin=rand()*6.28;
      q.tone=.58+rand()*.42;
    }
  }

  function tick(b,dt,grit) {
    const m=b.mesh;
    m.count=0;
    for (const q of b.pool) {
      if (q.life<=0 || (q.life-=dt)<=0) continue;
      q.vy=Math.max(grit?-16:-2.6,q.vy-dt*(grit?10:3.6));
      q.x+=q.vx*dt; q.z+=q.vz*dt; q.y+=q.vy*dt;
      if (q.y<=q.floor) { q.life=0; continue; }
      local.position.set(q.x,q.y,q.z);
      const age=q.span-q.life;
      if (grit) {
        local.rotation.set(q.spin+age*7,age*11,q.spin);
        local.scale.set(q.size,q.size*.66,q.size*1.35);
        tint.setRGB(.36,.29,.21).multiplyScalar(q.tone);
      } else {
        local.quaternion.copy(G.camera.quaternion);
        local.scale.setScalar(q.size*(.38+age));
        const light=G.player.flashOn || G.player.torchOn || G.player.nv ? .84 : .1;
        tint.setRGB(.74,.63,.49).multiplyScalar(light*q.tone*Math.min(1,age*8)*(q.life/q.span));
      }
      local.updateMatrix();
      m.setMatrixAt(m.count,local.matrix);m.setColorAt(m.count++,tint);
    }
    m.visible=m.count>0;
    if (m.visible) { m.instanceColor.needsUpdate=true; m.instanceMatrix.needsUpdate=true; }
  }

  function update(dt) {
    if (!live) return;
    tick(chips,dt,true); tick(dust,dt,false);
    live=chips.mesh.visible || dust.mesh.visible;
  }
  return {emit,update};
}
