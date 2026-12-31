// ¿Historial entre los dos, racha, descanso, tiros o Elo dicen algo que los momios no digan ya?
// Fuente: football-data.co.uk (resultados, tiros y momios de cierre de varias casas).
// Uso: node calibracion/futbol-factores.js
import { bajar, csv, logLoss, media, probarFactores } from './comun.js';

const URL_ = 'https://www.football-data.co.uk';
const partidos = [];
const fecha = s => { const [d, m, a] = s.split('/').map(Number); return Date.UTC(a < 100 ? 2000 + a : a, m - 1, d); };
const n = x => (x === '' || x == null ? null : Number(x));
const tripleta = (f, pre) => { const t = [n(f[pre + 'H']), n(f[pre + 'D']), n(f[pre + 'A'])]; return t.every(x => x > 1) ? t : null; };
const par = (a, b) => (n(a) > 1 && n(b) > 1 ? [n(a), n(b)] : null);

for (const t of ['1920', '2021', '2122', '2223', '2324', '2425', '2526', '2627']) {
  for (const liga of ['E0', 'E1', 'SP1', 'SP2', 'I1', 'I2', 'D1', 'D2', 'F1', 'F2', 'N1', 'P1', 'T1', 'B1', 'SC0', 'G1']) {
    let texto; try { texto = await bajar(`${URL_}/mmz4281/${t}/${liga}.csv`); } catch { continue; }
    for (const f of csv(texto)) {
      if (!f.FTHG) continue;
      partidos.push({ liga, temporada: t, fecha: fecha(f.Date), local: f.HomeTeam, visita: f.AwayTeam, gl: n(f.FTHG), gv: n(f.FTAG), sot: [n(f.HST), n(f.AST)], tiros: [n(f.HS), n(f.AS)],
        media: tripleta(f, 'AvgC') ?? tripleta(f, 'B365C'), pinnacle: tripleta(f, 'PSC'), maxima: tripleta(f, 'MaxC'),
        ou: par(f['AvgC>2.5'] ?? f['B365C>2.5'], f['AvgC<2.5'] ?? f['B365C<2.5']), ouP: par(f['PC>2.5'], f['PC<2.5']) });
    }
  }
}
for (const [pais, liga] of [['ARG', 'ARG'], ['BRA', 'BRA'], ['USA', 'USA'], ['MEX', 'MEX']]) {
  let texto; try { texto = await bajar(`${URL_}/new/${pais}.csv`); } catch (e) { console.log('sin', pais, e.message); continue; }
  for (const f of csv(texto)) {
    if (f.HG === '' || f.HG == null) continue;
    const m = tripleta(f, 'AvgC') ?? tripleta(f, 'B365C'), p = tripleta(f, 'PSC');
    partidos.push({ liga, temporada: f.Season, fecha: fecha(f.Date), local: f.Home, visita: f.Away, gl: n(f.HG), gv: n(f.AG), sot: [null, null], tiros: [null, null], media: m ?? p, pinnacle: p, maxima: tripleta(f, 'MaxC'), ou: null, ouP: null });
  }
}
partidos.sort((a, b) => a.fecha - b.fecha);
console.log('partidos', partidos.length, 'ligas', new Set(partidos.map(p => p.liga)).size);

// quitar el margen de la casa: proporcional o "potencia" (castiga más a los momios altos)
const proporcional = c => { const i = c.map(x => 1 / x), s = i.reduce((a, b) => a + b, 0); return i.map(x => x / s); };
export function potencia(c) {
  const i = c.map(x => 1 / x);
  let a = 0.5, b = 2;
  for (let it = 0; it < 30; it++) { const k = (a + b) / 2; if (i.reduce((s, x) => s + x ** k, 0) > 1) a = k; else b = k; }
  return i.map(x => x ** ((a + b) / 2));
}

// historia previa de cada equipo y de cada cruce
const equipos = new Map(), cruces = new Map();
const eq = (liga, n_) => { const k = liga + n_; if (!equipos.has(k)) equipos.set(k, { elo: 1500, ult: [] }); return equipos.get(k); };
const casos = [];
for (const p of partidos) {
  const l = eq(p.liga, p.local), v = eq(p.liga, p.visita);
  const clave = p.liga + [p.local, p.visita].sort().join('|');
  const h2h = cruces.get(clave) ?? [];
  if (l.ult.length >= 6 && v.ult.length >= 6 && p.media) {
    const prom = (u, k, m) => { const x = u.slice(0, m).map(y => y[k]).filter(y => y != null); return x.length ? media(x) : 0; };
    const descanso = e => Math.min(14, (p.fecha - e.ult[0].fecha) / 864e5);
    const difH = h2h.slice(0, 6).map(c => (c.local === p.local ? 1 : -1) * c.dif);
    const f = {
      h2h: difH.length ? difH.reduce((a, b) => a + b, 0) / (difH.length + 3) : 0,
      h2hUlt: difH.length ? Math.sign(difH[0]) : 0,
      forma5: (prom(l.ult, 'pts', 5) - prom(v.ult, 'pts', 5)) / 3,
      goles10: prom(l.ult, 'dg', 10) - prom(v.ult, 'dg', 10),
      descanso: (descanso(l) - descanso(v)) / 7,
      tiros10: (prom(l.ult, 'dsot', 10) - prom(v.ult, 'dsot', 10)) / 5,
      elo: (l.elo - v.elo) / 400,
    };
    casos.push({ p, f });
  }
  const dif = p.gl - p.gv, pts = d => (d > 0 ? 3 : d === 0 ? 1 : 0);
  const esperado = 1 / (1 + 10 ** (-(l.elo + 60 - v.elo) / 400)), real = dif > 0 ? 1 : dif === 0 ? 0.5 : 0;
  const delta = 20 * Math.log2(Math.abs(dif) + 2) * (real - esperado);
  l.elo += delta; v.elo -= delta;
  const dsot = p.sot[0] == null ? null : p.sot[0] - p.sot[1];
  l.ult.unshift({ fecha: p.fecha, pts: pts(dif), dg: dif, dsot }); v.ult.unshift({ fecha: p.fecha, pts: pts(-dif), dg: -dif, dsot: dsot == null ? null : -dsot });
  l.ult.length = Math.min(l.ult.length, 12); v.ult.length = Math.min(v.ult.length, 12);
  cruces.set(clave, [{ local: p.local, dif }, ...h2h].slice(0, 8));
}
console.log('casos', casos.length);

// 1) ¿Cómo quitar el margen y de qué casa?
const RES = [['Local', (g, h) => g > h], ['Empate', (g, h) => g === h], ['Visita', (g, h) => g < h]];
const recientes = casos.slice(Math.floor(casos.length * 0.6)).filter(c => c.p.pinnacle && c.p.maxima);
const perdida3 = f => media(recientes.map(({ p }) => { const q = f(p); return -Math.log(Math.max(1e-6, q[p.gl > p.gv ? 0 : p.gl === p.gv ? 1 : 2])); }));
console.log('\n1X2 (mismos partidos, n=' + recientes.length + ')');
for (const [nombre, f] of [['media proporcional', p => proporcional(p.media)], ['media potencia', p => potencia(p.media)], ['pinnacle proporcional', p => proporcional(p.pinnacle)], ['pinnacle potencia', p => potencia(p.pinnacle)],
  ['pinnacle+media potencia', p => { const a = potencia(p.pinnacle), b = potencia(p.media); return a.map((x, i) => (x + b[i]) / 2); }], ['máxima proporcional', p => proporcional(p.maxima)]]) console.log('  ', nombre.padEnd(26), perdida3(f).toFixed(5));

// 2) ¿Aportan los factores sobre el mercado?
const FACTORES = [['h2h'], ['h2hUlt'], ['forma5'], ['goles10'], ['descanso'], ['tiros10'], ['elo'], ['h2h', 'forma5', 'goles10', 'descanso', 'tiros10', 'elo']];
for (const [i, [nombre, gana]] of RES.entries()) probarFactores(casos.map(c => ({ base: potencia(c.p.media)[i], si: gana(c.p.gl, c.p.gv), f: c.f })), FACTORES, `\n${nombre}`);
probarFactores(casos.filter(c => c.p.ou).map(c => ({ base: proporcional(c.p.ou)[0], si: c.p.gl + c.p.gv > 2.5, f: c.f })), FACTORES, '\nMás de 2.5');
