import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, boxUV, canvasTex } from './assets.js';

// Tinta del papel de la casa. Se mezcla con el relieve y los desconchones
// originales en lugar de imprimir flores por encima de la humedad.
function trellis() {
  const tile = canvasTex(256, 384, c => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 384);
    c.strokeStyle = '#a1ac94'; c.lineWidth = 3;
    for (let x = -128; x <= 384; x += 256) {
      c.beginPath(); c.moveTo(x, 0);
      c.bezierCurveTo(x, 91, x+128, 101, x+128, 192);
      c.bezierCurveTo(x+128, 283, x, 293, x, 384); c.stroke();
      c.beginPath(); c.moveTo(x, 0);
      c.bezierCurveTo(x, 91, x-128, 101, x-128, 192);
      c.bezierCurveTo(x-128, 283, x, 293, x, 384); c.stroke();
    }
    for (const [x,y] of [[128,192],[0,0],[256,0],[0,384],[256,384]]) {
      c.save(); c.translate(x,y); c.fillStyle = '#56664f';
      for (let i=0; i<6; i++) {
        c.rotate(Math.PI/3); c.beginPath(); c.moveTo(0,9);
        c.quadraticCurveTo(22,29,0,55); c.quadraticCurveTo(-22,29,0,9); c.fill();
      }
      c.fillStyle = '#873f30'; c.beginPath(); c.arc(0,0,10,0,Math.PI*2); c.fill(); c.restore();
    }
  });
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  return tile;
}

export function houseFinish(Y) {
  const ink = trellis(), grime = mat('dirty_concrete').map;
  function wall(name, tint, wallpaper = false) {
    const m = mat(name, 1, 1, { color: tint });
    m.customProgramCacheKey = () => wallpaper ? 'hale-paper' : 'hale-wall';
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { baseY: {value:Y}, dampMap: {value:grime}, printMap: {value:ink} });
      shader.vertexShader = 'varying vec3 vHouse;\n' + shader.vertexShader.replace('#include <worldpos_vertex>', `
        #include <worldpos_vertex>
        vHouse = (modelMatrix * vec4(transformed,1.)).xyz;`);
      shader.fragmentShader = 'varying vec3 vHouse; uniform float baseY; uniform sampler2D dampMap, printMap;\n' +
        shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        vec2 st = vec2(vHouse.x+vHouse.z, vHouse.y-baseY);
        float dirt = texture2D(dampMap, st*vec2(.17,.13)).g;
        float drip = texture2D(dampMap, st*vec2(.68,.21)).r;
        float mask = clamp(1.05 - dirt*3.1 - drip*1.35, 0., 1.);
        float edge = min(st.y, 2.7-st.y);
        float rot = (1.-smoothstep(.0,.13+.87*mask,edge))*.77;
        ${wallpaper ? `
        vec3 dye = texture2D(printMap,st*vec2(4.,2.66667)).rgb;
        diffuseColor.rgb *= mix(vec3(1.),dye,.44*(1.-mask));` : ''}
        diffuseColor.rgb *= mix(vec3(1.18,1.15,1.09),vec3(.51,.56,.47),mask);
        diffuseColor.rgb *= mix(vec3(1.),vec3(.26,.31,.25),rot);
        `);
    };
    return m;
  }
  return {
    paper: wall('decrepit_wallpaper', 0xfff9df, true),
    siding: wall('weathered_plank_siding', 0xc3d1c9),
    conc: wall('concrete_wall_008', 0xb7c2be),
    trim: mat('weathered_plank_siding',1,1,{color:0xbda993}),
    oak: mat('old_wood_floor',1,1,{color:0xd9c4a4}),
    paint: mat('weathered_plank_siding',1,1,{color:0x93afab}),
    metal: mat('rusty_metal_02',1,1,{color:0x967649,metalness:0.38,roughness:0.52}),
    ceiling: mat('worn_plaster_wall',0.37,0.37,{color:0x94a9bb,normalScale:new THREE.Vector2(.55,.55)})
  };
}

// Agrupación por material. La veta sigue la longitud de cada pieza, también
// en los montantes. Las hojas móviles mantienen un lote por bisagra.
export function joinery(parent, x0, y0, z0) {
  const batches = new Map();
  function add(m, geo) {
    if (!batches.has(m)) batches.set(m, []);
    batches.get(m).push(geo);
  }
  function board(m, x, y, z, w, h, d, rx=0, rz=0) {
    const geo = boxUV(w,h,d,1.8), uv = geo.attributes.uv;
    for (let i=0; i<uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      uv.setXY(i, (h > Math.max(w,d) ? v : u) + z*.32, (h > Math.max(w,d) ? -u : v) + y*.34 + x*.13);
    }
    geo.rotateX(rx).rotateZ(rz).translate(x0+x,y0+y,z0+z);
    add(m, geo);
  }
  function flush() {
    for (const [m, list] of batches) {
      const o = new THREE.Mesh(mergeGeometries(list),m);
      o.castShadow = o.receiveShadow = true; parent.add(o);
    }
    batches.clear();
  }
  return { add, board, flush };
}

// Seis caras en el mismo lote de material que los demás paños. Alinear
// las tablas también sobre los dinteles, donde antes se reiniciaban las UV.
export function wallFaces(batch, geo, mats, x, y, z, Y) {
  geo.translate(x,y,z);
  const a = geo.attributes;
  for (let f=0; f<6; f++) {
    const face = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(a)) {
      const k = attr.itemSize;
      face.setAttribute(name,new THREE.BufferAttribute(attr.array.slice(4*f*k,(4*f+4)*k),k));
    }
    face.setIndex([0,2,1,2,3,1]);
    const {position:p,uv} = face.attributes;
    if (f<2 || f>=4) for (let i=0;i<4;i++) {
      const u = f<2 ? p.getZ(i) : p.getX(i);
      uv.setXY(i,u*.5,(p.getY(i)-Y)*.5);
    }
    batch.add(mats[f],face);
  }
}
