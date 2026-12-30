import { later } from './util.js';
import { FOLEY, playFoley } from './foley.js';
import * as THREE from 'three';
// Audio 100% procedural (WebAudio) + voz por síntesis del navegador
export class AudioSys {
  constructor() { this.loadLines(); this.voz = 'gaspar'; this.ctx = null; this.ready = false; this.voiceOn = true; this.hbRate = 0; this.hbT = 0; this.dripT = 2; this.moanT = 25; this.amb = null; this.tension = 0; this.tk = 0; this.mus = null; this.beatT = 0; this.beat = 0; }
  init() {
    // iPad / iPhone: la voz del sistema solo arranca si la primera frase sale de un toque del jugador. Se dice una frase muda aquí (init se llama al pulsar el menú) para dejarla desbloqueada
    if (!this.voiceUnlocked && window.speechSynthesis) { this.voiceUnlocked = true; try { speechSynthesis.getVoices(); const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'es-ES'; speechSynthesis.speak(u); } catch (e) { } }
    if (this.ctx) { if (!this.paused) this.ctx.resume(); return; }
    const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    // El navegador puede exigir una pulsación de teclado o ratón aunque ya haya mando.
    if (C.state === 'suspended') {
      const hint = document.getElementById('padAudio');
      const unlock = () => !this.paused && C.resume().catch(() => {});
      const ready = () => {
        if (C.state !== 'running') return;
        hint.hidden = true;
        for (const ev of ['pointerdown', 'keydown']) removeEventListener(ev, unlock);
        C.removeEventListener('statechange', ready);
      };
      for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, unlock);
      C.addEventListener('statechange', ready);
      later(() => { if (C.state === 'suspended') hint.hidden = false; }, 800);
    }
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
    // sonidos grabados (CC0, ver assets/sfx/CREDITOS.txt): se cargan aparte; mientras no estén, suena la versión sintetizada
    this.smp = {}; for (const f of SAMPLES) fetch('assets/sfx/' + f).then(r => r.arrayBuffer()).then(b => C.decodeAudioData(b)).then(b => { this.smp[f.split('.')[0]] = b; }).catch(() => { });
  }
  // reproduce una grabación (una al azar si se pasa una lista); devuelve false si aún no está cargada
  sample(o, t, name, { rate = 1, vol = 1 } = {}) {
    if (Array.isArray(name)) name = name[Math.random() * name.length | 0]; let b = this.smp && this.smp[name]; if (!b) return false; if (this.old) { const vb = this.smp['v_' + name]; if (vb) b = vb; else { rate *= 0.66; vol *= 1.25; } }
    const s = this.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate * (0.94 + Math.random() * 0.12); const g = this.ctx.createGain(); g.gain.value = vol; s.connect(g); g.connect(o); s.start(t); return true;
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
  // voz: cuerdas vocales (diente de sierra con temblor irregular y subarmónico) + aire, pasadas por formantes de garganta que se mueven.
  // f y F son curvas [[0..1, Hz]...]; F es una lista de formantes [curva, Q, ganancia]; rough = aspereza (Hz del batido) y depth cuánto corta
  voice(o, t, dur, { f = [[0, 120], [1, 90]], F = [], rough = 30, depth = 0.6, vol = 0.6, breath = 0.25, a = 0.04, r = 0.15, jit = 0.05, sub = 0.5, drive = 4 } = {}) {
    const C = this.ctx, end = t + dur, stop = end + 0.08, src = [];
    const curve = (p, pts, mul = 1) => { p.setValueAtTime(pts[0][1] * mul, t); for (let i = 1; i < pts.length; i++) p.exponentialRampToValueAtTime(Math.max(1, pts[i][1] * mul), t + pts[i][0] * dur); };
    const glot = C.createGain(); glot.gain.value = 0.5;
    const jn = C.createBufferSource(); jn.buffer = this.noise; jn.loop = true; jn.playbackRate.value = 0.02; const jl = C.createBiquadFilter(); jl.type = 'lowpass'; jl.frequency.value = 14; const jg = C.createGain(); jg.gain.value = jit * f[0][1] * 6; jn.connect(jl); jl.connect(jg); jn.start(t, Math.random()); src.push(jn);
    for (const [mul, v] of [[1, 1], [0.5, sub], [1.012, 0.45]]) { if (v <= 0) continue; const os = C.createOscillator(); os.type = 'sawtooth'; curve(os.frequency, f, mul); jg.connect(os.frequency); const g = C.createGain(); g.gain.value = v; os.connect(g); g.connect(glot); os.start(t); src.push(os); }
    const am = C.createGain(); am.gain.value = 1 - depth * 0.5; if (rough > 0 && depth > 0) { const l = C.createOscillator(); l.type = 'sawtooth'; l.frequency.setValueAtTime(rough, t); l.frequency.linearRampToValueAtTime(rough * 0.7, end); jg.connect(l.frequency); const lg = C.createGain(); lg.gain.value = depth * 0.5; l.connect(lg); lg.connect(am.gain); l.start(t); src.push(l); }
    const sh = C.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) cv[i] = Math.tanh((i / 128 - 1) * drive); sh.curve = cv; glot.connect(am); am.connect(sh);
    const pre = C.createGain(); sh.connect(pre);
    if (breath > 0) { const n = C.createBufferSource(); n.buffer = this.noise; n.loop = true; const hp = C.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 350; const ng = C.createGain(); ng.gain.value = breath; n.connect(hp); hp.connect(ng); ng.connect(pre); n.start(t, Math.random() * 1.5); src.push(n); }
    const env = C.createGain(); env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(vol, t + a); env.gain.setValueAtTime(vol, Math.max(t + a, end - r)); env.gain.exponentialRampToValueAtTime(0.0001, end); env.connect(o);
    for (const [pts, q, g] of F) { const b = C.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = q; curve(b.frequency, pts); const bg = C.createGain(); bg.gain.value = g; pre.connect(b); b.connect(bg); bg.connect(env); }
    for (const x of src) x.stop(stop);
  }
  // envolvente con forma de golpe de aire: sube y baja (para silbidos de un arma al cortar el aire)
  whoosh(o, t, dur, { f = 400, f2 = 1600, q = 2.5, vol = 0.5, peak = 0.55 } = {}) {
    const C = this.ctx, s = C.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = C.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + dur * peak); b.frequency.exponentialRampToValueAtTime(f * 0.8, t + dur);
    const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * peak); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b); b.connect(g); g.connect(o); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  play(name, { pos = null, vol = 1, p = 1, old = false } = {}) {
    if (!this.ready) return; const t = this.ctx.currentTime + 0.01, R = Math.random;
    const o = this.out(pos, vol, ['ui','paper','zip','rattle','clack','bell','flick','pickup'].includes(name) ? .1 : .45);
    this.old = !!old;
    try {
      if (playFoley(this,name,o,t,p)) return;
      const fn = SFX[name] || (name==='shut' || name==='shelf' ? SFX.door : null);
      fn?.(this,o,t,old ? p*.7 : p,R);
    } finally { this.old = false; }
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
  stopAmbience() { if (!this.amb) return; const a = this.amb; this.amb = null; a.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4); later(() => a.nodes.forEach(n => { try { n.stop(); } catch (e) { } }), 2000); }
  forestAmbience() { // viento + pájaros para la intro
    if (!this.ready) return () => { }; const stop = this.loop('wind', null, 0.25); let alive = true;
    const bird = () => { if (!alive) return; const t = this.ctx.currentTime, o = this.out({ x: (Math.random() - 0.5) * 30, y: 6, z: (Math.random() - 0.5) * 30 }, 0.12, 0.3); const f = 2200 + Math.random() * 1800; for (let i = 0; i < 3 + (Math.random() * 3 | 0); i++) this.osc(o, t + i * 0.13, 0.09, { f, f2: f * (0.8 + Math.random() * 0.5), vol: 0.5 }); later(bird, 1500 + Math.random() * 4000); };
    bird(); return () => { alive = false; stop(); };
  }
  // música de tensión: un bajo que late, un zumbido grave y cuerdas disonantes que suben con el peligro (tension: 0 nada, 0.5 te buscan, 1 te cazan)
  music(dt) {
    const C = this.ctx; this.tk += (this.tension - this.tk) * Math.min(1, dt * (this.tension > this.tk ? 1.6 : 0.35)); const k = this.tk;
    if (!this.mus) { if (k < 0.02) return; const g = C.createGain(); g.gain.value = 0; g.connect(this.master); const wet = C.createGain(); wet.gain.value = 0.5; g.connect(wet); wet.connect(this.rev);
      const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.connect(g); const nodes = [];
      for (const [f, v] of [[55, 0.2], [58.3, 0.16], [110.6, 0.06]]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const og = C.createGain(); og.gain.value = v; o.connect(og); og.connect(lp); o.start(); nodes.push(o); }
      const hi = C.createGain(); hi.gain.value = 0; const bp = C.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.8; bp.connect(hi); hi.connect(g);
      const trem = C.createOscillator(); trem.frequency.value = 7.5; const tg = C.createGain(); tg.gain.value = 0.35; const tv = C.createGain(); tv.gain.value = 0.6; trem.connect(tg); tg.connect(tv.gain); tv.connect(bp); trem.start(); nodes.push(trem);
      for (const [f, v] of [[622, 0.05], [659, 0.05], [932, 0.035], [988, 0.035], [1397, 0.02]]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const og = C.createGain(); og.gain.value = v; o.connect(og); og.connect(tv); o.start(); nodes.push(o); const l = C.createOscillator(); l.frequency.value = 0.11 + Math.random() * 0.2; const lg = C.createGain(); lg.gain.value = f * 0.012; l.connect(lg); lg.connect(o.frequency); l.start(); nodes.push(l); }
      this.mus = { g, hi, nodes }; }
    const m = this.mus, t = C.currentTime; m.g.gain.setTargetAtTime(Math.min(1, k * 1.4) * 0.55, t, 0.3); m.hi.gain.setTargetAtTime(Math.max(0, k - 0.35) * 1.1, t, 0.4);
    if (k < 0.01 && this.tension === 0) { const nodes = m.nodes; this.mus = null; m.g.gain.setTargetAtTime(0, t, 0.2); later(() => nodes.forEach(n => { try { n.stop(); } catch (e) { } }), 1500); return; }
    // percusión: bombo grave a 124 pulsos (a 96 si solo te buscan), con golpe seco a contratiempo cuando te cazan
    this.beatT -= dt; if (this.beatT <= 0 && k > 0.15) { const bpm = k > 0.7 ? 124 : 96; this.beatT += 60 / bpm / 2; if (this.beatT < 0) this.beatT = 0; const b = this.beat++ % 8, o = this.out(null, 1, 0.25), tt = t + 0.02;
      if (b % 2 === 0) { this.osc(o, tt, 0.22, { f: b === 0 ? 62 : 54, f2: 30, vol: (b === 0 ? 0.95 : 0.6) * k, a: 0.002 }); this.nz(o, tt, 0.04, { type: 'lowpass', f: 300, vol: 0.4 * k, a: 0.001 }); }
      else if (k > 0.7 && (b === 3 || b === 7)) { this.nz(o, tt, 0.07, { type: 'bandpass', f: 1900, q: 1.2, vol: 0.28 * k, a: 0.001 }); this.osc(o, tt, 0.05, { f: 210, f2: 120, vol: 0.2 * k, a: 0.001 }); }
      else if (k > 0.7) this.nz(o, tt, 0.025, { type: 'highpass', f: 6000, vol: 0.1 * k, a: 0.001 }); }
  }
  update(dt, inCave, playerPos, moon=false) {
    if (!this.ready) return; this.music(dt);
    if (this.hbRate > 0) { this.hbT -= dt; if (this.hbT <= 0) { this.hbT = 60 / this.hbRate; this.play('heart', { vol: Math.min(1, 0.25 + this.hbRate / 200) }); } }
    if (inCave) {
      this.dripT -= dt; if (this.dripT <= 0) { this.dripT = 0.6 + Math.random() * 4; const a = Math.random() * 6.28, r = 4 + Math.random() * 14; this.play('drip', { pos: { x: playerPos.x + Math.cos(a) * r, y: playerPos.y, z: playerPos.z + Math.sin(a) * r }, vol: 0.5 }); }
      if (moon) {
        // Poleas y cadenas a distinta altura: en la sima no hay infectados.
        this.chainT=(this.chainT??5)-dt;
        if(this.chainT<=0){
          this.chainT=9+Math.random()*18;
          const sign=Math.random()<.5?-1:1;
          const pos={x:sign*6,y:5,z:playerPos.z-3-Math.random()*7};
          this.play('pulley',{pos,vol:.55});
        }
        return;
      }
      this.moanT -= dt; if (this.moanT <= 0) { this.moanT = 22 + Math.random() * 45; const a = Math.random() * 6.28; this.play(['moan', 'rumble', 'farclick', 'farscreech'][Math.random() * 4 | 0], { pos: { x: playerPos.x + Math.cos(a) * 30, y: playerPos.y, z: playerPos.z + Math.sin(a) * 30 }, vol: 0.9 }); }
    }
  }
  /* frases grabadas de Dani (assets/voz, índice por texto); si una frase no tiene audio se usa la voz del navegador */
  static key(t) { return t.replace(/\([^)]*\)/g, '').toLowerCase().normalize('NFD').replace(/[^a-z0-9ñ]/g, ''); }
  loadLines() { if (!this.linesP) this.linesP = Promise.all(['index', 'giro'].map(f => fetch('assets/voz/' + f + '.json').then(r => r.json()).catch(() => ({})))).then(([a, b]) => { this.lines = { ...a, ...b }; }); return this.linesP; }   /* giro.json: frases con id propio (giro_NN, sheriff_NN), ver tools/voces-giro.mjs */
  pause(on) {
    this.paused = on;
    if (on) {
      this.ctx?.suspend().catch(() => {});
      this.cur?.pause();
      if (this.synthVoice) window.speechSynthesis?.pause();
    } else {
      this.ctx?.resume().catch(() => {});
      if (this.cur) this.playLine(this.cur);
      if (this.synthVoice) window.speechSynthesis?.resume();
    }
  }
  playLine(a) {
    a.play().catch(err => {
      // pause() durante la carga cancela play(), no la frase.
      if (this.cur === a && err.name !== 'AbortError') a.onerror();
    });
  }
  speak(text, { whisper = false, rate = 1.05, pitch = 1.0, voz, clip } = {}) {
    return new Promise(res => {
      const est = 900 + text.length * 62, timers = [];
      const timeout = (fn, ms) => timers.push(later(fn, ms));
      let done = false;
      const fin = () => {
        if (done) return;
        done = true;
        for (const cancel of timers) cancel();
        if (this.curFin === fin) { this.curFin = null; this.cur = null; this.synthVoice = false; }
        res();
      };
      this.curFin = fin;
      const id = this.voiceOn && this.voz && (clip || this.lines?.[AudioSys.key(text)]);
      // En las tomas de la sima, conservar subtítulos a ritmo de lectura
      // hasta que se instale el mp3; nunca cambiar de actor a mitad del vídeo.
      const synth = () => {
        if(clip && (this.voz || !this.voiceOn)){
          timeout(fin,est);return;
        }
        if (!this.voiceOn || !window.speechSynthesis) { timeout(fin, est); return; }
      try {
        const u = new SpeechSynthesisUtterance(text.replace(/[¡¿«»*]/g, '')); u.lang = 'es-ES'; u.rate = rate; u.pitch = pitch; u.volume = whisper ? 0.45 : 1;
        const v = speechSynthesis.getVoices().filter(v => v.lang.startsWith('es')); const pick = v.find(v => /Pablo|Alvaro|Álvaro|Jorge|male|Raul|Raúl|Diego|Juan|Carlos|Reed|Eddy|Rocko/i.test(v.name)) || v.find(v => v.lang === 'es-ES') || v[0]; if (pick) u.voice = pick;
        let started = false; u.onstart = () => started = true; u.onend = fin; u.onerror = fin; this.synthVoice = true; speechSynthesis.speak(u);
        timeout(() => { if (!started) fin(); }, est); timeout(fin, est * 2.2 + 2500);
      } catch (e) { timeout(fin, est); } };
      /* frase grabada; si el fichero aún no existe (frases nuevas pendientes de grabar) se dice con la voz del navegador, como las que no tienen id */
      if (id) {
        const a = this.cur = new Audio('assets/voz/' + (voz || this.voz) + '/' + id + '.mp3');
        a.volume = whisper ? 0.85 : 1;
        a.onended = fin;
        a.onerror = () => {
          if (done || this.cur !== a) return;
          this.cur = null;
          if (this.paused) timeout(synth, 0); else synth();
        };
        if (!this.paused) this.playLine(a);
        timeout(fin, est * 2.5 + 6000);
        return;
      }
      synth();
    });
  }
  hush() { try { speechSynthesis.cancel(); } catch (e) { } if (this.curFin && !this.cur) this.curFin(); if (this.cur) { try { this.cur.pause(); } catch (e) { } const f = this.curFin; if (f) f(); } }
}
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();

/* sonidos propios de los Primeros (infectados de 1831): al añadir aquí v_<nombre>.wav sustituye al sonido normal agravado */
const VIEJOS = [];
const SAMPLES = ['chasquidos.wav', 'aullido.wav', 'aviso.wav', 'dolor.wav', 'grunidos.wav', 'grunidos_suaves.wav', 'hachazo.wav', 'reaccion.wav', 'eat_02.ogg', 'eat_04.ogg', 'animal.wav', 'nose.ogg', 'breath.ogg', 'snore.ogg', ...VIEJOS, ...FOLEY];
const SFX = {
  /* pisadas: talón (golpe grave) y después la planta (el material); p cambia de un pie a otro */
  step(A, o, t, p, R) { A.osc(o, t, 0.07, { f: 85 * p, f2: 48, vol: 0.3 }); for (let i = 0; i < 4; i++) A.nz(o, t + 0.015 + i * 0.022 + R() * 0.012, 0.035 + R() * 0.03, { type: 'bandpass', f: (1100 + R() * 2200) * p, q: 1.2, vol: 0.34 - i * 0.05 }); A.nz(o, t + 0.03, 0.09, { type: 'highpass', f: 3600, vol: 0.12 }); },
  stepsand(A, o, t, p, R) { A.osc(o, t, 0.06, { f: 70 * p, f2: 42, vol: 0.22 }); A.nz(o, t + 0.01, 0.16, { type: 'bandpass', f: (520 + R() * 260) * p, f2: 300, q: 0.5, vol: 0.42, a: 0.025 }); A.nz(o, t + 0.07, 0.1, { type: 'highpass', f: 2600, vol: 0.06, a: 0.02 }); },
  steprock(A, o, t, p, R) { A.osc(o, t, 0.05, { f: 150 * p, f2: 70, vol: 0.42 }); A.nz(o, t, 0.025, { type: 'bandpass', f: 2400 * p, q: 1.5, vol: 0.42 }); A.nz(o, t + 0.07, 0.03, { type: 'bandpass', f: (1700 + R() * 600) * p, q: 1.4, vol: 0.22 }); if (R() < 0.3) A.nz(o, t + 0.1, 0.05, { type: 'highpass', f: 4200, vol: 0.1 }); },
  stepmud(A, o, t, p, R) { A.osc(o, t, 0.09, { f: 75 * p, f2: 40, vol: 0.3 }); A.nz(o, t + 0.01, 0.2, { type: 'bandpass', f: 800 * p, f2: 260, q: 1.6, vol: 0.5, a: 0.03 }); A.nz(o, t + 0.16, 0.1, { type: 'bandpass', f: 380, f2: 1100 * p, q: 2.2, vol: 0.3, a: 0.02 }); },
  stepmetal(A, o, t, p, R) { A.osc(o, t, 0.06, { f: 110, f2: 60, vol: 0.4 }); A.nz(o, t, 0.03, { type: 'highpass', f: 3000, vol: 0.3 }); A.osc(o, t, 0.45, { type: 'triangle', f: 523 * p, vol: 0.1 }); A.osc(o, t, 0.3, { f: 1318 * p, vol: 0.05 }); A.osc(o, t, 0.6, { f: 196 * p, vol: 0.08 }); },
  stepsoft(A, o, t, p, R) { A.nz(o, t, 0.09, { type: 'lowpass', f: 500 + R() * 200, vol: 0.35 }); },
  stepwood(A, o, t, p, R) { A.osc(o, t, 0.12, { f: 130 + R() * 30, f2: 70, vol: 0.6 }); A.nz(o, t, 0.05, { f: 600, vol: 0.2 }); if (R() < 0.25) A.osc(o, t + 0.05, 0.35, { type: 'sawtooth', f: 310 + R() * 80, f2: 420, vol: 0.05 }); },
  stepwater(A, o, t, p, R) { A.nz(o, t, 0.35, { type: 'bandpass', f: 1400, f2: 500, q: 0.6, vol: 0.6, a: 0.02 }); A.osc(o, t + 0.05, 0.12, { f: 400 + R() * 300, f2: 900, vol: 0.12 }); },
  stepbone(A, o, t, p, R) { A.nz(o, t, 0.06, { type: 'highpass', f: 2500, vol: 0.6 }); A.osc(o, t, 0.05, { type: 'square', f: 700 + R() * 600, vol: 0.12 }); A.nz(o, t + 0.04, 0.08, { f: 1500, vol: 0.3 }); },
  bell(A, o, t, p, R) { for (const f of [2637, 3520, 4186, 5274]) A.osc(o, t + R() * 0.03, 0.5 + R() * 0.3, { f: f * (0.99 + R() * 0.02), vol: 0.13 }); },
  rattle(A, o, t, p, R) { for (let i = 0; i < 3; i++) { const d = i * 0.05 + R() * 0.03; A.osc(o, t + d, 0.09, { type: 'triangle', f: 1100 + R() * 1800, vol: 0.14 }); A.nz(o, t + d, 0.04, { type: 'highpass', f: 4000, vol: 0.15 }); } },
  shutter(A,o,t,p,R){
    // Deslizamiento de la tranca y resonancia de las hojas a ambos lados de la sima.
    for(const [delay,gain] of [[0,1],[.19,.33],[.41,.14]]){
      const start=t+delay;
      A.nz(o,start,.21,{f:515*p,q:2.1,vol:.19*gain,a:.055});
      A.nz(o,start+.13,.066,{f:1180*p,vol:.32*gain});
      for(const f of [96,153,227,398]){
        A.osc(o,start+.13,.42,{f:f*p,f2:f*p*.96,vol:gain*54/f,a:.002});
      }
    }
  },
  clack(A, o, t, p, R) { A.osc(o, t, 0.05, { type: 'square', f: 1900, vol: 0.12 }); A.nz(o, t, 0.04, { f: 2600, q: 3, vol: 0.5 }); A.osc(o, t + 0.07, 0.04, { type: 'square', f: 1700, vol: 0.07 }); },
  drip(A, o, t, p, R) { const f = 900 + R() * 1400; A.osc(o, t, 0.09, { f, f2: f * 1.8, vol: 0.3 }); },
  click(A, o, t, p, R) { if (A.sample(o, t, 'chasquidos', { rate: p, vol: 1 })) return; const n = 3 + (R() * 6 | 0), gap = 0.05 + R() * 0.06; for (let i = 0; i < n; i++) { A.nz(o, t + i * gap, 0.012, { type: 'bandpass', f: 2400 * p + R() * 500, q: 6, vol: 0.9, a: 0.001 }); A.osc(o, t + i * gap, 0.01, { f: 1500 * p, vol: 0.25, a: 0.001 }); } },
  farclick(A, o, t, p, R) { SFX.click(A, o, t, 0.8, R); },
  sniff(A, o, t, p, R) { if (A.sample(o, t, 'nose', { vol: 0.9 })) { A.sample(o, t + 0.45, 'nose', { rate: 1.1, vol: 0.7 }); return; } for (let i = 0; i < 3; i++) A.nz(o, t + i * 0.22, 0.14, { f: 1800, f2: 900, q: 1.5, vol: 0.25, a: 0.04 }); },
  // chillido: grito ronco de garganta que sube, se rompe y cae, con mucho aire
  screech(A, o, t, p, R) { if (A.sample(o, t, 'aullido', { rate: Math.min(1.2, p), vol: 1.1 })) return; const d = 1.15 + R() * 0.35, f0 = (300 + R() * 60) * p; A.voice(o, t, d, { f: [[0, f0 * 0.7], [0.14, f0 * 1.5], [0.5, f0 * 1.75], [0.8, f0 * 1.2], [1, f0 * 0.6]], F: [[[[0, 800], [0.2, 1150], [1, 850]], 5, 1], [[[0, 1500], [0.25, 2100], [1, 1500]], 7, 0.8], [[[0, 3000], [1, 3300]], 6, 0.45]], rough: 58, depth: 0.85, vol: 0.75, breath: 0.6, a: 0.05, r: 0.3, jit: 0.09, sub: 0.7, drive: 7 });
    A.nz(o, t, d * 0.9, { f: 2600, f2: 3600, q: 1.2, vol: 0.16, a: 0.08 }); },
  farscreech(A, o, t, p, R) { SFX.screech(A, o, t, 0.7, R); },
  // gruñido de ataque: grave, de pecho, con el batido lento de la garganta y un golpe de aire al final
  growl(A, o, t, p, R) { if (A.sample(o, t, 'grunidos', { vol: 1.1 })) return; const d = 0.75 + R() * 0.3; A.voice(o, t, d, { f: [[0, 78], [0.3, 96], [1, 62]], F: [[[[0, 380], [0.4, 620], [1, 420]], 4, 1], [[[0, 950], [0.4, 1250], [1, 900]], 6, 0.55], [[[0, 2500], [1, 2300]], 6, 0.22]], rough: 27, depth: 0.9, vol: 0.9, breath: 0.35, a: 0.06, r: 0.2, jit: 0.1, sub: 0.8, drive: 6 });
    A.nz(o, t + d * 0.55, 0.3, { f: 900, f2: 500, q: 0.8, vol: 0.12, a: 0.08 }); },
  // alerta: gruñido corto e interrogante al oír algo, seguido de chasquidos de garganta
  alert(A, o, t, p, R) { if (A.sample(o, t, 'aviso', { rate: p, vol: 1 })) return; A.voice(o, t, 0.42, { f: [[0, 105 * p], [0.6, 150 * p], [1, 135 * p]], F: [[[[0, 450], [1, 650]], 4, 1], [[[0, 1100], [1, 1400]], 6, 0.5], [[[0, 2600], [1, 2600]], 6, 0.2]], rough: 33, depth: 0.8, vol: 0.7, breath: 0.4, a: 0.03, r: 0.14, jit: 0.08, sub: 0.6 });
    for (let i = 0; i < 4; i++) { const d = 0.5 + i * (0.07 + R() * 0.03); A.nz(o, t + d, 0.012, { f: 2200 + R() * 500, q: 6, vol: 0.7, a: 0.001 }); A.osc(o, t + d, 0.01, { f: 1400, vol: 0.2, a: 0.001 }); } },
  // mordisco: chasquido de mandíbula y desgarro húmedo
  bite(A, o, t, p, R) { if (A.sample(o, t, 'animal', { vol: 1 })) { A.sample(o, t + 0.08, ['eat_02', 'eat_04'], { rate: 0.8, vol: 1 }); return; } A.nz(o, t, 0.03, { f: 1900, q: 3, vol: 0.9, a: 0.001 }); A.osc(o, t, 0.05, { f: 210, f2: 90, vol: 0.6, a: 0.001 }); A.nz(o, t + 0.05, 0.28, { f: 700, f2: 2400, q: 1.6, vol: 0.5, a: 0.05 }); for (let i = 0; i < 5; i++) A.nz(o, t + 0.07 + R() * 0.22, 0.02, { f: 900 + R() * 1800, q: 5, vol: 0.5, a: 0.001 });
    A.voice(o, t + 0.02, 0.4, { f: [[0, 90], [1, 70]], F: [[[[0, 420], [1, 520]], 4, 1], [[[0, 1100], [1, 1000]], 6, 0.4]], rough: 31, depth: 0.9, vol: 0.5, breath: 0.3, sub: 0.8 }); },
  // rugido atronador (el infectado que sale a por el coche) y el coche reventado: chapa, cristales y la alarma que se ahoga
  roar(A, o, t, p, R) { SFX.screech(A, o, t, 0.62 * p, R); SFX.screech(A, o, t + 0.12, 0.45 * p, R); A.nz(o, t, 2.6, { type: 'lowpass', f: 180, f2: 50, vol: 1.6, a: 0.15 }); A.osc(o, t, 2.2, { type: 'sawtooth', f: 70, f2: 34, vol: 0.5, a: 0.1 }); },
  carcrash(A, o, t, p, R) { for (let i = 0; i < 4; i++) { const tt = t + i * 0.42 + R() * 0.1; A.osc(o, tt, 0.3, { f: 110, f2: 38, vol: 1.5, a: 0.002 }); A.nz(o, tt, 0.35, { type: 'bandpass', f: 900 + R() * 1400, q: 3, vol: 0.9, a: 0.002 }); A.nz(o, tt + 0.05, 0.5, { type: 'highpass', f: 5200, vol: 0.35, a: 0.01 }); }
    for (let i = 0; i < 9; i++) { A.osc(o, t + 0.5 + i * 0.13, 0.09, { type: 'square', f: 2350 - i * 150, vol: 0.14 }); } A.nz(o, t + 1.7, 0.9, { type: 'highpass', f: 6500, vol: 0.4, a: 0.02 }); },
  scream(A, o, t, p, R) { A.voice(o, t, 1.0 + R() * 0.4, { f: [[0, 330 * p], [0.12, 560 * p], [0.6, 470 * p], [1, 210 * p]], F: [[[[0, 900], [1, 700]], 5, 1], [[[0, 1700], [1, 1300]], 7, 0.7], [[[0, 2900], [1, 2600]], 6, 0.35]], rough: 22, depth: 0.6, vol: 0.9, breath: 0.4, a: 0.02, r: 0.25, jit: 0.1, sub: 0.3, drive: 6 }); },
  cstep(A, o, t, p, R) { A.nz(o, t, 0.05, { type: 'lowpass', f: 700, vol: 0.5 }); A.osc(o, t, 0.05, { f: 120, f2: 70, vol: 0.3 }); },
  // muerte: grito que se quiebra y se ahoga en un estertor húmedo
  death(A, o, t, p, R) { if (A.sample(o, t, 'dolor', { rate: 0.95, vol: 1.2 })) { A.osc(o, t + 0.9, 0.3, { f: 75, f2: 32, vol: 0.9, a: 0.004 }); return; } A.voice(o, t, 1.0, { f: [[0, 420], [0.12, 520], [0.6, 260], [1, 120]], F: [[[[0, 950], [1, 600]], 5, 1], [[[0, 1900], [1, 1200]], 7, 0.7], [[[0, 3100], [1, 2600]], 6, 0.35]], rough: 50, depth: 0.85, vol: 0.75, breath: 0.6, a: 0.02, r: 0.25, jit: 0.1, sub: 0.7, drive: 7 });
    A.voice(o, t + 0.85, 1.5, { f: [[0, 110], [1, 48]], F: [[[[0, 480], [1, 330]], 4, 1], [[[0, 1100], [1, 800]], 6, 0.4]], rough: 19, depth: 1, vol: 0.5, breath: 0.6, a: 0.12, r: 0.9, jit: 0.12, sub: 0.9 });
    for (let i = 0; i < 7; i++) A.nz(o, t + 1 + R() * 1.1, 0.025, { f: 500 + R() * 900, q: 5, vol: 0.35, a: 0.002 }); A.osc(o, t + 0.7, 0.3, { f: 75, f2: 32, vol: 0.9, a: 0.004 }); A.nz(o, t + 0.7, 0.2, { type: 'lowpass', f: 450, vol: 0.6, a: 0.004 }); },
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
  torch(A, o, t, p, R) { A.nz(o, t, 0.9, { type: 'lowpass', f: 300, f2: 900, vol: 0.5, a: 0.12 }); A.nz(o, t + 0.05, 0.5, { type: 'bandpass', f: 1400, f2: 500, q: 0.7, vol: 0.2, a: 0.08 }); },   // la llama prende
  ember(A, o, t, p, R) { const n = 1 + (R() * 3 | 0); for (let i = 0; i < n; i++) A.nz(o, t + R() * 0.25, 0.012 + R() * 0.02, { type: 'bandpass', f: 1800 + R() * 3500, q: 4, vol: 0.25 + R() * 0.3, a: 0.001 }); A.nz(o, t, 0.5, { type: 'lowpass', f: 260, vol: 0.1, a: 0.15 }); },   // chasquidos de la antorcha
  tape(A, o, t, p, R) { A.nz(o, t, 0.7, { f: 1500, f2: 3800, q: 3, vol: 0.5, a: 0.05 }); A.nz(o, t + 0.75, 0.1, { f: 900, vol: 0.4 }); },
  // hacha cortando el aire
  swing(A, o, t, p, R) { A.whoosh(o, t, 0.3, { f: 280, f2: 1500 + R() * 400, q: 2.2, vol: 1.3 }); A.whoosh(o, t + 0.03, 0.24, { f: 1200, f2: 5200, q: 1.2, vol: 0.35 }); },
  // hachazo en carne: golpe sordo, filo que entra y crujido
  hit(A, o, t, p, R) { if (A.sample(o, t, 'hachazo', { vol: 1.2 })) return; A.osc(o, t, 0.14, { f: 120, f2: 42, vol: 1.2, a: 0.001 }); A.nz(o, t, 0.07, { type: 'lowpass', f: 2600, f2: 500, vol: 1, a: 0.001 }); A.nz(o, t + 0.01, 0.22, { f: 520, f2: 1700, q: 1.4, vol: 0.55, a: 0.02 });
    for (let i = 0; i < 4; i++) A.nz(o, t + 0.015 + R() * 0.09, 0.016, { f: 1500 + R() * 2600, q: 6, vol: 0.6, a: 0.001 }); A.nz(o, t + 0.12, 0.3, { f: 380, f2: 180, q: 0.7, vol: 0.3, a: 0.03 }); },
  // te muerden: impacto en el cuerpo y un quejido ahogado
  hurt(A, o, t, p, R) { A.osc(o, t, 0.16, { f: 95, f2: 40, vol: 1.1, a: 0.001 }); A.nz(o, t, 0.1, { type: 'lowpass', f: 1100, vol: 0.8, a: 0.001 }); A.nz(o, t + 0.02, 0.18, { f: 1400, f2: 500, q: 1, vol: 0.3, a: 0.01 });
    A.voice(o, t + 0.05, 0.34 + R() * 0.1, { f: [[0, 185], [0.2, 215], [1, 128]], F: [[[[0, 720], [1, 560]], 6, 1], [[[0, 1240], [1, 1050]], 8, 0.6], [[[0, 2600], [1, 2450]], 8, 0.25]], rough: 0, depth: 0, vol: 0.55, breath: 0.5, a: 0.02, r: 0.2, jit: 0.04, sub: 0, drive: 2 }); },
  shotgun(A, o, t) { A.nz(o, t, 0.7, { type: 'lowpass', f: 6000, f2: 180, vol: 2.8, a: 0.001 }); A.osc(o, t, 0.4, { f: 110, f2: 26, vol: 2.2, a: 0.001 }); A.nz(o, t + 0.02, 0.12, { type: 'bandpass', f: 2400, q: 0.8, vol: 1.2, a: 0.001 }); A.nz(o, t + 0.12, 2.2, { type: 'lowpass', f: 700, f2: 90, vol: 0.7, a: 0.05 }); },
  pump(A, o, t) { A.nz(o, t, 0.05, { type: 'bandpass', f: 1500, q: 3, vol: 0.7, a: 0.001 }); A.osc(o, t, 0.04, { type: 'square', f: 240, vol: 0.12 }); A.nz(o, t + 0.16, 0.06, { type: 'bandpass', f: 1100, q: 3, vol: 0.8, a: 0.001 }); A.osc(o, t + 0.16, 0.05, { type: 'square', f: 180, vol: 0.14 }); },
  gore(A, o, t, p, R) { A.nz(o, t, 0.16, { type: 'lowpass', f: 900, f2: 250, vol: 1.3, a: 0.002 }); A.nz(o, t + 0.03, 0.22, { type: 'bandpass', f: 1700 + R() * 500, f2: 500, q: 1.5, vol: 0.55, a: 0.01 }); A.osc(o, t, 0.12, { f: 95, f2: 38, vol: 1.1, a: 0.001 }); for (let i = 0; i < 4; i++) A.nz(o, t + 0.12 + R() * 0.35, 0.03, { type: 'bandpass', f: 2200 + R() * 1500, q: 4, vol: 0.2 }); },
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
  pain(A, o, t, p, R) { if (A.sample(o, t, 'reaccion', { vol: 1.3 })) return; SFX.screech(A, o, t, 1.4, R); },
  murmur(A, o, t, p, R) { if (A.sample(o, t, 'grunidos_suaves', { rate: p, vol: 0.9 })) return; SFX.breath(A, o, t, p, R); },
  // Doble inspiración entrecortada; el aire sale vibrando por una garganta
  // estrecha. Posición y reverberación las resuelve la salida 3D del juego.
  gasp(A,o,t,p,R) {
    const k=p*(.94+.12*R()), ex=t+.65+.15*R();
    A.sample(o,t,'breath',{rate:.86,vol:1.2});
    A.voice(o,t,.59,{
      f:[[0,63*k],[.54,104*k],[.78,124*k],[1,78*k]],
      F:[[[[0,360*k],[.66,620*k],[1,700*k]],3,.66],
         [[[0,790*k],[.8,1640*k],[1,1250*k]],4,.43]],
      breath:1.6,rough:33,depth:.94,vol:.16,a:.23,r:.22,jit:.15,sub:.8,drive:3
    });
    A.whoosh(o,t,.43,{f:420*k,f2:1680*k,q:1.6,vol:.21,peak:.69});
    A.whoosh(o,t+.34,.24,{f:640*k,f2:2050*k,q:2,vol:.18,peak:.54});
    A.voice(o,ex,1.22,{
      f:[[0,88*k],[.24,109*k],[.63,71*k],[1,49*k]],
      F:[[[[0,560*k],[.3,720*k],[1,245*k]],3,.86],
         [[[0,1540*k],[.4,1230*k],[1,690*k]],5,.48]],
      breath:1.16,rough:21,depth:.94,vol:.31,a:.12,r:.67,jit:.11,sub:.7,drive:2.7
    });
    A.whoosh(o,ex,.99,{f:1050*k,f2:440*k,q:1,vol:.37,peak:.34});
  },
  breath(A, o, t, p, R) { if (A.sample(o, t, ['breath', 'snore'], { rate: 0.7, vol: 2.2 })) return; A.nz(o, t, 0.5, { f: 900, f2: 500, q: 1, vol: 0.25, a: 0.18 }); A.nz(o, t + 0.6, 0.6, { f: 600, f2: 400, q: 1, vol: 0.18, a: 0.2 }); },
  cough(A, o, t) { A.nz(o, t, 0.14, { f: 900, q: 1, vol: 0.8, a: 0.005 }); A.nz(o, t + 0.2, 0.18, { f: 750, q: 1, vol: 0.7, a: 0.005 }); },
};
