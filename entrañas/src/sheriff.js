import * as THREE from 'three';
import { A } from './assets.js';
import { parseMesh, smoothNormals, curlHand } from './dani.js';

// Sheriff Blackwood (modelo del usuario, Meshy): el cuerpo en el suelo («caido», con su revólver) sale de tools/sheriff-muerto.py; el sheriff vivo es el animado de más abajo.
import { vnoise } from './util.js';
const geos = {}, mats = {};
function geo(k) {
  if (geos[k]) return geos[k]; const { pos, uv, idx, n } = parseMesh(A.sheriff[k]), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, idx, n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingBox(); return geos[k] = g;
}
const mat = (k) => mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ map: A.sheriff[k].d, normalMap: A.sheriff[k].n, roughnessMap: A.sheriff[k].r, roughness: 1, metalness: 0 }));
export const hasSheriff = () => !!(A.sheriff && A.sheriff.caido && A.sheriff.tex && A.sheriff.tex.d);

// ---- sheriff animado: las cinco animaciones del usuario (asomarse, mirar, erguirse, desenfundar, caer), sacadas con tools/sheriff-anim.py.
// Cada fotograma trae, por hueso, la matriz de piel ya en ejes del juego; el revólver es un «hueso» más (todo ceros mientras está enfundado).
// Las matrices ya incluyen la inversa del reposo. Se usan como huesos hermanos,
// sin volver a multiplicarlas por la jerarquía de Blender ni deformar en CPU.
export const hasActor = () => !!(A.sheriff && A.sheriff.anim);
export function sheriffActor() {
  const S = A.sheriff.anim, R = S.rig, NB = R.bones.length, N12 = NB * 12, an = new Float32Array(S.anim), sk = new Uint8Array(S.skin), fps = R.fps;
  const make = (buf, tex, normalMap, skin) => {
    const { pos, uv, idx, n } = parseMesh(buf), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, idx, n), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const mat = new THREE.MeshStandardMaterial({ map: tex, normalMap, roughness: skin ? 0.79 : 0.44 });
    // Relleno de los faros, con luz de contorno fría. Conserva el color del uniforme.
    mat.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float edge = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        float key = max(0.,dot(normal,normalize(vec3(-0.65,0.34,0.66))));
        outgoingLight += smoothstep(2.,7.,(inverseTransformDirection(-vViewPosition,viewMatrix)*length(vViewPosition)+cameraPosition).y)
          * (diffuseColor.rgb*(vec3(0.11,0.15,0.24)+vec3(0.58,0.43,0.32)*key)+vec3(0.065,0.12,0.21)*edge);
        #include <opaque_fragment>`);
    };
    if (!skin) return new THREE.Mesh(g, mat);
    const indices = new Uint16Array(n * 4), weights = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
      indices[i * 4 + k] = sk[i * 8 + k]; weights[i * 4 + k] = sk[i * 8 + k + 4] / 255;
    }
    g.morphAttributes.position = ['.R','.L'].map((side,i) => {
      const delta = new Float32Array(pos.length), hand = 'Mano' + side;
      curlHand(delta, pos, indices, weights, [R.bones.indexOf(hand), R.bones.indexOf('Dedos'+side)],
        R.heads[hand], [i ? 1 : -1, 0, -0.04], [0, -1, 0]);
      return new THREE.BufferAttribute(delta, 3);
    });
    g.morphTargetsRelative = true;
    g.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    return new THREE.SkinnedMesh(g, mat);
  };
  const body = make(S.mesh, S.tex.d, S.tex.n, true), gun = make(S.arma, S.tex.g, null, false);
  body.frustumCulled = false; gun.matrixAutoUpdate = false;
  const bones = R.bones.slice(0, -1).map(name => {
    const b = new THREE.Bone(); b.name = name; b.matrixAutoUpdate = false; body.add(b); return b;
  });
  body.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
  const CL = {}; let o = 0;
  for (const c of R.clips) { CL[c.n] = { o, n: c.frames, dur: (c.frames - 1) / fps }; o += c.frames; }
  const M = new Float32Array(N12), g0 = (NB - 1) * 12; let first = true;
  const X = { body, gun, clips: CL };
  // postura: segundo t de un clip; mix < 1 la funde con la que había (para no saltar al cambiar de clip)
  X.pose = (clip, t, mix = 1) => { const c = CL[clip], f = Math.max(0, Math.min(c.n - 1, t * fps)), i0 = Math.floor(f), i1 = Math.min(c.n - 1, i0 + 1), k = f - i0, a = (c.o + i0) * N12, b = (c.o + i1) * N12, w = first ? 1 : mix; first = false;
    for (let i = 0; i < N12; i++) { const v = an[a + i] + (an[b + i] - an[a + i]) * k; M[i] += (v - M[i]) * (i >= g0 ? 1 : w); } X.gunOn = Math.abs(M[g0]) + Math.abs(M[g0 + 1]) + Math.abs(M[g0 + 2]) > 0.3; };
  const matrix = (target, m) => target.set(M[m], M[m+1], M[m+2], M[m+3], M[m+4], M[m+5], M[m+6], M[m+7],
    M[m+8], M[m+9], M[m+10], M[m+11], 0, 0, 0, 1);
  const pivot = new THREE.Vector3(), turn = new THREE.Matrix4(), back = new THREE.Matrix4();
  const rotate = (at, names, angle) => {
    X.bone(at, pivot);
    turn.makeRotationX(angle).setPosition(pivot).multiply(back.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    for (const name of names) bones[R.bones.indexOf(name)].matrix.premultiply(turn);
  };
  const neck = ['Cuello','Cabeza','Ceja.L','Ceja.R','Mandíbula','Lengua'];
  const right = ['Brazo.R','Antebrazo.R','Mano.R','Dedos.R'];
  X.skin = (phase, stride, breath, aim, speech, relax) => {
    for (let i = 0; i < bones.length; i++) matrix(bones[i].matrix, i * 12);
    gun.visible = X.gunOn;
    if (gun.visible) matrix(gun.matrix, g0);
    for (const side of ['.R', '.L']) {
      const thigh = 'Muslo' + side, calf = 'Pierna' + side, foot = 'Pie' + side;
      const arm = 'Brazo' + side, elbow = 'Antebrazo' + side, hand = 'Mano' + side;
      const fingers = side === '.R' ? [hand,'Dedos.R'] : [hand];
      const a = phase + (side === '.R' ? 0 : Math.PI);
      const swing = Math.cos(a) * stride, lift = Math.max(0, -Math.sin(a)) * stride;
      body.morphTargetInfluences[side === '.R' ? 0 : 1] = relax * (0.78 + 0.1 * swing);
      if (stride) {
        rotate(foot, [foot], 0.17 * swing - 0.15 * lift);
        rotate(calf, [calf, foot], 0.53 * lift);
        rotate(thigh, [thigh, calf, foot], -0.28 * swing - 0.29 * lift);
      }
      if (relax) {
        // De distal a proximal: los huesos de esta exportación son hermanos.
        rotate(hand, fingers, (0.11 + 0.085 * Math.sin(a) * stride) * relax);
        rotate(elbow, [elbow,...fingers], (-0.19 + 0.09 * swing) * relax);
        rotate(arm, [arm,elbow,...fingers], (0.06 + 0.24 * swing) * relax);
      }
    }
    if (speech) rotate('Mandíbula', ['Mandíbula', 'Lengua'], speech);
    if (breath) rotate('Cuello', neck, breath);
    // Inclinar brazo y revólver juntos, sin hacer pivotar al actor sobre las botas.
    if (gun.visible && aim) {
      rotate('Brazo.R', right, aim);
      gun.matrix.premultiply(turn);
    }
  };
  X.dispose = () => {
    body.skeleton.dispose();
    for (const m of [body, gun]) { m.geometry.dispose(); m.material.dispose(); }
  };
  // dónde queda un hueso: en la postura actual o (con clip y t) en un fotograma concreto
  X.bone = (name, out, clip, t) => { const h = R.heads[name], b = R.bones.indexOf(name) * 12, D = clip ? an : M, m = clip ? (CL[clip].o + Math.max(0, Math.min(CL[clip].n - 1, Math.round(t * fps)))) * N12 + b : b; return out.set(D[m] * h[0] + D[m + 1] * h[1] + D[m + 2] * h[2] + D[m + 3], D[m + 4] * h[0] + D[m + 5] * h[1] + D[m + 6] * h[2] + D[m + 7], D[m + 8] * h[0] + D[m + 9] * h[1] + D[m + 10] * h[2] + D[m + 11]); };
  return X;
}
// El FBX caído es una malla estática. Aplicar una torsión progresiva
// desde el cuello; conservar la mandíbula y el ala como una sola pieza.
function fallen(){
  if(geos.posed)return geos.posed;
  const g=geo('caido').clone(),p=g.attributes.position;
  const rgb=[],v=new THREE.Vector3(),axis=new THREE.Vector3(0,0,1);
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);
    const {x,y,z}=v;
    const w=THREE.MathUtils.smoothstep(-z,.548,.68)*(1-THREE.MathUtils.smoothstep(Math.abs(x+.035),.14,.23));
    v.x+=.035;v.y-=.162;
    v.applyAxisAngle(axis,-1.11*w);
    v.x-=.035;v.y+=.162-.009*w;
    v.x-=Math.max(0,-z-.59)*.32;
    // El ala de fieltro se pliega hacia la copa bajo el peso de la roca.
    const felt=THREE.MathUtils.smoothstep(-z,.697,.765);
    v.x-=felt*.076;
    v.z-=felt*.059;
    p.setXYZ(i,v.x,v.y,v.z);
    const n=vnoise(x*28+z*13,y*37+z*30)*.66+vnoise(x*128+z*170,y*153)*.34;
    const edge=Math.min(Math.hypot(x/.16,(z+.27)/.19),
      Math.hypot((x-.29)/.11,(z+.49)/.135),Math.hypot((x+.087)/.16,(z-.23)/.17));
    const stain=1-THREE.MathUtils.smoothstep(edge+.93*(n-.5),.87,1.39);
    const shadow=1-.78*THREE.MathUtils.smoothstep(-z,.71,.83);
    const mud=Math.min(1,.47+1.6*y)*(.59+n*.45)*shadow;
    rgb.push(mud*(.49-.15*stain),mud*(.44-.425*stain),mud*(.37-.36*stain));
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('normal',new THREE.BufferAttribute(smoothNormals(p.array,g.index.array,p.count),3));
  g.computeBoundingBox();g.computeBoundingSphere();
  return geos.posed=g;
}
export function sheriffBody(){
  const g=new THREE.Group(),cloth=mat('tex');
  cloth.vertexColors=true;cloth.normalScale.set(.78,.78);
  cloth.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 fabric;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n fabric=position;');
    shader.fragmentShader='varying vec3 fabric;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=max(.58,roughnessFactor);')
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 st=(fabric.xz+fabric.y*vec2(.6,.9))*29.;
        float stain=smoothstep(.03,.12,vColor.r-vColor.g);
        // Frentes de absorción, fibras y gotas pequeñas sobre la tela.
        vec2 cell=floor(st);
        float scatter=fract(sin(dot(mod(cell,100.),vec2(12.9898,78.233)))*43758.5);
        float spot=1.-smoothstep(.0,.04,length(fract(st)-.5)-pow(scatter,8.)*.26);
        float dye=texture2D(map,fract(vMapUv*5.)).r;
        float bleed=max(stain*(.72+.28*dye),spot*smoothstep(-.56,-.39,fabric.z));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.039,.0008,.0012)*(.21+dye),bleed*.84);
      `);
  };
  const m=new THREE.Mesh(fallen(),cloth);
  const a=new THREE.Mesh(geo('caidoArma'),new THREE.MeshStandardMaterial({map:A.sheriff.atex,roughness:.45,metalness:.6}));
  m.castShadow=a.castShadow=m.receiveShadow=true;
  a.name='arma';a.geometry.computeBoundingSphere();
  g.add(m,a);g.userData.arma=a;return g;
}
