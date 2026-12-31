// Segunda opinión de mercado: Kalshi publica quién gana cada partido de NBA, NFL, NHL, MLB, tenis y UFC.
// Donde hay momios de casa se promedia con ellos; en tenis (sin momios en ESPN) hace de mercado.
import { eventos } from './kalshi.js';

export const SERIES = { nba: 'KXNBAGAME', nfl: 'KXNFLGAME', nhl: 'KXNHLGAME', mlb: 'KXMLBGAME', atp: 'KXATPMATCH', wta: 'KXWTAMATCH', ufc: 'KXUFCFIGHT' };

const limpio = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

// Kalshi escribe la ciudad ("San Antonio", "Los Angeles C") o el nombre completo del jugador.
export function esEl(kalshi, nombre) {
  const k = limpio(kalshi), n = limpio(nombre);
  if (!k || !n) return false;
  if (n === k || n.startsWith(`${k} `)) return true;
  const inicial = k.match(/^(.+) ([a-z])$/); // "los angeles c" -> Los Angeles Clippers
  if (inicial && n.startsWith(`${inicial[1]} ${inicial[2]}`)) return true;
  const [a, b] = [k.split(' '), n.split(' ')];
  return a.length > 1 && b.length > 1 && a.at(-1) === b.at(-1) && a[0][0] === b[0][0]; // "J. Sinner"
}

// Probabilidad de que gane el primero, o null si no hay mercado de ese enfrentamiento.
export function probEnLista(lista, a, b, fecha, horas = 48) {
  const encontrados = [];
  for (const e of lista) {
    const [x, y] = [a, b].map(n => e.mercados.find(m => m.prob != null && esEl(m.nombre, n)));
    if (!x || !y || x === y) continue;
    const lejos = Math.abs(new Date(x.fecha) - new Date(fecha)) / 3600e3;
    if (lejos <= horas) encontrados.push([lejos, x.prob / (x.prob + y.prob)]);
  }
  return encontrados.sort((p, q) => p[0] - q[0])[0]?.[1] ?? null;
}

export async function probMercado(serie, a, b, fecha) {
  if (!SERIES[serie]) return null;
  return probEnLista(await eventos(SERIES[serie], { limite: 200 }), a, b, fecha);
}
