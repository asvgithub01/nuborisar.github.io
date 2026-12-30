import { knowsHouse, cellAlive, inLab, proof, escapeKind } from './continuidad.js';
import * as THREE from 'three';
import { branchTex, pineGeo } from './pines.js';
import { A, mat, scatter, canvasTex, glowTex } from './assets.js';
import { buildDani, BODY_YAW } from './dani.js';
import { endingText } from './story.js';
import { WATER_Y } from './world.js';
import { wait, later, mulberry, fbm } from './util.js';

const $ = (id) => document.getElementById(id);


function buildForest() {
  const s = new THREE.Scene(); s.fog = new THREE.FogExp2(0x6e6470, 0.038); const gy = (x, z) => (fbm(x * 0.05, z * 0.05) - 0.5) * 3 * Math.min(1, Math.abs(x) / 6) + (fbm(x * 0.4 + 9, z * 0.4) - 0.5) * 0.25 * Math.min(1, Math.abs(x) / 2.5);
  const sky = new THREE.SphereGeometry(280, 24, 16), col = [], c = new THREE.Color(), p = sky.attributes.position; for (let i = 0; i < p.count; i++) { const h = p.getY(i) / 280; h < 0.12 ? c.setRGB(1.0, 0.46, 0.17).lerp(new THREE.Color(0.24, 0.24, 0.48), Math.max(0, h) / 0.12) : c.setRGB(0.24, 0.24, 0.48).lerp(new THREE.Color(0.02, 0.03, 0.08), Math.min(1, (h - 0.12) / 0.5)); col.push(c.r, c.g, c.b); }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); s.add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
  // Crestas a contraluz: el bosque no termina en una línea recta al fondo del sendero.
  for (let k = 0; k < 3; k++) {
    const ridge = new THREE.PlaneGeometry(260, 32, 512, 1), v = ridge.attributes.position;
    for (let i = 0; i <= 512; i++) {
      const x = v.getX(i);
      v.setY(i, 3 - k * 1.8 + fbm(x * 0.032, 90 + k, 6) * (15 - 3 * k) + fbm(x, k) * 1.4);
    }
    const hill = new THREE.Mesh(ridge, new THREE.MeshBasicMaterial({ color: [0xba8581, 0x916e75, 0x706474][k], fog: false }));
    hill.position.z = -87 + k * 19; s.add(hill);
  }
  s.add(new THREE.HemisphereLight(0xa7bbe0, 0x50342b, 2.3)); const sun = new THREE.DirectionalLight(0xffb372, 3.6); sun.position.set(-14, 9, -22); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -20; sc.right = 20; sc.top = 20; sc.bottom = -20; sc.far = 90; sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.04; s.add(sun, sun.target); s.userData.sun = sun;
  const gg = new THREE.PlaneGeometry(240, 240, 160, 160); gg.rotateX(-Math.PI / 2); const gp = gg.attributes.position; for (let i = 0; i < gp.count; i++) gp.setY(i, gy(gp.getX(i), gp.getZ(i))); gg.computeVertexNormals();
  const gm = mat(A.tex.forest_floor && A.tex.forest_floor.d ? 'forest_floor' : 'forest_leaves_02', 70, 70); const ground = new THREE.Mesh(gg, gm); ground.receiveShadow = true; s.add(ground);
  // sendero de tierra pisada por donde sube Dani, fundido con el suelo en los bordes
  { const n = 120, pos = [], uv = [], colr = [], idx = [], xs = [-1.7, -0.9, 0.9, 1.7], al = [0, 0.85, 0.85, 0];
    for (let i = 0; i <= n; i++) { const z = -50 + i * 1.1, wob = Math.sin(z * 0.21) * 0.25; for (let k = 0; k < 4; k++) { const x = xs[k] * (1 + 0.2 * Math.sin(z * 0.5 + k)) + wob; pos.push(x, gy(x, z) + 0.025, z); uv.push(xs[k] * 0.3, z * 0.3); colr.push(0.49, 0.37, 0.28, al[k]); } if (i < n) for (let k = 0; k < 3; k++) { const a = i * 4 + k; idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); } }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); pg.setAttribute('color', new THREE.Float32BufferAttribute(colr, 4)); pg.setIndex(idx); pg.computeVertexNormals();
    const pm = new THREE.Mesh(pg, mat('gravel_floor_02', 1, 1, { transparent: true, vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); pm.receiveShadow = true; s.add(pm); }
  // árboles: tres coníferas distintas repetidas, más juntas cerca del sendero
  { const rng = mulberry(7), bt = branchTex(), bark = mat('pine_bark', 2, 7), leafM = new THREE.MeshLambertMaterial({ map: bt, alphaTest: 0.42, side: THREE.DoubleSide, color: 0xd0dcc8 }), depthM = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: bt, alphaTest: 0.42 });
    const N = 150, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), tint = new THREE.Color();
    for (let v = 0; v < 3; v++) { const G2 = pineGeo(rng), trunks = new THREE.InstancedMesh(G2.trunk, bark, N), leaves = new THREE.InstancedMesh(G2.leaf, leafM, N); leaves.customDepthMaterial = depthM;
      for (let i = 0; i < N; i++) { const x = (rng() < 0.5 ? -1 : 1) * (3.1 + Math.pow(rng(), 1.7) * 72), z = -45 + rng() * 135, sc2 = 0.75 + rng() * 0.7; e.set((rng() - 0.5) * 0.07, rng() * 6.28, (rng() - 0.5) * 0.07); m.compose(new THREE.Vector3(x, gy(x, z) - 0.25, z), q.setFromEuler(e), new THREE.Vector3(sc2, sc2 * (0.9 + rng() * 0.25), sc2)); trunks.setMatrixAt(i, m); leaves.setMatrixAt(i, m); const k = 0.7 + rng() * 0.5; leaves.setColorAt(i, tint.setRGB(k * (0.9 + rng() * 0.2), k, k * (0.85 + rng() * 0.2))); }
      trunks.castShadow = leaves.castShadow = true; trunks.receiveShadow = true; trunks.frustumCulled = leaves.frustumCulled = false; s.add(trunks, leaves); } }
  // sotobosque escaneado (Poly Haven): helechos, hierba, arbustos, rocas con musgo, tocones y troncos caídos; espeso junto al sendero
  { const r2 = mulberry(21);
    const L = (n, min, max, s0, s1, tilt = 0) => Array.from({ length: n }, () => { const x = (r2() < 0.5 ? -1 : 1) * (min + Math.pow(r2(), 1.5) * (max - min)), z = -38 + r2() * 100; return { x, z, y: gy(x, z) - 0.04, ry: r2() * 6.28, s: s0 + r2() * (s1 - s0), rx: (r2() - 0.5) * tilt, rz: (r2() - 0.5) * tilt }; });
    scatter(s, 'fern_02', L(420, 1.5, 22, 0.9, 1.9)); scatter(s, 'grass_medium_01', L(1100, 1.2, 18, 1.0, 2.2), { shadow: false }); scatter(s, 'shrub_03', L(190, 2.2, 26, 1.2, 2.8));
    scatter(s, 'rock_moss_set_01', L(46, 1.9, 24, 0.5, 2.4, 0.3), { fitSize: true }); scatter(s, 'tree_stump_01', L(14, 2.4, 16, 0.8, 1.3)); scatter(s, 'dead_tree_trunk', L(10, 3, 16, 1.2, 1.9)); scatter(s, 'dry_branches_medium_01', L(60, 1.2, 14, 0.8, 1.5)); }
  // Sotobosque por bandas: no enviar al GPU las plantas detrás del travelling ni las tapadas por bruma.
  const bands = s.children.filter(o => o.isInstancedMesh && o.userData.windowZ);
  s.userData.cull = z => { for (const o of bands) o.userData.windowZ(z); };
  const shade = glowTex();
  s.userData.contacts = ['footR', 'footL'].map(key => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.7), new THREE.MeshBasicMaterial({
      map: shade, color: 0x170c08, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 2; s.add(m); return { m, key };
  });
  // rayos de sol entre los troncos y polvo en suspensión
  { const r3 = mulberry(5), rt = canvasTex(64, 256, (g, w, h) => { for (let i = 0; i < 9; i++) { const x = r3() * w, wd = 3 + r3() * 12, gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.25, 'rgba(255,255,255,' + (0.25 + r3() * 0.5) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x, 0, wd, h); } g.globalCompositeOperation = 'destination-in'; const e2 = g.createLinearGradient(0, 0, w, 0); e2.addColorStop(0, 'rgba(0,0,0,0)'); e2.addColorStop(0.5, 'rgba(0,0,0,1)'); e2.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = e2; g.fillRect(0, 0, w, h); });
    const rm = new THREE.MeshBasicMaterial({ map: rt, color: 0xffb070, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), dir = new THREE.Vector3(-14, 9, -22).normalize(), q0 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), q1 = new THREE.Quaternion();
    for (let i = 0; i < 14; i++) { const ray = new THREE.Mesh(new THREE.PlaneGeometry(1.2 + r3() * 2, 26), rm); ray.quaternion.copy(q0).multiply(q1.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (r3() - 0.5) * 1.2)); const x = (r3() < 0.5 ? -1 : 1) * (4 + r3() * 12), z = -30 + r3() * 80; ray.position.set(x, 0, z).addScaledVector(dir, 9); s.add(ray); }
    const n = 900, dp = new Float32Array(n * 3); for (let i = 0; i < n; i++) { dp[i * 3] = (r3() - 0.5) * 16; dp[i * 3 + 1] = 0.2 + r3() * 3.2; dp[i * 3 + 2] = -22 + r3() * 75; } const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    const dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: glowTex(), color: 0xffc890, size: 0.043, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); dust.frustumCulled = false; s.add(dust); s.userData.dust = dust; }
  const fill = new THREE.PointLight(0xdfe6f2, 3.0, 3.5, 1.5); s.add(fill); s.userData.fill = fill; return s;
}

import { reels } from './moon-script.js';
export function setupCutscenes(G) {
  const cam = G.camera, AU = G.audio, av = buildDani(A.dani.buf, A.dani.tex, A.dani.rig, A.dani.boca); G.avatar = av; const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  let subTok = 0;
  /* las frases van en fila: hasta que no acaba una no empieza la siguiente (Dani no se pisa a sí mismo) */
  let sayQ = Promise.resolve(), sayN = 0;
  G.say = (text, o = {}) => { sayN++; const p = sayQ.then(() => say1(text, o)).finally(() => { sayN--; }); sayQ = p.catch(() => { }); return p; };
  const say1 = async (text, { who = 'DANI', whisper = false, hold = 250, pitch, rate, clip } = {}) => {
    if (G.skip) return; const tok = ++subTok; $('subs').innerHTML = (who ? `<span class="who">${who}:</span>` : '') + text; $('subs').style.opacity = 1; av.talk = 1; G.speaker = who;
    await AU.speak(text.replace(/<[^>]+>/g, '').replace(/\([^)]*\)/g, ''), { whisper, clip, ...(pitch ? { pitch } : {}), ...(rate ? { rate } : {}), ...(who === 'SHERIFF' ? { voz: 'sheriff' } : {}) }); av.talk = 0; G.speaker = null; if (G.skip) return; await wait(hold); if (tok === subTok) $('subs').style.opacity = 0;
  };
  G.bark = (text) => { if (sayN >= 2) return; G.say(text, { whisper: true }); };   // si ya hay dos frases esperando, el comentario suelto se pierde: llegaría tarde
  const phoneUI = (on, rec = 'REC', tr = '') => { $('phone').classList.toggle('hide', !on); $('rectxt').textContent = rec; $('phtr').innerHTML = tr; $('chat').innerHTML = ''; };
  const chat = (name, msg) => { const d = document.createElement('div'); d.innerHTML = `<b>${name}</b>${msg}`; $('chat').appendChild(d); while ($('chat').children.length > 5) $('chat').firstChild.remove(); };

  // cámara de selfie: delante de la cara, mirando hacia atrás
  const rig = { dist: 0.78, side: 0.1, up: 0.07, shake: 1, drop: 0, pan: 0, third: null };
  function selfieCam(time) {
    av.head(v1); if (rig.third) { cam.position.copy(rig.third); cam.lookAt(0, 1.06, 5.65); cam.updateMatrixWorld(true); av.stick(null); return; } const ry = av.g.rotation.y, fx = Math.sin(ry), fz = Math.cos(ry);
    cam.position.set(v1.x + fx * rig.dist + fz * rig.side + Math.sin(time * 1.7) * 0.012 * rig.shake, v1.y + rig.up + Math.sin(time * 2.3) * 0.01 * rig.shake + rig.drop, v1.z + fz * rig.dist - fx * rig.side + Math.cos(time * 1.3) * 0.012 * rig.shake);
    cam.rotation.order = 'YXZ'; cam.lookAt(v1.x - fz * 0.04 - fx * rig.pan, v1.y + 0.02 + rig.drop * 0.5 - rig.pan * 0.06, v1.z + fx * 0.04 - fz * rig.pan); cam.rotation.z += Math.sin(time * 0.9) * 0.02 * rig.shake + (Math.random() - 0.5) * G.player.shake * 0.1; cam.updateMatrixWorld(true); av.stick(cam);
  }
  let selfieUpd = null;
  // Ocultar también a los actores reales, incluidos los que acaban de cargar.
  // Restaurar solo lo que era visible: no revelar emboscadas ni actores lejanos.
  const hiddenForVideo = new Set();
  function hideCast() {
    const hide = ({ C, actor }) => {
      const g = (C || actor).g;
      if (g.visible) { hiddenForVideo.add(g); g.visible = false; }
    };
    G.enemies.list.forEach(hide);
    G.twist?.pack.forEach(hide);
  }
  G.selfieStart = (scene, nv, facing) => { const P = G.player; av.base = scene === G.scene ? Math.max(0.7, G.fear || 0) : 0; av.setGore(G.state === 'intro' ? 0 : Math.min(1, (G.flags.gore || 0) + P.bites * 0.12)); G.selfie = true; G.selfieNV = nv; $('game').classList.add('hide'); P.frozen = true; P.vm.visible = false; scene.add(av.g); if (nv) hideCast(); if (scene === G.scene) { av.g.position.set(P.pos.x, G.world.floorY(P.pos.x, P.pos.z), P.pos.z); av.g.rotation.y = facing; } G.post.u.uNV.value = nv ? 1 : 0; av.mesh.material.color.setScalar(nv ? 0.42 : 1); G.post.u.uSelfie.value = 1; cam.fov = scene === G.scene ? 76 : 68; rig.pan = scene === G.scene ? 2.2 : 0; rig.side = scene === G.scene ? 0.34 : 0.1; av.camYaw = scene === G.scene ? 0.42 : 0; av.base = scene === G.scene ? 0.8 : 0; av.mood = av.base; cam.updateProjectionMatrix(); selfieUpd = (dt, time) => { if (scene.userData.advance) scene.userData.advance(dt);
      if (nv) hideCast();
      av.tick(dt, time); selfieCam(time); }; G.updaters.add(selfieUpd); };
  G.selfieEnd = () => { G.updaters.delete(selfieUpd); for (const g of hiddenForVideo) g.visible = true; hiddenForVideo.clear(); av.stick(null); av.g.removeFromParent(); G.selfie = false; G.selfieNV = false; if (G.state !== 'intro') $('game').classList.remove('hide'); G.player.frozen = false; G.post.u.uNV.value = 0; G.post.u.uSelfie.value = 0; cam.fov = 72; cam.updateProjectionMatrix(); phoneUI(false); av.fear = 0; av.look = 0; rig.pan = 0; };
  const soundAt = (x, z) => new THREE.Vector3(x, G.world.floorY(x, z) + 1, z);
  const tween = (dur, fn) => new Promise(res => { let t = 0; const u = (dt) => { t += dt / dur; fn(Math.min(1, t), dt); if (t >= 1 || G.skip) { G.updaters.delete(u); res(); } }; G.updaters.add(u); });
  const fade = (to, dur = 1) => { const from = G.post.u.uFade.value; return tween(dur, t => G.post.u.uFade.value = from + (to - from) * t); };
  G.fade = fade;

  // El mismo pozo por el que luego se asoma Blackwood. El móvil rota mirando
  // a la boca del pozo; los cascotes siguen arcos propios y adelantan al móvil.
  async function phoneFall() {
    const W = G.world, h = W.hole, P = G.player, u = G.post.u;
    G.selfie = true; P.frozen = true; G.post.setScene(G.scene); AU.setReverb(0.65);
    cam.fov = 88; cam.updateProjectionMatrix();
    const rng = mulberry(872), tmp = new THREE.Object3D();
    const bits = Array.from({length: 37}, () => ({
      angle: rng()*6.28, radius: 0.25+rng()*0.79, size: 0.022+0.086*rng(),
      speed: rng()*1.7, delay: rng()*0.38, spin: rng()*11 - 5
    }));
    const debris = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1),
      new THREE.MeshStandardMaterial({color: 0x56493d, roughness: 1}), bits.length);
    debris.frustumCulled = false; G.scene.add(debris);
    const bottom = W.floorY(h.x+2.55, h.z+0.5)+0.23;
    await tween(1.34, t => {
      const a = t * t, y = h.y1 - 0.24 - (h.y1 - 0.24 - bottom) * a;
      cam.position.set(h.x + 0.13 + 2.42*a, y, h.z + 0.5*t);
      cam.lookAt(h.x-0.18, h.lip+0.6, h.z-0.6);
      cam.rotateZ(-0.72 - t*2.35); cam.rotateX(0.48*(1-t)**4 - 0.58*a*a);
      u.uGlitch.value = Math.max(0, 0.94 - t*7);
      bits.forEach((b,i) => {
        const k = Math.max(0, t-b.delay), r = b.radius + k*b.speed;
        tmp.position.set(h.x+r*Math.sin(b.angle), h.lip - k*k*10.6 - k*b.speed, h.z+r*Math.cos(b.angle));
        tmp.rotation.set(k*b.spin, b.angle + 6*k, k*5);
        tmp.scale.set(b.size, b.size*0.52, b.size*0.82); tmp.updateMatrix();
        debris.setMatrixAt(i,tmp.matrix);
      });
      debris.instanceMatrix.needsUpdate = true;
    });
    if (!G.skip) {
      AU.play('thud'); AU.play('rockfall', { vol: 0.73 });
      const hit = cam.quaternion.clone();
      await tween(0.52, t => {
        cam.position.y = bottom + 0.24*Math.sin(t*Math.PI)*(1-t);
        cam.quaternion.copy(hit); cam.rotateX(-0.48*Math.sin(5*t)); cam.rotateZ(0.82*t);
        u.uGlitch.value = Math.max(0, 1 - t*2.8);
        u.uFade.value = Math.min(1, t*1.35 + 0.7*Math.exp(-14*t));
      });
    }
    G.scene.remove(debris); debris.geometry.dispose(); debris.material.dispose(); debris.dispose();
    G.selfieEnd();
  }

  // ================= INTRO =================
  G.intro = async () => {
    G.state = 'intro'; G.skip = false; $('skip').classList.remove('hide'); const P = G.player, F = buildForest(); G.post.setScene(F); G.post.bloom.strength = 0.25; G.post.u.uFade.value = 1;
    av.distance = 0; av.g.position.set(0, 0.026, 0); av.g.rotation.y = 0; G.selfieStart(F, false, 0); phoneUI(true, 'EN DIRECTO', '👁 1.248<br>RASTRO OCULTO'); const stopAmb = AU.forestAmbience(); AU.setReverb(0.12);
    F.userData.advance = dt => {
      av.distance += dt * 1.08; av.g.position.z = av.distance;
    };
    let footfall = 0;
    const walk = (dt, time) => {
      if (rig.third) for (const { m, key } of F.userData.contacts) {
        av.bones[key].getWorldPosition(m.position);
        m.material.opacity = Math.max(0, 0.82 - 5 * (m.position.y - 0.185));
        m.position.y = 0.035;
      }
      F.userData.cull(av.distance);
      if (av.distance >= footfall) {
        AU.play('step', { vol: rig.third ? 0.2 : 0.09, p: 0.84 + Math.random() * 0.1 });
        footfall += 0.61;
      }
      F.userData.fill.position.copy(cam.position); F.userData.sun.target.position.copy(av.g.position); F.userData.sun.position.set(av.g.position.x - 14, 9, av.g.position.z - 22); F.userData.dust.position.y = Math.sin(time * 0.3) * 0.15;
    };
    G.updaters.add(walk);
    const chats = [['lobo_77', 'primeroooo'], ['MartaExplora', 'ese bosque da mal rollo'], ['xX_Kevin_Xx', 'sube el brillo bro'], ['anita.trek', '¿y si te sale un oso?'], ['ElTioDelMonte', 'por ahí no sube nadie'], ['paula_vlc', 'detrás de ti jajaja'], ['lobo_77', 'se va a caer fijo'], ['MartaExplora', 'en serio, vuelve'], ['Rastreador404', 'LIKE si pasa la noche'], ['ElTioDelMonte', 'el suelo ahí está hueco']]; let ci = 0; const stopChat = later(() => { if (ci < chats.length && G.state === 'intro') chat(...chats[ci++]); }, 3300, true);
    // plano general: Dani sube andando por el bosque antes de ponerse a grabar
    av.walk = 1;
    if (!G.skip) { rig.third = new THREE.Vector3(1.15, 1.02, 9.18); F.userData.fill.distance = 11; F.userData.fill.intensity = 11; av.g.rotation.y = -BODY_YAW; av.headYaw = BODY_YAW * 0.85; G.post.u.uSelfie.value = 0; $('phone').classList.add('hide'); cam.fov = 51; cam.updateProjectionMatrix();
      await fade(0, 1.5); await tween(4.6, () => { }); await fade(1, 0.5); rig.third = null; for (const { m } of F.userData.contacts) m.visible = false;
      F.userData.fill.distance = 3.5; F.userData.fill.intensity = 1.45; av.g.rotation.y = 0; av.headYaw = 0; G.post.u.uSelfie.value = 1; $('phone').classList.remove('hide'); cam.fov = 68; cam.updateProjectionMatrix(); }
    await fade(0, G.skip ? 2 : 0.6); av.wave = 1;
    await G.say('¡Muy buenas, rastreadores! Aquí Dani, y esto es… RASTRO OCULTO.'); av.wave = 0;
    await G.say('Estamos en los montes Apalaches, Virginia Occidental. Cientos de personas desaparecidas en estos bosques. Sin rastro. Sin explicación.');
    await G.say('Pues hoy vamos a encontrar una. Una explicación, digo.');
    await G.say('Y vengo preparadísimo, ¿eh? Mochila de sesenta litros: tienda de campaña, linterna, mechero, botiquín, casco…');
    if (!G.skip) AU.play('bell');
    await G.say('…y kit antiosos completo. Espray de pimienta y esta campanita, que los espanta con el ruido. Cuanto más ruido, mejor.');
    await G.say('Dicen en el pueblo que por esta ladera no sube nadie desde hace años. Que el suelo «se traga a la gente». Ya. Claro.');
    if (!G.skip) { const p = G.say('Dadle a like si queréis que pase aquí la noche y os—'); await tween(2.6, () => {}); }
    // La tierra cede. El móvil pierde el encuadre antes de separarse de Dani.
    stopChat(); AU.hush(); subTok++; $('subs').style.opacity = 0;
    G.updaters.delete(walk); F.userData.advance = null; av.walk = 0; av.wave = 0;
    if (!G.skip) {
      AU.play('crack'); chat('paula_vlc', '¿¿QUÉ HA SIDO ESO??');
      av.fear = 1; av.look = -0.5;
      await tween(0.42, t => {
        rig.shake = 1 + 3 * t; rig.drop = 0.13 * Math.sin(t * Math.PI);
        av.g.position.y = 0.026 - 0.19 * t * t;
      });
      $('subs').innerHTML = '<span class="who">DANI:</span>¿Qué—?'; $('subs').style.opacity = 1;
      AU.play('rockfall', { vol: 0.42 });
      await tween(0.31, t => {
        const a = t*t;
        rig.pan = -0.52 * a; rig.drop = 0.55 * a;
        av.g.rotation.x = 0.28 * t; av.g.position.y = -0.164 - a * 0.55;
        cam.rotateZ(-0.74 * a); cam.rotateX(0.65 * a);
        G.post.u.uGlitch.value = a * a;
      });
    }
    $('subs').style.opacity = 0; stopAmb(); G.selfieEnd(); av.g.rotation.x = 0;
    rig.shake = 1; rig.drop = 0;
    if (!G.skip) await phoneFall();
    G.post.u.uFade.value = 1; G.post.u.uGlitch.value = 0; P.shake = 0;
    // en la cueva
    G.post.setScene(G.scene); G.post.bloom.strength = 0.35; AU.setReverb(0.55); AU.startAmbience(); G.state = 'intro';
    if (!G.skip) {
      $('subs').style.opacity = 1; $('subs').innerHTML = '<i>(tos)</i>'; AU.play('cough'); await tween(1.1, () => {});
      await G.say('Ay… ay, ay, ay. Estoy… estoy entero. Creo.', { whisper: true });
      await G.say('No veo nada. Nada de nada. Espera… la cámara delantera del móvil tiene infrarrojos. Solo esa. Y la pantalla, apagada, que la luz me delata: os grabo sin ver lo que sale.', { whisper: true });
      AU.play('beep');
      G.selfieStart(G.scene, true, Math.PI / 2); phoneUI(true, 'REC · IR', 'SIN COBERTURA<br>🔋 65%'); av.fear = 1; G.post.u.uGlitch.value = 1; await fade(0, 0.4); G.post.u.uGlitch.value = 0;
      await G.say('Vale. Vale, vale, vale. He caído por lo menos quince metros. El agujero está ahí arriba.', { whisper: true });
      await G.say('La cámara sigue grabando, eso es bueno. Si alguien llega a ver esto: estoy en la ladera norte de Hollow Creek, y—', { whisper: true });
      AU.play('click', { pos: soundAt(27.6, 97.6), vol: 1 }); await wait(500); G.post.u.uGlitch.value = 0.6;
      await G.say('…¿Habéis oído eso?', { whisper: true });
      AU.play('tension'); await tween(0.5, t => av.look = t * 1.1); await wait(700); AU.play('sting', { vol: 0.8 }); AU.play('screech', { pos: soundAt(28.6, 104), vol: 0.7 }); G.post.u.uGlitch.value = 1; P.shake = 0.8; await wait(450);
      G.post.u.uFade.value = 1; G.selfieEnd(); G.post.u.uGlitch.value = 0; await wait(1500);
    }
    $('skip').classList.add('hide'); G.skip = false; subTok++; $('subs').style.opacity = 0; G.startPlay(true);
  };

  // ================= SELFIES =================
  // dirección más despejada alrededor de un punto (para tener fondo detrás del youtuber)
  const freeLen = (x, z, a, max = 14) => { const W = G.world, dx = Math.sin(a), dz = Math.cos(a); let s = 0.5; for (; s < max; s += 0.5) { const px = x + dx * s, pz = z + dz * s; if (W.dist(px, pz) < 0.5 || W.blocked(px, pz, 0.3)) break; } return s - 0.5; };
  const openDir = (x, z) => { let best = 0, bl = -1; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, l = freeLen(x, z, a) + Math.min(2, freeLen(x, z, a + 0.3) + freeLen(x, z, a - 0.3)) * 0.25; if (l > bl) { bl = l; best = a; } } return best; };
  const VL = {};
  for(const [index,reel] of reels.entries()){
    VL[reel.id]=async({whisper})=>{
      phoneUI(true,'REC · '+String(index+1).padStart(2,'0')+' / 08',reel.title.toUpperCase()+'<br>IR · '+Math.floor(G.player.phone)+'%');
      const [first,second]=reel.lines;
      const city=index===2||index===3;
      av.base=[.56,.52,.33,.41,.54,.73,.85,.58][index];
      rig.shake=index===6?2.45:.73;
      av.look=city?-.34:.03;
      await whisper(first[2],{clip:first[0],hold:90});
      if(G.skip)return;
      // Dani deja de posar y enseña lo que ha visto por encima del hombro.
      await tween(city?1.18:.56,u=>{
        const f=u*u*(3-2*u);
        av.look=(city?-.34:.03)+f*(city?-.72:index===7?-.32:.39);
        rig.pan=2.2+(city?1.6:-1.35)*f;
        rig.side=.34+(city?.15:-.14)*f;
        rig.drop=(city?.17:index===7?-.13:0)*f;
      });
      if(G.skip)return;
      av.fear=index===7?.49:.84;
      await whisper(second[2],{clip:second[0]});
    };
  }
  VL.lunaLibre=async({whisper})=>whisper('Quiero salir de aquí. Por favor. Quiero salir de aquí.');
  // Nunca desplazar al jugador fuera de su escondite para hacer la foto.
  function frameMoon(P,W,reel){
    const target=reel?.back;
    const a=target?Math.atan2(target[0]-P.pos.x,-target[1]-P.pos.z):P.yaw;
    for(let i=0;i<24;i++){
      const b=a+Math.ceil(i/2)*(i%2?-1:1)*Math.PI/12;
      const x=P.pos.x-Math.sin(b)*.78-Math.cos(b)*.42;
      const z=P.pos.z-Math.cos(b)*.78+Math.sin(b)*.42;
      if(W.clear(P.pos.x,1.56,P.pos.z,x,1.64,z,.16))return b;
    }
    return a;
  }
  G.vlog = async (id,preview=false) => {
    if (G.state !== 'play' || G.selfie || !VL[id]) return; const P = G.player, W = G.world;
    const moon=G.moon,wasNV=P.nv;
    if (moon && !preview && id !== 'free' && id!=='lunaLibre' && !G.flags['vlog_'+id]) { G.flags['vlog_' + id] = true; G.vlogs++; } G.state = 'vlog'; G.skip = false; P.nv = false; AU.play('beep');
    // "detrás" = hacia donde hay más cueva (o un punto concreto)
    let back = moon ? frameMoon(P,W,reels.find(r=>r.id===id)) : openDir(P.pos.x, P.pos.z);
    const filmLab=id==='lab'||(id==='free' && !moon && inLab(G));
    const filmBody=G.flags.sheriff && G.twist?.body && P.pos.distanceTo(G.twist.body.position)<4;
    if (filmLab && Math.hypot(P.pos.x - W.cell.spawn.x, P.pos.z - W.cell.spawn.z) < 9) back = Math.atan2(W.cell.spawn.x - P.pos.x, W.cell.spawn.z - P.pos.z);
    if (id === 'water') { let bd = 1e9; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; for (let d = 2.5; d < 7; d += 0.5) { const x = P.pos.x + Math.sin(a) * d, z = P.pos.z + Math.cos(a) * d; if (W.dist(x, z) < 0.6) break; if (W.inWater(x, z) && W.floorY(x, z) < WATER_Y - 0.35) { if (d < bd) { bd = d; back = a; } break; } } } }
    if (id === 'sheriff' || (id==='free' && filmBody)) back = Math.atan2(G.twist.BP.x - P.pos.x, G.twist.BP.z - P.pos.z);
    const facing = back + Math.PI, bx = Math.sin(back), bz = Math.cos(back), L = freeLen(P.pos.x, P.pos.z, back);
    // si la cámara quedaría dentro de la pared, el youtuber da un paso hacia el hueco
    for (let k = 0; !moon && k < 6 && (W.dist(P.pos.x - bx * 0.95, P.pos.z - bz * 0.95) < 0.35 || W.blocked(P.pos.x - bx * 0.95, P.pos.z - bz * 0.95, 0.2)); k++) { if (W.blocked(P.pos.x + bx * 0.25, P.pos.z + bz * 0.25)) break; P.pos.x += bx * 0.25; P.pos.z += bz * 0.25; }
    // Las pistas sonoras siguen en el espacio, sin crear figurantes ni mover enemigos.
    const at = (d, s = 0) => {
      d = Math.min(d, Math.max(1.2, L - 0.4));
      return soundAt(P.pos.x + bx * d + bz * s, P.pos.z + bz * d - bx * s);
    };
    const whisper = (t, o = {}) => G.say(t, { whisper: true, ...o });
    G.selfieStart(G.scene, true, facing); phoneUI(true, 'REC · IR', `SIN COBERTURA<br>🔋 ${P.phone | 0}%`); $('skip').classList.remove('hide'); G.post.u.uGlitch.value = 0.7; const stopGlitch = later(() => G.post.u.uGlitch.value = 0, 350);
    const ctx = { P, W, at, whisper, end: null };
    let finished=false;
    try { await VL[id](ctx); finished=!G.skip; } catch (e) { console.error(e); }
    stopGlitch(); AU.hush(); subTok++; $('subs').style.opacity = 0; G.post.u.uGlitch.value = 0; av.fear = 0; av.look = 0; $('skip').classList.add('hide');
    G.selfieEnd(); G.state = 'play'; G.skip = false;
    rig.shake=1;rig.drop=0;
    if(moon){
      P.nv=wasNV;if(!preview)moon.recorded(id);
    }else{
      if(!preview) {
        P.phone=Math.max(0,P.phone-3);
        if(finished) {
          if(id==='free') {
            if(filmLab || filmBody) G.flags.filmedEvidence=true;
          } else if(!G.flags['vlog_'+id]) { G.flags['vlog_'+id]=true; G.vlogs++; }
          G.afterVlog(id);
        }
        ctx.end?.();
      }
    }
    G.lock();
  };

  VL.camp = async ({ at, whisper }) => {
    await whisper('Vale, gente. Mirad esto. Un campamento de espeleólogos del 87. Nadie volvió a por sus cosas.');
    await whisper('El diario habla de unas criaturas ciegas que cazan por el oído. Blancas. Rápidas.'); if (!G.skip) AU.play('click', { pos: at(7, -1) });
    const f=G.flags;
    if(!f.first && !f.heard && !f.kills && !G.player.bites && !f.zone_z_nest) await whisper('…Ya. Seguro que es una leyenda local para asustar a los novatos.');
    await whisper('Voy a seguir. Tiene que haber otra salida.', { hold: 0 });
  };

  VL.rock = async ({ at, whisper }) => {
    await whisper('A ver, calma. Calma. Tengo agua, tengo luz, tengo batería en el móvil. Solo hay que encontrar otra salida y—');
    if (!G.skip) { AU.play('click', { pos: at(6, -1), vol: 1 }); G.post.u.uGlitch.value = 0.5; await wait(1500); G.post.u.uGlitch.value = 0; }
    av.fear = 1; await whisper('…Ahí hay algo. Me están escuchando.');
    if (!G.skip) { AU.play('tension'); await wait(900); AU.play('click', { pos: at(4, 1), p: 0.8 }); await wait(2600); }
    await whisper('(apenas un hilo de voz) Me callo. Me callo ya.', { hold: 0 });
  };

  VL.water = async ({ at, whisper }) => {
    if(!knowsHouse(G.flags)) await whisper('El guardabosques llegó hasta aquí. Tenía la llave de una casa. ¿Qué casa? Estamos a quince metros bajo tierra.');
    await whisper('Y fijaos en el agua. Está quieta. Negra. No se ve el fondo. Cualquier cosa podría estar ahí metida y—');
    if (!G.skip) { AU.play('drip', { pos: at(4.2, 0.7), vol: 1 }); await wait(900); }
    await whisper('…¿Eso ha sido una gota?');
    await whisper('Nada. No hay nada. Estoy hablando solo. Sigo.', { hold: 0 });
  };

  VL.nest = async ({ at, whisper }) => {
    await whisper('Huesos. No pises los huesos. Y esos… esos están dormidos.');
    await whisper('Voy a pasar sin respirar. Si alguno se despierta, este vídeo va a ser muy cor—', { hold: 0 });
    if (!G.skip) { AU.play('sniff', { pos: at(3) }); av.fear = 1; await wait(600); }
  };

  VL.house = async ({ at, whisper }) => {
    await whisper('Una casa. Hay una CASA aquí abajo. Con su sofá, su tele y sus fotos de familia.');
    if (!G.skip) AU.play('door', { pos: at(5, 0.5), vol: 0.6 });
    if(!G.notesRead.includes('martha') && !G.notesRead.includes('buzon')) await whisper('Esto ya no tiene ninguna gracia. Alguien vivía aquí. Alguien cuidaba de… de lo que sea que hay fuera.'); av.fear = 1;
    await whisper('Si salgo de esta, os juro que—', { hold: 0 });
  };

  VL.lab = async (c) => { const { P, W, whisper } = c;
    const reds = W.sources.filter(s => s.on && s.color.r > 0.9 && s.color.g < 0.2); reds.forEach(s => s.on = false);
    const locked=cellAlive(G);
    await whisper('Son ellos. Los desaparecidos son ELLOS.');
    if (locked) await whisper('Y eso de ahí detrás… eso de la celda sigue vivo. Lleva años ahí. Me está escuchando ahora mismo.');
    await whisper('Me voy. Me voy ya.', { hold: 0 });
    if (locked && !G.skip) { AU.play('click', { pos: W.cell.spawn }); await wait(550); AU.play('bang', { pos: W.cell.spawn }); P.shake = 0.6; G.post.u.uGlitch.value = 0.8; av.fear = 1; await wait(900); G.post.u.uGlitch.value = 0; }
    reds.forEach(s => s.on = true);
    if(locked) c.end=()=>G.specimenBreak(0);
  };

  VL.mine = async ({ at, whisper }) => {
    await whisper('Si este vídeo llega arriba, es que lo he conseguido. Y si no… que alguien se lo enseñe a mi madre. Sin los tacos.');
    if (!G.skip) AU.play('farclick', { pos: at(9), vol: 1 });
    await whisper('Y están muy cerca, ¿verdad? Lo noto en vuestros comentarios. Ah, no. Que no hay cobertura.'); av.fear = 1;
    if (!G.skip) { AU.play('click', { pos: at(4, 1) }); await tween(0.5, t => av.look = t); }
    await whisper('(sin voz) …Están todos.', { hold: 0 });
  };

  // tras el sheriff: Dani cuenta, todavía temblando, que los que le han salvado son los monstruos
  VL.sheriff = async ({ whisper }) => {
    av.fear = 0.6; await whisper('Gente… sigo vivo. No sé cómo, pero sigo vivo. Todavía no puedo creerlo.');
    await whisper('Pedí ayuda y vino el sheriff. Pero no venía a sacarme: venía a pegarme un tiro.');
    if(G.twist.body && G.player.pos.distanceTo(G.twist.body.position)<5) await whisper('¿Veis eso de ahí detrás? Eso era él. Se lo han comido delante de mí.');
    av.fear = 0.3;
    if(G.flags.readLab || G.notesRead.includes('blackwood')) await whisper('Me han salvado. Los de aquí abajo. Los que el sheriff y su familia llevan doscientos años escondiendo. Los que se supone que son los monstruos.');
    else await whisper('Me han salvado la vida. Los monstruos me han salvado la vida.');
    await whisper('Tiene algo de poético, peñita, aunque la verdad no sé si me han salvado o si es que yo era el siguiente. Me da igual.');
    if(!G.flags.noArms && G.taken.has('p_sh_pistola') && G.flags.shLight) await whisper('Ahora tengo su revólver, su linterna y una razón para salir. Esto lo tiene que ver todo el mundo.', { hold: 0 });
  };

  VL.free = async ({ whisper }) => {
    // Hasta doblar M1-01…05, usar solo susurros que ya tienen ambas voces.
    const VLOG_LIBRE = ['Me tiemblan las manos. No me paran de temblar las manos.', 'Quiero salir de aquí. Por favor. Quiero salir de aquí.', 'Voy a seguir. Tiene que haber otra salida.', '…¿Habéis oído eso?', 'Si salgo. Primero hay que salir, Dani.'];
    await whisper(VLOG_LIBRE[Math.random() * VLOG_LIBRE.length | 0]);
  };

  // ================= FINALES =================
  G.ending = async (kind) => {
    if (G.state === 'ending') return; G.state = 'ending'; document.exitPointerLock?.(); AU.hush(); G.player.frozen = true; await fade(1, kind === 'muerte' ? 2.5 : 1.5); AU.stopAmbience(); AU.hbRate = 0;
    const [title, text] = G.moonEnd?.(kind,G) || endingText(kind,G.variant,{
      sheriff:G.flags.sheriff, phone:G.player.phone, blast:G.flags.blast,
      proof:proof(G.flags,G.notesRead)
    }); const key = kind; let seen = []; try { seen = JSON.parse(localStorage.getItem('edlt_endings') || '[]'); } catch (e) { } if (!G.test && !seen.includes(key)) { seen.push(key); localStorage.setItem('edlt_endings', JSON.stringify(seen)); }
    $('game').classList.add('hide'); $('etitle').textContent = title; $('etext').textContent = text;
    if(kind==='oscuras'){
      const split=text.lastIndexOf('\n\n');
      const tail=document.createElement('span');tail.className='lastPull';tail.textContent=text.slice(split+2);
      $('etext').textContent=text.slice(0,split);$('etext').append(tail);
      $('etext').addEventListener('animationend',()=>AU.play('cord'),{once:true});
    }
    $('ecount').textContent = G.test ? 'MODO PRUEBA · NO SE GUARDA EL FINAL' : `FINALES DESCUBIERTOS: ${seen.length} DE 6`; G.endKind = kind; G.scoreEnd?.(kind);   /* puntuación y logros: puntos.js */ $('breload').classList.toggle('hide', !(kind === 'muerte' && localStorage.getItem('edlt_save'))); $('ending').classList.remove('hide'); AU.play('tension');
  };
  G.die = async () => { AU.play('sting'); AU.play('screech'); await wait(600); G.ending('muerte'); };
  G.choice = (text, opts) => { G.state = 'choice'; document.exitPointerLock?.(); $('chtext').textContent = text; $('chbtns').innerHTML = ''; for (const o of opts) { const b = document.createElement('button'); b.className = 'btn'; b.textContent = o.label; b.onclick = () => { $('choice').classList.add('hide'); G.state = 'play'; o.fn ? o.fn() : G.lock(); }; $('chbtns').appendChild(b); } $('choice').classList.remove('hide'); };
  G.escape = async (kind) => {
    G.state = 'cut'; G.player.frozen = true; G.world.lift.start(G); AU.play('elevator'); G.player.shake = 0.3; await G.say(kind === 'sellar' ? 'Mecha encendida. Sube, sube, sube…' : 'Vamos. Vamos, vamos, arriba…', { whisper: true }); await fade(1, 3);
    if (kind === 'sellar') { await wait(1200); AU.play('boom'); await wait(2500); } else await wait(1500);
    G.flags.blast=kind==='sellar';
    G.state = 'play'; G.ending(escapeKind(kind,G.player.bites));
  };
}
