// ¿Historial directo, racha, cansancio, inactividad o edad mejoran el modelo de tenis (ATP)?
// Se parte de la probabilidad que ya da la app y se mide cuánto suma cada factor en partidos recientes.
// Uso: node calibracion/tenis-factores.js
import { calcularElo, probPartido } from '../lib/deportes/tenis.js';
import { bajar, csv, probarFactores, regresion, logit } from './comun.js';

const partidos = [];
for (let anio = 2014; anio <= 2026; anio++) {
  for (const f of csv(await bajar(`https://stats.tennismylife.org/data/${anio}.csv`, `tml_${anio}.csv`))) {
    if (!f.winner_name || /W\/O|DEF/i.test(f.score)) continue;
    partidos.push({ torneo: f.tourney_id, fecha: f.tourney_date, orden: Number(f.match_num), sup: f.surface, mayor: f.tourney_level === 'G' || f.tourney_level === 'M', indoor: f.indoor,
      minutos: Number(f.minutes) || 100, mejor: Number(f.best_of),
      j: [['winner', f], ['loser', f]].map(([x]) => ({ id: f[`${x}_name`], pts: Number(f[`${x}_rank_points`]) || 0, rank: Number(f[`${x}_rank`]) || 0, edad: Number(f[`${x}_age`]) || 0, alto: Number(f[`${x}_ht`]) || 0, mano: f[`${x}_hand`] })) });
  }
}
// dentro de un torneo, match_num crece con las rondas
partidos.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.torneo.localeCompare(b.torneo) || a.orden - b.orden);
console.log('partidos', partidos.length);
const dia = s => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6)) / 864e5;

const hist = new Map(), cruces = new Map(), casos = [];
const de = id => { if (!hist.has(id)) hist.set(id, []); return hist.get(id); };
// el Elo se calcula igual que la app: con los 13 meses anteriores (se renueva cada mes)
let elo = null, mes = '', inicio = 0;
for (let i = 0; i < partidos.length; i++) {
  const p = partidos[i];
  if (p.fecha >= '20160101' && p.fecha.slice(0, 6) !== mes) {
    mes = p.fecha.slice(0, 6);
    while (dia(partidos[inicio].fecha) < dia(p.fecha) - 395) inicio++;
    const previos = partidos.slice(inicio, i).map(x => ({ superficie: x.sup, mayor: x.mayor, jugadores: [{ id: x.j[0].id, gano: true }, { id: x.j[1].id, gano: false }] }));
    elo = calcularElo(previos, x => x.superficie);
  }
  const gira = i % 2 === 1;
  const [a, b] = gira ? [p.j[1], p.j[0]] : p.j;
  // solo lo que la app alcanza a ver: los últimos 13 meses
  const visto = u => u.filter(y => dia(y.fecha) >= dia(p.fecha) - 395);
  const ha = visto(de(a.id)), hb = visto(de(b.id));
  const hoy = dia(p.fecha) + Math.min(p.orden, 300) / 1000;
  if (elo && ha.length >= 5 && hb.length >= 5) {
    const clave = [a.id, b.id].sort().join('|');
    const h = visto(cruces.get(clave) ?? []);
    const neto = xs => xs.reduce((s, x) => s + (x.gano === a.id ? 1 : -1), 0) / (xs.length + 2);
    const ult = (u, n) => u.slice(0, n);
    const forma = u => { const x = ult(u, 10); return x.filter(y => y.gano).length / x.length - 0.5; };
    const formaSup = u => { const x = u.filter(y => y.sup === p.sup).slice(0, 12); return (x.filter(y => y.gano).length + 1) / (x.length + 2) - 0.5; };
    const reciente = (u, dias) => u.filter(y => dia(y.fecha) >= dia(p.fecha) - dias);
    const paron = u => Math.log(1 + Math.max(0, dia(p.fecha) - dia(u[0].fecha)) / 30);
    const tendencia = (j, u) => (j.pts && u[9]?.pts ? Math.log((j.pts + 50) / (u[9].pts + 50)) : 0);
    const edad = j => (j.edad ? Math.abs(j.edad - 26) / 5 : 0);
    const f = {
      h2h: neto(h.slice(0, 8)),
      h2hSup: neto(h.filter(x => x.sup === p.sup).slice(0, 6)),
      h2hUlt: h.length ? (h[0].gano === a.id ? 0.5 : -0.5) : 0,
      forma10: forma(ha) - forma(hb),
      formaSup: formaSup(ha) - formaSup(hb),
      cansancio: (reciente(ha, 7).reduce((s, x) => s + x.minutos, 0) - reciente(hb, 7).reduce((s, x) => s + x.minutos, 0)) / 300,
      actividad: (reciente(ha, 60).length - reciente(hb, 60).length) / 10,
      paron: paron(ha) - paron(hb),
      edad: edad(a) - edad(b),
      joven: a.edad && b.edad ? (a.edad - b.edad) / 5 : 0,
      alto: a.alto && b.alto ? (a.alto - b.alto) / 10 : 0,
      zurdo: (a.mano === 'L') - (b.mano === 'L'),
      tendencia: tendencia(a, ha) - tendencia(b, hb),
      mejor5: p.mejor === 5 ? 1 : 0,
    };
    const ea = elo.get(a.id), eb = elo.get(b.id);
    const base = probPartido({ eloA: ea, eloB: eb, puntosA: a.pts, puntosB: b.pts, supA: ea?.s[p.sup], supB: eb?.s[p.sup] });
    f.favorito5 = f.mejor5 * Math.log(base / (1 - base));
    casos.push({ base, si: !gira, f });
  }
  const A = de(a.id), B = de(b.id);
  A.unshift({ gano: !gira ? true : false, sup: p.sup, fecha: p.fecha, minutos: p.minutos, pts: a.pts });
  B.unshift({ gano: gira ? true : false, sup: p.sup, fecha: p.fecha, minutos: p.minutos, pts: b.pts });
  A.length = Math.min(A.length, 90); B.length = Math.min(B.length, 90);
  const clave = [a.id, b.id].sort().join('|');
  cruces.set(clave, [{ gano: p.j[0].id, sup: p.sup, fecha: p.fecha }, ...(cruces.get(clave) ?? [])].slice(0, 12));
}
const SOLOS = ['h2h', 'h2hSup', 'h2hUlt', 'forma10', 'formaSup', 'cansancio', 'actividad', 'paron', 'edad', 'joven', 'alto', 'zurdo', 'tendencia', 'favorito5'];
const COMBOS = [['forma10'], ['h2h'], ['forma10', 'formaSup'], ['forma10', 'formaSup', 'actividad'], ['forma10', 'formaSup', 'actividad', 'h2h'], ['forma10', 'formaSup', 'actividad', 'h2h', 'favorito5'], ['forma10', 'formaSup', 'actividad', 'h2h', 'favorito5', 'paron']];
probarFactores(casos, COMBOS, '\nTenis ATP (13 meses de historia)');
const usar = ['formaSup', 'actividad', 'h2h', 'favorito5', 'paron'];
const w = regresion(casos.map(c => [logit(c.base), ...usar.map(k => c.f[k])]), casos.map(c => +c.si));
console.log('pesos finales (todos los partidos, sin constante):', ['modelo', ...usar].map((k, i) => k + '=' + w[i].toFixed(3)).join(' '));
