export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sat = (v) => clamp(v, 0, 1);
export const smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// Los diálogos y las esperas usan milisegundos reales (como el MP3), pero
// descontando el tiempo en pausa. Un solo reloj para las escenas encadenadas.
const pending = new Set();
let paused = false;
function arm(task) {
  task.start = performance.now();
  task.id = setTimeout(() => {
    if (task.repeat) { task.left = task.repeat; arm(task); }
    else pending.delete(task);
    task.fn();
  }, task.left);
}
export function later(fn, ms, repeat = false) {
  const task = { fn, left: ms, repeat: repeat && ms };
  pending.add(task);
  if (!paused) arm(task);
  return () => { clearTimeout(task.id); pending.delete(task); };
}
export function pauseTimers(on) {
  if (paused === on) return;
  paused = on;
  for (const task of pending) {
    if (!on) arm(task);
    else {
      clearTimeout(task.id);
      task.left = Math.max(0, task.left - (performance.now() - task.start));
    }
  }
}
export const wait = ms => new Promise(resolve => later(resolve, ms));

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += vnoise(x, y) * a; n += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; }
  return s / n;
}
