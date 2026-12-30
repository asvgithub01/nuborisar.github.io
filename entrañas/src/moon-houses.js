import * as THREE from 'three';
import { boxUV, mat } from './assets.js';
import { mulberry } from './util.js';

// Casas del canal: mampostería en seco, entramado y cubiertas de lajas.
// La fachada mira hacia +Z. Conservar los huecos de los ojos y la planta
// de colisión, pero separar las viviendas del circuito de las farolas.
export function canalHouses(W,{block,add,slate,black,iron,timber,roof}){
  const rand=mulberry(186304);
  const wood=mat('weathered_plank_siding',1,1,{color:0xe5b78b});
  const tile=mat('rock_wall_10',1,1,{color:0x858782,roughness:.88});
  function house(x,d,w,b,h){
    const front=d-b*.5, eaves=h-.04, rise=.94+rand()*.63, half=b/2+.27;
    W.solid(x,d,w,b,h+.8);
    block(slate,x,h*.5,d,w,h,b);
    // Madera maciza: orientar la veta con el largo y alternar el corte.
    function board(u,y,v,length,width,depth,angle=0,side=0){
      const g=boxUV(length,width,depth,2);
      const uv=g.attributes.uv,offset=rand(),row=(.5+Math.floor(rand()*13))/13;
      for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)+offset,row+(uv.getY(i)-width/4)*.43);
      g.rotateZ(angle).rotateY(side);
      add(g,wood,x+u,y,front+v);
    }
    const lintel=rand()>.5?timber:wood;
    // Hiladas irregulares en el zócalo. Las esquinas traban los dos muros.
    for(let j=0;j<3;j++){
      const course=(len,side)=>{
        for(let l=-len/2;l<len/2-.06;){
          const a=Math.min(len/2-l,.33+rand()*.6);
          const center=l+a/2,offset=.032+rand()*.044;
          block(rand()<.4?tile:slate,x+(side?side*(w/2+offset):center),.119+j*.227,
            side?d+center:front-offset,side ? .146 : a-.012,.204+rand()*.025,side?a-.012:.146,0,0,(rand()-.5)*.069);
          l+=a;
        }
      };
      course(w,0);course(b,-1);course(b,1);
    }
    for(const s of [-1,1]){
      const u=s*(w/2-.06);
      board(u,h/2,-.109,h,.18,.19,Math.PI/2);
      board(u,h/2,b-.06,h,.18,.19,Math.PI/2);
      board(u+s*.061,.73,b/2,b+.21,.16,.17,0,Math.PI/2);
      board(u+s*.061,h-.18,b/2,b+.21,.16,.17,0,Math.PI/2);
      // Cruces de San Andrés sobre el muro lateral, no en el paso.
      const riseSide=h-1.11;
      for(const k of [-1,1])
        board(u+s*(.088+k*.012),.73+riseSide/2,b/2,Math.hypot(b-.24,riseSide),.124,.116,
          k*Math.atan2(riseSide,b-.24),Math.PI/2);
      board(u-s*.415,h-.53,-.154,1.15,.123,.114,s*.82);
      board(u+s*.077,h-.52,.46,1.08,.12,.12,-.78,Math.PI/2);
      // Hastial y cabios. La cumbrera sigue X; cada fila solapa la anterior.
      const steps=7;
      for(let j=0;j<steps;j++)block(lintel,x+u,eaves+(j+.5)*rise/steps,d,.146,rise/steps-.008,b*(1-j/steps));
      const angle=Math.atan2(rise,half);
      block(roof,x,eaves+rise/2,d+s*half/2,w+.62,.11,Math.hypot(rise,half)+.06,-s*angle);
      for(let row=0;row<8;row++){
        const q=(row+.5)/8;
        block(tile,x,eaves+rise*(1-q)+.061,d+s*q*half,w+.68+rand()*.08,.079,
          Math.hypot(rise,half)/8+.045,-s*angle*.86);
      }
      for(let j=0;j<6;j++){
        const dx=(j/5-.5)*(w+.51);
        board(dx,eaves+rise/2-.115,b/2+s*half/2,Math.hypot(rise,half)+.21,.144,.117,-s*angle,Math.PI/2);
      }
    }
    board(0,h-.19,-.137,w+.45,.235,.22);
    board(0,eaves+rise+.09,b/2,w+.8,.164,.25);
    for(const s of [-1,1]){
      const u=s*w*.28,y=h*.58;
      W.shutters.push([x+u,y,-front+.065]);
      block(black,x+u,y,front-.062,.59,.79,.06);
      for(const k of [-1,1]){
        board(u+k*.326,y,-.101,.97,.083,.15,Math.PI/2);
        board(u,y+k*.438,-.118,.86,.103,.19);
        block(iron,x+u+k*.316,y,front-.189,.045,.089,.034);
      }
    }
    // Portal bajo, con tabla cruzada, herrajes y anilla.
    const dw=Math.min(1.09,w*.285),dh=w<3?1.67:1.94+rand()*.13;
    block(black,x,dh*.5,front-.141,dw,dh,.05);
    for(let i=0;i<6;i++)board(((i+.5)/6-.5)*dw,dh*.5,-.177,dh-.05,dw/6-.009,.061,Math.PI/2);
    for(const s of [-1,1]){
      board(s*(dw/2+.059),dh/2,-.17,dh,.127,.17,Math.PI/2);
      board(0,dh/2+s*.66,-.223,dw,.105,.05);
      block(iron,x-dw*.34,dh/2+s*.66,front-.26,.32,.068,.025);
    }
    board(0,dh/2,-.218,Math.hypot(dw-.14,1.19),.084,.06,Math.atan2(1.19,dw-.14));
    board(0,dh+.033,-.18,dw+.41,.166,.22);
    add(new THREE.TorusGeometry(.065,.015,5,12),iron,x+dw*.29,1.05,front-.258);
    if(w>3){
      const chimney=x+(rand()<.5?1:-1)*w*.28;
      block(slate,chimney,h+rise-.23,d+.56,.526,1.99,.53);
      for(let j=0;j<5;j++)block(tile,chimney,h+rise+.12+j*.148,d+.56,.56,.126,.59,0,rand()*.09);
      block(black,chimney,h+rise+.786,d+.56,.34,.031,.33);
    }
  }
  for(const args of [[11,36,6,4,3.8],[7,43,4,4,3.05],[14.9,44,2,5,4],
    [8.6,51,5,4,3.4],[13.2,56,4.2,3.6,3],[-13.6,35,3.4,3,3.5],
    [-13.7,51.4,3.8,4,4.25],[-11,60,7,3.5,3.2],[-12.6,65,6,3,5],[11.3,64,7.4,3,4.2]])house(...args);
}
