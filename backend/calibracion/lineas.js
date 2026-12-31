// Descarga para calibrar props contra líneas REALES: líneas de cierre de partidos ya jugados
// (ESPN las conserva) y el partido por partido de cada jugador en esa temporada.
// Uso: node calibracion/lineas.js <nba|nhl|mlb|nfl> [partidos]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { agrupar } from '../lib/deportes/props.js';

const W = 'https://site.web.api.espn.com/apis';
const CORE = 'https://sports.core.api.espn.com/v2/sports';
export const CFG = {
  nba: { dep: 'basketball', liga: 'nba', temporadas: { 2026: ['20260108', '20260410'], 2027: ['20261105', '20261228'] } },
  nhl: { dep: 'hockey', liga: 'nhl', temporadas: { 2026: ['20260108', '20260410'], 2027: ['20261105', '20261228'] } },
  mlb: { dep: 'baseball', liga: 'mlb', temporadas: { 2025: ['20250501', '20250925'], 2026: ['20260501', '20260925'] } },
  nfl: { dep: 'football', liga: 'nfl', temporadas: { 2025: ['20251001', '20251228'], 2026: ['20261001', '20261228'] } },
};

async function json(url) {
  for (const espera of [2000, 8000, null]) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(40000) });
      if (r.ok) return await r.json();
      if (r.status === 404 || r.status === 400) return null;
    } catch { /* se reintenta */ }
    if (espera === null) return null;
    await new Promise(o => setTimeout(o, espera));
  }
}

export async function enLotes(lista, n, f) {
  for (let i = 0; i < lista.length; i += n) await Promise.all(lista.slice(i, i + n).map(f));
}

async function descargar(deporte, cuantos) {
  const { dep, liga, temporadas } = CFG[deporte];
  const archivo = new URL(`datos/lineas_${deporte}.json`, import.meta.url);
  await mkdir(new URL('datos/', import.meta.url), { recursive: true });
  const datos = await readFile(archivo, 'utf8').then(JSON.parse, () => ({ juegos: {}, jugadores: {} }));
  const guardar = () => writeFile(archivo, JSON.stringify(datos));

  for (const [temporada, [desde, hasta]] of Object.entries(temporadas)) {
    const fecha = s => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6));
    const total = Math.round((fecha(hasta) - fecha(desde)) / 864e5);
    const porTemporada = Math.ceil(cuantos / 2);
    const dias = Math.min(total, deporte === 'nfl' ? total : 30);
    const elegidos = [];
    for (let i = 0; i < dias; i++) {
      const d = new Date(fecha(desde) + Math.floor((i * total) / dias) * 864e5).toISOString().slice(0, 10).replaceAll('-', '');
      const j = await json(`${W}/site/v2/sports/${dep}/${liga}/scoreboard?dates=${d}`);
      const finales = (j?.events ?? []).filter(e => e.status.type.state === 'post' && e.season?.type !== 1);
      elegidos.push(...finales.slice(0, Math.ceil(porTemporada / dias)).map(e => ({ id: e.id, fecha: e.date })));
    }
    await enLotes(elegidos.filter(e => !datos.juegos[e.id]), 4, async e => {
      const url = p => `${CORE}/${dep}/leagues/${liga}/events/${e.id}/competitions/${e.id}/odds/100/propBets?limit=1000&page=${p}`;
      const primera = await json(url(1));
      const paginas = [primera];
      for (let p = 2; p <= Math.min(primera?.pageCount ?? 1, 4); p++) paginas.push(await json(url(p)));
      const items = paginas.flatMap(j => j?.items ?? []).map(x => ({
        tipo: x.type?.name, jugador: x.athlete?.$ref?.match(/athletes\/(\d+)/)?.[1] ?? null,
        linea: x.current?.target?.value ?? null, cuota: Number(x.odds?.decimal?.value) || null,
      }));
      datos.juegos[e.id] = { fecha: e.fecha, temporada, lineas: agrupar(deporte, items) };
    });
    await guardar();
    const faltan = [...new Set(Object.values(datos.juegos).filter(g => g.temporada === temporada).flatMap(g => Object.keys(g.lineas)))]
      .filter(id => !datos.jugadores[`${temporada}:${id}`]);
    console.log(deporte, temporada, 'partidos', elegidos.length, 'jugadores por bajar', faltan.length);
    let hechos = 0;
    await enLotes(faltan, 6, async id => {
      const j = await json(`${W}/common/v3/sports/${dep}/${liga}/athletes/${id}/gamelog?season=${temporada}`);
      if (!j) return;
      datos.jugadores[`${temporada}:${id}`] = (j.seasonTypes ?? [])
        .filter(t => !/preseason|pre-season/i.test(t.displayName))
        .flatMap(t => (t.categories ?? []).flatMap(c => c.events ?? []))
        .map(ev => ({ id: ev.eventId, fecha: j.events?.[ev.eventId]?.gameDate, g: Object.fromEntries((j.names ?? []).map((n, i) => [n, ev.stats[i]])) }))
        .filter(x => x.fecha)
        .sort((a, b) => b.fecha.localeCompare(a.fecha));
      if (++hechos % 150 === 0) { console.log(' ', hechos); await guardar(); }
    });
    await guardar();
  }
  console.log(deporte, 'listo: partidos', Object.keys(datos.juegos).length, 'jugador-temporada', Object.keys(datos.jugadores).length);
}

if (process.argv[1]?.endsWith('lineas.js')) await descargar(process.argv[2], Number(process.argv[3] ?? 300));
