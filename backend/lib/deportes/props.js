// Líneas por jugador ("más o menos", como en Draftea) para NBA y NFL.
// La línea y el momio son de DraftKings. Con momio, la probabilidad sale de lo que paga la casa,
// corregida por su sesgo (ver CALIBRADO); las estadísticas del jugador se muestran pero no la mueven,
// porque al medirlas contra líneas reales no mejoraban nada.
import { memo } from '../datos.js';
import { espn, core, lesionesSleeper } from './fuentes.js';
import { DEPORTES, FUERA } from './equipos.js';
import { acotar, media5, probCasa, promedio, desviacion, probMasConteo, phi, redondear } from './mate.js';

// ---------- catálogo ----------
const num = x => Number(String(x ?? '').split('-')[0]) || 0; // "3-7" (metidos-intentados) -> 3
const s = (...claves) => g => claves.reduce((a, c) => a + num(g[c]), 0);
const dobles = g => ['points', 'totalRebounds', 'assists', 'steals', 'blocks'].filter(c => num(g[c]) >= 10).length;
const TRIPLES = 'threePointFieldGoalsMade-threePointFieldGoalsAttempted';
const GOLES = 'fieldGoalsMade-fieldGoalAttempts';
const EXTRAS = 'extraPointsMade-extraPointAttempts';

// béisbol: la ESPN da entradas lanzadas como "6.1" (6 entradas y 1 out)
const outs = g => { const [e, f] = String(g.innings ?? '0').split('.'); return Number(e) * 3 + Number(f ?? 0); };
const sencillos = g => num(g.hits) - num(g.doubles) - num(g.triples) - num(g.homeRuns);
const bases = g => num(g.hits) + num(g.doubles) + 2 * num(g.triples) + 3 * num(g.homeRuns);

// tipo -> [etiqueta, cómo se saca del partido, distribución]
export const TIPOS = {
  nba: {
    'Total Points': ['Puntos', s('points')],
    'Total Rebounds': ['Rebotes', s('totalRebounds')],
    'Total Assists': ['Asistencias', s('assists')],
    'Total 3-Point Field Goals': ['Triples metidos', s(TRIPLES)],
    'Total Points, Rebounds, and Assists': ['Puntos + Reb + Ast', s('points', 'totalRebounds', 'assists')],
    'Total Points and Rebounds': ['Puntos + Rebotes', s('points', 'totalRebounds')],
    'Total Points and Assists': ['Puntos + Asistencias', s('points', 'assists')],
    'Total Assists and Rebounds': ['Rebotes + Asistencias', s('totalRebounds', 'assists')],
    'Total Steals': ['Robos', s('steals')],
    'Total Blocks': ['Tapones', s('blocks')],
    'To Record a Double Double': ['Doble-doble', g => (dobles(g) >= 2 ? 1 : 0), 'si'],
    'To Record a Triple Double': ['Triple-doble', g => (dobles(g) >= 3 ? 1 : 0), 'si'],
  },
  nfl: {
    'Total Passing Yards (incl. overtime)': ['Yardas por pase', s('passingYards'), 'yardas'],
    'Total Passing Touchdowns (incl. overtime)': ['Pases de touchdown', s('passingTouchdowns')],
    'Total Pass Completions (incl. overtime)': ['Pases completos', s('completions')],
    'Total Passing Attempts (incl. overtime)': ['Intentos de pase', s('passingAttempts')],
    'Total Passing Interceptions (incl. overtime)': ['Intercepciones lanzadas', s('interceptions')],
    'Longest Passing Completion (incl. overtime)': ['Pase completo más largo', s('longPassing'), 'yardas'],
    'Total Passing Plus Rushing Yards (incl. overtime)': ['Yardas pase + carrera', s('passingYards', 'rushingYards'), 'yardas'],
    'Total Rushing Yards (incl. overtime)': ['Yardas por carrera', s('rushingYards'), 'yardas'],
    'Total Carries (incl. overtime)': ['Acarreos', s('rushingAttempts')],
    'Longest Rush (incl. overtime)': ['Carrera más larga', s('longRushing'), 'yardas'],
    'Total Receiving Yards (incl. overtime)': ['Yardas por recepción', s('receivingYards'), 'yardas'],
    'Total Receptions (incl. overtime)': ['Recepciones', s('receptions')],
    'Longest Reception (incl. overtime)': ['Recepción más larga', s('longReception'), 'yardas'],
    'Total Rushing Plus Receiving Yards (incl. overtime)': ['Yardas carrera + recepción', s('rushingYards', 'receivingYards'), 'yardas'],
    'Total Kicking Points (incl. overtime)': ['Puntos de pateo', s('totalKickingPoints')],
    'Total Field Goals Made (incl. overtime)': ['Goles de campo', s(GOLES)],
    'Total Extra Points Made (incl. overtime)': ['Puntos extra', s(EXTRAS)],
    'Total Tackles Plus Assists (incl. overtime)': ['Tacleadas + asistencias', s('totalTackles')],
    'Total Tackles (incl. overtime)': ['Tacleadas solo', s('soloTackles')],
    'Total Assists (incl. overtime)': ['Asistencias de tacleada', s('assistTackles')],
    'Total Sacks (incl. overtime)': ['Capturas (sacks)', s('sacks')],
    'Anytime Touchdown Scorer': ['Anota touchdown', s('rushingTouchdowns', 'receivingTouchdowns'), 'si'],
    'Player to score 2 or more touchdowns': ['2+ touchdowns', g => (s('rushingTouchdowns', 'receivingTouchdowns')(g) >= 2 ? 1 : 0), 'si'],
  },
  nhl: {
    'Total Points': ['Puntos (gol + asistencia)', s('points')],
    'Total Assists': ['Asistencias', s('assists')],
    'Total Shots on Goal': ['Tiros a gol', s('shotsTotal')],
    'Total Saves': ['Atajadas del portero', s('saves')],
    'Anytime Goalscorer': ['Anota gol', s('goals'), 'si'],
    'To Score 2+ Goals': ['2+ goles', g => (num(g.goals) >= 2 ? 1 : 0), 'si'],
  },
  mlb: {
    'Total Hits': ['Hits', s('hits')],
    'Total Bases': ['Bases totales', bases],
    'Total RBIs': ['Carreras impulsadas', s('RBIs')],
    'Total Runs Scored': ['Carreras anotadas', s('runs')],
    'Total Hits + Runs + RBIs': ['Hits + carreras + impulsadas', s('hits', 'runs', 'RBIs')],
    'Home Runs Milestones': ['Pega jonrón', s('homeRuns'), 'si'],
    'Total Singles Hit': ['Sencillos', sencillos],
    'Total Doubles Hit': ['Dobles', s('doubles')],
    'Total Stolen Bases': ['Bases robadas', s('stolenBases')],
    'Total Walks (Batter)': ['Bases por bolas', s('walks')],
    'Total Strikeouts': ['Ponches del pitcher', s('strikeouts')],
    'Total Outs Recorded': ['Outs del pitcher', outs],
    'Total Hits Allowed': ['Hits permitidos', s('hits')],
    'Earned Runs Allowed': ['Carreras limpias permitidas', s('earnedRuns')],
    'Total Walks Allowed': ['Bases por bolas permitidas', s('walks')],
  },
};

// Las líneas "X+ o más" se cuelgan de su estadística.
const ESCALERAS = {
  'Points Milestones': 'Total Points',
  'Rebounds Milestones': 'Total Rebounds',
  'Assists Milestones': 'Total Assists',
  '3-Point Field Goals Milestones': 'Total 3-Point Field Goals',
  'Steals Milestones': 'Total Steals',
  'Blocks Milestones': 'Total Blocks',
  'Points + Assists + Rebounds Milestones': 'Total Points, Rebounds, and Assists',
  'Points + Rebounds Milestones': 'Total Points and Rebounds',
  'Points + Assists Milestones': 'Total Points and Assists',
  'Passing Yards Milestones': 'Total Passing Yards (incl. overtime)',
  'Passing Touchdown Milestones': 'Total Passing Touchdowns (incl. overtime)',
  'Rushing Yards Milestones': 'Total Rushing Yards (incl. overtime)',
  'Receiving Yards Milestones': 'Total Receiving Yards (incl. overtime)',
  'Rushing + Receiving Yards Milestones': 'Total Rushing Plus Receiving Yards (incl. overtime)',
  'Shots on Goal Milestones': 'Total Shots on Goal',
  'Goalkeeper Saves Milestones': 'Total Saves',
  'Hits Milestones': 'Total Hits',
  'Strikeouts Thrown Milestones': 'Total Strikeouts',
  'Total Bases Milestones': 'Total Bases',
  'RBIs Milestones': 'Total RBIs',
  'Runs Milestones': 'Total Runs Scored',
  'Singles Milestones': 'Total Singles Hit',
  'Doubles Milestones': 'Total Doubles Hit',
  'Stolen Bases Milestones': 'Total Stolen Bases',
  'Walks (Batter) Milestones': 'Total Walks (Batter)',
  'Hits + Runs + RBIs Milestones': 'Total Hits + Runs + RBIs',
};

// figuras a mostrar cuando la casa aún no publica líneas
const SIN_CASA = {
  nba: ['Total Points', 'Total Rebounds', 'Total Assists', 'Total 3-Point Field Goals'],
  nfl: ['Total Passing Yards (incl. overtime)', 'Total Rushing Yards (incl. overtime)', 'Total Receiving Yards (incl. overtime)'],
  nhl: ['Total Points', 'Total Assists', 'Total Shots on Goal', 'Anytime Goalscorer'],
  mlb: ['Total Hits', 'Total Bases', 'Total RBIs', 'Home Runs Milestones'],
};

const refId = (ref, que) => ref?.$ref?.match(new RegExp(`/${que}/(\\d+)`))?.[1] ?? null;

function compactarLineas(j) {
  return {
    paginas: j.pageCount ?? 1,
    items: (j.items ?? []).map(x => ({
      tipo: x.type?.name, jugador: refId(x.athlete, 'athletes'), equipo: refId(x.team, 'teams'),
      linea: x.current?.target?.value ?? null,
      cuota: Number(x.odds?.decimal?.value) || null,
    })),
  };
}

export async function lineas(deporte, id) {
  const [dep, liga] = DEPORTES[deporte].ruta.split('/');
  const ruta = p => `/${dep}/leagues/${liga}/events/${id}/competitions/${id}/odds/100/propBets?limit=1000&page=${p}`;
  const primera = await core(ruta(1), 15 * 60e3, compactarLineas);
  const resto = await Promise.all(Array.from({ length: Math.min(primera.paginas, 4) - 1 }, (_, i) => core(ruta(i + 2), 15 * 60e3, compactarLineas)));
  return [primera, ...resto].flatMap(x => x.items);
}

// ---------- jugadores ----------
export const plantilla = (deporte, equipo) => espn(`/site/v2/sports/${DEPORTES[deporte].ruta}/teams/${equipo}/roster`, 6 * 3600e3, j =>
  (j.athletes ?? []).flatMap(a => a.items ?? [a]).map(a => ({
    id: String(a.id), nombre: a.displayName, pos: a.position?.abbreviation ?? '', numero: a.jersey ?? '',
    foto: a.headshot?.href ?? null, edad: a.age ?? null,
    lesion: a.injuries?.[0]?.status ?? null,
  })));

// Partidos de temporada regular y playoffs del jugador, del más reciente al más viejo.
export const historial = (deporte, id) => espn(`/common/v3/sports/${DEPORTES[deporte].ruta}/athletes/${id}/gamelog`, 3 * 3600e3, j => {
  const juegos = (j.seasonTypes ?? [])
    .filter(t => !/preseason|pre-season/i.test(t.displayName))
    .flatMap(t => (t.categories ?? []).flatMap(c => c.events ?? []))
    .map(e => {
      const info = j.events?.[e.eventId] ?? {};
      return {
        fecha: info.gameDate, rival: info.opponent?.abbreviation ?? '', casa: info.atVs !== '@',
        res: info.gameResult ?? '',
        g: Object.fromEntries((j.names ?? []).map((n, i) => [n, e.stats[i]])),
      };
    })
    .filter(x => x.fecha)
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  return juegos;
}).catch(() => []);

// ---------- modelo ----------
export function probMas(dist, media, desv, linea) {
  if (dist === 'yardas') return 1 - phi((linea - media) / Math.max(desv, 0.35 * media, 3));
  const dispersion = media > 0 ? Math.max((0.9 * desv * desv) / media, 1.05) : 1.05;
  return probMasConteo(media, dispersion, linea);
}

// Media que hace que P(más de la línea) sea la que paga la casa.
function mediaDeMercado(dist, desv, linea, p) {
  let a = 0.01, b = Math.max(linea * 3 + 10, 20);
  for (let i = 0; i < 28; i++) {
    const m = (a + b) / 2;
    // la desviación se mueve con la media para que la varianza relativa se conserve
    if (probMas(dist, m, desv, linea) < p) a = m; else b = m;
  }
  return (a + b) / 2;
}

// Ajustado con ~44,000 líneas reales de dos lados y ~60,000 de un lado (calibracion/lineas-ajustar.js).
// Cada par [a, b] corrige así: p = logística(a + b * logit(probabilidad de la casa)).
//   dos: líneas con "más" y "menos"; escalera: "X o más"; si: "anota", "doble-doble", etc.
export const CALIBRADO = {
  nba: { dos: [-0.032, 1.135], escalera: [-0.129, 0.914], si: [0.016, 1.23] },
  nhl: { dos: [0, 1.1], escalera: [-0.174, 1], si: [-0.109, 1.04] },
  mlb: { dos: [-0.057, 1.096], escalera: [-0.211, 1.094], si: [0.091, 1.167] },
};
// NFL: ESPN publica la línea sin momio. Se usa cuántas veces sale el "más" en cada tipo (logit).
const NFL_BASE = -0.1;
const NFL_SESGO = {
  'Total Passing Touchdowns (incl. overtime)': -0.18, 'Total Rushing Yards (incl. overtime)': -0.16,
  'Longest Rush (incl. overtime)': -0.15, 'Total Sacks (incl. overtime)': -0.37,
  'Total Tackles Plus Assists (incl. overtime)': -0.14, 'Total Carries (incl. overtime)': -0.17,
};
const corregir = (p, [a, b]) => {
  const x = acotar(p, 0.004, 0.98);
  return 1 / (1 + Math.exp(-(a + b * Math.log(x / (1 - x)))));
};
const unLado = (deporte, clase, cuota) => (cuota > 1 && CALIBRADO[deporte] ? corregir(1 / cuota, CALIBRADO[deporte][clase]) : null);

// Media ponderada: temporada, últimos 10 y últimos 5. Calibrado con ~10,000 casos de NBA y NHL
// (calibracion/props.js): la temporada completa predice mejor que la racha reciente.
export const esperadoDe = v => (v.length ? 0.6 * promedio(v) + 0.28 * promedio(v.slice(0, 10)) + 0.12 * promedio(v.slice(0, 5)) : null);
const aciertos = (v, linea, n) => {
  const x = v.slice(0, n);
  return [x.filter(y => y > linea).length, x.length];
};

// Una línea de un jugador con probabilidad, promedios y lo que hizo en sus últimos partidos.
export function evaluarLinea({ deporte = 'nba', tipo, etiqueta, valor, dist = 'conteo', juegos, lados, escalera = [] }) {
  const v = juegos.map(x => valor(x.g));
  const ultimos = juegos.slice(0, 10).map(x => ({ v: valor(x.g), rival: x.rival, casa: x.casa, fecha: x.fecha }));
  const base = {
    tipo, etiqueta, partidos: v.length, promedio: redondear(promedio(v), 1),
    l5: redondear(promedio(v.slice(0, 5)), 1), l10: redondear(promedio(v.slice(0, 10)), 1), ultimos,
  };
  if (dist === 'si') {
    const cuota = lados[0]?.cuota ?? null;
    // sin momio: frecuencia del jugador suavizada (con pocos partidos no se va a 0 ni a 100%).
    // "2+ touchdowns" es raro y necesita más suavizado.
    const [mas, total] = tipo === 'Player to score 2 or more touchdowns' ? [0.25, 8] : [0.5, 3];
    const propia = v.length ? (v.filter(x => x > 0).length + mas) / (v.length + total) : null;
    const prob = acotar(unLado(deporte, 'si', cuota) ?? propia ?? 0.05, 0.003, 0.97);
    return { ...base, linea: 0.5, soloSi: true, probMas: prob, probMenos: 1 - prob, cuotaMas: cuota, cuotaMenos: null, hit: { l5: aciertos(v, 0.5, 5), l10: aciertos(v, 0.5, 10), temporada: aciertos(v, 0.5, v.length) }, escalera: [] };
  }
  const propia = esperadoDe(v);
  const desv = v.length >= 3 ? desviacion(v) : null;
  const principal = lados[0];
  const linea = principal?.linea ?? (propia != null ? media5(Math.max(propia - 0.5, 0)) : null);
  if (linea == null) return null;
  const desvUsada = desv ?? Math.sqrt(Math.max(propia ?? linea, 1) * 1.5);
  const cuotaMas = lados[0]?.cuota ?? null, cuotaMenos = lados[1]?.cuota ?? null;
  // con línea: manda la casa. Sin momio (NFL), lo que suele salir en ese tipo. Sin línea: la estadística.
  let p = null;
  if (principal) {
    const pCasa = probCasa(cuotaMas, cuotaMenos);
    if (deporte === 'nfl' && pCasa == null) p = corregir(0.5, [NFL_SESGO[tipo] ?? NFL_BASE, 1]);
    else p = corregir(pCasa ?? 0.5, CALIBRADO[deporte]?.dos ?? [0, 1]);
  }
  // media que corresponde a esa probabilidad (para las escaleras sin momio y el "esperado")
  const media = p == null ? propia : mediaDeMercado(dist, desvUsada, linea, p);
  p = acotar(p ?? probMas(dist, media, desvUsada, linea), 0.005, 0.995);
  return {
    ...base, linea, esperado: redondear(media, 1), sinLineaDeCasa: !principal,
    probMas: p, probMenos: 1 - p, cuotaMas, cuotaMenos,
    hit: { l5: aciertos(v, linea, 5), l10: aciertos(v, linea, 10), temporada: aciertos(v, linea, v.length) },
    escalera: escalera
      .filter(e => e.linea > 0)
      .sort((a, b) => a.linea - b.linea)
      .map(e => ({ n: e.linea, cuota: e.cuota, prob: acotar(unLado(deporte, 'escalera', e.cuota) ?? probMas(dist, media, desvUsada, e.linea - 0.5), 0.003, 0.995), hit: aciertos(v, e.linea - 0.5, 10) })),
  };
}

// Junta las filas sueltas de la casa: { jugador: { tipo: { lados: [más, menos], escalera } } }
export function agrupar(deporte, items) {
  const tipos = TIPOS[deporte];
  const out = {};
  for (const x of items) {
    if (!x.jugador) continue;
    const tipo = ESCALERAS[x.tipo] ?? x.tipo;
    if (!tipos[tipo]) continue;
    if (tipos[tipo][2] === 'si' && x.linea > 1) continue; // "anota / pega" es la línea de 1 o más
    const m = (((out[x.jugador] ??= {})[tipo] ??= { lados: [], escalera: [] }));
    if (ESCALERAS[x.tipo]) m.escalera.push(x);
    // DraftKings publica primero el "más" y después el "menos" de la misma línea
    else if (m.lados.length < 2 && (!m.lados.length || m.lados[0].linea === x.linea)) m.lados.push(x);
  }
  return out;
}

// Todos los jugadores con línea de un partido.
export async function propsPartido(deporte, partido) {
  const equipos = [partido.local, partido.visita];
  const [items, plantillas, sleeper] = await Promise.all([
    lineas(deporte, partido.id).catch(() => []),
    Promise.all(equipos.map(e => plantilla(deporte, e.id).catch(() => []))),
    lesionesSleeper(deporte),
  ]);
  const porId = new Map();
  plantillas.forEach((lista, i) => lista.forEach(j => porId.set(j.id, { ...j, equipoId: equipos[i].id, equipo: equipos[i].abrev, logo: equipos[i].logo })));
  const grupos = agrupar(deporte, items);

  // Si la casa aún no publica líneas, se muestran las figuras de cada equipo con líneas del modelo.
  const sinCasa = !Object.keys(grupos).length;
  if (sinCasa) {
    const tipos = SIN_CASA[deporte];
    for (const e of equipos) {
      for (const lider of e.lideres ?? []) {
        if (porId.has(lider.id)) grupos[lider.id] = Object.fromEntries(tipos.map(t => [t, { lados: [], escalera: [] }]));
      }
    }
  }

  const jugadores = await Promise.all(Object.entries(grupos).map(async ([id, mercados]) => {
    const info = porId.get(id);
    if (!info) return null;
    const juegos = await historial(deporte, id);
    const lista = Object.entries(mercados).map(([tipo, m]) => {
      const [etiqueta, valor, dist] = TIPOS[deporte][tipo];
      return evaluarLinea({ deporte, tipo, etiqueta, valor, dist, juegos, lados: m.lados, escalera: m.escalera });
    }).filter(x => x && (!sinCasa || x.promedio > 0.5));
    if (!lista.length) return null;
    const lesion = sleeper[id]?.estado ?? info.lesion;
    const orden = Object.keys(TIPOS[deporte]);
    lista.sort((a, b) => orden.indexOf(a.tipo) - orden.indexOf(b.tipo));
    return { ...info, lesion, fuera: Boolean(lesion && FUERA.test(lesion)), mercados: lista };
  }));

  const peso = j => j.mercados.find(m => ['Total Shots on Goal', 'Total Points', 'Total Bases', 'Total Strikeouts'].includes(m.tipo) || /Yards/.test(m.tipo))?.linea ?? 0;
  return {
    sinLineas: sinCasa,
    jugadores: jugadores.filter(Boolean).sort((a, b) => peso(b) - peso(a)),
    lineasEquipo: items.filter(x => !x.jugador && x.cuota),
  };
}

// Las mejores selecciones por jugador: probables pero que todavía pagan algo.
export function mejoresProps(partido, jugadores, max = 12) {
  const todas = [];
  for (const j of jugadores) {
    if (j.fuera) continue;
    for (const m of j.mercados) {
      // sin línea de la casa, pocos partidos o el jugador casi no está participando: no se recomienda
      if (m.sinLineaDeCasa || m.partidos < 5 || !(m.l5 > 0) || m.etiqueta.startsWith('Capturas')) continue;
      for (const lado of ['Mas', 'Menos']) {
        const prob = m[`prob${lado}`], cuota = m[`cuota${lado}`];
        if (m.soloSi && lado === 'Menos') continue;
        if (prob < 0.56 || prob > 0.85 || (cuota && cuota < 1.25)) continue;
        const [si, de] = m.hit.l10;
        const historico = lado === 'Mas' ? si / de : 1 - si / de;
        if (historico < 0.5) continue; // que sus últimos partidos no digan lo contrario
        const texto = m.soloSi ? `${j.nombre}: ${m.etiqueta}` : `${j.nombre} ${lado === 'Mas' ? 'más' : 'menos'} de ${m.linea} ${m.etiqueta.toLowerCase()}`;
        todas.push({
          partidoId: partido.id, partido: partido.titulo, fecha: partido.fecha,
          jugadorId: j.id, jugador: j.nombre, foto: j.foto, equipo: j.equipo, etiqueta: m.etiqueta,
          mercado: texto, prob, cuota, historico, racha: `${lado === 'Mas' ? si : de - si} de ${de}`, promedio: m.soloSi ? null : m.l10,
          nota: prob + historico * 0.05 + (cuota ? 0.03 : 0), // manda la probabilidad; la racha casi no predice
        });
      }
    }
  }
  const usados = new Set();
  return todas.sort((a, b) => b.nota - a.nota).filter(x => !usados.has(x.jugadorId) && usados.add(x.jugadorId)).slice(0, max);
}

export const propsDe = (deporte, partido) => memo(`dep-props:${deporte}:${partido.id}`, 10 * 60e3, () => propsPartido(deporte, partido));
