import * as THREE from 'three';
import { boxUV, mat } from './assets.js';
import { mulberry } from './util.js';

// Sección de la talla, desde el fondo de la pupila hasta la roca sin labrar.
// Cada fila da radio, profundidad, mezcla con la forma de almendra, tono.
// La última hilada se mete en el muro: no hay marco ni plano superpuesto.
const profile=[
  [0,.03,0,0x030507],[.45,.04,0,0x060809],[.51,.56,0,0x141d21],
  [.55,.92,0,0x355365],[.59,.98,0,0xc0e5df],[.66,.94,0,0x658e90],
  [1.02,.87,0,0x6da6b1],[1.27,.79,0,0xcfe3cf],[1.34,.73,0,0x4a6973],
  [1.41,.63,0,0x121e20],[1.52,.62,.04,0x354549],[1.65,.53,.42,0x798783],
  [1.78,.41,.83,0x66787a],[1.83,.34,1,0x121a1d],[1.87,.68,1,0x283336],
  [1.92,1.04,1,0xa5aaa0],[2.04,1.12,1,0x7f908c],[2.19,.94,1,0x56686d],
  [2.28,.68,1,0x222a31],[2.35,.76,1,0x5c7077],[2.45,.86,1,0x728483],
  [2.83,.48,.96,0x49555a],[3.32,.19,.91,0x37414a],[3.73,-.22,.84,0x162029]
];

// Sillares encajados en los muros existentes. El resalte empieza sobre el
// dintel, fuera de la zona transitable y del recorrido de la compuerta.
export function stonework(add){
  const rand=mulberry(41165);
  const stone=mat('rock_wall_10',1,1,{color:0x798486,emissive:0x667f89});
  stone.emissiveMap=stone.map;
  for(const [d,base,width] of [[64.53,5.58,6.6],[96.89,3.27,8.2]]){
    const row=(x,y,w,h,thickness)=>add(boxUV(w,h,thickness,2.7),stone,x,y,d+.07,0,(rand()-.5)*.021);
    // Lecho de la talla con juntas escalonadas.
    let y=base;
    while(y<13){
      const h=.68+.45*rand();
      for(let x=-width;x<width-.02;){
        const w=Math.min(width-x,1.8+1.6*rand());
        row(x+w/2,y+h/2,w-.017,h-.028,.23+rand()*.1);
        x+=w;
      }
      y+=h;
    }
    for(const s of [-1,1]){
      const x=s*(width-.39);
      for(let i=0;i<9;i++)
        row(x,base+.52+i*1.04,1.01+.17*rand(),1.017,1.35+.3*rand());
      row(x,base+.16,1.58,.32,1.97);
      row(x,base+.46,1.29,.21,1.77);
      row(x,base+6.84,1.56,.31,1.81);
      // Remate bajo el ojo y apoyo sobre el muro inferior.
      row(s*width*.45,base+.12,width*.9-.03,.22,1.27);
      if(d<70){
        for(let i=0;i<6;i++)row(x,.47+i*.93,1.09,.91,.64);
      }else{
        for(let i=0;i<4;i++)row(s*width*.5,.414+i*.81,width-.02,.79,.24);
      }
    }
  }
}

export function carveEye(root,y,depth,scale,seed){
  const random=mulberry(seed),steps=128;
  const pos=[],uv=[],rgb=[],idx=[],veins=[],charge=new THREE.Vector2();
  const colors=profile.map(row=>new THREE.Color(row[3]));
  for(let i=0;i<steps;i++){
    const a=2*Math.PI*i/steps,c=Math.cos(a),s=Math.sin(a);
    const chip=random()**8,streak=.52+.82*random(),seam=i%8===0;
    for(let j=0;j<profile.length;j++){
      const [radius,z,lens]=profile[j],iris=j>=4&&j<=7;
      const rough=j===0?0:j<10?.012:.049;
      const r=radius+rough*(random()-.5+.5*Math.sin(13*a));
      const x=c*r*(1+1.22*lens);
      const h=s*r*(1+lens*(Math.abs(s)-1))+.045*x*Math.sin(3*a)*lens;
      const relief=z+(random()-.5)*rough*2-(j>13?(seam?.13:.07*chip):0);
      pos.push(x,h,relief);uv.push(x*.41,h*.41+relief*.14);
      // Junta entre las piedras, intradós en sombra y estrías del mineral.
      const tone=(iris?streak:j>13&&seam?.18:1)*(.78+.36*random())*(j>=10&&j<=13&&s>0?.46:1);
      const tint=colors[j];rgb.push(tint.r*tone,tint.g*tone,tint.b*tone);
      veins.push(iris?(c<0?-1:1):0);
      if(j){
        const p=i*profile.length+j,q=((i+1)%steps)*profile.length+j;
        idx.push(p-1,p,q,q,q-1,p-1);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  for(const [name,data,n] of [['position',pos,3],['uv',uv,2],['color',rgb,3],['vein',veins,1]])
    geo.setAttribute(name,new THREE.Float32BufferAttribute(data,n));
  geo.setIndex(idx);geo.computeVertexNormals();
  // El relieve conserva el grano y las normales incluso en los depósitos de
  // calcita. Cada espejo activa solamente las vetas de su mitad del iris.
  const rock=mat('concrete_wall_008',1,1,{vertexColors:true,roughness:.82});
  rock.onBeforeCompile=shader=>{
    shader.uniforms.uCharge={value:charge};
    shader.vertexShader='attribute float vein; varying float mineral;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nmineral=vein;');
    shader.fragmentShader='uniform vec2 uCharge; varying float mineral;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>',`
        float hit = mineral < 0. ? uCharge.x : uCharge.y;
        totalEmissiveRadiance = diffuseColor.rgb * (vec3(.46,.79,.96) + abs(mineral) * vec3(.8,1.01,1.27) * (1.0 + 2.85*hit));`);
  };
  const relief=new THREE.Mesh(geo,rock);
  relief.position.set(0,y,-depth);relief.scale.setScalar(scale);root.add(relief);
  return {
    focus:side=>new THREE.Vector3(side*.91*scale,y,-depth+.9*scale),
    update(flags,dt){
      const blend=dt?1-Math.exp(-dt*5):1;
      charge.x+=(Number(!!flags.west)-charge.x)*blend;
      charge.y+=(Number(!!flags.east)-charge.y)*blend;
    }
  };
}

// Bordes suaves: la densidad del polvo es mayor en el centro del haz.
// No se dibuja la cara posterior del cono ni se crean luces dinámicas.
export function mirrorBeam(from,to){
  const axis=to.clone().sub(from),len=axis.length();
  const geo=new THREE.CylinderGeometry(.13,.5,len,24,1,true);
  const material=new THREE.ShaderMaterial({
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,
    vertexShader:`
      varying float density;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        density=max(0.,dot(normalMatrix*normal,normalize(-p.xyz)));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying float density;
      void main(){
        gl_FragColor=vec4(.49,.74,.92,.097*density*density);
      }`
  });
  const ray=new THREE.Mesh(geo,material);
  ray.position.copy(from).lerp(to,.5);
  ray.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
  ray.visible=false;
  return ray;
}
