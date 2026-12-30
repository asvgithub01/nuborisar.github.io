// Capas cortas Kenney CC0. El nivel que atrae a los infectados está en
// player.js: mezclar más bajo aquí no cambia el radio de audición.
const variants = (family,ids=[0,1,2]) => ids.map(i=>family+'_00'+i);
const cloth = ['cloth1','cloth2','cloth3'], straps = ['beltHandle1','beltHandle2'];
const canvas = ['clothBelt','clothBelt2'], leather = ['handleSmallLeather','handleSmallLeather2'];
const plank = variants('impactWood_medium'), tin = variants('impactTin_medium');
const metal = variants('impactMetal_medium'), stone = variants('impactMining');
const soft = variants('impactSoft_medium'), plate = variants('impactPlate_light');
const wood = variants('footstep_wood'), rock = variants('footstep_concrete');
const dirt = variants('footstep_grass'), felt = variants('footstep_carpet');
// Cada fila: toma, ganancia, velocidad, retardo, probabilidad.
const takes = {
  step: [[rock,.59,.79],[dirt,.76,.88,.021],[soft,.19,.64,.035]],
  stepsand: [[felt,.78,.85],[dirt,.88,.65,.014]],
  steprock: [[rock,.94,.87],[stone,.15,.68,.054,.4]],
  stepsoft: [[felt,.85,.82],[cloth,.24,.71,.04,.5]],
  stepwood: [[wood,.97,.85],[['creak1','creak2','creak3'],.23,.85,.03,.18]],
  stepmetal: [[rock,.73,.81],[metal,.53,.73,.015]],
  stepmud: [[dirt,.96,.68],[felt,.79,.69,.035]],
  stepbone: [[dirt,.72],[plank,.55,1.42,.032],[plank,.3,1.57,.087,.65]],
  cstep: [[felt,.9,.72],[soft,.24,.74,.026]],
  rattle: [[canvas,.84,.92],[straps,.52,.9,.068,.77],[['metalPot1','metalPot2','metalPot3'],.065,1.22,.103,.49]],
  clack: [[leather,1.04],[plate,.39,.85,.026]],
  bell: [[variants('impactBell_heavy',[2,3,4]),.18,1.53,.031],[plate,.1,1.6,.111,.48]],
  cans: [[tin,.81,.82],[tin,.54,1.12,.09],[tin,.47,.77,.23],[metal,.44,1,.41]],
  zip: [[canvas,.95],[straps,1.25,1.11,.12],[leather,1.4,.91,.26]],
  pickup: [[leather,1.38],[cloth,.46,1.16,.037]],
  paper: [[['bookFlip2','bookFlip3'],1.32],[cloth,.27,1.2,.01]],
  door: [[['doorOpen_1','doorOpen_2'],.68,.89],['metalClick',.89,.85],['creak3',.25,.78,.25,.5]],
  shut: [[['creak1','creak2'],.41,.94],[['doorClose_1','doorClose_3'],.52,.88,.24]],
  // Tirones del cordel: cáñamo contra la anilla, luego el tope de madera.
  cord: [[straps,.92,.79],[plate,.26,.56,.05],[plank,.31,.52,.11]],
  closeCord: [[straps,.9,.79],[plate,.25,.56,.05],[plank,.31,.52,.11],
    [straps,.98,.76,.69],[plate,.24,.56,.75],[plank,.32,.52,.8]],
  pulley: [[['creak1','creak2','creak3'],.78,.53],[plate,.39,.68,.26],[metal,.28,.54,.39],[plate,.21,.53,.78,.62]],
  shelf: [[plank,.49,.65],[['creak1','creak2'],1,.53],[plank,.55,.72,.56]],
  locked: [['metalLatch',.45,.82],[plank,.39,.78,.055],['metalClick',1.33,.89,.16]],
  flick: [['metalClick',1.51,1.26]],
  dry: [['metalLatch',.42,1.29]],
  pump: [[metal,.61,.8],['metalLatch',.83,.85,.23]],
  rockhit: [[stone,.76,.77],[rock,.49,.68,.097],[stone,.29,1.11,.18]],
  thud: [['impactSoft_heavy_002',.85,.68],['dropLeather',.61,.71,.07],[dirt,.8,.69,.13]],
  bang: [[plank,.93,.69],[soft,.8,.47,.038]],
  ui: [[leather,.87,1.32]],
};
export const FOLEY = [...new Set(Object.values(takes).flat().flatMap(([k])=>k))].map(k=>k+'.ogg');
export function playFoley(A,name,o,t,p){
  const layers=takes[name];
  if (!layers) return false;
  const last = A.lastTake ||= new Map();
  let played=false;
  for(const [sounds,gain,rate=1,delay=0,chance=1] of layers){
    if (Math.random()>chance) continue;
    let clip=sounds;
    if(Array.isArray(sounds)){
      const range=sounds.filter(x=>x!==last.get(sounds) && A.smp[x]);
      clip=range[Math.floor(Math.random()*range.length)] || sounds.find(x=>A.smp[x]);
      last.set(sounds,clip);
    }
    played = A.sample(o,t+delay*(.92+Math.random()*.16),clip,{rate:p*rate,vol:gain*(.88+.12*Math.random())}) || played;
  }
  return played;
}

// Un solo barrido continuo con armónicos de bocina y eco de pared. No
// reiniciar osciladores en cada ciclo: la sirena se aleja al empezar a hablar.
export function patrol(A,pos) {
  if(!A.ready) return ()=>{};
  const c=A.ctx, t=c.currentTime, out=A.out(pos,1,.78);
  const horn=c.createOscillator(), amp=c.createGain(), lp=c.createBiquadFilter();
  const echo=c.createDelay(.3), gain=c.createGain();
  horn.setPeriodicWave(c.createPeriodicWave(new Float32Array(9),new Float32Array([0,1,.47,.35,.13,.09,.04,.035,.02])));
  const glide = new Float32Array(601);
  for(let i=0;i<glide.length;i++){
    const s=i/50, u=s<4.2?s/4.2:1+(s-4.2)/3.9;
    glide[i]=592+781*(.5-.5*Math.cos(u*2*Math.PI))**1.26+5*Math.sin(10*s);
  }
  horn.frequency.setValueCurveAtTime(glide,t,12);
  lp.type='lowpass';lp.frequency.setValueAtTime(810,t);lp.frequency.linearRampToValueAtTime(2250,t+3.1);
  amp.gain.setValueAtTime(.016,t);amp.gain.linearRampToValueAtTime(.28,t+2);
  amp.gain.linearRampToValueAtTime(.112,t+2.7);amp.gain.linearRampToValueAtTime(.065,t+5);
  amp.gain.exponentialRampToValueAtTime(.001,t+11);
  horn.connect(lp).connect(amp).connect(out);
  echo.delayTime.value=.142;gain.gain.value=.29; amp.connect(echo).connect(gain).connect(out);
  horn.start(t); horn.stop(t+12.1);
  // La sirena se aleja al hablar. El motor queda al ralentí hasta que
  // se tapa el boquete (o se cancela la emboscada).
  const motor=c.createOscillator(), idle=c.createGain();
  motor.type='triangle'; motor.frequency.value=73;
  idle.gain.setValueAtTime(0,t); idle.gain.linearRampToValueAtTime(.085,t+4);
  motor.connect(idle).connect(out); motor.start(t);
  return ()=>{ out.gain.setTargetAtTime(0,c.currentTime,.025); motor.stop(c.currentTime+.15); };
}
