import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { A } from './assets.js';
import { clamp } from './util.js';

let monMat, eyeMat, monClips;
const _q = () => new THREE.Quaternion(), _tq = new THREE.Quaternion();
const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
export const EYE = { x: 0.031, y: 0.03, z: 0.012 };

// Pasa un clip de Xbot (Mixamo) al esqueleto del monstruo compensando la pose de reposo de cada hueso
function retarget(srcScene, srcClip, dst, fps = 30) {
  const src = SkeletonUtils.clone(srcScene); src.updateMatrixWorld(true); dst.updateMatrixWorld(true);
  const dB = []; dst.traverse(n => { if (n.isBone) dB.push(n); });
  const sb = {}; src.traverse(n => { if (n.isBone) sb[n.name] = n; });
  const sRestInv = {}, dRest = {}, dLocal = {};
  for (const b of dB) { dRest[b.name] = b.getWorldQuaternion(_q()); dLocal[b.name] = b.quaternion.clone(); if (sb[b.name]) sRestInv[b.name] = sb[b.name].getWorldQuaternion(_q()).invert(); }
  const rootPW = dB[0].parent.getWorldQuaternion(_q());
  const mixer = new THREE.AnimationMixer(src); mixer.clipAction(srcClip).play();
  const n = Math.max(2, Math.round(srcClip.duration * fps)), times = [], vals = {}, Wq = {};
  for (const b of dB) if (sRestInv[b.name]) vals[b.name] = [];
  for (let i = 0; i <= n; i++) {
    const t = srcClip.duration * i / n; times.push(t); mixer.setTime(Math.min(t, srcClip.duration - 1e-4)); src.updateMatrixWorld(true);
    for (const b of dB) {
      const pW = b.parent && b.parent.isBone ? Wq[b.parent.name] : rootPW; let w;
      if (sRestInv[b.name]) { w = sb[b.name].getWorldQuaternion(_q()).multiply(sRestInv[b.name]).multiply(dRest[b.name]); const l = pW.clone().invert().multiply(w); vals[b.name].push(l.x, l.y, l.z, l.w); }
      else w = pW.clone().multiply(dLocal[b.name]);
      Wq[b.name] = w;
    }
  }
  return new THREE.AnimationClip(srcClip.name, srcClip.duration, Object.keys(vals).map(k => new THREE.QuaternionKeyframeTrack(k + '.quaternion', times, vals[k])));
}

function prep() {
  if (monMat) return; const t = A.monster.tex;
  monMat = new THREE.MeshStandardMaterial({ map: t.d, normalMap: t.n, roughnessMap: t.r, roughness: 1, color: 0xb4b4b4, emissive: 0x070605 }); jawShader(monMat);
  A.monster.scene.traverse(o => { if (o.isSkinnedMesh && !o.geometry.morphAttributes.position) { addJaw(o.geometry); o.updateMorphTargets(); } });
  eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.15, 0.05) });
  const rest = SkeletonUtils.clone(A.monster.scene); monClips = {};
  for (const c of A.glb['Xbot'].animations) if (['idle', 'walk', 'run'].includes(c.name)) monClips[c.name] = retarget(A.glb['Xbot'].scene, c, rest);
}

// Gesto de abrir la boca: un morph que gira la mandíbula sobre la articulación (la malla está en T, con z arriba y la cara hacia -y).
// El corte es brusco entre las dos filas de dientes y suave hacia las mejillas; aMouth marca la franja que se pinta oscura al abrir.
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function addJaw(geo) {
  const p = geo.attributes.position, n = p.count, d = new Float32Array(n * 3), mo = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(x); if (z < 1.44 || z > 1.6 || ax > 0.09 || y > -0.015) continue;
    const s = 1 - sm(1.5295, 1.5335, z), m = 1 - sm(0.026, 0.036, ax), sg = 1 - sm(1.5, 1.55, z), lat = 1 - sm(0.035, 0.07, ax) * sm(1.49, 1.54, z);
    const w = (m * s + (1 - m) * sg * lat) * sm(0.02, 0.05, -y) * sm(1.46, 1.49, z - 0.3 * y); mo[i * 2] = s; mo[i * 2 + 1] = m * sm(0.045, 0.065, -y);
    if (w > 0) { const a = 0.38 * w, dy = y + 0.03, dz = z - 1.565; d[i * 3 + 1] = dy * Math.cos(a) - dz * Math.sin(a) - dy; d[i * 3 + 2] = dy * Math.sin(a) + dz * Math.cos(a) - dz; } }
  geo.morphAttributes.position = [new THREE.BufferAttribute(d, 3)]; geo.morphTargetsRelative = true; geo.setAttribute('aMouth', new THREE.BufferAttribute(mo, 2));
}
export function jawShader(mat) { mat.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace(`#include <common>`, `#include <common>
attribute vec2 aMouth; varying vec3 vMouth;`).replace(`#include <begin_vertex>`, `#include <begin_vertex>
vMouth = vec3(aMouth, 0.0);
#ifdef USE_MORPHTARGETS
vMouth.z = morphTargetInfluences[0];
#endif`);
  sh.fragmentShader = sh.fragmentShader.replace(`#include <common>`, `#include <common>
varying vec3 vMouth;`).replace(`#include <map_fragment>`, `#include <map_fragment>
float jb = smoothstep(0.04, 0.3, vMouth.x) * (1.0 - smoothstep(0.7, 0.96, vMouth.x)) * vMouth.y;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.006, 0.006), jb * clamp(vMouth.z * 6.0, 0.0, 1.0));`); }; return mat; }

// crea un cuerpo de criatura (también para apariciones guionizadas)
export function makeCreature() {
  prep(); const root = SkeletonUtils.clone(A.monster.scene), g = new THREE.Group(); g.add(root); g.updateMatrixWorld(true);
  const bones = {}, skins = []; root.traverse(o => { if (o.isMesh) { if (o.morphTargetInfluences) skins.push(o); o.material = monMat; o.castShadow = true; o.frustumCulled = false; } if (o.isBone) bones[o.name.replace('mixamorig', '')] = o; });
  // ejes del modelo expresados en el marco del padre (para doblar huesos sin depender de sus ejes locales)
  for (const k of ['Spine', 'Spine1', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']) { const b = bones[k], pi = b.parent.getWorldQuaternion(_q()).invert(); b.userData.pa = { x: AX.x.clone().applyQuaternion(pi), y: AX.y.clone().applyQuaternion(pi), z: AX.z.clone().applyQuaternion(pi) }; }
  const rot = (k, ax, ang) => { const b = bones[k]; b.quaternion.premultiply(_tq.setFromAxisAngle(b.userData.pa[ax], ang)); };
  // ojos (solo visibles en infrarrojo): anclados a la cabeza, delante de la cara
  const eyes = [], hs = bones.Head.getWorldScale(new THREE.Vector3()).x, hf = (bones.headfront || bones.Head).getWorldPosition(new THREE.Vector3());
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), eyeMat); e.position.copy(bones.Head.worldToLocal(hf.clone().add(new THREE.Vector3(EYE.x * s, EYE.y, EYE.z)))); e.scale.set(1.1 / hs, 0.8 / hs, 0.7 / hs); bones.Head.add(e); e.visible = false; eyes.push(e); }
  const mixer = new THREE.AnimationMixer(root), act = {}; for (const n in monClips) { act[n] = mixer.clipAction(monClips[n]); act[n].play(); act[n].setEffectiveWeight(n === 'idle' ? 1 : 0); }
  const C = { g, root, bones, eyes, mixer, act, w: { idle: 1, walk: 0, run: 0 }, anim: 'idle', hunch: 0.5, lunge: 0, tilt: 0, reach: 0, look: 0, squat: 0, sq: 0, mouth: 0, jaw: 0 };
  C.setAnim = (n) => { C.anim = n; };
  C.tick = (dt, time) => {
    for (const k in C.w) { C.w[k] = clamp(C.w[k] + (C.anim === k ? 1 : -1) * dt * 4, 0, 1); act[k].setEffectiveWeight(C.w[k]); }
    mixer.update(dt);
    // boca: entreabierta al respirar, abierta al correr y del todo al abalanzarse
    const jt = clamp(Math.max(C.mouth, C.lunge * 1.3, C.reach * 0.7, C.w.run * 0.5, C.sq > 0.5 ? 0.05 : 0.1 + 0.06 * Math.sin(time * 1.9)), 0, 1); C.jaw += (jt - C.jaw) * Math.min(1, dt * 9); for (const m of skins) m.morphTargetInfluences[0] = C.jaw;
    rot('Spine', 'x', C.hunch * 0.5 + C.lunge * 0.4); rot('Spine1', 'x', C.hunch * 0.3); rot('Neck', 'x', -C.hunch * 0.35); rot('Head', 'x', -C.hunch * 0.2); rot('Head', 'z', C.tilt); if (C.look) rot('Neck', 'y', C.look);
    // acurrucado (dormido): en cuclillas, con los brazos colgando entre las rodillas
    C.sq += (C.squat - C.sq) * Math.min(1, dt * 3.5); root.position.y = -0.56 * C.sq;
    if (C.sq > 0.01) { const q = C.sq; rot('LeftUpLeg', 'x', -1.8 * q); rot('RightUpLeg', 'x', -1.7 * q); rot('LeftUpLeg', 'z', 0.22 * q); rot('RightUpLeg', 'z', -0.22 * q); rot('LeftLeg', 'x', 2.35 * q); rot('RightLeg', 'x', 2.3 * q); rot('Spine', 'x', 0.55 * q); rot('LeftArm', 'x', -0.5 * q); rot('RightArm', 'x', -0.45 * q); }
    const up = C.lunge * 1.35 + C.reach; if (up > 0) { rot('LeftArm', 'x', -up); rot('RightArm', 'x', -up * 0.9); rot('LeftForeArm', 'x', -up * 0.25); rot('RightForeArm', 'x', -up * 0.25); }
  };
  C.showEyes = (v) => eyes.forEach(e => e.visible = v);
  return C;
}

export function makeEnemies(G) {
  const W = G.world, AU = G.audio, E = { list: [] }, tmp = new THREE.Vector3();
  E.spawn = (id, x, z, opt = {}) => {
    const C = makeCreature(); C.g.position.set(x, W.floorY(x, z), z); C.g.rotation.y = opt.rot ?? Math.random() * 6.28; G.scene.add(C.g);
    const e = { id, C, pos: C.g.position, state: opt.sleep ? 'sleep' : 'wander', hp: 100, route: opt.route || null, ri: 0, path: null, pi: 0, target: new THREE.Vector3(x, 0, z), t: 0, clickT: 2 + Math.random() * 5, stepT: 0, repath: 0, alert: 0, speed: 0, atkT: 0, hitDone: false, stuck: 0 };
    if (opt.sleep) { C.hunch = 1.1; C.squat = C.sq = 1; }
    E.list.push(e); return e;
  };
  const setState = (e, s, t = 0) => { if (e.state === 'sleep' && s !== 'sleep') { e.C.hunch = 0.5; e.C.squat = 0; } e.state = s; e.t = t; if (s === 'dead') return; };
  const goto = (e, x, z) => { e.target.set(x, 0, z); e.path = W.findPath(e.pos.x, e.pos.z, x, z); e.pi = 0; e.repath = 0.7; return !!e.path; };
  E.hunt = (e, pos, scream = true) => { if (e.state === 'dead' || e.state === 'stun') return; const was = e.state; setState(e, 'hunt'); if (!goto(e, pos.x, pos.z)) { setState(e, 'listen', 3); if (Math.hypot(e.pos.x - (W.HOUSE.x0 + 10), e.pos.z - (W.HOUSE.z0 + 5)) < 16) AU.play('bang', { pos: e.pos }); } if (scream && was !== 'hunt' && was !== 'attack') { AU.play('screech', { pos: e.pos, p: 0.9 + Math.random() * 0.3 }); G.onHeard(); } };
  E.investigate = (e, pos) => { setState(e, 'investigate'); if (!goto(e, pos.x, pos.z)) setState(e, 'listen', 2); AU.play('click', { pos: e.pos, p: 1.2 }); };
  E.hear = (pos, R, byPlayer) => {
    for (const e of E.list) {
      if (e.state === 'dead' || e.state === 'stun') continue; const d = Math.hypot(pos.x - e.pos.x, pos.z - e.pos.z); if (d > R) continue; const loud = R >= 13 || R - d > 7;
      if (e.state === 'sleep') { if (d < R * 0.42) { E.hunt(e, pos); } continue; }
      if (e.state === 'attack') continue;
      if (e.state === 'hunt') { if (e.repath <= 0.35 || d < 4) goto(e, pos.x, pos.z); else e.target.set(pos.x, 0, pos.z); continue; }
      if (e.state === 'listen' || loud || ++e.alert >= 3) E.hunt(e, pos); else if (e.state === 'wander' || e.state === 'investigate') E.investigate(e, pos);
    }
  };
  E.damage = (e, d) => {
    if (e.state === 'dead') return; e.hp -= d;
    if (e.hp <= 0) { setState(e, 'dead'); e.C.setAnim('idle'); AU.play('death', { pos: e.pos }); G.noise(e.pos, 16, false); G.flags.kills = (G.flags.kills || 0) + 1; }
    else { AU.play('screech', { pos: e.pos, p: 1.4, vol: 0.6 }); setState(e, 'stun', 0.9); e.then = 'hunt'; }
  };
  E.stun = (e, t) => { if (e.state === 'dead') return; AU.play('screech', { pos: e.pos, p: 1.5 }); setState(e, 'stun', t); e.then = 'listen'; };
  E.kill = (e) => { e.hp = 0; setState(e, 'dead'); e.C.g.rotation.x = -Math.PI / 2; e.C.g.position.y = W.floorY(e.pos.x, e.pos.z) + 0.2; e.deadT = 2; };

  function follow(e, dt, speed) {
    if (!e.path || e.pi >= e.path.length) return true; const p = e.path[e.pi], dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.45) { e.pi++; return e.pi >= e.path.length; }
    const st = Math.min(d, speed * dt); e.pos.x += dx / d * st; e.pos.z += dz / d * st; e.pos.y = W.floorY(e.pos.x, e.pos.z);
    let dy = Math.atan2(dx, dz) - e.C.g.rotation.y; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; e.C.g.rotation.y += dy * Math.min(1, dt * 9); return false;
  }
  const face = (e, x, z, dt) => { let dy = Math.atan2(x - e.pos.x, z - e.pos.z) - e.C.g.rotation.y; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; e.C.g.rotation.y += dy * Math.min(1, dt * 8); };

  E.update = (dt, time) => {
    const P = G.player, nv = G.player.nv || G.selfieNV; let nearest = 99, hunting = 0;
    for (const e of E.list) {
      const C = e.C, pd = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z); C.showEyes(nv && e.state !== 'dead');
      if (e.state === 'dead') { if ((e.deadT = (e.deadT || 0) + dt) < 0.6) { C.g.rotation.x = -Math.PI / 2 * (e.deadT / 0.6); C.g.position.y = W.floorY(e.pos.x, e.pos.z) + 0.2 * (e.deadT / 0.6); } if (e.deadT < 1) C.tick(dt * 0.2, time); continue; }
      C.g.visible = pd < 55; if (pd > 60 && e.state !== 'hunt') { continue; }
      if (e.state !== 'sleep') nearest = Math.min(nearest, pd); e.t -= dt; e.repath -= dt; e.alert = Math.max(0, e.alert - dt * 0.12); C.lunge = Math.max(0, C.lunge - dt * 2.5);
      // contacto
      e.noTouch = (e.noTouch || 0) - dt; if (pd < 0.95 && e.noTouch <= 0 && P.alive && !G.selfie && ['wander', 'investigate', 'listen', 'hunt'].includes(e.state)) { setState(e, 'attack', 0.75); e.hitDone = false; AU.play('growl', { pos: e.pos }); G.onHeard(); }
      switch (e.state) {
        case 'sleep': C.setAnim('idle'); C.tick(dt * 0.6, time); if (Math.random() < dt * 0.12) AU.play('breath', { pos: e.pos, vol: 0.6 }); continue;
        case 'wander': {
          C.setAnim(e.path ? 'walk' : 'idle'); C.hunch = 0.5;
          if (!e.path || follow(e, dt, 1.15)) { if (e.t <= 0) { if (e.route) { e.ri = (e.ri + 1) % e.route.length; const r = e.route[e.ri]; goto(e, r.x + (Math.random() - 0.5) * 3, r.z + (Math.random() - 0.5) * 3); } e.t = 2 + Math.random() * 5; } else e.path = null; }
          break; }
        case 'investigate': C.setAnim('walk'); C.hunch = 0.7; if (follow(e, dt, 2.7)) { setState(e, 'listen', 4 + Math.random() * 3); AU.play('sniff', { pos: e.pos }); } break;
        case 'hunt': {
          hunting++; C.setAnim('run'); C.hunch = 0.8;
          if (e.repath <= 0 && Math.hypot(e.target.x - (e.path?.[e.path.length - 1]?.x ?? 1e9), e.target.z - (e.path?.[e.path.length - 1]?.z ?? 1e9)) > 1.2) goto(e, e.target.x, e.target.z);
          e.stepT -= dt; if (e.stepT <= 0) { e.stepT = 0.21; AU.play('cstep', { pos: e.pos, vol: 0.9 }); }
          if (follow(e, dt, 6.3)) { if (pd < 1.4 && P.alive && !G.selfie) { setState(e, 'attack', 0.7); e.hitDone = false; AU.play('growl', { pos: e.pos }); } else { setState(e, 'listen', 3.5 + Math.random() * 3); AU.play('sniff', { pos: e.pos }); } }
          break; }
        case 'listen': C.setAnim('idle'); C.hunch = 0.9; C.tilt = Math.sin(time * 2.3 + e.clickT) * 0.5; if (e.t <= 0) { C.tilt = 0; setState(e, 'wander', 0.5); e.path = null; } break;
        case 'attack': {
          C.setAnim('idle'); face(e, P.pos.x, P.pos.z, dt); C.lunge = Math.min(1, C.lunge + dt * 7);
          if (!e.hitDone && e.t < 0.4) { e.hitDone = true; if (pd < 2.2 && P.alive) { P.hurt(20 + Math.random() * 9); P.bites++; G.onBite(); const kx = (P.pos.x - e.pos.x) / (pd || 1), kz = (P.pos.z - e.pos.z) / (pd || 1); for (let k = 0; k < 6; k++) if (!W.blocked(P.pos.x + kx * 0.25, P.pos.z + kz * 0.25)) { P.pos.x += kx * 0.25; P.pos.z += kz * 0.25; } } else AU.play('swing', { pos: e.pos }); }
          if (e.t <= 0) { setState(e, 'listen', 2.6); e.noTouch = 1.6; }
          break; }
        case 'stun': C.setAnim('idle'); C.tilt = Math.sin(time * 30) * 0.4; C.hunch = 1.2; if (e.t <= 0) { C.tilt = 0; if (e.then === 'hunt') E.hunt(e, P.pos, false); else setState(e, 'listen', 3); } break;
      }
      if (e.state !== 'hunt' && e.state !== 'attack') { e.clickT -= dt; if (e.clickT <= 0) { e.clickT = e.state === 'listen' ? 1 + Math.random() * 1.5 : 3 + Math.random() * 6; AU.play('click', { pos: e.pos, p: 0.85 + Math.random() * 0.4, vol: 0.9 }); } }
      // trampas
      for (const t of G.traps) { if (t.cool > 0 || Math.hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z) > 0.9) continue; if (t.type === 'estacas') { AU.play('trap', { pos: t.pos }); G.scene.remove(t.obj); t.dead = true; E.damage(e, 500); G.toast('Una trampa de estacas ha saltado'); } else { t.cool = 7; AU.play('cans', { pos: t.pos }); G.noise(t.pos, 20, false); G.toast('¡La alarma de latas!'); } }
      C.tick(dt * (e.state === 'hunt' ? 1.35 : 1), time);
    }
    G.traps = G.traps.filter(t => { t.cool = Math.max(0, (t.cool || 0) - dt); return !t.dead; });
    E.nearest = nearest; E.hunting = hunting;
  };
  return E;
}
