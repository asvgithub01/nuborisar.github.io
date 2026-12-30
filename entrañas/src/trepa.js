import * as THREE from 'three';
import { CS } from './world.js';

const V=THREE.Vector3;
const up=new V(0,1,0), lateral=new V(1,0,0);

// La pared no es vertical: es el flanco donde la bóveda se cierra contra
// el suelo. Buscar una sección despejada desde la que se pueda trepar.
function wall(W,x,z) {
  const d=W.dist(x,z);
  if (d>1.55 || d<.72 || !W.hasVault(x,z) || W.blocked(x,z,.22)) return;
  const dx=W.dist(x-.4,z)-W.dist(x+.4,z), dz=W.dist(x,z-.4)-W.dist(x,z+.4);
  const length=Math.hypot(dx,dz);
  if (length<.2) return;
  const ux=dx/length,uz=dz/length;
  let reach=0;
  while (reach<2 && W.dist(x+ux*reach,z+uz*reach)>.32) reach+=.08;
  if (reach>=2) return;
  const points=[new V(x,W.floorY(x,z),z)];
  const footX=x+ux*reach,footZ=z+uz*reach;
  const bottom=W.floorY(footX,footZ), top=W.ceilY(footX,footZ)-.06;
  if (top-bottom<.28) return;
  points.push(new V(footX,bottom+.12,footZ));
  // Seguir el perfil real hacia arriba y hacia dentro. Evitar que el
  // cuerpo pase entre una estalactita y su anclaje en mitad del giro.
  for(let i=0;i<=6;i++) {
    const t=reach*(1-i/6),px=x+ux*t,pz=z+uz*t,y=W.ceilY(px,pz)-.055;
    if(W.hitsSpur(px,y-.35,pz,.55) || W.wallBetween(x,z,px,pz)) return;
    points.push(new V(px,y,pz));
  }
  // Rematar la subida siguiendo la pendiente hacia el techo, hasta
  // que se suavice o encontremos otra obstrucción.
  for(let i=1;i<=5;i++) {
    const px=x-ux*.3*i,pz=z-uz*.3*i,y=W.ceilY(px,pz)-.055;
    if(!W.navOk(px,pz) || !W.hasVault(px,pz) || y<points.at(-1).y-.05) break;
    points.push(new V(px,y,pz));
  }
  const curve=new THREE.CatmullRomCurve3(points);
  curve.arcLengthDivisions=40;
  return {curve, length:curve.getLength(), yaw:Math.atan2(ux,uz), x,z};
}

// Búsqueda local una sola vez al levantarse, no un A* por pared y fotograma.
// Los nodos son los de navegación del suelo, sin atajos por esquinas.
export function routeToWall(W,from,avoid,reserved) {
  // Un disparo en plena trepa puede tirarlo al pie de la pared, justo
  // fuera de la rejilla transitable. Empezar en el primer apoyo libre.
  const source=W.navOk(from.x,from.z) ? from : W.findPath(from.x,from.z,from.x,from.z)?.[0];
  if (!source) return;
  const sx=Math.round(source.x/CS),sz=Math.round(source.z/CS);
  const queue=[{x:sx*CS,z:sz*CS}], seen=new Set([sz*1024+sx]);
  for(let i=0;i<queue.length && i<3200;i++) {
    const node=queue[i], {x,z}=node;
    const climb=W.navOk(x,z) && !reserved?.some(p=>(p.x-x)**2+(p.z-z)**2<1.3**2) && wall(W,x,z);
    if(climb) {
      const path=[];
      for(let p=node;p;p=p.prev) path.push(p);
      climb.path=path.reverse();
      return climb;
    }
    for(let dz=-1;dz<=1;dz++) for(let dx=-1;dx<=1;dx++) {
      const px=x+dx*CS,pz=z+dz*CS,key=(pz*1024+px)/CS;
      if(seen.has(key) || !W.navOk(px,pz)) continue;
      if(dx && dz && (!W.navOk(px,z) || !W.navOk(x,pz))) continue;
      if(avoid && (px-avoid.x)**2+(pz-avoid.z)**2<.95**2 &&
          (px-avoid.x)**2+(pz-avoid.z)**2<=(x-avoid.x)**2+(z-avoid.z)**2) continue;
      seen.add(key);
      queue.push({x:px,z:pz,prev:node});
    }
  }
}

// +Z mira hacia la pared al llegar, luego hacia arriba y finalmente
// hacia el interior. Girar sobre el eje lateral, nunca hacer un tonel.
const tangent=new V(),rear=new V(),pitch=new THREE.Quaternion();
export function climbPose(route,t,pos,orientation) {
  const {curve,yaw}=route;
  curve.getPointAt(t,pos);
  // Orientar el lomo entre los dos pares de patas, no según la tangente
  // de un solo punto (en un canto afilado provocaba un latigazo).
  const span=.46/route.length;
  curve.getPointAt(Math.max(0,t-span),rear);
  curve.getPointAt(Math.min(1,t+span),tangent).sub(rear);
  const forward=tangent.x*Math.sin(yaw)+tangent.z*Math.cos(yaw);
  const angle=Math.atan2(Math.max(0,tangent.y),forward);
  orientation.setFromAxisAngle(up,yaw).multiply(pitch.setFromAxisAngle(lateral,-angle));
}
