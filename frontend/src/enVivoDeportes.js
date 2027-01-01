// Cómo va cada selección de NBA, NFL, NHL y MLB con el marcador de este momento.
const DEPORTES = ["nba", "nfl", "nhl", "mlb"];
const TRAMOS = { "1ª mitad": [0, 2], "1er cuarto": [0, 1], "1er periodo": [0, 1], "el 1er periodo": [0, 1], "primeras 5 entradas": [0, 5], "las primeras 5 entradas": [0, 5] };

const escapar = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const sumar = (equipo, [desde, hasta]) => (equipo.periodos ?? []).slice(desde, hasta).reduce((a, x) => a + Number(x || 0), 0);

// Devuelve null si no se puede seguir; si no, { estado: "si"|"no"|"pendiente", final, valor?, linea?, mas?, margen? }
export function seguir(mercado, p) {
  if (!DEPORTES.includes(p?.deporte) || !["in", "post"].includes(p.estado)) return null;
  let m = mercado;
  for (const [marca, e] of [["§L", p.local], ["§V", p.visita]]) {
    if (e?.corto) m = m.replace(new RegExp(escapar(e.corto), "g"), marca);
  }

  // mitades, cuartos y primeras entradas: se cuentan solo esos periodos
  let tramo = null;
  const t = /(?: en| gana (?:la|el)) (1ª mitad|1er cuarto|1er periodo|el 1er periodo|primeras 5 entradas|las primeras 5 entradas)$/.exec(m);
  if (t) {
    tramo = TRAMOS[t[1]];
    m = / gana (la|el) /.test(m) ? m.replace(/ gana (?:la|el) .+$/, "").replace(/^(§[LV])$/, "Gana $1") : m.slice(0, t.index);
  }
  const cerrado = p.estado === "post" || Boolean(tramo && p.periodo > tramo[1]);
  const l = tramo ? sumar(p.local, tramo) : Number(p.local.marcador);
  const v = tramo ? sumar(p.visita, tramo) : Number(p.visita.marcador);
  if (!Number.isFinite(l) || !Number.isFinite(v)) return null;

  const porMargen = (margen, cumple) => ({ estado: cerrado ? (cumple ? "si" : "no") : "pendiente", final: cerrado, vaBien: cumple, margen });
  let g;
  if ((g = /^Gana §([LV])$/.exec(m))) {
    const d = g[1] === "L" ? l - v : v - l;
    return porMargen(d, d > 0);
  }
  if ((g = /^§([LV]) ([+-][\d.]+)$/.exec(m))) {
    const d = g[1] === "L" ? l - v : v - l;
    return porMargen(d, d + Number(g[2]) > 0);
  }
  if ((g = /^§([LV]) gana por (\d+)(?: a (\d+)| o más)?$/.exec(m))) {
    const d = g[1] === "L" ? l - v : v - l;
    const hasta = g[3] ? Number(g[3]) : /o más/.test(m) ? Infinity : Number(g[2]);
    return porMargen(d, d >= Number(g[2]) && d <= hasta);
  }
  if ((g = /^(?:§([LV]) )?([Mm]ás|[Mm]enos) de ([\d.]+) (?:puntos|goles|carreras)(?: \(equipo\))?$/.exec(m))) {
    const valor = g[1] === "L" ? l : g[1] === "V" ? v : l + v;
    const linea = Number(g[3]), mas = /más/i.test(g[2]);
    // los puntos no bajan: al pasar la línea ya se sabe
    const estado = valor > linea ? (mas ? "si" : "no") : cerrado ? (mas || valor === linea ? "no" : "si") : "pendiente";
    return { estado, final: estado !== "pendiente", vaBien: mas ? valor > linea : valor < linea, valor, linea, mas };
  }
  return null;
}

// Frase corta de cómo va.
export function comoVa(s) {
  if (s.estado === "si") return "Ya se cumplió";
  if (s.estado === "no") return "Ya no se cumple";
  if (s.valor !== undefined) return s.mas ? `Van ${s.valor}: faltan ${Math.floor(s.linea - s.valor) + 1}` : `Van ${s.valor}: puede sumar ${Math.ceil(s.linea - s.valor) - 1} más`;
  const marcador = s.margen > 0 ? `Va ganando por ${s.margen}` : s.margen < 0 ? `Va perdiendo por ${-s.margen}` : "Van empatados";
  return `${marcador}: ahora mismo ${s.vaBien ? "se cumple" : "no se cumple"}`;
}
