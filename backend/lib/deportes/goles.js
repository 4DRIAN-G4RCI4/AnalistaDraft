// NHL y MLB: deportes de marcador bajo. En vez de una curva normal se calcula la probabilidad de cada
// marcador posible (conteo por equipo) y de ahí salen todos los mercados. El empate se resuelve en
// tiempo extra / entradas extra, igual que lo liquidan las casas.
import { distNB } from '../modelo.js';
import { PESO_CASAS, acotar, probCasa, media5, corregirSesgo } from './mate.js';

const reparto = (cfg, media, fraccion = 1) => {
  const m = Math.max(media * fraccion, 0.01);
  const max = Math.ceil(m + 6 * Math.sqrt(m * cfg.dispersion) + 6);
  const d = distNB(m, cfg.dispersion, max);
  const total = d.reduce((a, p) => a + p, 0);
  return d.map(p => p / total);
};

// Lista de marcadores [local, visita, probabilidad]. Con `extra` el empate se define (un gol/carrera más).
export function marcadoresPosibles(cfg, local, visita, { fraccion = 1, extra = true, base = [0, 0] } = {}) {
  const L = reparto(cfg, local, fraccion), V = reparto(cfg, visita, fraccion);
  const q = acotar(local / (local + visita), 0.35, 0.65); // quién gana el tiempo extra
  const out = [];
  L.forEach((pl, i) => V.forEach((pv, j) => {
    const h = base[0] + i, a = base[1] + j, p = pl * pv;
    if (extra && h === a) out.push([h + 1, a, p * q], [h, a + 1, p * (1 - q)]);
    else out.push([h, a, p]);
  }));
  return out;
}

export const sumar = (marcadores, cumple) => marcadores.reduce((t, [h, a, p]) => (cumple(h, a) ? t + p : t), 0);

// P(cumple) sin contar el "push" (cuando cae justo en la línea la casa devuelve la apuesta)
const sinPush = (marcadores, valor, linea) => {
  const mas = sumar(marcadores, (h, a) => valor(h, a) > linea), menos = sumar(marcadores, (h, a) => valor(h, a) < linea);
  return mas + menos > 0 ? mas / (mas + menos) : 0.5;
};

function biseccion(f, a, b, objetivo) {
  for (let i = 0; i < 24; i++) {
    const m = (a + b) / 2;
    if (f(m) < objetivo) a = m; else b = m;
  }
  return (a + b) / 2;
}

// Carreras/goles esperados de cada equipo que reproducen lo que pagan las casas.
export function esperadoMercado(cfg, m, propio) {
  if (!m) return null;
  const pTotal = probCasa(m.mas, m.menos) ?? 0.5;
  const pGana = m.local && m.visita ? probCasa(m.local, m.visita) : null;
  if (m.total == null && pGana == null) return null;
  let total = propio.local + propio.visita, margen = propio.local - propio.visita;
  const partes = (t, d) => [Math.max((t + d) / 2, 0.15), Math.max((t - d) / 2, 0.15)];
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    if (m.total != null) total = biseccion(t => sinPush(marcadoresPosibles(cfg, ...partes(t, margen)), (h, a) => h + a, m.total), 1, cfg.media * 5, pTotal);
    if (pGana != null) margen = biseccion(d => sumar(marcadoresPosibles(cfg, ...partes(total, d)), (h, a) => h > a), -total + 0.4, total - 0.4, pGana);
  }
  const [local, visita] = partes(total, margen);
  return { local, visita };
}

// Abridor de béisbol: su ERA (acercada a la media de la liga) sube o baja las carreras del rival.
const factorAbridor = era => (Number.isFinite(era) ? acotar(0.4 + 0.6 * ((era + 4.2) / 2 / 4.2), 0.82, 1.2) : 1);

export function esperadoEstadistica(cfg, partido, tl, tv) {
  const suave = (prom, n) => (prom * n + cfg.media * cfg.prior) / (n + cfg.prior);
  const [ol, dl] = [suave(tl?.pf || cfg.media, tl?.pj ?? 0), suave(tl?.pc || cfg.media, tl?.pj ?? 0)];
  const [ov, dv] = [suave(tv?.pf || cfg.media, tv?.pj ?? 0), suave(tv?.pc || cfg.media, tv?.pj ?? 0)];
  return {
    local: Math.max(ol + dv - cfg.media + cfg.localia / 2, cfg.media / 2) * factorAbridor(partido.visita.abridor?.era),
    visita: Math.max(ov + dl - cfg.media - cfg.localia / 2, cfg.media / 2) * factorAbridor(partido.local.abridor?.era),
  };
}

const linea = x => (x > 0 ? `+${x}` : `${x}`);

export function mercadosGoles(cfg, partido, local, visita) {
  const L = partido.local.corto, V = partido.visita.corto, m = partido.momios;
  const u = cfg.unidad, todos = marcadoresPosibles(cfg, local, visita), regular = marcadoresPosibles(cfg, local, visita, { extra: false });
  const out = [];
  const add = (grupo, mercado, prob, cuota = null) => out.push({ grupo, mercado, prob: acotar(prob, 0.001, 0.999), cuota });

  add('Ganador', `Gana ${L}`, sumar(todos, (h, a) => h > a), m?.local ?? null);
  add('Ganador', `Gana ${V}`, sumar(todos, (h, a) => a > h), m?.visita ?? null);

  const favLocal = local >= visita;
  const spread = m?.spread ?? (favLocal ? -1.5 : 1.5);
  for (const s of [...new Set([spread, -spread, spread > 0 ? 2.5 : -2.5])]) {
    const real = s === spread;
    add('Hándicap (spread)', `${L} ${linea(s)}`, sinPush(todos, (h, a) => h - a + s, 0), real ? m?.spreadLocal ?? null : null);
    add('Hándicap (spread)', `${V} ${linea(-s)}`, sinPush(todos, (h, a) => a - h - s, 0), real ? m?.spreadVisita ?? null : null);
  }

  const tot = m?.total ?? media5(local + visita);
  for (const d of [-1, 0, 1]) {
    const x = tot + d, p = sinPush(todos, (h, a) => h + a, x);
    add(`Total de ${u}`, `Más de ${x} ${u}`, p, d === 0 ? m?.mas ?? null : null);
    add(`Total de ${u}`, `Menos de ${x} ${u}`, 1 - p, d === 0 ? m?.menos ?? null : null);
  }

  for (const [nombre, i, pts] of [[L, 0, local], [V, 1, visita]]) {
    const base = media5(pts);
    for (const x of [base - 1, base, base + 1].filter(x => x > 0)) {
      const p = sumar(todos, (...s) => s[i] > x);
      add(`${u[0].toUpperCase()}${u.slice(1)} por equipo`, `${nombre} más de ${x} ${u}`, p);
      add(`${u[0].toUpperCase()}${u.slice(1)} por equipo`, `${nombre} menos de ${x} ${u}`, 1 - p);
    }
  }

  const corto = marcadoresPosibles(cfg, local, visita, { fraccion: cfg.f1, extra: false });
  const tramo = cfg.tramo; // 'en el 1er periodo' / 'en las primeras 5 entradas'
  add(cfg.tramoNombre, `${L} gana ${cfg.tramoObjeto}`, sumar(corto, (h, a) => h > a));
  add(cfg.tramoNombre, `${V} gana ${cfg.tramoObjeto}`, sumar(corto, (h, a) => a > h));
  add(cfg.tramoNombre, `Empate ${tramo}`, sumar(corto, (h, a) => h === a));
  const xc = media5((local + visita) * cfg.f1), pc = sumar(corto, (h, a) => h + a > xc);
  add(cfg.tramoNombre, `Más de ${xc} ${u} ${tramo}`, pc);
  add(cfg.tramoNombre, `Menos de ${xc} ${u} ${tramo}`, 1 - pc);

  for (const [nombre, signo] of [[L, 1], [V, -1]]) {
    add('Margen de victoria', `${nombre} gana por 1`, sumar(todos, (h, a) => (h - a) * signo === 1));
    add('Margen de victoria', `${nombre} gana por 2`, sumar(todos, (h, a) => (h - a) * signo === 2));
    add('Margen de victoria', `${nombre} gana por 3 o más`, sumar(todos, (h, a) => (h - a) * signo >= 3));
  }

  const empate = sumar(regular, (h, a) => h === a);
  add('Especiales', `Se va a ${cfg.extra}`, empate);
  add('Especiales', `No se va a ${cfg.extra}`, 1 - empate);
  const ambos = sumar(todos, (h, a) => h >= 2 && a >= 2);
  add('Especiales', `Ambos equipos hacen 2 o más ${u}`, ambos);
  for (const [h, a, p] of [...regular].sort((x, y) => y[2] - x[2]).slice(0, 4)) add('Marcador exacto (tiempo regular)', `${L} ${h} - ${a} ${V}`, p);
  return out;
}

// Todo lo que necesita el partido a partir de casas y estadística (peso calibrado por deporte).
export function modelarGoles(cfg, partido, tl, tv, kalshi = null) {
  const propio = esperadoEstadistica(cfg, partido, tl, tv);
  // segunda fuente de mercado: el ganador se promedia entre la casa y Kalshi
  let momios = partido.momios;
  if (kalshi != null) {
    const casa = momios?.local && momios?.visita ? probCasa(momios.local, momios.visita) : null;
    const p = casa == null ? kalshi : (casa + kalshi) / 2;
    momios = { ...momios, local: 1 / p, visita: 1 / (1 - p) };
  }
  const casas = esperadoMercado(cfg, momios, propio);
  const peso = cfg.peso ?? PESO_CASAS;
  const mezclar = k => (casas ? peso * casas[k] + (1 - peso) * propio[k] : propio[k]);
  const local = mezclar('local'), visita = mezclar('visita');
  const gana = e => (e ? sumar(marcadoresPosibles(cfg, e.local, e.visita), (h, a) => h > a) : null);
  const p = gana({ local, visita });
  return {
    margen: local - visita, total: local + visita,
    ganador: { local: p, visita: 1 - p },
    fuentes: { casas: gana(casas), propia: gana(propio), espn: null, kalshi },
    lista: mercadosGoles(cfg, partido, local, visita),
    soloEstadistica: mercadosGoles(cfg, partido, propio.local, propio.visita),
  };
}

export function vivoGoles(cfg, partido, margen, total) {
  const jugados = cfg.minutos
    ? (partido.periodo - 1) * cfg.porCuarto + (cfg.porCuarto - partido.reloj / 60)
    : partido.periodo - 0.5; // béisbol: entradas
  const duracion = cfg.minutos ?? 9;
  const queda = acotar((duracion - jugados) / duracion, 0.05, 1);
  const base = [partido.local.marcador, partido.visita.marcador];
  const finales = marcadoresPosibles(cfg, Math.max((total + margen) / 2, 0.2), Math.max((total - margen) / 2, 0.2), { fraccion: queda, base });
  const local = sumar(finales, (h, a) => h > a);
  return {
    local, visita: 1 - local, queda,
    totalProyectado: Math.round((base[0] + base[1] + total * queda) * 10) / 10,
    margenProyectado: Math.round((base[0] - base[1] + margen * queda) * 10) / 10,
  };
}

// Líneas de equipo publicadas por la casa (periodos / primeras 5 entradas y total por equipo).
export function mercadosDeCasaGoles(cfg, partido, items = []) {
  const { local, visita } = partido.esperado;
  const equipos = { [partido.local.id]: [partido.local.corto, null, local], [partido.visita.id]: [partido.visita.corto, null, visita] };
  const out = [];
  const par = (grupo, [n1, p1, c1], [n2, , c2], ajuste) => {
    const p = acotar(PESO_CASAS * (corregirSesgo(probCasa(c1, c2), ajuste) ?? p1) + (1 - PESO_CASAS) * p1, 0.005, 0.995);
    out.push({ grupo, mercado: n1, prob: p, cuota: c1 }, { grupo, mercado: n2, prob: 1 - p, cuota: c2 });
  };
  const de = tipo => items.filter(x => x.tipo === tipo && x.cuota);
  for (const [en, es, f] of cfg.tramosCasa) {
    const m = marcadoresPosibles(cfg, local, visita, { fraccion: f, extra: false });
    const grupo = `${es} (línea de la casa)`;
    const [mas, menos] = de(`${en} ${cfg.totalCasa}`);
    if (mas && menos && mas.linea != null) {
      const p = sinPush(m, (h, a) => h + a, mas.linea);
      par(grupo, [`Más de ${mas.linea} ${cfg.unidad} en ${es}`, p, mas.cuota], [`Menos de ${mas.linea} ${cfg.unidad} en ${es}`, 1 - p, menos.cuota]);
    }
  }
  for (const id of Object.keys(equipos)) {
    const [nombre, , pts] = equipos[id];
    const filas = items.filter(x => x.tipo === cfg.totalEquipoCasa && x.equipo === id && x.cuota && x.linea != null);
    const mas = filas[0], menos = filas.slice(1).find(x => x.linea === mas?.linea);
    if (!mas || !menos) continue;
    const reparte = reparto(cfg, pts);
    const p = reparte.reduce((a, q, n) => (n > mas.linea ? a + q : a), 0);
    par('Puntos por equipo (línea de la casa)', [`${nombre} más de ${mas.linea} ${cfg.unidad} (equipo)`, p, mas.cuota], [`${nombre} menos de ${mas.linea} ${cfg.unidad} (equipo)`, 1 - p, menos.cuota], cfg.sesgo?.equipo);
  }
  return out;
}
