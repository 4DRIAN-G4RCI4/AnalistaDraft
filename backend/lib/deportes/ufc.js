// UFC: cartelera y momios DraftKings de ESPN; estadísticas de cada peleador (golpeo, derribos, récord).
// Manda el mercado (casas y Kalshi) con un pequeño ajuste por edad, medido en 1,800 peleas
// (calibracion/ufc.js): el más joven gana algo más de lo que paga la casa. La estadística solo se usa
// cuando no hay momios; no se pudo validar porque ESPN da la de hoy, que ya incluye la pelea.
import { memo } from '../datos.js';
import { espn, core } from './fuentes.js';
import { armarResumen, parlayLista } from './resumen.js';
import { probMercado } from './mercado.js';
import { acotar, probCasa, dec, redondear } from './mate.js';

const RUTA = '/site/v2/sports/mma/ufc';
const foto = id => `https://a.espncdn.com/i/headshots/mma/players/full/${id}.png`;
const fechaESPN = f => new Date(f).toISOString().slice(0, 10).replaceAll('-', '');

const compactarCartelera = j => ({
  calendario: (j.leagues?.[0]?.calendar ?? []).map(c => ({ fecha: c.startDate, nombre: c.label })),
  eventos: (j.events ?? []).map(ev => ({
    id: ev.id, nombre: ev.name, fecha: ev.date,
    peleas: (ev.competitions ?? []).map(c => ({
      id: c.id, fecha: c.date ?? ev.date, estado: c.status?.type?.state ?? 'pre', detalle: c.status?.type?.shortDetail ?? '',
      peso: c.type?.abbreviation ?? c.type?.text ?? '', asaltos: c.format?.regulation?.periods ?? 3,
      sede: ev.competitions?.[0]?.venue?.fullName ?? c.venue?.fullName ?? null,
      lados: (c.competitors ?? []).map(x => ({
        id: x.id, nombre: x.athlete?.displayName ?? '', bandera: x.athlete?.flag?.href ?? null,
        record: x.records?.[0]?.summary ?? '', gano: Boolean(x.winner),
      })),
    })).filter(p => p.lados.length === 2 && p.lados.every(l => l.nombre)),
  })),
});

const cartelera = (fecha, ttl = 30 * 60e3) => espn(`${RUTA}/scoreboard${fecha ? `?dates=${fecha}` : ''}`, ttl, compactarCartelera);

const momiosPelea = (evento, pelea) => core(`/mma/leagues/ufc/events/${evento}/competitions/${pelea}/odds`, 30 * 60e3, j => {
  const o = (j.items ?? []).find(x => x.homeAthleteOdds?.moneyLine && x.awayAthleteOdds?.moneyLine);
  if (!o) return { casa: null, porId: {} };
  const porId = {};
  for (const l of [o.homeAthleteOdds, o.awayAthleteOdds]) {
    const id = l.athlete?.$ref?.match(/athletes\/(\d+)/)?.[1];
    if (id) porId[id] = dec(String(l.moneyLine > 0 ? `+${l.moneyLine}` : l.moneyLine));
  }
  return { casa: o.provider?.name ?? 'Casa', porId };
}).catch(() => ({ casa: null, porId: {} }));

const perfil = id => memo(`ufc-perfil:${id}`, 12 * 3600e3, async () => {
  const [a, r, s] = await Promise.all([
    core(`/mma/athletes/${id}`, 24 * 3600e3, j => ({ edad: j.age ?? null, alcance: j.reach ?? null, altura: j.displayHeight ?? '', peso: j.displayWeight ?? '', guardia: j.stance?.text ?? '', pais: j.citizenship ?? '' })).catch(() => ({})),
    core(`/mma/athletes/${id}/records`, 12 * 3600e3, j => Object.fromEntries((j.items?.[0]?.stats ?? []).map(x => [x.name, x.value]))).catch(() => ({})),
    core(`/mma/athletes/${id}/statistics`, 12 * 3600e3, j => Object.fromEntries((j.splits?.categories ?? []).flatMap(c => c.stats).map(x => [x.name, x.value]))).catch(() => ({})),
  ]);
  return { ...a, record: r, stats: s };
});

const dif = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0 ? a - b : 0);

// Probabilidad de que gane A solo con estadística (récord, golpeo, derribos, alcance y edad).
export function probEstadistica(a, b) {
  const pct = r => ((r.wins ?? 0) + 2) / ((r.wins ?? 0) + (r.losses ?? 0) + 4);
  const sa = a.stats ?? {}, sb = b.stats ?? {};
  const x = 2.2 * (pct(a.record ?? {}) - pct(b.record ?? {}))
    + 0.15 * dif(sa.strikeLPM, sb.strikeLPM) + 0.012 * dif(sa.strikeAccuracy, sb.strikeAccuracy)
    + 0.12 * dif(sa.takedownAvg, sb.takedownAvg) + 0.15 * dif(sa.submissionAvg, sb.submissionAvg)
    + 0.025 * dif(a.alcance, b.alcance) - 0.05 * dif(a.edad, b.edad);
  return acotar(1 / (1 + Math.exp(-x)), 0.15, 0.85);
}

// Probabilidad del mercado corregida por la diferencia de edad.
export function ajustarPorEdad(casa, edadA, edadB) {
  const p = acotar(casa, 0.02, 0.98);
  const d = edadA && edadB ? (edadA - edadB) / 5 : 0;
  return 1 / (1 + Math.exp(-(Math.log(p / (1 - p)) - 0.129 * d)));
}

// Cómo puede terminar: decisión, nocaut o sumisión, según cómo ha ganado y perdido cada uno.
export function metodos(a, b, pA, asaltos) {
  const tasa = (num, den, base) => ((num ?? 0) + base * 6) / ((den ?? 0) + 6);
  const ra = a.record ?? {}, rb = b.record ?? {};
  // en UFC los nocauts pesan más y las sumisiones menos que en el récord completo de cada peleador
  const ko = (g, p) => (tasa(g.tkos, g.wins, 0.33) + tasa(p.tkoLosses, p.losses, 0.33)) / 2;
  const sub = (g, p) => (tasa(g.submissions, g.wins, 0.2) + tasa(p.submissionLosses, p.losses, 0.2)) / 2;
  // los récords incluyen peleas regionales, con más finalizaciones que en UFC: se acercan a la media (~50%)
  const finalizaA = acotar(ko(ra, rb) + sub(ra, rb), 0.05, 0.9), finalizaB = acotar(ko(rb, ra) + sub(rb, ra), 0.05, 0.9);
  let decision = 0.5 * 0.5 + 0.5 * (1 - (pA * finalizaA + (1 - pA) * finalizaB));
  if (asaltos === 5) decision *= 0.84;
  const lado = (p, g, q) => {
    // al repartir, los nocauts pesan más que las sumisiones frente al récord completo de cada peleador
    const k = 1.33 * ko(g, q), s = sub(g, q), fin = p * (1 - decision);
    return { decision: p * decision, ko: fin * k / (k + s), sumision: fin * s / (k + s) };
  };
  const reparto = asaltos === 5 ? [0.36, 0.26, 0.17, 0.12, 0.09] : [0.57, 0.27, 0.16];
  return { decision, a: lado(pA, ra, rb), b: lado(1 - pA, rb, ra), porAsalto: reparto.map(f => f * (1 - decision)) };
}

function mercadosPelea(A, B, pA, met, momios) {
  const out = [];
  const add = (grupo, mercado, prob, cuota = null) => out.push({ grupo, mercado, prob: acotar(prob, 0.001, 0.999), cuota });
  add('Ganador', `Gana ${A.nombre}`, pA, momios.a);
  add('Ganador', `Gana ${B.nombre}`, 1 - pA, momios.b);
  add('¿Llega a las tarjetas?', 'La pelea llega a decisión', met.decision);
  add('¿Llega a las tarjetas?', 'La pelea no llega a decisión', 1 - met.decision);
  for (let i = 1; i < met.porAsalto.length; i++) {
    // la línea "1.5 asaltos" se cumple a la mitad del 2º
    const antes = met.porAsalto.slice(0, i).reduce((s, p) => s + p, 0) + met.porAsalto[i] / 2;
    add('Total de asaltos', `Más de ${i}.5 asaltos`, 1 - antes);
    add('Total de asaltos', `Menos de ${i}.5 asaltos`, antes);
  }
  for (const [n, l] of [[A.nombre, met.a], [B.nombre, met.b]]) {
    add('Método de victoria', `${n} por decisión`, l.decision);
    add('Método de victoria', `${n} por nocaut (KO/TKO)`, l.ko);
    add('Método de victoria', `${n} por sumisión`, l.sumision);
    add('Doble oportunidad', `${n} por KO o sumisión`, l.ko + l.sumision);
  }
  met.porAsalto.forEach((p, i) => add('Asalto en que termina', `Termina en el asalto ${i + 1}`, p));
  return out;
}

export async function analizarPelea(evento, pelea) {
  const [a, b] = pelea.lados;
  const [odds, pa, pb] = await Promise.all([momiosPelea(evento.id, pelea.id), perfil(a.id), perfil(b.id)]);
  const momios = { a: odds.porId[a.id] ?? null, b: odds.porId[b.id] ?? null };
  const dk = momios.a && momios.b ? probCasa(momios.a, momios.b) : null;
  const kalshi = pelea.estado === 'pre' ? await probMercado('ufc', a.nombre, b.nombre, pelea.fecha).catch(() => null) : null;
  const casas = dk != null && kalshi != null ? (dk + kalshi) / 2 : dk ?? kalshi;
  const propia = probEstadistica(pa, pb);
  const pA = casas == null ? propia : ajustarPorEdad(casas, pa.edad, pb.edad);
  const met = metodos(pa, pb, pA, pelea.asaltos);
  const lista = mercadosPelea(a, b, pA, met, momios);
  const lado = (l, p) => ({ ...l, foto: foto(l.id), perfil: p });
  const titulo = `${a.nombre} vs ${b.nombre}`;
  const partido = {
    id: pelea.id, deporte: 'ufc', titulo, fecha: pelea.fecha, estado: pelea.estado, detalle: pelea.detalle,
    torneo: evento.nombre, ronda: `${pelea.peso} · ${pelea.asaltos} asaltos`, estadio: pelea.sede,
    local: lado(a, pa), visita: lado(b, pb),
    ganador: { local: pA, visita: 1 - pA },
    momios: dk == null ? null : { casa: odds.casa, local: momios.a, visita: momios.b },
    fuentes: { casas, propia, kalshi },
  };
  const fav = pA >= 0.5 ? a : b;
  const fuertes = [a, b].map((l, i) => {
    const s = [pa, pb][i].stats ?? {};
    return `${l.nombre}: récord ${l.record || 's/d'}${s.strikeLPM != null ? `, ${s.strikeLPM.toFixed(1)} golpes significativos por minuto y ${(s.takedownAvg ?? 0).toFixed(1)} derribos por 15 min` : ''}.`;
  });
  const alertas = [];
  if (casas == null) alertas.push('Todavía no hay momios de casa: las probabilidades salen solo de la estadística.');
  if (!pa.stats?.strikeLPM || !pb.stats?.strikeLPM) alertas.push('Alguno de los dos casi no tiene estadísticas en UFC: tómalo con pinzas.');
  alertas.push('El método de victoria y los asaltos son estimaciones sin momio publicado.');
  partido.resumen = armarResumen(partido, lista, {
    fuertes, alertas, hayMomios: casas != null,
    razonDe: x => (x.grupo === 'Ganador' ? `Favorito: ${fav.nombre} (${Math.round(Math.max(pA, 1 - pA) * 100)}%).` : `Probabilidad de llegar a decisión: ${Math.round(met.decision * 100)}%.`),
  });
  partido.mercados = lista;
  partido.decision = redondear(met.decision, 3);
  return partido;
}

const compacto = ({ mercados: _m, ...p }) => p;

// Próximas carteleras (hasta 3).
async function proximas() {
  const base = await cartelera(null);
  const extra = base.calendario.filter(c => new Date(c.fecha) > Date.now()).slice(0, 4);
  const otras = await Promise.all(extra.map(c => cartelera(fechaESPN(c.fecha)).catch(() => ({ eventos: [] }))));
  const vistos = new Set();
  return [base, ...otras].flatMap(x => x.eventos)
    .filter(e => e.peleas.some(p => p.estado !== 'post') && !vistos.has(e.id) && vistos.add(e.id))
    .sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 3);
}

export const listaUFC = () => memo('ufc-lista', 10 * 60e3, async () => {
  const eventos = await proximas();
  // la pelea estelar viene al final de la cartelera
  const peleas = eventos.flatMap(e => [...e.peleas].reverse().filter(p => p.estado === 'pre').map(p => [e, p]));
  const analizadas = await Promise.all(peleas.slice(0, 30).map(([e, p]) => analizarPelea(e, p)));
  const partidos = analizadas.map(compacto);
  return { actualizado: new Date().toISOString(), partidos, parlays: parlayLista(partidos) };
});

export async function peleaUFC(id) {
  for (const e of await proximas()) {
    const p = e.peleas.find(x => x.id === id);
    if (p) return analizarPelea(e, p);
  }
  return null;
}

export const pasadasUFC = () => memo('ufc-pasadas', 60 * 60e3, async () => {
  const hoy = new Date();
  const desde = fechaESPN(hoy - 45 * 864e5), hasta = fechaESPN(hoy);
  const { eventos } = await cartelera(`${desde}-${hasta}`, 60 * 60e3);
  const peleas = eventos.sort((a, b) => b.fecha.localeCompare(a.fecha)).flatMap(e => [...e.peleas].reverse().filter(p => p.estado === 'post').map(p => [e, p])).slice(0, 24);
  const partidos = await Promise.all(peleas.map(async ([e, p]) => {
    const [a, b] = p.lados;
    const odds = await momiosPelea(e.id, p.id);
    const pa = probCasa(odds.porId[a.id], odds.porId[b.id]);
    const favorito = !odds.porId[a.id] || !odds.porId[b.id] ? null : pa >= 0.5 ? 'local' : 'visita';
    const gano = a.gano ? 'local' : b.gano ? 'visita' : null;
    return {
      id: p.id, deporte: 'ufc', fecha: p.fecha, torneo: e.nombre, local: { ...a, foto: foto(a.id) }, visita: { ...b, foto: foto(b.id) },
      marcador: [[a.gano ? 'Ganó' : ''], [b.gano ? 'Ganó' : '']], favorito, acerto: favorito && gano ? favorito === gano : null,
    };
  }));
  return { partidos };
});

export async function resultadoUFC(id, fecha) {
  for (const corrimiento of [0, -864e5]) {
    const { eventos } = await cartelera(fechaESPN(fecha + corrimiento), 5 * 60e3);
    const p = eventos.flatMap(e => e.peleas).find(x => x.id === id);
    if (!p) continue;
    const [a, b] = p.lados;
    return { estado: p.estado, local: { nombre: a.nombre }, visita: { nombre: b.nombre }, ganador: a.gano ? 'local' : b.gano ? 'visita' : null };
  }
  return null;
}
