import * as THREE from 'three';
import { seep } from './seep.js';

// Sangre: salpicaduras que saltan con cada golpe, manchas que quedan en el suelo, charco bajo los muertos y gotas en la pantalla.
export function makeGore(G) {
  const W = G.world, scene = G.scene, drops = [], decals = [], pools = [], MAXD = 110;
  let trace;
  const dm = new THREE.MeshStandardMaterial({ color: 0x5a0505, roughness: 0.25, metalness: 0 }), dg = new THREE.SphereGeometry(0.02, 5, 4);
  for (let i = 0; i < 80; i++) { const m = new THREE.Mesh(dg, dm); m.visible = false; m.frustumCulled = false; scene.add(m); drops.push({ m, v: new THREE.Vector3(), on: false }); }
  // mancha irregular: varios círculos solapados con gotas sueltas alrededor
  const tex = (seed) => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; c.fillStyle = '#fff';
    for (let i = 0; i < 9; i++) { const a = R() * 6.28, d = R() * 22; c.beginPath(); c.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 12 + R() * 20, 0, 6.28); c.fill(); }
    for (let i = 0; i < 16; i++) { const a = R() * 6.28, d = 34 + R() * 26; c.beginPath(); c.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 1.5 + R() * 4.5, 0, 6.28); c.fill(); }
    const t = new THREE.CanvasTexture(cv); return t; };
  const mats = [11, 37, 91].map((sd) => new THREE.MeshStandardMaterial({ color: 0x3c0303, alphaMap: tex(sd), transparent: true, roughness: 0.4, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
  const splat = (x, z, s, pool=false) => {
    if(trace && Math.hypot(x-trace.x,z-trace.z)<1.55 && !pool)s*=.29;
    let d; if (decals.length >= MAXD) { d = decals.shift(); } else { d = new THREE.Mesh(pg, mats[decals.length % 3]); d.receiveShadow = true; scene.add(d); }
    d.material = mats[(Math.random() * 3) | 0]; d.position.set(x, W.floorY(x, z) + 0.012 + s * 0.02, z); d.rotation.y = Math.random() * 6.28; d.scale.set(s, 1, s); d.visible = true; decals.push(d); return d; };
  const scr = document.createElement('div'); scr.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:6;opacity:0;transition:opacity .08s'; document.body.appendChild(scr); let scrT = 0;
  const o = {
    sheriff(x,z,settled){trace=seep(W,x,z,settled);},
    // chorro desde pos hacia (dx, dz): n gotas
    burst(pos, dx, dz, n = 14, sp = 3.2) { let k = 0; for (const d of drops) { if (d.on) continue; if (k++ >= n) break; d.on = true; d.m.visible = true; d.m.position.copy(pos); const a = Math.random() * 6.28, r = Math.random() * 1.6; d.v.set(dx * sp * (0.3 + Math.random()) + Math.cos(a) * r, 1.2 + Math.random() * 3.2, dz * sp * (0.3 + Math.random()) + Math.sin(a) * r); d.m.scale.setScalar(0.6 + Math.random() * 1.2); }
      splat(pos.x + dx * 0.4 + (Math.random() - 0.5) * 0.5, pos.z + dz * 0.4 + (Math.random() - 0.5) * 0.5, 0.35 + Math.random() * 0.35); },
    // charco que crece bajo un cuerpo
    pool(pos, big = 1.5) { const d = splat(pos.x, pos.z, 0.25,true); pools.push({ d, s: 0.25, to: big * (0.85 + Math.random() * 0.3) }); },
    // gotas en la pantalla (golpes a bocajarro)
    screen(k = 1) { let h = ''; const n = 3 + Math.round(k * 6); for (let i = 0; i < n; i++) { const x = Math.random() < 0.5 ? Math.random() * 32 : 68 + Math.random() * 32, y = Math.random() * 100, s = 2 + Math.random() * 9 * k; h += `<i style="position:absolute;left:${x}%;top:${y}%;width:${s}vmin;height:${s * (0.7 + Math.random() * 0.9)}vmin;border-radius:${40 + Math.random() * 20}% ${40 + Math.random() * 20}% ${40 + Math.random() * 20}% ${40 + Math.random() * 20}%;background:radial-gradient(closest-side,rgba(120,4,4,.9),rgba(70,0,0,.75) 60%,rgba(60,0,0,0));transform:rotate(${Math.random() * 360}deg)"></i>`; }
      scr.innerHTML = h; scr.style.opacity = 1; scrT = 2.2 + k * 1.5; },
    update(dt) {
      if(trace)trace.front.value=Math.min(1,trace.front.value+dt*(.058+.42*(1-trace.front.value)));
      for (const d of drops) { if (!d.on) continue; d.v.y -= 11 * dt; d.m.position.addScaledVector(d.v, dt); const p = d.m.position, fy = W.floorY(p.x, p.z); if (p.y <= fy + 0.02 || W.blocked(p.x, p.z, 0)) { d.on = false; d.m.visible = false; if (Math.random() < 0.55) splat(p.x, p.z, 0.08 + Math.random() * 0.22); } }
      for (let i = pools.length - 1; i >= 0; i--) { const p = pools[i]; p.s += (p.to - p.s) * Math.min(1, dt * 0.35); p.d.scale.set(p.s, 1, p.s); if (p.to - p.s < 0.02 || !decals.includes(p.d)) pools.splice(i, 1); }
      if (scrT > 0) { scrT -= dt; if (scrT < 1.5) scr.style.opacity = Math.max(0, scrT / 1.5); }
    },
    clear() { for (const d of decals) d.visible = false; for (const d of drops) { d.on = false; d.m.visible = false; } pools.length = 0; scr.style.opacity = 0; scrT = 0; },
  };
  return o;
}
