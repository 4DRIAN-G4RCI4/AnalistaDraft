// ¿Los factores ajustados con ATP sirven también en WTA? Resultados de ESPN desde 2023.
// Uso: node calibracion/tenis-wta.js
import { compactarScoreboard, calcularElo, probPartido, superficie, ajustarTenis } from '../lib/deportes/tenis.js';
import { bajar, logLoss, media, fiabilidad, probarFactores, regresion, logit } from './comun.js';

const vistos = new Set(), partidos = [];
for (let y = 2023; y <= 2026; y++) for (let m = 1; m <= 12; m++) {
  const ym = `${y}${String(m).padStart(2, '0')}`, fin = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const j = JSON.parse(await bajar(`https://site.web.api.espn.com/apis/site/v2/sports/tennis/wta/scoreboard?dates=${ym}01-${ym}${fin}`, `wta_${ym}.json`));
  for (const p of compactarScoreboard(j).partidos) if (p.slug === 'womens-singles' && p.estado === 'post' && !vistos.has(p.id) && p.jugadores.some(x => x.gano)) { vistos.add(p.id); partidos.push(p); }
}
partidos.sort((a, b) => a.fecha.localeCompare(b.fecha));
console.log('partidos WTA', partidos.length);
const casos = [], sup = p => superficie(p.torneo, p.fecha);
let elo = null, mes = '';
for (let i = 0; i < partidos.length; i++) {
  const p = partidos[i];
  if (p.fecha < '2024') continue;
  const desde = new Date(new Date(p.fecha) - 395 * 864e5).toISOString();
  if (p.fecha.slice(0, 7) !== mes) { mes = p.fecha.slice(0, 7); elo = calcularElo(partidos.slice(0, i).filter(x => x.fecha >= desde), sup); }
  const [a, b] = i % 2 ? [p.jugadores[1], p.jugadores[0]] : p.jugadores;
  const ea = elo.get(a.id), eb = elo.get(b.id);
  if (!ea || !eb || ea.n < 5 || eb.n < 5) continue;
  const s = sup(p);
  // sin puntos de ranking históricos en ESPN: la base es Elo y Elo de superficie
  const base = probPartido({ eloA: ea, eloB: eb, puntosA: null, puntosB: null, supA: ea.s[s], supB: eb.s[s] });
  const r = ajustarTenis(base, partidos.slice(Math.max(0, i - 3500), i), a.id, b.id, { fecha: p.fecha, superficie: s, superficieDe: sup, sets: 3 });
  if (r.x) casos.push({ base, nuevo: r.prob, si: a.gano, f: r.x });
}
for (const [n, xs] of [['todos', casos], ['2026', casos.slice(Math.floor(casos.length * 0.66))]]) {
  const d = xs.map(c => logLoss(c.base, c.si) - logLoss(c.nuevo, c.si)), m = media(d), ee = Math.sqrt(media(d.map(x => (x - m) ** 2)) / d.length);
  console.log(n, 'n', xs.length, 'antes', media(xs.map(c => logLoss(c.base, c.si))).toFixed(5), 'después', media(xs.map(c => logLoss(c.nuevo, c.si))).toFixed(5), 't', (m / ee).toFixed(1));
}
console.log('fiabilidad', fiabilidad(casos.map(c => [c.nuevo, c.si])).join(' | '));
probarFactores(casos, [['formaSup'], ['actividad'], ['h2h'], ['paron'], ['formaSup', 'actividad', 'h2h', 'paron']], '\nWTA con pesos propios', 0.66);
const cols = ['actividad']; // lo único que mejoró en WTA
const w = regresion(casos.map(c => [logit(c.base), ...cols.map(k => c.f[k])]), casos.map(c => +c.si));
console.log('pesos finales WTA:', ['modelo', ...cols].map((k, i) => k + '=' + w[i].toFixed(3)).join(' '));
