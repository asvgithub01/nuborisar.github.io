import * as THREE from 'three';
import { mulberry } from './util.js';
import { CS, OX, OZ } from './world.js';

// El charco tiene los mismos vértices y diagonales que el suelo. No se
// escala la geometría: avanza el frente del líquido por la piedra.
export function seep(W,x,z,settled){
  const n=8,x0=OX+Math.round((x-OX)/CS)*CS,z0=OZ+Math.round((z-OZ)/CS)*CS;
  const g=new THREE.PlaneGeometry(n*CS,n*CS,n,n).rotateX(-Math.PI/2),p=g.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,W.floorY(x0+p.getX(i),z0+p.getZ(i))+.004);
  g.computeVertexNormals();
  // Campo de ruido repetible, separado del generador de la cueva.
  const R=mulberry(43391),data=Uint8Array.from({length:256*256},()=>R()*256);
  const texture=new THREE.DataTexture(data,256,256,THREE.RedFormat);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
  const front={value:settled?1:.14};
  const mat=new THREE.MeshStandardMaterial({roughness:.36,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seepNoise={value:texture};
    shader.uniforms.front=front;
    shader.uniforms.origin={value:new THREE.Vector2(x-x0,z-z0)};
    shader.vertexShader='varying vec2 bed;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n bed=position.xz;');
    shader.fragmentShader=`
      varying vec2 bed;
      uniform sampler2D seepNoise;
      uniform float front;
      uniform vec2 origin;
      float grain(vec2 p){return texture2D(seepNoise,p/256.).r;}
      float stain(vec2 p,vec2 size){return length(p/size);}
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=bed-origin;
      float fine=grain(p*231.);
      float stone=grain(p*45.)*.48+grain(p*96.)*.27+fine*.25;
      float grit=grain(p*6.)*.53+grain(p*15.)*.25+stone*.22;
      vec2 q=p+vec2(.17*grit-.085,.14*grain(p*8.)-.07);
      float r=stain(q,vec2(.81,.66));
      r=min(r,stain(q+vec2(.07,.53)*front,vec2(.38,.57)));
      r=min(r,stain(q-vec2(.51,-.24)*front,vec2(.55,.38)));
      r=min(r,stain(q-vec2(.26,.32)*front,vec2(.48,.47)));
      r=min(r,stain(q+vec2(.57,.25)*front,vec2(.55,.17)));
      float level=front-r+.56*(grit-.53)+.23*(stone-.5);
      float liquid=smoothstep(-.04,.08,level);
      // Gotas de tamaños distintos y surcos siguiendo la pendiente.
      vec2 cells=p*13.;
      float seed=grain(floor(cells)+.5);
      vec2 coord=fract(cells)-.5+.54*(vec2(seed,grain(floor(cells)+9.5))-.5);
      float fleck=(1.-smoothstep(.007,.042,length(coord)-.17*pow(seed,5.)))*smoothstep(.46,.79,seed);
      fleck*=1.-smoothstep(.74,1.58,length(p));
      fleck*=smoothstep(.15,.55,front);
      float film=max(fleck,smoothstep(-.115,.02,level));
      float ao=1.-smoothstep(.09,.31,abs(.84*p.x-.54*p.y));
      ao*=1.-smoothstep(.35,.91,length(p));
      if(film+.88*ao<.025)discard;
      diffuseColor.a=max(film,.8*ao);
      diffuseColor.rgb=mix(vec3(.006,.002,.001),vec3(.118,.0028,.0032),film);
      diffuseColor.rgb*=mix(.48+stone*.83,.19+grit*.39,liquid)*(1.-.83*ao);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.82,.235+.14*grit,liquid);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec2 ripple=vec2(grain(57.*p),grain(78.*p+8.))-.5;
      normal=normalize(normal+mat3(viewMatrix)*vec3(ripple.x,0.,ripple.y)*(.049+.19*(1.-liquid)));
    `).replace('#include <opaque_fragment>',`
      // La película devuelve la luz de la abertura y la de la linterna.
      vec3 eye=normalize(vViewPosition);
      vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      float opening=smoothstep(.954,.996,dot(ray,normalize(vec3(0.,1.,-.23))));
      float fresnel=.026+.59*pow(1.-clamp(dot(normal,eye),0.,1.),5.);
      outgoingLight=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)
        +(.13+.29*liquid)*(reflectedLight.directSpecular+reflectedLight.indirectSpecular)
        +vec3(.29,.44,.68)*liquid*fresnel*(.09+opening*1.35);
      outgoingLight*=1.-.69*ao;
      #include <opaque_fragment>
    `);
  };
  const mesh=new THREE.Mesh(g,mat);
  mesh.position.set(x0,0,z0);mesh.receiveShadow=true;mesh.renderOrder=1;W.scene.add(mesh);
  return {x,z,front};
}
