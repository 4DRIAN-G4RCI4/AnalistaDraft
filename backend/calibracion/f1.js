// Calibración F1: se predice cada carrera solo con las anteriores (y la parrilla) y se compara.
import { bajar, logLoss, media, fiabilidad } from './comun.js';

const carreras = [];
for (const anio of [2023, 2024, 2025, 2026]) {
  const j = JSON.parse(await bajar(`https://site.web.api.espn.com/apis/site/v2/sports/racing/f1/scoreboard?dates=${anio}&limit=100`, `f1_${anio}.json`));
  for (const e of j.events ?? []) {
    const orden = tipo => {
      const c = e.competitions?.find(x => x.type?.abbreviation === tipo);
      return new Map((c?.status?.type?.state === 'post' ? c.competitors ?? [] : []).filter(p => p.order > 0).map(p => [p.id, p.order]));
    };
    const r = orden('Race');
    if (r.size > 10) carreras.push({ fecha: e.date, r, q: orden('Qual') });
  }
}
carreras.sort((a, b) => a.fecha.localeCompare(b.fecha));
console.log('carreras', carreras.length);

function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function evaluar({ tau, vida, parrilla, dnf }, mitad) {
  const ll = [], pares = [];
  let aciertos = 0, n = 0;
  for (let k = 6; k < carreras.length; k++) {
    if (k % 2 !== mitad) continue;
    const prev = carreras.slice(Math.max(0, k - 22), k).reverse(), c = carreras[k];
    const activos = new Set(prev.slice(0, 5).flatMap(x => [...x.r.keys()]));
    const ids = [...c.r.keys()].filter(id => activos.has(id));
    const fuerza = ids.map(id => {
      let s = 0, p = 0;
      prev.forEach((x, i) => { const pos = x.r.get(id); if (pos) { const w = 0.5 ** (i / vida); s += pos * w; p += w; } });
      let m = (s + 11 * 0.5) / (p + 0.5);
      if (c.q.has(id)) m = (1 - parrilla) * m + parrilla * c.q.get(id);
      return -m / tau;
    });
    const rnd = azar(k), cont = ids.map(() => [0, 0, 0]), V = 3000;
    for (let v = 0; v < V; v++) {
      const nota = fuerza.map(f => { const u = Math.max(rnd(), 1e-12); return rnd() < dnf ? -100 - u : f - Math.log(-Math.log(u)); });
      [...nota.keys()].sort((a, b) => nota[b] - nota[a]).forEach((i, pos) => { if (pos === 0) cont[i][0]++; if (pos < 3) cont[i][1]++; if (pos < 10) cont[i][2]++; });
    }
    ids.forEach((id, i) => [1, 3, 10].forEach((tope, m) => {
      const p = (cont[i][m] + 0.5) / (V + 1), y = c.r.get(id) <= tope;
      ll.push(logLoss(p, y)); pares.push([p, y]);
    }));
    const fav = ids[cont.map(x => x[0]).indexOf(Math.max(...cont.map(x => x[0])))];
    n++; if (c.r.get(fav) === 1) aciertos++;
  }
  return { ll: media(ll), pares, favorito: `${aciertos}/${n}` };
}
const actual = { tau: 2.8, vida: 8, parrilla: 0.45, dnf: 0.1 };
let m = { ...actual }, b = evaluar(m, 0).ll;
for (let v = 0; v < 2; v++) {
  for (const [k, vals] of Object.entries({ tau: [1.6, 2, 2.4, 2.8, 3.4, 4], parrilla: [0.3, 0.45, 0.6, 0.75, 0.9], vida: [3, 5, 8, 12], dnf: [0.03, 0.07, 0.1, 0.14] })) {
    for (const x of vals) { const c = { ...m, [k]: x }, r = evaluar(c, 0).ll; if (r < b - 1e-5) { b = r; m = c; } }
  }
}
const a = evaluar(actual, 1), d = evaluar(m, 1);
console.log('mejor', m, '\nPRUEBA antes', a.ll.toFixed(5), a.favorito, 'después', d.ll.toFixed(5), d.favorito);
console.log('antes', fiabilidad(a.pares, [0, 0.1, 0.25, 0.4, 0.6, 0.8, 1.01]).join(' | '));
console.log('después', fiabilidad(d.pares, [0, 0.1, 0.25, 0.4, 0.6, 0.8, 1.01]).join(' | '));
