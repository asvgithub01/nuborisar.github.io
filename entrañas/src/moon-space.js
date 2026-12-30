// Capítulo 2. Plano local: el eje longitudinal es -Z. Las cajas de
// arquitectura son comunes al movimiento, los disparos y la vista de los vigías.
export function makeSpace() {
  const walls = [],crossing={d:47.5,half:1.04};
  const deck=(x,z)=>Math.abs(x)<3.64&&Math.abs(z+crossing.d)<.97;
  const W = {walls,crossing, deepReady:true, inter:[], zones:[], doors:[], lamps:[], sources:[],
    bodies:[], tv:{on:false}, secret:{open:false}, N:{A:{x:-3,z:-.5}},
    floorY:(x,z)=>deck(x,z)?.048:0, terrainY:()=>0, ceilY:()=>14, inHouse:()=>false, inWater:()=>false, lowPass:()=>false,
    surface:(x,z)=>deck(x,z)?'wood':
      (z < -33.5 && z > -58.5 && Math.abs(x+10.4)<3 || z < -37 && z > -53 && Math.abs(x)<3) ? 'water' : 'rock',
    addInter(it){it.on=true;W.inter.push(it);return it;},
    solid(x,d,width,depth,h=12){
      const b = {x0:x-width/2,x1:x+width/2,z0:-d-depth/2,z1:-d+depth/2,h,on:true};
      walls.push(b); return b;
    },
    blocked(x,z,r=.32,y=0){
      if(Math.abs(x)>16-r || z>4-r || z< -97+r)return true;
      return walls.some(b=>b.on && y<b.h && x>b.x0-r && x<b.x1+r && z>b.z0-r && z<b.z1+r);
    },
    support(x,z){
      let floor=W.floorY(x,z);
      for(const b of walls)if(b.on && x>b.x0 && x<b.x1 && z>b.z0 && z<b.z1)floor=Math.max(floor,b.h);
      return floor;
    },
    navOk(x,z){return !W.blocked(x,z,.38);},
    dist(x,z){return W.blocked(x,z,.01)?-1:2;},
    navLine(x,z,u,v){return W.clear(x,.05,z,u,.05,v,.31);},
    wallBetween(x,z,u,v){return !W.clear(x,.85,z,u,.85,v);},
    // Intersección por intervalos. Un pretil tapa al jugador agachado pero
    // deja la cabeza de pie expuesta. Nunca se atraviesan láminas delgadas.
    clear(x,y,z,u,h,v,r=0){
      const dx=u-x||1e-8,dz=v-z||1e-8;
      for(const b of walls){
        if(!b.on || Math.min(y,h)>b.h)continue;
        const a=(b.x0-r-x)/dx,c=(b.x1+r-x)/dx,e=(b.z0-r-z)/dz,f=(b.z1+r-z)/dz;
        const lo=Math.max(0,Math.min(a,c),Math.min(e,f)),hi=Math.min(1,Math.max(a,c),Math.max(e,f));
        if(lo<=hi && y+(h-y)*(h>y?lo:hi)<b.h)return false;
      }
      return true;
    }
  };
  // Búsqueda en rejilla, cacheada hasta que cambie una puerta. Devuelve el
  // camino más corto al punto alcanzable más próximo si el objetivo es sólido.
  const cols=65, size=cols*203, prev=new Int32Array(size),q=new Int32Array(size);
  const X=k=>(k%cols)*.5-16,Z=k=>4-Math.floor(k/cols)*.5;
  const nearest=(x,z)=>Math.round((x+16)*2)+cols*Math.round((4-z)*2);
  let grid;
  W.invalidate=()=>{grid=null;};
  W.path=(x,z,u,v)=>{
    if(!grid)grid=Uint8Array.from({length:size},(_,k)=>W.navOk(X(k),Z(k)));
    if(W.navLine(x,z,u,v))return [{x:u,z:v}];
    const start=nearest(x,z);
    let best=start, score=Infinity, n=1;
    q[0]=start; prev.fill(-1); prev[start]=start;
    for(let i=0;i<n;i++){
      const k=q[i],s=(X(k)-u)**2+(Z(k)-v)**2;
      if(s<score){score=s;best=k;if(s<.13)break;}
      for(const j of [k-1,k+1,k-cols,k+cols])if(grid[j] && prev[j]===-1){
        prev[j]=k; q[n++]=j;
      }
    }
    const result=[];
    for(let j=best;j!==start;j=prev[j])result.push({x:X(j),z:Z(j)});
    result.reverse();
    return result;
  };
  return W;
}
