// En los mercados de dos resultados: ¿quitar el margen en proporción o por "potencia"?
// Antes: espn.js, cierres.js, nfl.js y ufc.js (dejan los datos en datos/). Uso: node calibracion/margen.js
import { readFile, readdir } from 'node:fs/promises';
import { dec } from '../lib/deportes/mate.js';
import { sinMargen, decimal } from '../lib/modelo.js';
import { csv, logLoss, media, regresion, logit, logistica } from './comun.js';

const dir = new URL('datos/', import.meta.url);
const leer = async f => readFile(new URL(f, dir), 'utf8');
const prop = (a, b) => (1 / a) / (1 / a + 1 / b);
function informe(nombre, casos) {
  const p = casos.map(c => logLoss(prop(c.a, c.b), c.si)), q = casos.map(c => logLoss(sinMargen([c.a, c.b])[0], c.si));
  const d = p.map((x, i) => x - q[i]), m = media(d), ee = Math.sqrt(media(d.map(x => (x - m) ** 2)) / d.length);
  const w = regresion(casos.map(c => [logit(prop(c.a, c.b))]), casos.map(c => +c.si));
  console.log(nombre.padEnd(5), 'n', casos.length, 'proporcional', media(p).toFixed(5), 'potencia', media(q).toFixed(5), 't', (m / ee).toFixed(1),
    '| recalibrado b', w[0].toFixed(3), media(casos.map(c => logLoss(logistica(w[0] * logit(prop(c.a, c.b))), c.si))).toFixed(5));
}
const nfl = csv(await leer('nflverse_games.csv')).map(f => ({ a: decimal(f.home_moneyline), b: decimal(f.away_moneyline), h: Number(f.home_score), v: Number(f.away_score), ok: f.home_score !== '' }))
  .filter(x => x.ok && x.a && x.b && x.h !== x.v).map(x => ({ a: x.a, b: x.b, si: x.h > x.v }));
informe('NFL', nfl);
for (const dep of ['nba', 'nhl', 'mlb']) {
  const cierres = JSON.parse(await leer(`${dep}_cierres.json`)), casos = [];
  for (const f of (await readdir(dir)).filter(f => new RegExp(`^${dep}_\\d{6}\\.json$`).test(f))) {
    for (const e of JSON.parse(await leer(f)).events ?? []) {
      const c = cierres[e.id];
      if (!c?.local || !c.visita || e.status.type.state !== 'post') continue;
      const lado = x => Number(e.competitions[0].competitors.find(t => t.homeAway === x).score);
      casos.push({ a: c.local, b: c.visita, si: lado('home') > lado('away') });
    }
  }
  informe(dep.toUpperCase(), casos);
}
