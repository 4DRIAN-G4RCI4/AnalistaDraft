// Líderes de la temporada con foto y estadísticas (NBA y NFL).
import { memo } from '../datos.js';
import { espn } from './fuentes.js';
import { DEPORTES } from './equipos.js';

// pestaña: [título, categoría que se pide, [[bloque, estadística, etiqueta]]]
const TABLAS = {
  nba: [
    ['Temporada', null, [['general', 'gamesPlayed', 'PJ'], ['general', 'avgMinutes', 'MIN'], ['offensive', 'avgPoints', 'PTS'], ['general', 'avgRebounds', 'REB'], ['offensive', 'avgAssists', 'AST'],
      ['offensive', 'avgThreePointFieldGoalsMade', '3PM'], ['offensive', 'threePointFieldGoalPct', '3P%'], ['offensive', 'fieldGoalPct', 'FG%'], ['offensive', 'freeThrowPct', 'FT%'],
      ['defensive', 'avgSteals', 'ROB'], ['defensive', 'avgBlocks', 'TAP'], ['general', 'doubleDouble', 'DD']]],
  ],
  nfl: [
    ['Pase', 'offense:passing', [['general', 'gamesPlayed', 'PJ'], ['passing', 'completions', 'CMP'], ['passing', 'passingAttempts', 'INT.'], ['passing', 'passingYards', 'YDS'], ['passing', 'passingYardsPerGame', 'YDS/J'], ['passing', 'passingTouchdowns', 'TD'], ['passing', 'interceptions', 'INTC'], ['passing', 'QBRating', 'RTG']]],
    ['Carrera', 'offense:rushing', [['general', 'gamesPlayed', 'PJ'], ['rushing', 'rushingAttempts', 'ACA'], ['rushing', 'rushingYards', 'YDS'], ['rushing', 'rushingYardsPerGame', 'YDS/J'], ['rushing', 'rushingTouchdowns', 'TD'], ['rushing', 'longRushing', 'LARGA']]],
    ['Recepción', 'offense:receiving', [['general', 'gamesPlayed', 'PJ'], ['receiving', 'receptions', 'REC'], ['receiving', 'receivingTargets', 'OBJ'], ['receiving', 'receivingYards', 'YDS'], ['receiving', 'receivingYardsPerGame', 'YDS/J'], ['receiving', 'receivingTouchdowns', 'TD']]],
    ['Defensa', 'defense', [['general', 'gamesPlayed', 'PJ'], ['defensive', 'totalTackles', 'TCK'], ['defensive', 'sacks', 'SACK'], ['defensiveinterceptions', 'interceptions', 'INTC'], ['defensive', 'passesDefended', 'PD']]],
    ['Pateo', 'specialTeams:kicking', [['general', 'gamesPlayed', 'PJ'], ['kicking', 'fieldGoalsMade', 'GC'], ['kicking', 'fieldGoalAttempts', 'INT.'], ['kicking', 'fieldGoalPct', 'GC%'], ['kicking', 'longFieldGoalMade', 'LARGO'], ['kicking', 'extraPointsMade', 'PE'], ['scoring', 'totalPoints', 'PTS']]],
  ],
};

function compactar(j, columnas) {
  const nombres = Object.fromEntries((j.categories ?? []).map(c => [c.name, c.names ?? []]));
  return {
    jugadores: (j.athletes ?? []).map(({ athlete: a, categories }) => {
      const bloques = Object.fromEntries((categories ?? []).map(c => [c.name, c.totals ?? []]));
      return {
        id: a.id, nombre: a.displayName, pos: a.position?.abbreviation ?? '', equipo: a.teamShortName ?? '',
        foto: a.headshot?.href ?? null,
        valores: columnas.map(([bloque, stat]) => bloques[bloque]?.[nombres[bloque]?.indexOf(stat)] ?? '-'),
      };
    }),
  };
}

export const lideres = deporte => memo(`dep-lideres:${deporte}`, 3 * 3600e3, () => Promise.all(TABLAS[deporte].map(async ([titulo, categoria, columnas]) => {
  const q = `limit=${categoria ? 100 : 500}${categoria ? `&category=${categoria}` : ''}`;
  const r = await espn(`/common/v3/sports/${DEPORTES[deporte].ruta}/statistics/byathlete?${q}`, 3 * 3600e3, j => compactar(j, columnas));
  return { titulo, columnas: columnas.map(c => c[2]), jugadores: r.jugadores };
})));
