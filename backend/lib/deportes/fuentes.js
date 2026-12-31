// Fuentes públicas sin API key para NBA, NFL y tenis:
// ESPN (partidos, momios DraftKings, líneas por jugador, estadísticas), Sleeper (lesiones)
// y TennisMyLife (saque, aces y superficie de los partidos ATP).
import { json, memo, csv } from '../datos.js';

const WEB = 'https://site.web.api.espn.com/apis';
const SITE = 'https://site.api.espn.com/apis';
export const CORE = 'https://sports.core.api.espn.com/v2/sports';

// ESPN publica lo mismo en dos dominios; si uno rechaza la petición se usa el otro.
export async function espn(ruta, ttl, transformar) {
  const nombre = `dep${ruta}`;
  try {
    return await json(WEB + ruta, ttl, nombre, transformar);
  } catch {
    return json(SITE + ruta, ttl, nombre, transformar);
  }
}

export const core = (ruta, ttl, transformar) => json(CORE + ruta, ttl, `core${ruta}`, transformar);

// { [espnId]: { estado, parte } } de Sleeper: segunda fuente de lesiones además de ESPN.
export const lesionesSleeper = deporte => memo(`sleeper:${deporte}`, 6 * 3600e3, () =>
  json(`https://api.sleeper.app/v1/players/${deporte}`, 6 * 3600e3, `sleeper_${deporte}`, todos =>
    Object.fromEntries(Object.values(todos)
      .filter(j => j.espn_id && j.injury_status)
      .map(j => [String(j.espn_id), { estado: j.injury_status, parte: j.injury_body_part ?? '' }])),
  ).catch(() => ({})));

// Partidos ATP de un año con saque, aces y superficie.
export const partidosTML = anio => memo(`tml:${anio}`, 12 * 3600e3, async () => {
  const url = `https://stats.tennismylife.org/data/${anio}.csv`;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(25000) });
    if (!r.ok) throw new Error(`${r.status}`);
    const texto = await r.text();
    if (texto.length > 20e6) throw new Error('demasiado grande');
    return csv(texto, ['tourney_name', 'surface', 'winner_name', 'loser_name', 'w_ace', 'w_df', 'w_svpt', 'w_1stWon', 'w_2ndWon', 'w_SvGms', 'l_ace', 'l_df', 'l_svpt', 'l_1stWon', 'l_2ndWon', 'l_SvGms']);
  } catch (e) {
    console.warn(`Sin TennisMyLife ${anio}: ${e.message}`);
    return [];
  }
});
