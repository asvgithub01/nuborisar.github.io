import * as THREE from 'three';
import { mat, canvasTex } from './assets.js';
import { fbm, mulberry } from './util.js';

let pebble, stoneMat;
export function stone() {
  if (!pebble) {
    // Pizarra fracturada con una veta diagonal de calcita. La deformación
    // sólo depende de la posición, también en las costuras de las UV.
    pebble = new THREE.IcosahedronGeometry(1,7);
    const p = pebble.attributes.position, rgb = [], v = new THREE.Vector3();
    for (let i=0;i<p.count;i++) {
      v.fromBufferAttribute(p,i);
      const {x,y,z} = v, grain = fbm(x*4+y*3+13,z*6-y*3);
      const r = .94+.23*(fbm(3+x+y,z-y)-.5)+.12*(grain-.5);
      v.multiplyScalar(r);
      v.y = Math.min(.69+.08*x,Math.max(-.71+.12*z,v.y));
      v.x = Math.min(.84-.22*y,v.x); v.z = Math.max(-.78+.12*x,v.z);
      p.setXYZ(i,v.x*.056,v.y*.053,v.z*.046);
      const band = Math.abs(y+.38*x+.15*z+.16*(grain-.5)-.12);
      const chalk = Math.exp(-band*band*330), c=.66+grain*.66;
      rgb.push(c+chalk*.91,c+chalk*.86,c*.98+chalk*.71);
    }
    pebble.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    pebble.computeVertexNormals();
    stoneMat = mat('rock_wall_10',.74,.51,{color:new THREE.Color(3.2,3.55,3.95),vertexColors:true,normalScale:new THREE.Vector2(.62,.62),roughness:.95});
  }
  return new THREE.Mesh(pebble,stoneMat);
}

const surface = {};
export function worn(kind) {
  if (surface[kind]) return surface[kind];
  const wood = kind === 'wood', cloth = kind === 'cloth';
  const base = mat(wood ? 'weathered_plank_siding' : cloth ? 'denim_fabric_03' : 'rusty_metal_02',.7,.58);
  if (wood) {
    for (const t of [base.map, base.normalMap, base.roughnessMap]) if (t) t.rotation = Math.PI/2;
    base.color.setHex(0xcea788);
  } else {
    // El albedo de la tela y del latón cambia, el relieve se conserva.
    const rng = mulberry(803);
    base.map = canvasTex(256,256,c=>{
      c.fillStyle=cloth?'#e4d7b8':'#c4964e';c.fillRect(0,0,256,256);
      for(let i=0;i<8000;i++) {
        c.fillStyle=i%3?'#3f2a1616':'#fffce735';
        c.fillRect(rng()*256,rng()*256,rng()*6,.4+rng());
      }
      if(cloth) for(let j=0;j<256;j+=4) {
        c.fillStyle='#50403022'; c.fillRect(0,j,256,1);c.fillRect(j,0,1,256);
      }
    });
    base.metalness=cloth?0:.58; base.roughness=cloth?.96:.51;
    base.normalScale.setScalar(cloth?.52:.32);
  }
  return surface[kind]=base;
}

export function fieldGear(id) {
  const g = new THREE.Group();
  const part=(geo,m,x,y,z,rz=0)=>{
    const a=new THREE.Mesh(geo,m); a.position.set(x,y,z); a.rotation.z=rz; g.add(a); return a;
  };
  if(id==='trampa_flash'){
    const brass=worn('brass'),housing=mat('rusty_metal_02',.35,.35,{color:0x57595b});
    const glass=new THREE.MeshBasicMaterial({color:0x89dcf2});
    part(new THREE.BoxGeometry(.202,.142,.08),housing,0,.071,0);
    for(const side of [-1,1]){
      part(new THREE.BoxGeometry(.015,.157,.082),brass,side*.084,.073,0);
      part(new THREE.TorusGeometry(.051,.008,7,24),brass,0,.075,side*.043);
      part(new THREE.SphereGeometry(.046,16,12),glass,0,.075,side*.044).scale.z=.54;
    }
    part(new THREE.TorusGeometry(.025,.006,6,16),brass,0,.161,0);
  } else if(id==='campana'||id==='senuelo'){
    const brass=worn('brass');
    const profile=[[.001,.059],[.014,.055],[.021,.046],[.024,.019],[.035,.007],[.035,.004],[.031,.003],[.02,.022],[.016,.043],[.001,.054]];
    part(new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),28),brass,0,0,0);
    part(new THREE.TorusGeometry(.009,.0023,6,14),brass,0,.063,0);
    part(new THREE.SphereGeometry(.009,12,8),brass,0,.01,0);
    if(id==='senuelo') part(new THREE.TorusGeometry(.055,.005,7,28),worn('cloth'),.059,.006,0).rotation.x=Math.PI/2;
  } else if(id==='venda'){
    const gauze=worn('cloth');
    part(new THREE.CylinderGeometry(.036,.036,.078,32,1,true),gauze,0,.036,0,Math.PI/2);
    for(const side of [-1,1]) {
      part(new THREE.RingGeometry(.012,.036,32),gauze,side*.039,.036,0).rotation.y=side*Math.PI/2;
      for(let i=0;i<4;i++) part(new THREE.TorusGeometry(.014+i*.006,.001,4,32),gauze,side*.039,.036,0).rotation.y=Math.PI/2;
    }
    part(new THREE.BoxGeometry(.077,.002,.081),gauze,0,.002,.04);
  } else if(id==='pilas'){
    const label=canvasTex(512,512,c=>{
      c.fillStyle='#152424';c.fillRect(0,0,512,512);c.fillStyle='#b3602b';c.fillRect(0,0,512,116);
      c.fillStyle='#ece7ca';c.fillRect(0,112,512,6);c.font='bold 58px sans-serif';c.fillText('+',112,85);c.fillText('+',368,85);
      for(const x of [115,370]){c.save();c.translate(x,440);c.rotate(-Math.PI/2);c.fillText('VOLT',0,0);c.font='24px sans-serif';c.fillText('1.5 V    ALKALINE',0,40);c.restore()}
    });
    const m=new THREE.MeshStandardMaterial({map:label,roughness:.48,metalness:.26});
    for(const side of [-1,1]){
      part(new THREE.CylinderGeometry(.014,.014,.09,24),m,0,.014,side*.017,side*Math.PI/2);
      part(new THREE.CylinderGeometry(.005,.005,.006,12),worn('brass'),-side*.047,.014,side*.017,Math.PI/2);
    }
  } else return null;
  return g;
}
