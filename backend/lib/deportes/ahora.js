// "Datos del partido de ahora": cómo van jugando los equipos, qué jugadores andan encendidos o apagados
// y un parlay armado con eso. Las proyecciones mezclan lo que se esperaba antes con el ritmo de hoy.
import { probMas } from './props.js';
import { phi, acotar, redondear } from './mate.js';

const MINUTOS = { nba: [48, 12], nfl: [60, 15], nhl: [60, 20] };
const num = x => Number.parseFloat(String(x ?? '').replace(/,/g, '')) || 0;
const metidos = x => num(String(x ?? '').split(/[-/]/)[0]);
const intentados = x => num(String(x ?? '').split(/[-/]/)[1]);

// Fracción del partido ya jugada.
export function avance(deporte, p) {
  if (deporte === 'mlb') return acotar((p.periodo - 0.5) / 9, 0, 0.98);
  const [total, cuarto] = MINUTOS[deporte] ?? MINUTOS.nba;
  return acotar(((p.periodo - 1) * cuarto + (cuarto - (p.reloj ?? 0) / 60)) / total, 0, 0.98);
}

// Cómo leer cada estadística de una línea en el marcador por jugador: [grupo, columnas que se suman]
const COLUMNAS = {
  nba: {
    'Total Points': ['', ['PTS']], 'Total Rebounds': ['', ['REB']], 'Total Assists': ['', ['AST']],
    'Total 3-Point Field Goals': ['', ['3PT']], 'Total Steals': ['', ['STL']], 'Total Blocks': ['', ['BLK']],
    'Total Points, Rebounds, and Assists': ['', ['PTS', 'REB', 'AST']], 'Total Points and Rebounds': ['', ['PTS', 'REB']],
    'Total Points and Assists': ['', ['PTS', 'AST']], 'Total Assists and Rebounds': ['', ['AST', 'REB']],
  },
  nfl: {
    'Total Passing Yards (incl. overtime)': ['passing', ['YDS']], 'Total Rushing Yards (incl. overtime)': ['rushing', ['YDS']],
    'Total Receiving Yards (incl. overtime)': ['receiving', ['YDS']], 'Total Receptions (incl. overtime)': ['receiving', ['REC']],
  },
};

function fila(caja, id, grupo) {
  for (const t of caja) {
    for (const g of t.grupos ?? []) {
      if (grupo && g.nombre !== grupo) continue;
      const f = g.filas.find(x => x.id === id);
      if (f) return Object.fromEntries(g.etiquetas.map((e, i) => [e, f.stats[i]]));
    }
  }
  return null;
}

// Números de cada equipo, sumando a sus jugadores.
function equipoAhora(caja, equipo) {
  const g = caja.find(t => t.equipo === equipo.id)?.grupos?.[0];
  if (!g) return null;
  const col = e => g.etiquetas.indexOf(e);
  const suma = (e, f = num) => (col(e) < 0 ? null : g.filas.reduce((a, x) => a + f(x.stats[col(e)]), 0));
  const tiro = e => (col(e) < 0 ? null : { metidos: suma(e, metidos), de: suma(e, intentados) });
  return { campo: tiro('FG'), triples: tiro('3PT'), rebotes: suma('REB'), asistencias: suma('AST'), perdidas: suma('TO') };
}

const porciento = t => (t?.de ? Math.round((t.metidos / t.de) * 100) : null);

function jugadoresAhora(deporte, f, caja, jugadores) {
  const columnas = COLUMNAS[deporte];
  if (!columnas) return [];
  const salida = [];
  for (const j of jugadores ?? []) {
    if (j.fuera) continue;
    for (const m of j.mercados) {
      const c = columnas[m.tipo];
      if (!c || m.linea == null) continue;
      const stats = fila(caja, j.id, c[0]);
      if (!stats) continue;
      // con medio partido encima y sin minutos, no está jugando (lesión o banca): no se proyecta
      if (deporte === 'nba' && num(stats.MIN) === 0 && f > 0.4) continue;
      const lleva = c[1].reduce((a, e) => a + (e === '3PT' ? metidos(stats[e]) : num(stats[e])), 0);
      const antes = m.esperado ?? m.linea;
      // lo que falta: sobre todo lo que se esperaba de él, un poco lo que está mostrando hoy
      const resto = (1 - f) * (0.75 * antes + 0.25 * (lleva / Math.max(f, 0.15)));
      const toca = antes * f;
      const animo = f >= 0.2 && antes >= 1.5 && lleva < toca * 0.6 ? 'apagado' : f >= 0.2 && lleva > toca * 1.4 + 1 ? 'encendido' : 'normal';
      const yardas = deporte === 'nfl' && /Yards/.test(m.tipo);
      const desv = (yardas ? 0.45 * antes : Math.sqrt(Math.max(antes, 1) * 1.5)) * Math.sqrt(1 - f);
      const prob = lleva > m.linea ? 1 : probMas(yardas ? 'yardas' : 'conteo', Math.max(resto, 0.01), desv, m.linea - lleva);
      salida.push({
        id: j.id, nombre: j.nombre, foto: j.foto, equipo: j.equipo, tipo: m.tipo, etiqueta: m.etiqueta,
        lleva, linea: m.linea, proyeccion: redondear(lleva + resto, 1), antes: redondear(antes, 1), animo, probMas: prob,
      });
    }
  }
  return salida;
}

function legJugador(x) {
  const mas = x.probMas >= 0.5;
  return {
    mercado: `${x.nombre} ${mas ? 'más' : 'menos'} de ${x.linea} ${x.etiqueta.toLowerCase()}`,
    prob: mas ? x.probMas : 1 - x.probMas, cuota: null,
    razon: `Lleva ${x.lleva}; a este paso terminaría cerca de ${x.proyeccion}.`,
    // la selección va con lo que se ve hoy: apagado -> menos, encendido -> más
    afin: (x.animo === 'apagado' && !mas) || (x.animo === 'encendido' && mas),
  };
}

function parlayAhora(cfg, p, f, jugadores, vivo) {
  const piernas = [];
  const usados = new Set();
  const candidatos = jugadores.map(x => ({ x, leg: legJugador(x) }))
    .filter(c => c.leg.prob >= 0.6 && c.leg.prob <= 0.9)
    .sort((a, b) => Number(b.leg.afin) - Number(a.leg.afin)
      // una sola estadística se entiende mejor que las combinadas
      || Number(a.x.etiqueta.includes('+')) - Number(b.x.etiqueta.includes('+')) || b.leg.prob - a.leg.prob);
  for (const { x, leg } of candidatos) {
    if (piernas.length >= 3) break;
    if (!usados.has(x.id)) { usados.add(x.id); piernas.push(leg); }
  }
  // total del partido: línea calculada con margen sobre la proyección
  if (cfg.sdTotal && vivo?.totalProyectado) {
    const sd = cfg.sdTotal * Math.sqrt(1 - f), lleva = p.local.marcador + p.visita.marcador;
    const linea = Math.floor(vivo.totalProyectado - 0.6 * sd) + 0.5;
    const prob = 1 - phi((linea - vivo.totalProyectado) / sd);
    if (linea > lleva && prob < 0.95) piernas.push({ mercado: `Más de ${linea} puntos`, prob, cuota: null, razon: `Van ${lleva} puntos y a este paso serían ${vivo.totalProyectado}.` });
  }
  const gana = vivo && [[p.local, vivo.local], [p.visita, vivo.visita]].find(([, pr]) => pr >= 0.6 && pr <= 0.93);
  if (gana) piernas.push({ mercado: `Gana ${gana[0].corto}`, prob: gana[1], cuota: null, razon: `Va ${gana[0].marcador} a ${(gana[0] === p.local ? p.visita : p.local).marcador}.` });
  const limpias = piernas.map(({ afin: _a, ...x }) => x);
  return limpias.length >= 2 ? { piernas: limpias, prob: limpias.reduce((a, x) => a * x.prob, 1) } : null;
}

export function datosAhora(deporte, cfg, p, caja, jugadores, vivo) {
  const f = avance(deporte, p);
  const unidad = deporte === 'nhl' ? 'goles' : deporte === 'mlb' ? 'carreras' : 'puntos';
  const avisos = [];
  const equipos = [[p.visita, p.local, p.estadisticas?.visita], [p.local, p.visita, p.estadisticas?.local]].map(([e, rival, temporada]) => {
    const stats = equipoAhora(caja, e);
    // defensa: a qué ritmo le están anotando contra lo que suele recibir
    if (temporada?.pc && f >= 0.2) {
      const ritmo = Number(rival.marcador) / f, dif = ritmo / temporada.pc - 1;
      const digitos = unidad === 'puntos' ? 0 : 1;
      if (Math.abs(dif) >= 0.08) {
        avisos.push(`${e.nombre} ${dif > 0 ? 'está defendiendo peor que de costumbre' : 'está defendiendo mejor que de costumbre'}: le anotan a ritmo de ${ritmo.toFixed(digitos)} ${unidad} (recibe ${temporada.pc.toFixed(digitos)} en promedio).`);
      }
    }
    const tri = porciento(stats?.triples);
    if (tri != null && stats.triples.de >= 8 && (tri >= 44 || tri <= 28)) avisos.push(`${e.nombre} ${tri >= 44 ? 'anda fino' : 'anda frío'} en triples: ${stats.triples.metidos} de ${stats.triples.de} (${tri}%).`);
    return { id: e.id, nombre: e.nombre, corto: e.corto, marcador: Number(e.marcador), stats: stats && { ...stats, campoPct: porciento(stats.campo), triplesPct: tri } };
  });
  const lista = jugadoresAhora(deporte, f, caja, jugadores);
  // para mostrar: los que más se salen de lo esperado, uno por jugador
  const vistos = new Set();
  const destacados = lista.filter(x => x.animo !== 'normal')
    .sort((a, b) => b.antes - a.antes)
    .filter(x => !vistos.has(x.id) && vistos.add(x.id))
    .slice(0, 8)
    .map(({ probMas: _p, ...x }) => x);
  return { avance: redondear(f, 2), equipos, avisos, jugadores: destacados, parlay: parlayAhora(cfg, p, f, lista, vivo) };
}
