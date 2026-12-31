// Calibración de fútbol con football-data.co.uk (resultados, corners, tarjetas, tiros y momios de cierre).
import { golesEsperados, ajustarAMercado, distNB } from '../lib/modelo.js';
import { bajar, csv, logLoss, media, fiabilidad } from './comun.js';

const partidos = [];
for (const temporada of ['2324', '2425', '2526']) {
  for (const liga of ['E0', 'SP1', 'I1', 'D1', 'F1', 'N1']) {
    const t = await bajar(`https://www.football-data.co.uk/mmz4281/${temporada}/${liga}.csv`);
    for (const f of csv(t)) {
      if (f.FTHG === '') continue;
      const n = k => (f[k] === '' || f[k] == null ? null : Number(f[k]));
      partidos.push({
        grupo: liga + temporada, local: f.HomeTeam, visita: f.AwayTeam, gl: n('FTHG'), gv: n('FTAG'), g1l: n('HTHG'), g1v: n('HTAG'),
        corners: [n('HC'), n('AC')], tarjetas: f.HY === '' ? [null, null] : [n('HY') + n('HR'), n('AY') + n('AR')], tiros: [n('HS'), n('AS')], tirosPuerta: [n('HST'), n('AST')],
        cuotas: [n('AvgCH') ?? n('B365CH'), n('AvgCD') ?? n('B365CD'), n('AvgCA') ?? n('B365CA')],
        ou: [n('AvgC>2.5') ?? n('B365C>2.5'), n('AvgC<2.5') ?? n('B365C<2.5')],
      });
    }
  }
}
console.log('partidos', partidos.length);

// estado de la tabla ANTES de cada partido
const tabla = new Map(), ligas = new Map(), ultimos = new Map();
for (const p of partidos) {
  const eq = n => { const k = p.grupo + n; if (!tabla.has(k)) tabla.set(k, { pj: 0, gf: 0, gc: 0 }); return tabla.get(k); };
  const lg = ligas.get(p.grupo) ?? { pj: 0, g: 0 };
  const l = eq(p.local), v = eq(p.visita);
  p.antes = { l: { ...l }, v: { ...v }, media: lg.pj >= 30 ? lg.g / lg.pj : 1.35, ul: [...(ultimos.get(p.grupo + p.local) ?? [])], uv: [...(ultimos.get(p.grupo + p.visita) ?? [])] };
  l.pj++; l.gf += p.gl; l.gc += p.gv; v.pj++; v.gf += p.gv; v.gc += p.gl;
  lg.pj += 2; lg.g += p.gl + p.gv; ligas.set(p.grupo, lg);
  for (const [nombre, lado] of [[p.local, 0], [p.visita, 1]]) {
    const fila = { favor: {}, contra: {} };
    for (const c of ['corners', 'tarjetas', 'tiros', 'tirosPuerta']) { fila.favor[c] = p[c][lado]; fila.contra[c] = p[c][1 - lado]; }
    const lista = ultimos.get(p.grupo + nombre) ?? [];
    ultimos.set(p.grupo + nombre, [fila, ...lista].slice(0, 12));
  }
}
const usables = partidos.filter(p => p.antes.l.pj >= 3 && p.antes.v.pj >= 3 && p.cuotas.every(Boolean) && p.ou.every(Boolean));
console.log('usables', usables.length);

// ---------- goles ----------
const pois = l => { const d = [Math.exp(-l)]; for (let k = 1; k <= 10; k++) d.push(d[k - 1] * l / k); return d; };
function matriz(gl, gv, rho) {
  const L = pois(gl), V = pois(gv), m = [];
  let s = 0;
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
    let p = L[i] * V[j];
    // Dixon-Coles: corrige los marcadores bajos (hay más 0-0 y 1-1 que con goles independientes)
    if (i === 0 && j === 0) p *= 1 - gl * gv * rho; else if (i === 0 && j === 1) p *= 1 + gl * rho;
    else if (i === 1 && j === 0) p *= 1 + gv * rho; else if (i === 1 && j === 1) p *= 1 - rho;
    m.push([i, j, p]); s += p;
  }
  return m.map(([i, j, p]) => [i, j, p / s]);
}
const prob = (m, f) => m.reduce((a, [i, j, p]) => (f(i, j) ? a + p : a), 0);
const MERCADOS = {
  local: (i, j) => i > j, empate: (i, j) => i === j, visita: (i, j) => j > i,
  o15: (i, j) => i + j > 1, o25: (i, j) => i + j > 2, o35: (i, j) => i + j > 3, ambos: (i, j) => i > 0 && j > 0,
};

for (const p of usables) {
  const inv = p.cuotas.map(c => 1 / c), s = inv.reduce((a, b) => a + b, 0), so = 1 / p.ou[0] + 1 / p.ou[1];
  p.mercado = { Local: { prob: inv[0] / s }, Empate: { prob: inv[1] / s }, Visita: { prob: inv[2] / s }, 'Más de 2.5 goles': { prob: 1 / p.ou[0] / so } };
}

function evaluar({ prior, localia, peso, rho }, muestra) {
  const acum = {}, pares = [];
  for (const p of muestra) {
    // el modelo de la app usa sus constantes; aquí se rehace con las que se están probando
    const { l, v, media: m } = p.antes;
    const fuerza = (g, pj) => (g + prior * m) / (pj + prior) / m;
    const modelo = { local: m * fuerza(l.gf, l.pj) * fuerza(v.gc, v.pj) * localia, visita: m * fuerza(v.gf, v.pj) * fuerza(l.gc, l.pj) / localia };
    p.casas ??= ajustarAMercado(p.mercado, modelo);
    const gl = p.casas.local ** peso * modelo.local ** (1 - peso), gv = p.casas.visita ** peso * modelo.visita ** (1 - peso);
    const mx = matriz(gl, gv, rho);
    for (const [k, f] of Object.entries(MERCADOS)) {
      const x = prob(mx, f), y = f(p.gl, p.gv);
      (acum[k] ??= []).push(logLoss(x, y));
      pares.push([x, y]);
    }
  }
  const por = Object.fromEntries(Object.entries(acum).map(([k, v]) => [k, media(v)]));
  return { total: media(Object.values(por)), por, pares };
}

const muestra = usables.filter((_, i) => i % 2 === 0), prueba = usables.filter((_, i) => i % 2 === 1);
let mejor = { prior: 5, localia: 1.12, peso: 0.7, rho: 0 };
let base = evaluar(mejor, muestra).total;
console.log('actual', base.toFixed(5));
for (let vuelta = 0; vuelta < 2; vuelta++) {
  for (const [k, valores] of Object.entries({ rho: [-0.15, -0.1, -0.07, -0.04, 0, 0.04], peso: [0.6, 0.7, 0.8, 0.85, 0.9, 0.95, 1], localia: [1.06, 1.09, 1.12, 1.15, 1.18], prior: [3, 5, 8, 12, 18] })) {
    for (const x of valores) {
      const c = { ...mejor, [k]: x }, r = evaluar(c, muestra).total;
      if (r < base - 1e-6) { base = r; mejor = c; }
    }
  }
}
console.log('goles mejor', mejor);
const antes = evaluar({ prior: 5, localia: 1.12, peso: 0.7, rho: 0 }, prueba), despues = evaluar(mejor, prueba);
console.log('PRUEBA (partidos no usados para ajustar) antes', antes.total.toFixed(5), 'después', despues.total.toFixed(5));
console.log(despues.por);
console.log('fiabilidad antes', fiabilidad(antes.pares));
console.log('fiabilidad después', fiabilidad(despues.pares));
console.log('solo estadística', evaluar({ ...mejor, peso: 0 }, prueba).total.toFixed(5), 'solo casas', evaluar({ ...mejor, peso: 1 }, prueba).total.toFixed(5));
const t1 = usables.filter(p => p.g1l != null);
console.log('fracción 1T', t1.reduce((a, p) => a + p.g1l + p.g1v, 0) / t1.reduce((a, p) => a + p.gl + p.gv, 0));
console.log('goles local/visita', media(usables.map(p => p.gl)), media(usables.map(p => p.gv)));

// ---------- corners, tarjetas y tiros ----------
const LINEAS = { corners: [8.5, 9.5, 10.5], tarjetas: [3.5, 4.5, 5.5], tirosPuerta: [7.5, 8.5, 9.5], tiros: [22.5, 24.5, 26.5] };
for (const cat of Object.keys(LINEAS)) {
  const datos = partidos.filter(p => p[cat][0] != null && p.antes.ul.length >= 4 && p.antes.uv.length >= 4);
  const tipico = media(datos.map(p => (p[cat][0] + p[cat][1]) / 2));
  const ajuste = [media(datos.map(p => p[cat][0])), media(datos.map(p => p[cat][1]))];
  const evaluarC = ({ k, prior, n, casa }, mitad) => {
    const ll = [], pares = [];
    for (let i = mitad; i < datos.length; i += 2) {
      const p = datos[i];
      const eq = u => {
        const x = u.slice(0, n), c = x.length;
        const s = lado => (x.reduce((a, f) => a + f[lado][cat], 0) + tipico * prior) / (c + prior);
        return { favor: s('favor'), contra: s('contra') };
      };
      const l = eq(p.antes.ul), v = eq(p.antes.uv);
      const el = (l.favor + v.contra) / 2 * (1 + casa), ev = (v.favor + l.contra) / 2 * (1 - casa);
      const dist = distNB(el + ev, k);
      for (const linea of LINEAS[cat]) {
        const x = dist.reduce((a, q, g) => (g > linea ? a + q : a), 0), y = p[cat][0] + p[cat][1] > linea;
        ll.push(logLoss(x, y)); pares.push([x, y]);
      }
    }
    return { ll: media(ll), pares };
  };
  const actual = { k: { corners: 1.35, tarjetas: 1.3, tirosPuerta: 1.3, tiros: 1.5 }[cat], prior: 6, n: 5, casa: 0 };
  let m = { ...actual }, b = evaluarC(m, 0).ll;
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    for (const [key, vals] of Object.entries({ prior: [3, 6, 10, 15, 25], n: [5], k: [1.02, 1.1, 1.2, 1.3, 1.45, 1.6, 1.9], casa: [0, 0.04, 0.08, 0.12] })) {
      for (const x of vals) { const c = { ...m, [key]: x }, r = evaluarC(c, 0).ll; if (r < b - 1e-6) { b = r; m = c; } }
    }
  }
  const a = evaluarC(actual, 1), d = evaluarC(m, 1);
  console.log(cat, 'típico', tipico.toFixed(2), 'local/visita', ajuste.map(x => x.toFixed(2)).join('/'), 'mejor', m, 'PRUEBA', a.ll.toFixed(5), '->', d.ll.toFixed(5));
  console.log('  antes', fiabilidad(a.pares).join(' | '));
  console.log('  después', fiabilidad(d.pares).join(' | '));
}
