// Calibración UFC con peleas pasadas: momios de ESPN, cómo terminó cada una y el modelo de método.
// Aviso: el récord y las estadísticas de ESPN son los de HOY (ya incluyen la pelea), así que
// la estadística sale favorecida; si aun así no mejora al momio, es que no aporta.
// Uso: node calibracion/ufc.js
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { probEstadistica, metodos } from '../lib/deportes/ufc.js';
import { probCasa, dec } from '../lib/deportes/mate.js';
import { logLoss, media, fiabilidad } from './comun.js';

const CORE = 'https://sports.core.api.espn.com/v2/sports/mma';
const archivo = new URL('datos/ufc.json', import.meta.url);
const datos = await readFile(archivo, 'utf8').then(JSON.parse, () => ({ peleas: {}, perfiles: {} }));
await mkdir(new URL('datos/', import.meta.url), { recursive: true });
const json = async u => {
  try { const r = await fetch(u, { signal: AbortSignal.timeout(30000) }); return r.ok ? await r.json() : null; } catch { return null; }
};
const lotes = async (xs, n, f) => { for (let i = 0; i < xs.length; i += n) await Promise.all(xs.slice(i, i + n).map(f)); };

const lista = [];
for (const año of [2023, 2024, 2025, 2026]) {
  const j = await json(`https://site.web.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard?dates=${año}&limit=500`);
  for (const e of j?.events ?? []) for (const c of e.competitions ?? []) {
    if (!c.status?.type?.completed || c.competitors?.length !== 2) continue;
    const metodo = (c.details ?? []).map(d => d.type?.text ?? '').find(t => /Unofficial Winner/i.test(t)) ?? '';
    lista.push({ evento: e.id, id: c.id, fecha: c.date ?? e.date, asaltos: c.format?.regulation?.periods ?? 3, asalto: c.status.period, metodo,
      lados: c.competitors.map(x => ({ id: x.id, gano: Boolean(x.winner) })) });
  }
}
console.log('peleas terminadas', lista.length);
await lotes(lista.filter(p => datos.peleas[p.id] === undefined), 8, async p => {
  const j = await json(`${CORE}/leagues/ufc/events/${p.evento}/competitions/${p.id}/odds`);
  const o = (j?.items ?? []).find(x => x.homeAthleteOdds?.moneyLine && x.awayAthleteOdds?.moneyLine);
  const porId = {};
  for (const l of o ? [o.homeAthleteOdds, o.awayAthleteOdds] : []) {
    const id = l.athlete?.$ref?.match(/athletes\/(\d+)/)?.[1];
    if (id) porId[id] = dec(String(l.moneyLine > 0 ? `+${l.moneyLine}` : l.moneyLine));
  }
  datos.peleas[p.id] = porId;
});
await writeFile(archivo, JSON.stringify(datos));
await lotes([...new Set(lista.flatMap(p => p.lados.map(l => l.id)))].filter(id => !datos.perfiles[id]), 6, async id => {
  const [a, r, s] = await Promise.all([json(`${CORE}/athletes/${id}`), json(`${CORE}/athletes/${id}/records`), json(`${CORE}/athletes/${id}/statistics`)]);
  datos.perfiles[id] = { edad: a?.age ?? null, alcance: a?.reach ?? null, record: Object.fromEntries((r?.items?.[0]?.stats ?? []).map(x => [x.name, x.value])), stats: Object.fromEntries((s?.splits?.categories ?? []).flatMap(c => c.stats).map(x => [x.name, x.value])) };
});
await writeFile(archivo, JSON.stringify(datos));

const conMomio = [], conMetodo = [];
lista.forEach((p, i) => {
  const [a, b] = i % 2 ? [...p.lados].reverse() : p.lados; // sin orden que delate al ganador
  if (a.gano === b.gano) return;
  const pa = datos.perfiles[a.id], pb = datos.perfiles[b.id], o = datos.peleas[p.id] ?? {};
  const casa = o[a.id] && o[b.id] ? probCasa(o[a.id], o[b.id]) : null;
  if (casa != null) conMomio.push({ casa, propia: probEstadistica(pa, pb), si: a.gano, par: i % 4 < 2 });
  const m = /Decision/i.test(p.metodo) ? 'decision' : /Submission/i.test(p.metodo) ? 'sumision' : /KO|Knockout/i.test(p.metodo) ? 'ko' : null;
  if (m) conMetodo.push({ m, asalto: p.asalto, asaltos: p.asaltos, est: metodos(pa, pb, casa ?? probEstadistica(pa, pb), p.asaltos), par: i % 2 });
});
const inv = z => 1 / (1 + Math.exp(-z)), logit = p => Math.log(p / (1 - p));
console.log('con momio', conMomio.length, 'casa sola', media(conMomio.map(c => logLoss(c.casa, c.si))).toFixed(5));
for (const w of [1, 0.95, 0.9, 0.85, 0.75]) console.log('  peso casa', w, media(conMomio.map(c => logLoss(w * c.casa + (1 - w) * c.propia, c.si))).toFixed(5));
for (const b of [0.85, 1, 1.1, 1.2, 1.35]) console.log('  casa recalibrada b', b, media(conMomio.map(c => logLoss(inv(b * logit(c.casa)), c.si))).toFixed(5));
console.log('  fiabilidad casa', fiabilidad(conMomio.map(c => [c.casa, c.si])).join(' | '));
console.log('método: peleas', conMetodo.length);
for (const n of [3, 5]) {
  const x = conMetodo.filter(c => c.asaltos === n);
  if (!x.length) continue;
  const real = m => media(x.map(c => +(c.m === m))).toFixed(3);
  const dicho = f => media(x.map(f)).toFixed(3);
  console.log(` ${n} asaltos (n=${x.length}) decisión ${real('decision')} (modelo ${dicho(c => c.est.decision)}) · KO ${real('ko')} (modelo ${dicho(c => c.est.a.ko + c.est.b.ko)}) · sumisión ${real('sumision')} (modelo ${dicho(c => c.est.a.sumision + c.est.b.sumision)})`);
  const fin = x.filter(c => c.m !== 'decision');
  console.log('   finalizaciones por asalto', Array.from({ length: n }, (_, i) => media(fin.map(c => +(c.asalto === i + 1))).toFixed(3)).join(' '));
}

// Edad y alcance no cambian con el resultado: ¿añaden algo a lo que ya paga la casa?
const filas = [];
lista.forEach((p, i) => {
  const [a, b] = i % 2 ? [...p.lados].reverse() : p.lados;
  const o = datos.peleas[p.id] ?? {}, pa = datos.perfiles[a.id], pb = datos.perfiles[b.id];
  if (a.gano === b.gano || !o[a.id] || !o[b.id] || !pa.edad || !pb.edad) return;
  filas.push({ x: [logit(probCasa(o[a.id], o[b.id])), (pa.edad - pb.edad) / 5, pa.alcance && pb.alcance ? (pa.alcance - pb.alcance) / 5 : 0], si: a.gano, par: i % 4 < 2 });
});
for (const [nombre, cols] of [['casa', [0]], ['casa+edad', [0, 1]], ['casa+edad+alcance', [0, 1, 2]]]) {
  let w = cols.map(() => 0);
  const A = filas.filter(f => f.par), B = filas.filter(f => !f.par), z = f => cols.reduce((s, c, k) => s + w[k] * f.x[c], 0);
  for (let it = 0; it < 3000; it++) { const g = cols.map(() => 0); for (const f of A) { const e = inv(z(f)) - f.si; cols.forEach((c, k) => (g[k] += e * f.x[c])); } w = w.map((v, k) => v - (0.5 * g[k]) / A.length); }
  console.log(nombre, 'pesos', w.map(v => v.toFixed(3)).join(' '), 'prueba', media(B.map(f => logLoss(inv(z(f)), f.si))).toFixed(5));
}
