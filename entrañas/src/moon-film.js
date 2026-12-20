// Copia positiva de la cabina. Tres planos mudos, con temblor de arrastre
// y suciedad de emulsión, sin descargas ni nueva locución de Dani.
export function filmStrip(canvas,negative) {
  canvas.hidden=false;
  const c=canvas.getContext('2d'),start=performance.now(),token=Symbol();
  canvas.playback=token;
  const PI=Math.PI;
  function person(x,y,s,guard,close) {
    c.save();c.translate(x,y);c.scale(s,s);c.fillStyle='#24201a';
    c.beginPath();c.moveTo(-44,0);c.lineTo(-29,-98);c.quadraticCurveTo(0,-137,29,-98);c.lineTo(44,0);c.fill();
    c.beginPath();c.ellipse(0,-136,21,30,0,0,PI*2);c.fill();
    if(guard){
      c.fillStyle='#e2d9be';for(const sign of [-1,1]){c.beginPath();c.arc(sign*8,-138,5,0,PI*2);c.fill();}
    }else{
      c.fillRect(-28,-148,56,5);c.fillStyle='#c9b991';c.fillRect(6,-95,16,7);
    }
    for(const sign of [-1,1]){
      c.strokeStyle='#28251f';c.lineWidth=15;c.lineCap='round';
      c.beginPath();c.moveTo(sign*24,-91);c.lineTo(sign*39,-61);c.lineTo(sign*(36-close*30),-23-close*60);c.stroke();
      c.fillStyle='#887458';c.fillRect(sign*(36-close*30)-5,-29-close*65,10,19);
    }
    c.restore();
  }
  function frame(t){
    if(canvas.hidden || canvas.playback!==token)return;
    const sec=((t-start)/1000)%12, shot=Math.floor(sec/4),k=(sec%4)/4;
    c.save();c.translate(Math.random()*2,Math.random()*1.7);
    const gr=c.createRadialGradient(400,135,31,400,126,429);
    gr.addColorStop(0,'#e6d9bb');gr.addColorStop(1,'#4e473c');c.fillStyle=gr;c.fillRect(-3,-3,810,330);
    c.fillStyle='#716550';c.fillRect(0,224,800,102);
    for(let i=0;i<18;i++) {
      const x=i*47;c.fillStyle='#453c33';c.beginPath();c.moveTo(x,0);c.lineTo(x+31,35+31*Math.cos(i*16));c.lineTo(x+52,0);c.fill();
    }
    if(shot===0){
      for(let i=0;i<7;i++)person(140+i*83,238,.78+i*.033,i!==3,.1);
    }else if(shot===1){
      person(395,243,1.15,false,Math.min(1,k*2));
      for(let j=0;j<7;j++)for(let i=0;i<6;i++)for(const side of [-1,1]){
        c.fillStyle=(j+i)%2?'#524638':'#342e28';
        c.fillRect(400+side*((1-k)*165+i*82+38+(j%2)*12)-40,220-j*32,78,30);
      }
    }else if(negative){
      // Dos tirones bien separados. La cámara no necesita texto hablado.
      const tug=Math.sin(Math.PI*Math.min(1,Math.max(0,(k-.09)*4)))+
        Math.sin(Math.PI*Math.min(1,Math.max(0,(k-.44)*4)));
      person(243,289,1.5,true,.97);
      person(514+18*tug,323,1.68,false,.68+.23*tug);
      c.strokeStyle='#352715';c.lineWidth=5;c.beginPath();c.moveTo(251,170);
      c.quadraticCurveTo(383,254-76*tug,488+29*tug,216-21*tug);c.stroke();
      c.fillStyle='#24201a';c.fillRect(356,0,45,Math.max(0,k-.7)*865);
      c.fillStyle='#93866e';for(let i=0;i<6;i++)if(i*37+21<(k-.7)*865)c.fillRect(365,i*37+15,26,4);
    }else{
      c.fillStyle='#453729';c.font='bold 34px monospace';c.textAlign='center';c.fillText('NEGATIVO AUSENTE',400,152);
    }
    c.fillStyle='#261e16';c.fillRect(0,253,800,70);c.fillRect(0,0,32,320);c.fillRect(768,0,32,320);
    c.fillStyle='#e3d7bd';for(let j=0;j<10;j++)for(const x of [8,776])c.fillRect(x,j*36-((sec*108)%36),15,21);
    c.textAlign='center';c.font='19px monospace';
    c.fillText(['1952  /  CANDIL. EXPEDICIÓN DE 1950.', 'CIERRAN EL MURO. LOS INFECTADOS ESTÁN ARRIBA.',negative?'H. WELLS  /  DOS TIRONES: CERRAD':'FALTA EL ROLLO 03'][shot],400,294);
    c.fillStyle='#1f181153';for(let i=0;i<470;i++)c.fillRect(Math.random()*800,Math.random()*315,Math.random()*2,2);
    c.fillStyle='#ffefc53a';c.fillRect(520+Math.sin(sec*3)*11,0,1,320);c.restore();
    requestAnimationFrame(frame);
  }
  frame(start);
}
