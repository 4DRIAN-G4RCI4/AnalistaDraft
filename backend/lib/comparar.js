// Compara quién gana en varias casas: DraftKings (la trae ESPN), Bovada, Kalshi y Polymarket.
// Todas se leen sin claves. Los precios se expresan en momio decimal (lo que se cobra por cada peso).
import { memo } from './datos.js';
import { eventos } from './deportes/kalshi.js';
import { SERIES } from './deportes/mercado.js';

const BOVADA = { futbol: 'soccer', nba: 'basketball/nba', nfl: 'football/nfl', nhl: 'hockey/nhl', mlb: 'baseball/mlb', ufc: 'ufc-mma', boxeo: 'boxing', tenis: 'tennis' };
const POLY = { nba: 'nba', nfl: 'nfl', nhl: 'nhl', mlb: 'mlb', ufc: 'ufc', boxeo: 'boxing', tenis: 'tennis' };
const INDIVIDUAL = ['ufc', 'boxeo', 'tenis'];
const GENERICAS = new Set(['fc', 'cf', 'sc', 'ac', 'afc', 'club', 'de', 'the', 'united', 'city', 'real', 'athletic', 'atletico', 'sporting', 'deportivo']);

const limpiar = n => String(n ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Qué tanto se parecen dos nombres (0 = no son el mismo).
export function parecido(a, b, deporte) {
  const x = limpiar(a).split(' '), y = limpiar(b).split(' ');
  if (!x[0] || !y[0]) return 0;
  if (x.join(' ') === y.join(' ')) return 10;
  const comunes = x.filter(t => y.includes(t));
  if (deporte === 'futbol') return comunes.some(t => t.length > 2 && !GENERICAS.has(t)) ? comunes.length : 0;
  if (x.at(-1) !== y.at(-1)) return 0;
  // peleadores y tenistas: el apellido solo no basta si ambos traen nombre y no coincide la inicial
  if (INDIVIDUAL.includes(deporte) && x.length > 1 && y.length > 1 && x[0][0] !== y[0][0]) return 0;
  return comunes.length;
}

const decimal = v => {
  const n = Number(v);
  return n > 1.001 && n < 101 ? Math.round(n * 1000) / 1000 : null;
};

async function pedir(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0', accept: 'application/json' }, signal: AbortSignal.timeout(12e3) });
  if (!r.ok) throw new Error(`${new URL(url).hostname} ${r.status}`);
  return r.json();
}

export function leerBovada(j) {
  const salida = [];
  for (const e of (Array.isArray(j) ? j : []).flatMap(g => g.events ?? [])) {
    const nombres = (e.competitors ?? []).map(c => c.name);
    const mercado = (e.displayGroups ?? []).flatMap(g => g.markets ?? [])
      .find(m => /^(moneyline|3-way moneyline|fight winner|to win the bout)$/i.test(m.description) && /^(game|match|bout|regulation time|fight)$/i.test(m.period?.description ?? 'game'));
    if (nombres.length !== 2 || !mercado) continue;
    const precio = n => decimal(mercado.outcomes.find(o => o.description === n)?.price?.decimal);
    salida.push({ inicio: e.startTime, nombres, precios: nombres.map(precio), empate: precio('Draw') });
  }
  return salida;
}

export function leerPolymarket(j) {
  const salida = [];
  for (const e of Array.isArray(j) ? j : []) {
    for (const m of e.markets ?? []) {
      if (m.sportsMarketType !== 'moneyline') continue;
      let nombres;
      try { nombres = JSON.parse(m.outcomes); } catch { continue; }
      const ask = Number(m.bestAsk), bid = Number(m.bestBid);
      // con compra y venta muy separadas no hay un precio real
      if (nombres.length !== 2 || /^(yes|no)$/i.test(nombres[0]) || !(bid > 0 && ask < 1 && ask - bid <= 0.05)) continue;
      salida.push({ inicio: Date.parse(String(m.gameStartTime ?? e.startDate).replace(' ', 'T').replace(/\+00$/, 'Z')), nombres, precios: [decimal(1 / ask), decimal(1 / (1 - bid))] });
    }
  }
  return salida;
}

const bovada = deporte => memo(`cmp-bovada:${deporte}`, 5 * 60e3, () =>
  pedir(`https://www.bovada.lv/services/sports/event/coupon/events/A/description/${BOVADA[deporte]}?marketFilterId=def&preMatchOnly=true&lang=en`).then(leerBovada));

const polymarket = deporte => memo(`cmp-poly:${deporte}`, 5 * 60e3, () =>
  pedir(`https://gamma-api.polymarket.com/events?tag_slug=${POLY[deporte]}&closed=false&limit=300&order=startDate&ascending=false`).then(leerPolymarket));

async function kalshi(deporte) {
  const series = (deporte === 'tenis' ? ['atp', 'wta'] : [deporte]).map(d => SERIES[d]).filter(Boolean);
  const listas = await Promise.all(series.map(s => eventos(s, { limite: 200 })));
  return listas.flat().flatMap(e => {
    const m = e.mercados.filter(x => x.prob != null);
    if (m.length !== 2) return [];
    return [{ inicio: Date.parse(m[0].fecha), nombres: m.map(x => x.nombre), precios: m.map(x => decimal(1 / (x.ask ?? x.prob))) }];
  });
}

const esKalshi = (corto, nombre) => {
  const k = limpiar(corto), n = limpiar(nombre);
  return Boolean(k) && (n === k || n.startsWith(k) || n.endsWith(k)); // Kalshi escribe la ciudad o el nombre completo
};

// El evento de una casa que corresponde al partido, con sus precios en el orden [local, visita].
export function buscar(juego, lista, deporte, esNombre = null) {
  let mejor = null;
  const [a, b] = juego.lados.map(l => l.nombre);
  for (const ev of lista) {
    const horas = Math.abs(ev.inicio - Date.parse(juego.fecha)) / 3600e3;
    if (!(horas <= 36)) continue;
    for (const [i, k] of [[0, 1], [1, 0]]) {
      const va = esNombre ? Number(esNombre(ev.nombres[i], a)) : parecido(a, ev.nombres[i], deporte);
      const vb = esNombre ? Number(esNombre(ev.nombres[k], b)) : parecido(b, ev.nombres[k], deporte);
      if (!va || !vb) continue;
      const puntos = va + vb - horas / 1000;
      if (!mejor || puntos > mejor.puntos) mejor = { puntos, precios: [ev.precios[i], ev.precios[k]], empate: ev.empate ?? null };
    }
  }
  return mejor;
}

export const VALOR_MINIMO = 0.02, VALOR_DUDOSO = 0.2;

// juego: { id, fecha, titulo, lados: [{ nombre, prob, dk }, …], empate: { prob, dk } | null }
export function armar(juego, fuentes, deporte) {
  const casas = {};
  if (juego.lados.some(l => l.dk)) casas.DraftKings = [juego.lados[0].dk ?? null, juego.lados[1].dk ?? null, juego.empate?.dk ?? null];
  for (const [nombre, lista] of Object.entries(fuentes)) {
    const e = buscar(juego, lista, deporte, nombre === 'Kalshi' ? esKalshi : null);
    if (e) casas[nombre] = [...e.precios, e.empate];
  }
  const opciones = [juego.lados[0], juego.lados[1], ...(juego.empate ? [{ nombre: 'Empate', ...juego.empate }] : [])].map((l, i) => {
    const precios = Object.entries(casas).map(([casa, p]) => [casa, p[i]]).filter(x => x[1]);
    const mejor = precios.sort((p, q) => q[1] - p[1])[0] ?? null;
    const ev = mejor && l.prob ? l.prob * mejor[1] - 1 : null;
    return {
      nombre: l.nombre, prob: l.prob, mejor: mejor && { casa: mejor[0], momio: mejor[1] }, ev,
      valor: precios.length >= 2 && ev >= VALOR_MINIMO && ev <= VALOR_DUDOSO,
      revisar: ev > VALOR_DUDOSO, // demasiado bueno para ser cierto: precio viejo o dato distinto
    };
  });
  return { id: juego.id, liga: juego.liga, fecha: juego.fecha, titulo: juego.titulo, casas, opciones };
}

export async function comparar(deporte, juegos) {
  const pendientes = { Bovada: BOVADA[deporte] ? bovada(deporte) : [], Polymarket: POLY[deporte] ? polymarket(deporte) : [], Kalshi: deporte === 'futbol' ? [] : kalshi(deporte) };
  const fuentes = {}, caidas = [];
  for (const [nombre, p] of Object.entries(pendientes)) {
    try { fuentes[nombre] = await p; } catch (e) { fuentes[nombre] = []; caidas.push(nombre); console.warn(`Comparar ${deporte}: ${e.message}`); }
  }
  const partidos = juegos.map(j => armar(j, fuentes, deporte))
    .sort((a, b) => Math.max(...b.opciones.map(o => (o.valor ? o.ev : -1))) - Math.max(...a.opciones.map(o => (o.valor ? o.ev : -1))) || a.fecha.localeCompare(b.fecha));
  return { actualizado: new Date().toISOString(), caidas, partidos };
}
