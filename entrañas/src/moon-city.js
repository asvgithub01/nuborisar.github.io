import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { mulberry } from './util.js';
import { resident } from './moon-gaze.js';
import { mat } from './assets.js';

// El barrio jugable ocupa una lengua de roca entre dos barrancos. Los
// distritos de enfrente nunca forman parte de la malla de navegación.
export function city(W){
  const rand=mulberry(185202),group=new THREE.Group();
  W.root.add(group);
  const blocks=[],openings=[],walkers=[],timbers=[],arches=[],spires=[];
  const age=mulberry(188411);
  const shape=new THREE.Object3D();
  const stone=mat('rock_wall_10',2,2,{emissive:0x839fa9,roughness:.96});
  stone.emissiveMap=stone.map;
  const fog=new THREE.Color(0x050e18);
  // Niebla más lenta sólo para las terrazas del fondo. La visibilidad de
  // la calle y de los enemigos no cambia.
  stone.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 cityPos;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      cityPos=(instanceMatrix*vec4(transformed,1.)).xyz;`);
    shader.fragmentShader='varying vec3 cityPos;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        // Juntas a escala del mundo: no estirar una roca a toda la altura de una torre.
        vec2 st=vec2(cityPos.x+cityPos.z,cityPos.y);
        vec3 grit=texture2D(map,st*.28).rgb;
        float row=(st.y+.039*(grit.r-grit.b)+.014*sin(st.x*11.))/.34;
        vec2 course=vec2(st.x*.97+floor(row)*.47,row);
        vec2 edge=abs(fract(course)-.5);
        float mortar=smoothstep(.43,.50,max(edge.y,.7*edge.x+.15));
        float block=fract(sin(dot(floor(course),vec2(27.5,59.1)))*439.45);
        diffuseColor.rgb=mix(diffuseColor.rgb,grit*vColor.rgb,.64)
          *mix(vec3(.77,.74,.7),vec3(1.43,1.18,.97),block)*(1.-mortar*.64);
      `)
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float rim=max(0.,dot(normal,normalize(vec3(.4,.8,.2))));
        totalEmissiveRadiance*=vColor.rgb*(.69+1.27*rim)*(1.-.69*mortar);
        // Reflejo de las galerías en la piedra y bruma azul del fondo.
        float lane=exp(-.8*abs(cityPos.y-.9)-.5*abs(abs(cityPos.x)-24.));
        totalEmissiveRadiance+=diffuseColor.rgb*lane*vec3(.69,.33,.13);
        totalEmissiveRadiance+=vec3(.005,.017,.024)*(1.-smoothstep(-18.,10.,cityPos.y));
      `).replace('#include <fog_fragment>',
      'gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.004,.012,.023),smoothstep(7.,46.,vFogDepth)*.84);');
  };
  const amber=new THREE.Color(0xffab5a),blue=new THREE.Color(0x96d5ed);
  const box=(x,y,d,w,h,b,color=0x9daaad)=>blocks.push([x,y,-d,w,h,b,new THREE.Color(color)]);
  const log=(x,y,d,w,h,b,rx=0,rz=0)=>timbers.push([x,y,-d,w,h,b,
    new THREE.Color(0xbf9469).multiplyScalar(.68+age()*.64),rx,rz]);
  const peak=(x,y,d,w,h,b)=>spires.push([x,y,-d,w,h,b,new THREE.Color(0x65594d)]);
  const windowAt=(x,y,d,side,w,h)=>{
    const shade=(rand()<.13?blue:amber).clone().multiplyScalar(.34+rand()*.81);
    openings.push([x,y,-d,side?w:.16,h,side?.16:w,shade]);
    if(!side && h<1.6 && Math.abs(x)<34){
      log(x-Math.sign(x)*.04,y+h*.54,d,.29,.12,w+.35,(age()-.5)*.11);
      log(x-Math.sign(x)*.08,y-h*.51,d,.38,.09,w+.24);
    }
  };
  // Las hileras más antiguas están abajo, en la sima; sobre ellas se han
  // construido galerías en voladizo y torres con contrafuertes.
  for(const s of [-1,1]){
    for(let tier=0;tier<5;tier++){
      const radius=22+tier*5.25,floor=-14+tier*7.3;
      for(let d=19;d<76;){
        const w=2.8+rand()*3.5,u=d+w/2;
        const x=radius+rand()*1.5+.009*(u-47)**2;
        const h=Math.min(tier===0?8.7:14,4.5+rand()*4+(rand()<.17?4.6:0));
        const front=s*(x-.3);
        box(s*(x+3),floor-9,u,6.6,18,w+.32,0x657785);
        box(s*(x+2.6),floor+h/2,u,5.2,h,w-.09);
        box(s*(x+2.45),floor+h,u,5.9,.27,w+.16,0x747979);
        box(s*(x+1.7),floor+.08,u,6.65,.23,w+.19,0xaab3ae);
        // Cubiertas de pizarra a cuatro aguas, postes de esquina y tornapuntas.
        if(h<=9){
          const rise=1.15+age()*1.9;
          if(tier!==1 || floor+h>3.6 || floor+h+rise<-.68)
            peak(s*(x+2.42),floor+h,u,6.43,rise,w+.56);
        }
        if(tier<4)for(const e of [-1,1]){
          log(s*(x-.06),floor+h*.49,u+e*w*.45,.17,h,.19,(age()-.5)*.055);
          log(s*(x-.14),floor+h-.61,u+e*(w*.45-.46),.18,1.42,.15,e*.73);
        }
        if(h>9){
          box(s*(x+1.9),floor+h+.78,u,3.8,1.31,w*.75);
          box(s*(x+1.9),floor+h+1.55,u,3.1,.34,w*.67);
          peak(s*(x+1.9),floor+h+1.62,u,4.7,2.4+age()*2.2,w*.87);
          log(s*(x+1.9),floor+h+3.1,u,.19,4.1,.2);
        }
        for(let j=0;j<Math.floor(h/2.5);j++){
          for(let i=0;i<4;i++){
            const z=u+w*(i-1.5)*.21;
            if(rand()<.49)continue;
            windowAt(s*(x-.04),floor+1.35+j*2.39,z,false,.17+rand()*.21,.54+rand()*.58);
          }
        }
        // Balcones y aleros rotos, con distintos niveles de profundidad.
        if(rand()<.74){
          box(s*(x-.43),floor+2.55,u,1.52,.23,w*.88,0x64666a);
          for(const k of [-1,1])box(s*(x-1.04),floor+2.94,u+k*w*.38,.15,.78,.19);
          log(s*(x-1.04),floor+3.33,u,.13,.11,w*.82);
          for(const e of [-1,1])log(s*(x-.52),floor+1.93,u+e*w*.32,.157,1.52,.17,0,s*.78);
        }
        if(rand()<.55)box(front,floor+h*.46,d+.12,.82,h*.92,.39,0x758289);
        d+=w;
      }
    }
    // Cornisa porticada. Las siluetas que cruzan delante de las lámparas
    // son habitantes de otras calles, no blancos ni vigías.
    const x=s*24;
    box(x,-.7,47,3,.48,44);
    box(x,3.4,47,3,.54,44);
    for(let d=26;d<69;d+=3.5){
      // Dovelas de medio punto, pilares de sillar y una galería de madera
      // arriostrada. El hueco deja ver a los habitantes de detrás.
      const mid=d+1.75;
      for(let j=0;j<7;j++){
        const w=.61+age()*.09+(j===0||j===6 ? .21 : 0);
        box(x,-.29+j*.35,d,w,.336,w*.92,0xb7a692);
      }
      arches.push([x,1.77,-mid,1,1,1,new THREE.Color(0xc8b69b)]);
      box(x,-5.7,d,1.61,10,.88);
      for(const k of [-1,1]){
        log(s*25.28,1,mid+k*.66,.45,2.92,.14);
        log(s*22.71,-1.47,mid+k*.84,.18,2.59,.191,k*.61);
        log(s*22.69,-.04,mid+k*.82,.089,1.69,.105,-k*1.1);
        log(s*23.42,3.98,mid+k*.84,2.49,.14,.98,0,s*.48);
      }
      log(s*23.42,3.88,mid,2.55,.09,3.51,0,s*.48);
      windowAt(s*25.39,1,mid,false,1.2,2.74);
      log(s*25.29,1.13,mid,.22,2.81,.118);
      log(s*25.29,1.86,mid,.22,.11,1.2);
      log(s*22.74,.34,mid,.12,.12,3.54,(age()-.5)*.055);
      for(const off of [.06,1.75,3.44])log(s*22.74,-.08,d+off,.134,1.03,.139);
      log(s*22.57,3.43,mid,.36,.25,3.58);
      log(s*22.67,-.51,mid,.4,.19,3.51);
    }
    for(let i=0;i<9;i++)walkers.push([s*(23.8+rand()),rand()*38,i%3?-1:1,.45+rand()*.55]);
  }
  // Pilares horadados y contrafuertes a distinta distancia del patio.
  for(const s of [-1,1]){
    for(const z of [29,63]){
      for(let j=0;j<4;j++){
        const w=2+rand()*3;
        box(s*(17+j*1.7),-3,z+rand()*2,w,28+rand()*13,w,0x36434a);
      }
    }
  }
  // La vía continúa por encima del portón hacia los pisos altos.
  for(let i=-6;i<=6;i++){
    const x=i*3.86,d=68+rand()*3,h=4+rand()*6+(i===0?7:0);
    box(x,3+h/2,d,3.82,h+21,5);
    box(x,12.91,d,4.12,.34,5.34,0x646566);
    if(i%3===0)box(x+1.35,6+h/2,d-2.56,.68,h+14,1.08,0x586165);
    box(x,14+h,d,3.6,.59,4.2,0x718283);
    peak(x,14.2+h,d,4.85,i===0?6.6:2+age()*2.35,5.91);
    for(const k of [-1,1]){
      log(x+k*1.68,9+h*.5,d-2.6,.24,h+9,.2);
      log(x+k*1.18,12.7+h,d-2.66,.19,2,.19,0,-k*.68);
    }
    box(x,13.58+h,d,4.14,.36,5.42,0x989d99);
    for(let j=-4.4;j<h-1;j+=2.2)for(const k of [-1,0,1])if(rand()<.72)
      windowAt(x+.83*k,13.6+j,d-2.52,true,.28,.99);
  }
  function batch(list,material,geo=new THREE.BoxGeometry()){
    const o=new THREE.InstancedMesh(geo,material,list.length);
    list.forEach(([x,y,z,w,h,b,color,rx=0,rz=0],i)=>{
      shape.rotation.set(rx,0,rz);
      shape.position.set(x,y,z);shape.scale.set(w,h,b);shape.updateMatrix();
      o.setMatrixAt(i,shape.matrix);o.setColorAt(i,color);
    });
    group.add(o);return o;
  }
  batch(blocks,stone);
  // Una geometría compartida por todos los arcos. Dovelas trapezoidales
  // con extradós paralelo al intradós y clave central más saliente.
  const wedges=[];
  for(let i=0;i<13;i++){
    const g=new THREE.BoxGeometry(.83,1,1),p=g.attributes.position;
    for(let j=0;j<p.count;j++){
      const a=(i+.5+p.getZ(j)*.97)*Math.PI/13,r=1.414+(p.getY(j)+.5)*.36;
      p.setXYZ(j,p.getX(j)*(i===6?1.26:1),Math.sin(a)*r,-Math.cos(a)*r);
    }
    g.computeVertexNormals();wedges.push(g);
  }
  batch(arches,stone,mergeGeometries(wedges));
  const beam=mat('weathered_plank_siding',.41,.19,{emissive:0x93806a});
  beam.emissiveMap=beam.map;
  batch(timbers,beam);
  const hip=new THREE.ConeGeometry(Math.SQRT1_2,1,4,1,false,Math.PI/4);
  hip.translate(0,.5,0);
  batch(spires,stone,hip);
  const panes=new THREE.MeshBasicMaterial({fog:false});
  panes.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 pane;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npane=uv;');
    shader.fragmentShader='varying vec2 pane;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 uv0=pane-.5;
      float warm=1.-smoothstep(.15,.64,length(uv0));
      diffuseColor.rgb*=.18+warm*(1.-.84*uv0.y);`);
  };
  const lights=batch(openings,panes);
  const people=new THREE.InstancedMesh(resident(),
    new THREE.MeshBasicMaterial({color:0x03080a}),walkers.length);
  group.add(people);people.frustumCulled=false;
  const signal=new THREE.Color(0xefe3b6),tint=new THREE.Color();
  let elapsed=0,previous=-2;
  return (dt,t,flags,alarm,depth)=>{
    group.visible=depth>19&&depth<73;
    if(!group.visible)return;
    if(flags.citySeen)elapsed+=dt;
    const dim=W.gaze?.dim||0;
    people.visible=dim<.73;
    walkers.forEach(([x,start,dir,speed],i)=>{
      const z=-(28+(start+dir*t*speed%38+38)%38);
      shape.position.set(x,1.03+Math.sin(7*t+i)*.037,z);
      shape.rotation.y=dir>0?Math.PI:0;
      shape.scale.set(1,1.06,1);shape.updateMatrix();
      people.setMatrixAt(i,shape.matrix);
    });
    people.instanceMatrix.needsUpdate=true;
    // Un aviso visual corre de hilera en hilera. Las persianas se cierran
    // también al descubrir la ciudad por primera vez, sin revelar a Dani.
    const phase=alarm?1:flags.citySeen&&elapsed<5?elapsed/5:0;
    const frame=phase||dim>.002?Math.floor(t*12):-1;
    if(frame===previous)return;
    previous=frame;
    openings.forEach(([x,y,z,w,h,b,base],i)=>{
      const wave=(t*1.25+.07*z-.087*y+Math.abs(x)*.04)%6;
      const front=(wave+6)%6;
      tint.copy(base).multiplyScalar(.65);
      if(phase && i%4!==0){
        if(front<.37)tint.copy(signal);
        else if(front<4.8)tint.multiplyScalar(.018);
      }
      tint.lerp(fog,Math.min(.91,Math.max(0,(Math.abs(x)-20)*.033)));
      // El apagón comienza en los balcones altos y alcanza los postigos
      // del canal en el segundo golpe. No cambiar el estado de los fusibles.
      const close=THREE.MathUtils.smoothstep(dim,.13-.006*y,.95-.009*y);
      tint.multiplyScalar(1-close*(i%9===1?.79:.996));
      lights.setColorAt(i,tint);
    });
    lights.instanceColor.needsUpdate=true;
  };
}
