// Mapa 1: lo que sabe Dani y lo que aún puede enseñar con el móvil.
// No confundir haber entrado en una zona con haber grabado la escena.
const near=(a,b,r)=>Math.hypot(a.x-b.x,a.z-b.z)<=r;
export function knowsHouse(f) {
  return f.zone_z_house || f.triedDoor || f.zone_z_living || f.zone_z_lab;
}
export function sleepers(G) {
  return G.enemies.list.some(e=>e.state==='sleep' && near(e.pos,G.world.N.F,10));
}
export function cellAlive(G) {
  return !G.flags.cell && G.enemies.list.some(e=>e.id==='specimen' && e.state!=='dead');
}
export function inLab(G) {
  const {world:W,player:{pos}}=G;
  return W.inHouse(pos.x,pos.z) && W.secret.open && pos.x>W.HOUSE.x0+14;
}
export function canFilm(G,id) {
  const {world:W,player:{pos:p},flags:f}=G, n=W.N;
  if(f['vlog_'+id]) return false;
  switch(id) {
    case 'camp': return near(p,n.C,8) && !f.readLab && !f.sms;
    case 'water': return near(p,n.E2,9);
    case 'rock': return near(p,n.G,10) && !f.readLab && !f.sms;
    case 'nest': return near(p,n.F,11) && sleepers(G);
    case 'house': return W.inHouse(p.x,p.z) && p.x<W.HOUSE.x0+7 && !W.secret.open && !f.zone_z_lab;
    case 'lab': return inLab(G) && f.readLab && !f.sms;
    case 'sheriff': return f.sheriff && near(p,G.twist.BP,10);
    case 'mine': return f.fuse && near(p,n.K,7);
    default: return false;
  }
}

// Solo cuenta una grabación terminada. Los papeles de Hale necesitan
// corroboración independiente; dos selfies cualesquiera no son pruebas.
export function proof(flags,notes) {
  return !!((flags.vlog_lab || flags.vlog_sheriff || flags.filmedEvidence) &&
    notes.includes('lab1') && ['labfoto','blackwood','informe52','buzon'].some(id=>notes.includes(id)));
}

// Las dos elecciones implican subir. La explosión no cura al huésped.
export function escapeKind(choice,bites) {
  return bites>=3 ? 'infectado' : choice;
}
