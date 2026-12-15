import * as THREE from 'three';

// El agua del lago. La superficie se ondula de verdad (varias olas suaves cruzadas, más las ondas que levanta Dani al andar por ella), se aclara y
// transparenta en la orilla y se oscurece donde cubre. Al alumbrarla con la linterna, la luz rebota y pinta reflejos ondulantes en el techo y las
// paredes: eso lo dibuja el propio material de la roca (world.js, «cáusticas»), aquí solo se calcula dónde cae el rebote.

export function makeWater(W, y) {
  const g = new THREE.PlaneGeometry(48, 46, 96, 92); g.rotateX(-Math.PI / 2); g.translate(100, y, 64);
  const p = g.attributes.position, d = new Float32Array(p.count); for (let i = 0; i < p.count; i++) d[i] = y - W.terrainY(p.getX(i), p.getZ(i)); g.setAttribute('aDepth', new THREE.BufferAttribute(d, 1));
  const u = { uT: { value: 0 }, uP: { value: new THREE.Vector2(1e4, 1e4) }, uRip: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0.45, transparent: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aDepth; varying float vDepth; varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDepth=aDepth; vWp=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uT; uniform vec2 uP; uniform float uRip; varying float vDepth; varying vec3 vWp;
      vec2 wgrad(vec2 p, float t){ vec2 g=vec2(0.0);
        g+=vec2( 0.80, 0.60)*cos(dot(p,vec2( 0.80, 0.60))*1.3+t*0.9)*0.055;
        g+=vec2(-0.55, 0.83)*cos(dot(p,vec2(-0.55, 0.83))*2.1-t*1.1)*0.060;
        g+=vec2( 0.30,-0.95)*cos(dot(p,vec2( 0.30,-0.95))*3.7+t*1.6)*0.060;
        g+=vec2(-0.92,-0.38)*cos(dot(p,vec2(-0.92,-0.38))*6.3+t*2.3)*0.055;
        g+=vec2( 0.64,-0.77)*cos(dot(p,vec2( 0.64,-0.77))*11.0-t*3.1+sin(p.x*0.7)*2.0)*0.045;
        vec2 r=p-uP; float l=length(r)+0.001; g+=r/l*cos(l*9.0-t*7.0)*exp(-l*0.7)*0.22*uRip;   /* las ondas que levanta Dani */
        return g; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dp=smoothstep(0.0,0.8,vDepth); vec3 vdir=normalize(cameraPosition-vWp); float fres=pow(1.0-max(vdir.y,0.0),3.0);
        diffuseColor.rgb=mix(vec3(0.075,0.12,0.10),vec3(0.012,0.032,0.036),dp);
        float orilla=(1.0-smoothstep(0.0,0.09,vDepth))*(0.55+0.45*sin(dot(vWp.xz,vec2(6.0,4.3))+uT*1.2+sin(vWp.x*2.6)*2.0));
        diffuseColor.rgb+=vec3(0.05,0.06,0.055)*orilla;
        diffuseColor.a=clamp(mix(0.42,0.93,dp)+fres*0.5,0.0,1.0);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        /* un brillo muy tenue en rasante, que se mueve con las olas: se adivina que ahí hay agua aunque no se alumbre */
        { vec2 sg=wgrad(vWp.xz,uT); totalEmissiveRadiance+=vec3(0.010,0.016,0.018)*fres*clamp(0.5+sg.x*6.0+sg.y*4.0,0.0,1.6); }`)
      .replace('#include <normal_fragment_maps>', `vec2 wg=wgrad(vWp.xz,uT); normal=normalize((viewMatrix*vec4(normalize(vec3(-wg.x,1.0,-wg.y)),0.0)).xyz);`);
  };
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; W.water = { mesh, u, y }; return mesh;
}

// trozo de shader que el material de la roca añade para pintar los reflejos del agua (uCaR = 0: no hay)
export const CAUS_GLSL = `uniform vec3 uCaC; uniform float uCaR; uniform vec3 uCaI; uniform float uCaT;
  float caus(vec2 p,float t){ p=mod(p,6.28318)-250.0; vec2 i=p; float c=1.0; const float inten=0.005;
    for(int n=0;n<4;n++){ float tt=t*(1.0-(3.5/float(n+1))); i=p+vec2(cos(tt-i.x)+sin(tt+i.y),sin(tt-i.y)+cos(tt+i.x)); c+=1.0/length(vec2(p.x/(sin(i.x+tt)/inten),p.y/(cos(i.y+tt)/inten))); }
    c/=4.0; c=1.17-pow(c,1.4); return pow(abs(c),8.0); }`;
export const causUniforms = () => ({ uCaC: { value: new THREE.Vector3() }, uCaR: { value: 0 }, uCaI: { value: new THREE.Vector3() }, uCaT: { value: 0 } });

export function setupWater(G) {
  const W = G.world, P = G.player, wa = W.water, ca = W.caus, cam = G.camera; if (!wa) return;
  const spot = cam.children.find(c => c.isSpotLight), o = new THREE.Vector3(), d = new THREE.Vector3(), tgt = new THREE.Vector3(), last = new THREE.Vector3(); let amt = 0, rad = 3, rip = 0, has = false;
  const solid = (x, y, z) => W.dist(x, z) <= 0.03 || y <= W.terrainY(x, z) || y >= W.ceilY(x, z) - 0.03;
  G.updaters.add((dt) => {
    wa.u.uT.value += dt; if (ca) ca.uCaT.value += dt * 0.55;
    // ondas alrededor de Dani cuando se mueve por el agua
    { const sp = Math.hypot(P.pos.x - last.x, P.pos.z - last.z) / Math.max(dt, 1e-3), inW = W.inWater(P.pos.x, P.pos.z); last.copy(P.pos); if (inW) wa.u.uP.value.set(P.pos.x, P.pos.z); rip += ((inW ? Math.min(1, sp / 2.5) : 0) - rip) * Math.min(1, dt * (inW && sp > 0.3 ? 5 : 0.8)); wa.u.uRip.value = rip; }
    if (!ca) return;
    // rebote de la linterna: del ojo al agua, y de ahí (reflejada) hasta la roca
    let want = 0; const k = spot ? spot.intensity / 50 : 0;
    if (k > 0.02) { cam.getWorldPosition(o); cam.getWorldDirection(d); const hl = Math.hypot(d.x, d.z) || 1e-3, pt = Math.atan2(d.y, hl);
      /* el cono de la linterna es ancho: se prueba el centro y dos rayos más bajos, así los reflejos siguen ahí cuando Dani levanta la vista para mirarlos */
      for (const [off, w] of [[0, 1], [0.22, 0.92], [0.42, 0.84], [0.6, 0.75]]) { const p2 = pt - off; if (p2 > -0.05) continue; const dy = Math.sin(p2), dh = Math.cos(p2), dx = d.x / hl * dh, dz = d.z / hl * dh, t = (wa.y - o.y) / dy, hx = o.x + dx * t, hz = o.z + dz * t; if (t <= 0 || t > 30 || !W.inWater(hx, hz)) continue;
        /* el agua movida no refleja como un espejo: la luz sube abierta, algo hacia delante */
        const rl = Math.hypot(dx * 0.45, -dy + 0.7, dz * 0.45), rx = dx * 0.45 / rl, ry = (-dy + 0.7) / rl, rz = dz * 0.45 / rl; let s = 0.3, x = hx, y = wa.y, z = hz; for (; s < 26; s += 0.3) { x = hx + rx * s; y = wa.y + ry * s; z = hz + rz * s; if (solid(x, y, z)) break; }
        if (s >= 26) continue; const tot = t + s, wv = Math.min(1.4, k * w * 2.6 / (1 + (tot / 15) * (tot / 15))); if (wv <= want) continue;   /* se queda con el rebote más fuerte (el más cercano) */
        want = wv; tgt.set(x, y, z); rad = Math.max(3.5, Math.min(8, 2.4 + tot * 0.3)); }
      if (want > 0 && !has) { ca.uCaC.value.copy(tgt); has = true; } }
    amt += (want - amt) * Math.min(1, dt * (want > amt ? 6 : 1.6)); if (want > 0) ca.uCaC.value.lerp(tgt, Math.min(1, dt * 12)); if (amt < 0.004) { amt = 0; has = false; }
    ca.uCaR.value = amt > 0 ? rad : 0; ca.uCaI.value.set(1.0, 0.93, 0.8).multiplyScalar(amt * 5.4);
  });
}
