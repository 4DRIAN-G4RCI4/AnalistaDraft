// Parlays armados con el partido ya empezado: parten del marcador, el minuto y lo que va de corners, tarjetas y tiros.
// Los nombres de mercado son los que entiende frontend/src/evaluar.js, para poder seguirlos.
// shortcut: los conteos usan lo esperado antes del partido × tiempo que queda; no están calibrados en vivo.
import { marcadoresFinales, distNB, DISPERSION } from './modelo.js';

const TIPICO = { corners: 9.8, tarjetas: 4.1, tirosPuerta: 9 }; // total del partido, si no hay datos de los equipos
const NOMBRE = { corners: 'corners', tarjetas: 'tarjetas', tirosPuerta: 'tiros a puerta' };

export function parlaysVivo(p, goles, extras) {
  const gl = p.local.goles, gv = p.visita.goles, total = gl + gv;
  const grid = marcadoresFinales(goles.local, goles.visita, gl, gv, p.jugado);
  const f = Math.max(0.03, (90 - p.jugado) / 90);
  const faltan = Math.max(0, Math.round(90 - p.jugado));
  const nombre = m => m.replace(/\bLocal\b/g, p.local.nombre).replace(/\bVisita\b/g, p.visita.nombre);
  const probDe = pruebas => grid.reduce((a, [l, v, x]) => (pruebas.every(t => t(l, v)) ? a + x : a), 0);

  // Selecciones de goles: cada una sabe en qué marcadores finales se cumple.
  const deGoles = [];
  const gol = (categoria, mercado, prueba, texto = nombre(mercado)) => deGoles.push({ categoria, mercado, nombre: texto, prueba, prob: probDe([prueba]) });
  gol('resultado', 'Local', (l, v) => l > v, `Gana ${p.local.nombre}`);
  gol('resultado', 'Empate', (l, v) => l === v);
  gol('resultado', 'Visita', (l, v) => l < v, `Gana ${p.visita.nombre}`);
  gol('resultado', 'Local o empate', (l, v) => l >= v);
  gol('resultado', 'Visita o empate', (l, v) => l <= v);
  gol('resultado', 'Hay ganador (sin empate)', (l, v) => l !== v);
  for (let n = total; n <= total + 3; n++) {
    gol('goles', `Más de ${n + 0.5} goles`, (l, v) => l + v > n);
    gol('goles', `Menos de ${n + 0.5} goles`, (l, v) => l + v <= n);
  }
  if (!(gl && gv)) gol('goles', 'Ambos anotan', (l, v) => l > 0 && v > 0);
  gol('equipoLocal', `Local más de ${gl + 0.5} goles`, l => l > gl);
  gol('equipoVisita', `Visita más de ${gv + 0.5} goles`, (l, v) => v > gv);

  // Corners, tarjetas y tiros a puerta: lo que falta es independiente del marcador (aproximación).
  const amarillasYRojas = p.eventos.filter(e => e.tipo === 'amarilla' || e.tipo === 'roja').length;
  const llevan = { corners: p.local.corners + p.visita.corners, tarjetas: amarillasYRojas, tirosPuerta: p.local.tirosPuerta + p.visita.tirosPuerta };
  // sin tiros ni corners pasado el minuto 20 quiere decir que ESPN no está dando estadísticas
  const sinDatos = p.jugado > 20 && llevan.corners + p.local.tiros + p.visita.tiros === 0;
  const deConteo = [];
  for (const cat of sinDatos ? ['tarjetas'] : ['corners', 'tarjetas', 'tirosPuerta']) {
    const e = extras?.[cat]?.esperado;
    const d = distNB((e ? e.local + e.visita : TIPICO[cat]) * f, DISPERSION[cat]);
    const masDe = n => d.reduce((a, x, k) => (k > n ? a + x : a), 0); // P(faltan más de n)
    for (let k = 0; k <= 6; k++) {
      const mas = `Más de ${llevan[cat] + k + 0.5} ${NOMBRE[cat]}`, menos = `Menos de ${llevan[cat] + k + 0.5} ${NOMBRE[cat]}`;
      deConteo.push({ categoria: cat, sentido: 'mas', mercado: mas, nombre: mas, prob: masDe(k) });
      deConteo.push({ categoria: cat, sentido: 'menos', mercado: menos, nombre: menos, prob: 1 - masDe(k) });
    }
  }
  const pool = [...deGoles, ...deConteo];

  // Junta hasta `max` selecciones, una por tipo: en cada paso la más cercana a la probabilidad buscada.
  function armar(cands, { meta, min, max = 4, escenario = false }) {
    const elegidas = [];
    let pruebas = [], conjunta = 1, sueltas = 1;
    const usadas = new Set();
    const orden = cands.filter(c => c.prob >= min && c.prob <= 0.92).sort((a, b) =>
      // en un escenario mandan resultado y goles (son los que lo definen); lo demás acompaña
      (escenario ? (b.prueba ? 1 : 0) - (a.prueba ? 1 : 0) || (b.categoria.startsWith('equipo') ? 1 : 0) - (a.categoria.startsWith('equipo') ? 1 : 0) : 0) ||
      Math.abs(a.prob - meta) - Math.abs(b.prob - meta));
    for (const c of orden) {
      const familia = c.categoria.startsWith('equipo') ? 'equipo' : c.categoria;
      if (usadas.has(familia)) continue;
      if (c.prueba) {
        const nueva = probDe([...pruebas, c.prueba]);
        // ni contradictoria (casi imposible) ni repetida (no cambia nada porque otra ya la incluye)
        if (nueva < conjunta * c.prob * 0.5 || nueva > conjunta * 0.97) continue;
        pruebas = [...pruebas, c.prueba];
        conjunta = nueva;
      } else sueltas *= c.prob;
      usadas.add(familia);
      elegidas.push(c);
      if (elegidas.length === max) break;
    }
    if (elegidas.length < 2) return null;
    const prob = conjunta * sueltas;
    return {
      prob, cuotaJusta: 1 / prob, cuotaCasa: null,
      piernas: elegidas.map(({ categoria, mercado, nombre: n, prob: x }) => ({ categoria, mercado, nombre: n, prob: x, cuota: 1 / x, cuotaCasa: null })),
    };
  }

  const empate = gl === gv;
  const abajo = gl < gv ? 'Local' : 'Visita'; // el que va perdiendo (solo se usa si no hay empate)
  const arriba = abajo === 'Local' ? 'Visita' : 'Local';
  const solo = lista => pool.filter(c => lista.includes(c.mercado) || (c.sentido && lista.includes(`${c.categoria}:${c.sentido}`)));

  const planes = [
    {
      tipo: 'factible', titulo: 'Lo más probable desde aquí',
      descripcion: 'Lo que tiene más posibilidad de salir con el marcador y el minuto de ahora.',
      armar: () => armar(pool, { meta: 0.8, min: 0.65 }),
    },
    {
      tipo: 'quieto', titulo: 'Si se queda como va',
      descripcion: empate ? 'El empate aguanta y el partido se apaga: pocos goles más.' : 'El que va ganando lo cierra: pocos goles más.',
      armar: () => armar(solo([empate ? 'Empate' : arriba, `Menos de ${total + 0.5} goles`, `Menos de ${total + 1.5} goles`, 'corners:menos', 'tarjetas:menos']), { meta: 0.65, min: 0.3, escenario: true }),
    },
    {
      tipo: 'sonador', titulo: empate ? 'Si se rompe el empate' : `Si ${nombre(abajo)} reacciona`,
      descripcion: empate ? 'Cae otro gol y alguien se lleva el partido.' : `${nombre(abajo)} vuelve a anotar y el partido se abre.`,
      armar: () => armar(solo(empate
        ? ['Hay ganador (sin empate)', `Más de ${total + 0.5} goles`, 'corners:mas', 'tarjetas:mas', 'tirosPuerta:mas']
        : [`${abajo} más de ${(abajo === 'Local' ? gl : gv) + 0.5} goles`, `Más de ${total + 0.5} goles`, 'corners:mas', 'tarjetas:mas', 'tirosPuerta:mas']), { meta: 0.6, min: 0.2, escenario: true }),
    },
  ];

  const parlays = planes.map(({ armar: hacer, ...plan }) => {
    const r = hacer();
    return r && { ...plan, ...r, subtitulo: `${r.piernas.length} selecciones · armado en el minuto ${Math.round(p.jugado)}` };
  }).filter(Boolean);

  const situacion = empate ? `Van empatados ${gl}-${gv}` : `${nombre(arriba)} va ganando ${Math.max(gl, gv)}-${Math.min(gl, gv)}`;
  const escenarios = [
    { texto: 'Cae al menos un gol más', prob: probDe([(l, v) => l + v > total]) },
    { texto: `Gana ${p.local.nombre}`, prob: probDe([(l, v) => l > v]) },
    { texto: 'Termina en empate', prob: probDe([(l, v) => l === v]) },
    { texto: `Gana ${p.visita.nombre}`, prob: probDe([(l, v) => l < v]) },
  ];
  return { situacion: `${situacion} al minuto ${Math.round(p.jugado)}; quedan ~${faltan} min.`, escenarios, parlays, conEstadisticas: Boolean(extras) };
}
