// Puntuación final, logros y tabla de puntuaciones.
// Lo que se cuenta durante la partida vive en G.flags.st (las flags se guardan con la partida, así que sobrevive a guardar y cargar).
// Las muertes se apuntan aparte (al morir se vuelve a la partida guardada, que no sabe que has muerto).
// Las puntuaciones y los logros se guardan en el navegador: edlt_puntos y edlt_logros.
const KP = 'edlt_puntos', KL = 'edlt_logros', KM = 'edlt_muertes', $ = (id) => document.getElementById(id);
const DIFS = ['FÁCIL', 'NORMAL', 'DIFÍCIL', 'MUY DIFÍCIL'], MULT = [1, 1.3, 1.7, 2.2];
const FIN = { oscuras:['A OSCURAS',4800], prueba:['PRUEBA DE VIDA',4800], publicar: ['VIRAL', 5000], sellar: ['SILENCIO', 4000], infectado: ['PACIENTE CERO', 2500] };
const ARMAS = { hacha: 'Hacha', pistola: 'Revólver', escopeta: 'Escopeta', piedra: 'Piedras', spray: 'Espray', bengala: 'Bengalas' };
const MODOS = { tiro: 'a tiros', hacha: 'con el hacha', trampa: 'con trampas', bomba: 'con dinamita' };
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const hms = (s) => { s = Math.round(s); const h = s / 3600 | 0, m = (s % 3600) / 60 | 0; return (h ? h + ' h ' : '') + m + ' min ' + (h ? '' : (s % 60) + ' s'); };
const num = (n) => Math.round(n).toLocaleString('es-ES');

// Logros: se desbloquean al acabar una partida (r = el resumen de esa partida; todos = todas las partidas acabadas, esta incluida)
export const LOGROS = [
  ['salir', 'Superviviente', 'Sal de la cueva con vida.', (r) => true],
  ['viral', 'Viral', 'Consigue el final VIRAL.', (r) => r.fin === 'publicar'],
  ['silencio', 'Silencio', 'Consigue el final SILENCIO.', (r) => r.fin === 'sellar'],
  ['cero', 'Paciente cero', 'Consigue el final PACIENTE CERO.', (r) => r.fin === 'infectado'],
  ['finales', 'Lo he visto todo', 'Consigue los tres finales en los que sales.', (r, todos) => Object.keys(FIN).every((f) => todos.some((x) => x.fin === f))],
  ['notas', 'Ratón de archivo', 'Lee todas las notas y fotografías.', (r) => r.notas[0] >= r.notas[1]],
  ['objetos', 'Síndrome de Diógenes', 'Recoge al menos el 90 % de los objetos.', (r) => r.objetos[0] >= r.objetos[1] * 0.9],
  ['vlogs', 'Creador de contenido', 'Graba 6 vídeos o más.', (r) => r.vlogs >= 6],
  ['fantasma', 'Fantasma', 'Sal sin matar a ninguna criatura.', (r) => r.muertos === 0],
  ['exterminio', 'Control de plagas', 'Mata a 15 criaturas en una partida.', (r) => r.muertos >= 15],
  ['trampero', 'Trampero', 'Mata a 4 criaturas con trampas.', (r) => (r.por.trampa || 0) >= 4],
  ['dinamita', 'Artificiero', 'Mata a una criatura con dinamita.', (r) => (r.por.bomba || 0) >= 1],
  ['hacha', 'Leñador', 'Mata a 5 criaturas con el hacha.', (r) => (r.por.hacha || 0) >= 5],
  ['sigilo', 'Sin pólvora', 'Sal jugando sin armas de fuego.', (r) => r.sinArmas],
  ['intacto', 'Ni un mordisco', 'Sal sin que te muerdan ni una vez.', (r) => r.mordiscos === 0],
  ['inmortal', 'A la primera', 'Sal sin morir ni una vez.', (r) => r.muertes === 0],
  ['tirada', 'De una sentada', 'Sal sin guardar la partida.', (r) => r.guardados === 0],
  ['sombra', 'Ni me han olido', 'Sal habiendo sido perseguido 3 veces o menos.', (r) => r.cazas <= 3],
  ['rapido', 'Con prisa', 'Sal en menos de 45 minutos.', (r) => r.t < 45 * 60],
  ['sheriff', 'Ley y orden', 'Sobrevive a la visita del sheriff Blackwood.', (r) => r.sheriff],
  ['dificil', 'Curtido', 'Sal en DIFÍCIL o más.', (r) => r.dif >= 2],
  ['muydificil', 'Entrañas de acero', 'Sal en MUY DIFÍCIL.', (r) => r.dif >= 3],
  ['rangoS', 'Leyenda de Hollow Creek', 'Consigue el rango S.', (r) => r.rango === 'S'],
];

export function setupScore(G) {
  const st = () => G.flags.st || (G.flags.st = { run: Date.now().toString(36) + (Math.random() * 1e4 | 0), t: 0, por: {}, arma: {}, trampas: 0, guardados: 0, cazas: 0, fuera: 0 });
  const picks = () => G.world.inter.filter((i) => i.kind === 'pickup' && !/^dyn\d/.test(i.id));
  G.stat = (k, n = 1) => { const s = st(); s[k] = (s[k] || 0) + n; };
  /* partida nueva: contador a cero; los objetos que la dificultad quita del mapa no cuentan como recogidos ni como total */
  G.statBegin = () => { delete G.flags.st; st().fuera = picks().filter((i) => G.taken.has(i.id)).map((i) => i.id); };
  { const k0 = G.onKill; G.onKill = (by) => { const s = st(); s.por[by] = (s.por[by] || 0) + 1; if (k0) k0(by); }; }
  { const a0 = G.player.attack; G.player.attack = (...a) => { const w = G.player.weapon; if (w && G.state === 'play' && !G.twist?.locked) { const s = st(); s.arma[w] = (s.arma[w] || 0) + 1; } return a0(...a); }; }
  let cazando = false; G.updaters.add(G.scoreTick = (dt) => { if (G.state !== 'play') return; const s = st(); s.t += dt; const h = !!G.enemies.hunting; if (h && !cazando) s.cazas++; cazando = h; });
  const muertes = () => { const m = get(KM, {}); return m.run === st().run ? m.n | 0 : 0; };

  // resumen de la partida tal como está ahora mismo
  // Solo datos simples cruzan la sima: no conservar referencias a la escena anterior.
  G.scoreMap = () => {
    const fuera = new Set(Array.isArray(st().fuera) ? st().fuera : []);
    const items = picks().filter(i => !fuera.has(i.id));
    return { notas: G.world.inter.filter(i => i.kind === 'note').map(i => i.note),
      recogidos: items.filter(i => G.taken.has(i.id)).length, total: items.length };
  };
  const resumen = (fin) => {
    const s = st(), prev = s.mina, actual = G.scoreMap();
    const puestas = new Set([...(prev?.notas || []), ...actual.notas]), leidas = new Set(G.notesRead);
    const r = { v: 1, d: Date.now(), fin, dif: G.flags.diff | 0, sinArmas: !!G.flags.noArms, t: s.t, muertos: Object.values(s.por).reduce((a, b) => a + b, 0), por: { ...s.por }, trampas: s.trampas | 0, arma: { ...s.arma },
      notas: [leidas.size, new Set([...puestas, ...leidas]).size], objetos: [actual.recogidos + (prev?.recogidos || 0), actual.total + (prev?.total || 0)], vlogs: G.vlogs | 0, mordiscos: G.player.bites | 0, muertes: muertes(), guardados: s.guardados | 0, cazas: s.cazas | 0, sheriff: !!G.flags.sheriff, prueba: !!G.test };
    /* puntos: lo conseguido, por la dificultad */
    const L = r.lineas = [], add = (t, p) => { if (p) L.push([t, Math.round(p)]); };
    add('Final: ' + FIN[fin][0], FIN[fin][1]);
    const kills=Math.max(0,r.muertos-(G.flags.moonKills||0));
    const traps=Math.max(0,(r.por.trampa||0)-(G.flags.moonTrapKills||0));
    add(`Criaturas muertas (${kills})`,kills*60);add(`Muertas con trampas (${traps})`,traps*40);
    if(G.moon){
      add('Sin matar a ningún vigía',G.flags.moonKills?0:900);
      add('Sin ser identificado',G.flags.moonAlerts?0:1200);
    }
    add(`Notas leídas (${r.notas[0]} de ${r.notas[1]})`, r.notas[0] * 120 + (r.notas[1] && r.notas[0] >= r.notas[1] ? 1000 : 0)); add(`Objetos recogidos (${r.objetos[0]} de ${r.objetos[1]})`, r.objetos[0] * 15); add(`Vídeos grabados (${r.vlogs})`, r.vlogs * 100);
    add(`Tiempo (${hms(r.t)})`, Math.max(0, Math.min(3000, 3000 - (r.t / 60 - 40) * 40))); add(r.muertes ? `Muertes (${r.muertes})` : 'Sin morir', r.muertes ? -250 * r.muertes : 1500); add('Sin mordiscos', r.mordiscos ? 0 : 500);
    add(r.guardados ? `Partidas guardadas (${r.guardados})` : 'Sin guardar', r.guardados ? -Math.min(1000, 100 * r.guardados) : 750); if (r.sheriff) add('Sobrevivir al sheriff', 400);
    r.base = Math.max(0, L.reduce((a, l) => a + l[1], 0)); r.mult = +(MULT[r.dif] * (r.sinArmas ? 1.2 : 1)).toFixed(2); r.pts = Math.round(r.base * r.mult); r.rango = r.pts >= 20000 ? 'S' : r.pts >= 14000 ? 'A' : r.pts >= 9000 ? 'B' : r.pts >= 5000 ? 'C' : 'D'; return r; };

  // tarjeta de una partida (pantalla final y detalle en el menú)
  const tarjeta = (r, nuevos = [], pos = 0) => { const li = (a, b, c = '') => `<div class="pl ${c}"><span>${a}</span><b>${b}</b></div>`, armas = Object.keys(r.arma).filter((k) => ARMAS[k]).map((k) => ARMAS[k]).join(', ') || 'Ninguna', modos = Object.keys(r.por).filter((k) => r.por[k]).map((k) => r.por[k] + ' ' + (MODOS[k] || k)).join(', ');
    return `<div class="pcard"><div class="phead"><div class="prank r${r.rango}">${r.rango}</div><div><div class="ppts">${num(r.pts)} <small>PUNTOS</small></div><div class="psub">${DIFS[r.dif]}${r.sinArmas ? ' · SIN ARMAS DE FUEGO' : ''} · ${FIN[r.fin][0]} · ${hms(r.t)}${pos ? ' · PUESTO ' + pos : ''}${r.prueba ? ' · MODO PRUEBA (NO SE GUARDA)' : ''}</div></div></div>
      <div class="pcols"><div>${li('Criaturas muertas', r.muertos + (modos ? ` <small>(${modos})</small>` : ''))}${li('Trampas usadas', r.trampas)}${li('Armas usadas', armas)}${li('Notas y fotos', r.notas[0] + ' / ' + r.notas[1])}${li('Objetos recogidos', r.objetos[0] + ' / ' + r.objetos[1])}${li('Vídeos grabados', r.vlogs)}${li('Mordiscos', r.mordiscos)}${li('Muertes', r.muertes)}${li('Veces perseguido', r.cazas)}${li('Partidas guardadas', r.guardados)}</div>
      <div>${r.lineas.map(([t, p]) => li(t, (p > 0 ? '+' : '') + num(p), p < 0 ? 'neg' : '')).join('')}${li('Subtotal', num(r.base), 'tot')}${li('Dificultad', '× ' + String(r.mult).replace('.', ','))}${li('TOTAL', num(r.pts), 'tot')}</div></div>
      ${nuevos.length ? `<div class="pnew"><div class="ptit">LOGROS NUEVOS</div>${nuevos.map((id) => { const l = LOGROS.find((x) => x[0] === id); return `<span class="plog on"><b>${l[1]}</b><small>${l[2]}</small></span>`; }).join('')}</div>` : ''}</div>`; };
  const logrosHTML = () => { const tengo = get(KL, {}); return `<div class="ptit">LOGROS · ${LOGROS.filter((l) => tengo[l[0]]).length} DE ${LOGROS.length}</div><div class="plogs">${LOGROS.map((l) => `<span class="plog ${tengo[l[0]] ? 'on' : ''}"><b>${tengo[l[0]] ? '★' : '☆'} ${l[1]}</b><small>${l[2]}</small></span>`).join('')}</div>`; };

  /* al terminar: en un final con salida calcula la puntuación, la guarda (salvo en modo prueba), desbloquea logros y la pinta; al morir solo apunta la muerte */
  G.scoreEnd = (fin) => { const box = $('escore'); box.innerHTML = ''; box.classList.add('hide');
    if (fin === 'muerte') { if (!G.test) { const m = get(KM, {}), run = st().run; put(KM, { run, n: (m.run === run ? m.n | 0 : 0) + 1 }); } return; }
    if (!FIN[fin]) return; const r = resumen(fin), lista = get(KP, []), tengo = get(KL, {}), nuevos = []; let pos = 0;
    if (!G.test) { lista.push(r); lista.sort((a, b) => b.pts - a.pts); lista.length = Math.min(lista.length, 30); pos = lista.indexOf(r) + 1; put(KP, lista); for (const l of LOGROS) if (!tengo[l[0]] && l[3](r, lista)) { tengo[l[0]] = r.d; nuevos.push(l[0]); } put(KL, tengo); localStorage.removeItem(KM); }
    else for (const l of LOGROS) if (l[3](r, [r])) nuevos.push(l[0]);
    box.innerHTML = tarjeta(r, nuevos, pos) + (pos === 1 && lista.length > 1 ? '<div class="ptit" style="color:#e0b050">¡NUEVA MEJOR PUNTUACIÓN!</div>' : '') + '<div class="psub" style="margin-top:8px">Hay ' + (LOGROS.length - Object.keys(tengo).length) + ' logros por conseguir. Míralos en PUNTUACIONES, en el menú.</div>'; box.classList.remove('hide'); return r; };
  G.scorePreview = () => tarjeta(resumen('publicar'));

  // menú: la entrada PUNTUACIONES solo aparece cuando hay algo que enseñar
  const lista0 = get(KP, []); if (lista0.length || Object.keys(get(KL, {})).length) $('bscores').classList.remove('hide');
  const pinta = (sel = -1) => { const lista = get(KP, []), f = (d) => new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' });
    $('scbody').innerHTML = (lista.length ? `<div class="ptit">MEJORES PARTIDAS</div><div class="ptab">${lista.map((r, i) => `<div class="prow ${i === sel ? 'sel' : ''}" data-i="${i}"><span>${i + 1}</span><span class="prank r${r.rango}">${r.rango}</span><b>${num(r.pts)}</b><span>${FIN[r.fin][0]}</span><span>${DIFS[r.dif]}${r.sinArmas ? ' · sin armas' : ''}</span><span>${hms(r.t)}</span><span>${f(r.d)}</span></div>` + (i === sel ? tarjeta(r, [], i + 1) : '')).join('')}</div><div class="psub">Pulsa una partida para ver el detalle.</div>` : '<div class="psub">Todavía no has salido de la cueva.</div>') + logrosHTML();
    for (const el of $('scbody').querySelectorAll('.prow')) el.onclick = () => pinta(+el.dataset.i === sel ? -1 : +el.dataset.i); };
  $('bscores').onclick = () => { pinta(); $('scores').classList.remove('hide'); }; $('bscback').onclick = () => $('scores').classList.add('hide');
}
