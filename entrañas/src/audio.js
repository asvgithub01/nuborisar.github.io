import * as THREE from 'three';
// Audio 100% procedural (WebAudio) + voz por síntesis del navegador
export class AudioSys {
  constructor() { this.ctx = null; this.ready = false; this.voiceOn = true; this.hbRate = 0; this.hbT = 0; this.dripT = 2; this.moanT = 25; this.amb = null; }
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = C.createGain(); this.master.gain.value = 0.9;
    const comp = C.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5;
    this.master.connect(comp); comp.connect(C.destination);
    // reverb de cueva: impulso de ruido con caída exponencial
    const len = C.sampleRate * 3.2, ir = C.createBuffer(2, len, C.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6) * (i < 400 ? i / 400 : 1); }
    this.rev = C.createConvolver(); this.rev.buffer = ir; this.revGain = C.createGain(); this.revGain.gain.value = 0.55;
    this.rev.connect(this.revGain); this.revGain.connect(this.master);
    const nl = C.sampleRate * 2; this.noise = C.createBuffer(1, nl, C.sampleRate); const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    this.ready = true;
  }
  setReverb(v) { if (this.ready) this.revGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.3); }
  listener(cam) {
    if (!this.ready) return; const L = this.ctx.listener, p = cam.getWorldPosition(_v1), f = cam.getWorldDirection(_v2);
    if (L.positionX) { L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
  }
  // crea una salida (con paneo 3D opcional)
  out(pos, vol = 1, wet = 0.5) {
    const C = this.ctx, g = C.createGain(); g.gain.value = vol; let last = g;
    if (pos) { const p = C.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2.5; p.rolloffFactor = 1.3; p.maxDistance = 120; p.positionX.value = pos.x; p.positionY.value = pos.y ?? 0; p.positionZ.value = pos.z; g.connect(p); last = p; }
    last.connect(this.master); const s = C.createGain(); s.gain.value = wet; last.connect(s); s.connect(this.rev);
    return g;
  }
  nz(o, t, dur, { type = 'bandpass', f = 1000, f2 = null, q = 1, vol = 1, a = 0.005, rate = 1 } = {}) {
    const C = this.ctx, s = C.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate;
    const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q;
    const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(o); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  osc(o, t, dur, { type = 'sine', f = 440, f2 = null, vol = 1, a = 0.005 } = {}) {
    const C = this.ctx, s = C.createOscillator(); s.type = type; s.frequency.setValueAtTime(f, t); if (f2) s.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(g); g.connect(o); s.start(t); s.stop(t + dur + 0.05); return s;
  }
  play(name, { pos = null, vol = 1, p = 1 } = {}) {
    if (!this.ready) return; const t = this.ctx.currentTime + 0.01, R = Math.random;
    const fn = SFX[name]; if (!fn) return; const o = this.out(pos, vol, name === 'ui' || name === 'paper' ? 0.05 : 0.5); fn(this, o, t, p, R);
  }
  loop(name, pos, vol = 0.5) {
    if (!this.ready) return () => { }; const C = this.ctx, o = this.out(pos, vol, 0.3), s = C.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = C.createBiquadFilter(); f.type = name === 'static' ? 'highpass' : 'lowpass'; f.frequency.value = name === 'static' ? 1800 : name === 'water' ? 500 : 300; s.connect(f); f.connect(o); s.start();
    return () => { try { o.gain.setTargetAtTime(0, C.currentTime, 0.05); s.stop(C.currentTime + 0.3); } catch (e) { } };
  }
  startAmbience() {
    if (!this.ready || this.amb) return; const C = this.ctx, g = C.createGain(); g.gain.value = 0; g.connect(this.master); const s2 = C.createGain(); s2.gain.value = 0.4; g.connect(s2); s2.connect(this.rev);
    const nodes = [];
    for (const [f, v] of [[41, 0.16], [43.5, 0.13], [61.7, 0.05], [123.4, 0.012]]) { const o = C.createOscillator(); o.frequency.value = f; const og = C.createGain(); og.gain.value = v; o.connect(og); og.connect(g); o.start(); nodes.push(o); }
    const n = C.createBufferSource(); n.buffer = this.noise; n.loop = true; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160; const ng = C.createGain(); ng.gain.value = 0.22;
    const lfo = C.createOscillator(); lfo.frequency.value = 0.07; const lg = C.createGain(); lg.gain.value = 70; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    n.connect(f); f.connect(ng); ng.connect(g); n.start(); nodes.push(n, lfo);
    g.gain.setTargetAtTime(0.8, C.currentTime, 2); this.amb = { g, nodes };
  }
  stopAmbience() { if (!this.amb) return; const a = this.amb; this.amb = null; a.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4); setTimeout(() => a.nodes.forEach(n => { try { n.stop(); } catch (e) { } }), 2000); }
  forestAmbience() { // viento + pájaros para la intro
    if (!this.ready) return () => { }; const stop = this.loop('wind', null, 0.25); let alive = true;
    const bird = () => { if (!alive) return; const t = this.ctx.currentTime, o = this.out({ x: (Math.random() - 0.5) * 30, y: 6, z: (Math.random() - 0.5) * 30 }, 0.12, 0.3); const f = 2200 + Math.random() * 1800; for (let i = 0; i < 3 + (Math.random() * 3 | 0); i++) this.osc(o, t + i * 0.13, 0.09, { f, f2: f * (0.8 + Math.random() * 0.5), vol: 0.5 }); setTimeout(bird, 1500 + Math.random() * 4000); };
    bird(); return () => { alive = false; stop(); };
  }
  update(dt, inCave, playerPos) {
    if (!this.ready) return;
    if (this.hbRate > 0) { this.hbT -= dt; if (this.hbT <= 0) { this.hbT = 60 / this.hbRate; this.play('heart', { vol: Math.min(1, 0.25 + this.hbRate / 200) }); } }
    if (inCave) {
      this.dripT -= dt; if (this.dripT <= 0) { this.dripT = 0.6 + Math.random() * 4; const a = Math.random() * 6.28, r = 4 + Math.random() * 14; this.play('drip', { pos: { x: playerPos.x + Math.cos(a) * r, y: playerPos.y, z: playerPos.z + Math.sin(a) * r }, vol: 0.5 }); }
      this.moanT -= dt; if (this.moanT <= 0) { this.moanT = 22 + Math.random() * 45; const a = Math.random() * 6.28; this.play(['moan', 'rumble', 'farclick', 'farscreech'][Math.random() * 4 | 0], { pos: { x: playerPos.x + Math.cos(a) * 30, y: playerPos.y, z: playerPos.z + Math.sin(a) * 30 }, vol: 0.9 }); }
    }
  }
  speak(text, { whisper = false, rate = 1.05, pitch = 1.0 } = {}) {
    return new Promise(res => {
      const est = 900 + text.length * 62; let done = false; const fin = () => { if (!done) { done = true; res(); } };
      if (!this.voiceOn || !window.speechSynthesis) { setTimeout(fin, est); return; }
      try {
        const u = new SpeechSynthesisUtterance(text.replace(/[¡¿«»*]/g, '')); u.lang = 'es-ES'; u.rate = rate; u.pitch = pitch; u.volume = whisper ? 0.45 : 1;
        const v = speechSynthesis.getVoices().filter(v => v.lang.startsWith('es')); const pick = v.find(v => /Pablo|Alvaro|Álvaro|Jorge|male|Raul|Raúl/i.test(v.name)) || v[0]; if (pick) u.voice = pick;
        let started = false; u.onstart = () => started = true; u.onend = fin; u.onerror = fin; speechSynthesis.speak(u);
        setTimeout(() => { if (!started) fin(); }, est); setTimeout(fin, est * 2.2 + 2500);
      } catch (e) { setTimeout(fin, est); }
    });
  }
  hush() { try { speechSynthesis.cancel(); } catch (e) { } }
}
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();

const SFX = {
  step(A, o, t, p, R) { A.nz(o, t, 0.11, { type: 'bandpass', f: 900 + R() * 900, q: 0.7, vol: 0.5 }); A.nz(o, t + 0.02, 0.07, { type: 'highpass', f: 3000, vol: 0.18 }); A.osc(o, t, 0.08, { f: 90, f2: 50, vol: 0.35 }); },
  stepsoft(A, o, t, p, R) { A.nz(o, t, 0.09, { type: 'lowpass', f: 500 + R() * 200, vol: 0.35 }); },
  stepwood(A, o, t, p, R) { A.osc(o, t, 0.12, { f: 130 + R() * 30, f2: 70, vol: 0.6 }); A.nz(o, t, 0.05, { f: 600, vol: 0.2 }); if (R() < 0.25) A.osc(o, t + 0.05, 0.35, { type: 'sawtooth', f: 310 + R() * 80, f2: 420, vol: 0.05 }); },
  stepwater(A, o, t, p, R) { A.nz(o, t, 0.35, { type: 'bandpass', f: 1400, f2: 500, q: 0.6, vol: 0.6, a: 0.02 }); A.osc(o, t + 0.05, 0.12, { f: 400 + R() * 300, f2: 900, vol: 0.12 }); },
  stepbone(A, o, t, p, R) { A.nz(o, t, 0.06, { type: 'highpass', f: 2500, vol: 0.6 }); A.osc(o, t, 0.05, { type: 'square', f: 700 + R() * 600, vol: 0.12 }); A.nz(o, t + 0.04, 0.08, { f: 1500, vol: 0.3 }); },
  bell(A, o, t, p, R) { for (const f of [2637, 3520, 4186, 5274]) A.osc(o, t + R() * 0.03, 0.5 + R() * 0.3, { f: f * (0.99 + R() * 0.02), vol: 0.13 }); },
  rattle(A, o, t, p, R) { for (let i = 0; i < 3; i++) { const d = i * 0.05 + R() * 0.03; A.osc(o, t + d, 0.09, { type: 'triangle', f: 1100 + R() * 1800, vol: 0.14 }); A.nz(o, t + d, 0.04, { type: 'highpass', f: 4000, vol: 0.15 }); } },
  clack(A, o, t, p, R) { A.osc(o, t, 0.05, { type: 'square', f: 1900, vol: 0.12 }); A.nz(o, t, 0.04, { f: 2600, q: 3, vol: 0.5 }); A.osc(o, t + 0.07, 0.04, { type: 'square', f: 1700, vol: 0.07 }); },
  drip(A, o, t, p, R) { const f = 900 + R() * 1400; A.osc(o, t, 0.09, { f, f2: f * 1.8, vol: 0.3 }); },
  click(A, o, t, p, R) { const n = 3 + (R() * 6 | 0), gap = 0.05 + R() * 0.06; for (let i = 0; i < n; i++) { A.nz(o, t + i * gap, 0.012, { type: 'bandpass', f: 2400 * p + R() * 500, q: 6, vol: 0.9, a: 0.001 }); A.osc(o, t + i * gap, 0.01, { f: 1500 * p, vol: 0.25, a: 0.001 }); } },
  farclick(A, o, t, p, R) { SFX.click(A, o, t, 0.8, R); },
  sniff(A, o, t, p, R) { for (let i = 0; i < 3; i++) A.nz(o, t + i * 0.22, 0.14, { f: 1800, f2: 900, q: 1.5, vol: 0.25, a: 0.04 }); },
  screech(A, o, t, p, R) { const C = A.ctx; const s = A.osc(o, t, 1.1, { type: 'sawtooth', f: 520 * p, f2: 1500 * p, vol: 0.35, a: 0.03 }); const l = C.createOscillator(); l.frequency.value = 38; const lg = C.createGain(); lg.gain.value = 220; l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(t + 1.2); A.nz(o, t, 1.0, { f: 2800, f2: 4200, q: 2, vol: 0.4, a: 0.05 }); A.osc(o, t, 1.0, { type: 'square', f: 790 * p, f2: 1900 * p, vol: 0.1 }); },
  farscreech(A, o, t, p, R) { SFX.screech(A, o, t, 0.7, R); },
  growl(A, o, t, p, R) { const C = A.ctx; const s = A.osc(o, t, 0.8, { type: 'sawtooth', f: 85, f2: 60, vol: 0.5, a: 0.08 }); const l = C.createOscillator(); l.frequency.value = 24; const lg = C.createGain(); lg.gain.value = 30; l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(t + 0.9); A.nz(o, t, 0.8, { f: 500, q: 1, vol: 0.2, a: 0.1 }); },
  cstep(A, o, t, p, R) { A.nz(o, t, 0.05, { type: 'lowpass', f: 700, vol: 0.5 }); A.osc(o, t, 0.05, { f: 120, f2: 70, vol: 0.3 }); },
  death(A, o, t, p, R) { A.osc(o, t, 0.9, { type: 'sawtooth', f: 900, f2: 110, vol: 0.4 }); A.nz(o, t, 0.9, { f: 1800, f2: 300, vol: 0.35 }); },
  moan(A, o, t, p, R) { A.osc(o, t, 3.5, { f: 150 + R() * 60, f2: 95, vol: 0.25, a: 1.2 }); A.osc(o, t, 3.5, { f: 157 + R() * 60, f2: 99, vol: 0.2, a: 1.4 }); },
  rumble(A, o, t, p, R) { A.nz(o, t, 3, { type: 'lowpass', f: 120, f2: 40, vol: 1, a: 0.4 }); for (let i = 0; i < 5; i++) A.nz(o, t + 0.3 + R() * 2, 0.15, { f: 500 + R() * 600, vol: 0.3 }); },
  rockfall(A, o, t, p, R) { A.nz(o, t, 1.8, { type: 'lowpass', f: 400, f2: 80, vol: 1, a: 0.02 }); for (let i = 0; i < 12; i++) { const d = R() * 1.6; A.nz(o, t + d, 0.09, { f: 400 + R() * 1500, q: 2, vol: 0.5 }); A.osc(o, t + d, 0.06, { f: 160 + R() * 100, f2: 60, vol: 0.4 }); } },
  rockhit(A, o, t, p, R) { A.nz(o, t, 0.08, { f: 1800, q: 2, vol: 0.9, a: 0.001 }); A.osc(o, t, 0.07, { f: 300, f2: 120, vol: 0.5 }); A.nz(o, t + 0.16, 0.05, { f: 2200, q: 2, vol: 0.4 }); A.nz(o, t + 0.27, 0.04, { f: 2500, q: 2, vol: 0.2 }); },
  heart(A, o, t) { A.osc(o, t, 0.13, { f: 62, f2: 38, vol: 0.9, a: 0.01 }); A.osc(o, t + 0.17, 0.12, { f: 54, f2: 34, vol: 0.6, a: 0.01 }); },
  sting(A, o, t, p, R) { for (const f of [110, 116.5, 233, 277, 466, 932, 987]) A.osc(o, t, 1.6, { type: 'sawtooth', f, f2: f * 0.96, vol: 0.16, a: 0.004 }); A.nz(o, t, 0.5, { type: 'lowpass', f: 6000, f2: 200, vol: 1, a: 0.002 }); A.osc(o, t, 0.6, { f: 70, f2: 30, vol: 1 }); },
  tension(A, o, t, p, R) { A.osc(o, t, 5, { type: 'sawtooth', f: 55, f2: 58, vol: 0.12, a: 2 }); A.osc(o, t, 5, { f: 932, f2: 988, vol: 0.05, a: 3 }); A.osc(o, t, 5, { f: 1245, f2: 1175, vol: 0.04, a: 3 }); },
  ui(A, o, t) { A.osc(o, t, 0.04, { f: 880, vol: 0.12 }); },
  pickup(A, o, t) { A.nz(o, t, 0.08, { f: 2500, vol: 0.25 }); A.osc(o, t, 0.07, { f: 520, f2: 780, vol: 0.15 }); },
  paper(A, o, t, p, R) { for (let i = 0; i < 4; i++) A.nz(o, t + i * 0.05 + R() * 0.03, 0.07, { type: 'highpass', f: 3500 + R() * 2000, vol: 0.2, a: 0.01 }); },
  flick(A, o, t) { A.osc(o, t, 0.02, { type: 'square', f: 1400, vol: 0.2 }); A.nz(o, t, 0.02, { f: 3000, vol: 0.3 }); },
  lighter(A, o, t, p, R) { A.nz(o, t, 0.06, { type: 'highpass', f: 5000, vol: 0.35 }); A.nz(o, t + 0.09, 0.35, { type: 'lowpass', f: 900, vol: 0.12, a: 0.05 }); },
  tape(A, o, t, p, R) { A.nz(o, t, 0.7, { f: 1500, f2: 3800, q: 3, vol: 0.5, a: 0.05 }); A.nz(o, t + 0.75, 0.1, { f: 900, vol: 0.4 }); },
  swing(A, o, t) { A.nz(o, t, 0.22, { f: 500, f2: 1800, q: 1.5, vol: 0.4, a: 0.08 }); },
  hit(A, o, t, p, R) { A.osc(o, t, 0.15, { f: 140, f2: 50, vol: 1 }); A.nz(o, t, 0.12, { type: 'lowpass', f: 1500, vol: 0.9, a: 0.001 }); A.nz(o, t + 0.02, 0.2, { f: 700, vol: 0.3 }); },
  hurt(A, o, t) { A.osc(o, t, 0.2, { f: 110, f2: 45, vol: 1 }); A.nz(o, t, 0.25, { type: 'lowpass', f: 900, vol: 0.8, a: 0.001 }); A.osc(o, t + 0.05, 0.3, { type: 'sawtooth', f: 240, f2: 170, vol: 0.2, a: 0.03 }); },
  gun(A, o, t) { A.nz(o, t, 0.5, { type: 'lowpass', f: 8000, f2: 300, vol: 2.2, a: 0.001 }); A.osc(o, t, 0.3, { f: 160, f2: 35, vol: 1.6, a: 0.001 }); A.nz(o, t + 0.1, 1.6, { type: 'lowpass', f: 900, f2: 120, vol: 0.5, a: 0.05 }); },
  dry(A, o, t) { A.osc(o, t, 0.03, { type: 'square', f: 900, vol: 0.2 }); },
  spray(A, o, t) { A.nz(o, t, 1.1, { type: 'highpass', f: 4500, vol: 0.5, a: 0.03 }); },
  door(A, o, t, p, R) { A.osc(o, t, 0.9, { type: 'sawtooth', f: 190, f2: 330 + R() * 80, vol: 0.09, a: 0.15 }); A.osc(o, t, 0.9, { type: 'square', f: 97, f2: 160, vol: 0.05, a: 0.2 }); A.nz(o, t + 0.85, 0.08, { type: 'lowpass', f: 500, vol: 0.5 }); },
  locked(A, o, t) { for (let i = 0; i < 2; i++) { A.osc(o, t + i * 0.16, 0.05, { type: 'square', f: 260, vol: 0.15 }); A.nz(o, t + i * 0.16, 0.05, { f: 1800, q: 3, vol: 0.4 }); } },
  bang(A, o, t) { A.osc(o, t, 0.25, { f: 95, f2: 40, vol: 1.4, a: 0.002 }); A.nz(o, t, 0.15, { type: 'lowpass', f: 700, vol: 1, a: 0.002 }); },
  chime(A, o, t) { for (const [f, v] of [[220, 0.5], [440.5, 0.3], [662, 0.2], [1108, 0.12], [1320, 0.06]]) A.osc(o, t, 3.2, { f, vol: v, a: 0.004 }); A.nz(o, t, 0.03, { f: 2000, vol: 0.4 }); },
  alarm(A, o, t) { for (let i = 0; i < 14; i++) { A.osc(o, t + i * 0.06, 0.05, { type: 'square', f: 2350, vol: 0.2 }); A.osc(o, t + i * 0.06, 0.05, { type: 'square', f: 3140, vol: 0.12 }); } },
  cans(A, o, t, p, R) { for (let i = 0; i < 8; i++) { const d = R() * 0.7; A.osc(o, t + d, 0.1, { type: 'triangle', f: 800 + R() * 2400, vol: 0.2 }); A.nz(o, t + d, 0.05, { type: 'highpass', f: 3000, vol: 0.25 }); } },
  trap(A, o, t) { A.nz(o, t, 0.12, { f: 900, q: 1, vol: 1, a: 0.001 }); A.osc(o, t, 0.2, { f: 200, f2: 60, vol: 0.8 }); A.nz(o, t + 0.05, 0.3, { type: 'lowpass', f: 600, vol: 0.5 }); },
  crack(A, o, t, p, R) { for (let i = 0; i < 6; i++) A.nz(o, t + i * 0.09 + R() * 0.05, 0.06, { f: 1200 + R() * 2500, q: 3, vol: 0.9, a: 0.001 }); A.nz(o, t + 0.5, 2.2, { type: 'lowpass', f: 500, f2: 60, vol: 1.3, a: 0.05 }); },
  thud(A, o, t) { A.osc(o, t, 0.4, { f: 80, f2: 28, vol: 1.6, a: 0.002 }); A.nz(o, t, 0.3, { type: 'lowpass', f: 500, vol: 1.2, a: 0.002 }); A.nz(o, t + 0.1, 1.2, { f: 900, q: 0.5, vol: 0.25, a: 0.1 }); },
  splash(A, o, t) { A.nz(o, t, 0.7, { f: 1800, f2: 400, q: 0.5, vol: 0.9, a: 0.01 }); },
  zip(A, o, t) { A.nz(o, t, 0.5, { f: 1200, f2: 4200, q: 5, vol: 0.4, a: 0.02 }); },
  beep(A, o, t) { A.osc(o, t, 0.08, { type: 'square', f: 1250, vol: 0.08 }); },
  boom(A, o, t) { A.nz(o, t, 3.5, { type: 'lowpass', f: 3000, f2: 40, vol: 3, a: 0.002 }); A.osc(o, t, 2.5, { f: 90, f2: 20, vol: 2.5, a: 0.002 }); },
  elevator(A, o, t) { A.osc(o, t, 6, { type: 'sawtooth', f: 48, f2: 62, vol: 0.35, a: 0.8 }); A.nz(o, t, 6, { f: 300, f2: 500, q: 2, vol: 0.3, a: 1 }); for (let i = 0; i < 10; i++) A.nz(o, t + i * 0.6, 0.05, { f: 2400, q: 4, vol: 0.4 }); },
  static1(A, o, t) { A.nz(o, t, 0.4, { type: 'highpass', f: 2000, vol: 0.5, a: 0.01 }); },
  breath(A, o, t) { A.nz(o, t, 0.5, { f: 900, f2: 500, q: 1, vol: 0.25, a: 0.18 }); A.nz(o, t + 0.6, 0.6, { f: 600, f2: 400, q: 1, vol: 0.18, a: 0.2 }); },
  cough(A, o, t) { A.nz(o, t, 0.14, { f: 900, q: 1, vol: 0.8, a: 0.005 }); A.nz(o, t + 0.2, 0.18, { f: 750, q: 1, vol: 0.7, a: 0.005 }); },
};
