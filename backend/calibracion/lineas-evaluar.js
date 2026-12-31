// Compara modelos de props contra líneas reales. Antes: node calibracion/lineas.js <deporte>
// Uso: node calibracion/lineas-evaluar.js <nba|nhl|mlb|nfl>
import { readFile } from 'node:fs/promises';
import { TIPOS, evaluarLinea, probMas, esperadoDe } from '../lib/deportes/props.js';
import { probCasa, desviacion } from '../lib/deportes/mate.js';
import { logLoss, media, fiabilidad } from './comun.js';

const dep = process.argv[2];
const datos = JSON.parse(await readFile(new URL(`datos/lineas_${dep}.json`, import.meta.url), 'utf8'));
const casos = [], unLado = [];
for (const [id, juego] of Object.entries(datos.juegos)) {
  for (const [jugador, mercados] of Object.entries(juego.lineas)) {
    const todos = datos.jugadores[`${juego.temporada}:${jugador}`];
    const real = todos?.find(x => x.id === id);
    if (!real) continue; // no jugó: la apuesta se anula
    const juegos = todos.filter(x => x.fecha < real.fecha);
    for (const [tipo, m] of Object.entries(mercados)) {
      const [, valor, dist] = TIPOS[dep][tipo];
      const v = valor(real.g);
      const par = Number(id) % 2;
      for (const e of m.escalera) if (e.cuota > 1 && e.linea > 0) unLado.push({ q: 1 / e.cuota, si: v >= e.linea, par, clase: 'escalera', n: juegos.length });
      if (dist === 'si') { if (m.lados[0]?.cuota > 1) unLado.push({ q: 1 / m.lados[0].cuota, si: v > 0, par, clase: 'si', n: juegos.length, juegos, valor, tipo, lados: m.lados }); continue; }
      const [mas, menos] = m.lados;
      if (!(mas?.cuota > 1 && menos?.cuota > 1) || mas.linea == null || v === mas.linea || juegos.length < 3) continue;
      casos.push({ tipo, valor, dist, juegos, lados: m.lados, linea: mas.linea, si: v > mas.linea, casa: probCasa(mas.cuota, menos.cuota), par });
    }
  }
}
console.log(dep, 'líneas con los dos lados', casos.length, 'de un solo lado', unLado.length);
console.log('"más" salió', media(casos.map(c => +c.si)).toFixed(3), 'la casa esperaba', media(casos.map(c => c.casa)).toFixed(3));

const logit = p => Math.log(p / (1 - p)), inv = z => 1 / (1 + Math.exp(-z));
for (const c of casos) {
  c.actual = evaluarLinea({ deporte: dep, tipo: c.tipo, etiqueta: '', valor: c.valor, dist: c.dist, juegos: c.juegos, lados: c.lados }).probMas;
  const v = c.juegos.map(x => c.valor(x.g));
  c.sola = probMas(c.dist, esperadoDe(v), desviacion(v), c.linea);
}
const medir = (xs, f) => media(xs.map(c => logLoss(Math.min(0.995, Math.max(0.005, f(c))), c.si)));
const mitad = k => casos.filter(c => c.par === k);
for (const [nombre, xs] of [['todas', casos], ['prueba', mitad(1)]]) {
  console.log(`[${nombre}] casa sola ${medir(xs, c => c.casa).toFixed(5)} | modelo actual ${medir(xs, c => c.actual).toFixed(5)} | 50/50 ${Math.log(2).toFixed(5)}`);
}
console.log('actual:', fiabilidad(casos.map(c => [c.actual, c.si])).join(' | '));
console.log('casa:  ', fiabilidad(casos.map(c => [c.casa, c.si])).join(' | '));
console.log('donde el modelo se aleja >10 puntos de la casa:');
const lejos = casos.filter(c => Math.abs(c.actual - c.casa) > 0.1);
if (lejos.length) console.log(`  n=${lejos.length} casa ${medir(lejos, c => c.casa).toFixed(4)} actual ${medir(lejos, c => c.actual).toFixed(4)}`);

// Ajuste logístico: P = inv(a + b*logit(casa) + c*logit(estadística))
function ajustar(xs, filas) {
  let w = filas(xs[0]).map(() => 0);
  const X = xs.map(filas), y = xs.map(c => +c.si);
  for (let it = 0; it < 4000; it++) {
    const g = w.map(() => 0);
    for (let i = 0; i < X.length; i++) { const e = inv(X[i].reduce((a, x, j) => a + x * w[j], 0)) - y[i]; for (let j = 0; j < w.length; j++) g[j] += e * X[i][j]; }
    w = w.map((v, j) => v - (1.5 * g[j]) / X.length);
  }
  return w;
}
const acota = p => Math.min(0.98, Math.max(0.02, p));
for (const [nombre, f] of [
  ['casa recalibrada', c => [1, logit(acota(c.casa))]],
  ['casa + estadística', c => [1, logit(acota(c.casa)), logit(acota(c.sola))]],
]) {
  const w = ajustar(mitad(0), f);
  console.log(`${nombre}: pesos ${w.map(x => x.toFixed(3)).join(', ')} -> prueba ${medir(mitad(1), c => inv(f(c).reduce((a, x, j) => a + x * w[j], 0))).toFixed(5)}`);
}

// Momios de un solo lado: cuánto pasa de verdad según lo que paga la casa.
for (const clase of ['escalera', 'si']) {
  const xs = unLado.filter(x => x.clase === clase);
  if (!xs.length) continue;
  console.log(clase, 'n', xs.length);
  const cortes = [0, 0.02, 0.05, 0.1, 0.2, 0.3, 0.45, 0.6, 0.8, 1];
  console.log('  ' + cortes.slice(0, -1).map((a, i) => {
    const y = xs.filter(x => x.q >= a && x.q < cortes[i + 1]);
    return y.length ? `q ${a}-${cortes[i + 1]}: 1/momio ${(100 * media(y.map(x => x.q))).toFixed(1)} pasó ${(100 * media(y.map(x => +x.si))).toFixed(1)} (n=${y.length})` : null;
  }).filter(Boolean).join('\n  '));
}
export { casos, unLado };
