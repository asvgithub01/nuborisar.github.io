// Créditos: quién ha hecho el juego y las menciones de todo lo que no es nuestro (licencias).
// Se ven desde el menú (CRÉDITOS) y al terminar la historia, antes de volver al menú.
// Al añadir un recurso de fuera (modelo, sonido, letra, librería), apuntarlo aquí con su autor y su licencia.
// PENDIENTE: escenas poscréditos (otros grupos acabando como Dani en otras cuevas). Irán en fin(), antes de llamar a done.
const AUTOR = 'Alberto Sainz Vegas';
const LISTA = [
  ['', ['<span style="font-size:34px;letter-spacing:.18em;color:#e8e2d6">ENTRAÑAS DE LA TIERRA</span>', '<span style="letter-spacing:.3em;font-size:12px;opacity:.7">ALGO ESCUCHA BAJO LOS APALACHES</span>']],
  ['HISTORIA, DISEÑO Y DIRECCIÓN', [AUTOR]],
  ['PROGRAMACIÓN', [AUTOR, 'con la ayuda de Claude (Anthropic)']],
  ['MOTOR 3D', ['three.js r170', '.Licencia MIT · © 2010-2024 three.js authors · threejs.org']],
  ['ESCENARIO: MODELOS Y TEXTURAS', ['Poly Haven', '.polyhaven.com · dominio público (CC0 1.0)', 'Mobiliario, vajilla y faroles de Ojos de Luna', '.Kit medieval aportado por el autor del juego']],
  ['PERSONAJES Y CRIATURAS', ['Dani, las criaturas, los Primeros, los vigías de ojos azules y negros, la daga de obsidiana, el sheriff Blackwood, los muertos y sus cosas', '.Modelos generados con Meshy (meshy.ai) y adaptados para el juego']],
  ['SONIDO', ['Kenney · RPG Audio e Impact Sounds (CC0 1.0) · kenney.nl', 'Voces de las criaturas, ambiente y efectos: propios del proyecto', '«80 CC0 creature SFX», de rubberduck', '«3 Melee sounds», de qubodup (Iwan Gabovitch)', '.OpenGameArt.org · dominio público (CC0 1.0)']],
  ['VOCES', ['Dani: voces sintéticas «Gaspar» y «Álvaro»', 'Sheriff Blackwood: voz sintética']],
  ['LETRA DE LAS PINTADAS', ['«Nightmare in Bolloland», de Woodcutter Manero', '.woodcutter.es']],
  ['', ['.Esta es una obra de ficción. Los personajes, los lugares y los hechos son inventados;', '.cualquier parecido con la realidad es pura coincidencia.']],
  ['', ['.© 2026 ' + AUTOR]],
];
const HTML = LISTA.map(([t, ls]) => (t ? '<h2>' + t + '</h2>' : '<div style="height:46px"></div>') + ls.map(l => l[0] === '.' ? '<p class="min">' + l.slice(1) + '</p>' : '<p>' + l + '</p>').join('')).join('') + '<p class="fin">GRACIAS POR JUGAR</p>';

export function setupCredits(G) {
  const $ = (id) => document.getElementById(id), el = $('credits'), roll = $('crroll'); roll.innerHTML = HTML; let done = null;
  const fin = () => { if (el.classList.contains('hide')) return; el.classList.add('hide'); roll.classList.remove('rueda'); const f = done; done = null; f && f(); };
  // suben solos, a unos 55 píxeles por segundo; se saltan con el botón, ENTER o ESC
  G.credits = (cb) => { done = cb || null; el.classList.remove('hide'); roll.classList.remove('rueda'); void roll.offsetHeight; roll.style.animationDuration = Math.max(20, (roll.scrollHeight + innerHeight) / 55) + 's'; roll.classList.add('rueda'); };
  roll.addEventListener('animationend', fin); $('bcrskip').onclick = fin; $('bcred').onclick = () => G.credits();
  addEventListener('keydown', (e) => { if (!el.classList.contains('hide') && (e.code === 'Escape' || e.code === 'Enter')) { e.stopPropagation(); e.preventDefault(); fin(); } }, true);
}
