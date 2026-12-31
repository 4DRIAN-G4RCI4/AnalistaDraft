// Fórmula 1: calendario y resultados de ESPN. La fuerza de cada piloto sale de sus posiciones recientes
// y la carrera se simula miles de veces; si Kalshi tiene mercado abierto para la carrera, pesa 70%.
import { memo } from '../datos.js';
import { espn } from './fuentes.js';
import { eventos } from './kalshi.js';
import { armarResumen } from './resumen.js';
import { acotar, redondear } from './mate.js';

const RUTA = '/site/v2/sports/racing/f1';
const foto = id => `https://a.espncdn.com/i/headshots/rpm/players/full/${id}.png`;

const compactar = j => (j.events ?? []).map(e => {
  const c = tipo => e.competitions?.find(x => x.type?.abbreviation === tipo);
  const orden = x => (x?.status?.type?.state === 'post' ? (x.competitors ?? []) : [])
    .map(p => ({ id: p.id, nombre: p.athlete?.displayName, bandera: p.athlete?.flag?.href ?? null, pos: p.order }))
    .filter(p => p.nombre && p.pos > 0).sort((a, b) => a.pos - b.pos);
  const carrera = c('Race');
  return {
    id: e.id, nombre: e.name, fecha: carrera?.date ?? e.date, circuito: e.circuit?.fullName ?? '',
    lugar: [e.circuit?.address?.city, e.circuit?.address?.country].filter(Boolean).join(', '),
    estado: carrera?.status?.type?.state ?? 'pre', resultado: orden(carrera), parrilla: orden(c('Qual')),
  };
});

const temporada = anio => espn(`${RUTA}/scoreboard?dates=${anio}`, 3 * 3600e3, compactar).catch(() => []);

async function calendario() {
  const anio = new Date().getFullYear();
  const listas = await Promise.all([anio - 1, anio, anio + 1].map(temporada));
  const vistos = new Set();
  return listas.flat().filter(e => !vistos.has(e.id) && vistos.add(e.id)).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

const tablasF1 = () => espn('/v2/sports/racing/f1/standings', 6 * 3600e3, j => (j.children ?? []).map(c => ({
  nombre: c.name,
  temporada: c.standings?.season ?? null,
  filas: (c.standings?.entries ?? []).map(e => {
    const s = Object.fromEntries(e.stats.map(x => [x.name, x.value]));
    return {
      id: e.athlete?.id ?? e.team?.id, nombre: e.athlete?.displayName ?? e.team?.displayName,
      bandera: e.athlete?.flag?.href ?? null, color: e.team?.color ? `#${e.team.color}` : null,
      pos: s.rank, puntos: s.championshipPts ?? s.points ?? 0,
    };
  }).sort((a, b) => a.pos - b.pos),
})));

// Posición media ponderada de las últimas carreras (cuanto más reciente, más pesa).
// Constantes calibradas con 93 carreras 2023-2026 (calibracion/f1.js).
export function fuerzas(carreras) {
  const recientes = [...carreras].reverse().slice(0, 22);
  const activos = new Set(recientes.slice(0, 5).flatMap(c => c.resultado.map(p => p.id)));
  const out = new Map();
  recientes.forEach((c, i) => {
    const peso = 0.5 ** (i / 5);
    for (const p of c.resultado) {
      if (!activos.has(p.id)) continue;
      const x = out.get(p.id) ?? { id: p.id, nombre: p.nombre, bandera: p.bandera, suma: 0, peso: 0, forma: [] };
      x.suma += p.pos * peso;
      x.peso += peso;
      if (x.forma.length < 5) x.forma.push(p.pos);
      out.set(p.id, x);
    }
  });
  return [...out.values()].map(x => ({ id: x.id, nombre: x.nombre, bandera: x.bandera, forma: x.forma, media: (x.suma + 11 * 0.5) / (x.peso + 0.5) }))
    .sort((a, b) => a.media - b.media);
}

function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Simula la carrera (Plackett-Luce con abandonos) y cuenta en qué lugar termina cada uno.
export function simular(pilotos, { vueltas = 20000, semilla = 1, parrilla = new Map() } = {}) {
  const rnd = azar(semilla);
  const n = pilotos.length;
  const fuerza = pilotos.map(p => -(parrilla.has(p.id) ? 0.55 * p.media + 0.45 * parrilla.get(p.id) : p.media) / 1.6);
  const c = pilotos.map(() => ({ gana: 0, podio: 0, top6: 0, top10: 0 }));
  const delante = pilotos.map(() => new Array(n).fill(0));
  const nota = new Array(n), lugar = new Array(n);
  for (let v = 0; v < vueltas; v++) {
    for (let i = 0; i < n; i++) {
      const u = Math.max(rnd(), 1e-12);
      nota[i] = rnd() < 0.14 ? -100 - u : fuerza[i] - Math.log(-Math.log(u)); // 14% de abandono
    }
    const orden = [...nota.keys()].sort((a, b) => nota[b] - nota[a]);
    orden.forEach((i, pos) => {
      lugar[i] = pos;
      if (pos === 0) c[i].gana++;
      if (pos < 3) c[i].podio++;
      if (pos < 6) c[i].top6++;
      if (pos < 10) c[i].top10++;
    });
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (lugar[i] < lugar[j]) delante[i][j]++;
  }
  return {
    pilotos: pilotos.map((p, i) => ({ ...p, gana: c[i].gana / vueltas, podio: c[i].podio / vueltas, top6: c[i].top6 / vueltas, top10: c[i].top10 / vueltas })),
    delante: (i, j) => delante[i][j] / vueltas,
  };
}

// Mercado de Kalshi de esa carrera, si está abierto: { apellido: prob }
async function mercadoCarrera(carrera) {
  const lista = await eventos('KXF1RACE');
  const e = lista.find(x => x.mercados.some(m => Math.abs(new Date(m.fecha) - new Date(carrera.fecha)) < 3 * 864e5));
  if (!e) return null;
  const con = e.mercados.filter(m => m.prob != null);
  const suma = con.reduce((a, m) => a + m.prob, 0);
  return suma > 0 ? new Map(con.map(m => [m.nombre.split(' ').at(-1).toLowerCase(), m.prob / suma])) : null;
}

export async function analizarCarrera(carrera, previas) {
  const base = fuerzas(previas);
  const parrilla = new Map(carrera.parrilla.map(p => [p.id, p.pos]));
  const sim = simular(base, { semilla: Number(carrera.id) || 1, parrilla });
  const mercado = carrera.estado === 'pre' ? await mercadoCarrera(carrera) : null;
  const pilotos = sim.pilotos.map(p => {
    const k = mercado?.get(p.nombre.split(' ').at(-1).toLowerCase());
    // en F1 no hay momios históricos para medir el peso: 70% Kalshi, 30% simulación
    const gana = k == null ? p.gana : 0.7 * k + 0.3 * p.gana;
    return { ...p, foto: foto(p.id), gana: redondear(gana, 4), podio: redondear(Math.max(p.podio, gana), 4), media: redondear(p.media, 1) };
  });
  const lista = [];
  const add = (grupo, mercadoTxt, prob) => lista.push({ grupo, mercado: mercadoTxt, prob: acotar(prob, 0.001, 0.999), cuota: null });
  for (const p of [...pilotos].sort((a, b) => b.gana - a.gana).slice(0, 10)) add('Ganador de la carrera', `Gana ${p.nombre}`, p.gana);
  for (const p of pilotos.slice(0, 8)) add('Podio (top 3)', `${p.nombre} sube al podio`, p.podio);
  for (const p of pilotos.slice(2, 11)) add('Top 6', `${p.nombre} termina en el top 6`, p.top6);
  for (const p of pilotos.slice(5, 16)) add('En los puntos (top 10)', `${p.nombre} termina en los puntos`, p.top10);
  for (let i = 0; i + 1 < Math.min(pilotos.length, 12); i += 2) {
    const p = sim.delante(i, i + 1);
    add('Duelo: quién termina delante', `${pilotos[i].nombre} delante de ${pilotos[i + 1].nombre}`, p);
    add('Duelo: quién termina delante', `${pilotos[i + 1].nombre} delante de ${pilotos[i].nombre}`, 1 - p);
  }
  const partido = {
    id: carrera.id, deporte: 'f1', titulo: carrera.nombre, fecha: carrera.fecha, estado: carrera.estado,
    circuito: carrera.circuito, lugar: carrera.lugar, conMercado: Boolean(mercado), conParrilla: parrilla.size > 0,
  };
  const alertas = [];
  if (!parrilla.size) alertas.push('Todavía no hay clasificación: la parrilla puede cambiar mucho estas probabilidades.');
  if (!mercado) alertas.push('Sin mercado de apuestas publicado: las probabilidades salen solo de la estadística.');
  if (previas.length && previas.at(-1).fecha.slice(0, 4) !== carrera.fecha.slice(0, 4)) alertas.push('Es temporada nueva: autos y equipos cambian, y la base son los resultados del año pasado.');
  partido.resumen = armarResumen(partido, lista, {
    alertas, hayMomios: Boolean(mercado),
    fuertes: pilotos.slice(0, 3).map(p => `${p.nombre}: posiciones recientes ${p.forma.join(', ')}.`),
    razonDe: x => `Simulación de 20,000 carreras: ${Math.round(x.prob * 100)}%.`,
  });
  return { ...partido, pilotos, mercados: lista, favorito: [...pilotos].sort((a, b) => b.gana - a.gana)[0] ?? null };
}

const previasDe = (todas, carrera) => todas.filter(e => e.resultado.length && e.fecha < carrera.fecha);

export const listaF1 = () => memo('f1-lista', 15 * 60e3, async () => {
  const [todas, campeonato] = await Promise.all([calendario(), eventos('KXF1')]);
  const proximas = todas.filter(e => e.estado !== 'post' && new Date(e.fecha) > Date.now() - 864e5);
  const siguiente = proximas[0] ? await analizarCarrera(proximas[0], previasDe(todas, proximas[0])) : null;
  const titulo = campeonato[0]?.mercados.filter(m => m.prob > 0).sort((a, b) => b.prob - a.prob).slice(0, 8).map(m => ({ nombre: m.nombre, prob: m.prob })) ?? [];
  return {
    actualizado: new Date().toISOString(), siguiente, campeonato: { titulo: campeonato[0]?.titulo ?? '', lista: titulo },
    calendario: proximas.map(({ id, nombre, fecha, circuito, lugar }) => ({ id, nombre, fecha, circuito, lugar })),
  };
});

export async function carreraF1(id) {
  const todas = await calendario();
  const c = todas.find(e => e.id === id);
  if (!c) return null;
  const a = await analizarCarrera(c, previasDe(todas, c));
  return { ...a, resultado: c.resultado };
}

export const tablasCampeonato = () => tablasF1();

export const pasadasF1 = () => memo('f1-pasadas', 3600e3, async () => {
  const todas = await calendario();
  const hechas = todas.filter(e => e.resultado.length).slice(-10).reverse();
  const carreras = hechas.map(c => {
    const previas = previasDe(todas, c);
    if (previas.length < 3) return null;
    // solo con lo que se sabía antes de la carrera (incluida la parrilla)
    const sim = simular(fuerzas(previas), { vueltas: 4000, semilla: Number(c.id) || 1, parrilla: new Map(c.parrilla.map(p => [p.id, p.pos])) });
    const fav = [...sim.pilotos].sort((a, b) => b.gana - a.gana)[0];
    return {
      id: c.id, nombre: c.nombre, fecha: c.fecha, podio: c.resultado.slice(0, 3).map(p => ({ ...p, foto: foto(p.id) })),
      favorito: fav && { nombre: fav.nombre, prob: fav.gana }, acerto: fav ? c.resultado[0].id === fav.id : null,
      enPodio: fav ? c.resultado.slice(0, 3).some(p => p.id === fav.id) : null,
    };
  }).filter(Boolean);
  return { carreras };
});
