// Segunda fuente de béisbol: la API pública oficial de MLB. Completa el abridor probable (y su ERA)
// cuando ESPN todavía no lo publica.
import { json } from '../datos.js';

const limpio = s => String(s ?? '').normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase();

export const abridoresDe = j => (j.dates ?? []).flatMap(d => d.games ?? []).map(g => {
  const lado = x => {
    const p = x?.probablePitcher;
    if (!p) return null;
    const s = p.stats?.find(e => e.group?.displayName === 'pitching')?.splits?.[0]?.stat ?? {};
    const era = parseFloat(s.era);
    return { id: null, nombre: p.fullName, foto: null, era: Number.isFinite(era) ? era : null, record: s.wins != null ? `${s.wins}-${s.losses}` : '' };
  };
  return { fecha: g.gameDate, local: limpio(g.teams?.home?.team?.name), visita: limpio(g.teams?.away?.team?.name), abridorLocal: lado(g.teams?.home), abridorVisita: lado(g.teams?.away) };
});

export async function completarAbridores(partidos) {
  const faltan = partidos.filter(p => p.estado === 'pre' && (!p.local.abridor || !p.visita.abridor));
  if (!faltan.length) return partidos;
  const fechas = faltan.map(p => p.fecha.slice(0, 10)).sort();
  const url = `https://statsapi.mlb.com/api/v1/schedule?sportId=1&startDate=${fechas[0]}&endDate=${fechas.at(-1)}&hydrate=probablePitcher,person(stats(type=season,group=pitching))`;
  const juegos = await json(url, 30 * 60e3, `mlb_abridores_${fechas[0]}_${fechas.at(-1)}`, abridoresDe).catch(() => []);
  for (const p of faltan) {
    const g = juegos.find(x => x.local === limpio(p.local.nombre) && x.visita === limpio(p.visita.nombre) && Math.abs(new Date(x.fecha) - new Date(p.fecha)) < 6 * 3600e3);
    if (!g) continue;
    p.local.abridor ??= g.abridorLocal;
    p.visita.abridor ??= g.abridorVisita;
  }
  return partidos;
}
