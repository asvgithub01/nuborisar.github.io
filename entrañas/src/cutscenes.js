import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { A, mat, scatter } from './assets.js';
import { makeCreature } from './enemies.js';
import { buildDani, BODY_YAW } from './dani.js';
import { endingText } from './story.js';
import { WATER_Y } from './world.js';
import { wait, mulberry, fbm } from './util.js';

const $ = (id) => document.getElementById(id);


function buildForest() {
  const s = new THREE.Scene(); s.fog = new THREE.FogExp2(0x1c2434, 0.04);
  const sky = new THREE.SphereGeometry(280, 24, 16), col = [], c = new THREE.Color(), p = sky.attributes.position; for (let i = 0; i < p.count; i++) { const h = p.getY(i) / 280; h < 0.12 ? c.setRGB(0.9, 0.38, 0.14).lerp(new THREE.Color(0.2, 0.2, 0.42), Math.max(0, h) / 0.12) : c.setRGB(0.2, 0.2, 0.42).lerp(new THREE.Color(0.01, 0.015, 0.05), Math.min(1, (h - 0.12) / 0.5)); col.push(c.r, c.g, c.b); }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); s.add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
  s.add(new THREE.HemisphereLight(0x7888b8, 0x241a0e, 2.9)); const sun = new THREE.DirectionalLight(0xff9a50, 3.2); sun.position.set(-14, 7, -22); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -18; sc.right = 18; sc.top = 18; sc.bottom = -18; sc.far = 80; sun.shadow.bias = -0.001; s.add(sun, sun.target); s.userData.sun = sun;
  const gg = new THREE.PlaneGeometry(240, 240, 80, 80); gg.rotateX(-Math.PI / 2); const gp = gg.attributes.position; for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i); gp.setY(i, (fbm(x * 0.05, z * 0.05) - 0.5) * 3 * Math.min(1, Math.abs(x) / 6)); } gg.computeVertexNormals();
  const gm = mat(A.tex.forest_floor && A.tex.forest_floor.d ? 'forest_floor' : 'forest_leaves_02', 60, 60); const ground = new THREE.Mesh(gg, gm); ground.receiveShadow = true; s.add(ground);
  const rng = mulberry(7), N = 420, trunkG = new THREE.CylinderGeometry(0.16, 0.38, 18, 8); trunkG.translate(0, 9, 0);
  const cones = []; for (let i = 0; i < 6; i++) { const cg = new THREE.ConeGeometry(3.2 - i * 0.42, 4.2, 9); cg.translate(0, 6 + i * 2.3, 0); cones.push(cg); } const leafG = mergeGeometries(cones);
  const trunks = new THREE.InstancedMesh(trunkG, mat('pine_bark', 2, 6), N), leaves = new THREE.InstancedMesh(leafG, new THREE.MeshStandardMaterial({ color: 0x122a1a, roughness: 1, flatShading: true }), N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < N; i++) { let x, z; do { x = (rng() - 0.5) * 150; z = -30 + rng() * 130; } while (Math.abs(x) < 2.4); const sc2 = 0.7 + rng() * 0.8, y = (fbm(x * 0.05, z * 0.05) - 0.5) * 3 * Math.min(1, Math.abs(x) / 6) - 0.2; e.set((rng() - 0.5) * 0.06, rng() * 6.28, (rng() - 0.5) * 0.06); m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(sc2, sc2, sc2)); trunks.setMatrixAt(i, m); leaves.setMatrixAt(i, m); }
  trunks.castShadow = leaves.castShadow = true; trunks.frustumCulled = leaves.frustumCulled = false; s.add(trunks, leaves);
  // sotobosque escaneado (Poly Haven): helechos, hierba, arbustos, rocas con musgo, tocones y troncos caídos
  { const gy = (x, z) => (fbm(x * 0.05, z * 0.05) - 0.5) * 3 * Math.min(1, Math.abs(x) / 6), r2 = mulberry(21);
    const L = (n, min, max, s0, s1, tilt = 0) => Array.from({ length: n }, () => { const x = (r2() < 0.5 ? -1 : 1) * (min + r2() * (max - min)), z = -26 + r2() * 76; return { x, z, y: gy(x, z) - 0.04, ry: r2() * 6.28, s: s0 + r2() * (s1 - s0), rx: (r2() - 0.5) * tilt, rz: (r2() - 0.5) * tilt }; });
    scatter(s, 'fern_02', L(110, 1.1, 11, 0.9, 1.7)); scatter(s, 'grass_medium_01', L(260, 0.9, 9, 1.0, 2.0), { shadow: false }); scatter(s, 'shrub_03', L(50, 1.6, 12, 1.2, 2.4));
    scatter(s, 'rock_moss_set_01', L(18, 1.5, 12, 0.5, 2.2, 0.3), { fitSize: true }); scatter(s, 'tree_stump_01', L(6, 2, 9, 0.8, 1.2)); scatter(s, 'dead_tree_trunk', L(4, 2.5, 8, 1.2, 1.8)); scatter(s, 'dry_branches_medium_01', L(16, 1, 8, 0.8, 1.4)); }
  const fill = new THREE.PointLight(0xdfe6f2, 3.0, 3.5, 1.5); s.add(fill); s.userData.fill = fill; return s;
}

export function setupCutscenes(G) {
  const cam = G.camera, AU = G.audio, av = buildDani(A.dani.buf, A.dani.tex); G.avatar = av; const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  let subTok = 0;
  G.say = async (text, { who = 'DANI', whisper = false, hold = 250 } = {}) => {
    if (G.skip) return; const tok = ++subTok; $('subs').innerHTML = (who ? `<span class="who">${who}:</span>` : '') + text; $('subs').style.opacity = 1; av.talk = 1;
    await AU.speak(text.replace(/<[^>]+>/g, '').replace(/\([^)]*\)/g, ''), { whisper }); av.talk = 0; if (G.skip) return; await wait(hold); if (tok === subTok) $('subs').style.opacity = 0;
  };
  G.bark = (text) => { G.say(text, { whisper: true }); };
  const phoneUI = (on, rec = 'REC', tr = '') => { $('phone').classList.toggle('hide', !on); $('rectxt').textContent = rec; $('phtr').innerHTML = tr; $('chat').innerHTML = ''; };
  const chat = (name, msg) => { const d = document.createElement('div'); d.innerHTML = `<b>${name}</b>${msg}`; $('chat').appendChild(d); while ($('chat').children.length > 5) $('chat').firstChild.remove(); };

  // cámara de selfie: delante de la cara, mirando hacia atrás
  const rig = { dist: 0.78, side: 0.1, up: 0.07, shake: 1, drop: 0, pan: 0, third: null };
  function selfieCam(time) {
    av.head(v1); if (rig.third) { cam.position.copy(rig.third); cam.lookAt(v1.x, v1.y - 0.55, v1.z); cam.updateMatrixWorld(true); av.stick(null); return; } const ry = av.g.rotation.y, fx = Math.sin(ry), fz = Math.cos(ry);
    cam.position.set(v1.x + fx * rig.dist + fz * rig.side + Math.sin(time * 1.7) * 0.012 * rig.shake, v1.y + rig.up + Math.sin(time * 2.3) * 0.01 * rig.shake + rig.drop, v1.z + fz * rig.dist - fx * rig.side + Math.cos(time * 1.3) * 0.012 * rig.shake);
    cam.rotation.order = 'YXZ'; cam.lookAt(v1.x - fz * 0.04 - fx * rig.pan, v1.y + 0.02 + rig.drop * 0.5 - rig.pan * 0.06, v1.z + fx * 0.04 - fz * rig.pan); cam.rotation.z += Math.sin(time * 0.9) * 0.02 * rig.shake + (Math.random() - 0.5) * G.player.shake * 0.1; cam.updateMatrixWorld(true); av.stick(cam);
  }
  let selfieUpd = null;
  G.selfieStart = (scene, nv, facing) => { const P = G.player; G.selfie = true; G.selfieNV = nv; $('game').classList.add('hide'); P.frozen = true; P.vm.visible = false; scene.add(av.g); if (scene === G.scene) { av.g.position.set(P.pos.x, G.world.floorY(P.pos.x, P.pos.z), P.pos.z); av.g.rotation.y = facing; } G.post.u.uNV.value = nv ? 1 : 0; av.mesh.material.color.setScalar(nv ? 0.42 : 1); G.post.u.uSelfie.value = 1; cam.fov = scene === G.scene ? 76 : 68; rig.pan = scene === G.scene ? 2.2 : 0; rig.side = scene === G.scene ? 0.34 : 0.1; av.camYaw = scene === G.scene ? 0.42 : 0; av.base = scene === G.scene ? 0.8 : 0; av.mood = av.base; cam.updateProjectionMatrix(); selfieUpd = (dt, time) => { av.tick(dt, time); selfieCam(time); }; G.updaters.add(selfieUpd); };
  G.selfieEnd = () => { G.updaters.delete(selfieUpd); av.stick(null); av.g.removeFromParent(); G.selfie = false; G.selfieNV = false; if (G.state !== 'intro') $('game').classList.remove('hide'); G.player.frozen = false; G.post.u.uNV.value = 0; G.post.u.uSelfie.value = 0; cam.fov = 72; cam.updateProjectionMatrix(); phoneUI(false); av.fear = 0; av.look = 0; rig.pan = 0; };
  const ghost = (x, z, rot) => { const C = makeCreature(); C.g.position.set(x, G.world.floorY(x, z), z); C.g.rotation.y = rot; C.showEyes(true); G.scene.add(C.g); const upd = (dt, time) => C.tick(dt, time); G.updaters.add(upd); C.remove = () => { G.updaters.delete(upd); G.scene.remove(C.g); }; return C; };
  const tween = (dur, fn) => new Promise(res => { let t = 0; const u = (dt) => { t += dt / dur; fn(Math.min(1, t), dt); if (t >= 1 || G.skip) { G.updaters.delete(u); res(); } }; G.updaters.add(u); });
  const fade = (to, dur = 1) => { const from = G.post.u.uFade.value; return tween(dur, t => G.post.u.uFade.value = from + (to - from) * t); };
  G.fade = fade;

  // ================= INTRO =================
  G.intro = async () => {
    G.state = 'intro'; G.skip = false; $('skip').classList.remove('hide'); const P = G.player, F = buildForest(); G.post.setScene(F); G.post.bloom.strength = 0.25; G.post.u.uFade.value = 1;
    av.g.position.set(0, 0, 0); av.g.rotation.y = 0; G.selfieStart(F, false, 0); phoneUI(true, 'EN DIRECTO', '👁 1.248<br>RASTRO OCULTO'); const stopAmb = AU.forestAmbience(); AU.setReverb(0.12);
    const walk = (dt, time) => { av.g.position.z += dt * 0.85; av.g.position.y = Math.abs(Math.sin(time * 3.4)) * 0.025; F.userData.fill.position.copy(cam.position); F.userData.sun.target.position.copy(av.g.position); F.userData.sun.position.set(av.g.position.x - 14, 7, av.g.position.z - 22); }; G.updaters.add(walk);
    const chats = [['lobo_77', 'primeroooo'], ['MartaExplora', 'ese bosque da mal rollo'], ['xX_Kevin_Xx', 'sube el brillo bro'], ['anita.trek', '¿y si te sale un oso?'], ['ElTioDelMonte', 'por ahí no sube nadie'], ['paula_vlc', 'detrás de ti jajaja'], ['lobo_77', 'se va a caer fijo'], ['MartaExplora', 'en serio, vuelve'], ['Rastreador404', 'LIKE si pasa la noche'], ['ElTioDelMonte', 'el suelo ahí está hueco']]; let ci = 0; const chatInt = setInterval(() => { if (ci < chats.length && G.state === 'intro') chat(...chats[ci++]); }, 3300);
    // plano general: Dani sube andando por el bosque antes de ponerse a grabar
    av.walk = 1;
    if (!G.skip) { rig.third = new THREE.Vector3(2.3, 0.95, 5.2); av.g.rotation.y = -BODY_YAW; av.headYaw = BODY_YAW * 0.85; G.post.u.uSelfie.value = 0; $('phone').classList.add('hide'); cam.fov = 48; cam.updateProjectionMatrix();
      await fade(0, 1.5); await tween(4.6, () => { }); await fade(1, 0.5); rig.third = null; av.g.rotation.y = 0; av.headYaw = 0; G.post.u.uSelfie.value = 1; $('phone').classList.remove('hide'); cam.fov = 68; cam.updateProjectionMatrix(); }
    await fade(0, G.skip ? 2 : 0.6); av.wave = 1;
    await G.say('¡Muy buenas, rastreadores! Aquí Dani, y esto es… RASTRO OCULTO.'); av.wave = 0;
    await G.say('Estamos en los montes Apalaches, Virginia Occidental. Cientos de personas desaparecidas en estos bosques. Sin rastro. Sin explicación.');
    await G.say('Pues hoy vamos a encontrar una. Una explicación, digo.');
    await G.say('Y vengo preparadísimo, ¿eh? Mochila de sesenta litros: tienda de campaña, linterna, mechero, botiquín, casco…');
    if (!G.skip) AU.play('bell');
    await G.say('…y kit antiosos completo. Espray de pimienta y esta campanita, que los espanta con el ruido. Cuanto más ruido, mejor.');
    await G.say('Dicen en el pueblo que por esta ladera no sube nadie desde hace años. Que el suelo «se traga a la gente». Ya. Claro.');
    if (!G.skip) { const p = G.say('Dadle a like si queréis que pase aquí la noche y os—'); await wait(2600); }
    // caída
    clearInterval(chatInt); AU.hush(); subTok++; $('subs').style.opacity = 0; G.updaters.delete(walk); av.walk = 0; av.wave = 0;
    if (!G.skip) { AU.play('crack'); P.shake = 1; chat('paula_vlc', '¿¿QUÉ HA SIDO ESO??'); await wait(350); $('subs').innerHTML = '<span class="who">DANI:</span>¿Qué—?'; $('subs').style.opacity = 1; let vy = 0; rig.shake = 6;
      await tween(1.1, (t, dt) => { vy += 22 * dt; av.g.position.y -= vy * dt; av.g.rotation.x = -t * 0.6; rig.drop = Math.min(0.5, t * 1.2); P.shake = 1; if (t > 0.45) G.post.u.uFade.value = Math.min(1, (t - 0.45) * 3); }); }
    G.post.u.uFade.value = 1; $('subs').style.opacity = 0; stopAmb(); G.selfieEnd(); av.g.rotation.x = 0; rig.shake = 1; rig.drop = 0; phoneUI(false);
    if (!G.skip) { await wait(900); AU.play('thud'); AU.play('rockfall', { vol: 0.6 }); await wait(2600); }
    // en la cueva
    G.post.setScene(G.scene); G.post.bloom.strength = 0.35; AU.setReverb(0.55); AU.startAmbience(); G.state = 'intro';
    if (!G.skip) {
      $('subs').style.opacity = 1; $('subs').innerHTML = '<i>(tos)</i>'; AU.play('cough'); await wait(1600);
      await G.say('Ay… ay, ay, ay. Estoy… estoy entero. Creo.', { whisper: true });
      await G.say('No veo nada. Nada de nada. Espera… el móvil graba en infrarrojos.', { whisper: true });
      AU.play('beep'); const g1 = ghost(27.6, 97.6, 1.3), g2 = ghost(28.6, 104.0, 1.9); g1.hunch = 0.9; g2.hunch = 0.7;
      G.selfieStart(G.scene, true, Math.PI / 2); phoneUI(true, 'REC · IR', 'SIN COBERTURA<br>🔋 65%'); av.fear = 1; G.post.u.uGlitch.value = 1; await fade(0, 0.4); G.post.u.uGlitch.value = 0;
      await G.say('Vale. Vale, vale, vale. He caído por lo menos quince metros. El agujero está ahí arriba.', { whisper: true });
      const creep = tween(7, (t) => { g1.g.position.x = 27.6 + t * 3.0; g1.g.position.z = 97.6 + t * 1.6; g1.setAnim('walk'); g1.tilt = Math.sin(t * 9) * 0.4; });
      await G.say('La cámara sigue grabando, eso es bueno. Si alguien llega a ver esto: estoy en la ladera norte de Hollow Creek, y—', { whisper: true });
      AU.play('click', { pos: g1.g.position, vol: 1 }); await wait(500); G.post.u.uGlitch.value = 0.6;
      await G.say('…¿Habéis oído eso?', { whisper: true }); await creep; g1.setAnim('idle');
      AU.play('tension'); await tween(0.5, t => av.look = t * 1.1); await wait(700); AU.play('sting', { vol: 0.8 }); AU.play('screech', { pos: g2.g.position, vol: 0.7 }); G.post.u.uGlitch.value = 1; P.shake = 0.8; await wait(450);
      G.post.u.uFade.value = 1; g1.remove(); g2.remove(); G.selfieEnd(); G.post.u.uGlitch.value = 0; await wait(1500);
    }
    $('skip').classList.add('hide'); G.skip = false; subTok++; $('subs').style.opacity = 0; G.startPlay(true);
  };

  // ================= SELFIES (vlogs automáticos con sorpresa detrás) =================
  // dirección más despejada alrededor de un punto (para tener fondo detrás del youtuber)
  const freeLen = (x, z, a, max = 14) => { const W = G.world, dx = Math.sin(a), dz = Math.cos(a); let s = 0.5; for (; s < max; s += 0.5) { const px = x + dx * s, pz = z + dz * s; if (W.dist(px, pz) < 0.5 || W.blocked(px, pz, 0.3)) break; } return s - 0.5; };
  const openDir = (x, z) => { let best = 0, bl = -1; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, l = freeLen(x, z, a) + Math.min(2, freeLen(x, z, a + 0.3) + freeLen(x, z, a - 0.3)) * 0.25; if (l > bl) { bl = l; best = a; } } return best; };
  const VL = {};
  G.vlog = async (id) => {
    if (G.state !== 'play' || G.selfie || !VL[id]) return; const P = G.player, W = G.world; if (id !== 'free') { G.flags['vlog_' + id] = true; G.vlogs++; } G.state = 'vlog'; G.skip = false; P.nv = false; AU.play('beep');
    // "detrás" = hacia donde hay más cueva (o un punto concreto)
    let back = openDir(P.pos.x, P.pos.z);
    if (id === 'lab' && Math.hypot(P.pos.x - W.cell.spawn.x, P.pos.z - W.cell.spawn.z) < 9) back = Math.atan2(W.cell.spawn.x - P.pos.x, W.cell.spawn.z - P.pos.z);
    if (id === 'water') { let bd = 1e9; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; for (let d = 2.5; d < 7; d += 0.5) { const x = P.pos.x + Math.sin(a) * d, z = P.pos.z + Math.cos(a) * d; if (W.dist(x, z) < 0.6) break; if (W.inWater(x, z) && W.floorY(x, z) < WATER_Y - 0.35) { if (d < bd) { bd = d; back = a; } break; } } } }
    const facing = back + Math.PI, bx = Math.sin(back), bz = Math.cos(back), L = freeLen(P.pos.x, P.pos.z, back);
    // si la cámara quedaría dentro de la pared, el youtuber da un paso hacia el hueco
    for (let k = 0; k < 6 && (W.dist(P.pos.x - bx * 0.95, P.pos.z - bz * 0.95) < 0.35 || W.blocked(P.pos.x - bx * 0.95, P.pos.z - bz * 0.95, 0.2)); k++) { if (W.blocked(P.pos.x + bx * 0.25, P.pos.z + bz * 0.25)) break; P.pos.x += bx * 0.25; P.pos.z += bz * 0.25; }
    const ghosts = [], at = (d, s = 0) => { d = Math.min(d, Math.max(1.2, L - 0.4)); return [P.pos.x + bx * d + bz * s, P.pos.z + bz * d - bx * s]; };
    const gh = (d, s, rot = facing) => { const [x, z] = at(d, s), g = ghost(x, z, rot); g.d = Math.min(d, Math.max(1.2, L - 0.4)); g.s = s; ghosts.push(g); return g; };
    const put = (g, d, s = g.s) => { g.d = d; g.s = s; g.g.position.x = P.pos.x + bx * d + bz * s; g.g.position.z = P.pos.z + bz * d - bx * s; g.g.position.y = W.floorY(g.g.position.x, g.g.position.z) + (g.dy || 0); };
    const whisper = (t, o = {}) => G.say(t, { whisper: true, ...o });
    G.selfieStart(G.scene, true, facing); phoneUI(true, 'REC · IR', `SIN COBERTURA<br>🔋 ${P.phone | 0}%`); $('skip').classList.remove('hide'); G.post.u.uGlitch.value = 0.7; setTimeout(() => G.post.u.uGlitch.value = 0, 350);
    const ctx = { P, W, at, gh, put, whisper, facing, back, bx, bz, L, ghosts, end: null };
    try { await VL[id](ctx); } catch (e) { console.error(e); }
    AU.hush(); subTok++; $('subs').style.opacity = 0; G.post.u.uGlitch.value = 0; av.fear = 0; av.look = 0; for (const g of ghosts) g.remove(); $('skip').classList.add('hide');
    G.selfieEnd(); G.state = 'play'; G.skip = false; P.phone = Math.max(1, P.phone - 3); ctx.end?.(); G.afterVlog(id); G.lock();
  };
  const scare = (g, P) => { AU.play('sting'); AU.play('screech', { pos: g.g.position }); g.lunge = 1; P.shake = 1; G.post.u.uGlitch.value = 1; };

  // 1 · campamento: una cruza por detrás, se para a escuchar y sigue
  VL.camp = async ({ P, W, at, gh, put, whisper, facing }) => {
    await whisper('Vale, gente. Mirad esto. Un campamento de espeleólogos del 87. Nadie volvió a por sus cosas.');
    const g = gh(7.5, -5.5, facing - Math.PI / 2); const cross = tween(10, t => { const s = -5.5 + 11 * t, stop = t > 0.46 && t < 0.7; put(g, 7.5 - Math.sin(t * Math.PI) * 1.8, s); g.setAnim(stop ? 'idle' : 'walk'); g.tilt = stop ? 0.5 : 0; g.g.rotation.y = stop ? facing : facing - Math.PI / 2; g.look = 0; });
    await whisper('El diario habla de unas criaturas ciegas que cazan por el oído. Blancas. Rápidas.'); if (!G.skip) AU.play('click', { pos: g.g.position });
    await whisper('…Ya. Seguro que es una leyenda local para asustar a los novatos.'); await cross;
    await whisper('Voy a seguir. Tiene que haber otra salida.');
  };

  // 2 · tras el desprendimiento: avanzan cuando habla, se quedan quietas cuando calla
  VL.rock = async ({ P, gh, put, whisper, facing, L }) => {
    const a = gh(11.5, -0.9), b = gh(13, 1.1), c = gh(14, -2.2); b.hunch = 0.9; c.hunch = 0.7; let go = true;
    const upd = (dt, time) => { const mv = go && av.talk > 0; for (const g of [a, b, c]) { const min = g === a ? 1.9 : g === b ? 2.7 : 3.6; if (mv && g.d > min) { put(g, Math.max(min, g.d - dt * 1.05)); g.setAnim('walk'); g.tilt = 0; } else { g.setAnim('idle'); g.tilt = Math.sin(time * 1.7 + g.s * 3) * 0.45; } } }; G.updaters.add(upd);
    await whisper('Un desprendimiento. Por donde he venido ya no se puede volver. Genial. Fantástico.');
    await wait(1100);
    await whisper('A ver, calma. Calma. Tengo agua, tengo luz, tengo batería en el móvil. Solo hay que encontrar otra salida y—');
    if (!G.skip) { AU.play('click', { pos: a.g.position, vol: 1 }); G.post.u.uGlitch.value = 0.5; await wait(1500); G.post.u.uGlitch.value = 0; }
    av.fear = 1; await whisper('…Cada vez que hablo suenan más cerca.');
    if (!G.skip) { AU.play('tension'); await wait(900); AU.play('click', { pos: b.g.position, p: 0.8 }); await wait(2600); }
    await whisper('(apenas un hilo de voz) Me callo. Me callo ya.', { hold: 0 });
    if (!G.skip) { await tween(0.5, t => av.look = t * 0.9); AU.play('breath', { pos: a.g.position, vol: 1 }); await wait(2800); }
    go = false; G.updaters.delete(upd);
    // sin ruido pierden el interés: se dan la vuelta
    if (!G.skip) await tween(3.2, (t, dt) => { for (const g of [a, b, c]) { g.g.rotation.y = facing + Math.PI * Math.min(1, t * 3); g.tilt = 0; if (t > 0.3) { put(g, g.d + dt * 1.3); g.setAnim('walk'); } } });
  };

  // 3 · galería inundada: una emerge del agua a su espalda y vuelve a hundirse
  VL.water = async ({ P, W, gh, put, whisper, facing }) => {
    const g = gh(4.2, 0.7); const [gx, gz] = [g.g.position.x, g.g.position.z], wet = W.inWater(gx, gz); g.dy = wet ? -1.75 : 0; g.hunch = 1.1; put(g, g.d); if (!wet) { g.s = -4.5; put(g, 6.5); }
    await whisper('El guardabosques llegó hasta aquí. Tenía la llave de una casa. ¿Qué casa? Estamos a quince metros bajo tierra.');
    const rise = wet ? tween(6, t => { g.dy = -1.75 + 1.75 * Math.min(1, t * 1.15); g.hunch = 1.1 - 0.7 * t; put(g, g.d); }) : tween(7, t => { put(g, 6.5 - 2.3 * t, -4.5 + 5.3 * t); g.setAnim(t < 0.95 ? 'walk' : 'idle'); g.g.rotation.y = facing - 0.9; });
    if (!G.skip) AU.play('splash', { pos: g.g.position, vol: 0.5 });
    await whisper('Y fijaos en el agua. Está quieta. Negra. No se ve el fondo. Cualquier cosa podría estar ahí metida y—');
    await rise; g.setAnim('idle'); if (!G.skip) { AU.play('drip', { pos: g.g.position, vol: 1 }); g.tilt = 0.55; await wait(700); AU.play('click', { pos: g.g.position, vol: 1 }); G.post.u.uGlitch.value = 0.5; av.fear = 1; await wait(1300); G.post.u.uGlitch.value = 0; }
    await whisper('…¿Eso ha sido una gota?');
    if (!G.skip) { await tween(0.6, t => av.look = t); if (wet) await tween(1.4, t => { g.dy = -1.75 * t; put(g, g.d); }); else await tween(1.4, t => { put(g, g.d + t * 3); }); g.g.visible = false; AU.play('splash', { pos: g.g.position, vol: 0.35 }); await wait(500); await tween(0.4, t => av.look = 1 - t); }
    await whisper('Nada. No hay nada. Estoy hablando solo. Sigo.');
  };

  // 4 · el nido: lo que parecía una roca levanta la cabeza
  VL.nest = async ({ P, gh, put, whisper, facing }) => {
    const g = gh(2.7, 0.75); g.hunch = 1.1; g.squat = g.sq = 1; g.g.rotation.y = facing + 0.5; const far = gh(8, -2.5); far.hunch = 1.1; far.squat = far.sq = 1;
    await whisper('(muy bajito) No os lo vais a creer. Están dormidos. Hay… cuatro, cinco. Acurrucados entre huesos, como perros.');
    const rise = tween(6.5, t => { g.hunch = 1.1 - 0.75 * t; g.squat = 1 - t; g.g.rotation.y = facing + 0.5 * (1 - t); g.tilt = Math.sin(t * 7) * 0.35; });
    await whisper('La piel es blanca, casi transparente. Y la cara… no tienen ojos. No les hacen falta.');
    await rise; if (!G.skip) { AU.play('sniff', { pos: g.g.position, vol: 1 }); av.fear = 1; await wait(900); }
    const reach = tween(3.2, t => { g.reach = t * 1.15; put(g, 2.7 - t * 1.25); });
    await whisper('Voy a pasar sin respirar. Si alguno se despierta, este vídeo va a ser muy cor—', { hold: 0 }); await reach;
    if (!G.skip) { AU.hush(); AU.play('click', { pos: g.g.position, vol: 1, p: 1.3 }); G.post.u.uGlitch.value = 0.8; await wait(2400); G.post.u.uGlitch.value = 0; await tween(2.2, t => { g.reach = 1.15 * (1 - t); g.hunch = 0.35 + 0.75 * t; g.squat = t; }); }
  };

  // 5 · salón de la casa: entra por la puerta, se acerca y se abalanza
  VL.house = async (c) => {
    const { P, gh, put, whisper, facing, bx, bz } = c;
    await whisper('Una casa. Hay una CASA aquí abajo. Con su sofá, su tele y sus fotos de familia.');
    const g = gh(5, 0.5); g.hunch = 0.3; const d0 = g.d; if (!G.skip) AU.play('door', { pos: g.g.position, vol: 0.6 });
    const creep = tween(9, t => { put(g, d0 + (0.8 - d0) * t, 0.5 - 0.25 * t); g.setAnim(t < 0.97 ? 'walk' : 'idle'); g.tilt = Math.sin(t * 12) * 0.3; });
    await whisper('Esto ya no tiene ninguna gracia. Alguien vivía aquí. Alguien cuidaba de… de lo que sea que hay fuera.'); av.fear = 1;
    await whisper('Si salgo de esta, os juro que—', { hold: 0 }); await creep; AU.hush();
    if (G.skip) return; scare(g, P); await wait(650); const gp = g.g.position.clone();
    c.end = () => { let ex = P.pos.x + bx * 2.1, ez = P.pos.z + bz * 2.1; if (G.world.blocked(ex, ez)) { ex = P.pos.x + bx * 1.5; ez = P.pos.z + bz * 1.5; } const e = G.enemies.spawn('e_house_' + Date.now(), ex, ez, { rot: facing }); e.state = 'listen'; e.t = 8; e.noTouch = 4; P.yaw = c.back + Math.PI; P.pitch = 0; G.onHeard(); G.toast('NO TE MUEVAS. NO HAGAS RUIDO.'); };
  };

  // 6 · laboratorio: el espécimen de la celda se pega a los barrotes
  VL.lab = async ({ P, W, gh, put, whisper, facing }) => {
    const sp = G.enemies.list.find(e => e.id === 'specimen' && e.state === 'sleep'); let g = null, restore = null; const reds = W.sources.filter(s => s.on && s.color.r > 0.9 && s.color.g < 0.2); reds.forEach(s => s.on = false);
    await whisper('Lo tengo todo. Los informes, las fotos, las fechas. Todo grabado.');
    if (sp) { const r0 = sp.C.g.rotation.y, tr = Math.atan2(P.pos.x - sp.pos.x, P.pos.z - sp.pos.z); tween(5, t => { sp.C.hunch = 1.1 - 0.7 * t; sp.C.squat = 1 - t; sp.C.g.rotation.y = r0 + (tr - r0) * t; sp.C.tilt = Math.sin(t * 8) * 0.4; sp.C.reach = Math.max(0, t - 0.5) * 2.2; }).then(() => { }); if (!G.skip) AU.play('click', { pos: sp.pos });
      restore = () => { sp.C.hunch = 1.1; sp.C.squat = 1; sp.C.g.rotation.y = r0; sp.C.tilt = 0; sp.C.reach = 0; }; }
    else { g = gh(6, -3, facing); tween(6, t => { put(g, 6 - 3.2 * t, -3 + 2.6 * t); g.setAnim(t < 0.96 ? 'walk' : 'idle'); }); }
    await whisper('Y eso de ahí detrás… eso de la celda sigue vivo. Lleva años ahí. Me está escuchando ahora mismo.');
    if (!G.skip) { AU.play('bang', { pos: (sp ? sp.pos : g.g.position) }); P.shake = 0.6; G.post.u.uGlitch.value = 0.8; av.fear = 1; await wait(500); G.post.u.uGlitch.value = 0; }
    await whisper('Me voy. Me voy ya.'); if (sp && sp.state === 'sleep') restore(); reds.forEach(s => s.on = true);
  };

  // 7 · montacargas: despedida, y el túnel se llena de ojos
  VL.mine = async ({ P, gh, put, whisper, facing }) => {
    await whisper('Si este vídeo llega arriba, es que lo he conseguido. Y si no… que alguien se lo enseñe a mi madre. Sin los tacos.');
    const pack = []; for (let i = 0; i < 6; i++) { const g = gh(10.5 + (i % 3) * 1.6, (i - 2.5) * 1.15); g.hunch = 0.4 + (i % 3) * 0.3; g.d0 = g.d; pack.push(g); }
    const come = tween(12, t => { for (const g of pack) { const stop = t > 0.98; put(g, g.d0 - (g.d0 - 3.4 - (g.d0 - 10.5) * 0.9) * t); g.setAnim(stop ? 'idle' : 'walk'); } });
    await whisper('Me llamo Daniel Ortega. Esto es Hollow Creek. Todo lo que habéis visto es real: la casa, las notas, ellos.');
    if (!G.skip) AU.play('farclick', { pos: pack[0].g.position, vol: 1 });
    await whisper('Y están muy cerca, ¿verdad? Lo noto en vuestros comentarios. Ah, no. Que no hay cobertura.'); av.fear = 1;
    await come; if (!G.skip) { for (const g of pack) g.tilt = 0.5; AU.play('click', { pos: pack[2].g.position, vol: 1 }); await wait(500); AU.play('click', { pos: pack[4].g.position, vol: 1, p: 0.8 }); AU.play('tension'); await tween(0.5, t => av.look = t); await wait(1600); }
    await whisper('(sin voz) …Están todos.', { hold: 0 });
    if (!G.skip) { scare(pack[1], P); await wait(500); }
  };

  // selfie libre [V]: a veces hay alguien en el fondo
  VL.free = async ({ P, gh, put, whisper, facing }) => {
    const lines = ['Sigo vivo. De momento. No sé qué hora es ahí arriba.', 'Batería baja, moral más baja todavía. Seguimos.', 'Si veis esto, no bajéis a buscarme. En serio.', 'Creo que voy en la dirección buena. Creo.', 'Cada ruido que hago me parece un grito.'];
    const g = Math.random() < 0.6 ? gh(6 + Math.random() * 3, (Math.random() - 0.5) * 5) : null; if (g) { g.hunch = 0.8; g.tilt = 0.4; }
    await whisper(lines[Math.random() * lines.length | 0]);
    if (g && !G.skip) { AU.play('click', { pos: g.g.position, vol: 0.9 }); await tween(1.6, t => { put(g, g.d - t * 1.2); g.setAnim('walk'); }); g.setAnim('idle'); await wait(700); }
  };

  // ================= FINALES =================
  G.ending = async (kind) => {
    if (G.state === 'ending') return; G.state = 'ending'; document.exitPointerLock?.(); AU.hush(); G.player.frozen = true; await fade(1, kind === 'muerte' ? 2.5 : 1.5); AU.stopAmbience(); AU.hbRate = 0;
    const [title, text] = endingText(kind, G.variant, { vlogs: G.vlogs }); const key = kind === 'publicar' ? 'publicar_' + G.variant : kind; let seen = []; try { seen = JSON.parse(localStorage.getItem('edlt_endings') || '[]'); } catch (e) { } if (!seen.includes(key)) seen.push(key); localStorage.setItem('edlt_endings', JSON.stringify(seen));
    $('game').classList.add('hide'); $('etitle').textContent = title; $('etext').textContent = text; $('ecount').textContent = `FINALES DESCUBIERTOS: ${seen.length} DE 6`; $('breload').classList.toggle('hide', !(kind === 'muerte' && localStorage.getItem('edlt_save'))); $('ending').classList.remove('hide'); AU.play('tension');
  };
  G.die = async () => { AU.play('sting'); AU.play('screech'); await wait(600); G.ending('muerte'); };
  G.choice = (text, opts) => { G.state = 'choice'; document.exitPointerLock?.(); $('chtext').textContent = text; $('chbtns').innerHTML = ''; for (const o of opts) { const b = document.createElement('button'); b.className = 'btn'; b.textContent = o.label; b.onclick = () => { $('choice').classList.add('hide'); G.state = 'play'; o.fn ? o.fn() : G.lock(); }; $('chbtns').appendChild(b); } $('choice').classList.remove('hide'); };
  G.escape = async (kind) => {
    G.state = 'cut'; G.player.frozen = true; AU.play('elevator'); G.player.shake = 0.3; await G.say(kind === 'sellar' ? 'Mecha encendida. Sube, sube, sube…' : 'Vamos. Vamos, vamos, arriba…', { whisper: true }); await fade(1, 3);
    if (kind === 'sellar') { await wait(1200); AU.play('boom'); await wait(2500); } else await wait(1500);
    if (kind === 'publicar' && G.variant === 'floracion' && G.player.bites >= 3) kind = 'infectado'; G.state = 'play'; G.ending(kind);
  };
}
