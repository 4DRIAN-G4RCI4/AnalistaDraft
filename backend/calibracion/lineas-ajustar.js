// Ajusta las constantes de CALIBRADO (lib/deportes/props.js) con las líneas reales y mide, en la mitad
// de los partidos que no se usó para ajustar, qué variante predice mejor.
// Uso: node calibracion/lineas-ajustar.js <nba|nhl|mlb|nfl>
import { readFile } from 'node:fs/promises';
import { TIPOS, probMas, esperadoDe } from '../lib/deportes/props.js';
import { probCasa, desviacion, promedio } from '../lib/deportes/mate.js';
import { logLoss, media } from './comun.js';

const dep = process.argv[2];
const datos = JSON.parse(await readFile(new URL(`datos/lineas_${dep}.json`, import.meta.url), 'utf8'));
const inv = z => 1 / (1 + Math.exp(-z)), logit = p => Math.log(p / (1 - p)), ac = p => Math.min(0.97, Math.max(0.03, p));
const min = g => Number(g.minutes) || 0;
// estadística por minuto × minutos recientes (solo NBA trae minutos)
function porMinutos(juegos, valor) {
  const tot = juegos.reduce((a, x) => a + min(x.g), 0);
  if (!tot) return null;
  let s = 0, p = 0;
  juegos.forEach((x, i) => { const w = 0.5 ** (i / 4); s += w * min(x.g); p += w; });
  return (juegos.reduce((a, x) => a + valor(x.g), 0) / tot) * (s / p);
}

const casos = [], unLado = [];
for (const [id, j] of Object.entries(datos.juegos)) for (const [jug, ms] of Object.entries(j.lineas)) {
  const todos = datos.jugadores[`${j.temporada}:${jug}`], real = todos?.find(x => x.id === id);
  if (!real) continue; // no jugó: la apuesta se anula
  const juegos = todos.filter(x => x.fecha < real.fecha);
  for (const [tipo, m] of Object.entries(ms)) {
    const [, valor, dist] = TIPOS[dep][tipo];
    const x = valor(real.g), v = juegos.map(y => valor(y.g)), par = Number(id) % 2;
    for (const e of m.escalera) if (e.cuota > 1 && e.linea > 0) unLado.push({ clase: 'escalera', z: logit(ac(1 / e.cuota)), q: 1 / e.cuota, si: x >= e.linea, par });
    if (dist === 'si') { if (m.lados[0]?.cuota > 1) unLado.push({ clase: 'si', q: 1 / m.lados[0].cuota, si: x > 0, par }); continue; }
    const [mas, menos] = m.lados;
    if (mas?.linea == null || x === mas.linea || v.length < 3) continue;
    const casa = dep === 'nfl' ? 0.5 : probCasa(mas.cuota, menos?.cuota);
    if (casa == null || (dep !== 'nfl' && !(mas.cuota > 1 && menos?.cuota > 1))) continue;
    const desv = desviacion(v);
    const c = { tipo, si: x > mas.linea, par, k: logit(ac(casa)), s: logit(ac(probMas(dist, esperadoDe(v), desv, mas.linea))) };
    if (dep === 'nba') { const e = porMinutos(juegos, valor); c.m = e == null ? c.s : logit(ac(probMas(dist, e, desv, mas.linea))); }
    casos.push(c);
  }
}
function ajustar(xs, f) {
  let w = f(xs[0]).map(() => 0);
  const X = xs.map(f);
  for (let it = 0; it < 2500; it++) {
    const g = w.map(() => 0);
    X.forEach((r, i) => { const e = inv(r.reduce((a, x, k) => a + x * w[k], 0)) - xs[i].si; r.forEach((x, k) => (g[k] += e * x)); });
    w = w.map((v, k) => v - (1.2 * g[k]) / X.length);
  }
  return w;
}
const med = (xs, f) => media(xs.map(c => logLoss(f(c), c.si)));
const A = casos.filter(c => !c.par), B = casos.filter(c => c.par);
const linea = (nombre, f, xs = A) => { const w = ajustar(xs, f); return c => inv(f(c).reduce((a, x, k) => a + x * w[k], 0)); };
const informe = (nombre, f) => {
  const w = ajustar(casos, f);
  console.log(`${nombre.padEnd(26)} prueba ${med(B, linea(nombre, f)).toFixed(5)}  pesos(todo) ${w.map(x => x.toFixed(3)).join(' ')}`);
};
console.log(dep, 'casos', casos.length, 'casa sola', med(B, c => inv(c.k)).toFixed(5));
const base = dep === 'nfl' ? () => [1] : c => [1, c.k];
informe('casa recalibrada', base);
informe('+ estadística', c => [...base(c), c.s]);
if (dep === 'nba') informe('+ estadística por minuto', c => [...base(c), c.m]);
// sesgo propio de cada tipo de prop, encogido según cuántos casos tiene
const gen = linea('base', base);
for (const pl of [100, 300, 1000]) {
  const sesgo = xs => {
    const t = {};
    for (const c of xs) { const o = (t[c.tipo] ??= { r: 0, v: 0 }); const p = gen(c); o.r += c.si - p; o.v += p * (1 - p); }
    return Object.fromEntries(Object.entries(t).map(([k, o]) => [k, o.r / (o.v + pl / 4)]));
  };
  const sa = sesgo(A);
  console.log(`sesgo por tipo (${pl})`.padEnd(26), 'prueba', med(B, c => inv(logit(gen(c)) + (sa[c.tipo] ?? 0))).toFixed(5));
}
if (dep === 'nfl') for (const [t, x] of Object.entries(Object.groupBy(casos, c => c.tipo))) console.log('  ', t, x.length, 'más', media(x.map(c => +c.si)).toFixed(3), 'mitades', media(x.filter(c => !c.par).map(c => +c.si)).toFixed(2), media(x.filter(c => c.par).map(c => +c.si)).toFixed(2));
for (const clase of ['escalera', 'si']) {
  const xs = unLado.filter(x => x.clase === clase).map(x => ({ ...x, z: logit(Math.min(0.98, Math.max(0.004, x.q))) }));
  if (!xs.length) continue;
  const antes = med(xs.filter(c => c.par), c => Math.min(0.97, Math.max(0.01, 0.93 * c.q)));
  const w = ajustar(xs.filter(c => !c.par), c => [1, c.z]), t = ajustar(xs, c => [1, c.z]);
  console.log(`un lado ${clase}: n=${xs.length} antes (0.93/momio) ${antes.toFixed(5)} después ${med(xs.filter(c => c.par), c => inv(w[0] + w[1] * c.z)).toFixed(5)} pesos(todo) ${t.map(x => x.toFixed(3)).join(' ')}`);
}
