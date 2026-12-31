// "Lo más recomendable" y los parlays de un evento: igual para todos los deportes.
const HORA = 3600e3;

export function armarResumen(partido, mercadosLista, { fuertes = [], alertas = [], razonDe, hayMomios, min = 0.6 }) {
  const elegir = (desde, hasta, n) => {
    const grupos = new Set();
    return mercadosLista.filter(x => x.prob >= desde && x.prob <= hasta)
      // primero lo que tiene momio real, luego lo más probable
      .sort((a, b) => (b.cuota ? 1 : 0) - (a.cuota ? 1 : 0) || b.prob - a.prob)
      .filter(x => !grupos.has(x.grupo) && grupos.add(x.grupo))
      .slice(0, n)
      .map(x => ({ mercado: x.mercado, nombre: x.mercado, prob: x.prob, cuota: x.cuota, grupo: x.grupo, razon: razonDe(x) }));
  };
  const lista = elegir(min, 0.85, 5);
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
      parlay('Factible', 'De 2 a 3 selecciones probables de este evento.', elegir(0.64, 0.85, 3)),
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
