import * as THREE from 'three';
import { A } from './assets.js';
import { parseMesh, smoothNormals } from './dani.js';
import { clamp } from './util.js';

// Criatura. A cuatro patas usa el modelo escaneado (Meshy) con el esqueleto y las animaciones hechas en Blender
// (galope, acecho, aullido, salto de ataque y dos posturas agachadas), sacadas con tools/quad-export.py.
// Para escuchar se pone de pie con la animación «ponerse de pie» y se queda erguida balanceándose.
const RAW0 = { pelvis: [0.10, 0.80, -0.28], chest: [-0.06, 0.86, -0.03], neck: [-0.2, 0.95, 0.33], eyeR: [-0.306, 1.036, 0.617], eyeL: [-0.204, 1.039, 0.619] };
// medidas de cada modelo: puntos del cuerpo tal como viene el escaneo, cuánto viene girado y dónde caen los pies traseros
const kind = (RAW, YAW, FEET_Z) => { const cy = Math.cos(YAW), sy = Math.sin(YAW), rot = ([x, y, z]) => [x * cy + z * sy, y, -x * sy + z * cy]; return { RAW, YAW, FEET_Z, OX: (rot(RAW.pelvis)[0] + rot(RAW.chest)[0] + rot(RAW.neck)[0]) / 3, OZ: (rot(RAW.pelvis)[2] + rot(RAW.neck)[2]) / 2 }; };
const KN = kind(RAW0, 0.435, -0.5);
/* los Primeros (infectados de 1831) (modelo y animaciones propios, sacados con tools/quad-malla.py y tools/quad-export.py) */
const KV = kind({ pelvis: [-0.039, 1.086, -0.461], chest: [0.082, 1.175, -0.044], neck: [0.141, 1.172, 0.263], eyeR: [0.19, 1.19, 0.7], eyeL: [0.26, 1.19, 0.7] }, -0.244, -0.56);
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// posturas de espera (quieta, escuchando) y de muerte: C.iv y C.dv eligen cuál
export const IDLE = [{ up: 1 }, { up: 0 }, { up: 0, cr: 1 }, { up: 0.5 }, { up: 0, curl: 0.5 }, { up: 0.3, cr: 0.6 }];
export const DEAD = [{ curl: 1, roll: 0.3, pitch: 0.1, y: -0.03 }, { roll: 1.5, y: 0.14, h: 0.75 }, { curl: 1, roll: 1.5, y: 0.2, h: 0.6 }, { curl: 1, roll: 3.14, y: 0.95, h: 0 }, { cr: 1, roll: 0.12, pitch: 0.16, y: -0.3 }, { curl: 0.55, roll: 1.25, y: 0.12, h: 0.7 }];
/* cadáver: modelo aparte (tumbado), zombi delgado v2 de tools/preparar-enemigos.mjs; sustituye a la criatura cuando termina de caer */
export const CORPSE = { yaw: Math.PI / 2, s: 1.3, y: -0.01 };
/* los Primeros (infectados de 1831) (primeros infectados): su modelo ya es más grande; tienen su propio cadáver */
export const OLD = { s: 1, corpse: { yaw: Math.PI / 2, s: 1.15, y: -0.01 } };
const deadSh = {};
function corpse(old) {
  const dk = old ? 'dead2' : 'dead'; let deadShared = deadSh[dk];
  if (!deadShared) { const { pos, uv, idx, n } = parseMesh(A.quad[dk].buf), T = A.quad[dk], geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, idx, n), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    deadShared = deadSh[dk] = { geo, mat: new THREE.MeshStandardMaterial({ map: T.d, normalMap: T.n, roughnessMap: T.r, roughness: 1, metalness: 0, color: old ? 0xd8d0cc : new THREE.Color(.82,1,.95), emissive: 0x070605 }) }; }
  const m = new THREE.Mesh(deadShared.geo, deadShared.mat); m.castShadow = true; m.receiveShadow = true; return m;
}
const sharedK = {};
function build(old) {
  const sk0 = old ? 'v' : 'n'; if (sharedK[sk0]) return sharedK[sk0]; const SRC = old ? A.quad.viejo : A.quad; const { pos, uv, idx, n } = parseMesh(SRC.buf), tex = SRC.tex, R = SRC.rig, NB = R.bones.length, an = new Float32Array(SRC.anim.slice(0)), sk = new Uint8Array(SRC.skin);
  // de ejes de Blender (z arriba) a los del juego (y arriba)
  const conv = (a) => { for (let i = 0; i < a.length; i += 7) { let y = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = -y; y = a[i + 4]; a[i + 4] = a[i + 5]; a[i + 5] = -y; } };
  const rest = Float32Array.from(R.rest); conv(rest); conv(an); rest[1] += R.off;
  // la raíz no se mueve por el suelo (lo hace el juego): se guarda cuánto avanza cada fotograma y solo se le deja la altura
  const CL = {}; let o = 0;
  for (const c of R.clips) { const fwd = new Float32Array(c.frames), x0 = an[o * NB * 7], z0 = an[o * NB * 7 + 2];
    for (let f = 0; f < c.frames; f++) { const k = (o + f) * NB * 7; fwd[f] = Math.hypot(an[k] - x0, an[k + 2] - z0); an[k] = rest[0]; an[k + 1] += R.off; an[k + 2] = rest[2]; for (let j = 3; j < 7; j++) an[k + j] = rest[j]; }
    CL[c.n] = { o, n: c.frames, fwd }; o += c.frames; }
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { si[i * 4 + k] = sk[i * 8 + k]; sw[i * 4 + k] = sk[i * 8 + 4 + k] / 255; }
  // El escaneo pálido tiene el hueso pero ningún vértice asignado a él.
  // Repartir el peso de la cabeza en la barbilla y el labio inferior,
  // una vez por malla compartida, en las coordenadas del escaneo original.
  if (!old) {
    const head=R.bones.findIndex(b=>b.n==='Cabeza'), jaw=R.bones.findIndex(b=>b.n==='Mandibula');
    for(let i=0;i<n;i++) {
      const j=i*4;
      if(si[j]!==head || sw[j+3])continue;
      const x=Math.abs(pos[i*3]+.25), y=pos[i*3+1], z=pos[i*3+2];
      const w=sw[j]*sm((.921-y)/.022)*sm((z-.485)/.094)*sm((.092-x)/.05);
      if(w>0) { sw[j]-=w; sw[j+3]=w; si[j+3]=jaw; }
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(pos, idx, n), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.MeshStandardMaterial({ map: tex.d, normalMap: tex.n, roughnessMap: tex.r, roughness: 1, metalness: 0, color: old ? 0xcdc6c2 : new THREE.Color(...SRC.pale.color), emissive: 0x070605, side: THREE.DoubleSide });
  // El GLB pálido comparte albedo y mapa de emisión. Atenuar su brillo en la
  // oscuridad de la mina para que siga haciendo falta la linterna.
  if (!old) {
    mat.emissiveMap = tex.d;
    mat.emissive.fromArray(SRC.pale.glow);
    mat.emissiveIntensity = .18;
  }
  // Un filo frío muy débil separa la silueta de la roca sin delatarla a distancia.
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = pow(1.-clamp(dot(normal, normalize(vViewPosition)),0.,1.), 3.);
      outgoingLight += vec3(0.013,0.022,0.032)*edge*(1.-smoothstep(5.,14.,length(vViewPosition)));
      #include <opaque_fragment>`);
  };
  return sharedK[sk0] = { geo, mat, rest, an, CL, NB, bones: R.bones, eyeMat: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.15, 0.05) }) };
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), AXX = new THREE.Vector3(1, 0, 0), AXY = new THREE.Vector3(0, 1, 0), AXZ = new THREE.Vector3(0, 0, 1);

export function makeCreature(old = false) {
  const S = build(old), NB = S.NB, { RAW, YAW, FEET_Z, OX, OZ } = old ? KV : KN;
  const mesh = new THREE.SkinnedMesh(S.geo, S.mat); mesh.castShadow = true; mesh.frustumCulled = false;
  const bones = S.bones.map((b, i) => { const o = new THREE.Bone(); o.name = b.n; o.position.fromArray(S.rest, i * 7); o.quaternion.fromArray(S.rest, i * 7 + 3); return o; });
  S.bones.forEach((b, i) => { if (b.p >= 0) bones[b.p].add(bones[i]); }); mesh.add(bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
  const BN = Object.fromEntries(S.bones.map((b, i) => [b.n, i]));
  // g (la criatura) > piv (se alza y vuelca sobre las patas traseras) > inner (endereza el escaneo, que viene girado) > malla
  const g = new THREE.Group(), piv = new THREE.Group(), inner = new THREE.Group(); piv.position.set(0, 0.04, FEET_Z); inner.position.set(-OX, -0.04, -OZ - FEET_Z); inner.rotation.y = YAW; inner.add(mesh); piv.add(inner); g.add(piv); if (old) g.scale.setScalar(OLD.s);
  // ojos (solo visibles en infrarrojo), anclados a la cabeza
  const eyes = [], head = bones[BN.Cabeza]; for (const k of ['eyeL', 'eyeR']) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), S.eyeMat); e.position.fromArray(RAW[k]); head.worldToLocal(e.position); head.add(e); e.visible = false; eyes.push(e); }
  const C = { g, mesh, bones, eyes, anim: 'idle', up: 1, u: 1, speed: 0, ph: Math.random() * 6.28, hunch: 0.5, lunge: 0, tilt: 0, reach: 0, look: 0, squat: 0, sq: 0, mouth: 0, die: 0, dd: 0, one: null, root: 0, pw: Math.random() * 200, pg: Math.random() * 20, iv: 0, dv: 4, iw: 0 };
  // Calibrar el frente de ambos escaneos en la pose de enlace, ya
  // enderezada por inner. El eje local de Cabeza no es el +Z del grupo.
  const faceAxis=AXZ.clone().applyAxisAngle(AXY,YAW).applyQuaternion(head.getWorldQuaternion(_q).invert());
  const gaze=new THREE.Vector3();
  const chain=[head,bones[BN['Cuello.02']],bones[BN['Cuello.01']]];
  const weights=[.48,.31,.21];
  function face(target,dt) {
    // Solo se actualiza la cadena de ancestros. No recorrer la malla ni
    // tocar el anclaje, el destino del ruido o la orientación de las patas.
    head.updateWorldMatrix(true,false);
    const dir=_d.subVectors(target,_v.setFromMatrixPosition(head.matrixWorld));
    C.faceDistanceSq=dir.lengthSq();
    if (C.faceDistanceSq<.025) return;
    dir.normalize();
    const front=_v.copy(faceAxis).transformDirection(head.matrixWorld);
    // Suavizar en vector de giro: si pasa de izquierda a derecha por la
    // espalda, el cuello vuelve por el centro, nunca da una vuelta completa.
    const delta=_v2.crossVectors(front,dir).normalize()
      .multiplyScalar(Math.min(2.04,Math.acos(clamp(front.dot(dir),-1,1)))).sub(gaze);
    gaze.add(delta.clampLength(0,dt*9));
    const angle=gaze.length();
    if (angle<.001) return;
    const axis=_v2.copy(gaze).divideScalar(angle);
    // De hijo a padre: las tres bases aún contienen la pose animada.
    for(let i=0;i<chain.length;i++){
      const b=chain[i];
      _q.setFromRotationMatrix(b.parent.matrixWorld).invert();
      const local=_v.copy(axis).applyQuaternion(_q);
      b.quaternion.premultiply(_q2.setFromAxisAngle(local,angle*weights[i]));
    }
  }
  const P0 = new Float32Array(NB * 7), P1 = new Float32Array(NB * 7); let lastX = null, lastZ = 0;
  // fotograma t (con decimales) de una animación; en bucle el último fotograma es igual al primero
  const samp = (name, t, loop, out) => { const c = S.CL[name], a = S.an; let f = loop ? ((t % (c.n - 1)) + c.n - 1) % (c.n - 1) : clamp(t, 0, c.n - 1); const f0 = Math.floor(f), f1 = Math.min(c.n - 1, f0 + 1), k = f - f0, o0 = (c.o + f0) * NB * 7, o1 = (c.o + f1) * NB * 7;
    for (let i = 0; i < NB * 7; i += 7) { for (let j = 0; j < 3; j++) out[i + j] = a[o0 + i + j] + (a[o1 + i + j] - a[o0 + i + j]) * k;
      const s = a[o0 + i + 3] * a[o1 + i + 3] + a[o0 + i + 4] * a[o1 + i + 4] + a[o0 + i + 5] * a[o1 + i + 5] + a[o0 + i + 6] * a[o1 + i + 6] < 0 ? -1 : 1; for (let j = 3; j < 7; j++) out[i + j] = a[o0 + i + j] + (a[o1 + i + j] * s - a[o0 + i + j]) * k; }
    return c.fwd[f0] + (c.fwd[f1] - c.fwd[f0]) * k; };
  const blend = (a, b, w) => { if (w <= 0) return; for (let i = 0; i < NB * 7; i += 7) { for (let j = 0; j < 3; j++) a[i + j] += (b[i + j] - a[i + j]) * w; const s = a[i + 3] * b[i + 3] + a[i + 4] * b[i + 4] + a[i + 5] * b[i + 5] + a[i + 6] * b[i + 6] < 0 ? -1 : 1; for (let j = 3; j < 7; j++) a[i + j] += (b[i + j] * s - a[i + j]) * w; } };
  C.setAnim = (n) => { C.anim = n; C.up = n === 'idle' ? 1 : 0; };
  // lanza una animación de una vez (fotogramas f0..f1 a 30 por segundo × rate); C.root da lo que avanza la raíz en cada tick
  C.play = (clip, f0, f1, rate = 1) => { C.one = { clip, f0, len: f1 - f0, t: 0, rate, fw: 0 }; };
  C.tick = (dt, time) => {
    const gx = g.position.x, gz = g.position.z; if (lastX !== null && dt > 1e-4) { const sp = Math.min(9, Math.hypot(gx - lastX, gz - lastZ) / dt); C.speed += (sp - C.speed) * Math.min(1, dt * 8); } lastX = gx; lastZ = gz; if (C.fixSpeed !== undefined) C.speed = C.fixSpeed;
    C.sq += (C.squat - C.sq) * Math.min(1, dt * 3.5); C.dd += (C.die - C.dd) * Math.min(1, dt * 3.2);
    const sq = C.sq, dd = C.dd, IV = IDLE[C.iv] || IDLE[0], DV = DEAD[C.dv] || DEAD[0], rise = clamp(C.lunge * 1.2 + C.reach, 0, 1), ut = C.die ? 0 : Math.max(C.up * IV.up, rise) * (1 - sq); C.iw += ((C.die || rise > 0 || C.speed > 0.3 ? 0 : C.up * (1 - sq)) - C.iw) * Math.min(1, dt * 3);
    C.u += clamp(ut - C.u, -dt * (C.die ? 5 : 1.7), dt * (rise > 0 ? 4 : 1.05)); const U = C.u; C.root = 0;
    {
      // andar (acecho) y correr (galope) según la velocidad; parado se queda a medio paso respirando
      const wg = sm((C.speed - 1.9) / 1.6); C.pw += dt * 30 * C.speed / 0.8; C.pg += dt * 30 * Math.max(0.7, C.speed / 4.6);
      samp('acecho', C.pw, true, P0); if (wg > 0) { samp('galope', C.pg, true, P1); blend(P0, P1, wg); }
      const low = Math.max(sq, dd), fl = dd * dd * (3 - 2 * dd); { const w = Math.max(clamp((C.hunch - 0.5) * 0.9, 0, 0.7) * (1 - low), (IV.cr || 0) * C.iw, (DV.cr || 0) * fl); if (w > 0) { samp('agachado', 0, false, P1); blend(P0, P1, w); } } { const cur = Math.max(sq, fl * (DV.curl || 0), (IV.curl || 0) * C.iw); if (cur > 0) { samp('dormido', 0, false, P1); blend(P0, P1, cur); } }
      const o = C.one; if (o) { o.t += dt * 30 * o.rate; const fw = samp(o.clip, o.f0 + o.t, false, P1); C.root = fw - o.fw; o.fw = fw; blend(P0, P1, clamp(Math.min(o.t / 4, (o.len - o.t) / 6), 0, 1) * (1 - dd)); if (o.t >= o.len) C.one = null; }
      // ponerse de pie: U recorre la animación hasta que se endereza; ya erguida se mece con el tramo final; al abalanzarse (escenas) se echa hacia delante
      if (U > 0.001) { samp('levantar', U * 61 + (U > 0.97 ? 11 + 11 * Math.sin(time * 0.9 + C.ph) : 0) - 14 * clamp(C.lunge, 0, 1), false, P1); blend(P0, P1, sm(U / 0.12)); }
      for (let i = 0; i < NB; i++) { const b = bones[i]; b.position.fromArray(P0, i * 7); b.quaternion.fromArray(P0, i * 7 + 3).normalize(); }
      // cabeza: mirar a los lados (giro vertical en el mundo) y ladearla; respiración en el tórax; mandíbula
      const lk = C.look + (1 - low) * 0.2 * Math.sin(time * 0.7 + C.ph);
      if (Math.abs(lk) > 0.002 || C.tilt) { _q.identity(); for (let i = 0; i <= BN['Cuello.02']; i++) _q.multiply(bones[i].quaternion); _q2.setFromAxisAngle(AXY, lk * 0.9); _q3.copy(_q).invert().multiply(_q2).multiply(_q); head.quaternion.premultiply(_q3); head.quaternion.multiply(_q2.setFromAxisAngle(AXZ, C.tilt)); }
      bones[BN.Torax].quaternion.multiply(_q.setFromAxisAngle(AXX, 0.014 * Math.sin(time * 1.7 + C.ph)));
      // El v2 olfatea el aire antes de arrancar; al correr alterna el
      // peso sobre los hombros y recoge el cuello al saltar.
      if (!old && low<1) {
        const run=sm(C.speed/4), phase=C.pg*Math.PI/12;
        const sniff=Math.pow(.5+.5*Math.sin(time*2.35+C.ph),6)*(1-run);
        const recoil=C.one?.clip==='ataque'?Math.sin(Math.PI*C.one.t/C.one.len):0;
        const weight=(1-low)*(1-U*.55);
        bones[BN['Cuello.01']].quaternion.multiply(_q.setFromAxisAngle(AXX,weight*(.11*sniff-.14*recoil+.038*run*Math.sin(phase))));
        bones[BN.Torax].quaternion.multiply(_q.setFromAxisAngle(AXY,weight*(.05*run*Math.sin(phase+.7)+.032*sniff)));
        head.quaternion.multiply(_q.setFromAxisAngle(AXZ,weight*sniff*.16*Math.sin(time*4+C.ph)));
      }
      const jaw=Math.max(C.mouth,C.cryJaw||0);
      if (jaw) bones[BN.Mandibula].quaternion.multiply(_q.setFromAxisAngle(AXX, jaw * (old ? .22 : .32)));
      // se alza sobre las patas traseras mientras se funde con el modelo de pie; muerto, vuelca de lado
      // muerto: se vence un poco hacia un lado (C.side) mientras se encoge, con un pequeño rebote
      const fall = dd * dd * (3 - 2 * dd), bounce = Math.sin(Math.min(1, dd * 1.15) * Math.PI) * 0.05 * (1 - dd); const sd = C.side || 1, ro = fall * DV.roll; piv.rotation.set(fall * (DV.pitch || 0), 0, sd * ro); piv.position.y = 0.04 + fall * DV.y + bounce * 0.5; piv.position.x = sd * Math.sin(ro) * (DV.h || 0);
    }
  };
  const tick0 = C.tick; C.tick = (dt, time, target) => { tick0(dt, time);
    C.faceDistanceSq=Infinity;
    if(target && !C.die) face(target,dt); else gaze.set(0,0,0);
    const gone = C.die && C.dd > 0.86; if (gone && !C.corpse) { const K = old ? OLD.corpse : CORPSE, m = C.corpse = corpse(old); m.rotation.y = K.yaw + (C.side || 1) * 0.35; m.scale.setScalar(K.s / g.scale.x); m.position.y = K.y; g.add(m); }
    if (C.corpse) C.corpse.visible = !!gone; mesh.visible = !gone; };
  C.showEyes = () => eyes.forEach((e) => e.visible = false);   // ojos rojos quitados: no caían en su sitio sobre el modelo
  return C;
}
