import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const FinalShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uNV: { value: 0 }, uDamage: { value: 0 }, uFade: { value: 0 }, uFear: { value: 0 }, uGlitch: { value: 0 }, uSelfie: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime,uNV,uDamage,uFade,uFear,uGlitch,uSelfie; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 uv=vUv; vec2 c=uv-0.5; float r2=dot(c,c);
      if(uGlitch>0.0){ float b=floor(uv.y*24.0); float o=(h(vec2(b,floor(uTime*30.0)))-0.5)*uGlitch*0.12; if(h(vec2(b*3.1,floor(uTime*18.0)))>0.6) uv.x+=o; }
      float ca=(0.0011+uFear*0.004+uDamage*0.006)*(0.3+r2*4.0);
      vec3 col=vec3(texture2D(tDiffuse,uv+c*ca).r, texture2D(tDiffuse,uv).g, texture2D(tDiffuse,uv-c*ca).b);
      float g=h(uv*vec2(1920.0,1080.0)+fract(uTime)*91.7)-0.5;
      if(uNV>0.5){
        float lum=dot(col,vec3(0.5,0.6,0.2)); lum=pow(lum,0.62)*1.5;
        vec3 c0=texture2D(tDiffuse,uv).rgb; float red=clamp((c0.r-max(c0.g,c0.b)*3.0-0.12)*5.0,0.0,1.0);   // solo rojo puro (los ojos): la piel y los bordes no cuentan
        vec3 nv=lum*vec3(0.62,1.0,0.7);
        nv+=g*0.22; nv*=0.86+0.14*sin(uv.y*900.0+uTime*8.0);
        col=uSelfie>.5 ? nv : mix(nv, vec3(1.0,0.08,0.05)*(0.6+red), red);
        col*=smoothstep(0.62,0.18,r2*1.6);
      } else {
        col+=g*(0.026+uFear*0.035);
        float lum=dot(col,vec3(0.3,0.59,0.11)); col=mix(vec3(lum),col,1.0-uFear*0.35);
      }
      float vig=smoothstep(0.85,0.2,r2*(1.9+uFear*1.2));
      col*=mix(1.0,vig,0.9);
      if (uSelfie<.5 || uNV<.5) col=mix(col, vec3(0.45,0.0,0.0), uDamage*smoothstep(0.05,0.5,r2)*0.9);
      if(uSelfie>0.5){ col*=0.967+0.033*sin(uv.y*700.0); }
      col*=1.0-uFade;
      gl_FragColor=vec4(col,1.0);
    }`
};

export function makePost(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  const rp = new RenderPass(scene, camera); composer.addPass(rp);
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.7, 0.9); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const fin = new ShaderPass(FinalShader); composer.addPass(fin);
  return {
    composer, rp, bloom, u: fin.uniforms,
    setScene(s) { rp.scene = s; },
    resize(w, h) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); },
    render(dt) { fin.uniforms.uTime.value += dt; composer.render(dt); }
  };
}
