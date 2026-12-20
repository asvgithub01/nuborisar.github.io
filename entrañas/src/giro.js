import { patrol } from './foley.js';
import * as THREE from 'three';
import { makeCreature } from './quad.js';
import { sheriffBody, hasSheriff, hasActor, sheriffActor } from './sheriff.js';
import { addPickup, N, rock } from './world.js';
import { wait, mulberry } from './util.js';

// El giro: muerto el de la celda, el móvil pilla cobertura en la casa y Dani escribe a emergencias. Le citan «donde cayó».
// Allí le siguen los Primeros y otros infectados, que trepan junto al agujero; llega el sheriff Blackwood a rematarlo y son ellos los que lo cazan a él.
const MSG = 'Me caí en una cueva y no puedo salir, en las coordenadas 38.3306, -80.0211, ladera norte de Hollow Creek. Vengan rápido. Hay criaturas caníbales aquí dentro.';
const REPLY = 'No se preocupe. Vuelva a donde cayó y allí nos vemos.';

export function setupTwist(G) {
  const $ = (id) => document.getElementById(id), AU = G.audio, W = G.world, P = G.player, E = G.enemies, scene = G.scene, H = W.hole;
  const T = { get locked() { return this.stage === 'run' || this.stage === 'sheriff' || this.stage === 'leave'; }, stage: 'idle', pack: [], loot: false, t: 0 }; G.twist = T;
  const tween = (dur, fn) => new Promise(res => { let t = 0; const u = (dt) => { t += dt / dur; fn(Math.min(1, t), dt); if (t >= 1 || T.fail) { G.updaters.delete(u); res(); } }; G.updaters.add(u); });
  const sleep = (s) => tween(s, () => { }), pause = (ms) => G.skip ? Promise.resolve() : wait(ms);
  const until = (fn, max = 40) => new Promise(res => { let t = 0; const u = (dt) => { t += dt; if (fn() || t > max || T.fail) { G.updaters.delete(u); res(); } }; G.updaters.add(u); });
  /* escena del sheriff: por defecto el jugador sigue libre (mira y se mueve; si hace ruido cerca, le oyen). Con edlt_shcine = 1 (botón «SHERIFF: CÁMARA» del modo prueba)
     vuelve la cámara guiada: Dani clavado, la vista se acerca al sheriff y le sigue en la caída */
  T.cineOn = () => localStorage.getItem('edlt_shcine') === '1';
  const zoom = (f, d) => { if (!T.guiada) return Promise.resolve(); const cam = G.camera, f0 = cam.fov; return tween(d, (t) => { cam.fov = f0 + (f - f0) * sm(t); cam.updateProjectionMatrix(); }); };   /* acerca la vista en la escena */
  const aim = (x, y, z, d) => { if (!T.guiada) return Promise.resolve(); const dx = x - P.pos.x, dz = z - P.pos.z, ty = Math.atan2(-dx, -dz), tp = Math.max(-1.3, Math.min(1.35, Math.atan2(y - G.camera.position.y, Math.hypot(dx, dz)))), y0 = P.yaw, p0 = P.pitch; let dy = ty - y0; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; return tween(d, (t) => { P.yaw = y0 + dy * sm(t); P.pitch = p0 + (tp - p0) * sm(t); }); };
  const sm = (t) => t * t * (3 - 2 * t), whisper = (t) => G.say(t, { whisper: true }), sheriffSay = (t) => G.say(t, { who: 'SHERIFF', pitch: 0.55, rate: 0.95 });
  /* luces del coche patrulla y linterna del sheriff. No se añade ninguna luz a la escena: añadir o quitar una obliga a recompilar todos los materiales (un parón de segundos)
     y cada luz de más encarece todos los fotogramas. El rojo y el azul nunca lucen a la vez, así que los hace la luz de las explosiones (G.fxLight);
     la linterna es el foco de luna del agujero, que mientras está encendida cambia de color y apunta a donde ella */
  const hy = H.y1, fx = G.fxLight, moon = H.moon, moon0 = { color: moon.color.clone(), distance: moon.distance, penumbra: moon.penumbra, decay: moon.decay, pos: moon.position.clone(), tgt: moon.target.position.clone() }; let beamOn = false;
  const beam = { target: moon.target, set angle(v) { if (beamOn) moon.angle = v; },
    set intensity(v) { if (v > 0) { if (!beamOn) { beamOn = true; moon.color.set(0xfff0d0); moon.distance = 40; moon.penumbra = 0.6; moon.decay = 1.1; moon.angle = 0.32; moon.position.set(H.x + 0.3, hy - 0.4, H.z); moon.target.position.set(H.x, H.y0, H.z); } moon.intensity = v; }
      else if (beamOn) { beamOn = false; moon.color.copy(moon0.color); moon.distance = moon0.distance; moon.penumbra = moon0.penumbra; moon.decay = moon0.decay; moon.position.copy(moon0.pos); moon.target.position.copy(moon0.tgt); H.set(H.big); } } };
  W.clearTites(H.x, H.z, 5);   /* nada colgando junto al agujero: tiene que verse quién se asoma */
  /* dónde cae el sheriff: al lado del montón de piedras del centro, dentro del haz de luz */
  const BP = (() => { for (const a of [1.57, 0.8, 2.4, -1.57, 0, 3.14]) { const x = H.x + Math.cos(a) * 2.9, z = H.z + Math.sin(a) * 2.9; if (W.navOk(x, z) && !W.blocked(x, z)) return { x, z }; } return { x: H.x + 0.25, z: H.z + 0.2 }; })();
  T.BP = BP; let cops = false;
  const red = new THREE.Color(0xff4430), blue = new THREE.Color(0x447aff), white = new THREE.Color(0xffd9a8);
  G.updaters.add((dt, time) => {
    if (G.entering || (!cops && !G.fxBusy)) return; // la caída usa este mismo foco
    G.fxBusy = cops;
    if (!cops) { fx.intensity = 0; fx.color.setHex(0xffb060); return; }
    // Dos destellos por lado con un intervalo de luz cálida entre barridos.
    const ph = time * 0.96 % 1, side = ph < 0.5 ? -1 : 1, u = ph * 2 % 1;
    const pulse = Math.exp(-((u - 0.21) ** 2) * 90) + 0.74 * Math.exp(-((u - 0.54) ** 2) * 105);
    fx.color.copy(white).lerp(side < 0 ? red : blue, Math.min(1, pulse * 1.16));
    fx.position.set(H.x + 1.48 * Math.sin(ph * Math.PI * 2), hy - 0.86, H.z - 0.8);
    fx.intensity = (T.sh ? 6 : 8) + 14 * pulse;
  });
  const removeActor = () => {
    if (T.live) G.updaters.delete(T.live);
    T.sh?.removeFromParent(); T.release?.(); T.live = T.sh = T.release = null;
  };

  // ================= 1 · el mensaje =================
  const bars = (n) => { $('smsbars').innerHTML = n ? '<span class="bars">' + [1, 2, 3, 4].map(i => `<i class="${i <= n ? 'on' : ''}" style="height:${3 + i * 3}px"></i>`).join('') + '</span>4G 🔋' : 'Sin servicio 🔋'; };
  const bubble = (cls, text, mark) => { const d = document.createElement('div'); d.className = 'bb ' + cls; d.innerHTML = `${text}<small>23:4${cls === 'in' ? 9 : 8}<b>${mark}</b></small>`; $('smsmsgs').appendChild(d); return d; };
  const mark = (d, m, c) => { const b = d.querySelector('small b'); b.textContent = m; b.className = c; };
  T.sms = async () => {
    if (T.busy) return; T.busy = true; const prev = G.objective, el = $('sms'); G.state = 'cut'; G.cine = true; G.skip = false; P.frozen = true; P.nv = false; $('skip').classList.remove('hide');
    el.innerHTML = '<div class="ph" id="smsph"><div class="notch"></div><div class="st"><span>23:47</span><span id="smsbars"></span></div><div class="hd"><i>‹</i><span class="av">🚨</span><div><b>411 Emergencias</b><small id="smsstat">Condado de Pocahontas</small></div></div><div class="msgs" id="smsmsgs"></div><div class="inp"><span id="smsinp"></span><b>➤</b></div></div>';
    const ph = $('smsph'), mv = (x, y, r) => { ph.style.transform = `translate(${x}vw,${y}vh) rotate(${r}deg)`; }; let sig = 0; bars(0); el.style.opacity = 0; el.classList.remove('hide'); requestAnimationFrame(() => { el.style.opacity = 1; }); AU.play('beep');
    const flick = setInterval(() => { if (sig === 0) bars(Math.random() < 0.3 ? 1 : 0); else if (sig === 1) bars(Math.random() < 0.55 ? 1 : Math.random() < 0.5 ? 2 : 0); }, 420);
    await G.say('Espera… ¿una rayita? ¡Aquí hay una rayita de cobertura!', { whisper: true });
    mv(-15, -5, -8); await G.say('No, no, no, no te vayas. Más alto… hacia la ventana…', { whisper: true });
    sig = 1; mv(12, -8, 7); await pause(1300);
    mv(3, -5, 2); await G.say('Ahí. Ahí, quieto, diooos, por favor. Emergencias. Escribe, Dani, escribe.', { whisper: true });
    sig = 2; bars(2);
    for (let i = 1; i <= MSG.length && !G.skip; i++) { $('smsinp').textContent = MSG.slice(0, i); if (i % 3 === 0) AU.play('ui', { vol: 0.2 }); await wait(36); }
    $('smsinp').textContent = ''; const out = bubble('out', MSG, '🕓'); AU.play('zip', { vol: 0.3 }); await pause(1000); mark(out, '✓', '');
    await G.say('Enviado. Venga, venga, venga… llega, por favor.', { whisper: true });
    bars(1); await pause(1500); bars(2); mark(out, '✓✓', ''); AU.play('ui');
    await G.say('¡Entregado! ¡Fruta madre! Ahora léelo.', { whisper: true });
    await pause(1300); mark(out, '✓✓', 'blue'); AU.play('ui');
    await G.say('¡Sí! ¡Azul! ¡Lo han leído! ¡Lo han leído!', { whisper: true });
    $('smsstat').textContent = 'escribiendo…'; await pause(2800); $('smsstat').textContent = 'en línea'; bubble('in', REPLY, ''); AU.play('beep'); await pause(2600);
    // leída la respuesta, vuelve la vista normal
    clearInterval(flick); el.style.opacity = 0; await wait(480); el.classList.add('hide'); $('skip').classList.add('hide'); G.skip = false; G.cine = false; P.frozen = false; G.state = 'play';
    G.flags.sms = true; G.flags.smsObj = prev; G.setObjective('Vuelve al campamento, donde caíste: allí te recogen'); T.busy = false; G.lock();
    G.say('«Allí nos vemos.» Por fin. ¡Vienen a por mí! No puedo creerlo.', { whisper: true });
  };

  // ================= 2 · la emboscada y el sheriff =================
  const mk = (old, x, z) => { const C = makeCreature(old); C.g.rotation.order = 'YXZ'; C.g.position.set(x, W.floorY(x, z), z); C.up = C.u = 0; C.hunch = 0.5; scene.add(C.g); const m = { C, old, path: null, pi: 0, lim: 0, sp: 0, hold: 0, air: false }; T.pack.push(m); return m; };
  const free = (x, z) => { for (let r = 0; r < 6; r += 0.6) for (let a = 0; a < 6.28; a += 0.7) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (W.navOk(px, pz)) return [px, pz]; } return [x, z]; };
  const send = (m, x, z, sp, cut = 0) => { const g = m.C.g.position; m.path = W.findPath(g.x, g.z, x, z) || [{ x, z }]; m.pi = 0; m.lim = Math.max(0, m.path.length - cut); m.sp = sp; };
  const arrived = (m) => !m.path || m.pi >= m.lim;
  // mueve la manada por sus rutas y vigila si Dani se delata: ruido cerca o que se le echen encima
  G.updaters.add((dt, time) => {
    if (!T.pack.length) return; let near = 99;
    for (const m of T.pack) { const g = m.C.g; near = Math.min(near, Math.hypot(P.pos.x - g.position.x, P.pos.z - g.position.z));
      if (!m.air && m.path && m.pi < m.lim && (m.hold -= dt) <= 0) { const p = m.path[m.pi], dx = p.x - g.position.x, dz = p.z - g.position.z, d = Math.hypot(dx, dz); if (d < 0.45) m.pi++; else { const st = Math.min(d, m.sp * dt); g.position.x += dx / d * st; g.position.z += dz / d * st; g.position.y = W.floorY(g.position.x, g.position.z); let dy = Math.atan2(dx, dz) - g.rotation.y; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; g.rotation.y += dy * Math.min(1, dt * 9); if (m.sp > 4 && (m.st = (m.st || 0) - dt) <= 0) { m.st = 0.22; AU.play('cstep', { pos: g.position, old: m.old, vol: 0.9 }); } } }
      m.C.tick(dt, time); }
    if (T.gone) { const d = P.dir(); for (const m of [...T.pack]) { const g = m.C.g.position, dx = g.x - P.pos.x, dz = g.z - P.pos.z, l = Math.hypot(dx, dz) || 1; if (l > 9 && ((dx * d.x + dz * d.z) / l < 0.45 || l > 26 || arrived(m))) { scene.remove(m.C.g); T.pack.splice(T.pack.indexOf(m), 1); } } if (!T.pack.length) done(); return; }
    if (T.stage === 'sheriff' && !P.alive && !T.fail) fail();   /* muere en plena escena (jugador libre): se recoge todo */
    if (T.sh) for (const m of T.pack) {
      if (!m.air || m.C.fixSpeed !== 0) continue;
      const g = m.C.g, d = Math.atan2(T.sh.position.x - g.position.x, T.sh.position.z - g.position.z) - g.rotation.y;
      g.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 4);
      m.C.tilt = 0.12 * Math.sin(time * 1.75 + g.position.x);
    }
    if (T.watch && !P.frozen && P.alive && ((P.noise >= 14 && near < 10) || near < 1.2)) fail();   /* solo te delata correr cerca o que te pisen */
  });
  const lightsOff = () => { cops = false; beam.intensity = 0; if (G.fxBusy) { G.fxBusy = false; fx.intensity = 0; fx.color.setHex(0xffb060); } T.stopSiren?.(); T.stopSiren = null; };
  // se delata: todo lo que quede de la manada se le echa encima de verdad
  function fail() {
    if (T.fail) return; T.fail = true; T.watch = false; G.toast('TE HAN OÍDO'); AU.play('sting');
    for (const m of T.pack) { const g = m.C.g.position, [x, z] = free(g.x, g.z); scene.remove(m.C.g); const e = E.spawn('amb' + (T.n = (T.n || 0) + 1), x, z, { old: m.old, mode: 'still' }); E.hunt(e, P.pos); }
    T.pack.length = 0; lightsOff(); removeActor(); G.camera.fov = 72; G.camera.updateProjectionMatrix(); if (G.cine) { G.cine = false; G.skip = false; $('skip').classList.add('hide'); } P.frozen = false; G.state = 'play';
    if (G.flags.sheriff) done(); else T.stage = 'fail';
  }
  // el cuerpo del sheriff en el suelo, bajo el agujero, con lo que llevaba
  function body() { if (T.body || !hasSheriff()) return; const b = T.body = sheriffBody(), x = BP.x + BODY.dx, z = BP.z + BODY.dz; b.rotation.y = BODY.yaw; b.position.set(x, W.floorY(x, z) + 0.02, z); scene.add(b); b.updateMatrixWorld(true); b.userData.arma.visible = !G.taken.has('p_sh_pistola'); if (G.gore) G.gore.pool({ x: BP.x + POOL.dx, z: BP.z + POOL.dz }, 1.9);   /* el charco va con el cuerpo: también al cargar partida */ }
  // dónde queda: boca arriba, con la cabeza en el hueco entre la roca grande y la de su derecha (a 30 cm de ambas, sin tocarlas) y el charco de sangre bajo el pecho
  const BODY = { dx: 0.3, dz: -0.32, yaw: 0.25 }, POOL = { dx: 0.2, dz: -0.54 };

  // ================= el derrumbe =================
  // No se hunde ningún paso: se viene abajo más techo en el agujero por el que cayó Dani. Queda más grande y con más rocas debajo.
  // Las piezas están apoyadas en y=0 antes de girar. Calcular el contacto
  // tras la rotación, no dejar la piedra levitando sobre su centro.
  function settleRock(r, size) {
    r.updateMatrix();
    const p = r.geometry.attributes.position, m = r.matrix.elements;
    let low = Infinity;
    for (let i = 0; i < p.count; i++) low = Math.min(low, p.getX(i) * m[1] + p.getY(i) * m[5] + p.getZ(i) * m[9]);
    r.position.y = W.floorY(r.position.x, r.position.z) - low - size * 0.13;
  }
  function rubble() {
    if (H.extra) return;
    const R = mulberry(4411), g = new THREE.Group();
    for (let i = 0; i < 18; i++) {
      const a = R() * 6.28, d = 1.7 + R() * 2.3, x = H.x + Math.cos(a) * d, z = H.z + Math.sin(a) * d, size = 0.14 + R() * 0.3;
      if (Math.hypot(x - BP.x - BODY.dx, z - BP.z - BODY.dz) < 1.3) continue;
      const r = rock(W, size, true); r.position.set(x, 0, z); r.rotation.set(R() * 6, R() * 6, R() * 6);
      settleRock(r, size); g.add(r);
    }
    scene.add(g); H.extra = g;
  }
  T.collapse = (seen) => { if (seen) G.flags.hoyoVisto = true; if (H.big) return; rubble(); H.set(true); G.flags.hoyo = true; };   /* seen: ya no hace falta que Dani lo comente al volver */
  let dustTex = null;
  const dust = (p) => { if (!dustTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); dustTex = new THREE.CanvasTexture(c); }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, color: 0x4a4540, transparent: true, opacity: 0.3, depthWrite: false })); s.position.copy(p); s.position.y += 0.15; scene.add(s); let t = 0; const up = (dt) => { t += dt / 2.4; s.scale.setScalar(0.3 + t * 1.7); s.position.y += dt * 0.22; s.material.opacity = 0.3 * (1 - t); if (t >= 1) { scene.remove(s); s.material.dispose(); G.updaters.delete(up); } }; G.updaters.add(up); };
  // cuando Dani vuelve y lo ve: todavía caen piedras del borde
  function aftershock() { rubble(); AU.play('rockfall', { pos: { x: H.x, y: H.y0, z: H.z }, vol: 0.6 }); P.shake = Math.max(P.shake, 0.2); const list = [];
    for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28, d = H.r * (0.7 + Math.random() * 0.4), s = 0.12 + Math.random() * 0.24, r = rock(W, s, true), x = H.x + Math.cos(a) * d, z = H.z + Math.sin(a) * d; r.position.set(x, H.y1 - 0.4, z); r.visible = false; H.extra.add(r); list.push({ r, size: s, t: -i * 0.3 - Math.random() * 0.25, vy: 0, fy: W.floorY(x, z) + s * 0.2, sx: Math.random() * 6 - 3, sz: Math.random() * 6 - 3 }); }
    const up = (dt) => { let live = 0; for (const o of list) { if (o.done) continue; live++; o.t += dt; if (o.t < 0) continue; o.r.visible = true; o.vy += 9.8 * dt; o.r.position.y -= o.vy * dt; o.r.rotation.x += o.sx * dt; o.r.rotation.z += o.sz * dt; if (o.r.position.y <= o.fy) { settleRock(o.r, o.size); o.done = true; AU.play('thud', { pos: o.r.position, vol: 0.5 }); dust(o.r.position); } } if (!live) G.updaters.delete(up); }; G.updaters.add(up); }
  T.aftershock = aftershock;
  function done() {
    if (T.loot) return; T.loot = true; T.gone = false; T.watch = false; T.stage = 'idle'; body(); const x = BP.x, z = BP.z, put = (id, item, n, dx, dz) => { if (!G.taken.has(id)) addPickup(W, id, item, n, x + dx, z + dz, { rot: dx * 3 }); };
    /* el revólver es el que tiene en la mano: se recoge ahí mismo (el objeto suelto no se dibuja, solo su brillo) */
    if (!G.flags.noArms) { const a = T.body && T.body.userData.arma, c = a ? a.geometry.boundingSphere.center.clone().applyMatrix4(T.body.matrixWorld) : null; if (!G.taken.has('p_sh_pistola')) { const it = addPickup(W, 'p_sh_pistola', 'pistola', 1, c ? c.x : x + 0.75, c ? c.z : z + 0.2, { rot: 0 }); if (c && it.obj) it.obj.traverse((o) => { if (o.isMesh) o.visible = false; }); } put('p_sh_balas', 'balas', 6, 0.85, -0.2); } put('p_sh_linterna', 'linterna', 1, -0.25, 0.4);   /* a los lados del cuerpo, no debajo */
    G.setObjective(G.flags.smsObj || 'Encuentra una salida'); G.flags.smsObj = null;
    // ya a solas: un respiro, la idea de que le han salvado los monstruos y el vídeo para contarlo
    if (!G.flags.shAfter && !T.fail) { G.flags.shAfter = true; G.say('Fuah, se han ido. …Sigo vivo. Joder, sigo vivo.', { whisper: true }); G.say('Me han salvado la vida. Los monstruos me han salvado la vida.', { whisper: true }); G.say('Voy a salir de aquí. Ahora sí que voy a salir.', { whisper: true }); G.queueVlog('sheriff', 16);   /* que le dé tiempo a decir las tres frases antes de sacar el móvil */ }
  }
  T.ambush = async () => {
    if (T.stage !== 'idle' && T.stage !== 'fail') return; T.stage = 'run'; G.buildEnd(); P.swing = 0; T.fail = false; T.gone = false; T.loot = false; T.collapse(true);
    // llegan por donde ha venido Dani: gritos a su espalda y unos segundos para esconderse
    const src = N.C; [[true, 0], [false, 1], [false, 2]].forEach(([old, i]) => { const [x, z] = free(src.x + (i % 2) * 1.6 - 0.8, src.z + (i - 1) * 1.1); mk(old, x, z).C.g.visible = false; });
    AU.play('screech', { pos: T.pack[0].C.g.position, old: true, vol: 1.2 }); G.onHeard(); P.shake = 0.3;
    // Usar el reloj de juego: los gritos se pausan también y no sobreviven a la manada.
    sleep(0.7).then(() => { if (T.pack[2]) AU.play('screech', { pos: T.pack[2].C.g.position, vol: 1 }); });
    sleep(1.6).then(() => { if (T.pack[1]) AU.play('screech', { pos: T.pack[1].C.g.position, old: false, vol: 1.1 }); });
    G.toast('VIENEN POR DETRÁS. ESCÓNDETE, AGÁCHATE Y NO HAGAS RUIDO.'); G.setObjective('Escóndete y no hagas ruido'); G.say('¡Ostris, vienen un montón! Hay que esconderse rápido.', { whisper: true });
    await sleep(6); if (T.fail) return; T.watch = true;
    // carrera hasta la entrada de la sala, donde se paran a escuchar
    T.pack.forEach((m, i) => { m.C.g.visible = true; m.hold = i * 0.45; send(m, H.x + 2.5, H.z + (i - 1) * 0.9, 6.2, 14 + i * 2); });
    await until(() => T.pack.every(arrived), 25); if (T.fail) return;
    for (const m of T.pack) { m.C.up = 1; m.C.iv = 0; AU.play('alert', { pos: m.C.g.position, old: m.old, p: 0.9 + Math.random() * 0.2 }); }
    { const lk = (dt, time) => { T.pack.forEach((m, i) => { m.C.tilt = Math.sin(time * 2.1 + i) * 0.4; m.C.look = Math.sin(time * 1.3 + i * 2) * 0.7; }); }; G.updaters.add(lk); await sleep(1.6); if (!T.fail) AU.play('click', { pos: T.pack[0].C.g.position, old: true }); await sleep(2.2); G.updaters.delete(lk); } if (T.fail) return;
    // pasan de largo, van a la pared y trepan hasta el techo, junto al agujero
    let wa = 0, wd = 1e9; for (let a = 0; a < 6.28; a += 0.26) { let d = 2; for (; d < 14; d += 0.3) if (!W.navOk(H.x + Math.cos(a) * d, H.z + Math.sin(a) * d)) break; const pd = Math.hypot(P.pos.x - (H.x + Math.cos(a) * d), P.pos.z - (H.z + Math.sin(a) * d)); if (d >= 4.65 && d < wd && pd > 4.5) { wd = d; wa = a; } }
    if (wd > 1e8) wd = 6; const wx = H.x + Math.cos(wa) * (wd - 0.5), wz = H.z + Math.sin(wa) * (wd - 0.5);
    T.pack.forEach((m, i) => { m.C.up = 0; m.C.tilt = m.C.look = 0; m.hold = i * 0.7; const [x, z] = free(wx - Math.sin(wa) * (i - 1) * 0.86, wz + Math.cos(wa) * (i - 1) * 0.86); send(m, x, z, 2.7); });
    await until(() => T.pack.every(arrived), 30); if (T.fail) return;
    await Promise.all(T.pack.map(async (m, i) => { const g = m.C.g; await sleep(i * 0.55); if (T.fail) return; m.air = true; m.C.fixSpeed = 1.6; const x0 = g.position.x, z0 = g.position.z, y0 = g.position.y, y1 = W.ceilY(x0, z0) - 0.25, ry = Math.atan2(Math.cos(wa), Math.sin(wa)); AU.play('click', { pos: g.position, old: m.old, p: 0.8 });
      await tween(Math.max(1.2, (y1 - y0) / 2.6), (t) => { g.rotation.y = ry; g.rotation.x = -Math.PI / 2 * Math.min(1, t * 6); g.position.y = y0 + (y1 - y0) * t; }); if (T.fail) return;
      // Repartidos alrededor de la grieta, no en un racimo. En YXZ el giro
      // de techo invierte el eje vertical, pero no el frente local (+Z).
      const axis = Math.atan2(H.z - P.pos.z, H.x - P.pos.x);
      const an = axis + [-0.79, 0.86, 1.88][i], r = H.rim(an) + (i < 2 ? 0.88 : 1.31);
      const start = g.quaternion.clone(), end = new THREE.Quaternion();
      // Rodear el hueco por roca firme. Una cuerda recta entre puntos del
      // brocal pasaría por el cielo aunque ambos extremos fueran válidos.
      const a0 = Math.atan2(z0-H.z,x0-H.x), r0 = Math.hypot(x0-H.x,z0-H.z);
      const arc = Math.atan2(Math.sin(an-a0),Math.cos(an-a0));
      const path = t => {
        const a = a0 + arc * t;
        const radius = Math.max(H.rim(a) + 0.79, r0 + (r-r0)*t);
        return [H.x + Math.cos(a)*radius, H.z + Math.sin(a)*radius];
      };
      const rot = new THREE.Euler(0,0,Math.PI,'YXZ');
      await tween(Math.max(1.5, Math.hypot(arc*(r0+r)/2,r-r0)/2.45), t => {
        const k = sm(t), [x,z] = path(k), [px,pz] = path(k+0.006);
        g.position.set(x,W.ceilY(x,z)-0.1,z);
        const dir = Math.atan2(px-x,pz-z), delta = Math.atan2(H.x-x,H.z-z)-dir;
        rot.y = dir + Math.atan2(Math.sin(delta),Math.cos(delta))*sm(Math.max(0,(t-.74)/.26));
        g.quaternion.slerpQuaternions(start,end.setFromEuler(rot),sm(Math.min(1,t*5)));
      });
      m.C.fixSpeed = 0; m.C.hunch = 0.92;
    }));
    if (T.fail) return; await sleep(1.5); if (T.fail) return;
    // la sirena, las luces y el sheriff. Dani se queda clavado mirando al agujero
    const run = T.run = (T.run || 0) + 1, dead = () => T.fail || T.run !== run;   /* con el jugador libre la escena puede torcerse en cualquier momento: se comprueba tras cada frase */
    // Dani se oculta. No dejar una antorcha encendida delatándolo mientras
    // el jugador no dispone de controles para apagarla.
    P.flashOn=P.lighterOn=P.torchOn=false;
    T.guiada = T.cineOn(); G.skip = false; P.nv = false; T.stage = 'sheriff'; if (!T.guiada) G.setObjective('Mira hacia la abertura sin hacer ruido'); if (T.guiada) { T.watch = false; G.state = 'cut'; G.cine = true; P.frozen = true; }
    if (T.guiada) { const dx = H.x - P.pos.x, dz = H.z - P.pos.z, ty = Math.atan2(-dx, -dz), tp = Math.atan2(hy - 0.6 - (P.pos.y + 1.5), Math.hypot(dx, dz)), y0 = P.yaw, p0 = P.pitch; let dy = ty - y0; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; tween(2.2, (t) => { P.yaw = y0 + dy * sm(t); P.pitch = p0 + (Math.min(1.35, tp) - p0) * sm(t); }); }
    const up = { x: H.x, y: hy + 2, z: H.z }; cops = true; T.stopSiren = patrol(AU,up);
    await sleep(2.6); await whisper('Una sirena. Son ellos. ¡Han venido a por mí!'); if (dead()) return;
    beam.intensity = 52; beam.angle = 0.55; for (let i = 0; i < 3 && !G.skip; i++) { AU.play('step', { pos: up, vol: 1 }); await sleep(0.55); if (dead()) return; }
    // ---- el sheriff, animado (cinco animaciones del usuario): llega al borde, se asoma, mira, se yergue, desenfunda y cae ----
    // El actor se planta al borde opuesto. La propia roca oculta sus pies;
    // se mantienen perspectiva y volumen incluso si Dani cambia de sitio.
    const nv = new THREE.Vector3(H.x - P.pos.x, 0, H.z - P.pos.z);
    if (nv.length() < 0.5) nv.set(1, 0, 0);
    nv.normalize();
    const yd = H.lip, r = H.rim(Math.atan2(nv.z, nv.x)) + 0.28;
    const rim = new THREE.Vector3(H.x + nv.x * r, yd, H.z + nv.z * r);
    const act = hasActor() ? sheriffActor() : null, yaw = Math.atan2(-nv.x, -nv.z);
    const grp = new THREE.Group(), v = new THREE.Vector3();
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.041, 10, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 3.1, 2.5) }));
    const profile = [[0, -0.13], [0.026, -0.13], [0.026, 0.044], [0.047, 0.076],
      [0.047, 0.116], [0.04, 0.12], [0, 0.12]].map(([x, y]) => new THREE.Vector2(x, y));
    const lamp = new THREE.Mesh(new THREE.LatheGeometry(profile, 16).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x292c32, metalness: 0.48, roughness: 0.38 }));
    glow.position.z = 0.122; glow.scale.z = 0.12;
    lamp.visible = false; lamp.add(glow); grp.add(lamp);
    if (act) grp.add(act.body, act.gun);
    const st = { clip: 'erguirse', t: act ? act.clips.erguirse.dur : 0, end: 0, rate: 0,
      loop: false, done: null, back: 1, K: 1.16, tilt: 0, fade: 0, track: false, off: new THREE.Vector3() };
    T.release = () => { st.done?.(); act?.dispose(); for (const m of [lamp, glow]) { m.geometry.dispose(); m.material.dispose(); } };
    let elapsed = 0;
    const live = dt => {
      if (!act) return;
      elapsed += dt;
      if (st.rate) {
        st.t += dt * st.rate;
        if (st.loop) st.t %= act.clips[st.clip].dur;
        else if (st.t >= st.end) {
          st.t = st.end; st.rate = 0; const f = st.done; st.done = null; f?.();
        }
      }
      act.pose(st.clip, st.t, st.fade > 0 ? Math.min(1, dt / st.fade) : 1);
      st.fade -= dt;
      const phase = (1 - st.back) * 4 * Math.PI, stride = sm(Math.min(1, st.back * 5));
      const relax = st.clip === 'erguirse' && !st.rate && !lamp.visible ? 1 :
        st.clip === 'asomarse' ? 1 - sm(Math.min(1, st.t / 0.55)) : 0;
      const idle = st.clip === 'caer' ? 0 : 1;
      const aimDown = Math.atan2(yd + 1.5 - P.pos.y, Math.hypot(P.pos.x - rim.x, P.pos.z - rim.z));
      const upright = st.clip === 'erguirse' ? sm(Math.min(1, st.t / 1.6)) :
        st.clip === 'asomarse' ? 1 - sm(Math.min(1, st.t / 1.65)) : st.clip === 'desenfundar' ? 1 : 0;
      act.skin(phase, stride, idle * (0.45 * upright + 0.046 * Math.sin(elapsed * 2.2) + 0.035 * Math.sin(elapsed * 0.83)),
        st.tilt * (aimDown - 0.12), G.speaker === 'SHERIFF' ? 0.12 * Math.abs(Math.sin(elapsed * 12) * Math.sin(elapsed * 7.7)) : 0, relax);
      // Cuatro pasos por fuera del brocal, de perfil; pivota sobre el último apoyo.
      const lateral = st.back * 1.94 + 0.032 * Math.sin(phase) * stride;
      grp.position.copy(rim).addScaledVector(nv, 0.69 * st.back).add(st.off);
      grp.position.x += nv.z * lateral; grp.position.z -= nv.x * lateral;
      grp.position.y += -0.015 + 0.037 * Math.sin(phase) ** 2 * stride;
      grp.rotation.set(0.12 * st.tilt + idle * 0.012 * Math.sin(elapsed * 2.3), yaw + 1.23 * sm(Math.min(1, st.back * 2.3)) + idle * 0.036 * Math.sin(elapsed * 1.2), 0.022 * stride * Math.sin(phase), 'YXZ');
      grp.scale.setScalar(st.K);
      if (T.guiada && st.clip === 'caer') {
        // Seguir el centro del actor: una interpolación al suelo se adelantaba a la caída.
        grp.updateMatrix();
        act.bone('Pelvis', v).applyMatrix4(grp.matrix).sub(G.camera.position);
        const delta = Math.atan2(-v.x, -v.z) - P.yaw;
        const follow = sm(Math.min(1, st.t * 4));
        P.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * follow;
        P.pitch += (Math.atan2(v.y + 0.16, Math.hypot(v.x, v.z)) - P.pitch) * follow;
      }
      if (lamp.visible) {
        act.bone('Mano.L', lamp.position); lamp.position.z += 0.08;
        grp.updateMatrixWorld(true);
        lamp.lookAt(beam.target.position);
        glow.getWorldPosition(moon.position);
      }
      if (st.track) beam.target.position.lerp(v.set(P.pos.x, P.pos.y + 1.2, P.pos.z), Math.min(1, dt * 2.5));
    };
    // pone en marcha un clip (de t0 a end, o en bucle) y avisa cuando termina
    const play = (clip, t0 = 0, end = null, loop = false, rate = 1) => new Promise((res) => { if (!act) return res(); st.fade = st.clip === clip ? 0 : 0.18; st.clip = clip; st.t = t0; st.end = end ?? act.clips[clip].dur; st.loop = loop; st.rate = rate; st.done = loop ? null : res; if (loop) res(); });
    T.sh = grp; T.live = live; scene.add(grp); G.updaters.add(live); live(0);
    const distance = G.camera.position.distanceTo(rim);
    const fov = THREE.MathUtils.radToDeg(2 * Math.atan(2.15 / distance));
    zoom(Math.max(fov, fov / G.camera.aspect), 1.8);
    aim(rim.x - nv.x * 0.35, yd + 0.92, rim.z - nv.z * 0.35, 1.5);
    const arrival = sheriffSay('¡Ya veo el agujero! Tranquilo, Dani, la ayuda está en camino.');
    let nextFoot = 1;
    await tween(2.42, t => {
      st.back = (1 - t) * (1 - 0.18 * t);
      if (!G.skip && (1 - st.back) * 4 >= nextFoot) {
        AU.play('step', { pos: grp.position.clone(), vol: 0.83, p: nextFoot % 2 ? 0.88 : 0.97 }); nextFoot++;
      }
    });
    await arrival;
    if (dead()) return;
    await whisper('Mmmm… ¿Cómo sabe mi nombre? Yo no se lo he dicho.'); if (dead()) return;
    await sheriffSay('Soy el sheriff Blackwood. ¿Estás por ahí, Dani?'); if (dead()) return;
    // Acercamiento lento durante el interrogatorio, sin solapar planos de la caída.
    zoom(Math.max(13, fov * 0.78, fov / G.camera.aspect), 3.2);
    // se agacha sobre el borde y mira dentro
    { const lean = play('asomarse', 0, 2.15); await whisper('¡Hostias!… Qué mal rollo, bro.'); if (dead()) return; await lean; if (dead()) return; play('mirar', 0, null, true); }
    await sheriffSay('¿Qué tal estás, chico? Dime algo, que no te veo.'); if (dead()) return;
    await whisper('Blackwood. Los que llevan doscientos años tapándolo todo.'); if (dead()) return;
    // enciende la linterna y lo encuentra
    AU.play('lighter'); AU.play('flick'); lamp.visible = true; beam.intensity = 118; beam.angle = 0.22; { const a = new THREE.Vector3(H.x, H.y0, H.z), b = new THREE.Vector3(); await tween(1.7, (t) => { beam.target.position.lerpVectors(a, b.set(P.pos.x, P.pos.y + 1.2, P.pos.z), sm(t)); }); } if (dead()) return; st.track = true; P.shake = 0.25;
    // «ya te veo»: mientras lo dice se va irguiendo, sin prisa; luego desenfunda
    { const up = sleep(1.7).then(() => !dead() && play('erguirse', 0, 1.85, false, 0.85)); await sheriffSay('Ah, ya te veo. Ahí estás. No quería tener que bajar a por ti.'); if (dead()) return; await up; if (dead()) return; }
    { const d = play('desenfundar', 0, 1.5); await sleep(0.85); if (dead()) return; AU.play('clack'); tween(0.65, (t) => { st.tilt = sm(t); });   /* el brazo baja el cañón hacia Dani */
      await d; if (dead()) return; AU.play('dry'); P.shake = 0.3; }
    await whisper('¡Mierda! Eso es una pistola. ¡Hijo de puta!'); if (dead()) return;
    await sheriffSay('No es nada personal, chaval, pero no debiste venir a meter tus narices aquí.'); if (dead()) return;
    // dos de ellos, colgados a su lado, se le echan encima; cae por el agujero hasta el haz de luz
    const eat = T.pack.slice(0, 2), out = T.pack[2];
    AU.hush(); AU.play('sting'); AU.play('screech', { pos: rim, old: true, vol: 1.3 }); P.shake = 0.7;
    await Promise.all(eat.map((m, i) => {
      const g = m.C.g, start = g.position.clone(), side = i ? -1 : 1;
      const target = rim.clone().addScaledVector(nv, -1.08);
      target.x += side * nv.z * 0.84; target.z -= side * nv.x * 0.84;
      target.y -= i ? 0.67 : 0.46;
      const yaw0 = g.rotation.y, dir = Math.atan2(rim.x - target.x, rim.z - target.z) - yaw0;
      m.C.fixSpeed = 4;
      return tween(i ? 0.57 : 0.43, t => {
        const k = sm(t);
        g.position.lerpVectors(start, target, k);
        g.rotation.y = yaw0 + Math.atan2(Math.sin(dir), Math.cos(dir)) * k;
        // Se encaraman por ambos flancos en tiempos distintos.
        g.rotation.x = -k * 1.53; m.C.mouth = k;
      });
    }));
    if (dead()) return;
    AU.play('scream', { pos: rim, vol: 1.2 }); st.track = false; beam.intensity = 0; lamp.visible = false; AU.play('bite', { pos: rim, old: true });
    if (!act) for (const m of eat) { m.C.reach = 0; m.C.g.rotation.x = 0; }
    if (act) { // el final de «desenfundar» lo arrastra hacia delante y «caer» lo lleva abajo; se le desvía lo justo para que acabe donde queda el cuerpo
      const fy = W.floorY(BP.x, BP.z), e = act.bone('Pelvis', new THREE.Vector3(), 'caer', act.clips.caer.dur), c0 = Math.cos(yaw), s0 = Math.sin(yaw), ex = rim.x + e.x * c0 + e.z * s0, ez = rim.z - e.x * s0 + e.z * c0, ey = yd + 0.02 + e.y;
      const ease = (k) => { st.tilt = 0; st.K = 1.16 - 0.16 * k; st.off.set((BP.x + BODY.dx - ex) * k, (fy + 0.35 - ey) * k * k, (BP.z + BODY.dz - ez) * k); };
      await Promise.all([play('desenfundar', 1.5, null, false, 1.15), tween(0.55, t => {
        st.tilt = 1 - sm(t);
        for (const m of eat) {
          m.C.g.rotation.x = -1.53 * (1 - sm(t));
        }
      })]);
      if (dead()) return;
      const d2 = act.clips.caer.dur / 1.15, p2 = play('caer', 0, null, false, 1.15); AU.play('scream', { pos: rim, vol: 1.3, p: 0.9 }); zoom(46, d2); await Promise.all([p2, tween(d2, (t) => ease(t))]); }
    if (dead()) return; removeActor(); body(); G.flags.sheriff = true; zoom(46, 0.8); aim(BP.x, W.floorY(BP.x, BP.z) + 0.4, BP.z, 0.8); const bp = new THREE.Vector3(BP.x, W.floorY(BP.x, BP.z) + 0.3, BP.z), chest = new THREE.Vector3(BP.x + POOL.dx, bp.y, BP.z + POOL.dz); AU.play('thud', { pos: bp, vol: 1.3 }); P.shake = 0.6; if (G.gore) G.gore.burst(chest, 0, 1, 26, 3.4);
    // caen sobre él y lo devoran en la luz
    await Promise.all(eat.map(async (m, i) => { const g = m.C.g, a = i * Math.PI + 0.4, tx = bp.x + Math.cos(a) * 0.95, tz = bp.z + Math.sin(a) * 0.95, x0 = g.position.x, z0 = g.position.z, y0 = g.position.y, fy = W.floorY(tx, tz); await sleep(i * 0.18); await tween(0.55, (t) => { g.position.set(x0 + (tx - x0) * t, y0 + (fy - y0) * t * t, z0 + (tz - z0) * t); g.rotation.z = Math.PI * (1 - sm(t)); }); g.rotation.z = 0; g.rotation.y = Math.atan2(chest.x - tx, chest.z - tz); m.air = false; m.path = null; m.C.fixSpeed = 0; m.C.reach = m.C.mouth = 0; m.C.squat = 0.28; m.C.hunch = 1.14; AU.play('thud', { pos: g.position }); }));
    for (let i = 0; i < 9 && !T.fail; i++) { const m = eat[i % eat.length]; AU.play(i % 3 === 2 ? 'growl' : 'bite', { pos: m.C.g.position, old: m.old }); m.C.mouth = 1;
      tween(0.5, t => {
        const bite = Math.sin(t * Math.PI);
        m.C.mouth = Math.max(0, 1 - t * 2.4); m.C.squat = 0.28 + 0.26 * bite;
        m.C.g.rotation.x = bite * 0.28;
      }); if (G.gore) G.gore.burst(chest, Math.cos(i), Math.sin(i), 8, 2.4); if (i === 1 || i === 3) AU.play('scream', { pos: bp, vol: 1.1 - i * 0.2, p: 1 - i * 0.07 }); if (i === 5) AU.play('scream', { pos: bp, vol: 0.5, p: 0.7 }); P.shake = Math.max(P.shake, 0.12); await sleep(0.75); }
    aim(H.x, hy - 0.4, H.z, 0.9);
    // otro sale por el agujero; fuera, un grito, y las luces del coche se apagan
    if (out && !T.fail) {
      // Recoge las piernas, se engancha al borde y se incorpora HACIA FUERA.
      const g = out.C.g, from = g.position.clone(), q0 = g.quaternion.clone();
      const a = Math.atan2(from.z-H.z,from.x-H.x), edge = H.rim(a);
      const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0,Math.PI/2-a,0,'YXZ'));
      out.C.fixSpeed = 0; out.C.reach = 1;
      await tween(1.38,t => {
        const pull = sm(Math.min(1,t/.53)), rise = sm(Math.max(0,(t-.31)/.69));
        const radius = (1-pull)*Math.hypot(from.x-H.x,from.z-H.z) + pull*(edge-0.8) + 1.15*rise**3;
        g.position.set(H.x+radius*Math.cos(a),from.y-.97*pull+(H.lip-from.y+1.04)*rise,H.z+radius*Math.sin(a));
        g.quaternion.slerpQuaternions(q0,q1,sm(Math.min(1,t/.65)));
        out.C.hunch = 1.16-.58*rise; out.C.reach = 1-rise;
      });
      if (T.fail) return;
      out.C.fixSpeed = 3;
      await tween(.55,t=>{ const d = edge+.35+2.6*t; g.position.set(H.x+Math.cos(a)*d,H.lip,H.z+Math.sin(a)*d); });
      if (T.fail) return;
      scene.remove(g); T.pack.splice(T.pack.indexOf(out), 1); await sleep(0.8); AU.play('roar', { vol: 1.5 }); P.shake = 0.9; await sleep(1.5); if (dead()) return; AU.play('carcrash', { vol: 1.3 }); P.shake = 1; await sleep(0.45); cops = false; fx.intensity = 0; await sleep(0.5); P.shake = 0.7; await sleep(1.0); }
    lightsOff(); zoom(72, 1.2); await sleep(0.8); if (T.fail) return;
    await whisper('¡Coño! ¡Ha salido fuera! ¡Ha reventado el coche!'); if (dead()) return;
    await whisper('Flipo, peña, venía a matarme. El sheriff venía a matarme.'); if (dead()) return;
    // se van por donde vinieron; en cuanto Dani deja de verlos, ya no están
    const last = T.pack.filter(m => m.air); await Promise.all(last.map((m) => { const g = m.C.g, y0 = g.position.y, fy = W.floorY(g.position.x, g.position.z); return tween(0.55, (t) => { g.position.y = y0 + (fy - y0) * t * t; g.rotation.z = Math.PI * (1 - sm(t)); }).then(() => { g.rotation.z = 0; m.air = false; m.C.fixSpeed = undefined; AU.play('thud', { pos: g.position }); }); }));
    for (const m of T.pack) { m.C.squat = 0; m.C.hunch = 0.5; m.C.fixSpeed = undefined; m.hold = Math.random() * 1.5; send(m, N.C.x, N.C.z, 2.4); }
    $('skip').classList.add('hide'); G.cine = false; G.skip = false; P.frozen = false; G.state = 'play'; T.gone = true; T.watch = true; T.stage = 'leave'; G.setObjective('Espera a que se vayan y registra al sheriff'); G.lock();
  };

  /* atajo del modo prueba: te deja escondido junto al campamento y lanza la escena */
  T.demo = () => { if (T.stage !== 'idle' && T.stage !== 'fail') return; G.flags.sms = true; G.flags.sheriff = false; T.loot = false; { let x = H.x - 5.5, z = H.z - 4; busca: for (let r = 0; r < 5; r += 0.4) for (let a = 0; a < 6.28; a += 0.5) { const qx = H.x - 5.5 + Math.cos(a) * r, qz = H.z - 4 + Math.sin(a) * r; if (W.navOk(qx, qz) && !W.blocked(qx, qz, 0.5) && Math.hypot(qx - H.x, qz - H.z) > 5) { x = qx; z = qz; break busca; } } P.pos.set(x, W.floorY(x, z), z);
      P.yaw = Math.atan2(x - H.x, z - H.z); P.pitch = 0.22;
    } };   /* sitio libre: nunca dentro de una roca */

  // ================= disparadores =================
  let smsT = 0;
  G.updaters.add((dt) => {
    if (G.state !== 'play' || G.selfie || T.busy || !P.alive) return; const f = G.flags;
    if (!!f.hoyo !== H.big) { if (f.hoyo) T.collapse(); else H.set(false); }   /* partida cargada o nueva: el agujero, como diga la partida */
    if (f.hoyo && !f.hoyoVisto && !f.sheriff && T.stage === 'idle' && Math.hypot(P.pos.x - H.x, P.pos.z - H.z) < 17) { f.hoyoVisto = true; aftershock(); G.bark('El agujero. Ahora es el doble de grande.'); }
    if (T.body && T.body.userData.arma.visible && G.taken.has('p_sh_pistola')) T.body.userData.arma.visible = false;
    if (!f.sms) { const sp = E.list.find(e => e.id === 'specimen'), dead = sp ? sp.state === 'dead' : (G.deadIds || []).includes('specimen'); if (dead && f.cell && W.inHouse(P.pos.x, P.pos.z) && !E.hunting) { if ((smsT += dt) > 2.5) T.sms(); } else smsT = 0; return; }
    if (f.sheriff) { if (!T.loot && T.stage === 'idle') done(); return; }
    const d = Math.hypot(P.pos.x - H.x, P.pos.z - H.z);
    if (T.stage === 'fail' && d > 34 && !E.hunting) T.stage = 'idle';
    if (T.stage === 'idle' && d < 11) T.ambush().catch((e) => { console.error(e); fail(); });
  });
}
