import * as THREE from 'three';
import { A, mat, glowTex, canvasTex } from './assets.js';
import { capLight } from './hands.js';

// Antorcha: un palo con trapos enrollados y atados en la punta. El origen es por donde se agarra y el palo sube por +y.
// La llama es un cartel que siempre sube hacia arriba del mundo (no de la pantalla) y se dibuja entera en el sombreador.
const HEAD = 0.34;   // altura a la que empiezan los trapos, desde el puño
let wood, rag, tie, flameMat, glowMat, sparkMat, headGeo, stickGeo, flameGeo, sparkGeo;

// temblor de la llama: lo comparten la luz, el brillo y el tamaño de la llama para que vayan a la vez
export const torchFlick = (t) => 0.86 + 0.09 * Math.sin(t * 11.3) * Math.sin(t * 7.1) + 0.05 * Math.sin(t * 23.7 + 1.3) + 0.04 * Math.sin(t * 3.1) * Math.sin(t * 1.7);

const NOISE = `
  float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1.0,0.0)),f.x), mix(h(i+vec2(0.0,1.0)),h(i+vec2(1.0,1.0)),f.x), f.y); }
  float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }`;
// ejes del cartel: arriba = arriba del mundo visto desde la cámara; al mirar muy arriba o muy abajo se queda con el de la pantalla
const AXES = `
  vec3 upV = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; vec2 up2 = length(upV.xy) > 0.2 ? normalize(upV.xy) : vec2(0.0, 1.0); vec2 rt2 = vec2(up2.y, -up2.x);
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);`;

function build() {
  if (wood) return;
  wood = A.tex.pine_bark ? mat('pine_bark', 1, 3, { color: 0x8a7460 }) : new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 1 });
  // trapos chamuscados: oscuros, con brasas que asoman más cuanto más arriba
  const ember = canvasTex(64, 64, (g, w, hh) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, hh); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 150; i++) { const x = R() * w, y = R() * hh, k = 1 - y / hh, r = 1.5 + R() * 4.5; if (R() > 0.15 + k * 0.85) continue; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,${120 + R() * 90 | 0},30,${0.5 + R() * 0.5})`); gr.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } });
  ember.wrapS = THREE.RepeatWrapping;
  rag = A.tex.denim_fabric_03 ? mat('denim_fabric_03', 2, 1, { color: 0x2c211a }) : new THREE.MeshStandardMaterial({ color: 0x1c1611, roughness: 1 });
  rag.emissive = new THREE.Color(1, 0.36, 0.07); rag.emissiveMap = ember; rag.emissiveIntensity = 2.2;
  // con la llama a un palmo, el palo y los trapos se quemaban en blanco: tope a la luz directa (más bajo en los trapos, que están chamuscados)
  wood.onBeforeCompile = capLight; rag.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float mr = max(reflectedLight.directDiffuse.r, max(reflectedLight.directDiffuse.g, reflectedLight.directDiffuse.b)); if (mr > 0.14) reflectedLight.directDiffuse *= 0.14 / mr; reflectedLight.directSpecular *= 0.0; }'); };
  tie = new THREE.MeshBasicMaterial({ color: 0x1c140c });   // sin luz: pegadas a la llama se quemaban en blanco
  // palo: algo torcido y más grueso por abajo
  stickGeo = new THREE.CylinderGeometry(0.0125, 0.0165, 0.5, 8, 8); stickGeo.translate(0, HEAD + 0.03 - 0.25, 0);
  { const p = stickGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + 0.005 * Math.sin(y * 9 + 1) + 0.0015 * Math.sin(y * 47)); p.setZ(i, p.getZ(i) + 0.004 * Math.sin(y * 7 + 2.4)); } stickGeo.computeVertexNormals(); }
  // cabeza: perfil de trapos enrollados, con bultos
  { const pr = [[0.015, 0], [0.027, 0.012], [0.032, 0.04], [0.033, 0.07], [0.029, 0.098], [0.019, 0.118], [0.0001, 0.126]].map(([r, y]) => new THREE.Vector2(r, y));
    headGeo = new THREE.LatheGeometry(pr, 14); const p = headGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.1 * Math.sin(a * 3 + y * 60) + 0.07 * Math.sin(a * 5 - y * 95 + 1.7); p.setX(i, x * k); p.setZ(i, z * k); } headGeo.computeVertexNormals(); }
  flameGeo = new THREE.PlaneGeometry(1, 1);
  flameMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uPow: { value: 1 }, uLean: { value: 0 }, uSize: { value: new THREE.Vector2(0.16, 0.24) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `uniform vec2 uSize; uniform float uLean; varying vec2 vUv;
      void main(){ vUv = uv; ${AXES}
        float y = uv.y; vec2 o = rt2 * ((position.x) * uSize.x + uLean * y * y * uSize.y) + up2 * ((y - 0.2) * uSize.y);
        mv.xy += o; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT, uPow; varying vec2 vUv; ${NOISE}
      void main(){
        float y = vUv.y, x = (vUv.x - 0.5) * 2.0;
        float w1 = fbm(vec2(vUv.x * 3.0, y * 2.2 - uT * 1.9)), w2 = fbm(vec2(vUv.x * 6.0 + 4.0, y * 4.5 - uT * 3.3));
        x += ((w1 - 0.5) * 0.6 + (w2 - 0.5) * 0.28) * y;                       // se retuerce más cuanto más arriba
        float wid = mix(0.58, 0.0, pow(y, 1.3)) * smoothstep(-0.02, 0.12, y);   // ancha abajo, en punta arriba
        float body = 1.0 - abs(x) / max(wid, 0.001);
        float turb = fbm(vec2(vUv.x * 4.0 + w1 * 1.5, y * 3.0 - uT * 2.7));
        float f = clamp(body + (turb - 0.55) * (0.45 + y * 1.2), 0.0, 1.0) * (1.0 - smoothstep(0.78, 1.0, y));
        float core = smoothstep(0.42, 0.95, f) * (1.0 - y * 0.75);
        vec3 col = mix(vec3(1.0, 0.14, 0.02), vec3(1.0, 0.46, 0.07), smoothstep(0.08, 0.5, f));
        col = mix(col, vec3(1.0, 0.84, 0.42), core);
        float a = smoothstep(0.02, 0.3, f);
        col = mix(col, vec3(0.2, 0.3, 1.0), (1.0 - smoothstep(0.0, 0.14, y)) * 0.35);  // un velo azulado en la base
        gl_FragColor = vec4(col * a * (1.5 + 3.2 * core) * uPow, 1.0); }`,
  });
  glowMat = new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(0.55, 0.2, 0.05), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  // chispas: puntos que suben desde la llama y se apagan
  { const N = 14, seed = new Float32Array(N * 3), pos = new Float32Array(N * 3); let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < N * 3; i++) seed[i] = R();
    sparkGeo = new THREE.BufferGeometry(); sparkGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sparkGeo.setAttribute('seed', new THREE.BufferAttribute(seed, 3)); }
  sparkMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uPow: { value: 1 }, uLean: { value: 0 }, uPx: { value: 500 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 seed; uniform float uT, uLean, uPx; varying float vA;
      void main(){ ${AXES}
        float sp = 0.35 + seed.x * 0.5, life = fract(uT * sp + seed.y * 7.0), turn = floor(uT * sp + seed.y * 7.0);
        float on = step(0.45, fract(sin(turn * 12.9898 + seed.z * 78.233) * 43758.5453));          // no salen todas en cada vuelta
        float hgt = life * (0.16 + seed.z * 0.3), side = (seed.x - 0.5) * 0.05 + sin(life * 7.0 + seed.z * 6.28) * 0.035 * life + uLean * life * life * 0.5;
        mv.xy += rt2 * side + up2 * (0.05 + hgt); vA = on * (1.0 - life) * (1.0 - life);
        gl_Position = projectionMatrix * mv; gl_PointSize = max(1.0, (0.006 + 0.006 * seed.y) * uPx / -mv.z); }`,
    fragmentShader: `uniform float uPow; varying float vA;
      void main(){ vec2 c = gl_PointCoord - 0.5; float d = 1.0 - smoothstep(0.1, 0.5, length(c)); gl_FragColor = vec4(vec3(1.0, 0.5, 0.12) * d * vA * 5.0 * uPow, 1.0); }`,
  });
}

// fire = false: sin llama (para dejarla en el suelo o sacar la miniatura de la mochila)
export function torchMesh(fire = true) {
  build(); const g = new THREE.Group(), stick = new THREE.Mesh(stickGeo, wood), head = new THREE.Mesh(headGeo, fire ? rag : rag.clone()); head.position.y = HEAD; if (!fire) head.material.emissiveIntensity = 0;
  g.add(stick, head);
  for (const y of [0.012, 0.03]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.029 + y * 0.12, 0.0035, 5, 12), tie); r.rotation.set(Math.PI / 2 + (y - 0.02) * 6, 0, 0.2); r.position.y = HEAD + y; g.add(r); }
  if (fire) { const f = new THREE.Group(); f.position.y = HEAD + 0.09; const fl = new THREE.Mesh(flameGeo, flameMat), sp = new THREE.Points(sparkGeo, sparkMat), gl = new THREE.Sprite(glowMat); fl.frustumCulled = sp.frustumCulled = false; fl.renderOrder = 3; sp.renderOrder = 4; gl.position.y = 0.06; f.add(gl, fl, sp); g.add(f); g.userData.fire = f; g.userData.glow = gl; }
  return g;
}

// una vez por fotograma: t = tiempo, lean = cuánto se tumba la llama hacia un lado (al moverte o girar), px = alto del lienzo en píxeles
export function torchUpdate(g, t, lean, px) {
  if (!flameMat) return; const k = torchFlick(t);
  flameMat.uniforms.uT.value = sparkMat.uniforms.uT.value = t; flameMat.uniforms.uPow.value = sparkMat.uniforms.uPow.value = 0.8 + 0.35 * k; flameMat.uniforms.uLean.value = lean; sparkMat.uniforms.uLean.value = lean; sparkMat.uniforms.uPx.value = px;
  flameMat.uniforms.uSize.value.set(0.16, 0.21 + 0.04 * k); rag.emissiveIntensity = 1.4 + 1.2 * k;
  const gl = g.userData.glow; if (gl) gl.scale.setScalar(0.2 + 0.07 * k);
}
