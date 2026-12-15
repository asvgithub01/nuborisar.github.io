import * as THREE from 'three';
import { makeCreature } from './quad.js';
import { rock } from './world.js';
export { makeCreature };
const IVS = [1, 3, 4, 5];

export function makeEnemies(G) {
  const W = G.world, AU = G.audio, E = { list: [] }, tmp = new THREE.Vector3();
  /* rocas colgando del techo alrededor de la criatura escondida: la tapan hasta que estás casi debajo */
  const curtain = (x, z) => { const old = W.rng; let sd = (Math.floor(x * 31) * 73856093 ^ Math.floor(z * 31) * 19349663) >>> 0; const R = () => (sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296; W.rng = R;
    // dos anillos al tresbolillo, sin huecos entre piedra y piedra. Cada una nace por encima del techo (queda empotrada en él) y baja hasta tapar a la criatura
    const n = 11 + (R() * 3 | 0), a0 = R() * 6.28, cy = W.ceilY(x, z), fy = W.floorY(x, z); for (let i = 0; i < n * 2; i++) { const in2 = i >= n, a = a0 + (i + (in2 ? 0.5 : 0)) * 6.283 / n + (R() - 0.5) * 0.2, d = (in2 ? 1.45 : 1.05) + R() * 0.25, rx = x + Math.cos(a) * d, rz = z + Math.sin(a) * d, s = 0.95 + R() * 0.45, r = rock(W, s);
      let top = -1e9; for (const [ox, oz] of [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) top = Math.max(top, W.ceilY(rx + ox, rz + oz)); top += 0.35;
      const bot = Math.max(fy + 1.55, Math.min(cy, W.ceilY(rx, rz)) - 1.7 - R() * 0.35), gh = r.geometry.boundingBox ? r.geometry.boundingBox.max.y - r.geometry.boundingBox.min.y : 1;
      r.scale.y = Math.max(0.5, top - bot) / gh; r.rotation.set(Math.PI + (R() - 0.5) * 0.16, R() * 6.28, (R() - 0.5) * 0.16); r.position.set(rx, top, rz); G.scene.add(r); }
    W.rng = old; };
  { const H = W.HOUSE; W.navBan(W.apron, H.x0 - 2, H.z0 - 2, H.x1 + 2, H.z1 + 2); }   /* ellos no caminan pegados a la casa (ver W.apron) */
  E.spawn = (id, x, z, opt = {}) => {
    const C = makeCreature(!!opt.old); C.iv = IVS[Math.random() * 4 | 0]; C.g.position.set(x, W.floorY(x, z), z); C.g.rotation.y = opt.rot ?? Math.random() * 6.28; G.scene.add(C.g);
    const e = { id, C, pos: C.g.position, old: !!opt.old, state: opt.sleep ? 'sleep' : 'wander', hp: opt.old ? 200 : 100,   /* los Primeros (infectados de 1831): el doble de vida y de mordisco */ home: { x, z }, mode: opt.mode || (Math.random() < 0.5 ? 'circle' : 'still'), cr: opt.r || 2.6 + Math.random() * 1.4, ca: Math.random() * 6.28, cdir: Math.random() < 0.5 ? 1 : -1, heard: new THREE.Vector3(x, 0, z), path: null, pi: 0, target: new THREE.Vector3(x, 0, z), t: 0, clickT: 2 + Math.random() * 5, stepT: 0, ph0: Math.random() * 6.28, repath: 0, alert: 0, speed: 0, atkT: 0, hitDone: false, stuck: 0 };
    C.up = C.u = 0; if (opt.sleep) { C.hunch = 1.1; C.squat = C.sq = 1; }
    // escondido: colgado del techo boca abajo o agazapado contra la pared, quieto y callado hasta que pasas cerca o haces ruido
    if (opt.hide) { e.state = 'hidden'; e.hide = opt.hide; C.hunch = 1.1; if (opt.hide === 'techo') { e.cy = W.ceilY(x, z) - 0.04; C.g.position.y = e.cy; C.g.rotation.z = Math.PI; curtain(x, z); } else { C.squat = C.sq = 1; } }
    E.list.push(e); return e;
  };
  const setState = (e, s, t = 0) => { if (e.state === 'sleep' && s !== 'sleep') { e.C.hunch = 0.5; e.C.squat = 0; } e.state = s; e.t = t; e.C.look = 0; e.C.tilt = 0; if (s === 'dead') { e.C.die = 1; e.deadT = 0; } };
  // salto de ataque: la animación trae el avance (unos 1,3 m) y el mordisco cae hacia el final
  const atk = (e) => { setState(e, 'attack', 0.85); e.hitDone = false; e.C.play('ataque', 12, 50, 1.5); AU.play('growl', { old: e.old, pos: e.pos }); };
  const goto = (e, x, z) => { e.target.set(x, 0, z); e.path = W.findPath(e.pos.x, e.pos.z, x, z); e.pi = 0; e.repath = 0.7; return !!e.path; };
  E.hunt = (e, pos, scream = true) => { if (e.state === 'dead' || e.state === 'stun') return; const was = e.state; setState(e, 'hunt'); if (!goto(e, pos.x, pos.z)) { setState(e, 'listen', 3); if (Math.hypot(e.pos.x - (W.HOUSE.x0 + 10), e.pos.z - (W.HOUSE.z0 + 5)) < 16) AU.play('bang', { old: e.old, pos: e.pos }); } if (scream && was !== 'hunt' && was !== 'attack') { AU.play('screech', { old: e.old, pos: e.pos, p: 0.9 + Math.random() * 0.3 }); G.onHeard(); e.wind = 0.9; e.C.play('aullido', 15, 60, 1.6); } };
  E.investigate = (e, pos) => { setState(e, 'investigate'); if (!goto(e, pos.x, pos.z)) setState(e, 'listen', 2); AU.play('click', { old: e.old, pos: e.pos, p: 1.2 }); };
  // ruido flojo: se para, gruñe y se yergue moviendo la cabeza para localizarlo; después va a mirar
  E.alertTo = (e, pos) => { setState(e, 'alert', 2.6 + Math.random() * 1.2); e.nap = false; e.heard.set(pos.x, 0, pos.z); e.path = null; AU.play('alert', { old: e.old, pos: e.pos, p: 0.9 + Math.random() * 0.25 }); };
  const wake = (e) => { if (e.hide === 'techo') { setState(e, 'drop', 0.55); AU.play('screech', { old: e.old, pos: e.pos, p: 1.2 }); G.onHeard(); } else { e.C.squat = 0; e.C.hunch = 0.5; E.hunt(e, G.player.pos); } };
  // La roca apaga el ruido: por fuerte que sea no se oye a más de 45 m, y solo acuden los 4 más cercanos (el resto son los refuerzos de E.summon)
  E.hear = (pos, R, byPlayer) => {
    R = Math.min(R, 45); let quota = 4; const D = (e) => Math.hypot(pos.x - e.pos.x, pos.z - e.pos.z);
    for (const e of [...E.list].sort((a, b) => D(a) - D(b))) {
      if (e.state === 'dead' || e.state === 'stun') continue; const d = D(e), near = byPlayer && R >= 4 && d <= 5;   // a menos de 5 m oye cualquier ruido que no sea ir agachado
      if (d > R && !near) continue; if (e.state !== 'hunt' && e.state !== 'attack' && d > 6 && quota-- <= 0) continue; const loud = R >= 13 || R - d > 7;
      if (e.state === 'drop') continue; if (e.state === 'hidden') { if (d < R * 0.45) wake(e); continue; }
      if (e.state === 'sleep') { if (d < R * 0.42) E.hunt(e, pos); else if (near) { E.alertTo(e, pos); e.nap = true; e.alert = 1; } continue; }
      if (e.state === 'attack') continue;
      if (e.state === 'hunt') { if (e.repath <= 0.35 || d < 4) goto(e, pos.x, pos.z); else e.target.set(pos.x, 0, pos.z); continue; }
      if (e.state === 'listen' || loud || ++e.alert >= 3) E.hunt(e, pos); else if (e.state === 'wander') E.alertTo(e, pos); else if (e.state === 'alert') e.heard.set(pos.x, 0, pos.z); else if (e.state === 'investigate') E.investigate(e, pos);
    }
  };
  E.damage = (e, d, o = {}) => {
    if (e.state === 'dead') return; e.hp -= d; const P = G.player, dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, l = Math.hypot(dx, dz) || 1, kill = e.hp <= 0;
    if (e.state === 'hidden' && e.hide === 'techo') { e.C.g.rotation.z = 0; e.pos.y = W.floorY(e.pos.x, e.pos.z); }
    if (G.gore) { G.gore.burst(tmp.set(e.pos.x, e.pos.y + (e.C.u > 0.5 ? 1.15 : 0.6), e.pos.z), dx / l, dz / l, kill ? 30 : 16, o.shot ? 5 : 3.2); if (kill) G.gore.pool(e.pos); G.flags.gore = Math.min(1, (G.flags.gore || 0) + (l < 3 ? (kill ? 0.2 : 0.08) : 0)); }
    for (let k = 0, st = (o.push ?? 0.5) / 4; k < 4; k++) if (!W.blocked(e.pos.x + dx / l * st, e.pos.z + dz / l * st) && !W.apron(e.pos.x + dx / l * st, e.pos.z + dz / l * st)) { e.pos.x += dx / l * st; e.pos.z += dz / l * st; e.pos.y = W.floorY(e.pos.x, e.pos.z); }
    if (kill) { e.C.side = Math.random() < 0.5 ? -1 : 1; e.C.one = null; setState(e, 'dead'); AU.play('death', { old: e.old, pos: e.pos }); AU.play('thud', { old: e.old, pos: e.pos }); G.noise(e.pos, 16, false); G.flags.kills = (G.flags.kills || 0) + 1; if (G.onKill) G.onKill(o.by || 'tiro'); }
    else { AU.play('pain', { old: e.old, pos: e.pos }); setState(e, 'stun', 0.9); e.long = false; e.then = 'hunt'; }
  };
  E.stun = (e, t) => { if (e.state === 'dead') return; AU.play('screech', { old: e.old, pos: e.pos, p: 1.5 }); setState(e, 'stun', t); e.long = true; e.then = 'listen'; };
  E.kill = (e) => { e.hp = 0; e.C.g.rotation.z = 0; e.pos.y = W.floorY(e.pos.x, e.pos.z); setState(e, 'dead'); e.C.dd = 1; e.C.u = 0; e.C.sq = e.C.squat = 0; };
  // refuerzos: un ruido fuerte hace acudir de 1 a 4 criaturas que no estaban a la vista; contestan aullando desde lejos y corren hacia el ruido
  let sumT = 0, sumN = 0; E.alarm = 0;
  E.summon = (pos, r) => {
    if (sumT > 0) return 0; const P = G.player, have = E.list.filter(e => e.sum && e.state !== 'dead').length; const hd = (G.flags.diff | 0) >= 2 ? 1 : 0;   /* en difícil acude uno más */ let n = Math.min(4 + hd - have, (r >= 100 ? 2 + ((Math.random() * 3) | 0) : r >= 60 ? 2 + (Math.random() < 0.3 ? 1 : 0) : 1 + (Math.random() < 0.25 ? 1 : 0)) + hd); if (n <= 0) return 0;
    let tx = pos.x, tz = pos.z; snap: for (let q = 0; q < 3.1 && !W.navOk(tx, tz); q += 0.5) for (let a = 0; a < 6.28; a += 0.6) { const qx = pos.x + Math.cos(a) * q, qz = pos.z + Math.sin(a) * q; if (W.navOk(qx, qz)) { tx = qx; tz = qz; break snap; } }
    { const H = W.HOUSE, hx = H.x0 - 5, hz = (H.z0 + H.z1) / 2; if (W.inHouse(tx, tz) && W.navOk(hx, hz) && !W.findPath(hx, hz, tx, tz)) { tx = hx; tz = hz; } }   // encerrado en la casa: acuden a la puerta
    let made = 0; for (let i = 0; i < 90 && made < n; i++) { const a = Math.random() * 6.28, d = 15 + Math.random() * 16, x = pos.x + Math.cos(a) * d, z = pos.z + Math.sin(a) * d;
      if (!W.navOk(x, z) || W.inHouse(x, z) || Math.hypot(x - P.pos.x, z - P.pos.z) < 13 || W.navLine(x, z, P.pos.x, P.pos.z)) continue; const path = W.findPath(x, z, tx, tz); if (!path || path.length > 130) continue;
      const e = E.spawn('s' + (sumN++), x, z, { mode: 'still' }); e.sum = true; e.away = 0; e.call = 0.5 + made * 0.9 + Math.random() * 0.5; e.heard.set(pos.x, 0, pos.z); e.state = 'call'; made++; }
    if (!made) return 0; sumT = 50; E.alarm = 14; G.onHeard();
    for (let k = 0; k < 2 + made; k++) setTimeout(() => AU.play('screech', { vol: 0.16 + Math.random() * 0.2, p: 0.75 + Math.random() * 0.4 }), 300 + k * 650 + Math.random() * 500);   // más aullidos, lejos, contestando
    return made;
  };
  // ronda: da vueltas alrededor de su sitio, saltándose los tramos del círculo que caen dentro de una pared
  const ring = (e) => { for (const rr of [e.cr, e.cr * 0.6]) for (let k = 1; k <= 7; k++) { const a = e.ca + e.cdir * 0.8 * k, x = e.home.x + Math.cos(a) * rr, z = e.home.z + Math.sin(a) * rr;
    if (W.blocked(x, z) || !goto(e, x, z) || e.path.length > 14) { e.path = null; continue; } e.ca = a; return true; } return false; };

  function follow(e, dt, speed) {
    if (!e.path || e.pi >= e.path.length) return true; const p = e.path[e.pi], dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.45) { e.pi++; return e.pi >= e.path.length; }
    const st = Math.min(d, speed * dt); e.pos.x += dx / d * st; e.pos.z += dz / d * st; e.pos.y = W.floorY(e.pos.x, e.pos.z);
    let dy = Math.atan2(dx, dz) - e.C.g.rotation.y; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; e.C.g.rotation.y += dy * Math.min(1, dt * 9); return false;
  }
  const face = (e, x, z, dt) => { let dy = Math.atan2(x - e.pos.x, z - e.pos.z) - e.C.g.rotation.y; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; e.C.g.rotation.y += dy * Math.min(1, dt * 8); };

  E.update = (dt, time) => {
    const P = G.player, nv = G.player.nv || G.selfieNV; let nearest = 99, hunting = 0;
    sumT -= dt; E.alarm = Math.max(0, E.alarm - dt); let gone = null;
    for (const e of E.list) {
      const C = e.C, pd = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z); C.showEyes(nv && e.state !== 'dead');
      if (e.state === 'call') { C.g.visible = pd < 55; if ((e.call -= dt) <= 0) E.hunt(e, e.heard); else { C.tick(dt, time); continue; } }
      if (e.sum && e.state === 'wander') { if (pd > 20 && (e.away += dt) > 25) { (gone = gone || []).push(e); continue; } } else if (e.sum) e.away = 0;
      if (e.state === 'dead') { if ((e.deadT += dt) < 3.5) C.tick(dt, time); continue; }
      C.g.visible = pd < 55; if (pd > 60 && e.state !== 'hunt') { continue; }
      if (e.state !== 'sleep' && e.state !== 'hidden') nearest = Math.min(nearest, pd); e.t -= dt; e.repath -= dt; e.alert = Math.max(0, e.alert - dt * 0.12); C.lunge = Math.max(0, C.lunge - dt * 2.5);
      // contacto
      e.noTouch = (e.noTouch || 0) - dt; if (pd < 0.95 && e.noTouch <= 0 && P.alive && !G.selfie && ['wander', 'alert', 'investigate', 'listen', 'hunt'].includes(e.state)) { atk(e); G.onHeard(); }
      switch (e.state) {
        case 'hidden': C.tick(dt * 0.4, time); if (pd < (e.hide === 'techo' ? 3 : P.crouch ? 2.2 : 4.5) && P.alive && !G.selfie) wake(e); continue;
        case 'drop': { const k = Math.min(1, 1 - e.t / 0.55), fy = W.floorY(e.pos.x, e.pos.z); e.pos.y = e.cy + (fy - e.cy) * k * k; C.g.rotation.z = Math.PI * (1 - k * k * (3 - 2 * k)); C.tick(dt, time); if (e.t <= 0) { C.g.rotation.z = 0; e.pos.y = fy; AU.play('thud', { old: e.old, pos: e.pos }); G.noise(e.pos, 9, false); E.hunt(e, P.pos, false); } continue; }
        case 'sleep': C.tick(dt * 0.6, time); if (Math.random() < dt * 0.12) AU.play('breath', { old: e.old, pos: e.pos, vol: 0.6 }); continue;
        case 'wander': {
          C.hunch = 0.5; e.murT = (e.murT ?? 4 + Math.random() * 10) - dt; if (e.murT <= 0) { e.murT = 9 + Math.random() * 14; AU.play('murmur', { old: e.old, pos: e.pos, p: 0.9 + Math.random() * 0.2 }); }
          if (e.path) { C.up = 0; C.tilt = 0; e.stand = undefined; if (follow(e, dt, e.back ? 1.7 : 1.1)) { e.path = null; e.back = false; if (e.mode !== 'circle' || Math.random() < 0.22 || !ring(e)) e.t = 2 + Math.random() * 4; } }
          else { if (e.stand === undefined) { e.stand = Math.random() < (e.mode === 'still' ? 0.3 : 0.5); C.iv = IVS[Math.random() * 4 | 0]; if (e.stand) e.clickT = Math.min(e.clickT, 0.6 + Math.random()); }
            C.up = e.stand ? 1 : 0; C.tilt = e.stand ? Math.sin(time * 1.9 + e.ph0) * 0.4 : 0; C.look = e.stand ? Math.sin(time * 0.9 + e.ph0) * 0.5 : 0;
            if (e.t <= 0) { if (Math.hypot(e.pos.x - e.home.x, e.pos.z - e.home.z) > e.cr + 2.5) { e.back = goto(e, e.home.x, e.home.z); if (!e.back) { e.path = null; e.home.x = e.pos.x; e.home.z = e.pos.z; } }
              else if (e.mode !== 'circle' || !ring(e)) { e.t = 4 + Math.random() * 6; e.stand = undefined; } } }
          break; }
        case 'alert': C.up = 1; C.hunch = 0.4; face(e, e.heard.x, e.heard.z, dt * 0.3); C.look = Math.sin(time * 2.7 + e.ph0) * 0.8; C.tilt = Math.sin(time * 1.9 + e.ph0) * 0.38; if (e.t <= 0) { if (e.alert >= 1.6) E.investigate(e, e.heard); else if (e.nap) { e.nap = false; setState(e, 'sleep'); C.hunch = 1.1; C.squat = 1; } else { setState(e, 'wander', 0.4); e.path = null; e.back = goto(e, e.home.x, e.home.z); if (!e.back) e.path = null; } } break;
        case 'investigate': C.up = 0; C.hunch = 0.7; if (follow(e, dt, 2.7)) { setState(e, 'listen', 4 + Math.random() * 3); AU.play('sniff', { old: e.old, pos: e.pos }); } break;
        case 'hunt': {
          hunting++; C.up = 0; C.hunch = 0.5;
          if (e.wind > 0) { e.wind -= dt; face(e, e.target.x, e.target.z, dt); break; }
          if (pd < 2.5 && pd > 1 && P.alive && !G.selfie && Math.hypot(e.target.x - P.pos.x, e.target.z - P.pos.z) < 1.5 && W.navLine(e.pos.x, e.pos.z, P.pos.x, P.pos.z)) { face(e, P.pos.x, P.pos.z, 1); atk(e); break; }
          if (e.repath <= 0 && Math.hypot(e.target.x - (e.path?.[e.path.length - 1]?.x ?? 1e9), e.target.z - (e.path?.[e.path.length - 1]?.z ?? 1e9)) > 1.2) goto(e, e.target.x, e.target.z);
          e.stepT -= dt; if (e.stepT <= 0) { e.stepT = 0.21; AU.play('cstep', { old: e.old, pos: e.pos, vol: 0.9 }); }
          if (follow(e, dt, 6.3)) { if (pd < 1.4 && P.alive && !G.selfie) atk(e); else { setState(e, 'listen', 3.5 + Math.random() * 3); AU.play('sniff', { old: e.old, pos: e.pos }); } }
          break; }
        case 'listen': C.up = 1; C.hunch = 0.45; C.tilt = Math.sin(time * 2.3 + e.ph0) * 0.45; C.look = Math.sin(time * 1.4 + e.ph0) * 0.7; if (e.t <= 0) { setState(e, 'wander', 0.5); e.path = null; } break;
        case 'attack': {
          C.up = 0; if (e.t > 0.55) face(e, P.pos.x, P.pos.z, dt);
          if (C.root > 0 && pd > 0.8) { const s = Math.min(C.root, pd - 0.8), fx = Math.sin(C.g.rotation.y), fz = Math.cos(C.g.rotation.y); if (!W.blocked(e.pos.x + fx * s, e.pos.z + fz * s) && !W.apron(e.pos.x + fx * s, e.pos.z + fz * s)) { e.pos.x += fx * s; e.pos.z += fz * s; e.pos.y = W.floorY(e.pos.x, e.pos.z); } }
          if (!e.hitDone && e.t < 0.3) { e.hitDone = true; if (pd < 1.6 && P.alive) { AU.play('bite', { old: e.old, pos: e.pos }); if (e.old) G.flags.sawOld = true; P.hurt((G.flags.diff | 0) >= 3 ? 999 : (20 + Math.random() * 9) * ((G.flags.diff | 0) >= 2 ? 1.6 : 1) * (e.old ? 2 : 1));   /* difícil: muerden más fuerte; muy difícil: un toque mata */ P.bites++; G.onBite(); const kx = (P.pos.x - e.pos.x) / (pd || 1), kz = (P.pos.z - e.pos.z) / (pd || 1); for (let k = 0; k < 6; k++) if (!W.blocked(P.pos.x + kx * 0.25, P.pos.z + kz * 0.25)) { P.pos.x += kx * 0.25; P.pos.z += kz * 0.25; } } else AU.play('swing', { old: e.old, pos: e.pos }); }
          if (e.t <= 0) { setState(e, 'listen', 2.6); e.noTouch = 1.6; }
          break; }
        case 'stun': C.up = e.long ? 1 : 0; C.tilt = Math.sin(time * 30) * 0.4; C.hunch = 1.2; if (e.t <= 0) { C.tilt = 0; if (e.then === 'hunt') E.hunt(e, P.pos, false); else setState(e, 'listen', 3); } break;
      }
      if (e.state !== 'hunt' && e.state !== 'attack') { e.clickT -= dt; if (e.clickT <= 0) { e.clickT = e.state === 'listen' ? 1 + Math.random() * 1.5 : 3 + Math.random() * 6; AU.play('click', { old: e.old, pos: e.pos, p: 0.85 + Math.random() * 0.4, vol: 0.9 }); } }
      // trampas
      for (const t of G.traps) { if (t.cool > 0 || t.dead || !t.hit(e.pos)) continue; if (t.type === 'dinamita') { G.scene.remove(t.obj); t.dead = true; G.toast('La trampa explosiva ha saltado'); G.explode(t.pos); break; } if (t.type === 'estacas') { AU.play('trap', { pos: t.pos }); G.scene.remove(t.obj); t.dead = true; E.damage(e, 500, { by: 'trampa' }); G.toast('Una trampa de estacas ha saltado'); } else { t.cool = 7; AU.play('cans', { pos: t.pos }); G.noise(t.pos, 20, false); G.toast('¡La alarma de latas!'); } }
      C.tick(dt, time);
    }
    // no se atraviesan entre ellos: los que están en pie y demasiado juntos se apartan (solo hacia suelo libre)
    { const L = E.list.filter(e => !['dead', 'hidden', 'drop', 'sleep'].includes(e.state)), MIN = 1.0;
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j]; let dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz); if (d >= MIN) continue; if (d < 0.01) { const an = (i * 2.4 + j) % 6.28; dx = Math.cos(an); dz = Math.sin(an); d = 1; }
        const k = Math.min(MIN - d, dt * 2.5) / 2 / d; for (const [e, s] of [[a, -1], [b, 1]]) { const nx = e.pos.x + dx * k * s, nz = e.pos.z + dz * k * s; if (W.navOk(nx, nz)) { e.pos.x = nx; e.pos.z = nz; } } } }
    if (gone) for (const e of gone) { G.scene.remove(e.C.g); E.list.splice(E.list.indexOf(e), 1); }
    G.traps = G.traps.filter(t => { t.cool = Math.max(0, (t.cool || 0) - dt); if (t.dead) { t.off(); if (G.carry && G.carry.t === t) G.carry = null; } return !t.dead; });
    E.nearest = nearest; E.hunting = hunting;
  };
  return E;
}
