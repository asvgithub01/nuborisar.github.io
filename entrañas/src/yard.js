import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, canvasTex } from './assets.js';
import { mulberry } from './util.js';

// Taller de los Hale. X recorre la valla, +Z mira al jugador que llega a la casa.
function batch(parent, material) {
  const parts = [];
  function add(geo, x, y, z, tint, tilt=0, grain=false) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const {position:p, uv} = g.attributes, color = new THREE.Color(tint);
    const rgb = new THREE.BufferAttribute(new Float32Array(p.count*3),3);
    for(let i=0;i<p.count;i++){
      const a=p.getX(i), b=p.getY(i), c=p.getZ(i);
      if(grain){
        const vertical = grain==='up';
        // Una sola tabla del mapa de madera por listón, sin juntas transversales.
        uv.setXY(i, (vertical?b:a)*.56+x*.73, ((Math.round(x*13+y*7)+.5)%13)/13+(vertical?a:b)*.34+c*.17);
      } else {
        uv.setXY(i,(a+c+x)*1.6,(b+c*.7+y)*1.6);
      }
      const k = grain ? .29+.71*THREE.MathUtils.smoothstep(y+b,-.08,.56) : 1;
      rgb.setXYZ(i,color.r*k,color.g*k,color.b*k);
    }
    g.setAttribute('color',rgb);
    parts.push(g.rotateZ(tilt).translate(x,y,z));
  }
  add.box = (x,y,z,w,h,d,tint,angle=0,grain=false) =>
    add(new THREE.BoxGeometry(w,h,d),x,y,z,tint,angle,grain);
  add.flush = () => {
    const m = new THREE.Mesh(mergeGeometries(parts),material);
    m.castShadow=m.receiveShadow=true; parent.add(m); parts.length=0;
  };
  return add;
}

function cut(points, depth, bevel=.002) {
  const s=new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
  return new THREE.ExtrudeGeometry(s,{depth,bevelSegments:1,bevelSize:bevel,bevelThickness:bevel}).translate(0,0,-depth/2);
}

function boards() {
  const m=mat('weathered_plank_siding',1,1,{vertexColors:true});
  // Cal desvaída: que asome la madera en grietas y zonas sin pintura.
  m.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float paint=smoothstep(.031,.084,diffuseColor.g);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.425,.384)+diffuseColor.rgb,paint*.81);
    `);
  };
  return m;
}

export function yard(W, addNote) {
  const X=W.HOUSE.x0-6, Z=W.HOUSE.z0+5, Y=W.floorY(X,Z+1.6);
  const height=x=>W.floorY(X,Z+x)-Y;
  const R=mulberry(196311), wood=boards();
  const iron=mat('rusty_metal_02',1,1,{vertexColors:true,metalness:.36,roughness:.78,side:THREE.DoubleSide});
  function section(name) {
    const root=new THREE.Group(); root.name=name;
    root.position.set(X,Y,Z); root.rotation.y=-Math.PI/2; W.scene.add(root);
    return [root,batch(root,wood),batch(root,iron)];
  }
  const [,board,nail]=section('Valla Hale');
  const bolt=new THREE.CylinderGeometry(.009,.009,.006,8).rotateX(Math.PI/2);
  for(const start of [-6,1.5]){
    for(let i=0;i<=3;i++){
      const x=start+i*1.5, y=height(x), end=i===0||i===3;
      // Exactamente la tirada del poste original, incluso junto al buzón.
      const lean=(W.rng()-.5)*.045;
      if(x!==1.5){
        const h=end?1.13:1.04;
        board.box(x,y+h/2-.06,0,.129,h+.12,.129,0xd4cab9,lean,'up');
        board.box(x-lean*h,y+h,.0,.165,.052,.165,0xe9e1d1,lean,'side');
        board(new THREE.CylinderGeometry(.041,.107,.079,4,1,false,Math.PI/4),x-lean*h,y+h+.063,0,0xdedbc9,lean,'side');
      }
      if(i===3) continue;
      const dy=height(x+1.5)-y;
      for(const h of [.26,.72]) board.box(x+.75,y+dy/2+h,.042,1.5,.087,.058,0xb6a48b,Math.atan2(dy,1.5),'side');
      for(let j=0;j<8;j++){
        const a=x+.152+j*.171;
        if((start<0&&i===1&&j===3)||(start>0&&i===2&&j===5)) continue;
        const w=.051+R()*.012, base=y+dy*(a-x)/1.5;
        const broken=R()<.19, h=broken ? .38+R()*.42:.92+R()*.095;
        const top=broken?[[w,h],[.021,h-.11],[.008,h+.025],[-.018,h-.055],[-w,h+.008]]:
          [[w,h-.084],[.012,h],[-.014,h],[-w,h-.084]];
        const lean=(R()-.5)*(broken ? .23:.078);
        board(cut([[-w,.04],[w,.035],...top],.031),a,base,.086,
          R()<.18?0xab9a84:0xe9e8d8,lean,'up');
        for(const y of [.26,.72]) if(y<h-.09) nail(bolt,a-lean*y,base+y,.104,0x44332b);
      }
    }
    W.addCol(X-.12,Z+start-.07,X+.08,Z+start+4.57);
  }
  board.flush(); nail.flush();

  const [box,post,metal]=section('Buzón Hale');
  box.position.z+=1.6;
  W.addCol(X-.53,Z+1.46,X+.26,Z+1.74);
  post.box(0,.48,-.10,.14,1.24,.14,0xb6ab95,0,'up');
  post.box(0,1.062,.026,.245,.067,.57,0xe2d6be,0,'side');
  post(new THREE.BoxGeometry(.083,.43,.075).rotateX(.78),0,.87,.10,0xc3b5a2,0,'up');
  // Caja de chapa plegada con fondo real, tapa abatida y labio remachado.
  const enamel=0x80362c, rim=0xceb79a, dark=0x423e37;
  const arch=r=>Array.from({length:19},(_,i)=>[r*Math.cos(i*Math.PI/18),.155+r*Math.sin(i*Math.PI/18)]);
  const face=r=>[[r,0],...arch(r),[-r,0]];
  const shell=r=>[...face(r),...face(r-.007).reverse()];
  metal(cut(shell(.137),.505,.001),0,1.11,0,enamel);
  metal.box(0,1.104,0,.272,.017,.508,dark);
  metal(cut(face(.135),.009),0,1.11,-.252,dark);
  for(const z of [-.24,.246]) metal(cut(shell(.143),.014,.001),0,1.11,z,rim);
  metal(cut(face(.132),.009).rotateX(Math.PI/2),0,1.099,.257,enamel);
  metal(cut(shell(.133),.012,.001).rotateX(Math.PI/2),0,1.108,.257,rim);
  metal(new THREE.CylinderGeometry(.014,.014,.295,12).rotateZ(Math.PI/2),0,1.10,.253,dark);
  metal.box(0,1.406,.24,.046,.017,.084,rim);
  metal.box(0,1.097,.558,.055,.014,.05,dark);
  // Bandera de recogida, a la izquierda según se llega por el sendero.
  metal.box(-.154,1.35,.065,.016,.32,.022,0xd83c23);
  metal.box(-.154,1.491,.019,.018,.075,.113,0xe74429);
  for(const s of [-1,1]){
    metal(new THREE.CylinderGeometry(.027,.027,.039,12).rotateZ(Math.PI/2),s*.153,1.195,.065,dark);
    for(const z of [-.21,.212]) for(const y of [1.138,1.224])
      metal(bolt.clone().rotateY(Math.PI/2),s*.139,y,z,rim);
  }
  // Placa suspendida del travesaño, por delante del tirante y de los listones.
  for(const x of [-.11,.11]) metal.box(x,.965,.218,.012,.14,.012,dark);
  post.flush();metal.flush();
  const label=canvasTex(512,144,c=>{
    c.fillStyle='#252f2c';c.fillRect(0,0,512,144);
    c.strokeStyle=c.fillStyle='#e7d6a5';c.lineWidth=5;c.strokeRect(9,9,494,126);
    c.textAlign='center';c.font='bold 110px Georgia';c.fillText('H A L E',256,109);
    for(const x of [30,482]){c.beginPath();c.arc(x,72,8,0,Math.PI*2);c.fill();}
    for(let i=0;i<3200;i++){c.fillStyle=R()<.5?'#23140570':'#b38b532e';c.fillRect(R()*512,R()*144,R()*6,R()*3);}
  });
  const sign=new THREE.Mesh(new THREE.BoxGeometry(.318,.089,.015),new THREE.MeshStandardMaterial({map:label,roughness:.76}));
  sign.position.set(0,.89,.227);box.add(sign);
  // La carta sigue siendo el interactuable original, con su destello y su tirada de giro.
  const note=addNote(W,'n_buzon','buzon',X-.368,Z+1.6,{y:Y+1.09});
  note.obj.rotation.y=Math.PI/2+.037;
  note.obj.scale.set(.86,1,.87);
  const glint=note.obj.children.find(o=>o.isSprite);
  glint.scale.setScalar(.112);
  glint.position.set(.033,.039,-.085);
  const paper=canvasTex(384,540,c=>{
    c.fillStyle='#efdbac';c.fillRect(0,0,384,540);
    for(let i=0;i<3400;i++){c.fillStyle='#65401b22';c.fillRect(R()*384,R()*540,R()*4,R()*3);}
    c.translate(192,270);c.rotate(-Math.PI/2);
    c.fillStyle='#703627';c.fillRect(172,-167,72,85);c.strokeStyle='#f1d9a8';c.strokeRect(177,-161,62,73);
    c.fillStyle='#423526';c.font='italic 35px Georgia';c.fillText('Dr. Hale',-78,12);
    c.fillRect(-83,26,183,2);c.strokeStyle='#433729be';c.lineWidth=4;
    for(const r of [45,37]) {c.beginPath();c.arc(152,-109,r,0,7);c.stroke();}
    c.font='bold 18px Georgia';c.fillText('1963',131,-103);
    for(let i=0;i<4;i++){c.beginPath();c.moveTo(187,-125+i*10);c.lineTo(267,-118+i*10);c.stroke();}
  });
  note.obj.children[0].material=new THREE.MeshStandardMaterial({map:paper,roughness:.93});
}
