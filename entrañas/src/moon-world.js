import { circuits, evidence } from './moon-line.js';
import { detailMoon } from './moon-detail.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, boxUV, canvasTex, glowTex } from './assets.js';
import { mulberry } from './util.js';
import { makeSpace } from './moon-space.js';
import { stone, fieldGear } from './field-gear.js';

const PI=Math.PI, V=THREE.Vector3;
export function buildMoonWorld() {
  const W=makeSpace(), root=W.root=new THREE.Group(), rng=W.rng=mulberry(195004);
  circuits(W);
  const slate=mat('rock_wall_10',1,1,{color:0x9dabb1}), basalt=mat('dark_rock_02'),
    paving=mat('dirty_concrete',1,1,{color:0x81929b,roughness:.72}), calcite=mat('concrete_wall_008',1,1,{color:0xc2cec9}),
    timber=mat('old_wood_floor',1,1,{color:0x98735b}), iron=mat('rusty_metal_02',1,1,{color:0x503d31,metalness:.4}),
    roof=mat('weathered_plank_siding',1,1,{color:0x414f5d}), black=new THREE.MeshBasicMaterial({color:0x060b11});
  const light=(color,power=1)=>new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(power)});
  const silver=light(0x9de3ec,1.3), amber=light(0xff9b45,1.55), glint=glowTex();
  W.glintMat=new THREE.SpriteMaterial({map:glint,color:0xffe6a1,blending:THREE.AdditiveBlending,depthWrite:false});
  // Estáticos por franja. Nunca una llamada de dibujo por ladrillo.
  const chunks=new Map(), dummy=new THREE.Object3D();
  function add(geo,m,x,y,d,rx=0,ry=0,rz=0){
    dummy.position.set(x,y,-d);dummy.rotation.set(rx,ry,rz);dummy.updateMatrix();
    const g=geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(dummy.matrix);
    const key=Math.floor(d/22)+'/'+m.id;
    if(!chunks.has(key))chunks.set(key,{list:[],m});
    chunks.get(key).list.push(g);
  }
  const block=(m,x,y,d,w,h,b,rx=0,ry=0,rz=0)=>add(boxUV(w,h,b,2.4),m,x,y,d,rx,ry,rz);
  function mesh(geo,m,x,y,d,parent=root){
    const o=new THREE.Mesh(geo,m);o.position.set(x,y,-d);parent.add(o);return o;
  }
  function halo(x,y,d,color,size,opacity=.28){
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:glint,color,opacity,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));
    sp.scale.set(size,size,1); sp.position.set(x,y,-d);root.add(sp);return sp;
  }
  function interact(id,x,y,d,label,r=2.55) {
    return W.addInter({id,kind:'moon',label,pos:new V(x,y,-d),r});
  }
  // Motivo de ojo tallado, repetido sólo sobre puntos de orientación.
  function eye(x,y,d,s=.5,m=silver) {
    for(const sign of [-1,1]) for(let i=0;i<12;i++){
      const a=i/12*PI,b=(i+1)/12*PI;
      const dx=s/6,dy=.41*s*sign*(Math.sin(b)-Math.sin(a));
      block(m,x-s+(i+.5)*dx,y+.205*s*sign*(Math.sin(b)+Math.sin(a)),d,Math.hypot(dx,dy)+.005,.044*s,.016,0,0,Math.atan2(dy,dx));
    }
    add(new THREE.TorusGeometry(.23*s,.045*s,5,28),m,x,y,d);
    block(m,x,y,d,.055*s,.28*s,.025);
  }
  function textSign(str,x,y,d,w=2,h=.44,warm=false,noise=rng){
    const tex=canvasTex(768,144,c=>{
      c.fillStyle=warm?'#392110':'#15202b';c.fillRect(0,0,768,144);
      c.fillStyle=c.strokeStyle=warm?'#ffcd81':'#c6e7ea';c.lineWidth=3;c.strokeRect(8,8,752,128);
      c.font='600 55px Georgia'; c.textAlign='center'; c.fillText(str,384,91,715);
      c.fillStyle='#0006'; for(let i=0;i<900;i++)c.fillRect(noise()*768,noise()*144,1+6*noise(),noise()*2);
    });
    mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex}),x,y,d);
  }
  function rock(x,y,d,sx,sy,sz){
    const geo=new THREE.IcosahedronGeometry(1,1),p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      const a=p.getX(i),b=p.getY(i),c=p.getZ(i),k=1+.13*Math.cos(a*7+b*4+c*3);
      p.setXYZ(i,a*sx*k,b*sy*k,c*sz*k);
    }
    geo.computeVertexNormals();
    add(geo,rng()>.57?slate:basalt,x,y,d,0,(rng()-.5)*.24);
  }
  function wall(x,d,w,b,h=2.9){
    const col=W.solid(x,d,w,b,h), rows=Math.max(2,Math.round(h/.43));
    block(basalt,x,h*.49,d,w-.035,h*.98,b-.035);
    for(let j=0;j<rows;j++){
      const len=Math.max(w,b), rowH=h/rows;
      for(let pos=0;pos<len-.025;){
        let size=Math.min(.72+rng()*.83,len-pos);
        if(len-pos-size<.3)size=len-pos;
        const a=pos+size/2-len/2;
        block(rng()>.23?slate:basalt,x+(w>b?a:0),(j+.5)*rowH,d+(b>w?a:0),
          w>b?size-.013:w+rng()*.04,rowH-.016,b>w?size-.013:b+rng()*.04,0,(rng()-.5)*.024);
        pos+=size;
      }
    }
    block(calcite,x,h-.02,d,w+.06,.095,b+.06);
    return col;
  }
  function arch(x,d,w,h) {
    for(const i of [-1,1]){
      const u=x+i*w/2;
      wall(u,d,.78,1.24,h);
      block(calcite,u,h,d,.98,.28,1.45);
      block(silver,u,h*.58,d-.647,.047,h*.59,.028);
    }
    for(let i=0;i<15;i++){
      const a=(i+.5)*PI/15;
      block(i===7?calcite:slate,x+Math.cos(a)*w*.5,h+Math.sin(a)*w*.5,d,.89,w*.106,1.23,0,0,a);
    }
    eye(x,h+w*.5,d-.65,.32);
  }
  function lamp(x,y,d){
    block(iron,x,y,d,.32,.5,.32);block(W.powerAt(d).material,x,y,d-.165,.19,.31,.015);
    block(iron,x,y+.28,d,.42,.075,.42);W.glow(d,halo(x,y,d-.22,0xffac5b,2.5));
  }
  // La iluminación del capítulo tiene un conjunto fijo de luces. Los
  // mecanismos animan intensidades, no añaden programas al renderer.
  root.add(new THREE.HemisphereLight(0xb7dcff,0x44332f,1.29));
  const key=new THREE.DirectionalLight(0xbde7ff,1.46);key.position.set(6,10,-3);root.add(key);
  for(const [x,y,d,r,c,p] of [[-2,4,8,16,0x83dcff,26],[4,6,25,22,0xaacfff,52],
    [0,6,43,32,0x6ab5ff,128],[0,2,60,14,0xffa152,26],[-3,7,80,35,0x99d5ff,160]]) {
    const l=new THREE.PointLight(c,p,r,1.7);l.position.set(x,y,-d);root.add(l);W.connect(d,l);
  }
  for(let d=1;d<=96;d+=10) block(paving,0,-.17,d,34,.34,10);
  block(basalt,0,15,46,44,1,112);
  // Paredes escalonadas con columnas de basalto, estalactitas y escombros.
  for(const [a,b,x] of [[-4,10,5.6],[10,31,8],[31,65,16],[65,97,13]]){
    for(const side of [-1,1]){
      const u=side*x;
      W.solid(side*(x+3),(a+b)/2,6,b-a);
      block(basalt,u+side*.65,7,(a+b)/2,1.3,15,b-a);
      for(let d=a;d<b;d+=1.55){
        rock(u+side*.9,6,d,1.12+rng()*.53,10+rng()*3,1.91);
        for(let i=0;i<4;i++)rock(u-side*rng()*.4,.04,d+rng(),.13+rng()*.34,.12+rng()*.56,.42);
      }
    }
  }
  for(let d=0;d<98;d+=2.1){
    const x=rng()*28-14;
    rock(x,14,d,4.7,1+rng()*2.2,4);
    add(new THREE.ConeGeometry(.68,2+rng()*5,7),slate,x,12,d,PI);
  }
  for(const [d,opening] of [[-4,0],[10,5.6],[31,8],[65,13],[97,0]]){
    for(const sign of [-1,1]){
      const width=18-opening;
      block(basalt,sign*(18-width*.5),7,d,width,16,.22);
    }
  }
  // Patio del primer encuentro. La piedra calada deja ver al vigía.
  wall(0,5.7,5.4,.74,1.24);
  for(const side of [-1,1])wall(side*4.4,8,2.45,.76,3.8);
  arch(0,9.3,6.1,3.8);
  const bell=fieldGear('campana');bell.scale.setScalar(2.2);root.add(bell);W.bell=bell;
  W.reflex=mesh(new THREE.SphereGeometry(.11,12,8),silver,-2,1,14);
  W.reflexHalo=halo(0,1,14,0xacf7ff,2);
  // Muro de los tres quiebros. Las aberturas alternan de lado.
  wall(-3.1,15,9.8,1,2.88);wall(4,19.5,8,1,1.29);
  wall(3.2,23.5,9.6,1,3.4);wall(-3,27,6.6,.93,1.3);
  eye(.7,1.84,14.46,.52);eye(-.45,1.85,22.96,.5);
  wall(-6.8,21,2.4,1.5,2.75);
  arch(0,31,9,4.15);wall(-6.4,31,3.2,1.18,5);wall(6.4,31,3.2,1.18,5);
  // Ojos de luz en la piedra, suelo mojado.
  function oculus(x,y,d,r){
    for(let i=0;i<32;i++){
      const a=i*PI/16;
      block(i%4?slate:calcite,x+r*Math.cos(a),y+r*Math.sin(a),d,.27*r,r*.192,.72,0,0,a);
    }
    add(new THREE.TorusGeometry(r*.87,.04,8,72),silver,x,y,d-.04);
    add(new THREE.CircleGeometry(r*.86,72),black,x,y,d);
    const crescent=canvasTex(512,512,c=>{
      c.fillStyle='#bbecff';c.beginPath();c.arc(256,256,245,0,PI*2);c.fill();
      c.globalCompositeOperation='destination-out';c.beginPath();c.arc(314,220,218,0,PI*2);c.fill();
    });
    mesh(new THREE.PlaneGeometry(r*1.54,r*1.54),new THREE.MeshBasicMaterial({map:crescent,transparent:true,opacity:.94}),x,y,d-.13);
    halo(x,y,d-.25,0x69caff,6*r,.3);
  }
  oculus(0,8.35,61,3.65);oculus(0,7.81,95,4.25);
  function water(x,d,w,l){
    const m=mat('dirty_concrete',1.8,2.5,{color:0x335369,metalness:.34,roughness:.12,normalScale:new THREE.Vector2(.36,.16)});
    m.normalMap.repeat.set(1.46,6);m.color.setHex(0x456885);
    const o=mesh(boxUV(w,.025,l,3),m,x,0,d);o.receiveShadow=true;
    (W.waterMats ||= []).push(m);
    for(let i=0;i<68;i++)block(i%8===0?silver:calcite,x+(rng()-.5)*w*.85,.018,d+(rng()-.5)*l,.04+rng()*.25,.005,.017);
  }
  water(0,45,6,16);water(-10.4,46,6,25);
  for(const s of [-1,1])wall(s*3.17,45,.48,16,1.23);
  for(const d of [38,44,50,56]) {
    wall(-9.8,d,5.8,.61,1.26);wall(-6.3,d+1.55,1.45,2,2.46);
    for(let i=0;i<5;i++)block(timber,-10.9,.036,d-1.6+i*.21,4,.06,.2);
  }
  function house(x,d,w,b,h,lit) {
    W.solid(x,d,w,b,h+.8);
    block(slate,x,h*.5,d,w,h,b);
    // El tejado continúa en un hastial, no flota sobre una caja vacía.
    const gable=new THREE.CylinderGeometry(1,1,w,3,1);
    gable.rotateY(Math.PI/2).rotateZ(Math.PI/2).scale(1,.79,b*.58);
    add(gable,slate,x,h+.37,d);
    for(const s of [-1,1]){
      block(roof,x,h+.55,d+s*b*.26,w+.57,.17,b*.61,s*.46);
      block(timber,x+s*(w/2-.06),h*.5,d-b/2,.16,h,.28);
      for(let j=0;j<2;j++){
        const u=x+s*(w*.28+j*.17);
        block(lit?W.powerAt(d).material:black,u,h*.58,d-b/2-.02,.13,.61,.06);
      }
    }
    block(black,x,.89,d-b/2-.02,1.08,1.79,.05);
    block(calcite,x,1.9,d-b/2-.025,1.48,.21,.23);
    for(let i=0;i<5;i++)block(roof,x-.4+i*.2,.75,d-b/2-.061,.167,1.5,.04);
    block(timber,x,h-.14,d-b/2-.086,w+.28,.2,.26);
    if(lit)W.glow(d,halo(x+w*.28,h*.58,d-b/2-.13,0xffb76b,1.62,.2));
  }
  for(const [x,d,w,b,h,k] of [[11,36,6,4,3.8,1],[7,43,4,4,3.05,0],[14.9,44,2,5,4,1],
    [8.6,51,5,4,3.4,1],[13.2,56,4.2,3.6,3,0],[-13.6,35,3.4,3,3.5,1],
    [-13.7,51.4,3.8,4,4.25,0],[-11,60,7,3.5,3.2,1],[-12.6,65,6,3,5,0],[11.3,64,7.4,3,4.2,0]])house(x,d,w,b,h,k);
  for(const [x,d] of [[-5,36],[6,38],[-4.8,48],[5,54],[-5,58],[13.85,50],[4.5,77],[-7,88]]){
    wall(x,d,1.35,1.27,2.4); lamp(x,2.72,d);
  }
  // Lavadero de Harlan: la película está en un bote de 16 mm.
  block(timber,12.25,.78,48.48,2,.15,1);W.solid(12.25,48.48,2,1,.87);
  for(const x of [11.46,13])block(iron,x,.36,48.48,.11,.73,.77);
  for(let i=0;i<7;i++) add(new THREE.CylinderGeometry(.113,.079,.04,14),calcite,11.44+(i%4)*.43,.88,48.61-Math.floor(i/4)*.32);
  W.reel=mesh(new THREE.CylinderGeometry(.21,.21,.105,32),iron,12.65,.954,48.26);
  W.reelGlow=halo(12.65,1.035,48.26,0xffc889,1.1,.75);
  interact('film',12.65,1,47.78,'Recoger el negativo de Harlan');
  textSign('H. WELLS   /   1950',12.25,.77,47.956,1.44,.19,true);
  // Cabina, bobinas y caja de proyección en el eje del pueblo.
  wall(-9,65,14,1.24,5.6);wall(9,65,14,1.24,5.6);arch(0,64.9,4.36,3.3);
  W.gate=mesh(boxUV(4.05,4.5,.44),iron,0,2.22,65);W.gateBox=W.solid(0,65,4.09,.5,4.5);
  block(timber,0,.91,60,2.7,.18,1.28);W.solid(0,60,2.7,1.28,1.4);
  for(const x of [-1.17,1.17])block(iron,x,.44,60,.13,.9,1.2);
  block(iron,0,1.31,60,1.16,.64,.62); lamp(1,1.31,60);
  // Proyector de arrastre mecánico. Pies, ventilación, óptica y manivela excéntrica.
  const brass=mat('rusty_metal_02',.35,.35,{color:0xe9b870,roughness:.48,metalness:.22});
  block(brass,0,1.606,60,1.19,.027,.65);
  block(brass,0,1.046,60,1.19,.046,.68);
  for(const s of [-1,1]){
    block(iron,s*.38,1.7,60,.089,.51,.092);
    for(let i=0;i<8;i++)block(black,s*.584,1.33,59.81+.05*i,.016,.196,.026);
    block(timber,s*1.17,.73,60,.22,.11,1.08);
    for(let y of [.15,.64])block(iron,s*1.17,y,60,.18,.055,.84);
  }
  block(timber,0,.29,60.27,2.38,.13,.115);
  for(const y of [.65,.8])block(iron,0,y,60,2.56,.04,.16);
  for(const [x,r,w,m] of [[-.664,.158,.2,iron],[-.786,.14,.083,brass],[-.837,.11,.029,black]])
    add(new THREE.CylinderGeometry(r,r,w,22),m,x,1.38,60,0,0,PI/2);
  W.crank=new THREE.Group();root.add(W.crank);W.crank.position.set(.66,1.34,-59.86);
  mesh(new THREE.CylinderGeometry(.055,.055,.22,14).rotateZ(PI/2),brass,0,0,0,W.crank);
  mesh(boxUV(.045,.274,.04),brass,.11,-.12,0,W.crank);
  mesh(new THREE.CylinderGeometry(.04,.04,.21,12).rotateZ(PI/2),timber,.19,-.24,0,W.crank);
  W.reels=[];
  for(const x of [-.38,.38]){
    const reel=mesh(new THREE.CylinderGeometry(.35,.35,.15,32).rotateX(PI/2),iron,x,1.94,60);
    for(let i=0;i<6;i++)mesh(new THREE.CircleGeometry(.069,14),black,.206*Math.cos(i*PI/3),.206*Math.sin(i*PI/3),-.081,reel);
    mesh(new THREE.TorusGeometry(.343,.012,6,40),brass,0,0,-.076,reel);
    mesh(new THREE.TorusGeometry(.296,.006,5,40),brass,0,0,-.077,reel);
    mesh(new THREE.CylinderGeometry(.062,.062,.1,18).rotateX(PI/2),brass,0,0,-.09,reel);
    W.reels.push(reel);
  }
  textSign('CANDIL   /   16 MM',0,1.29,59.67,1,.27,true);
  interact('project',0,1.5,59.23,'Girar la manivela del proyector',3.2);
  // Placas de cristal accesibles sin pilas ni arma. Dos atajos laterales.
  for(const [x,d] of [[-6,70],[6,70],[-5,81],[6.5,86],[0,90]])wall(x,d,5.2,.92,1.27);
  for(const [x,d] of [[0,73],[2,81],[-9,85],[8,75]])wall(x,d,1.7,2.4,3.83);
  // Azogue manchado y marcas de calibración. No hay un segundo render
  // de la escena ni una cámara extra por espejo.
  const glass=canvasTex(512,512,c=>{
    const R=mulberry(1953), gradient=c.createLinearGradient(64,0,430,512);
    for(const [p,col] of [[0,'#27424c'],[.25,'#537983'],[.33,'#e1fff6'],[.38,'#85c4cb'],[.4,'#c7e1d6'],[.62,'#294f62'],[.86,'#527789'],[1,'#153346']])gradient.addColorStop(p,col);
    c.fillStyle=gradient;c.fillRect(0,0,512,512);
    c.translate(256,256);
    for(let j=0;j<6200;j++){
      const a=R()*2*PI,r=255-246*R()**3;
      c.fillStyle=R()>.4?'#0c141446':'#e6efd533';c.fillRect(Math.cos(a)*r,Math.sin(a)*r,1+R()*3,1+R()*2);
    }
    for(let i=0;i<96;i++){
      c.rotate(PI/48);c.fillStyle='#efe5ba'; c.fillRect(-1,211,2,i%8?8:21);
    }
    for(const r of [42,205,235]){c.beginPath();c.arc(0,0,r,0,2*PI);c.strokeStyle='#c1e6db';c.stroke();}
    for(let i=0;i<125;i++){c.rotate(R()*PI);c.fillStyle='#cefff735';c.fillRect(R()*392-196,R()*408-204,1,R()*38);}
  });
  W.mirrors=[];
  for(const s of [-1,1]){
    const x=s*10.4,d=s<0?76:83, id=s<0?'west':'east';
    wall(x,d,1.92,1.08,1.04);
    const pivot=new THREE.Group();pivot.position.set(x,2,-d);root.add(pivot);
    const disk=mesh(new THREE.CircleGeometry(.84,36),new THREE.MeshStandardMaterial({map:glass,emissiveMap:glass,metalness:.28,roughness:.27,side:THREE.DoubleSide}),0,0,0,pivot);
    mesh(new THREE.TorusGeometry(.86,.065,8,36),iron,0,0,0,pivot);
    mesh(new THREE.TorusGeometry(.806,.012,6,50),brass,0,0,-.046,pivot);
    for(const side of [-1,1]){
      block(brass,x+.96*side,1.57,d,.074,1.14,.14);
      add(new THREE.CylinderGeometry(.088,.088,.23,12),brass,x+.931*side,2,d,0,0,PI/2);
    }
    for(let i=0;i<12;i++){
      const a=2*PI*i/12;
      mesh(new THREE.CylinderGeometry(.026,.026,.06,8).rotateX(PI/2),brass,.86*Math.cos(a),.86*Math.sin(a),-.064,pivot);
    }
    const ray=mesh(new THREE.CylinderGeometry(.26,.64,1,16,1,true),new THREE.MeshBasicMaterial({transparent:true,opacity:.11,color:0xb6f3ff,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}),0,0,0);
    const dest=new V(0,5,-92),dir=dest.clone().sub(pivot.position);
    ray.scale.y=dir.length();ray.position.copy(pivot.position).lerp(dest,.5);
    ray.quaternion.setFromUnitVectors(new V(0,1,0),dir.normalize());ray.visible=false;
    W.mirrors.push({id,pivot,disk,ray});
    halo(x,2,d,0x68dffc,3.5);
    interact(id,x,1.62,d-.69,'Orientar el espejo '+(s<0?'oeste':'este'),3);
    block(amber,x,1.09,d-.62,.59,.08,.08);
  }
  for(const x of [-2,2]){
    wall(x,94,1.86,1.12,1.08);
    block(iron,x,1.31,94,1.4,.51,.89);lamp(x+.5,1.86,94);
    textSign(x<0?'01  /  COMPUERTA':'02  /  CORREO',x,1.34,93.54,1.24,.31,true);
    interact(x<0?'seal':'send',x,1.3,93.27,x<0?'Circuito 01 · Sellar la brecha':'Circuito 02 · Enviar el móvil',2.45);
  }
  eye(0,3.1,94,1.11,amber);
  for(const [id,x,d] of [['trampa_flash',2.93,6.6],['trampa_flash',-3.9,32.8],['pilas',-3,3],['bengala',-5,17],['venda',-12,44.9],['spray',6,59],['bengala',-2,68]]){
    const it=interact('luna_'+id+d,x,.31,d,'Recoger '+id);
    it.kind='pickup';it.item=id;it.n=id==='bengala'?2:1;
    const o=new THREE.Group();o.position.set(x,.04,-d);root.add(o);it.obj=o;
    const sp=new THREE.Sprite(W.glintMat);sp.scale.setScalar(.32);sp.position.y=.23;o.add(sp);
  }
  // Solo un halo localizado, no un destello de pantalla ni otra luz dinámica.
  W.burst=halo(0,.66,0,0xbbefff,2.5,0);
  W.burst.visible=false;
  W.discharge=pos=>{
    W.burst.position.copy(pos);W.burst.position.y=.48;
    W.burst.visible=true;W.burst.material.opacity=.88;
  };
  // Fragmentos del derrumbe, sin colisión en la zona de inicio.
  for(let i=0;i<46;i++){
    const m=stone(); m.position.set(rng()*6-3,.04,rng()*5-3);m.scale.setScalar(.45+rng()*1.7);m.rotation.y=rng()*6;root.add(m);
  }
  // Polvo de mica, sin destellos a pantalla completa.
  const dust=new THREE.BufferGeometry(),pts=[];
  for(let i=0;i<1700;i++)pts.push(rng()*30-15,rng()*11,-rng()*96);
  dust.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
  const flecks=new THREE.Points(dust,new THREE.PointsMaterial({color:0x88cff2,map:glint,size:.088,transparent:true,depthWrite:false,opacity:.48}));
  root.add(flecks);
  detailMoon(W,{mesh,add,root,block,iron,timber,slate,calcite,silver});
  evidence(W,{block,mesh,add,root,iron,timber,black,silver,interact,textSign});
  for(const {list,m} of chunks.values()){
    const o=mesh(mergeGeometries(list),m,0,0,0);o.receiveShadow=true;o.castShadow=m===slate||m===basalt;
  }
  chunks.clear();
  W.animate=(dt,t,flags)=>{
    if(W.burst.visible){
      W.burst.material.opacity*=Math.exp(-5.3*dt);
      if(W.burst.material.opacity<.009)W.burst.visible=false;
    }
    W.powerUpdate(flags,dt);W.movingSun(t);
    flecks.position.y=Math.sin(t*.36)*.38;
    for(const m of W.waterMats)m.normalMap.offset.x=t*.013;
    W.gate.position.y=THREE.MathUtils.damp(W.gate.position.y,flags.project?7:2.22,3.5,dt);
    if(W.gateBox.on && W.gate.position.y>4.65){W.gateBox.on=false;W.invalidate();}
    for(const r of W.reels)if(flags.project)r.rotation.z+=dt*2;
    if(flags.project)W.crank.rotation.x+=dt*3.1;
    W.reel.visible=W.reelGlow.visible=!flags.film;
    for(const {id,pivot,disk,ray} of W.mirrors){
      pivot.rotation.y=THREE.MathUtils.damp(pivot.rotation.y,flags[id]?Math.sign(pivot.position.x)*1.12:0,3,dt);
      disk.material.emissive.setHex(flags[id]?0xc7ffff:0x799aa0);
      ray.visible=!!flags[id];
    }
  };
  return W;
}
