import { reels } from './moon-script.js';

// Los vídeos siguen a la historia, no a un temporizador. Se descartan
// comentarios desfasados (p.ej. «medio ojo» si ya encendiste ambos).
export function recordings(G,M){
  const P=G.player,E=G.enemies,f=G.flags;
  let gap=0,quiet=0;
  const safe=()=>M.gaze.phase==='idle' && G.state==='play' && !G.selfie && !G.build && !G.inv.isOpen &&
    !G.carry && P.alive && !E.hunting && !E.watched && !E.alarm && E.exposure<.01 &&
    E.nearest>5 && !P.proj.length && !P.swing && !P.dmgFx && !G.decoys.length;
  function next(){
    const d=-P.pos.z;
    const available=[
      M.time>4 && d<14,
      d>=16 && d<31,
      d>=31 && d<59 && !f.project,
      d>=41 && d<59 && !f.project,
      f.film && !f.project,
      f.project && !f.west && !f.east,
      !!f.west!==!!f.east,
      f.west && f.east
    ];
    // El negativo es opcional; darle prioridad si acabamos de recogerlo.
    const order=f.film?[4,0,1,2,3,5,6,7]:[0,1,2,3,4,5,6,7];
    return reels[order.find(i=>available[i]&&!f['vlog_'+reels[i].id])];
  }
  M.deferAuto=()=>{gap=13;quiet=0;};
  M.recorded=id=>{
    M.deferAuto();
    if(!G.test)P.phone=Math.max(0,P.phone-(id==='lunaLibre'?3:1));
    if(!P.phone)P.nv=false;
    const count=reels.filter(r=>f['vlog_'+r.id]).length;
    G.toast('Vídeo guardado · La sima '+count+'/8');
  };
  M.selfie=()=>{
    if(M.gaze.phase!=='idle')return G.toast('No enciendas la pantalla. Te están mirando.');
    if(!safe())return G.toast('Busca cobertura y espera a que pase la patrulla.');
    if(P.phone<1&&!G.test)return G.toast('El móvil no tiene batería.');
    const reel=next();
    if(!reel && P.phone<3 && !G.test)return G.toast('Reserva la batería para los vídeos de la sima.');
    G.vlog(reel?.id || 'lunaLibre');
  };
  M.recordTick=dt=>{
    gap=Math.max(0,gap-dt);
    quiet=safe()?quiet+dt:0;
    if(!M.auto || quiet<1.6 || (P.phone<1&&!G.test) || P.target || P.vel.length()>3)return;
    const reel=next();
    if(reel && (!gap || reel===reels[7] && gap<8))G.vlog(reel.id);
  };
  M.available=()=>safe() && (G.test||P.phone>=1) && !!next();
  M.auto=!f.manualVideos;
}
