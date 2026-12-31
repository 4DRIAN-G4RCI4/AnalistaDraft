// ¿Historial entre los dos, racha, descanso o lesiones dicen algo que la línea de cierre no diga?
// Antes: espn.js y cierres.js (NBA, NHL, MLB) y nfl.js. Uso: node calibracion/equipos-factores.js [nba nhl mlb nfl]
import { readFile, readdir } from 'node:fs/promises';
import { probCasa, dec, phi } from '../lib/deportes/mate.js';
import { decimal } from '../lib/modelo.js';
import { bajar, csv, media, probarFactores } from './comun.js';

const dir = new URL('datos/', import.meta.url);
const leer = async f => readFile(new URL(f, dir), 'utf8');

async function juegosESPN(dep) {
  const cierres = JSON.parse(await leer(`${dep}_cierres.json`)), juegos = [];
  for (const f of (await readdir(dir)).filter(f => new RegExp(`^${dep}_\\d{6}\\.json$`).test(f))) {
    for (const e of JSON.parse(await leer(f)).events ?? []) {
      if (e.status.type.state !== 'post' || e.season?.type === 1) continue;
      const lado = x => e.competitions[0].competitors.find(t => t.homeAway === x);
      const h = lado('home'), a = lado('away'), c = cierres[e.id];
      juegos.push({ fecha: e.date, local: h.team.id, visita: a.team.id, hs: Number(h.score), as: Number(a.score),
        ml: c?.local && c.visita ? probCasa(c.local, c.visita) : null, total: c?.total ?? null, mas: c?.mas, menos: c?.menos,
        spread: c?.spread ?? null, sp: c?.spreadLocal && c.spreadVisita ? probCasa(c.spreadLocal, c.spreadVisita) : null });
    }
  }
  return juegos;
}
async function juegosNFL() {
  // bajas reportadas antes de cada partido (nflverse): "Out" o "Doubtful"
  const bajas = new Map();
  for (let y = 2016; y <= 2026; y++) {
    let t; try { t = await bajar(`https://github.com/nflverse/nflverse-data/releases/download/injuries/injuries_${y}.csv`, `nfl_lesiones_${y}.csv`); } catch { continue; }
    for (const f of csv(t)) {
      if (!/^(Out|Doubtful)$/i.test(f.report_status)) continue;
      const k = `${f.season}|${f.week}|${f.team}`, o = bajas.get(k) ?? { n: 0, qb: 0, ofensa: 0, defensa: 0 };
      o.n++; if (f.position === 'QB') o.qb++; if (/^(WR|RB|TE|T|G|C|OL)$/.test(f.position)) o.ofensa++; if (/^(CB|S|LB|DE|DT|DB|DL)$/.test(f.position)) o.defensa++;
      bajas.set(k, o);
    }
  }
  const cero = { n: 0, qb: 0, ofensa: 0, defensa: 0 };
  return csv(await leer('nflverse_games.csv')).filter(f => Number(f.season) >= 2016 && f.home_score !== '' && f.spread_line !== '' && f.spread_line !== 'NA').map(f => ({
    fecha: f.gameday, local: f.home_team, visita: f.away_team, hs: Number(f.home_score), as: Number(f.away_score),
    ml: probCasa(decimal(f.home_moneyline), decimal(f.away_moneyline)), total: Number(f.total_line), mas: decimal(f.over_odds), menos: decimal(f.under_odds),
    spread: -Number(f.spread_line), sp: probCasa(decimal(f.home_spread_odds), decimal(f.away_spread_odds)),
    lb: bajas.get(`${f.season}|${f.week}|${f.home_team}`) ?? cero, vb: bajas.get(`${f.season}|${f.week}|${f.away_team}`) ?? cero,
    descansoCSV: [Number(f.home_rest), Number(f.away_rest)], divisional: Number(f.div_game), viento: Number(f.wind) || 0,
  }));
}

for (const dep of process.argv.slice(2)) {
  const juegos = (dep === 'nfl' ? await juegosNFL() : await juegosESPN(dep)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const eq = new Map(), cruces = new Map(), dia = f => new Date(f).getTime() / 864e5;
  const de = id => { if (!eq.has(id)) eq.set(id, []); return eq.get(id); };
  const ganador = [], totales = [], handicap = [];
  for (const g of juegos) {
    const l = de(g.local), v = de(g.visita), clave = [g.local, g.visita].sort().join('|'), h = (cruces.get(clave) ?? []).filter(x => dia(g.fecha) - dia(x.fecha) < 800);
    const fresco = u => u.filter(x => dia(g.fecha) - dia(x.fecha) < 120);
    const fl = fresco(l), fv = fresco(v);
    if (fl.length >= 3 && fv.length >= 3) {
      const prom = (u, k, n) => media(u.slice(0, n).map(x => x[k]));
      const descanso = u => Math.min(10, dia(g.fecha) - dia(u[0].fecha));
      const racha = u => { let s = 0; for (const x of u) { if (s && x.gano !== s > 0) break; s += x.gano ? 1 : -1; } return Math.max(-8, Math.min(8, s)); };
      const difH = h.slice(0, 8).map(x => (x.local === g.local ? x.dif : -x.dif));
      const escala = dep === 'nba' ? 10 : dep === 'nfl' ? 10 : 2;
      const f = {
        h2h: difH.length ? difH.reduce((a, b) => a + b, 0) / (difH.length + 2) / escala : 0,
        h2hUlt: difH.length ? Math.sign(difH[0]) / 2 : 0,
        forma5: prom(fl, 'gano', 5) - prom(fv, 'gano', 5),
        dif10: (prom(fl, 'dif', 10) - prom(fv, 'dif', 10)) / escala,
        racha: (racha(fl) - racha(fv)) / 5,
        descanso: (descanso(fl) - descanso(fv)) / 3,
        seguido: (descanso(fl) < 1.5) - (descanso(fv) < 1.5),
      };
      const sumaPts = u => prom(u, 'suma', 8);
      const extra = { totalReciente: g.total == null ? 0 : ((sumaPts(fl) + sumaPts(fv)) / 2 - g.total) / escala, h2hTotal: h.length && g.total != null ? (media(h.slice(0, 6).map(x => x.suma)) - g.total) / escala / (1 + 2 / h.length) : 0, cansados: (descanso(fl) < 1.5) + (descanso(fv) < 1.5) };
      if (dep === 'nfl') {
        f.bajas = (g.lb.n - g.vb.n) / 4; f.bajaQB = g.lb.qb - g.vb.qb; f.bajasOf = (g.lb.ofensa - g.vb.ofensa) / 3; f.bajasDef = (g.lb.defensa - g.vb.defensa) / 3;
        f.descanso = (g.descansoCSV[0] - g.descansoCSV[1]) / 7;
        extra.bajasTot = (g.lb.ofensa + g.vb.ofensa) / 6; extra.viento = g.viento / 15; extra.divisional = g.divisional;
      }
      if (g.ml != null && g.hs !== g.as) ganador.push({ base: g.ml, si: g.hs > g.as, f });
      if (g.sp != null && g.spread != null && g.hs - g.as + g.spread !== 0) handicap.push({ base: g.sp, si: g.hs - g.as + g.spread > 0, f });
      if (g.total != null && g.mas && g.menos && g.hs + g.as !== g.total) totales.push({ base: probCasa(g.mas, g.menos), si: g.hs + g.as > g.total, f: extra });
    }
    const dif = g.hs - g.as;
    l.unshift({ fecha: g.fecha, gano: dif > 0, dif, suma: g.hs + g.as }); v.unshift({ fecha: g.fecha, gano: dif < 0, dif: -dif, suma: g.hs + g.as });
    cruces.set(clave, [{ fecha: g.fecha, local: g.local, dif, suma: g.hs + g.as }, ...(cruces.get(clave) ?? [])]);
  }
  const base = ['h2h', 'h2hUlt', 'forma5', 'dif10', 'racha', 'descanso', 'seguido'];
  const nfl = dep === 'nfl' ? ['bajas', 'bajaQB', 'bajasOf', 'bajasDef'] : [];
  const tot = ['totalReciente', 'h2hTotal', 'cansados', ...(dep === 'nfl' ? ['bajasTot', 'viento', 'divisional'] : [])];
  console.log(`\n######## ${dep}`);
  probarFactores(ganador, [...base, ...nfl].map(x => [x]), 'ganador');
  probarFactores(handicap, [...base, ...nfl].map(x => [x]), 'hándicap');
  probarFactores(totales, tot.map(x => [x]), 'más de (total)');
}
