// Controles táctiles: palanca a la izquierda, arrastrar a la derecha para mirar, y botones que reutilizan las teclas del juego.
// Se activan solos al primer toque en la pantalla (un portátil con ratón no los ve).
const $ = (id) => document.getElementById(id);
const key = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code })); dispatchEvent(new KeyboardEvent('keyup', { code })); };

export function initTouch(G, inp) {
  const root = document.createElement('div'); root.id = 'touch'; root.className = 'hide';
  root.innerHTML = `<div id="tstick"><i></i></div>
    <div id="ttop"><button data-k="Tab">MOCHILA</button><button data-k="Escape">PAUSA</button></div>
    <div id="tleft"><button data-k="KeyF">LINTERNA</button><button data-k="KeyG">MECHERO</button><button data-k="KeyX">ANTORCHA</button><button data-k="KeyR">PILAS</button><button data-k="KeyQ">INFRARROJO</button><button data-k="KeyV">SELFIE</button></div>
    <div id="tright"><button id="tweapon">ARMA</button><button data-k="KeyC" id="tcrouch">AGACHAR</button><button data-k="KeyE" id="tuse">USAR</button><button id="tatk">ATACAR</button></div>`;
  document.body.appendChild(root);
  const rot = document.createElement('div'); rot.id = 'trotate'; rot.textContent = 'Gira el móvil para jugar en horizontal'; document.body.appendChild(rot);
  const stick = $('tstick'), knob = stick.firstElementChild, R = 52;
  let on = false, moveId = null, lookId = null, cx = 0, cy = 0, lx = 0, ly = 0;

  const enable = () => {
    if (on) return; on = true; G.touch = true; document.body.classList.add('touch');
    $('skip').textContent = 'TOCA AQUÍ PARA SALTAR'; $('rhint').textContent = 'TOCA PARA CERRAR';
    for (const k of document.querySelectorAll('.keys')) if (!G.moon || !k.closest('#pause')) k.innerHTML = k.closest('#inv') ? '<button class="sbtn" id="tinvclose">CERRAR MOCHILA</button>' : 'Palanca izquierda: moverse (al fondo, correr) · Arrastra por la derecha: mirar<br>Los botones de la pantalla hacen el resto. Usa auriculares. Ellos no ven tu luz. Oyen todo lo demás.';
    $('tinvclose').onclick = () => key('Tab');
  };
  // En un móvil, aplicar la maquetación antes de la primera pulsación:
  // cambiar textos en touchstart desplaza NUEVA PARTIDA bajo el dedo.
  if (navigator.maxTouchPoints && matchMedia('(pointer: coarse)').matches) enable();
  addEventListener('touchstart', enable, { passive: true, capture: true });

  const setMove = (x, y) => { // x derecha, y adelante, en -1..1
    inp.jx = x; inp.jz = y; inp.keys.ShiftLeft = y > 0.93 && Math.abs(x) < 0.5; knob.style.transform = `translate(${x * R}px,${-y * R}px)`;
  };
  const playing = () => G.state === 'play' && !G.inv.isOpen;
  const cv = $('c');
  cv.addEventListener('touchstart', (e) => {
    if (!playing()) return; e.preventDefault(); G.audio.init?.();
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.42 && moveId === null) { moveId = t.identifier; cx = t.clientX; cy = t.clientY; stick.style.left = cx + 'px'; stick.style.top = cy + 'px'; stick.classList.add('on'); setMove(0, 0); }
      else if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
    }
  }, { passive: false });
  cv.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) { let dx = (t.clientX - cx) / R, dy = (t.clientY - cy) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } setMove(dx, -dy); }
      else if (t.identifier === lookId) { inp.mx += (t.clientX - lx) * 2.6; inp.my += (t.clientY - ly) * 2.6; lx = t.clientX; ly = t.clientY; }
    }
  }, { passive: false });
  const end = (e) => { for (const t of e.changedTouches) { if (t.identifier === moveId) { moveId = null; stick.classList.remove('on'); setMove(0, 0); } else if (t.identifier === lookId) lookId = null; } };
  cv.addEventListener('touchend', end); cv.addEventListener('touchcancel', end);

  let holdUse = null;
  // botones
  root.addEventListener('touchstart', (e) => {
    const b = e.target.closest('button'); if (!b) return; e.preventDefault(); b.classList.add('down'); setTimeout(() => b.classList.remove('down'), 140);
    if (G.twist?.locked && !['Escape','KeyC'].includes(b.dataset.k)) return;
    if (b.id==='tuse' && G.player.target?.kind==='descent'){
      holdUse=e.changedTouches[0].identifier;
      dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));return;
    }
    if (b.dataset.k) key(b.dataset.k);
    else if (b.id === 'tatk') { if (playing()) G.player.attack(); }
    else if (b.id === 'tweapon') { const P = G.player, have = ['hacha', 'pistola', 'escopeta', 'spray', 'piedra', 'bengala'].filter((w) => G.inv.has(w)); if (!have.length) return G.toast('No llevas armas'); const w = have[(have.indexOf(P.weapon) + 1) % have.length]; P.equip(w); }
  }, { passive: false });
  const releaseUse=e=>{
    if(holdUse===null||![...e.changedTouches].some(t=>t.identifier===holdUse))return;
    holdUse=null;dispatchEvent(new KeyboardEvent('keyup',{code:'KeyE'}));
  };
  root.addEventListener('touchend',releaseUse);root.addEventListener('touchcancel',releaseUse);
  $('skip').addEventListener('touchstart', (e) => { e.preventDefault(); key('Enter'); }, { passive: false });
  $('reader').addEventListener('click', () => { if (on) key('KeyE'); });

  // visible solo jugando; el botón USAR se ilumina cuando hay algo delante
  setInterval(() => {
    if (!on) return; const p = playing(); root.classList.toggle('hide', !p); if (!p && moveId !== null) { moveId = null; lookId = null; stick.classList.remove('on'); setMove(0, 0); }
    if (p) {
      root.classList.toggle('ambush',!!G.twist?.locked);
      $('tuse').classList.toggle('hot', !!G.player.target); $('tcrouch').classList.toggle('hot', !!G.player.crouch); }
  }, 120);
}

// pantalla completa (y horizontal en móvil, si el navegador deja)
export function initFullscreen(...buttons) {
  const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen, isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const paint = () => { for (const b of buttons) b.textContent = isFs() ? 'SALIR DE PANTALLA COMPLETA' : 'PANTALLA COMPLETA'; };
  for (const b of buttons) {
    if (!req) { b.classList.add('hide'); continue; }
    b.onclick = async () => {
      try { if (isFs()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document); else { await req.call(el); await screen.orientation?.lock?.('landscape').catch(() => { }); } } catch { }
    };
  }
  document.addEventListener('fullscreenchange', paint); document.addEventListener('webkitfullscreenchange', paint); paint();
}
