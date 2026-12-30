import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, canvasTex } from './assets.js';
import { mulberry } from './util.js';

// Una lámpara de seguridad de latón y esmalte, no una luz adicional.
// La llama y el encendido pertenecen a W.addLamp, como en las partidas antiguas.
let prototype;
export function pitLamp(){
  if(prototype)return prototype.clone();
  const lamp=prototype=new THREE.Group(), pieces=[];
  const brass=0xc49250, enamel=0x40746d, black=0x383531;
  function add(geo,color,x=0,y=0,z=0){
    const g=geo.index?geo.toNonIndexed():geo, c=new THREE.Color(color);
    const rgb=new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
    for(let i=0;i<rgb.count;i++)rgb.setXYZ(i,c.r,c.g,c.b);
    g.setAttribute('color',rgb);pieces.push(g.translate(x,y,z));
  }
  function lathe(profile,color){
    add(new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),28),color);
  }
  lathe([[0,0],[.072,0],[.078,.008],[.078,.022],[.07,.03],[.07,.069],[.06,.08],[0,.08]],enamel);
  lathe([[0,.08],[.077,.08],[.077,.092],[.038,.095],[.025,.107],[.018,.12],[0,.12]],brass);
  lathe([[0,.244],[.075,.244],[.08,.258],[.065,.266],[.054,.298],[.051,.318],[0,.318]],enamel);
  lathe([[.051,.3],[.058,.313],[.057,.325],[.027,.34],[0,.34]],brass);
  for(const [r,y] of [[.078,.013],[.07,.064],[.076,.084],[.072,.247],[.08,.257],[.054,.308]])
    add(new THREE.TorusGeometry(r,.0035,6,24).rotateX(Math.PI/2),brass,0,y);
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    if(i%2===0)add(new THREE.CylinderGeometry(.0036,.0036,.16,6),brass,.068*Math.sin(a),.167,.068*Math.cos(a));
    add(new THREE.BoxGeometry(.012,.021,.005).rotateX(-.32).rotateY(a),black,.061*Math.sin(a),.282,.061*Math.cos(a));
  }
  add(new THREE.TorusGeometry(.022,.005,7,18),black,0,.35);
  add(new THREE.TorusGeometry(.041,.004,7,22).rotateY(Math.PI/2),brass,0,.402);
  add(new THREE.CylinderGeometry(.018,.018,.016,12).rotateX(Math.PI/2),brass,0,.046,.069);
  const metal=new THREE.Mesh(mergeGeometries(pieces),mat('rusty_metal_02',.6,.6,{vertexColors:true,metalness:.39,roughness:.7}));
  const glass=new THREE.Mesh(new THREE.CylinderGeometry(.053,.056,.152,24,1,true),
    new THREE.MeshStandardMaterial({color:0xc2b692,roughness:.27,opacity:.32,transparent:true,depthWrite:false}));
  glass.position.y=.169;lamp.add(metal,glass);
  return lamp.clone();
}

// Sarga con orillos teñidos, desgaste y pequeñas fibras. La normal y la
// rugosidad de la tela original se comparten entre todos los recogibles.
let rag;
export function cloth(){
  if(rag)return rag.clone();
  const rnd=mulberry(518);
  const map=canvasTex(768,512,(c,w,h)=>{
    c.fillStyle='#beac8a';c.fillRect(0,0,w,h);
    for(const x of [36,53,w-65,w-39]){
      c.fillStyle='#71382c';c.fillRect(x,0,x===53||x===w-65?12:4,h);
    }
    for(let i=0;i<200;i++){
      const x=rnd()*w,y=rnd()*h,r=9+rnd()*62;
      const grad=c.createRadialGradient(x,y,0,x,y,r);
      grad.addColorStop(0,'#51301930');grad.addColorStop(1,'#56362100');
      c.fillStyle=grad;c.fillRect(x-r,y-r,r*2,r*2);
    }
    for(let i=0;i<w;i+=2){
      c.fillStyle=i%4?'#251d1422':'#ffe6b83d';
      c.fillRect(i,0,1,h);c.fillRect(0,i,w,1);
    }
    for(let i=0;i<22000;i++){
      c.fillStyle=rnd()>.5?'#30241b49':'#ffedd338';c.fillRect(w*rnd(),h*rnd(),rnd()*6,1);
    }
    for(const x of [16,w-16])for(let y=0;y<h;y+=12){
      c.fillStyle='#49331e';c.fillRect(x,y,2,7);
    }
    for(let i=0;i<w;i+=2){
      c.clearRect(i,0,2,rnd()*16);c.clearRect(i,h-18*rnd(),2,18);
    }
  });
  const material=mat('denim_fabric_03',1.8,1.3,{map,roughness:1,side:THREE.DoubleSide,alphaTest:.49,vertexColors:true});
  // La tela vuelve sobre sí misma: dos pliegues redondeados y bordes sueltos.
  const g=new THREE.PlaneGeometry(1,1,44,74),{position:p,uv}=g.attributes;
  const colors=[];
  for(let i=0;i<p.count;i++){
    const u=uv.getX(i)-.5,v=uv.getY(i),a=v*2.35*Math.PI;
    const z=.134*Math.sin(a-.69)*(1-.14*u);
    const fold=.007*Math.sin(u*19+v*5)+.004*Math.cos(u*32-6*v)+.002*Math.sin(u*59+v*21);
    const y=.015+v*.061+fold+.017*Math.pow(Math.abs(z)/.14,5)*Math.cos(a-.69);
    p.setXYZ(i,.39*u+.023*Math.sin(v*7)+.009*Math.sin(z*19+u),y,z+.018*Math.sin(u*8+v));
    const k=.58+.41*v+.12*Math.sin(19*u+5*v);colors.push(k,k,k);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
  rag=new THREE.Mesh(g,material);rag.castShadow=rag.receiveShadow=true;
  return rag.clone();
}
