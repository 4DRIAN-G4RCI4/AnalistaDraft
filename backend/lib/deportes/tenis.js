// Tenis ATP y WTA. ESPN no publica momios de tenis, así que la probabilidad sale de la estadística
// (Elo de 12 meses + puntos del ranking + superficie). Si la persona captura el momio de su casa,
// casi todo el peso lo lleva el mercado, como en los demás deportes.
import { memo } from '../datos.js';
import { espn, partidosTML } from './fuentes.js';
import { eventos } from './kalshi.js';
import { SERIES, probEnLista } from './mercado.js';
import { PESO_CASAS, acotar, probCasa, probMasConteo, redondear } from './mate.js';

export const CIRCUITOS = { atp: 'mens-singles', wta: 'womens-singles' };
const dia = t => new Date(t).toISOString().slice(0, 10).replaceAll('-', '');
export const normalizar = n => String(n ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();

// ---------- datos ----------
export function compactarScoreboard(j) {
  const partidos = [];
  for (const e of j.events ?? []) {
    for (const g of e.groupings ?? []) {
      const slug = g.grouping?.slug;
      if (slug !== 'mens-singles' && slug !== 'womens-singles') continue;
      for (const c of g.competitions ?? []) {
        const jugadores = (c.competitors ?? []).map(x => ({
          id: String(x.id), nombre: x.athlete?.displayName ?? x.name, bandera: x.athlete?.flag?.href ?? null,
          pais: x.athlete?.flag?.alt ?? '', siembra: x.curatedRank?.current ?? null, gano: Boolean(x.winner),
          sets: (x.linescores ?? []).map(l => l.value),
        }));
        if (jugadores.length !== 2) continue;
        partidos.push({
          id: String(c.id), slug, fecha: c.date ?? c.startDate, estado: c.status?.type?.state, detalle: c.status?.type?.shortDetail,
          torneo: e.name, torneoId: e.id, mayor: Boolean(e.major), ronda: c.round?.displayName ?? '',
          cancha: c.venue?.court ?? '', sede: c.venue?.fullName ?? '', retiro: /RET|W\/O|walkover/i.test(c.status?.type?.detail ?? ''),
          jugadores,
        });
      }
    }
  }
  return { partidos };
}

const scoreboard = (circuito, fechas, ttl) =>
  espn(`/site/v2/sports/tennis/${circuito}/scoreboard?dates=${fechas}`, ttl, compactarScoreboard)
    .then(j => j.partidos.filter(p => p.slug === CIRCUITOS[circuito]));

// Resultados de los últimos 12 meses, mes por mes (los meses cerrados se guardan mucho tiempo).
const historico = circuito => memo(`tenis-hist:${circuito}`, 3600e3, async () => {
  const hoy = new Date();
  const meses = Array.from({ length: 13 }, (_, i) => {
    const ini = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - i, 1));
    const fin = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - i + 1, 0));
    return [`${dia(ini)}-${dia(fin)}`, i === 0 ? 30 * 60e3 : 25 * 24 * 3600e3];
  });
  const vistos = new Set();
  const todos = [];
  // de uno en uno: cada respuesta pesa ~1 MB y el servidor gratis tiene poca memoria
  for (const [fechas, ttl] of meses) {
    const lista = await scoreboard(circuito, fechas, ttl).catch(() => []);
    for (const p of lista) {
      if (p.estado === 'post' && !vistos.has(p.id) && p.jugadores.some(j => j.gano)) {
        vistos.add(p.id);
        todos.push(p);
      }
    }
  }
  return todos.sort((a, b) => a.fecha.localeCompare(b.fecha));
});

export const ranking = circuito => memo(`tenis-rank:${circuito}`, 6 * 3600e3, () =>
  espn(`/site/v2/sports/tennis/${circuito}/rankings`, 6 * 3600e3, j => ({
    lista: (j.rankings?.[0]?.ranks ?? []).map(r => ({
      id: String(r.athlete?.id), nombre: r.athlete?.displayName, pos: r.current, antes: r.previous, puntos: r.points,
      bandera: r.athlete?.flag?.href ?? null, pais: r.athlete?.citizenshipCountry ?? r.athlete?.flag?.alt ?? '',
      edad: r.athlete?.age ?? null,
    })),
  })).then(x => x.lista).catch(() => []));

// Saque y superficie de TennisMyLife (solo ATP), indexado por nombre.
const saque = () => memo('tenis-saque', 12 * 3600e3, async () => {
  const anio = new Date().getUTCFullYear();
  const filas = [...await partidosTML(anio - 1), ...await partidosTML(anio)];
  const jugadores = new Map(), torneos = new Map();
  const de = n => {
    const k = normalizar(n);
    if (!jugadores.has(k)) jugadores.set(k, { partidos: 0, aces: 0, df: 0, pts: 0, ganados: 0, acesRival: 0, ptsRival: 0, sup: {} });
    return jugadores.get(k);
  };
  for (const f of filas) {
    if (f.surface) torneos.set(normalizar(f.tourney_name), f.surface);
    for (const [yo, otro, mio, suyo, gane] of [[f.winner_name, f.loser_name, 'w', 'l', 1], [f.loser_name, f.winner_name, 'l', 'w', 0]]) {
      const j = de(yo);
      if (f.surface) {
        const sup = (j.sup[f.surface] ??= { g: 0, n: 0 });
        sup.g += gane;
        sup.n++;
      }
      if (+f[`${mio}_svpt`] > 0 && +f[`${suyo}_svpt`] > 0) {
        j.partidos++;
        j.aces += +f[`${mio}_ace`];
        j.df += +f[`${mio}_df`];
        j.pts += +f[`${mio}_svpt`];
        j.ganados += +f[`${mio}_1stWon`] + +f[`${mio}_2ndWon`];
        j.acesRival += +f[`${suyo}_ace`];
        j.ptsRival += +f[`${suyo}_svpt`];
      }
    }
  }
  return { jugadores, torneos };
});

export function superficie(torneo, fecha, torneos) {
  const t = normalizar(torneo);
  for (const [nombre, sup] of torneos ?? []) if (nombre.length > 4 && (t.includes(nombre) || nombre.includes(t))) return sup;
  const mes = new Date(fecha).getUTCMonth() + 1;
  if (mes === 4 || mes === 5) return 'Clay';
  if (mes === 6 || (mes === 7 && new Date(fecha).getUTCDate() < 15)) return 'Grass';
  return 'Hard';
}

// ---------- fuerza de cada jugador ----------
// Constantes calibradas con 11,427 partidos (calibracion/tenis.js).
export function calcularElo(partidos, superficieDe = () => null) {
  const elo = new Map();
  const de = id => {
    if (!elo.has(id)) elo.set(id, { r: 1500, n: 0, g: 0, s: {} });
    return elo.get(id);
  };
  // los jugadores nuevos se mueven más rápido; los torneos grandes pesan un poco más
  const actualizar = (x, y, real, mayor) => {
    const esperado = 1 / (1 + 10 ** ((y.r - x.r) / 400));
    const k = n => (mayor ? 1.15 : 1) * (150 / (n + 5) ** 0.5);
    x.r += k(x.n) * (real - esperado);
    y.r -= k(y.n) * (real - esperado);
    x.n++; y.n++;
  };
  for (const p of partidos) {
    const [a, b] = p.jugadores;
    const x = de(a.id), y = de(b.id), real = a.gano ? 1 : 0;
    actualizar(x, y, real, p.mayor);
    x.g += real; y.g += 1 - real;
    // un segundo Elo por superficie: pesa mucho quién es bueno en arcilla, pasto o cancha dura
    const sup = superficieDe(p);
    if (sup) actualizar((x.s[sup] ??= { r: 1500, n: 0 }), (y.s[sup] ??= { r: 1500, n: 0 }), real, p.mayor);
  }
  return elo;
}

const logit = p => Math.log(p / (1 - p));
const logistica = x => 1 / (1 + Math.exp(-x));

export function probPartido({ eloA, eloB, puntosA, puntosB, supA, supB }) {
  const partes = [];
  if (eloA?.n >= 5 && eloB?.n >= 5) partes.push([1 / (1 + 10 ** ((eloB.r - eloA.r) / 400)), 0.5]);
  if (puntosA > 0 || puntosB > 0) {
    // quien no está en el ranking publicado vale como el último de la lista
    const [a, b] = [puntosA || 250, puntosB || 250];
    partes.push([a / (a + b), 0.25]);
  }
  if (supA?.n >= 8 && supB?.n >= 8) partes.push([1 / (1 + 10 ** ((supB.r - supA.r) / 400)), 0.35]);
  if (!partes.length) return 0.5;
  const peso = partes.reduce((s, [, w]) => s + w, 0);
  return acotar(logistica(partes.reduce((s, [p, w]) => s + w * logit(acotar(p, 0.02, 0.98)), 0) / peso), 0.04, 0.96);
}

// ---------- del saque al marcador ----------
// Probabilidad de ganar un juego al saque si se gana cada punto con probabilidad p.
export function juegoAlSaque(p) {
  const q = 1 - p;
  return p ** 4 * (1 + 4 * q + 10 * q * q) + 20 * p ** 3 * q ** 3 * (p * p / (p * p + q * q));
}
const desempate = p => {
  const q = 1 - p, comb = [1, 7, 28, 84, 210, 462]; // C(6+k, k)
  let g = 0;
  for (let k = 0; k <= 5; k++) g += comb[k] * p ** 7 * q ** k;
  return g + 924 * p ** 6 * q ** 6 * (p * p / (p * p + q * q));
};

// Distribución de marcadores de un set: { "6-4": prob, ... } para A.
export function marcadoresSet(pA, pB) {
  const gA = juegoAlSaque(pA), gB = juegoAlSaque(pB);
  const tb = desempate((pA + 1 - pB) / 2);
  const out = {};
  const sumar = (k, x) => { out[k] = (out[k] ?? 0) + x; };
  for (const empiezaA of [true, false]) {
    let nivel = new Map([['0-0', 0.5]]);
    while (nivel.size) {
      const sig = new Map();
      for (const [k, p] of nivel) {
        const [a, b] = k.split('-').map(Number);
        if (a === 6 && b === 6) {
          sumar('7-6', p * tb);
          sumar('6-7', p * (1 - tb));
          continue;
        }
        const saca = ((a + b) % 2 === 0) === empiezaA;
        const gana = saca ? gA : 1 - gB;
        for (const [na, nb, x] of [[a + 1, b, p * gana], [a, b + 1, p * (1 - gana)]]) {
          const m = `${na}-${nb}`;
          if ((na >= 6 || nb >= 6) && Math.abs(na - nb) >= 2) sumar(m, x);
          else sig.set(m, (sig.get(m) ?? 0) + x);
        }
      }
      nivel = sig;
    }
  }
  return out;
}

const ganaSet = dist => Object.entries(dist).reduce((s, [k, p]) => {
  const [a, b] = k.split('-').map(Number);
  return a > b ? s + p : s;
}, 0);
const ganaDeSets = (s, sets) => (sets === 3 ? s * s * (3 - 2 * s) : s ** 3 * (1 + 3 * (1 - s) + 6 * (1 - s) ** 2));

// Puntos al saque de cada uno para que el partido dé la probabilidad objetivo.
export function ajustarSaque(objetivo, base, sets) {
  let a = -0.2, b = 0.2;
  for (let i = 0; i < 24; i++) {
    const d = (a + b) / 2;
    const p = ganaDeSets(ganaSet(marcadoresSet(base + d, base - d)), sets);
    if (p < objetivo) a = d; else b = d;
  }
  const d = (a + b) / 2;
  return [base + d, base - d];
}

// Recorre todos los marcadores posibles del partido: sets y juegos de cada uno.
function distribucionPartido(set, sets) {
  const gana = Math.ceil(sets / 2);
  let vivos = new Map([['0,0,0,0,0', 1]]); // setsA, setsB, juegosA, juegosB, hubo desempate
  const fin = [];
  const resultados = Object.entries(set).map(([k, p]) => [...k.split('-').map(Number), p]);
  while (vivos.size) {
    const sig = new Map();
    for (const [k, p] of vivos) {
      const [sa, sb, ja, jb, tb] = k.split(',').map(Number);
      for (const [a, b, x] of resultados) {
        const n = [sa + (a > b ? 1 : 0), sb + (b > a ? 1 : 0), ja + a, jb + b, tb || (a + b === 13 ? 1 : 0)];
        if (n[0] === gana || n[1] === gana) fin.push([...n, p * x]);
        else {
          const m = n.join(',');
          sig.set(m, (sig.get(m) ?? 0) + p * x);
        }
      }
    }
    vivos = sig;
  }
  return fin;
}

const pct = p => `${Math.round(p * 100)}%`;

export function mercadosTenis(a, b, prob, { sets, base, aces = null, cuotas = [null, null] }) {
  const [pA, pB] = ajustarSaque(prob, base, sets);
  const set = marcadoresSet(pA, pB);
  const fin = distribucionPartido(set, sets);
  const suma = f => fin.reduce((s, r) => (f(r) ? s + r[5] : s), 0);
  const out = [];
  const add = (grupo, mercado, p, cuota = null) => out.push({ grupo, mercado, prob: acotar(p, 0.001, 0.999), cuota });
  add('Ganador', `Gana ${a.nombre}`, prob, cuotas[0]);
  add('Ganador', `Gana ${b.nombre}`, 1 - prob, cuotas[1]);
  const s1 = ganaSet(set);
  add('1er set', `${a.nombre} gana el 1er set`, s1);
  add('1er set', `${b.nombre} gana el 1er set`, 1 - s1);
  for (let l = 8.5; l <= 10.5; l++) {
    const p = Object.entries(set).reduce((s, [k, x]) => (k.split('-').reduce((t, v) => t + +v, 0) > l ? s + x : s), 0);
    add('1er set', `Más de ${l} juegos en el 1er set`, p);
    add('1er set', `Menos de ${l} juegos en el 1er set`, 1 - p);
  }
  const g = Math.ceil(sets / 2);
  for (let perdidos = 0; perdidos < g; perdidos++) {
    add('Marcador en sets', `${a.nombre} gana ${g}-${perdidos}`, suma(r => r[0] === g && r[1] === perdidos));
    add('Marcador en sets', `${b.nombre} gana ${g}-${perdidos}`, suma(r => r[1] === g && r[0] === perdidos));
  }
  for (let l = g + 0.5; l < sets; l++) {
    const p = suma(r => r[0] + r[1] > l);
    add('Total de sets', `Más de ${l} sets`, p);
    add('Total de sets', `Menos de ${l} sets`, 1 - p);
  }
  const conSet = [suma(r => r[0] >= 1), suma(r => r[1] >= 1)];
  add('Total de sets', `${a.nombre} gana al menos un set`, conSet[0]);
  add('Total de sets', `${b.nombre} gana al menos un set`, conSet[1]);

  const media = f => fin.reduce((s, r) => s + f(r) * r[5], 0);
  const centro = x => Math.floor(x) + 0.5;
  const juegos = media(r => r[2] + r[3]);
  for (const d of [-3, -1, 0, 1, 3]) {
    const l = centro(juegos) + d, p = suma(r => r[2] + r[3] > l);
    add('Total de juegos', `Más de ${l} juegos`, p);
    add('Total de juegos', `Menos de ${l} juegos`, 1 - p);
  }
  const dif = media(r => r[2] - r[3]);
  const h = -centro(dif); // hándicap de A
  for (const d of [-2, 0, 2]) {
    const l = h + d, p = suma(r => r[2] - r[3] + l > 0);
    add('Hándicap de juegos', `${a.nombre} ${l > 0 ? '+' : ''}${l} juegos`, p);
    add('Hándicap de juegos', `${b.nombre} ${-l > 0 ? '+' : ''}${-l} juegos`, 1 - p);
  }
  for (const [j, i] of [[a, 2], [b, 3]]) {
    const l = centro(media(r => r[i])), p = suma(r => r[i] > l);
    add('Juegos por jugador', `${j.nombre} más de ${l} juegos`, p);
    add('Juegos por jugador', `${j.nombre} menos de ${l} juegos`, 1 - p);
  }
  const tb = suma(r => r[4] === 1);
  add('Desempate', 'Habrá desempate (tie-break)', tb);
  add('Desempate', 'No habrá desempate', 1 - tb);

  if (aces) {
    const setsEsperados = media(r => r[0] + r[1]);
    // ~6.3 puntos por juego al saque; cada jugador saca la mitad de los juegos
    const puntosSaque = (juegos / 2) * 6.3;
    const lista = [[a, aces[0] * puntosSaque], [b, aces[1] * puntosSaque]];
    for (const [nombre, esperado] of [...lista.map(([j, x]) => [j.nombre, x]), ['Total', lista[0][1] + lista[1][1]]]) {
      const l = centro(esperado), p = probMasConteo(esperado, 1.8, l);
      const sujeto = nombre === 'Total' ? '' : `${nombre} `;
      add('Aces', `${sujeto}${sujeto ? 'más' : 'Más'} de ${l} aces`, p);
      add('Aces', `${sujeto}${sujeto ? 'menos' : 'Menos'} de ${l} aces`, 1 - p);
    }
    return { mercados: out, esperado: { juegos: redondear(juegos, 1), sets: redondear(setsEsperados, 2), aces: lista.map(x => redondear(x[1], 1)) } };
  }
  return { mercados: out, esperado: { juegos: redondear(juegos, 1), sets: redondear(media(r => r[0] + r[1]), 2) } };
}

// ---------- factores sobre la probabilidad base ----------
// Probados uno por uno con 25,589 partidos ATP y solo 13 meses de historia, como la que ve la app
// (calibracion/tenis-factores.js): racha en la superficie, actividad reciente, historial directo, parón
// y que en partidos al mejor de 5 el favorito gana más. Bajan el error de 0.6329 a 0.6278.
// En WTA esos pesos no servían (calibracion/tenis-wta.js, 13,553 partidos): solo aporta la actividad.
const PESOS_TENIS = {
  atp: { modelo: 0.691, formaSup: 0.677, actividad: 0.206, h2h: 0.331, favorito5: 0.421, paron: -0.178 },
  wta: { modelo: 1, formaSup: 0, actividad: 0.3, h2h: 0, favorito5: 0, paron: 0 },
};

export function ajustarTenis(base, hist, aId, bId, { fecha, superficie: sup, superficieDe = () => null, sets = 3, circuito = 'atp' }) {
  const w = PESOS_TENIS[circuito];
  const hoy = new Date(fecha).getTime() / 864e5, dia_ = p => new Date(p.fecha).getTime() / 864e5;
  const previos = hist.filter(p => dia_(p) < hoy && dia_(p) >= hoy - 395);
  const de = id => previos.filter(p => p.jugadores.some(j => j.id === id)).sort((x, y) => y.fecha.localeCompare(x.fecha));
  const gano = (p, id) => p.jugadores.find(j => j.id === id).gano;
  const ha = de(aId), hb = de(bId);
  const p0 = acotar(base, 0.02, 0.98), z = Math.log(p0 / (1 - p0));
  if (ha.length < 5 || hb.length < 5) return { prob: base, factores: null };
  const forma = (h, id) => {
    const x = h.filter(p => superficieDe(p) === sup).slice(0, 12);
    return { ganados: x.filter(p => gano(p, id)).length, total: x.length };
  };
  const tasa = f => (f.ganados + 1) / (f.total + 2);
  const fa = forma(ha, aId), fb = forma(hb, bId);
  const directos = ha.filter(p => p.jugadores.some(j => j.id === bId)).slice(0, 8);
  const h2h = directos.reduce((t, p) => t + (gano(p, aId) ? 1 : -1), 0) / (directos.length + 2);
  const actividad = (ha.filter(p => dia_(p) >= hoy - 60).length - hb.filter(p => dia_(p) >= hoy - 60).length) / 10;
  const paron = h => Math.log(1 + Math.max(0, hoy - dia_(h[0])) / 30);
  const x = { formaSup: tasa(fa) - tasa(fb), actividad, h2h, paron: paron(ha) - paron(hb) };
  const total = (w.modelo + (sets === 5 ? w.favorito5 : 0)) * z + Object.entries(x).reduce((t, [k, v]) => t + w[k] * v, 0);
  return { prob: acotar(1 / (1 + Math.exp(-total)), 0.02, 0.98), factores: { a: fa, b: fb }, x };
}

// ---------- análisis ----------
const contexto = circuito => memo(`tenis-ctx:${circuito}`, 30 * 60e3, async () => {
  const [hist, rank, datos, kalshi] = await Promise.all([historico(circuito), ranking(circuito), circuito === 'atp' ? saque() : null, eventos(SERIES[circuito], { limite: 200 })]);
  return { hist, elo: calcularElo(hist, p => superficie(p.torneo, p.fecha, datos?.torneos)), rank: new Map(rank.map(r => [r.id, r])), datos, kalshi };
});

function perfil(ctx, j, sup) {
  const e = ctx.elo.get(j.id), r = ctx.rank.get(j.id), t = ctx.datos?.jugadores.get(normalizar(j.nombre));
  const suyos = ctx.hist.filter(p => p.jugadores.some(x => x.id === j.id));
  return {
    id: j.id, nombre: j.nombre, bandera: j.bandera, pais: j.pais, siembra: j.siembra,
    foto: `https://a.espncdn.com/i/headshots/tennis/players/full/${j.id}.png`,
    ranking: r?.pos ?? null, puntos: r?.puntos ?? null, elo: e ? Math.round(e.r) : null,
    ganados: e?.g ?? 0, perdidos: e ? e.n - e.g : 0,
    superficie: t?.sup[sup] ?? null,
    saque: t?.partidos >= 5 ? {
      partidos: t.partidos, aces: redondear(t.aces / t.partidos, 1), dobles: redondear(t.df / t.partidos, 1),
      tasaAces: t.aces / t.pts, tasaAcesRival: t.ptsRival ? t.acesRival / t.ptsRival : null, puntosGanados: t.ganados / t.pts,
    } : null,
    ultimos: suyos.slice(-8).reverse().map(p => {
      const yo = p.jugadores.find(x => x.id === j.id), rival = p.jugadores.find(x => x.id !== j.id);
      return { fecha: p.fecha, torneo: p.torneo, ronda: p.ronda, rival: rival.nombre, gano: yo.gano, marcador: yo.sets.map((s, i) => `${s}-${rival.sets[i] ?? 0}`).join(' ') };
    }),
  };
}

const BASE_SAQUE = { atp: { Hard: 0.64, Clay: 0.62, Grass: 0.66, Carpet: 0.65 }, wta: { Hard: 0.565, Clay: 0.55, Grass: 0.58, Carpet: 0.575 } };
const ACES_MEDIO = 0.075; // aces por punto al saque en el circuito ATP

function analizarTenis(circuito, p, ctx, { detalle = false, momios = [null, null] } = {}) {
  const sup = superficie(p.torneo, p.fecha, ctx.datos?.torneos);
  const [a, b] = p.jugadores.map(j => perfil(ctx, j, sup));
  const estadistica = probPartido({ eloA: ctx.elo.get(a.id), eloB: ctx.elo.get(b.id), puntosA: a.puntos, puntosB: b.puntos, supA: ctx.elo.get(a.id)?.s[sup], supB: ctx.elo.get(b.id)?.s[sup] });
  // mercado: el momio que capture la persona y/o el precio de Kalshi (ESPN no publica momios de tenis)
  const propio = momios[0] > 1 && momios[1] > 1 ? probCasa(momios[0], momios[1]) : null;
  const kalshi = p.estado === 'pre' ? probEnLista(ctx.kalshi ?? [], a.nombre, b.nombre, p.fecha) : null;
  const casa = propio != null && kalshi != null ? (propio + kalshi) / 2 : propio ?? kalshi;
  const sets = p.mayor && circuito === 'atp' && !/qualif/i.test(p.ronda) ? 5 : 3;
  const ajuste = ajustarTenis(estadistica, ctx.hist, a.id, b.id, { fecha: p.fecha, superficie: sup, sets, circuito, superficieDe: x => superficie(x.torneo, x.fecha, ctx.datos?.torneos) });
  const prob = casa == null ? ajuste.prob : PESO_CASAS * casa + (1 - PESO_CASAS) * ajuste.prob;
  const directos = ctx.hist.filter(x => x.jugadores.some(j => j.id === a.id) && x.jugadores.some(j => j.id === b.id));
  const h2h = { a: directos.filter(x => x.jugadores.find(j => j.id === a.id).gano).length, total: directos.length };
  const fav = prob >= 0.5 ? a : b, pfav = Math.max(prob, 1 - prob);
  const datosPocos = Math.min(a.ganados + a.perdidos, b.ganados + b.perdidos) < 8;
  const base = {
    id: p.id, deporte: 'tenis', circuito, fecha: p.fecha, estado: p.estado, detalle: p.detalle,
    torneo: p.torneo, ronda: p.ronda, cancha: p.cancha, sede: p.sede, superficie: sup, sets,
    titulo: `${a.nombre} vs ${b.nombre}`, local: a, visita: b,
    ganador: { local: prob, visita: 1 - prob }, h2h, fuentes: { kalshi, casa: propio, estadistica: ajuste.prob },
    marcador: p.jugadores.map(j => j.sets),
  };
  const fuertes = [];
  const alertas = [];
  for (const j of [a, b]) {
    fuertes.push(`${j.nombre}: ${j.ranking ? `#${j.ranking} del mundo` : 'fuera del top publicado'}, ${j.ganados}-${j.perdidos} en los últimos 12 meses.`);
  }
  if (h2h.total) fuertes.push(`Entre ellos en 12 meses: ${a.nombre} ${h2h.a} - ${h2h.total - h2h.a} ${b.nombre}.`);
  const f = ajuste.factores;
  if (f && f.a.total >= 3 && f.b.total >= 3) fuertes.push(`En esta superficie, últimos partidos: ${a.nombre} ${f.a.ganados} de ${f.a.total}, ${b.nombre} ${f.b.ganados} de ${f.b.total}.`);
  if (datosPocos) alertas.push('Pocos partidos registrados de alguno de los dos: la probabilidad es menos confiable.');
  if (kalshi != null) fuertes.push(`El mercado Kalshi da ${pct(kalshi)} a ${a.nombre}.`);
  if (casa == null) alertas.push('Sin mercado publicado: captura el momio de tu casa para que pese 95% en el cálculo.');
  const nivel = datosPocos ? 'baja' : pfav >= 0.72 ? 'alta' : pfav >= 0.6 ? 'media' : 'baja';

  let lista = [{ grupo: 'Ganador', mercado: `Gana ${a.nombre}`, prob, cuota: momios[0] }, { grupo: 'Ganador', mercado: `Gana ${b.nombre}`, prob: 1 - prob, cuota: momios[1] }];
  let esperado = null;
  if (detalle) {
    const sq = [a.saque, b.saque];
    const baseSaque = sq[0] && sq[1] ? acotar((sq[0].puntosGanados + sq[1].puntosGanados) / 2, 0.54, 0.7) : BASE_SAQUE[circuito][sup] ?? 0.6;
    // aces por punto: lo que saca cada uno ajustado por lo que suele recibir su rival
    const aces = sq[0] && sq[1] ? [0, 1].map(i => sq[i].tasaAces * ((sq[1 - i].tasaAcesRival ?? ACES_MEDIO) / ACES_MEDIO)) : null;
    ({ mercados: lista, esperado } = mercadosTenis(a, b, prob, { sets, base: baseSaque, aces, cuotas: momios }));
  }
  const grupos = new Set();
  const elegidas = lista.filter(x => x.prob >= 0.6 && x.prob <= 0.85)
    .sort((x, y) => y.prob - x.prob)
    .filter(x => !grupos.has(x.grupo) && grupos.add(x.grupo))
    .slice(0, 5)
    .map(x => ({ mercado: x.mercado, nombre: x.mercado, prob: x.prob, cuota: x.cuota, grupo: x.grupo, razon: `${fav.nombre} es favorito con ${pct(pfav)}.` }));
  const suenan = lista.filter(x => x.prob >= 0.4 && x.prob <= 0.66);
  const vistos = new Set();
  const arriesgadas = suenan.filter(x => !vistos.has(x.grupo) && vistos.add(x.grupo)).slice(0, 4);
  const parlay = (nombre, descripcion, piernas) => (piernas.length >= 2 ? {
    nombre, descripcion, piernas: piernas.map(x => ({ mercado: x.mercado, nombre: x.mercado, prob: x.prob, cuota: x.cuota })),
    prob: piernas.reduce((s, x) => s * x.prob, 1), cuotaCasa: null,
  } : null);
  return {
    ...base, esperado, mercados: lista,
    resumen: {
      nivel, fuertes, alertas, destacadas: { lista: elegidas },
      cuando: casa == null ? { momento: 'esperar', texto: 'Compara con el momio de tu casa antes de entrar.' } : { momento: 'ahora', texto: propio == null ? 'Cálculo ajustado con el mercado Kalshi.' : 'Cálculo ajustado con tu momio.' },
      parlays: detalle ? [parlay('Factible', 'Selecciones probables del mismo partido.', elegidas.slice(0, 3)), parlay('Soñador', 'Más pago, mucho más riesgo.', arriesgadas)].filter(Boolean) : [],
    },
  };
}

const conocido = p => p.jugadores.every(j => Number(j.id) > 0 && j.nombre && !/^(TBD|Bye)$/i.test(j.nombre));

async function partidosDe(circuito, desde, hasta, ttl) {
  const lista = await scoreboard(circuito, `${dia(Date.now() + desde * 864e5)}-${dia(Date.now() + hasta * 864e5)}`, ttl);
  const vistos = new Set();
  return lista.filter(p => conocido(p) && !vistos.has(p.id) && vistos.add(p.id)).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

const sinPesados = ({ mercados: _m, ...p }) => ({ ...p, local: { ...p.local, ultimos: undefined }, visita: { ...p.visita, ultimos: undefined } });

export const listaTenis = (circuito, dias) => memo(`tenis-lista:${circuito}:${dias}`, 5 * 60e3, async () => {
  const [prox, ctx] = await Promise.all([partidosDe(circuito, -1, dias, 15 * 60e3), contexto(circuito)]);
  const partidos = prox.filter(p => p.estado === 'pre').slice(0, 80).map(p => analizarTenis(circuito, p, ctx));
  const mejores = partidos.filter(p => p.resumen.nivel !== 'baja').map(p => {
    const lado = p.ganador.local >= p.ganador.visita ? 'local' : 'visita';
    return { partidoId: p.id, partido: p.titulo, fecha: p.fecha, mercado: `Gana ${p[lado].nombre}`, prob: p.ganador[lado], cuota: null };
  }).filter(x => x.prob <= 0.85).sort((a, b) => b.prob - a.prob).slice(0, 4);
  const prob = mejores.reduce((s, x) => s * x.prob, 1);
  return {
    deporte: `Tenis ${circuito.toUpperCase()}`, actualizado: new Date().toISOString(),
    partidos: partidos.map(sinPesados),
    parlays: { masProbable: mejores.length >= 2 ? { piernas: mejores, prob, cuotaJusta: 1 / prob, cuotaCasa: null } : null, conValor: null },
  };
});

export async function partidoTenis(circuito, id, momios) {
  const [lista, ctx] = await Promise.all([partidosDe(circuito, -3, 7, 60e3), contexto(circuito)]);
  const p = lista.find(x => x.id === id);
  return p ? analizarTenis(circuito, p, ctx, { detalle: true, momios }) : null;
}

export const enVivoTenis = circuito => memo(`tenis-vivo:${circuito}`, 45e3, async () => {
  const lista = await partidosDe(circuito, -1, 0, 45e3);
  const vivos = lista.filter(p => p.estado === 'in');
  if (!vivos.length) return [];
  const ctx = await contexto(circuito);
  return vivos.map(p => sinPesados(analizarTenis(circuito, p, ctx)));
});

export const pasadasTenis = circuito => memo(`tenis-pasadas:${circuito}`, 10 * 60e3, async () => {
  const [lista, ctx] = await Promise.all([partidosDe(circuito, -21, 0, 10 * 60e3), contexto(circuito)]);
  // el Elo se calcula sin los partidos que se están revisando, para no "adivinar" con la respuesta
  const terminados = lista.filter(p => p.estado === 'post').reverse().slice(0, 30);
  const ids = new Set(terminados.map(p => p.id));
  const antes = ctx.hist.filter(p => !ids.has(p.id));
  const previo = { ...ctx, hist: antes, elo: calcularElo(antes, p => superficie(p.torneo, p.fecha, ctx.datos?.torneos)) };
  return {
    partidos: terminados.map(p => {
      const a = analizarTenis(circuito, p, previo);
      const favorito = a.ganador.local >= 0.5 ? 'local' : 'visita';
      return { ...sinPesados(a), favorito, acerto: p.jugadores[favorito === 'local' ? 0 : 1].gano };
    }),
  };
});

export async function resultadoTenis(id, fecha) {
  const f = dia(new Date(fecha));
  for (const circuito of Object.keys(CIRCUITOS)) {
    const p = (await scoreboard(circuito, f, 5 * 60e3)).find(x => x.id === id);
    if (!p) continue;
    const [a, b] = p.jugadores;
    return { estado: p.estado, local: { nombre: a.nombre, sets: a.sets }, visita: { nombre: b.nombre, sets: b.sets }, ganador: a.gano ? 'local' : b.gano ? 'visita' : null, retiro: p.retiro };
  }
  return null;
}
