// Momios por jugador de fútbol (anota, tiros, tiros a puerta) que publica DraftKings vía ESPN.
// Los momios insinúan mucho más de lo que pasa (tiros: 50% contra 27% real), así que se corrigen.
import { core } from './deportes/fuentes.js';

const CLASES = { 'Anytime Goalscorer': 'gol', 'Shots Milestones': 'tiros', 'Shots on Target Milestones': 'puerta' };
// [constante, logit(1/momio), es titular] y sin saber la alineación [constante, logit(1/momio)].
// Ajustado con ~18,000 momios contra lo que pasó (calibracion/goleadores.js).
const PESOS = {
  gol: { con: [-1.135, 1.058, 0.796], sin: [-0.606, 1.019] },
  tiros: { con: [-2.31, 1.068, 1.628], sin: [-1.025, 0.985] },
  puerta: { con: [-1.796, 0.94, 1.189], sin: [-0.945, 0.805] },
};

// titular: true / false con alineación confirmada, null si todavía no se sabe
export function probDeMomio(clase, cuota, titular = null) {
  if (!(cuota > 1)) return null;
  const q = Math.min(0.97, 1 / cuota), z = Math.log(q / (1 - q));
  const w = titular == null ? PESOS[clase].sin : PESOS[clase].con;
  return 1 / (1 + Math.exp(-(w[0] + w[1] * z + (w[2] ?? 0) * (titular ? 1 : 0))));
}

const compactar = j => ({
  paginas: j.pageCount ?? 1,
  items: (j.items ?? []).filter(x => CLASES[x.type?.name]).map(x => ({
    clase: CLASES[x.type.name], id: x.athlete?.$ref?.match(/athletes\/(\d+)/)?.[1],
    n: CLASES[x.type.name] === 'gol' ? 1 : x.current?.target?.value,
    cuota: Number(x.current?.over?.decimal ?? x.odds?.decimal?.value) || null,
  })).filter(x => x.id && x.n > 0 && x.cuota > 1),
});

// Map jugador -> { gol: {1: momio}, tiros: {n: momio}, puerta: {n: momio} }
export async function momiosJugadores(liga, evento) {
  const ruta = p => `/soccer/leagues/${liga}/events/${evento}/competitions/${evento}/odds/100/propBets?limit=1000&page=${p}`;
  const primera = await core(ruta(1), 30 * 60e3, compactar);
  const resto = await Promise.all(Array.from({ length: Math.min(primera.paginas, 3) - 1 }, (_, i) => core(ruta(i + 2), 30 * 60e3, compactar)));
  const mapa = new Map();
  for (const x of [primera, ...resto].flatMap(r => r.items)) {
    if (!mapa.has(x.id)) mapa.set(x.id, {});
    ((mapa.get(x.id)[x.clase] ??= {}))[x.n] = x.cuota;
  }
  return mapa;
}
