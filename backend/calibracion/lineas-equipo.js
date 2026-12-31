// Líneas de equipo por periodo y puntos por equipo: ¿lo que paga la casa se cumple? ¿hay que corregirlo?
// Antes: node calibracion/lineas.js <deporte>. Uso: node calibracion/lineas-equipo.js nba nhl mlb
import { readFile, writeFile } from 'node:fs/promises';
import { CFG, enLotes } from './lineas.js';
import { DEPORTES } from '../lib/deportes/equipos.js';
import { probCasa } from '../lib/deportes/mate.js';
import { logLoss, media, regresion, logit, logistica, fiabilidad } from './comun.js';

const json = async u => { try { const r = await fetch(u, { signal: AbortSignal.timeout(30000) }); return r.ok ? await r.json() : null; } catch { return null; } };
const todos = [];
for (const dep of process.argv.slice(2)) {
  const { dep: deporte, liga } = CFG[dep];
  const archivo = new URL(`datos/equipo_${dep}.json`, import.meta.url);
  const datos = await readFile(archivo, 'utf8').then(JSON.parse, () => ({}));
  const ids = Object.keys(JSON.parse(await readFile(new URL(`datos/lineas_${dep}.json`, import.meta.url), 'utf8')).juegos);
  await enLotes(ids.filter(id => !datos[id]), 6, async id => {
    const [s, p] = await Promise.all([
      json(`https://site.web.api.espn.com/apis/site/v2/sports/${deporte}/${liga}/summary?event=${id}`),
      json(`https://sports.core.api.espn.com/v2/sports/${deporte}/leagues/${liga}/events/${id}/competitions/${id}/odds/100/propBets?limit=1000`),
    ]);
    if (!s || !p) return;
    const lados = Object.fromEntries((s.header?.competitions?.[0]?.competitors ?? []).map(c => [c.id, { casa: c.homeAway, puntos: Number(c.score), periodos: (c.linescores ?? []).map(l => Number(l.displayValue ?? l.value)) }]));
    datos[id] = { lados, items: (p.items ?? []).filter(x => !x.athlete && x.odds?.decimal?.value).map(x => ({ tipo: x.type?.name, equipo: x.team?.$ref?.match(/teams\/(\d+)/)?.[1] ?? null, linea: x.current?.target?.value ?? null, cuota: Number(x.odds.decimal.value) })) };
  });
  await writeFile(archivo, JSON.stringify(datos));

  const casos = [];
  const tipos = new Set();
  for (const [id, g] of Object.entries(datos)) {
    const local = Object.keys(g.lados).find(k => g.lados[k].casa === 'home'), visita = Object.keys(g.lados).find(k => k !== local);
    if (!local || !visita) continue;
    const suma = (k, desde, n) => g.lados[k].periodos.slice(desde, desde + n).reduce((a, b) => a + b, 0);
    const porTipo = {};
    for (const x of g.items) { (porTipo[x.tipo] ??= []).push(x); tipos.add(x.tipo); }
    const tramo = t => (/^1st Half/.test(t) ? [0, 2] : /^1st Quarter/.test(t) ? [0, 1] : /^2nd Quarter/.test(t) ? [1, 1] : /^3rd Quarter/.test(t) ? [2, 1] : /^4th Quarter/.test(t) ? [3, 1]
      : /^1st Period/.test(t) ? [0, 1] : /^2nd Period/.test(t) ? [1, 1] : /^3rd Period/.test(t) ? [2, 1] : /First 5|1st 5/.test(t) ? [0, 5] : null);
    for (const [tipo, filas] of Object.entries(porTipo)) {
      if (/Team Total (Points|Goals|Runs)$/.test(tipo)) {
        for (const eq of [local, visita]) {
          const [mas, menos] = filas.filter(x => x.equipo === eq);
          if (!mas || !menos || mas.linea == null || mas.linea !== menos.linea || g.lados[eq].puntos === mas.linea) continue;
          casos.push({ clase: 'equipo', casa: probCasa(mas.cuota, menos.cuota), si: g.lados[eq].puntos > mas.linea, par: Number(id) % 2 });
        }
        continue;
      }
      const t = tramo(tipo);
      if (!t || g.lados[local].periodos.length < t[0] + t[1]) continue;
      const [a, b] = filas;
      if (!a || !b) continue;
      if (/Total/.test(tipo) && !/Team/.test(tipo)) {
        const v = suma(local, ...t) + suma(visita, ...t);
        if (a.linea != null && v !== a.linea) casos.push({ clase: 'total', casa: probCasa(a.cuota, b.cuota), si: v > a.linea, par: Number(id) % 2 });
      } else if (/Moneyline|Spread|Run Line|Puck Line/.test(tipo) && g.lados[a.equipo]) {
        const otro = a.equipo === local ? visita : local, v = suma(a.equipo, ...t) - suma(otro, ...t) + (/Moneyline/.test(tipo) ? 0 : a.linea ?? NaN);
        if (Number.isFinite(v) && v !== 0) casos.push({ clase: /Moneyline/.test(tipo) ? 'gana' : 'handicap', casa: probCasa(a.cuota, b.cuota), si: v > 0, par: Number(id) % 2 });
      }
    }
  }
  console.log(dep, 'partidos', Object.keys(datos).length, 'casos', casos.length, '| tipos:', [...tipos].filter(t => !/Quarter|Period|Half/.test(t)).slice(0, 12).join(', '));
  todos.push(...casos);
  for (const clase of ['total', 'gana', 'handicap', 'equipo']) {
    const x = casos.filter(c => c.clase === clase);
    if (x.length < 100) continue;
    const A = x.filter(c => !c.par), B = x.filter(c => c.par);
    const w = regresion(A.map(c => [logit(c.casa)]), A.map(c => +c.si)), wa = regresion(A.map(c => [1, logit(c.casa)]), A.map(c => +c.si));
    console.log('  ', clase.padEnd(9), 'n', x.length, 'casa', media(B.map(c => logLoss(c.casa, c.si))).toFixed(5), 'recalibrada b', w[0].toFixed(2), media(B.map(c => logLoss(logistica(w[0] * logit(c.casa)), c.si))).toFixed(5),
      'a+b', wa.map(v => v.toFixed(2)).join('/'), media(B.map(c => logLoss(logistica(wa[0] + wa[1] * logit(c.casa)), c.si))).toFixed(5), '| salió', media(x.map(c => +c.si)).toFixed(3), 'esperaba', media(x.map(c => c.casa)).toFixed(3));
  }
}
