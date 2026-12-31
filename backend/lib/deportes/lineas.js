// Líneas de equipo que publica la casa (por mitad y por cuarto, puntos por equipo): con su momio real
// y la probabilidad del modelo para ese tramo.
import { phi, probCasa, PESO_CASAS, acotar, corregirSesgo } from './mate.js';

const TRAMOS = [
  ['1st Half', '1ª mitad', cfg => cfg.f1],
  ['1st Quarter', '1er cuarto', cfg => cfg.q1],
  ['2nd Quarter', '2º cuarto', cfg => cfg.q1],
  ['3rd Quarter', '3er cuarto', cfg => cfg.q1],
  ['4th Quarter', '4º cuarto', cfg => cfg.q1],
];
const signo = x => (x > 0 ? `+${x}` : `${x}`);

export function mercadosDeCasa(cfg, partido, items = []) {
  const { margen, total } = partido.esperado;
  const equipos = { [partido.local.id]: [partido.local.corto, margen, (total + margen) / 2], [partido.visita.id]: [partido.visita.corto, -margen, (total - margen) / 2] };
  const out = [];
  // las dos caras de una línea: se mezcla el modelo con la probabilidad de la casa sin margen
  const par = (grupo, [n1, p1, c1], [n2, , c2], ajuste) => {
    const casa = corregirSesgo(probCasa(c1, c2), ajuste) ?? p1;
    const p = acotar(PESO_CASAS * casa + (1 - PESO_CASAS) * p1, 0.005, 0.995);
    out.push({ grupo, mercado: n1, prob: p, cuota: c1 }, { grupo, mercado: n2, prob: 1 - p, cuota: c2 });
  };
  const de = tipo => items.filter(x => x.tipo === tipo);

  for (const [en, es, factor] of TRAMOS) {
    const f = factor(cfg), sdM = cfg.sdMargen * Math.sqrt(f), sdT = cfg.sdTotal * Math.sqrt(f);
    const grupo = `${es} (línea de la casa)`;
    const tot = de(`${en} Total`);
    if (tot.length >= 2 && tot[0].linea != null) {
      const l = tot[0].linea, p = 1 - phi((l - total * f) / sdT);
      par(grupo, [`Más de ${l} puntos en ${es}`, p, tot[0].cuota], [`Menos de ${l} puntos en ${es}`, 1 - p, tot[1].cuota], cfg.sesgo?.total);
    }
    for (const tipo of [`${en} Moneyline`, `${en} Spread`]) {
      const [a, b] = de(tipo);
      if (!a || !b || !equipos[a.equipo] || !equipos[b.equipo]) continue;
      const [nombre, mg] = equipos[a.equipo], [rival] = equipos[b.equipo];
      const spread = tipo.endsWith('Spread');
      if (spread && a.linea == null) continue;
      const p = phi((mg * f + (spread ? a.linea : 0)) / sdM);
      par(grupo,
        [spread ? `${nombre} ${signo(a.linea)} en ${es}` : `${nombre} gana ${es}`, p, a.cuota],
        [spread ? `${rival} ${signo(b.linea ?? -a.linea)} en ${es}` : `${rival} gana ${es}`, 1 - p, b.cuota]);
    }
  }
  for (const id of Object.keys(equipos)) {
    const [nombre, , pts] = equipos[id];
    const [mas, menos] = items.filter(x => x.tipo === 'Team Total Points' && x.equipo === id);
    if (!mas || !menos || mas.linea == null) continue;
    const p = 1 - phi((mas.linea - pts) / cfg.sdEquipo);
    par('Puntos por equipo (línea de la casa)', [`${nombre} más de ${mas.linea} puntos (equipo)`, p, mas.cuota], [`${nombre} menos de ${mas.linea} puntos (equipo)`, 1 - p, menos.cuota], cfg.sesgo?.equipo);
  }
  return out;
}
