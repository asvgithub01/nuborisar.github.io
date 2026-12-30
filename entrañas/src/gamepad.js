// DualShock 4 con el mapeo estándar del navegador. Los índices NO son códigos de tecla.
const $ = id => document.getElementById(id);
const shown = id => !$(id).classList.contains('hide');
const bindings = { 0:'KeyE', 1:'KeyC', 2:'KeyR',
  10:'KeyT', 11:'KeyV', 12:'KeyF', 13:'KeyQ', 14:'KeyG', 15:'KeyX' };
const wrap = (i, n) => (i + n) % n;

// Zona muerta circular; conservar la dirección diagonal y afinar la puntería cerca del centro.
function gain(x, y, dead, look = false) {
  const r = Math.hypot(x, y);
  if (r <= dead) return 0;
  const t = (Math.min(r, 1) - dead) / (1 - dead);
  return t * (look ? .28 + .72 * t : 1) / r;
}

export function initGamepad(G, action, cycle, pause) {
  const pad = { active:false, x:0, z:0, yaw:0, pitch:0, run:false, use:false, poll };
  for (const id of ['menu', 'pause']) $(id).append($('padHelp').content.cloneNode(true));
  let index = -1, prev = 0, lastDir = 0, repeat = 0, panel = '', target = null;
  let section = 0, cursor = 0, suspended = false;
  const mark = el => {
    target?.classList.remove('padFocus');
    target = el;
    if (!el) return;
    el.classList.add('padFocus');
    el.scrollIntoView({block:'nearest', inline:'nearest'});
  };
  function reset() {
    pad.x = pad.z = pad.yaw = pad.pitch = 0;
    pad.run = pad.use = false;
  }
  function activate(on) {
    if (pad.active === on) return;
    pad.active = on;
    document.body.classList.toggle('pad', on);
    panel = ''; mark(null); reset();
    if (on && G.inv?.isOpen) G.inv.render();
  }
  function lost() {
    if (pad.active && G.state === 'play' && !G.inv.isOpen) pause(true);
    reset(); index = -1; prev = lastDir = 0; activate(false);
  }
  addEventListener('blur', () => { suspended = true; lost(); });
  addEventListener('focus', () => { suspended = false; });
  addEventListener('gamepaddisconnected', e => {
    if (e.gamepad.index === index) lost();
  });
  for (const event of ['pointerdown','keydown','wheel']) {
    addEventListener(event, () => activate(false), true);
  }

  // Los botones de dificultad y las filas de la mochila se reconstruyen al usarlos.
  // Navegar por la interfaz real evita mantener una segunda lista de recetas o decisiones.
  function screen() {
    if (G.state === 'pause') return 'pause';
    if (shown('credits')) return 'credits';
    if (G.state === 'menu') return shown('diff') ? 'diff' : shown('scores') ? 'scores' : 'menu';
    if (G.state === 'choice') return shown('moonPanel') ? 'moonPanel' : 'choice';
    if (G.state === 'play' && G.inv.isOpen) return 'inv';
    if (G.state === 'intro' || G.state === 'vlog' || G.cine) return 'cine';
    return G.state;
  }

  const groups = ['#grid .slot[title]', '#gear .row', '#craft .row', '#notelist a'];
  function bag(dx, dy, tab) {
    if (tab) { section = wrap(section + tab, groups.length); cursor = 0; }
    $('inv').classList.toggle('padNotes', section === 3);
    const nodes = document.querySelectorAll(groups[section]);
    if (section === 0 && !dx && !dy) cursor = Math.max(0, Object.keys(G.inv.items).indexOf(G.inv.sel));
    if (section === 0 && nodes.length) {
      const cols = getComputedStyle($('grid')).gridTemplateColumns.split(' ').length;
      cursor = Math.min(nodes.length - 1, Math.max(0, cursor + dx + dy * cols));
      const id = Object.keys(G.inv.items)[cursor];
      if (id !== G.inv.sel) { G.inv.sel = id; G.inv.render(); }
      mark($('grid').children[cursor]);
    } else {
      cursor = wrap(cursor + (dy || dx), nodes.length || 1);
      mark(nodes[cursor] || $('notelist'));
    }
    $('padSection').textContent = ['Mochila','Equipo','Fabricar','Notas'][section];
  }

  function navigate(dx = 0, dy = 0, tab = 0) {
    if (panel === 'inv') return bag(dx, dy, tab);
    if (panel === 'read') {
      for (const id of ['paper','rsub']) $(id).scrollTop += dy * 80;
      return;
    }
    const root = $(panel);
    if (!root || !shown(panel)) return;
    const list = [...root.querySelectorAll('button:enabled,select:enabled,.prow')].filter(el => el.getClientRects().length);
    if (target?.tagName === 'SELECT' && dx) {
      target.selectedIndex = wrap(target.selectedIndex + dx, target.options.length);
    } else if (list.length) {
      const i = list.indexOf(target);
      mark(list[wrap(Math.max(0, i) + (dy || dx), list.length)]);
    }
  }

  function ui(pressed, dx, dy) {
    if (panel === 'inv') {
      if (pressed(1) || pressed(3) || pressed(9)) return action('Tab');
      if (pressed(4) || pressed(5)) return navigate(0, 0, pressed(4) ? -1 : 1);
      if (pressed(2) && section === 0) return $('useb2')?.click();
      if (pressed(0)) {
        if (section === 0) $('useb')?.click();
        else if (section === 3) target?.click();
        else target?.querySelector('button')?.click();
        return;
      }
    } else if (panel === 'read') {
      if (pressed(0) || pressed(1)) return action('Escape');
    } else if (panel === 'cine') {
      if (pressed(9)) return pause(true);
      if (pressed(0)) action('Enter');
      return;
    } else if (panel === 'pause' && (pressed(1) || pressed(9))) return pause(false);
    else if (panel === 'diff' && pressed(1)) return $('diffb').lastElementChild.click();
    else if (panel === 'credits' && pressed(1)) return $('bcrskip').click();
    else if (panel === 'scores' && pressed(1)) return $('bscback').click();
    else if (pressed(0)) {
      if (target?.tagName === 'SELECT') return target.dispatchEvent(new Event('change'));
      return target?.click();
    }
    if (dx || dy) navigate(dx, dy);
  }

  function poll(dt) {
    if (suspended || !navigator.getGamepads) return;
    let pads;
    try { pads = navigator.getGamepads(); }
    catch { if (index >= 0) lost(); return; } // API deshabilitada por el contenedor
    if (index >= 0 && !pads[index]?.connected) lost();
    // No escoger un mando inactivo si hay varios conectados.
    const gp = pads[index] || pads.find(p => p?.connected && p.mapping === 'standard' &&
      (p.buttons.some(b => b.pressed) || p.axes.some(v => Math.abs(v) > .25)));
    if (!gp) return;
    let mask = 0;
    for (let i = 0; i < 16; i++) if (gp.buttons[i]?.pressed) mask |= 1 << i;
    const [x = 0, y = 0, rx = 0, ry = 0] = gp.axes;
    const move = gain(x, y, .18), look = gain(rx, ry, .16, true);
    // El primer botón despierta el mando, nunca acepta una decisión ni empieza una partida.
    const edge = index < 0 ? 0 : mask & ~prev;
    index = gp.index; prev = mask;
    if (move || look || mask) activate(true);
    if (!pad.active) return;
    const pressed = i => edge & (1 << i);
    const current = screen();
    const changed = current !== panel;
    if (changed) {
      panel = current; mark(null); lastDir = 0; section = cursor = 0; reset();
    }
    if (panel === 'cut' && pressed(9)) return pause(true);
    if (panel === 'play') {
      pad.x = x * move; pad.z = -y * move;
      pad.yaw = rx * look * 3.9; pad.pitch = ry * look * 2.45;
      pad.run = !!(mask & (1 << 6));
      pad.use = !!(mask & 1) && (pad.use || !!pressed(0));
      if (pressed(9)) return action('KeyH');
      if (pressed(3)) return action('Tab');
      if (pressed(1) && G.build) return action('Escape');
      if (pressed(7)) return G.player.attack();
      if (pressed(4) || pressed(5)) return cycle(pressed(4) ? -1 : 1);
      if (pressed(8)) return G.player.equip(null);
      for (const button in bindings) if (pressed(button)) return action(bindings[button]);
      return;
    }
    if (!target?.isConnected && $(panel) && shown(panel)) navigate();
    const dir = mask & (1 << 12) ? 1 : mask & (1 << 13) ? 2 : mask & (1 << 14) ? 3 : mask & (1 << 15) ? 4 :
      Math.max(Math.abs(x), Math.abs(y)) < .55 ? 0 : Math.abs(x) > Math.abs(y) ? (x < 0 ? 3 : 4) : (y < 0 ? 1 : 2);
    // Abrir la mochila o pausar mientras se anda no debe mover la selección.
    if (changed && dir && !edge) { lastDir = dir; repeat = Infinity; }
    const step = dir && (dir !== lastDir || (repeat -= dt) <= 0);
    if (step) repeat = dir === lastDir ? .12 : .38;
    lastDir = dir;
    const dx = step && (dir === 3 || dir === 4) ? (dir === 3 ? -1 : 1) : 0;
    const dy = step && (dir === 1 || dir === 2) ? (dir === 1 ? -1 : 1) : 0;
    if (edge || step) ui(pressed, dx, dy);
    if (look && ry) {
      const el = panel === 'read' ? $('paper') : panel === 'inv' ? target?.closest('#grid, .col') : $(panel);
      if (el) el.scrollTop += ry * look * dt * 550;
      if (panel === 'read') $('rsub').scrollTop += ry * look * dt * 550;
    }
  }
  return pad;
}
