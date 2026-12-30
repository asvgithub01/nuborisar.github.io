import * as THREE from 'three';
import { A } from './assets.js';
import { parseMesh, smoothNormals } from './dani.js';

// Excursionistas muertos (modelos del usuario, Meshy): dos posturas (boca arriba y de lado), reducidas con tools/glb-pack.mjs.
// Para que no se repitan se cambia el color de la ropa (se gira el tono solo donde la textura es tela de color), el tamaño y el lado hacia el que caen.
const geos = {}, mats = {};
function geo(k) { if (geos[k]) return geos[k]; const { pos, uv, idx, n } = parseMesh(A.muertos[k].buf), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, idx, n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingBox(); return geos[k] = g; }
// textura con la ropa de otro color: giro de tono (grados) y cuánto se apaga; la piel, el pelo, la sangre y el pantalón no se tocan
function recolor(tex, shift, sat, dark) {
  const im = tex.image, cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0); const d = cx.getImageData(0, 0, cv.width, cv.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const r = p[i] / 255, g = p[i + 1] / 255, b = p[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn; if (mx < 0.08) continue; const s = c / mx; let h = c === 0 ? 0 : mx === r ? ((g - b) / c + 6) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4; h *= 60;
    // tela: verde del anorak (tono 50-170) u ocre/naranja muy vivo (tono 22-50 y muy saturado, para no coger la piel)
    const w = h > 50 && h < 170 ? Math.min(1, (s - 0.12) / 0.15) : h >= 22 && h <= 50 ? Math.min(1, (s - 0.48) / 0.12) : 0; if (w <= 0) { if (dark < 1) { p[i] *= dark; p[i + 1] *= dark; p[i + 2] *= dark; } continue; }
    const h2 = ((h + shift) % 360 + 360) % 360 / 60, s2 = s * sat, v = mx * dark, C = v * s2, X = C * (1 - Math.abs(h2 % 2 - 1)), m = v - C, q = h2 | 0, R = [C, X, 0, 0, X, C][q], G = [X, C, C, X, 0, 0][q], B = [0, 0, X, C, C, X][q];
    p[i] = (R + m) * 255 * w + p[i] * dark * (1 - w); p[i + 1] = (G + m) * 255 * w + p[i + 1] * dark * (1 - w); p[i + 2] = (B + m) * 255 * w + p[i + 2] * dark * (1 - w); }   // la mezcla se hace en color, no en tono, para que los bordes no salgan irisados
  cx.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// combinaciones: [postura, giro de tono, saturación, oscurecer]
const LOOKS = [['arriba', 0, 1, 1], ['lado', 0, 1, 1], ['arriba', 150, 0.8, 0.9], ['lado', 175, 0.7, 0.85], ['arriba', -55, 0.9, 0.8], ['lado', -28, 0.9, 0.75], ['lado', 60, 0.6, 0.9], ['arriba', 215, 0.55, 0.85]];
let count = 0;
// cuerpo tendido con la cabeza en el origen y los pies hacia -z, apoyado en y = 0
export function deadHiker(rng) {
  const i = count++ % LOOKS.length, [k, shift, sat, dark] = LOOKS[i], key = i, t = A.muertos[k].tex;
  const m = mats[key] || (mats[key] = new THREE.MeshStandardMaterial({ map: shift || dark < 1 ? recolor(t.d, shift, sat, dark) : t.d, normalMap: t.n, roughnessMap: t.r, roughness: 1, metalness: 0 }));
  const g = geo(k), mesh = new THREE.Mesh(g, m), s = 0.9 + rng() * 0.08, flip = rng() < 0.5 ? -1 : 1, hold = new THREE.Group();
  mesh.rotation.y = Math.PI / 2; mesh.scale.set(s, s, s * flip); mesh.position.set(0, -g.boundingBox.min.y * s - 0.012, g.boundingBox.min.x * s); mesh.castShadow = true; mesh.receiveShadow = true; hold.add(mesh); hold.userData.look = k; return hold;
}

// Excursionistas colgados del techo por los pies (tres modelos del usuario). El origen queda arriba, donde la cuerda se ata al techo;
// len es el largo de la cuerda hasta los tobillos. Se devuelve también cuánto mide el cuerpo para saber a qué altura queda la cabeza.
const HANG = ['colg_verde', 'colg_azul', 'colg_rojo']; let hc = 0, ropeMat;
export function hangedHiker(rng, len, omit = false) {
  // La plaza retirada del campamento conserva el turno de modelo y las
  // tres muestras del generador, sin crear una malla ni una cuerda.
  const k = HANG[hc++ % HANG.length], s = .94 + rng() * .08, mirror = rng() < .5, ph = rng() * 6.28;
  if (omit) return null;
  const t = A.muertos[k].tex, m = mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ map: t.d, normalMap: t.n, roughnessMap: t.r, roughness: 1, metalness: 0 }));
  const g = geo(k), hold = new THREE.Group(), swing = new THREE.Group(), mesh = new THREE.Mesh(g, m), H = (g.boundingBox.max.y - g.boundingBox.min.y) * s;
  mesh.scale.set(s * (mirror ? -1 : 1), s, s); mesh.position.y = -len - g.boundingBox.max.y * s + 0.06; mesh.castShadow = true; mesh.receiveShadow = true;
  ropeMat = ropeMat || new THREE.MeshStandardMaterial({ color: 0x6b5a3c, roughness: 1 }); const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len + 0.1, 6), ropeMat); rope.position.y = -(len + 0.1) / 2 + 0.1; rope.castShadow = true;
  swing.add(rope, mesh); hold.add(swing); hold.userData = { swing, mesh, height: len + H, ph }; return hold;
}

// Agente forestal del lago: otra caída y uniforme de paño verde.
// La laja aflora unos cm: botas y una manga quedan dentro del agua.
export function ranger(W,group,water){
  const k='lado', g=geo(k), t=A.muertos[k].tex;
  const cloth=new THREE.MeshStandardMaterial({map:recolor(t.d,59,.36,.57),normalMap:t.n,roughnessMap:t.r,color:0x9ca99e});
  const m=new THREE.Mesh(g,cloth), s=1.84/(g.boundingBox.max.x-g.boundingBox.min.x);
  const h=water-group.position.y+.064;
  m.rotation.order='YXZ';m.rotation.y=Math.PI/2;
  m.scale.setScalar(s);
  m.position.set(0,h-g.boundingBox.min.y*s-.022,g.boundingBox.min.x*s);
  const ledge=new THREE.IcosahedronGeometry(1,3),pos=ledge.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),k=1+.09*Math.sin(x*11+z*4)+.07*Math.sin(z*12-y*3);
    pos.setXYZ(i,.64*x*k,Math.min(.33,y*.49)+.019*Math.sin(z*8-x*7)-.32,1.055*z*k);
  }
  ledge.computeVertexNormals();
  const rock=new THREE.Mesh(ledge,W.rockMatI);rock.position.set(0,h,-.83);
  group.clear();group.add(rock,m);
  for(const o of group.children)o.castShadow=o.receiveShadow=true;
}
