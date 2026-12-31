// Calibración de tenis (ATP): Elo, puntos de ranking y superficie contra resultados de TennisMyLife.
import { calcularElo } from '../lib/deportes/tenis.js';
import { bajar, csv, logLoss, media, fiabilidad } from './comun.js';

const partidos = [];
const ANIOS = process.env.CORTO ? [2025, 2026] : [2023, 2024, 2025, 2026];
const EVAL = process.env.CORTO ? '20260101' : '20250101'; // CORTO imita los 13 meses que baja la app
for (const anio of ANIOS) {
  for (const f of csv(await bajar(`https://stats.tennismylife.org/data/${anio}.csv`, `tml_${anio}.csv`))) {
    if (!f.winner_name || /W\/O|RET|DEF/i.test(f.score)) continue;
    partidos.push({ fecha: f.tourney_date, sup: f.surface, mayor: f.tourney_level === 'G' || f.tourney_level === 'M', w: f.winner_name, l: f.loser_name, pw: Number(f.winner_rank_points) || 0, pl: Number(f.loser_rank_points) || 0, sets: Number(f.best_of), ronda: Number(f.match_num), score: f.score });
  }
}
partidos.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.ronda - b.ronda);
console.log('partidos', partidos.length);

const elo = new Map(), sup = new Map(), historia = [];
const de = n => { if (!elo.has(n)) elo.set(n, { r: 1500, n: 0, s: {} }); return elo.get(n); };
function eloDe({ base, exp, mayor, supPeso }) {
  elo.clear();
  const casos = [];
  for (const p of partidos) {
    const x = de(p.w), y = de(p.l);
    const sx = (x.s[p.sup] ??= { r: 1500, n: 0, g: 0 }), sy = (y.s[p.sup] ??= { r: 1500, n: 0, g: 0 });
    // el orden de A y B se alterna para no saber de antemano quién ganó
    const gira = casos.length % 2 === 1;
    const [A, B, SA, SB, pa, pb] = gira ? [y, x, sy, sx, p.pl, p.pw] : [x, y, sx, sy, p.pw, p.pl];
    casos.push({ y: !gira, fecha: p.fecha, eloA: A.r, eloB: B.r, nA: A.n, nB: B.n, sA: SA.r, sB: SB.r, snA: SA.n, snB: SB.n, gA: SA.g, gB: SB.g, pa, pb, sets: p.sets });
    const k = n => (p.mayor ? mayor : 1) * (base / (n + 5) ** exp);
    const e = 1 / (1 + 10 ** ((y.r - x.r) / 400));
    x.r += k(x.n) * (1 - e); y.r -= k(y.n) * (1 - e); x.n++; y.n++;
    const es = 1 / (1 + 10 ** ((sy.r - sx.r) / 400));
    sx.r += k(sx.n) * supPeso * (1 - es); sy.r -= k(sy.n) * supPeso * (1 - es); sx.n++; sy.n++; sx.g++;
  }
  return casos.filter(c => c.fecha >= EVAL && c.nA >= 5 && c.nB >= 5);
}
const logit = p => Math.log(p / (1 - p)), logistica = x => 1 / (1 + Math.exp(-x)), acotar = (x, a, b) => Math.min(b, Math.max(a, x));
function prob(c, w) {
  const partes = [[1 / (1 + 10 ** ((c.eloB - c.eloA) / 400)), w.elo]];
  if (c.pa > 0 || c.pb > 0) { const [a, b] = [c.pa || 250, c.pb || 250].map(x => x ** w.pot); partes.push([a / (a + b), w.puntos]); }
  if (c.snA >= 8 && c.snB >= 8) partes.push([1 / (1 + 10 ** ((c.sB - c.sA) / 400)), w.sup]);
  const peso = partes.reduce((s, [, x]) => s + x, 0);
  return acotar(logistica(w.escala * partes.reduce((s, [p, x]) => s + x * logit(acotar(p, 0.02, 0.98)), 0) / peso), 0.03, 0.97);
}
const medir = (casos, w, mitad) => { const xs = casos.filter((_, i) => i % 2 === mitad); return { ll: media(xs.map(c => logLoss(prob(c, w), c.y))), pares: xs.map(c => [prob(c, w), c.y]) }; };

let mejorElo = { base: 240, exp: 0.4, mayor: 1.15, supPeso: 1 }, w = { elo: 0.5, puntos: 0.35, sup: 0.15, pot: 0.85, escala: 1 };
const actual = { ...w };
let casos = eloDe(mejorElo), b = medir(casos, w, 0).ll;
for (let v = 0; v < 3; v++) {
  for (const [k, vals] of Object.entries({ base: [150, 200, 240, 300, 380], exp: [0.3, 0.4, 0.5], mayor: [1, 1.15, 1.3] })) {
    for (const x of vals) { const c = { ...mejorElo, [k]: x }, cs = eloDe(c), r = medir(cs, w, 0).ll; if (r < b - 1e-5) { b = r; mejorElo = c; casos = cs; } }
  }
  casos = eloDe(mejorElo);
  for (const [k, vals] of Object.entries({ elo: [0.2, 0.35, 0.5, 0.65], puntos: [0.15, 0.25, 0.35, 0.5, 0.65], sup: [0, 0.15, 0.3, 0.45], pot: [0.6, 0.75, 0.85, 1], escala: [0.85, 1, 1.1, 1.25] })) {
    for (const x of vals) { const c = { ...w, [k]: x }, r = medir(casos, c, 0).ll; if (r < b - 1e-5) { b = r; w = c; } }
  }
}
const antes = medir(eloDe({ base: 240, exp: 0.4, mayor: 1.15, supPeso: 1 }), actual, 1), despues = medir(eloDe(mejorElo), w, 1);
console.log('mejor', mejorElo, w, '\nPRUEBA antes', antes.ll.toFixed(5), 'después', despues.ll.toFixed(5));
console.log('antes', fiabilidad(antes.pares).join(' | '));
console.log('después', fiabilidad(despues.pares).join(' | '));
