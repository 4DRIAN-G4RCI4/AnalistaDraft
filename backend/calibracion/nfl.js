// Calibración NFL con nflverse (resultados y líneas de cierre desde 2016).
import { phi, phiInv, probCasa } from '../lib/deportes/mate.js';
import { decimal } from '../lib/modelo.js';
import { bajar, csv, logLoss, media, fiabilidad } from './comun.js';

const filas = csv(await bajar('https://github.com/nflverse/nfldata/raw/master/data/games.csv', 'nflverse_games.csv'))
  .filter(f => Number(f.season) >= 2016 && f.home_score !== '' && f.home_score !== 'NA' && f.spread_line !== '' && f.spread_line !== 'NA')
  .sort((a, b) => a.gameday.localeCompare(b.gameday));
const tabla = new Map();
const juegos = filas.map(f => {
  const eq = n => { const k = f.season + n; if (!tabla.has(k)) tabla.set(k, { pj: 0, pf: 0, pc: 0 }); return tabla.get(k); };
  const l = eq(f.home_team), v = eq(f.away_team), hs = Number(f.home_score), as = Number(f.away_score);
  const prom = e => ({ pj: e.pj, pf: e.pj ? e.pf / e.pj : null, pc: e.pj ? e.pc / e.pj : null });
  const g = {
    l: prom(l), v: prom(v), hs, as, neutral: f.location === 'Neutral', temporada: Number(f.season),
    spread: Number(f.spread_line), total: Number(f.total_line),
    ml: [decimal(f.home_moneyline), decimal(f.away_moneyline)], sp: [decimal(f.home_spread_odds), decimal(f.away_spread_odds)], ou: [decimal(f.over_odds), decimal(f.under_odds)],
  };
  l.pj++; l.pf += hs; l.pc += as; v.pj++; v.pf += as; v.pc += hs;
  return g;
});
const margenes = juegos.map(g => g.hs - g.as), totales = juegos.map(g => g.hs + g.as);
console.log('juegos', juegos.length, 'media por equipo', (media(totales) / 2).toFixed(2), 'ventaja local', media(juegos.filter(g => !g.neutral).map(g => g.hs - g.as)).toFixed(2));
const rmse = xs => Math.sqrt(media(xs.map(x => x * x)));
console.log('desviación vs línea de cierre: margen', rmse(juegos.map(g => g.hs - g.as - g.spread)).toFixed(2), 'total', rmse(juegos.map(g => g.hs + g.as - g.total)).toFixed(2),
  'equipo', rmse(juegos.flatMap(g => [g.hs - (g.total + g.spread) / 2, g.as - (g.total - g.spread) / 2])).toFixed(2));

function estadistica(g, { media: m, localia, prior }) {
  const s = (x, n) => (x == null ? m : (x * n + m * prior) / (n + prior));
  const casa = g.neutral ? 0 : localia;
  const local = s(g.l.pf, g.l.pj) + s(g.v.pc, g.v.pj) - m + casa / 2, visita = s(g.v.pf, g.v.pj) + s(g.l.pc, g.l.pj) - m - casa / 2;
  return { margen: local - visita, total: local + visita };
}
function evaluar(c, muestra) {
  const ll = [], pares = [];
  for (const g of muestra) {
    const e = estadistica(g, c);
    const pml = probCasa(...g.ml), psp = probCasa(...g.sp) ?? 0.5;
    const casaM = (g.spread + c.sdM * phiInv(psp) + c.sdM * phiInv(pml ?? psp)) / 2;
    const casaT = g.total + c.sdT * phiInv(probCasa(...g.ou) ?? 0.5);
    const mg = c.peso * casaM + (1 - c.peso) * e.margen, tt = c.peso * casaT + (1 - c.peso) * e.total;
    const add = (p, y) => { ll.push(logLoss(p, y)); pares.push([p, y]); };
    if (g.hs !== g.as) add(phi(mg / c.sdM), g.hs > g.as);
    for (const d of [-7, -3, 0, 3, 7]) {
      const s = -g.spread + d; // hándicap del local
      if (g.hs - g.as + s !== 0) add(phi((mg + s) / c.sdM), g.hs - g.as + s > 0);
      const x = g.total + d;
      if (g.hs + g.as !== x) add(1 - phi((x - tt) / c.sdT), g.hs + g.as > x);
    }
  }
  return { ll: media(ll), pares };
}
const muestra = juegos.filter((_, i) => i % 2 === 0), prueba = juegos.filter((_, i) => i % 2 === 1);
const actual = { media: 22.5, localia: 1.8, prior: 4, sdM: 13.2, sdT: 13.5, peso: 0.7 };
let m = { ...actual }, b = evaluar(m, muestra).ll;
for (let v = 0; v < 2; v++) {
  for (const [k, vals] of Object.entries({ peso: [0.7, 0.8, 0.9, 0.95, 1], sdM: [12, 12.5, 13, 13.5, 14], sdT: [12.5, 13, 13.5, 14, 14.5], prior: [2, 4, 6, 9, 14], localia: [0.8, 1.3, 1.8, 2.3], media: [21.5, 22.5, 23] })) {
    for (const x of vals) { const c = { ...m, [k]: x }, r = evaluar(c, muestra).ll; if (r < b - 1e-6) { b = r; m = c; } }
  }
}
const a = evaluar(actual, prueba), d = evaluar(m, prueba);
console.log('mejor', m, '\nPRUEBA antes', a.ll.toFixed(5), 'después', d.ll.toFixed(5), 'solo estadística', evaluar({ ...m, peso: 0 }, prueba).ll.toFixed(5));
console.log('antes', fiabilidad(a.pares).join(' | '));
console.log('después', fiabilidad(d.pares).join(' | '));
