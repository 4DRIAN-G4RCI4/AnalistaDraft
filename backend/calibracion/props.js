// Calibración de líneas por jugador: con los partidos anteriores se predice el siguiente.
// No hay líneas históricas gratis, así que la línea de prueba es el promedio previo redondeado a .5.
import { historial } from '../lib/deportes/props.js';
import { espn } from '../lib/deportes/fuentes.js';
import { phi, media5, promedio, desviacion, probMasConteo } from '../lib/deportes/mate.js';
import { logLoss, media, fiabilidad } from './comun.js';

const dep = process.argv[2];
const CFG = {
  nba: { ruta: 'basketball/nba', stats: ['points', 'totalRebounds', 'assists', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted'] },
  nhl: { ruta: 'hockey/nhl', stats: ['points', 'shotsTotal', 'assists'] },
}[dep];
const j = await espn(`/common/v3/sports/${CFG.ruta}/statistics/byathlete?limit=220`, 36e5);
const ids = j.athletes.map(a => a.athlete.id).filter((_, i) => i % 2 === 0);
const casos = [];
for (let i = 0; i < ids.length; i += 4) {
  const lote = await Promise.all(ids.slice(i, i + 4).map(id => historial(dep, id)));
  for (const juegos of lote) {
    for (const stat of CFG.stats) {
      const v = juegos.map(x => Number(String(x.g[stat] ?? '').split('-')[0]) || 0); // del más reciente al más viejo
      for (let k = 0; k < v.length - 8; k += 2) {
        const previos = v.slice(k + 1);
        casos.push({ previos, real: v[k] });
      }
    }
  }
}
console.log(dep, 'jugadores', ids.length, 'casos', casos.length);

function evaluar({ t, d, u, infl, piso, enc }, mitad) {
  const ll = [], pares = [];
  for (let i = mitad; i < casos.length; i += 2) {
    const { previos: v, real } = casos[i];
    const esperado = (t * promedio(v) + d * promedio(v.slice(0, 10)) + u * promedio(v.slice(0, 5))) / (t + d + u);
    const desv = desviacion(v);
    const k = Math.max(esperado > 0 ? (desv * desv) / esperado * infl : piso, piso);
    const base = media5(Math.max(esperado - 0.5, 0));
    for (const linea of [base, base + Math.max(1, Math.round(esperado * 0.25))]) {
      let p = probMasConteo(esperado, k, linea);
      p = 0.5 + (p - 0.5) * enc; // encoger hacia 50% corrige el exceso de confianza
      p = Math.min(0.995, Math.max(0.005, p));
      ll.push(logLoss(p, real > linea)); pares.push([p, real > linea]);
    }
  }
  return { ll: media(ll), pares };
}
const actual = { t: 0.4, d: 0.35, u: 0.25, infl: 1, piso: 1.08, enc: 1 };
let m = { ...actual }, b = evaluar(m, 0).ll;
for (let vuelta = 0; vuelta < 2; vuelta++) {
  for (const [key, vals] of Object.entries({ t: [0.3, 0.4, 0.55, 0.7], d: [0.15, 0.25, 0.35, 0.45], u: [0.05, 0.15, 0.25, 0.35], infl: [0.9, 1, 1.1, 1.2, 1.35], piso: [1.03, 1.08, 1.2, 1.35], enc: [0.8, 0.88, 0.94, 1] })) {
    for (const x of vals) { const c = { ...m, [key]: x }, r = evaluar(c, 0).ll; if (r < b - 1e-5) { b = r; m = c; } }
  }
}
const a = evaluar(actual, 1), z = evaluar(m, 1);
console.log('mejor', m, '\nPRUEBA antes', a.ll.toFixed(5), 'después', z.ll.toFixed(5));
console.log('antes', fiabilidad(a.pares).join(' | '));
console.log('después', fiabilidad(z.pares).join(' | '));
