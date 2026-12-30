import { stone } from './field-gear.js';
import * as THREE from 'three';
import { makeHand, POSES, fpsMesh, flareMesh, setGlow, glowOn } from './hands.js';
import { spawn, glowTex } from './assets.js';
import { itemVisual } from './world.js';
import { clamp, lerp, later } from './util.js';
import { prop, hasProp } from './props.js';
import { torchMesh, torchUpdate, torchFlick } from './antorcha.js';

export const GEAR = {
  campana: { n: 'Campana antiosos', d: 'Tintinea con cada paso. Pensada para que te oigan venir.', fix: 'Quitarla', need: {} },
  casco: { n: 'Casco', d: 'La hebilla suelta golpea la carcasa cada vez que giras rápido la cabeza.', fix: 'Fijar con cinta', need: { cinta: 1 } },
  mochila: { n: 'Mochila', d: 'Cazos y mosquetones chocan entre sí al andar y, sobre todo, al correr.', fix: 'Atar y acolchar', need: { cuerda: 1, tela: 1 } },
  botas: { n: 'Botas', d: 'Suela dura: cada pisada cruje.', fix: 'Envolver en trapos', need: { tela: 2, cinta: 1 } },
  cantimplora: { n: 'Cantimplora metálica', d: 'Medio vacía: chapotea y golpea la hebilla cuando avanzas agachado.', fix: 'Forrar con tela', need: { tela: 1 } },
};

export function makePlayer(G) {
  let W = G.world;
  const cam = G.camera, A = G.audio;
  const P = {
    pos: new THREE.Vector3(W.N.A.x + 3, 0, W.N.A.z + 0.5), yaw: -Math.PI / 2, pitch: 0, eyeCur: 1.65, crouch: false, health: 100, stamina: 1, flashOn: false, batt: 100, lighterOn: false, torchOn: false, nv: false, phone: 65,
    weapon: null, headTop: 0, glitchIn: 35, glitch: 0, glitchOff: 0, noise: 0, bites: 0, upg: { campana: false, casco: false, mochila: false, botas: false, cantimplora: false }, vel: new THREE.Vector3(), stepAcc: 0, stepN: 0, cd: 0, swing: 0, bob: 0, shake: 0, helmCd: 0, frozen: false, alive: true, dmgFx: 0, target: null, proj: [], pantT: 0,
  };
  P.pos.y = W.floorY(P.pos.x, P.pos.z);
  // --- luces
  const cookie = (() => { const n = 512, cv = document.createElement('canvas'); cv.width = cv.height = n; const cx = cv.getContext('2d'), im = cx.createImageData(n, n), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (x + 0.5) / n * 2 - 1, dy = (y + 0.5) / n * 2 - 1, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const hot = 1 - sm(0.12, 0.5, r), corona = (1 - sm(0.44, 1, r)) * (0.38 + 0.018 * Math.cos(r * 26) * sm(0.3, 0.5, r)), rim = Math.exp(-(((r - 0.86) / 0.063) ** 2)) * 0.028, dip = Math.exp(-(((r - 0.43) / 0.05) ** 2)) * 0.05;
      const blot = 1 + 0.05 * Math.sin(a * 3 + 1.3) * sm(0.2, 0.7, r) + 0.03 * Math.sin(a * 7 + r * 9);
      const v = Math.max(0, (hot * 0.6 + corona + rim - dip) * blot), k = (y * n + x) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = Math.min(255, Math.pow(v, 1 / 2.2) * 255); im.data[k + 3] = 255; }
    cx.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const spot = new THREE.SpotLight(0xfff1dc, 0, 45, 0.72, 0.39, 1.45); spot.map = cookie; spot.position.set(-0.22, -0.18, -0.6); spot.target.position.set(-0.18, -0.15, -1.6); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.camera.near = 0.25; spot.shadow.camera.far = 42; spot.shadow.bias = -0.0006; spot.shadow.normalBias = 0.03; spot.shadow.radius = 1.6; cam.add(spot, spot.target);
  /* las sombras de la linterna solo se calculan hasta 26 m (la luz llega a 45): más lejos no se distinguen, y así se dibuja la mitad de cosas en el mapa de sombras y este gana precisión */
  { const um = spot.shadow.updateMatrices; spot.shadow.updateMatrices = function (light) { const d = light.distance; light.distance = 26; um.call(this, light); light.distance = d; }; }
  const pt = new THREE.PointLight(0xff8a3a, 0, 9, 1.5); pt.position.set(-0.13, 0.02, -0.6); cam.add(pt); P.spot = spot; P.pt = pt;
  /* la antorcha usa esta misma luz, con sombras hacia todos los lados. Las sombras están declaradas desde el principio (activarlas en partida obligaría a recompilar todos los materiales),
     pero solo se calculan con la antorcha encendida; con el mechero, el móvil o un disparo valen 0 */
  pt.castShadow = true; pt.shadow.mapSize.set(512, 512); pt.shadow.camera.near = 0.08; pt.shadow.bias = -0.003; pt.shadow.normalBias = 0.04; pt.shadow.radius = 2; pt.shadow.intensity = 0; pt.shadow.autoUpdate = false; pt.shadow.needsUpdate = true;
  /* y las sombras de la linterna solo se rehacen con ella encendida (antes se calculaban siempre, también a oscuras) */
  spot.shadow.autoUpdate = false; spot.shadow.needsUpdate = true;
  // luz que rebota en lo que alumbras: un resplandor tenue alrededor, para que no sea un círculo recortado sobre negro
  const spill = new THREE.PointLight(0xfff1dc, 0, 7, 1.6); spill.position.set(0, -0.1, -1.2); cam.add(spill);
  // --- modelos en mano
  const vm = new THREE.Group(); cam.add(vm); P.vm = vm; const held = {};
  const prep = (o, len) => { const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()); const k = len / Math.max(s.x, s.y, s.z); const g = new THREE.Group(); o.position.sub(c); const inner = new THREE.Group(); inner.add(o); inner.scale.setScalar(k); g.add(inner); g.userData.inner = inner; g.traverse(m => { m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; }); g.visible = false; vm.add(g); return g; };
  // antebrazos de Dani: la izquierda lleva la luz (linterna o mechero) y la derecha el arma. Lo que llevan cuelga del ancla de la palma (coordenadas de la mano)
  const HL = makeHand(true), HR = makeHand(false); for (const H of [HL, HR]) { H.g.traverse(o => { o.frustumCulled = false; }); H.g.visible = false; H.up = 0; vm.add(H.g); } P.hands = { L: HL, R: HR };
  const hold = (H, o, p, r) => { o.position.set(p[0], p[1], p[2]); if (r) o.rotation.set(r[0], r[1], r[2]); H.grip.add(o); o.visible = false; o.traverse(m => { m.castShadow = false; m.frustumCulled = false; }); return o; };
  held.flash = hold(HL, fpsMesh('linterna'), [-0.032, 0.063, -0.032]);   // el foco sale por el lado del pulgar
  held.torch = hold(HL, torchMesh(), [-0.03, 0.062, -0.026], [0, 0, Math.PI / 2]);   // el palo sube por el lado del pulgar
  held.lighter = prep(spawn('vintage_lighter'), 0.085); held.lighter.position.set(-0.2, -0.17, -0.38);
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(4, 1.8, 0.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); flame.scale.set(0.022, 0.045, 1); flame.position.set(0.012, 0.052, 0); held.lighter.add(flame);
  held.hacha = hold(HR, fpsMesh('hacha'), [-0.132, 0.114, -0.03]); held.hacha.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1)));
  if (hasProp('revolver')) { const g = new THREE.Group(), m = prop('revolver', 1); m.rotation.y = Math.PI; g.add(m); held.pistola = prep(g, 0.25); }   // revólver del usuario: el modelo apunta a -x y aquí el frente es +x
  else { const m = spawn('service_pistol'), out = []; m.traverse(o => { if (o.isMesh && !/(pistol|slide|hammer|trigger)_a$/.test(o.name)) out.push(o); }); out.forEach(o => o.removeFromParent()); held.pistola = prep(m, 0.2); }   // el modelo trae dos pistolas y cargadores sueltos: solo una held.pistola.position.set(0.2, -0.17, -0.42);
  held.spray = prep(itemVisual('spray'), 0.2); held.spray.position.set(0.22, -0.2, -0.4);
  { const r = stone(); held.piedra = prep(r, 0.1); held.piedra.position.set(0.22, -0.18, -0.4); }
  // escopeta del usuario: el modelo viene con los cañones hacia -x; aquí van hacia -z, con el gatillo en el origen
  if (hasProp('escopeta')) { const g = new THREE.Group(), m = prop('escopeta', 1.1); m.rotation.y = -Math.PI / 2; m.position.set(0, -0.125, -0.14); g.add(m); held.escopeta = g; } else held.escopeta = itemVisual('escopeta'); held.escopeta.traverse(m => { m.castShadow = false; m.frustumCulled = false; }); held.escopeta.visible = false;
  for (const k of ['lighter', 'pistola', 'spray', 'piedra', 'escopeta']) glowOn(held[k]);
  if (hasProp('revolver')) for (const k of ['pistola', 'escopeta']) held[k].traverse(m => { if (m.isMesh) { m.material.roughnessMap = null; m.material.roughness = 0.62; } });   // el acero pulido de los modelos devolvía el foco de la linterna como un fogonazo blanco
  { const up = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1)));   // lo de arriba del objeto hacia el pulgar, su frente hacia los nudillos
    hold(HL, held.lighter, [-0.02, 0.075, -0.03]).quaternion.set(-0.5143, 0.6551, -0.2932, -0.4694); held.lighter.scale.x = -1;   /* la mano izquierda es un espejo: se voltea el mechero para que quede derecho, con la mecha hacia arriba */ hold(HR, held.pistola, [-0.022, 0.135, -0.03]).quaternion.copy(up); hold(HR, held.spray, [-0.012, 0.07, -0.038]).quaternion.copy(up); hold(HR, held.escopeta, [-0.02, 0.1, -0.03]).quaternion.set(0.3668, -0.6799, 0.287, 0.5665); hold(HR, held.piedra, [0.0, 0.085, -0.05]); }
  // bengala: modelo del usuario, con la punta (su -z) saliendo por el lado del pulgar
  { const b = new THREE.Group(), fm = flareMesh(false); fm.position.z = -0.03; b.add(fm); held.bengala = hold(HR, glowOn(b), [-0.03, 0.062, -0.026]); held.bengala.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0))); }
  // bengalas encendidas: tres luces fijas en la escena (apagadas) para no recompilar materiales al lanzar una
  P.flares = []; const flarePool = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xff3018, 0, 20, 1.5); l.position.set(0, -50, 0); G.scene.add(l); return l; });
  const flareMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 1.2, 0.5) }), flareGlow = new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(5, 0.9, 0.35), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  P.throwFlare = (from, v) => { const m = new THREE.Group(), st = flareMesh(true), tip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), flareMat), gl = new THREE.Sprite(flareGlow); st.rotation.y = -Math.PI / 2; st.position.set(-0.05, 0.02, 0); tip.position.x = 0.15; gl.position.x = 0.15; gl.scale.setScalar(0.5); m.add(st, tip, gl); m.position.copy(from); G.scene.add(m);
    if (P.flares.length >= flarePool.length) { const o = P.flares.shift(); G.scene.remove(o.m); o.l.intensity = 0; } const l = flarePool.find(q => !P.flares.some(f => f.l === q)); const f = { m, l, t: 60, hiss: 2, fly: true }; P.flares.push(f); P.proj.push({ m, v, flare: f }); };
  P.changeWorld = world => {
    W=world; P.clearLoose(); P.proj.length=0; P.flares.length=0;
    for(const light of flarePool){light.intensity=0;G.scene.add(light);}
  };
  P.held = held;
  // dónde va cada mano en la vista: p = muñeca, F = hacia dónde apunta el antebrazo, T = hacia dónde queda el lado del pulgar, dev = giro de la muñeca, pose = cómo cierra los dedos
  const VIEW = { flash: { p: [-0.17, -0.2, -0.36], F: [0.8, 0.35, -0.45], T: [0.38, 0.35, -1], dev: -0.35, pose: 'linterna' }, lighter: { p: [-0.19, -0.2, -0.38], F: [0.4, 0.3, -0.87], T: [0.15, 1, -0.1], dev: 0, pose: 'mango' }, torch: { p: [-0.34, -0.4, -0.46], F: [0.3, 0.5, -0.81], T: [-0.12, 1, -0.22], dev: -0.5, pose: 'mango' },
    hacha: { p: [0.17, -0.27, -0.44], F: [-0.45, 0.45, -0.75], T: [0.1, 1, 0.15], dev: 0, pose: 'mango' }, pistola: { p: [0.17, -0.2, -0.4], F: [-0.25, 0.3, -0.93], T: [0, 1, 0.1], dev: 0.3, pose: 'culata' }, escopeta: { p: [0.15, -0.25, -0.3], F: [-0.25, 0.3, -0.93], T: [0, 1, 0.1], dev: 0.3, pose: 'culata' },
    bengala: { p: [0.19, -0.24, -0.42], F: [-0.35, 0.45, -0.8], T: [0.1, 1, 0.1], dev: 0, pose: 'mango' }, spray: { p: [0.19, -0.22, -0.4], F: [-0.3, 0.3, -0.9], T: [0.1, 1, 0.1], dev: 0.2, pose: 'bote' }, piedra: { p: [0.2, -0.22, -0.4], F: [-0.35, 0.45, -0.8], T: [0.3, 0.9, 0.2], dev: 0, pose: 'pinza' } }; P.handView = VIEW;
  const hF = new THREE.Vector3(), hT = new THREE.Vector3(), hX = new THREE.Vector3(), hZ = new THREE.Vector3(), hM = new THREE.Matrix4(), hQ = new THREE.Quaternion(), hE = new THREE.Euler(), hP = new THREE.Vector3();
  // coloca la mano H según la vista c; rot = giro extra [x, y, z] alrededor del codo (golpes y retroceso)
  const place = (H, c, dt, rot) => { H.up = Math.min(1, H.up + dt * 5); const e = 1 - (1 - H.up) * (1 - H.up); H.pose(POSES[c.pose], H.was === c ? Math.min(1, dt * 14) : 1); H.was = c; H.bones.hand.rotation.z = c.dev;
    hF.set(c.F[0], c.F[1], c.F[2]).normalize(); hT.set(c.T[0], c.T[1], c.T[2]); hT.addScaledVector(hF, -hT.dot(hF)).normalize(); hX.copy(hT).multiplyScalar(H.mirror ? 1 : -1); hZ.crossVectors(hX, hF); H.g.quaternion.setFromRotationMatrix(hM.makeBasis(hX, hF, hZ));
    H.g.position.set(c.p[0], c.p[1] - (1 - e) * 0.3, c.p[2]).addScaledVector(hF, -0.205);
    if (rot) { hQ.setFromEuler(hE.set(rot[0], rot[1], rot[2])); hP.set(c.p[0] * 1.3, c.p[1] - 0.22, c.p[2] + 0.3); H.g.position.sub(hP).applyQuaternion(hQ).add(hP); H.g.quaternion.premultiply(hQ); } };
  P.placeHands = (dt) => { setGlow(P.glowDbg || (P.flashOn ? 0.2 : P.torchOn ? 0.2 : P.lighterOn ? 0.14 : 0.035)); const sw = Math.sin(P.swing * Math.PI), st = 1 - P.swing, sm = (x) => x * x * (3 - 2 * x), chop = P.swing <= 0 ? 0 : st < 0.22 ? 0.4 * Math.sin(st / 0.22 * 1.5708) : st < 0.5 ? 0.4 - 1.25 * sm((st - 0.22) / 0.28) : -0.85 * (1 - sm((st - 0.5) / 0.5)), lw = P.flashOn ? 'flash' : P.torchOn && !P.nv ? 'torch' : (P.lighterOn && !P.nv ? 'lighter' : null), rw = G.twist?.locked ? null : P.weapon;
    held.flash.visible = lw === 'flash'; held.lighter.visible = lw === 'lighter'; held.torch.visible = lw === 'torch'; for (const w of ['hacha', 'pistola', 'escopeta', 'spray', 'piedra', 'bengala']) held[w].visible = rw === w;
    HL.g.visible = !!lw; if (lw === 'torch') { const c = VIEW.torch, q = VIEW.torchNow || (VIEW.torchNow = { ...c, p: [0, 0, 0] }), u = 1 - P.torchK; q.p[0] = c.p[0] + (TB.x - TN.x) * u; q.p[1] = c.p[1] + (TB.y - TN.y) * u; q.p[2] = c.p[2] + (TB.z - TN.z) * u; place(HL, q, dt); } else if (lw) place(HL, VIEW[lw], dt); else HL.up = 0;
    HR.g.visible = !!rw; if (rw) place(HR, VIEW[rw], dt, rw === 'hacha' ? [chop, -chop * 0.25, -chop * 0.2] : rw === 'pistola' ? [sw * 0.4, 0, 0] : rw === 'escopeta' ? [sw * 0.55, 0, 0] : rw === 'piedra' || rw === 'bengala' ? [-sw * 0.9, 0, 0] : rw === 'spray' ? [0, 0, 0] : null); else HR.up = 0; if (P.wasW !== rw) { P.wasW = rw; HR.up = 0; } };

  const fwd = new THREE.Vector3(), tmp = new THREE.Vector3(), tl = new THREE.Vector3(), tw = new THREE.Vector3(), TN = new THREE.Vector3(-0.3, 0.12, -0.5), TB = new THREE.Vector3(-0.27, 0.02, -0.3); P.torchK = 1; P.torchA = 1;   /* TN: dónde queda la llama con el brazo estirado (en coordenadas de la cámara); TB: con el brazo recogido contra el cuerpo */ P.lean = 0; let yaw0 = P.yaw, emberT = 1;
  // ¿cabe la luz de la antorcha en ese punto? (dentro de la roca o de un muro sus sombras lo taparían todo)
  const clear = (v) => W.dist(v.x, v.z) > 0.2 && !W.blocked(v.x, v.z, 0.06) && (W.inHouse(v.x, v.z) || v.y < W.ceilY(v.x, v.z) - 0.06) && v.y > W.floorY(v.x, v.z) + 0.05;
  P.dir = () => fwd.set(-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch));
  P.emit = (r, snd, vol = 1) => { if (snd) A.play(snd, { vol }); G.noise(P.pos, r, true); };
  P.setLight = (which) => {
    if (which === 'flash') { if (!P.flashOn && P.batt <= 0) { if (G.inv.has('pilas')) P.reload(); else { G.toast('La linterna no tiene pilas'); A.play('dry'); return; } } P.flashOn = !P.flashOn; if (P.flashOn) P.lighterOn = P.torchOn = false; A.play('flick'); P.emit(2); }
    else if (which === 'torch') { if (!G.inv.has('antorcha')) return; P.torchOn = !P.torchOn; if (P.torchOn) { P.flashOn = P.lighterOn = false; A.play('lighter'); A.play('torch'); P.emit(4); } else A.play('torch', { vol: 0.35 }); }
    else { P.lighterOn = !P.lighterOn; if (P.lighterOn) { P.flashOn = P.torchOn = false; A.play('lighter'); P.emit(2.5); } }
  };
  P.reload = () => { if (!G.inv.has('pilas')) return G.toast('No te quedan pilas'); if (P.batt > 95) return G.toast('La linterna está cargada'); G.inv.take('pilas'); P.batt = 100; A.play('flick'); A.play('clack', { vol: 0.4 }); P.emit(3); G.toast('Pilas cambiadas · linterna al 100%'); };
  P.equip = (w) => { if (G.twist?.locked) return; if (w && !G.inv.has(w === 'pistola' ? 'pistola' : w)) return; P.weapon = P.weapon === w ? null : w; A.play('zip', { vol: 0.3 }); };
  P.hurt = (d) => { if (!P.alive) return; if (G.test && !G.moon?.liveDamage) { P.dmgFx = 0.6; P.shake = 0.3; A.play('hurt'); return; } P.health -= d; P.dmgFx = 1; P.shake = 0.5; A.play('hurt'); if (P.health <= 0) { P.alive = false; G.die(); } };

  // el hacha se va manchando de sangre con los golpes
  P.bloody = () => { const k = G.flags.gore || 0; held.hacha.traverse(m => { if (m.isMesh && m.material.color) m.material.color.setRGB(1, 1 - 0.62 * k, 1 - 0.68 * k); }); };
  P.attack = () => {
    if (G.twist?.locked || G.state !== 'play' || G.inv.isOpen) return;
    if (G.build) return G.buildPlace();
    if (P.cd > 0 || P.frozen || !P.weapon) return;
    if (P.weapon==='hacha' && P.target?.id==='luna_tablas' && P.target.on) return G.moon.interact(P.target);
    const E = G.enemies, d = P.dir();
    const cone = (range, cos) => E.list.filter(e => {
      if (e.state === 'dead') return false;
      if (e.stalk) return E.aim(e,d,range,cos);
      if (E.canHit && !E.canHit(e,d,range)) return false;
      tmp.copy(e.pos).sub(P.pos).setY(0);
      return tmp.length() < range && (tmp.length() < .9 || tmp.normalize().dot(new THREE.Vector3(d.x,0,d.z).normalize()) > cos);
    });
    if (P.weapon === 'hacha') { P.cd = 0.75; P.swing = 1; A.play('swing'); later(() => { if (G.twist?.locked || G.state !== "play" || G.enemies !== E) return; const hit = cone(2.3, 0.55); if (hit.length) { A.play('hit'); A.play('gore'); P.emit(9); hit.forEach(e => E.damage(e, 55, { by: 'hacha' })); P.shake = 0.55; P.swing = Math.min(P.swing, 0.45); G.gore.screen(hit.some(e => e.state === 'dead') ? 1 : 0.4); P.bloody(); }
        else { // cuerpos: enemigos muertos, excursionistas tendidos y colgados; se les puede seguir dando (salpica, suena y los colgados se balancean)
          const f2 = new THREE.Vector3(d.x, 0, d.z).normalize(), near = (x, z) => { const dx = x - P.pos.x, dz = z - P.pos.z, l = Math.hypot(dx, dz); return l < 2.1 && (l < 0.9 || (dx * f2.x + dz * f2.z) / l > 0.55); };
          const body = E.list.find(e => e.state === 'dead' && near(e.pos.x, e.pos.z)), b = body ? { x: body.pos.x, z: body.pos.z, y: body.pos.y + 0.3 } : (W.bodies || []).find(q => near(q.x, q.z));
          if (b) { A.play('hit', { vol: 0.8 }); A.play('gore'); const l = Math.hypot(b.x - P.pos.x, b.z - P.pos.z) || 1; G.gore.burst(tmp.set(b.x, b.y, b.z), (b.x - P.pos.x) / l, (b.z - P.pos.z) / l, 9, 2.2); G.flags.gore = Math.min(1, (G.flags.gore || 0) + 0.03); P.bloody(); P.shake = 0.35; P.swing = Math.min(P.swing, 0.45); P.emit(6); if (b.u) { b.u.kick = Math.min(1.3, (b.u.kick || 0) + 1); G.scare(1, 'golpe'); } else G.scare(0.7); if (body) { body.C.g.rotation.y += (Math.random() - 0.5) * 0.25; body.pos.x += (b.x - P.pos.x) / l * 0.06; body.pos.z += (b.z - P.pos.z) / l * 0.06; } }
          else P.emit(4); } }, 180); }
    else if (P.weapon === 'pistola') { if (!G.inv.has('balas')) { A.play('dry'); P.cd = 0.4; return; } G.inv.take('balas', 1); P.cd = 0.7; P.swing = 0.6; A.play('gun'); P.shake = 0.35; G.flash(); P.emit(95); const hit = cone(45, 0.992).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos))[0] || cone(4, 0.9)[0]; if (hit) E.damage(hit, 500, { pistol: true }); }
    else if (P.weapon === 'escopeta') { if (!G.inv.has('cartuchos')) { A.play('dry'); P.cd = 0.4; return; } G.inv.take('cartuchos', 1); P.cd = 1.3; P.swing = 1; A.play('shotgun'); later(() => A.play('pump'), 560); P.shake = 0.75; G.flash(); P.emit(120);
      const hit = [...new Set([...cone(13, 0.94), ...cone(4.5, 0.8)])]; hit.forEach(e => { const dd = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z); E.damage(e, dd < 8 ? 500 : 60, { shot: true, push: dd < 5 ? 1.5 : 0.7 }); if (dd < 3) G.gore.screen(1); }); if (hit.length) A.play('gore'); P.bloody(); }
    else if (P.weapon === 'spray') { if (!G.inv.has('spray')) { A.play('dry'); return; } G.inv.take('spray', 1); P.cd = 1.2; A.play('spray'); P.emit(7); cone(5.5, 0.72).forEach(e => E.stun(e, 8)); G.toast(`Espray antiosos: ${G.inv.count('spray')} descargas`); if (!G.inv.has('spray')) P.weapon = null; }
    else if (P.weapon === 'bengala') { if (!G.inv.has('bengala')) return; G.inv.take('bengala', 1); P.cd = 0.9; P.swing = 0.8; A.play('lighter'); A.play('spray', { vol: 0.35, p: 1.6 }); P.emit(5); P.throwFlare(cam.position, d.clone().multiplyScalar(13).add(new THREE.Vector3(0, 2.8, 0))); if (!G.inv.has('bengala')) P.weapon = null; }
    else if (P.weapon === 'piedra') { if (!G.inv.has('piedra')) return; G.inv.take('piedra', 1); P.cd = 0.6; P.swing = 0.8; A.play('swing', { vol: 0.5 }); const m = stone(); m.position.copy(cam.position); G.scene.add(m); P.proj.push({ m, v: d.clone().multiplyScalar(15).add(new THREE.Vector3(0, 2.5, 0)) }); if (!G.inv.has('piedra')) P.weapon = null; }
  };

  const loose = [];
  P.clearLoose = () => { for (const m of loose) m.removeFromParent(); loose.length = 0; };
  const stepSnd = { gravel: 'step', sand: 'stepsand', rock: 'steprock', mud: 'stepmud', metal: 'stepmetal', wood: 'stepwood', water: 'stepwater', bone: 'stepbone' }, SOFT = { gravel: 1, sand: 1, rock: 1 };
  function step(sprint) {
    P.stepN++; const surf = W.surface(P.pos.x, P.pos.z), c = P.crouch; let r = c ? 2.3 : sprint ? 15 : 7; r *= surf === 'water' ? 1.9 : surf === 'bone' ? 1.7 : surf === 'metal' ? 1.6 : surf === 'wood' ? 1.25 : surf === 'rock' ? 1.1 : surf === 'sand' ? 0.85 : 1; if (P.upg.botas) r *= 0.55;
    A.play(c && SOFT[surf] ? 'stepsoft' : stepSnd[surf], { vol: (c ? 0.25 : sprint ? 0.8 : 0.5) * (P.upg.botas ? 0.6 : 1), p: (P.stepN % 2 ? 0.94 : 1.05) * (0.93 + Math.random() * 0.14) * (sprint ? 1.08 : 1) });
    if (!P.upg.campana) { if (sprint || P.stepN % (c ? 4 : 2) === 1) A.play('bell', { vol: c ? .2 : sprint ? .65 : .41 }); r = Math.max(r, c ? 6 : sprint ? 17 : 11); }
    if (!P.upg.mochila && (sprint || (!c && P.stepN % 2 === 0) || (c && P.stepN % 4 === 0))) { A.play('rattle', { vol: sprint ? 0.9 : c ? 0.3 : 0.55 }); r = Math.max(r, sprint ? 16 : c ? 4 : 9); }
    if (!P.upg.cantimplora && c && P.stepN % 3 === 0) { A.play('clack', { vol: 0.23, p: .68 }); r = Math.max(r, 4.5); }
    G.noise(P.pos, r, true);
  }

  P.update = (dt, inp, time) => {
    P.cd -= dt; P.helmCd -= dt; P.noise = Math.max(0, P.noise - dt * 14); P.dmgFx = Math.max(0, P.dmgFx - dt * 0.8); P.shake = Math.max(0, P.shake - dt * 1.5); P.swing = Math.max(0, P.swing - dt * 3.2);
    let sprint = false, moved = 0;
    if (!P.frozen && P.alive) {
      const dyaw = -G.pad.yaw * dt - inp.mx * 0.0021 + (inp.keys.ArrowLeft ? 1.8 * dt : 0) - (inp.keys.ArrowRight ? 1.8 * dt : 0); P.yaw += dyaw; P.pitch = clamp(P.pitch - G.pad.pitch * dt - inp.my * 0.0021 + (inp.keys.ArrowUp ? dt : 0) - (inp.keys.ArrowDown ? dt : 0), -1.45, 1.45);
      if (!P.upg.casco && Math.abs(dyaw) / dt > 3.6 && P.helmCd <= 0) { P.helmCd = 0.55; P.emit(7.5, 'clack', 0.8); }
      const k = inp.keys; let fx = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + (inp.jx || 0) + G.pad.x, fz = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0) + (inp.jz || 0) + G.pad.z; const l = Math.hypot(fx, fz); if (l > 1) { fx /= l; fz /= l; }
      sprint = (G.pad.run || k.ShiftLeft || k.ShiftRight) && fz > 0 && !P.crouch && P.stamina > 0.04; const nUp = Object.values(P.upg).filter(Boolean).length, wet = W.inWater(P.pos.x, P.pos.z);
      let sp = P.crouch ? 1.2 + nUp * 0.16 : sprint ? 5.3 : 2.7; if (wet) sp *= 0.62;
      const s = Math.sin(P.yaw), c = Math.cos(P.yaw), tx = (c * fx - s * fz) * sp, tz = (-s * fx - c * fz) * sp;
      P.vel.x = lerp(P.vel.x, tx, Math.min(1, dt * 10)); P.vel.z = lerp(P.vel.z, tz, Math.min(1, dt * 10));
      const ox = P.pos.x, oz = P.pos.z, nx = ox + P.vel.x * dt, nz = oz + P.vel.z * dt;
      // También cubre partidas antiguas guardadas bajo el techo.
      if (W.lowPass(ox, oz)) P.crouch = true;
      if ((P.crouch || !W.lowPass(nx, oz)) && !W.blocked(nx, oz) && (nx===ox || !G.enemies.blocksHead?.(nx,oz))) P.pos.x = nx; else P.vel.x = 0;
      if ((P.crouch || !W.lowPass(P.pos.x, nz)) && !W.blocked(P.pos.x, nz) && (nz===oz || !G.enemies.blocksHead?.(P.pos.x,nz))) P.pos.z = nz; else P.vel.z = 0;
      moved = Math.hypot(P.pos.x - ox, P.pos.z - oz);
      P.stamina = clamp(P.stamina + (sprint ? -dt / 6.5 : dt / 9), 0, 1);
      if (P.stamina < 0.25 && !sprint) { P.pantT -= dt; if (P.pantT <= 0) { P.pantT = 1.5; P.emit(4, 'breath'); } }
      if (moved > 0.0005) { P.stepAcc += moved; P.bob += moved * (P.crouch ? 5 : 3.6); if (P.stepAcc > (P.crouch ? 0.62 : sprint ? 1.2 : 0.85)) { P.stepAcc = 0; step(sprint); } }
      if (sprint && P.lighterOn && Math.random() < dt * 2) { P.lighterOn = false; G.toast('La carrera ha apagado el mechero'); }
    }
    if(W.lift?.rise>0){
      P.pos.y=W.lift.base+W.lift.rise;
      P.headTop=P.pos.y+P.eyeCur;
    }else P.pos.y = lerp(P.pos.y, W.floorY(P.pos.x, P.pos.z), Math.min(1, dt * 12));
    P.eyeCur = lerp(P.eyeCur, P.crouch ? 0.95 : 1.65, Math.min(1, dt * 9));
    // batería y luces
    if (P.flashOn) { P.batt -= G.test ? 0 : dt * 100 / 260; if (P.batt <= 0) { P.batt = 0; P.flashOn = false; A.play('dry'); G.toast('Se han agotado las pilas'); G.bark('No, no, no… ahora no.'); } }
    if (P.nv) { P.phone -= G.test ? 0 : dt * 100 / 170; if (P.phone <= 0) { P.phone = 0; P.nv = false; G.toast('El móvil se ha quedado sin batería'); } }
    // la linterna falla de vez en cuando: parpadea un momento y a veces se queda a oscuras un segundo (más a menudo si te están cazando)
    if (P.flashOn) { P.glitchIn -= dt * (G.audio.tension >= 1 ? 2.2 : 1); if (P.glitchIn <= 0) { P.glitchIn = 22 + Math.random() * 45; P.glitch = 0.5 + Math.random() * 1.3; P.glitchOff = Math.random() < 0.35 ? 0.5 + Math.random() * 0.7 : 0; A.play('flick', { vol: 0.5 }); } }
    let gl = 1; if (P.glitch > 0) { P.glitch -= dt; gl = P.glitch < P.glitchOff ? 0.02 : (Math.sin(time * 53) * Math.sin(time * 17.7) > -0.1 ? 1 : 0.08); if (P.glitch <= 0 && P.glitchOff) A.play('flick', { vol: 0.4 }); }
    const flick = gl * (P.batt < 14 ? (Math.sin(time * 37) * Math.sin(time * 11.3) > -0.25 ? 1 : 0.15) : 1);
    let faceD2=4;
    { const d = P.dir(); let hd = 5.5; for (let s = 0.5; s < 5.5; s += 0.35) { const x = P.pos.x + d.x * s, z = P.pos.z + d.z * s; if (W.dist(x, z) < 0.25 || W.blocked(x, z, 0)) { hd = s; break; } } if (d.y < -0.08) hd = Math.min(hd, (cam.position.y - P.pos.y) / -d.y); else if (d.y > 0.35) hd = Math.min(hd, 1.6 / d.y); for (const e of G.enemies.list) {
      if(e.C?.faceDistanceSq<faceD2 && e.pos.distanceToSquared(cam.position)<16) faceD2=e.C.faceDistanceSq;
      const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, dd = Math.hypot(dx, dz); if (dd < hd && (dx * d.x + dz * d.z) / (dd || 1) > 0.8) hd = dd; } hd = Math.max(hd, 0.05);   /* tras un salto de zona la cámara aún está en el sitio viejo y la distancia salía negativa: la luz se quedaba en NaN y la pantalla en negro */ P.adapt = lerp(P.adapt ?? 1, clamp(Math.pow(hd / 4.2, 1.7), 0.05, 1), Math.min(1, dt * (hd / 4.2 < (P.adapt ?? 1) ? 7 : 2.2))); }
    spot.intensity = P.flashOn && !G.selfie ? 63 * P.adapt * flick * (0.55 + 0.45 * Math.min(1, P.batt / 30)) : 0; spill.intensity = spot.intensity * 0.039;
    // A quemarropa el rebote de la linterna quedaría detrás de la cara.
    // Recoger el foco auxiliar existente sin encender luz en la oscuridad.
    const close=1-THREE.MathUtils.smoothstep(faceD2,1,4);
    spill.position.z=-1.2+1.23*close;
    const torch = P.torchOn && !P.nv && !G.selfie;
    /* antorcha: la luz sale de la propia llama (tiembla con ella, y por eso bailan las sombras). Si delante hay roca, Dani recoge el brazo lo que haga falta (P.torchK: 1 estirado, 0 recogido)
       para que ni la antorcha ni su luz se metan en la pared; si ni así cabe, la luz se queda junto a los ojos */
    if (torch) { let kf = -1; for (const q of [1, 0.66, 0.33, 0]) { tw.copy(TB).lerp(TN, q).applyMatrix4(cam.matrixWorld); if (clear(tw)) { kf = q; break; } }
      const kt = Math.max(0, kf); P.torchK += (kt - P.torchK) * Math.min(1, dt * (kt < P.torchK ? 14 : 4)); if (kf < 0) tl.set(0, 0.05, -0.08); else tl.copy(TB).lerp(TN, Math.min(kt, P.torchK));
      /* pegado a una pared la llama la quemaría en blanco: la vista se acostumbra y todo baja, como hace la linterna */
      { tw.copy(tl).applyMatrix4(cam.matrixWorld); const near = Math.min(W.inHouse(tw.x, tw.z) ? 9 : W.dist(tw.x, tw.z), 4.2 * Math.pow(P.adapt ?? 1, 1 / 1.7) + 0.3), a = clamp(near / 1.5, 0.3, 1); P.torchA += (a - P.torchA) * Math.min(1, dt * (a < P.torchA ? 6 : 2)); }
      pt.position.set(tl.x + 0.012 * Math.sin(time * 9.1) * Math.sin(time * 5.3), tl.y + 0.014 * Math.sin(time * 12.7 + 1) * Math.sin(time * 4.1), tl.z + 0.01 * Math.sin(time * 7.7 + 2));
      emberT -= dt; if (emberT <= 0) { emberT = 0.5 + Math.random() * 2; A.play('ember', { vol: 0.45 }); } }
    else pt.position.set(-0.13, 0.02, G.selfie ? 1.0 : P.nv ? -.6+close : -.6);   /* grabándose, el foco de infrarrojos va detrás del móvil: pegado a la cara la quemaba */
    if (G.selfie) { pt.color.setHex(0xffffff); pt.intensity = G.selfieNV ? 2.8 : 0; pt.distance = 14; }
    else if (P.nv) { pt.color.setHex(0xffffff); pt.intensity = 2.6; pt.distance = 13; }
    else if (P.torchOn) { pt.color.setHex(0xffa050); pt.intensity = 12 * P.torchA * torchFlick(time); pt.distance = 18; }
    else if (P.lighterOn) { pt.color.setHex(0xff8a3a); pt.intensity = 2.3 * (0.82 + 0.18 * Math.sin(time * 13) * Math.sin(time * 7.1) + 0.06 * Math.sin(time * 41)); pt.distance = 9; }
    else pt.intensity = 0;
    pt.shadow.intensity = torch ? 1 : 0; if (torch) pt.shadow.needsUpdate = true; if (spot.intensity > 0) spot.shadow.needsUpdate = true;
    /* la llama se tumba al andar de lado o al girar */
    { const yr = (P.yaw - yaw0) / Math.max(dt, 1e-3); yaw0 = P.yaw; const lat = P.vel.x * Math.cos(P.yaw) - P.vel.z * Math.sin(P.yaw); P.lean += (clamp(yr * 0.07 - lat * 0.09, -0.45, 0.45) - P.lean) * Math.min(1, dt * 5); }
    // proyectiles
    // Un choque lateral o con el techo no es un aterrizaje. Subpasos cortos
    // evitan pasar de lado a lado de una puerta o quedarse suspendido.
    for (let i = P.proj.length - 1; i >= 0; i--) {
      const p = P.proj[i], v = p.v, pos = p.m.position;
      const n = Math.max(1,Math.ceil(v.length()*dt/.085)), sub = dt/n;
      for(let j=0;j<n;j++){
        v.y -= 12*sub;
        const x=pos.x+v.x*sub, z=pos.z+v.z*sub;
        const collision=W.support ? W.blocked(x,z,.035,pos.y+.005) :
          W.dist(x,z)<.14 || W.blocked(x,z,.035) || W.floorY(x,z)>pos.y+.08;
        if(collision) {
          if (!p.bump) { A.play('rockhit',{pos,vol:.5}); G.noise(pos,12,false); p.bump=true; }
          v.x*=-.29; v.z*=-.29;
        } else { pos.x=x; pos.z=z; }
        pos.y+=v.y*sub; p.m.rotation.x+=sub*9;
        const top=W.ceilY(pos.x,pos.z)-.07, floor=W.support?.(pos.x,pos.z)??W.floorY(pos.x,pos.z);
        if(pos.y>top){pos.y=top; v.y=-Math.abs(v.y)*.31; v.x*=.6; v.z*=.6;}
        if(pos.y>floor+.044) continue;
        if(p.bell){
          p.m.rotation.set(0,0,0); pos.y=floor+.006;
          G.decoys.push({pos:pos.clone(),t:0,ring:9,obj:p.m,tick:0,snd:'bell',r:22,back:'senuelo'});
        } else if(p.flare){
          p.flare.fly=false; p.m.rotation.set(0,Math.random()*6.28,0); pos.y=floor+.03;
          A.play('rockhit',{pos,vol:.3}); G.noise(pos,7,false);
        } else {
          pos.y=floor+.036; p.m.rotation.x=0; p.m.rotation.y=i+pos.x;
          A.play('rockhit',{pos}); G.noise(pos,22,false);
          loose.push(p.m); if(loose.length>18) loose.shift().removeFromParent();
        }
        P.proj.splice(i,1); break;
      }
    }
    // bengalas: arden un minuto con luz roja que tiembla; el siseo atrae a lo que esté cerca
    for (let i = P.flares.length - 1; i >= 0; i--) { const f = P.flares[i]; f.t -= dt; const k = Math.min(1, f.t / 6) * (0.78 + 0.22 * Math.sin(time * 37 + i) * Math.sin(time * 23.3) + 0.1 * Math.random()); f.l.position.copy(f.m.position); f.l.position.y += 0.25; f.l.intensity = 34 * k; f.m.children[2].scale.setScalar(0.35 + 0.3 * k);
      if (!f.fly) { f.hiss -= dt; if (f.hiss <= 0) { f.hiss = 3.5; A.play('spray', { pos: f.m.position, vol: 0.25, p: 1.7 }); G.noise(f.m.position, 6, false); } }
      if (f.t <= 0) { f.l.intensity = 0; G.scene.remove(f.m); P.flares.splice(i, 1); } }
    // cámara
    if (!G.selfie) {
      const bobY = Math.sin(P.bob * 2) * 0.035, bobX = Math.cos(P.bob) * 0.02;
      // junto a las paredes el techo baja: la cámara nunca sube por encima de la roca (agacha la cabeza), así no se ve a través
      let top = 99; if (!W.inHouse(P.pos.x, P.pos.z)) { for (const [ox, oz] of [[0, 0], [0.28, 0], [-0.28, 0], [0, 0.28], [0, -0.28]]) top = Math.min(top, W.ceilY(P.pos.x + ox, P.pos.z + oz)); top -= 0.2; } P.headTop += (Math.min(top, P.pos.y + P.eyeCur + bobY) - P.headTop) * Math.min(1, dt * 14); if (Math.abs(P.headTop - (P.pos.y + P.eyeCur)) > 1.5) P.headTop = Math.min(top, P.pos.y + P.eyeCur);
      cam.position.set(P.pos.x, Math.max(P.pos.y + 0.55, Math.min(top, P.headTop)), P.pos.z); cam.rotation.order = 'YXZ'; cam.rotation.set(P.pitch + (Math.random() - 0.5) * P.shake * 0.08, P.yaw + (Math.random() - 0.5) * P.shake * 0.08, bobX * 0.4 + (Math.random() - 0.5) * P.shake * 0.05); { const f = G.fear || 0, tr = f * f * 0.006; cam.rotation.x += tr * (Math.sin(time * 31) + Math.sin(time * 19.7)) * 0.5 + f * 0.004 * Math.sin(time * (2.2 + f * 3)); cam.rotation.y += tr * Math.sin(time * 27.3); }
      P.placeHands(dt); if (P.torchOn) torchUpdate(held.torch, time, P.lean, G.renderer.domElement.height);
      vm.position.set(Math.cos(P.bob) * 0.008, Math.abs(Math.sin(P.bob)) * 0.01 - (P.crouch ? 0.02 : 0), 0); vm.visible = !P.nv;

      // objetivo de interacción
      const d = P.dir(); let best = null, bs = 0; for (const it of W.inter) { if (!it.on || (it.accessible && !it.accessible(P.pos))) continue; tmp.copy(it.pos).sub(cam.position); const dist = tmp.length(); if (dist > (it.r || 2.1)) continue; const dot = tmp.normalize().dot(d); if (dot < (dist < 1 ? 0.6 : 0.88)) continue; if (W.wallBetween(cam.position.x, cam.position.z, it.pos.x, it.pos.z)) continue;   /* nada a través de las paredes de la casa */ const sc = dot - dist * 0.04; if (sc > bs) { bs = sc; best = it; } } P.target = P.frozen ? null : best;
    }
  };
  return P;
}
