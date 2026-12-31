// Baja las líneas de cierre de TODOS los partidos de dos temporadas (NBA, NHL y MLB).
// Antes: node calibracion/espn.js <deporte> (deja los marcadores en datos/). Uso: node calibracion/cierres.js <deporte>
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dec } from '../lib/deportes/mate.js';

const dep = process.argv[2];
const RUTA = { nba: 'basketball/nba', nhl: 'hockey/nhl', mlb: 'baseball/mlb' }[dep];
const dir = new URL('datos/', import.meta.url);
const ids = [];
for (const f of (await readdir(dir)).filter(f => new RegExp(`^${dep}_\\d{6}\\.json$`).test(f)).sort()) {
  for (const e of JSON.parse(await readFile(new URL(f, dir), 'utf8')).events ?? []) if (e.status.type.state === 'post' && e.season?.type !== 1) ids.push(e.id);
}
const archivo = new URL(`${dep}_cierres.json`, dir);
const cierres = await readFile(archivo, 'utf8').then(JSON.parse, () => ({}));
const faltan = ids.filter(id => cierres[id] === undefined);
console.log(dep, 'partidos', ids.length, 'por bajar', faltan.length);
let fallos = 0;
for (let i = 0; i < faltan.length && fallos < 60; i += 6) {
  await Promise.all(faltan.slice(i, i + 6).map(async id => {
    try {
      const r = await fetch(`https://site.web.api.espn.com/apis/site/v2/sports/${RUTA}/summary?event=${id}`, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(r.status);
      const p = (await r.json()).pickcenter?.[0];
      cierres[id] = p ? {
        spread: p.spread ?? null, total: p.overUnder ?? null, mas: dec(p.overOdds), menos: dec(p.underOdds),
        local: dec(p.homeTeamOdds?.moneyLine), visita: dec(p.awayTeamOdds?.moneyLine), spreadLocal: dec(p.homeTeamOdds?.spreadOdds), spreadVisita: dec(p.awayTeamOdds?.spreadOdds),
      } : null;
    } catch { fallos++; }
  }));
  if (i % 300 === 0) await writeFile(archivo, JSON.stringify(cierres));
  await new Promise(o => setTimeout(o, 100));
}
await writeFile(archivo, JSON.stringify(cierres));
console.log(dep, 'listo', Object.values(cierres).filter(Boolean).length, 'fallos', fallos);
