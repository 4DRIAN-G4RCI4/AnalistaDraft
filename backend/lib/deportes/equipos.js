// NBA y NFL. Mismo método que en fútbol: puntos esperados por estadística, ajustados a lo que pagan las casas
// (casi todo el peso lo llevan las casas; ver cfg.peso). El margen y el total del partido se tratan como distribuciones normales.
import { memo } from '../datos.js';
import { armarParlays } from '../modelo.js';
import { espn } from './fuentes.js';
import { modelarGoles, vivoGoles } from './goles.js';
import { armarResumen, compatibles } from './resumen.js';
import { probMercado } from './mercado.js';
import { completarAbridores } from './mlboficial.js';
import { phi, phiInv, PESO_CASAS, acotar, media5, probCasa, dec, redondear } from './mate.js';

export const DEPORTES = {
  nba: {
    nombre: 'NBA', ruta: 'basketball/nba', media: 115, localia: 2.5, prior: 8, dias: 3,
    sdMargen: 13.5, sdTotal: 18, sdEquipo: 11.5, f1: 0.502, q1: 0.252, peso: 0.95, /* calibracion/espn.js */ minutos: 48, porCuarto: 12,
    altSpread: [-6, -3, 0, 3, 6], altTotal: [-10, -5, 0, 5, 10], bandas: [[1, 5], [6, 10], [11, 15], [16, 99]],
    /* sesgo medido de las líneas de equipo [a, b] (calibracion/lineas-equipo.js): el "más" por periodos sale 46% y no 50%; por equipo el momio casi no distingue */
    sesgo: { total: [-0.12, 0.7], equipo: [0, 0.2] },
  },
  nfl: {
    nombre: 'Fútbol Americano (NFL)', ruta: 'football/nfl', media: 22.5, localia: 1.8, prior: 4, dias: 8,
    sdMargen: 12.5, sdTotal: 13, sdEquipo: 9.2, f1: 0.49, q1: 0.21, peso: 0.95, /* calibracion/nfl.js */ minutos: 60, porCuarto: 15,
    altSpread: [-7, -3, 0, 3, 7], altTotal: [-6, -3, 0, 3, 6], bandas: [[1, 3], [4, 7], [8, 14], [15, 99]],
  },
  // marcador bajo: se modela marcador por marcador (ver goles.js)
  nhl: {
    nombre: 'Hockey (NHL)', ruta: 'hockey/nhl', modelo: 'goles', media: 2.98, localia: 0.12, prior: 20, dias: 2, peso: 0.7, /* calibracion/espn.js */
    dispersion: 1.02, unidad: 'goles', extra: 'tiempo extra', minutos: 60, porCuarto: 20, f1: 0.286,
    tramo: 'en el 1er periodo', tramoNombre: '1er periodo', tramoObjeto: 'el 1er periodo',
    totalCasa: 'Total Goals', totalEquipoCasa: 'Team Total Goals (Excl OT)',
    tramosCasa: [['1st Period', '1er periodo', 0.286], ['2nd Period', '2º periodo', 0.36], ['3rd Period', '3er periodo', 0.354]],
  },
  mlb: {
    nombre: 'Béisbol (MLB)', ruta: 'baseball/mlb', modelo: 'goles', media: 4.45, localia: 0.12, prior: 20, dias: 3, peso: 0.9, /* calibracion/espn.js */
    dispersion: 2.6, unidad: 'carreras', extra: 'entradas extra', f1: 0.56,
    tramo: 'en las primeras 5 entradas', tramoNombre: 'Primeras 5 entradas', tramoObjeto: 'las primeras 5 entradas',
    totalCasa: 'Total Runs', totalEquipoCasa: 'Team Total Runs',
    tramosCasa: [['1st 5 Innings', 'primeras 5 entradas', 0.56]],
    sesgo: { equipo: [0, 0.2] }, /* calibracion/lineas-equipo.js */
  },
};

const fechaESPN = t => new Date(t).toISOString().slice(0, 10).replaceAll('-', '');
// Abridor probable (béisbol) con su ERA y récord.
const abridorDe = t => {
  const x = t.probables?.[0];
  if (!x?.athlete) return null;
  const s = Object.fromEntries((x.statistics ?? []).map(e => [e.name, e.displayValue]));
  const era = parseFloat(s.ERA);
  return { id: x.athlete.id, nombre: x.athlete.displayName, foto: x.athlete.headshot ?? null, era: Number.isFinite(era) ? era : null, record: s.wins != null ? `${s.wins}-${s.losses}` : '' };
};
const color = c => (/^[0-9a-f]{6}$/i.test(c ?? '') ? `#${c}` : null);

// ---------- normalizar el scoreboard ----------
function momiosDe(c) {
  const o = c.odds?.[0];
  if (!o) return null;
  const ult = x => x?.close ?? x?.current ?? x?.open ?? {};
  const linea = x => {
    const v = parseFloat(String(ult(x).line ?? '').replace(/^[ou]/, ''));
    return Number.isFinite(v) ? v : null;
  };
  const spread = linea(o.pointSpread?.home) ?? (Number.isFinite(o.spread) ? o.spread : null);
  return {
    casa: o.provider?.displayName ?? o.provider?.name ?? 'Casa',
    spread, // línea del local: -6.5 = el local es favorito por 6.5
    spreadLocal: dec(ult(o.pointSpread?.home).odds), spreadVisita: dec(ult(o.pointSpread?.away).odds),
    total: o.overUnder ?? linea(o.total?.over),
    mas: dec(ult(o.total?.over).odds), menos: dec(ult(o.total?.under).odds),
    local: dec(ult(o.moneyline?.home).odds), visita: dec(ult(o.moneyline?.away).odds),
  };
}

export function partidoDe(ev) {
  const c = ev.competitions[0];
  const equipo = lado => {
    const t = c.competitors.find(x => x.homeAway === lado);
    const record = tipo => t.records?.find(r => r.type === tipo)?.summary ?? null;
    return {
      id: t.team.id, nombre: t.team.displayName, corto: t.team.shortDisplayName ?? t.team.displayName, abrev: t.team.abbreviation,
      logo: t.team.logo ?? null, color: color(t.team.color),
      record: record('total'), recordCasa: record('home'), recordFuera: record('road'),
      abridor: abridorDe(t),
      marcador: Number(t.score) || 0, periodos: (t.linescores ?? []).map(l => l.value),
      lideres: (t.leaders ?? []).map(l => {
        const x = l.leaders?.[0];
        return x && { categoria: l.abbreviation, id: x.athlete.id, nombre: x.athlete.displayName, foto: x.athlete.headshot ?? null, pos: x.athlete.position?.abbreviation ?? '', valor: x.displayValue };
      }).filter(Boolean),
      stats: Object.fromEntries((t.statistics ?? []).map(s => [s.name, s.displayValue])),
    };
  };
  return {
    id: ev.id, fecha: ev.date, estado: ev.status.type.state, detalle: ev.status.type.shortDetail,
    periodo: ev.status.period ?? 0, reloj: ev.status.clock ?? 0,
    semana: ev.week?.number ?? null, estadio: c.venue?.fullName ?? null, ciudad: c.venue?.address?.city ?? null,
    tv: c.broadcasts?.flatMap(b => b.names ?? []).join(', ') || null,
    local: equipo('home'), visita: equipo('away'), momios: momiosDe(c),
  };
}

export async function marcadores(deporte, desde, hasta, ttl = 10 * 60e3) {
  const { ruta } = DEPORTES[deporte];
  const fechas = [];
  for (let i = desde; i <= hasta; i++) fechas.push(fechaESPN(Date.now() + i * 864e5));
  const dias = await Promise.all(fechas.map(f => espn(`/site/v2/sports/${ruta}/scoreboard?dates=${f}&limit=100`, ttl)));
  const vistos = new Set();
  const partidos = dias.flatMap(d => d.events ?? []).filter(e => !vistos.has(e.id) && vistos.add(e.id)).map(partidoDe);
  return deporte === 'mlb' ? completarAbridores(partidos) : partidos;
}

// ---------- resumen de ESPN (lesiones, últimos 5, predictor, videos) ----------
function compactarResumen(j) {
  const num = x => (x == null ? null : Number(x));
  const pc = j.pickcenter?.[0];
  return {
    predictor: num(j.predictor?.homeTeam?.gameProjection),
    lesiones: (j.injuries ?? []).map(t => ({
      equipo: t.team?.id,
      lista: (t.injuries ?? []).map(i => ({
        id: i.athlete?.id, nombre: i.athlete?.displayName, pos: i.athlete?.position?.abbreviation ?? '',
        foto: i.athlete?.headshot?.href ?? null, estado: i.status, detalle: i.details?.type ?? '',
      })),
    })),
    ultimos: (j.lastFiveGames ?? []).map(t => ({
      equipo: t.team?.id,
      juegos: (t.events ?? []).slice(-5).map(e => ({ fecha: e.gameDate, rival: e.opponent?.abbreviation ?? '', logo: e.opponent?.logo ?? e.opponentLogo ?? null, res: e.gameResult, marcador: e.score, casa: e.atVs !== '@' })),
    })),
    videos: (j.videos ?? []).slice(0, 6).map(v => ({ titulo: v.headline, img: v.thumbnail, mp4: v.links?.source?.href ?? null, segundos: v.duration })).filter(v => v.mp4?.endsWith('.mp4')),
    noticias: (j.news?.articles ?? []).slice(0, 6).map(a => ({ titulo: a.headline, resumen: a.description ?? '', url: a.links?.web?.href ?? null, fecha: a.published })),
    cierre: pc ? { spread: num(pc.spread), total: num(pc.overUnder), local: dec(pc.homeTeamOdds?.moneyLine), visita: dec(pc.awayTeamOdds?.moneyLine) } : null,
    jugadores: (j.boxscore?.players ?? []).map(t => ({
      equipo: t.team?.id,
      grupos: (t.statistics ?? []).map(g => ({
        nombre: g.name ?? '', claves: g.keys ?? [], etiquetas: g.labels ?? [],
        filas: (g.athletes ?? []).map(a => ({ id: a.athlete?.id, nombre: a.athlete?.displayName, foto: a.athlete?.headshot?.href ?? null, stats: a.stats ?? [] })).filter(f => f.stats.length),
      })),
    })),
  };
}

export const resumen = (deporte, id, ttl = 30 * 60e3) =>
  memo(`dep-resumen:${deporte}:${id}:${ttl}`, ttl, () => espn(`/site/v2/sports/${DEPORTES[deporte].ruta}/summary?event=${id}`, ttl, compactarResumen));

// ---------- tablas ----------
export const tablas = deporte => memo(`dep-tabla:${deporte}`, 2 * 3600e3, async () => {
  const ruta = `/v2/sports/${DEPORTES[deporte].ruta}/standings`;
  let j = await espn(ruta, 2 * 3600e3);
  // en pretemporada la tabla nueva viene vacía: se usa la del año anterior
  const vacia = !(j.children ?? []).some(c => (c.standings?.entries ?? []).some(e => e.stats.some(x => x.name === 'wins' && x.value > 0)));
  if (vacia) j = await espn(`${ruta}?season=${new Date().getFullYear() - (new Date().getMonth() < 6 ? 1 : 0)}`, 24 * 3600e3);
  return (j.children ?? []).map(conf => {
    const entradas = conf.standings?.entries ?? (conf.children ?? []).flatMap(d => d.standings?.entries ?? []);
    const equipos = entradas.map(e => {
      const s = Object.fromEntries(e.stats.map(x => [x.name ?? x.type, x.value]));
      const texto = Object.fromEntries(e.stats.map(x => [x.name ?? x.type, x.displayValue ?? x.summary]));
      const otl = s.otLosses ?? 0;
      const pj = (s.wins ?? 0) + (s.losses ?? 0) + (s.ties ?? 0) + otl;
      return {
        id: e.team.id, nombre: e.team.displayName, abrev: e.team.abbreviation, logo: e.team.logos?.[0]?.href ?? null,
        pj, g: s.wins ?? 0, p: s.losses ?? 0, e: s.ties ?? 0, otl, pts: s.points ?? null,
        pct: s.winPercent ?? (pj ? (s.points ?? 0) / (2 * pj) : 0),
        pf: s.avgPointsFor ?? (pj ? s.pointsFor / pj : 0), pc: s.avgPointsAgainst ?? (pj ? s.pointsAgainst / pj : 0),
        pos: s.playoffSeed ?? null, racha: texto.streak ?? '', ultimos10: texto['Last Ten Games'] ?? '',
        casa: texto.Home ?? '', fuera: texto.Road ?? '',
      };
    }).sort((a, b) => b.pct - a.pct || (b.pf - b.pc) - (a.pf - a.pc));
    return { nombre: conf.name, equipos };
  });
});

const porEquipo = async deporte => new Map((await tablas(deporte)).flatMap(c => c.equipos).map(t => [t.id, t]));

// ---------- modelo ----------
// Puntos esperados solo con estadística: ataque propio + defensa rival, con localía.
export function puntosEstadistica(cfg, tl, tv, neutral = false) {
  const suave = (prom, n) => (prom * n + cfg.media * cfg.prior) / (n + cfg.prior);
  const [ol, dl] = [suave(tl?.pf || cfg.media, tl?.pj ?? 0), suave(tl?.pc || cfg.media, tl?.pj ?? 0)];
  const [ov, dv] = [suave(tv?.pf || cfg.media, tv?.pj ?? 0), suave(tv?.pc || cfg.media, tv?.pj ?? 0)];
  const casa = neutral ? 0 : cfg.localia;
  const local = ol + dv - cfg.media + casa / 2, visita = ov + dl - cfg.media - casa / 2;
  return { margen: local - visita, total: local + visita };
}

// Margen (local - visita) y total que reproducen lo que pagan las casas.
export function puntosMercado(cfg, m) {
  if (!m) return { margen: null, total: null };
  const margenes = [];
  if (m.spread != null) {
    const p = probCasa(m.spreadLocal, m.spreadVisita) ?? 0.5;
    margenes.push(-m.spread + cfg.sdMargen * phiInv(p));
  }
  const pml = probCasa(m.local, m.visita);
  if (pml != null && m.local && m.visita) margenes.push(cfg.sdMargen * phiInv(pml));
  return {
    margen: margenes.length ? margenes.reduce((a, b) => a + b, 0) / margenes.length : null,
    total: m.total != null ? m.total + cfg.sdTotal * phiInv(probCasa(m.mas, m.menos) ?? 0.5) : null,
  };
}

const mezclar = (casas, modelo, peso = PESO_CASAS) => (casas == null ? modelo : peso * casas + (1 - peso) * modelo);

const linea = x => (x > 0 ? `+${x}` : `${x}`);

// Todos los mercados del partido a partir del margen y total esperados.
export function mercadosPartido(cfg, partido, margen, total) {
  const L = partido.local.corto, V = partido.visita.corto, m = partido.momios;
  const out = [];
  const add = (grupo, mercado, prob, cuota = null) => out.push({ grupo, mercado, prob: acotar(prob, 0.001, 0.999), cuota });
  const gana = (mg, sd) => phi(mg / sd);
  const masDe = (media, sd, x) => 1 - phi((x - media) / sd);

  add('Ganador', `Gana ${L}`, gana(margen, cfg.sdMargen), m?.local ?? null);
  add('Ganador', `Gana ${V}`, gana(-margen, cfg.sdMargen), m?.visita ?? null);

  const spread = m?.spread ?? -media5(margen);
  for (const d of cfg.altSpread) {
    const s = spread + d; // hándicap del local
    add('Hándicap (spread)', `${L} ${linea(s)}`, phi((margen + s) / cfg.sdMargen), d === 0 ? m?.spreadLocal ?? null : null);
    add('Hándicap (spread)', `${V} ${linea(-s)}`, phi((-margen - s) / cfg.sdMargen), d === 0 ? m?.spreadVisita ?? null : null);
  }

  const tot = m?.total ?? media5(total);
  for (const d of cfg.altTotal) {
    const x = tot + d, p = masDe(total, cfg.sdTotal, x);
    add('Puntos totales', `Más de ${x} puntos`, p, d === 0 ? m?.mas ?? null : null);
    add('Puntos totales', `Menos de ${x} puntos`, 1 - p, d === 0 ? m?.menos ?? null : null);
  }

  for (const [nombre, pts] of [[L, (total + margen) / 2], [V, (total - margen) / 2]]) {
    const base = media5(pts);
    for (const d of [-cfg.sdEquipo / 2, 0, cfg.sdEquipo / 2]) {
      const x = media5(base + d), p = masDe(pts, cfg.sdEquipo, x);
      add('Puntos por equipo', `${nombre} más de ${x} puntos`, p);
      add('Puntos por equipo', `${nombre} menos de ${x} puntos`, 1 - p);
    }
  }

  for (const [grupo, sufijo, f] of [['1ª mitad', '1ª mitad', cfg.f1], ['1er cuarto', '1er cuarto', cfg.q1]]) {
    const mg = margen * f, tg = total * f, sdM = cfg.sdMargen * Math.sqrt(f), sdT = cfg.sdTotal * Math.sqrt(f);
    add(grupo, `${L} gana la ${sufijo}`.replace('la 1er', 'el 1er'), gana(mg, sdM));
    add(grupo, `${V} gana la ${sufijo}`.replace('la 1er', 'el 1er'), gana(-mg, sdM));
    const x = media5(tg), p = masDe(tg, sdT, x);
    add(grupo, `Más de ${x} puntos en ${sufijo}`, p);
    add(grupo, `Menos de ${x} puntos en ${sufijo}`, 1 - p);
  }

  for (const [nombre, mg] of [[L, margen], [V, -margen]]) {
    for (const [a, b] of cfg.bandas) {
      const p = masDe(mg, cfg.sdMargen, a - 0.5) - (b === 99 ? 0 : masDe(mg, cfg.sdMargen, b + 0.5));
      add('Margen de victoria', b === 99 ? `${nombre} gana por ${a} o más` : `${nombre} gana por ${a} a ${b}`, p);
    }
  }
  return out;
}

const FUERA = /^(out|injured reserve|ir|doubtful|suspension|suspended|\d+-day[- ]il|il\d*)$/i;
const pct = p => `${Math.round(p * 100)}%`;

// Lo que se muestra como "lo más recomendable" del partido, con su razón, y los parlays del mismo partido.
export function analisisPartido(partido, mercadosLista, ctx) {
  const { margen, total, tl, tv, lesiones, unidad = 'puntos' } = ctx;
  const L = partido.local, V = partido.visita;
  const fav = margen >= 0 ? L : V;
  const fuertes = [], alertas = [];
  if (tl?.pj && tv?.pj) {
    fuertes.push(`${L.nombre}: ${tl.g}-${tl.p}, anota ${tl.pf.toFixed(1)} y recibe ${tl.pc.toFixed(1)} por partido.`);
    fuertes.push(`${V.nombre}: ${tv.g}-${tv.p}, anota ${tv.pf.toFixed(1)} y recibe ${tv.pc.toFixed(1)} por partido.`);
  }
  if (partido.momios) fuertes.push(`${partido.momios.casa} pone a ${fav.nombre} como favorito; el modelo espera ganar por ${Math.abs(margen).toFixed(1)} y ${total.toFixed(1)} ${unidad} en total.`);
  else alertas.push('Todavía no hay momios de casa: las probabilidades salen solo de la estadística.');
  for (const equipo of [L, V]) {
    const bajas = (lesiones?.find(x => x.equipo === equipo.id)?.lista ?? []).filter(j => FUERA.test(j.estado));
    if (bajas.length) alertas.push(`${equipo.nombre} sin ${bajas.slice(0, 5).map(j => j.nombre).join(', ')}${bajas.length > 5 ? ` y ${bajas.length - 5} más` : ''}.`);
  }
  const razonDe = x => {
    if (x.grupo === 'Ganador') return `Las casas y la estadística ven ${pct(x.prob)} para este resultado.`;
    if (x.grupo === 'Puntos totales' || x.grupo.startsWith('Total de')) return `Se esperan ${total.toFixed(1)} ${unidad} en total.`;
    if (x.grupo === 'Hándicap (spread)') return `Margen esperado: ${fav.nombre} por ${Math.abs(margen).toFixed(1)}.`;
    const d = unidad === 'puntos' ? 0 : 1;
    return `Marcador esperado ${((total + margen) / 2).toFixed(d)}-${((total - margen) / 2).toFixed(d)}.`;
  };
  const cabe = compatibles(partido, { margen, total, sdMargen: ctx.sdMargen, sdTotal: ctx.sdTotal });
  return armarResumen(partido, mercadosLista, { fuertes, alertas, razonDe, hayMomios: Boolean(partido.momios), cabe });
}

// Partido + todo su análisis.
export async function analizarPartido(deporte, partido, tabla) {
  const cfg = DEPORTES[deporte];
  const [res, mapa] = await Promise.all([resumen(deporte, partido.id).catch(() => null), tabla ?? porEquipo(deporte)]);
  const tl = mapa.get(partido.local.id), tv = mapa.get(partido.visita.id);
  // en partidos ya jugados el scoreboard quita los momios: se usan los de cierre del resumen
  const momios = partido.momios ?? (res?.cierre ? { casa: 'Cierre', ...res.cierre } : null);
  const p = { ...partido, momios };
  const kalshi = p.estado === 'pre' ? await probMercado(deporte, p.local.nombre, p.visita.nombre, p.fecha).catch(() => null) : null;
  const m = cfg.modelo === 'goles' ? modelarGoles(cfg, p, tl, tv, kalshi) : modelarPuntos(cfg, p, tl, tv, res, kalshi);
  const { margen, total, lista } = m;
  const analisis = analisisPartido(p, lista, { margen, total, tl, tv, lesiones: res?.lesiones, unidad: cfg.unidad, sdMargen: cfg.modelo === 'goles' ? 0 : cfg.sdMargen, sdTotal: cfg.sdTotal });
  return {
    ...p, deporte, titulo: `${p.visita.nombre} @ ${p.local.nombre}`,
    esperado: { local: redondear((total + margen) / 2, 1), visita: redondear((total - margen) / 2, 1), margen: redondear(margen, 1), total: redondear(total, 1) },
    ganador: m.ganador,
    fuentes: m.fuentes,
    mercados: lista,
    soloEstadistica: m.soloEstadistica,
    estadisticas: { local: tl ?? null, visita: tv ?? null },
    resumen: analisis,
    res,
  };
}

function modelarPuntos(cfg, p, tl, tv, res, kalshi) {
  const propia = puntosEstadistica(cfg, tl, tv);
  // Segunda opinión estadística: el predictor de ESPN (BPI/FPI), promediado con nuestro margen.
  const predictor = res?.predictor > 0 ? res.predictor / 100 : null;
  const estadistica = { total: propia.total, margen: predictor ? (propia.margen + cfg.sdMargen * phiInv(predictor)) / 2 : propia.margen };
  const casas = puntosMercado(cfg, p.momios);
  // segunda fuente de mercado: se promedia con las casas
  const margenK = kalshi == null ? null : cfg.sdMargen * phiInv(kalshi);
  if (margenK != null) casas.margen = casas.margen == null ? margenK : (casas.margen + margenK) / 2;
  const margen = mezclar(casas.margen, estadistica.margen, cfg.peso);
  const total = mezclar(casas.total, estadistica.total, cfg.peso);
  return {
    margen, total,
    ganador: { local: phi(margen / cfg.sdMargen), visita: phi(-margen / cfg.sdMargen) },
    fuentes: { casas: casas.margen == null ? null : phi(casas.margen / cfg.sdMargen), propia: phi(propia.margen / cfg.sdMargen), espn: predictor, kalshi },
    lista: mercadosPartido(cfg, p, margen, total),
    soloEstadistica: mercadosPartido(cfg, p, propia.margen, propia.total),
  };
}

// Para la lista: sin lo pesado (todos los mercados, boxscore, videos).
const compacto = ({ mercados: _m, soloEstadistica: _s, res, ...p }) => ({ ...p, bajas: (res?.lesiones ?? []).reduce((a, t) => a + t.lista.filter(j => FUERA.test(j.estado)).length, 0) });

export const lista = (deporte, dias) => memo(`dep-lista:${deporte}:${dias}`, 5 * 60e3, async () => {
  const [todos, mapa] = await Promise.all([marcadores(deporte, -1, dias), porEquipo(deporte)]);
  const proximos = todos.filter(p => p.estado === 'pre').sort((a, b) => a.fecha.localeCompare(b.fecha));
  const analizados = await Promise.all(proximos.map(p => analizarPartido(deporte, p, mapa)));
  const paraParlay = analizados.map(a => {
    const conMomio = a.mercados.filter(x => x.cuota);
    const probs = Object.fromEntries(conMomio.map(x => [x.mercado, x.prob]));
    const mercado = {}, modelo = {};
    for (const x of conMomio) {
      const base = a.soloEstadistica.find(y => y.mercado === x.mercado);
      mercado[x.mercado] = { cuota: x.cuota, prob: 0.955 / x.cuota };
      modelo[x.mercado] = base?.prob ?? x.prob;
    }
    return { id: a.id, titulo: a.titulo, probs, modelo, mercado };
  });
  const parlays = armarParlays(paraParlay);
  const conFecha = pl => pl && { ...pl, piernas: pl.piernas.map(x => ({ ...x, fecha: analizados.find(a => a.id === x.partidoId)?.fecha })) };
  // sin juegos a la vista (fuera de temporada o descanso): se avisa cuándo vuelven
  let proximo = null;
  if (!proximos.length) {
    const s = await espn(`/site/v2/sports/${DEPORTES[deporte].ruta}/scoreboard`, 6 * 3600e3).catch(() => null);
    proximo = (s?.events ?? []).map(e => e.date).filter(f => new Date(f) > Date.now()).sort()[0] ?? null;
  }
  return {
    proximo,
    deporte: DEPORTES[deporte].nombre, actualizado: new Date().toISOString(),
    partidos: analizados.map(compacto),
    parlays: { masProbable: conFecha(parlays.masProbable), conValor: conFecha(parlays.conValor) },
  };
});

// ---------- en vivo ----------
export function probVivo(cfg, partido, margenPrevio, totalPrevio) {
  const jugados = Math.max(0, (partido.periodo - 1) * cfg.porCuarto + (cfg.porCuarto - partido.reloj / 60));
  const queda = acotar((cfg.minutos - jugados) / cfg.minutos, 0.01, 1);
  const dif = partido.local.marcador - partido.visita.marcador;
  const margenFinal = dif + margenPrevio * queda;
  const local = phi(margenFinal / (cfg.sdMargen * Math.sqrt(queda)));
  return { local, visita: 1 - local, totalProyectado: redondear(partido.local.marcador + partido.visita.marcador + totalPrevio * queda, 1), margenProyectado: redondear(margenFinal, 1), queda };
}

export const enVivo = deporte => memo(`dep-vivo:${deporte}`, 45e3, async () => {
  const todos = await marcadores(deporte, -1, 0, 45e3);
  const vivos = todos.filter(p => p.estado === 'in');
  if (!vivos.length) return [];
  const mapa = await porEquipo(deporte);
  return Promise.all(vivos.map(async p => {
    const a = await analizarPartido(deporte, p, mapa);
    const cfg = DEPORTES[deporte];
    return { ...compacto(a), vivo: (cfg.modelo === 'goles' ? vivoGoles : probVivo)(cfg, p, a.esperado.margen, a.esperado.total) };
  }));
});

// ---------- resultados recientes ----------
export const pasadas = deporte => memo(`dep-pasadas:${deporte}`, 10 * 60e3, async () => {
  const atras = deporte === 'nfl' ? -7 : -2;
  const [todos, mapa] = await Promise.all([marcadores(deporte, atras, 0), porEquipo(deporte)]);
  const terminados = todos.filter(p => p.estado === 'post').sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 20);
  const partidos = await Promise.all(terminados.map(async p => {
    const res = await resumen(deporte, p.id).catch(() => null);
    const c = res?.cierre;
    const pl = c ? probCasa(c.local, c.visita) : null;
    const favorito = pl == null || !c.local || !c.visita ? null : pl >= 0.5 ? 'local' : 'visita';
    const gano = p.local.marcador > p.visita.marcador ? 'local' : 'visita';
    const sumaTotal = p.local.marcador + p.visita.marcador;
    return {
      ...p, deporte, cierre: c, favorito, acerto: favorito ? favorito === gano : null,
      totalRes: c?.total ? (sumaTotal > c.total ? 'Más' : sumaTotal < c.total ? 'Menos' : 'Exacto') : null,
    };
  }));
  return { partidos };
});

export { porEquipo, FUERA };
