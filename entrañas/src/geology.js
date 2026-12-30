import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat } from './assets.js';
import { mulberry } from './util.js';

// Depósitos de calcita. Una sola malla por lote como antes: base ensanchada,
// surcos verticales, punta roma hacia arriba y dos gotas laterales en el techo.
export function calcite(ceiling) {
  const pos = [], idx = [], rng = mulberry(ceiling ? 872 : 678);
  function spur(x, z, h, width, n, profile) {
    const start = pos.length / 3, lean = (rng() - 0.5) * 0.13;
    for (let j = 0; j < profile.length; j++) {
      const [y, r] = profile[j];
      for (let i = 0; i < n; i++) {
        const a = i * Math.PI * 2 / n, t = y / 1.8;
        const groove = 1 + 0.11 * Math.sin(3 * a + t) + 0.14 * Math.cos(5 * a + 0.9 * t);
        const d = width * r * groove * (0.9 + rng() * 0.2);
        pos.push(x + Math.cos(a) * d + lean * t, y * h, z + Math.sin(a) * d * 0.89 + 0.035 * Math.sin(t * 4));
        if (j === 0) continue;
        const a0 = start + j * n + i, a1 = start + j * n + (i + 1) % n;
        idx.push(a0 - n, a0, a1 - n, a0, a1, a1 - n);
      }
    }
    const last = pos.length / 3 - n;
    for (let i = 1; i < n - 1; i++) idx.push(last, last + i + 1, last + i, start, start + i, start + i + 1);
  }
  spur(0, 0, 1, 1, 11, ceiling ?
    [[-0.18,0.49],[0.14,0.42],[0.3,0.29],[0.53,0.24],[0.89,0.147],[1.22,0.108],[1.53,0.047],[1.8,0.012]] :
    [[-0.16,0.46],[0.12,0.41],[0.34,0.32],[0.62,0.24],[0.77,0.25],[1.13,0.186],[1.49,0.13],[1.74,0.084],[1.8,0.035]]);
  const mini = [[-0.12,0.23],[0.44,0.16],[1.14,0.073],[1.8,0.018]];
  spur(0.22, 0.07, ceiling ? 0.62 : 0.41, 0.83, 6, mini);
  if (ceiling) spur(-0.15, -0.21, 0.36, 0.69, 5, mini);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
  if (ceiling) geo.rotateX(Math.PI);
  geo.computeVertexNormals(); return geo;
}

// Los puntales se agrupan por galería; la vía sigue un único trazado.
// Traviesas y carriles siguen la cota real; no modifican el recorrido ni las colisiones.
export function mineFrames(W, path) {
  const rng = mulberry(1831);
  const oak = mat('weathered_plank_siding', 1, 1, { vertexColors: true });
  const rust = mat('rusty_metal_02', 1, 1, { metalness: 0.36, roughness: 0.74 });
  function timber(length,w,depth){
    const g=new RoundedBoxGeometry(length,w,depth,1,.014);
    const {position:p,normal:n,uv}=g.attributes;
    const tint=[],variation=.86+.44*rng(), start=rng(), row=(.5+Math.floor(rng()*13))/13;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      // El eje X local es la fibra, incluso en las riostras y los pies derechos.
      // Muestrear una tabla completa, no el mosaico de tablones en cada cara.
      const cross=Math.abs(n.getZ(i))>.55?y/w:z/depth;
      uv.setXY(i,start+x*.48,row+cross*.059+.0025*Math.sin(16*x+start));
      const end=Math.abs(n.getX(i))>.8 ? .55 : 1;
      const k=end*variation*(.72+.35*Math.cos(Math.PI*x/length));
      tint.push(k*2.35,k*1.67,k*1.13);
    }
    g.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));return g;
  }
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], L = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z), wood = [], iron = [];
    const floor = d => W.floorY(a.x + (b.x - a.x) * d / L, a.z + (b.z - a.z) * d / L);
    const beam = (length,w,depth,x,y,z,angle) =>
      wood.push(timber(length,w,depth).rotateZ(angle).translate(x,y,z));
    const metal = (w, h, depth, x, y, z, pitch = 0) => {
      const g = new THREE.BoxGeometry(w, h, depth).toNonIndexed(), uv = g.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * Math.max(w, depth), uv.getY(j) * Math.max(h, depth));
      iron.push(g.rotateX(pitch).translate(x, y, z));
    };
    for (let d = 1.5; d < L - (i === 2 ? 5 : 0); d += 3.2) {
      const y = floor(d), tilt = 0.014 * (rng() - 0.5);
      beam(3.55, 0.26, 0.31, 0, y + 2.55, d, tilt);
      for (const side of [-1, 1]) {
        beam(2.69, 0.24, 0.25, side * 1.49, y + 1.12, d, Math.PI / 2 + side * 0.053);
        beam(0.92, 0.155, 0.19, side * 1.11, y + 2.12, d, -side * 0.79);
        metal(0.26, 0.086, 0.28, side * 1.44, y + 2.32, d);
        metal(0.27, 0.105, 0.28, side * 1.54, y + 0.19, d);
        metal(0.17, 0.39, 0.034, side * 1.42, y + 2.44, d - 0.15);
        for (const dy of [2.33, 2.55]) {
          const bolt = new THREE.CylinderGeometry(0.034, 0.034, 0.39, 6).toNonIndexed();
          iron.push(bolt.rotateX(Math.PI / 2).translate(side * 1.42, y + dy, d));
        }
      }
    }
    for (const [parts, material] of [[wood, oak], [iron, rust]]) {
      const m = new THREE.Mesh(mergeGeometries(parts), material);
      m.position.set(a.x, 0, a.z); m.rotation.y = yaw;
      m.castShadow = m.receiveShadow = true; W.scene.add(m);
    }
  }

  // Un único eje con acuerdos curvos; ambos carriles comparten exactamente
  // las mismas secciones en las uniones, incluso en la curva de la sala J.
  const [a,b,c]=path.map(p=>new THREE.Vector3(p.x,0,p.z));
  const track=new THREE.CurvePath();
  const toward=(p,q,d)=>p.clone().lerp(q,d/p.distanceTo(q));
  const j0=toward(b,a,3.8),j1=toward(b,c,3.8);
  const k0=toward(c,b,2),k1=c.clone().add(new THREE.Vector3(.74,0,0));
  track.add(new THREE.LineCurve3(a,j0));
  track.add(new THREE.QuadraticBezierCurve3(j0,b,j1));
  track.add(new THREE.LineCurve3(j1,k0));
  track.add(new THREE.QuadraticBezierCurve3(k0,c,k1));
  const sleepers=[], shoes=[], rails=[];
  const steps=Math.ceil(track.getLength()/.69)*3;
  const samples=[];
  for(let i=0;i<=steps;i++){
    const t=i/steps,p=track.getPoint(t),dir=track.getTangent(t);
    const across=new THREE.Vector3(dir.z,0,-dir.x);
    // Elevar la vía por encima del punto más alto entre las dos zapatas.
    let y=-Infinity;
    for(const s of [-.54,0,.54])y=Math.max(y,W.terrainY(p.x+s*across.x,p.z+s*across.z));
    p.y=y;samples.push({p,across});
  }
  for(let i=0;i<=steps;i++){
    const {p,across}=samples[i];
    p.y=Math.max(p.y,samples[Math.max(0,i-1)].p.y-.029,samples[Math.min(steps,i+1)].p.y-.029);
    if(i%3)continue;
    const yaw=Math.atan2(-across.z,across.x);
    const tie=timber(1.48+rng()*.09,.124,.198);
    sleepers.push(tie.rotateY(yaw+(rng()-.5)*.043).translate(p.x,p.y-.008,p.z));
    for(const side of [-1,1]){
      const q=p.clone().addScaledVector(across,.45*side);
      shoes.push(new THREE.BoxGeometry(.185,.021,.156).toNonIndexed().rotateY(yaw).translate(q.x,p.y+.061,q.z));
      for(const s of [-1,1]){
        const v=q.clone().addScaledVector(across,.072*s);
        shoes.push(new THREE.CylinderGeometry(.016,.017,.041,6).toNonIndexed().translate(v.x,p.y+.081,v.z));
      }
    }
  }
  // Perfil de acero en I. Caras contiguas, patín oxidado y cabeza pulida.
  const profile=[[-.06,.07],[-.06,.084],[-.015,.094],[-.015,.128],[-.035,.133],[-.035,.152],[-.029,.158],
    [.029,.158],[.035,.152],[.035,.133],[.015,.128],[.015,.094],[.06,.084],[.06,.07]];
  for(const side of [-1,1]){
    const pos=[],uv=[],colors=[],idx=[];
    for(let i=0;i<=steps;i++){
      const {p,across}=samples[i];
      for(let j=0;j<profile.length-1;j++){
        const n=pos.length/3;
        for(const [x,y] of [profile[j],profile[j+1]]){
          const q=p.clone().addScaledVector(across,side*.45+x);
          pos.push(q.x,p.y+y,q.z);uv.push(i*.25,x+y);
          colors.push(...(j>=5&&j<=7?[.72,.76,.77]:[.21,.135,.093]));
        }
        if(i){const prev=n-(profile.length-1)*2;idx.push(prev,n,prev+1,n,n+1,prev+1);}
      }
    }
    const geo=new THREE.BufferGeometry();
    for(const [attr,list,size] of [['position',pos,3],['uv',uv,2],['color',colors,3]])
      geo.setAttribute(attr,new THREE.Float32BufferAttribute(list,size));
    geo.setIndex(idx);geo.computeVertexNormals();rails.push(geo);
  }
  const steel=mat('rusty_metal_02',.42,.42,{metalness:.63,roughness:.48,vertexColors:true});
  for(const [parts,material] of [[sleepers,oak],[shoes,rust],[rails,steel]]){
    const m=new THREE.Mesh(mergeGeometries(parts),material);
    m.castShadow=m.receiveShadow=true;W.scene.add(m);
  }
}
