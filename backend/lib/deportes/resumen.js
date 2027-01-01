// "Lo más recomendable" y los parlays de un evento: igual para todos los deportes.
const HORA = 3600e3;

// Qué marcador final cumple una selección: (puntos local, puntos visita) -> sí o no. null = no depende solo de eso.
function condicion(mercado, L, V) {
  const lado = n => (n === L ? 1 : n === V ? -1 : 0);
  const de = (n, h, a) => (n === L ? h : a);
  let m;
  if ((m = /^Gana (.+)$/.exec(mercado)) && lado(m[1])) return (h, a) => (h - a) * lado(m[1]) > 0;
  if ((m = /^(Más|Menos) de ([\d.]+) (?:puntos|goles|carreras)$/.exec(mercado))) return (h, a) => (m[1] === 'Más' ? h + a > +m[2] : h + a < +m[2]);
  if ((m = /^(.+) (más|menos) de ([\d.]+) (?:puntos|goles|carreras)$/.exec(mercado)) && lado(m[1])) return (h, a) => (m[2] === 'más' ? de(m[1], h, a) > +m[3] : de(m[1], h, a) < +m[3]);
  if ((m = /^(.+) gana por (\d+)(?: o más| a (\d+))?$/.exec(mercado)) && lado(m[1])) {
    const desde = +m[2], hasta = m[3] ? +m[3] : /o más/.test(mercado) ? 999 : desde;
    return (h, a) => { const d = (h - a) * lado(m[1]); return d >= desde - 0.5 && d < hasta + 0.5; };
  }
  if ((m = /^Ambos equipos hacen (\d+) o más/.exec(mercado))) return (h, a) => Math.min(h, a) >= +m[1];
  if ((m = /^(.+) ([+-][\d.]+)$/.exec(mercado)) && lado(m[1])) return (h, a) => (h - a) * lado(m[1]) + +m[2] > 0;
  return null;
}

// Marcadores posibles con su peso: normales para puntos, Poisson para goles y carreras.
function marcadores({ margen, total, sdMargen, sdTotal }) {
  const lista = [];
  if (sdMargen) {
    for (let i = -40; i <= 40; i++) {
      for (let j = -40; j <= 40; j++) {
        const m = margen + (i / 10) * sdMargen, t = total + (j / 10) * sdTotal;
        lista.push([(t + m) / 2, (t - m) / 2, Math.exp(-((i / 10) ** 2 + (j / 10) ** 2) / 2)]);
      }
    }
  } else {
    const poisson = media => { const p = [Math.exp(-media)]; for (let k = 1; k <= 25; k++) p.push(p[k - 1] * media / k); return p; };
    const local = poisson(Math.max(0.1, (total + margen) / 2)), visita = poisson(Math.max(0.1, (total - margen) / 2));
    local.forEach((a, h) => visita.forEach((b, v) => lista.push([h, v, a * b])));
  }
  return lista;
}

// Rechaza selecciones que, juntas, casi no pueden pasar (p. ej. paliza + total bajo + el que pierde anota mucho).
export function compatibles(partido, esperado) {
  const L = partido.local.corto, V = partido.visita.corto;
  const posibles = marcadores(esperado), suma = posibles.reduce((a, x) => a + x[2], 0);
  const prob = conds => posibles.reduce((a, [h, v, w]) => (conds.every(c => c(h, v)) ? a + w : a), 0) / suma;
  const sentido = x => (/^(?:.+ )?(Más|más) de .*(puntos|goles|carreras)/.test(x.mercado) ? 1 : /^(?:.+ )?(Menos|menos) de .*(puntos|goles|carreras)/.test(x.mercado) ? -1 : 0);
  const total = x => /^(Más|Menos) de /.test(x.mercado);
  return (piernas, x) => {
    // mitades y cuartos no se pueden simular aquí: al menos no van en contra del total del partido
    const todas = [...piernas, x];
    const completo = todas.find(y => total(y) && !/ en /.test(y.mercado));
    if (completo && todas.some(y => total(y) && / en /.test(y.mercado) && sentido(y) !== sentido(completo))) return false;
    const conds = todas.map(y => condicion(y.mercado, L, V)).filter(Boolean);
    const nueva = condicion(x.mercado, L, V);
    // si una selección ya incluye a la otra (gana y -5.5) no aporta nada y la casa no deja combinarlas
    if (nueva && conds.slice(0, -1).some(c => prob([c, nueva]) >= 0.97 * Math.min(prob([c]), prob([nueva])))) return false;
    return conds.length < 2 || prob(conds) >= 0.6 * conds.reduce((a, c) => a * prob([c]), 1);
  };
}

export function armarResumen(partido, mercadosLista, { fuertes = [], alertas = [], razonDe, hayMomios, min = 0.6, cabe = () => true }) {
  const elegir = (desde, hasta, n, filtro = cabe) => {
    const grupos = new Set();
    return mercadosLista.filter(x => x.prob >= desde && x.prob <= hasta)
      // primero lo que tiene momio real, luego lo más probable
      .sort((a, b) => (b.cuota ? 1 : 0) - (a.cuota ? 1 : 0) || b.prob - a.prob)
      .reduce((elegidas, x) => {
        if (elegidas.length < n && !grupos.has(x.grupo) && filtro(elegidas, x)) { grupos.add(x.grupo); elegidas.push(x); }
        return elegidas;
      }, [])
      .map(x => ({ mercado: x.mercado, nombre: x.mercado, prob: x.prob, cuota: x.cuota, grupo: x.grupo, razon: razonDe(x) }));
  };
  // la lista de recomendadas es suelta: no se apuestan juntas
  const lista = elegir(min, 0.85, 5, () => true);
  const top = lista[0];
  const nivel = !top ? 'baja' : top.cuota && top.prob >= 0.68 && alertas.length < 2 ? 'alta' : top.prob >= 0.62 ? 'media' : 'baja';
  const horas = (new Date(partido.fecha) - Date.now()) / HORA;
  const cuando = !hayMomios ? { momento: 'esperar', texto: 'Espera a que salgan los momios.' }
    : horas > 26 ? { momento: 'esperar', texto: 'Falta más de un día: las líneas y las bajas todavía pueden cambiar.' }
    : { momento: 'ahora', texto: 'Los momios ya están publicados.' };
  const parlay = (nombre, descripcion, piernas) => (piernas.length >= 2 ? {
    nombre, descripcion, piernas,
    prob: piernas.reduce((a, x) => a * x.prob, 1),
    cuotaCasa: piernas.every(x => x.cuota) ? piernas.reduce((a, x) => a * x.cuota, 1) : null,
  } : null);
  return {
    nivel, cuando, fuertes, alertas,
    destacadas: { lista },
    parlays: [
      parlay('Factible', 'Las selecciones más probables de este evento: menor riesgo y pago moderado.', elegir(0.64, 0.85, 5)),
      parlay('Soñador', 'Más selecciones y más pago; falla mucho más seguido.', elegir(0.3, 0.66, 5)),
    ].filter(Boolean),
  };
}

// Parlay "más probable" de una lista de eventos: la mejor selección de cada uno, máximo 4.
export function parlayLista(partidos) {
  const piernas = partidos
    .filter(p => p.resumen.destacadas.lista[0])
    .map(p => ({ partidoId: p.id, partido: p.titulo, fecha: p.fecha, ...p.resumen.destacadas.lista[0] }))
    .sort((a, b) => b.prob - a.prob).slice(0, 4);
  if (piernas.length < 2) return { masProbable: null, conValor: null };
  const prob = piernas.reduce((a, x) => a * x.prob, 1);
  return { masProbable: { piernas, prob, cuotaJusta: 1 / prob, cuotaCasa: piernas.every(x => x.cuota) ? piernas.reduce((a, x) => a * x.cuota, 1) : null }, conValor: null };
}
