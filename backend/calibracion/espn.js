// Calibración NBA, NHL y MLB: dos temporadas de resultados de ESPN y una muestra de líneas de cierre.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { phi, phiInv, probCasa, dec } from '../lib/deportes/mate.js';
import { marcadoresPosibles, esperadoMercado, sumar } from '../lib/deportes/goles.js';
import { bajar, logLoss, media, fiabilidad } from './comun.js';

const W = 'https://site.web.api.espn.com/apis/site/v2/sports';
const dep = process.argv[2];
const RUTA = { nba: 'basketball/nba', nhl: 'hockey/nhl', mlb: 'baseball/mlb' }[dep];
const meses = dep === 'mlb' ? ['202504', '202505', '202506', '202507', '202508', '202509', '202604', '202605', '202606', '202607', '202608', '202609']
  : ['202411', '202412', '202501', '202502', '202503', '202511', '202512', '202601', '202602', '202603'];

const juegos = [];
for (const m of meses) {
  const y = Number(m.slice(0, 4)), mes = Number(m.slice(4));
  const j = JSON.parse(await bajar(`${W}/${RUTA}/scoreboard?dates=${m}&limit=1000`, `${dep}_${m}.json`));
  for (const e of j.events ?? []) {
    if (e.status.type.state !== 'post' || e.season?.type === 1) continue;
    const c = e.competitions[0], lado = x => c.competitors.find(t => t.homeAway === x);
    const h = lado('home'), a = lado('away');
    juegos.push({
      id: e.id, fecha: e.date, temporada: y - (dep !== 'mlb' && mes < 8 ? 1 : 0), neutral: c.neutralSite, local: h.team.id, visita: a.team.id, hs: Number(h.score), as: Number(a.score),
      lh: (h.linescores ?? []).map(l => l.value), la: (a.linescores ?? []).map(l => l.value),
    });
  }
}
juegos.sort((a, b) => a.fecha.localeCompare(b.fecha));

const tabla = new Map();
for (const g of juegos) {
  const eq = id => { const k = g.temporada + ':' + id; if (!tabla.has(k)) tabla.set(k, { pj: 0, pf: 0, pc: 0 }); return tabla.get(k); };
  const l = eq(g.local), v = eq(g.visita);
  const prom = e => ({ pj: e.pj, pf: e.pj ? e.pf / e.pj : null, pc: e.pj ? e.pc / e.pj : null });
  g.l = prom(l); g.v = prom(v);
  l.pj++; l.pf += g.hs; l.pc += g.as; v.pj++; v.pf += g.as; v.pc += g.hs;
}
const usables = juegos.filter(g => g.l.pj >= 5 && g.v.pj >= 5);
const mediaEq = media(juegos.flatMap(g => [g.hs, g.as]));
console.log(dep, 'juegos', juegos.length, 'media por equipo', mediaEq.toFixed(3), 'ventaja local', media(juegos.filter(g => !g.neutral).map(g => g.hs - g.as)).toFixed(3), 'gana local', media(juegos.map(g => (g.hs > g.as ? 1 : 0))).toFixed(3));

// fracción de puntos en el primer tramo
const tramo = dep === 'nba' ? 2 : dep === 'nhl' ? 1 : 5;
const suma = (x, n) => x.slice(0, n).reduce((a, b) => a + b, 0);
const conP = juegos.filter(g => g.lh.length >= tramo);
console.log('fracción primer tramo', (conP.reduce((a, g) => a + suma(g.lh, tramo) + suma(g.la, tramo), 0) / conP.reduce((a, g) => a + g.hs + g.as, 0)).toFixed(3),
  dep === 'nba' ? 'primer cuarto ' + (conP.reduce((a, g) => a + g.lh[0] + g.la[0], 0) / conP.reduce((a, g) => a + g.hs + g.as, 0)).toFixed(3) : '');

// muestra de líneas de cierre (se guardan solo las líneas, no el resumen completo)
const archivo = new URL(`datos/${dep}_cierres.json`, import.meta.url);
await mkdir(new URL('datos/', import.meta.url), { recursive: true });
const cierres = await readFile(archivo, 'utf8').then(JSON.parse, () => ({}));
const paso = Math.max(1, Math.floor(usables.length / 700));
const muestraIds = usables.filter((_, i) => i % paso === 0);
let fallos = 0;
for (let i = 0; i < muestraIds.length; i += 4) {
  await Promise.all(muestraIds.slice(i, i + 4).filter(g => cierres[g.id] === undefined).map(async g => {
    try {
      const r = await fetch(`${W}/${RUTA}/summary?event=${g.id}`, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(r.status);
      const p = (await r.json()).pickcenter?.[0];
      cierres[g.id] = p ? {
        spread: p.spread ?? null, total: p.overUnder ?? null, mas: dec(p.overOdds), menos: dec(p.underOdds),
        local: dec(p.homeTeamOdds?.moneyLine), visita: dec(p.awayTeamOdds?.moneyLine), spreadLocal: dec(p.homeTeamOdds?.spreadOdds), spreadVisita: dec(p.awayTeamOdds?.spreadOdds),
      } : null;
    } catch { fallos++; }
  }));
  await new Promise(o => setTimeout(o, 300));
  if (fallos > 40) break;
}
await writeFile(archivo, JSON.stringify(cierres));
const conC = muestraIds.filter(g => cierres[g.id]?.total && cierres[g.id].local && cierres[g.id].visita).map(g => ({ ...g, m: cierres[g.id] }));
console.log('con líneas de cierre', conC.length, 'fallos', fallos);
const muestra = conC.filter((_, i) => i % 2 === 0), prueba = conC.filter((_, i) => i % 2 === 1);

function estadistica(g, c) {
  const s = (x, n) => (x == null ? c.media : (x * n + c.media * c.prior) / (n + c.prior));
  const casa = g.neutral ? 0 : c.localia;
  const local = s(g.l.pf, g.l.pj) + s(g.v.pc, g.v.pj) - c.media + casa / 2, visita = s(g.v.pf, g.v.pj) + s(g.l.pc, g.l.pj) - c.media - casa / 2;
  return { local, visita };
}

let evaluar, actual, rejilla;
if (dep === 'nba') {
  const rmse = xs => Math.sqrt(media(xs.map(x => x * x)));
  const res = conC.filter(g => g.m.spread != null);
  console.log('desviación vs cierre: margen', rmse(res.map(g => g.hs - g.as + g.m.spread)).toFixed(2), 'total', rmse(res.map(g => g.hs + g.as - g.m.total)).toFixed(2));
  actual = { media: 115, localia: 2.5, prior: 8, sdM: 12.5, sdT: 18, peso: 0.7 };
  rejilla = { peso: [0.7, 0.8, 0.9, 0.95, 1], sdM: [11.5, 12.5, 13.5, 14.5], sdT: [16, 17, 18, 19, 20], prior: [4, 8, 14, 20], localia: [1.5, 2, 2.5, 3], media: [113, 115, 117] };
  evaluar = (c, xs) => {
    const ll = [], pares = [];
    for (const g of xs) {
      const e = estadistica(g, c), m = g.m;
      const margenes = [c.sdM * phiInv(probCasa(m.local, m.visita))];
      if (m.spread != null) margenes.push(-m.spread + c.sdM * phiInv(probCasa(m.spreadLocal, m.spreadVisita) ?? 0.5));
      const casaM = media(margenes), casaT = m.total + c.sdT * phiInv(probCasa(m.mas, m.menos) ?? 0.5);
      const mg = c.peso * casaM + (1 - c.peso) * (e.local - e.visita), tt = c.peso * casaT + (1 - c.peso) * (e.local + e.visita);
      const add = (p, y) => { ll.push(logLoss(p, y)); pares.push([p, y]); };
      add(phi(mg / c.sdM), g.hs > g.as);
      for (const d of [-6, -3, 0, 3, 6]) {
        const s = (m.spread ?? 0) + d;
        if (g.hs - g.as + s !== 0) add(phi((mg + s) / c.sdM), g.hs - g.as + s > 0);
        if (g.hs + g.as !== m.total + d) add(1 - phi((m.total + d - tt) / c.sdT), g.hs + g.as > m.total + d);
      }
    }
    return { ll: media(ll), pares };
  };
} else {
  const mlb = dep === 'mlb';
  actual = mlb ? { media: 4.45, localia: 0.15, prior: 20, dispersion: 2.1, peso: 0.7 } : { media: 3.05, localia: 0.2, prior: 10, dispersion: 1.05, peso: 0.7 };
  rejilla = { dispersion: mlb ? [1.6, 1.9, 2.1, 2.4, 2.8] : [1.01, 1.05, 1.15, 1.3], peso: [0.7, 0.8, 0.9, 1], prior: mlb ? [10, 20, 40, 80] : [5, 10, 20, 35], localia: mlb ? [0, 0.08, 0.15, 0.25] : [0.1, 0.2, 0.3], media: mlb ? [4.3, 4.45, 4.6] : [2.95, 3.05, 3.15] };
  const cache = new Map();
  evaluar = (c, xs) => {
    const ll = [], pares = [];
    for (const g of xs) {
      const e = estadistica(g, c), cfg = { dispersion: c.dispersion, media: c.media };
      const k = g.id + ':' + c.dispersion;
      if (!cache.has(k)) cache.set(k, esperadoMercado(cfg, g.m, estadistica(g, actual)));
      const m = cache.get(k);
      const local = c.peso * m.local + (1 - c.peso) * e.local, visita = c.peso * m.visita + (1 - c.peso) * e.visita;
      const todos = marcadoresPosibles(cfg, local, visita);
      const add = (p, y) => { ll.push(logLoss(p, y)); pares.push([p, y]); };
      add(sumar(todos, (h, a) => h > a), g.hs > g.as);
      for (const s of [-1.5, 1.5]) add(sumar(todos, (h, a) => h - a + s > 0), g.hs - g.as + s > 0);
      for (const d of [-1, 0, 1]) {
        const x = g.m.total + d;
        if (g.hs + g.as === x) continue;
        const mas = sumar(todos, (h, a) => h + a > x), menos = sumar(todos, (h, a) => h + a < x);
        add(mas / (mas + menos), g.hs + g.as > x);
      }
      for (const [i, pts] of [[0, g.hs], [1, g.as]]) for (const x of mlb ? [3.5, 4.5] : [2.5, 3.5]) add(sumar(todos, (...s) => s[i] > x), pts > x);
    }
    return { ll: media(ll), pares };
  };
}
let mejor = { ...actual }, b = evaluar(mejor, muestra).ll;
for (let v = 0; v < 2; v++) {
  for (const [k, vals] of Object.entries(rejilla)) {
    for (const x of vals) { const c = { ...mejor, [k]: x }, r = evaluar(c, muestra).ll; if (r < b - 1e-5) { b = r; mejor = c; } }
  }
}
const a = evaluar(actual, prueba), d = evaluar(mejor, prueba);
console.log('mejor', mejor, '\nPRUEBA antes', a.ll.toFixed(5), 'después', d.ll.toFixed(5), 'solo estadística', evaluar({ ...mejor, peso: 0 }, prueba).ll.toFixed(5));
console.log('antes', fiabilidad(a.pares).join(' | '));
console.log('después', fiabilidad(d.pares).join(' | '));
