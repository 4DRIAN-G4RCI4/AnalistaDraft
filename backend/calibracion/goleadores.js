// Momios por jugador de fútbol (anota, tiros, tiros a puerta) contra lo que pasó.
// Uso: node calibracion/goleadores.js
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { logLoss, media, regresion, logit, logistica, fiabilidad } from './comun.js';
import { enLotes } from './lineas.js';

const json = async u => { try { const r = await fetch(u, { signal: AbortSignal.timeout(30000) }); return r.ok ? await r.json() : null; } catch { return null; } };
const TIPOS = { 'Anytime Goalscorer': 'gol', 'Shots Milestones': 'tiros', 'Shots on Target Milestones': 'puerta' };
const archivo = new URL('datos/goleadores.json', import.meta.url);
await mkdir(new URL('datos/', import.meta.url), { recursive: true });
const datos = await readFile(archivo, 'utf8').then(JSON.parse, () => ({}));

for (const liga of ['eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'mex.1', 'ned.1', 'ksa.1']) {
  const partidos = [];
  for (const mes of ['202602', '202603', '202604', '202609', '202610', '202611', '202612']) {
    const j = await json(`https://site.web.api.espn.com/apis/site/v2/sports/soccer/${liga}/scoreboard?dates=${mes}&limit=200`);
    partidos.push(...(j?.events ?? []).filter(e => e.status.type.completed).filter((_, i) => i % 2 === 0).slice(0, 14).map(e => e.id));
  }
  await enLotes(partidos.filter(id => datos[id] === undefined), 5, async id => {
    const url = p => `https://sports.core.api.espn.com/v2/sports/soccer/leagues/${liga}/events/${id}/competitions/${id}/odds/100/propBets?limit=1000&page=${p}`;
    const a = await json(url(1));
    if (!a) { datos[id] = null; return; }
    const items = [...a.items];
    for (let p = 2; p <= Math.min(a.pageCount, 4); p++) items.push(...((await json(url(p)))?.items ?? []));
    const s = await json(`https://site.web.api.espn.com/apis/site/v2/sports/soccer/${liga}/summary?event=${id}`);
    const jugaron = new Map(), valor = (x, n) => (x.stats ?? []).find(y => y.name === n)?.value ?? 0;
    for (const r of s?.rosters ?? []) for (const x of r.roster ?? []) if (x.starter || x.subbedIn) jugaron.set(String(x.athlete.id), { titular: Boolean(x.starter), gol: valor(x, 'totalGoals'), tiros: valor(x, 'totalShots'), puerta: valor(x, 'shotsOnTarget') });
    const lineas = [];
    for (const x of items) {
      const clase = TIPOS[x.type?.name];
      if (!clase) continue;
      const atleta = x.athlete?.$ref?.match(/athletes\/(\d+)/)?.[1], cuota = x.current?.over?.decimal ?? x.odds?.decimal?.value, j = jugaron.get(atleta);
      const n = clase === 'gol' ? 1 : x.current?.target?.value;
      if (j && cuota > 1 && n > 0) lineas.push({ clase, n, cuota: Number(cuota), si: j[clase] >= n, titular: j.titular });
    }
    datos[id] = lineas;
  });
  await writeFile(archivo, JSON.stringify(datos));
}
const todos = Object.entries(datos).flatMap(([id, l]) => (l ?? []).map(x => ({ ...x, q: Math.min(0.97, 1 / x.cuota), par: Number(id) % 2 })));
console.log('partidos con momios', Object.values(datos).filter(x => x?.length).length);
for (const clase of ['gol', 'tiros', 'puerta']) {
  const casos = todos.filter(x => x.clase === clase);
  if (casos.length < 200) continue;
  const A = casos.filter(c => !c.par), B = casos.filter(c => c.par);
  const fila = c => [1, logit(c.q), +c.titular];
  console.log(clase, 'casos', casos.length, 'pasó', media(casos.map(c => +c.si)).toFixed(3), '1/momio', media(casos.map(c => c.q)).toFixed(3));
  for (const [nombre, cols] of [['sin saber si es titular', 2], ['con titular', 3]]) {
    const w = regresion(A.map(c => fila(c).slice(0, cols)), A.map(c => +c.si)), t = regresion(casos.map(c => fila(c).slice(0, cols)), casos.map(c => +c.si));
    const p = (w_, c) => logistica(fila(c).slice(0, cols).reduce((a, x, i) => a + x * w_[i], 0));
    console.log('  ', nombre, '0.93/momio', media(B.map(c => logLoss(Math.min(0.9, 0.93 * c.q), c.si))).toFixed(5), 'corregido', media(B.map(c => logLoss(p(w, c), c.si))).toFixed(5), 'pesos', t.map(v => v.toFixed(3)).join(' '));
    if (cols === 2) console.log('     ', fiabilidad(casos.map(c => [p(t, c), c.si]), [0, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1.01]).join(' | '));
  }
}
