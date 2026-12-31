// Boxeo: ninguna fuente pública da estadísticas ni momios de casa. La probabilidad sale de lo que se
// paga en Kalshi (mercado de predicción) y, si el usuario los captura, de los momios de su casa.
import { memo } from '../datos.js';
import { eventos } from './kalshi.js';
import { armarResumen, parlayLista } from './resumen.js';
import { probCasa, acotar } from './mate.js';

const abierto = m => !['finalized', 'settled', 'determined', 'closed'].includes(m.estado);
const clave = t => t.split('-').slice(1).join('-'); // "KXBOXING-26DEC31AAABBB" -> "26DEC31AAABBB"

async function peleasAbiertas() {
  const todos = await eventos('KXBOXING');
  return todos.map(e => {
    const lados = e.mercados.filter(m => abierto(m) && m.prob != null && !/draw|tie|empate/i.test(m.nombre));
    return lados.length >= 2 ? { id: clave(e.ticker), lados: lados.slice(0, 2), fecha: lados[0].fecha } : null;
  }).filter(Boolean).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export function analizarBoxeo(pelea, momios = [null, null], extra = {}) {
  const [x, y] = pelea.lados;
  const mercadoK = x.prob / (x.prob + y.prob);
  const casa = momios[0] && momios[1] ? probCasa(momios[0], momios[1]) : null;
  const pA = casa == null ? mercadoK : (casa + mercadoK) / 2;
  const lista = [];
  const add = (grupo, mercado, prob, cuota = null) => lista.push({ grupo, mercado, prob: acotar(prob, 0.001, 0.999), cuota });
  add('Ganador', `Gana ${x.nombre}`, pA, momios[0]);
  add('Ganador', `Gana ${y.nombre}`, 1 - pA, momios[1]);
  if (extra.distancia != null) {
    add('¿Llega a las tarjetas?', 'La pelea llega a la distancia', extra.distancia);
    add('¿Llega a las tarjetas?', 'La pelea no llega a la distancia', 1 - extra.distancia);
  }
  const lado = (l, i) => ({ id: `${pelea.id}-${i}`, nombre: l.nombre, foto: null, record: '' });
  const partido = {
    id: pelea.id, deporte: 'boxeo', titulo: `${x.nombre} vs ${y.nombre}`, fecha: pelea.fecha, estado: 'pre',
    torneo: 'Boxeo', ronda: 'Pelea', local: lado(x, 0), visita: lado(y, 1),
    ganador: { local: pA, visita: 1 - pA }, fuentes: { kalshi: mercadoK, casas: casa },
    momios: casa == null ? null : { casa: 'Tu casa', local: momios[0], visita: momios[1] },
  };
  partido.resumen = armarResumen(partido, lista, {
    hayMomios: true,
    fuertes: [`El mercado Kalshi da ${Math.round(mercadoK * 100)}% a ${x.nombre} y ${Math.round((1 - mercadoK) * 100)}% a ${y.nombre}.`],
    alertas: ['En boxeo no hay estadística propia: la probabilidad es solo de mercado.'],
    razonDe: () => 'Según lo que se paga en el mercado.',
  });
  partido.mercados = lista;
  return partido;
}

async function distancia(id) {
  const e = (await eventos('KXBOXINGDISTANCE')).find(x => clave(x.ticker) === id);
  const m = e?.mercados.find(x => abierto(x) && x.prob != null);
  return m?.prob ?? null;
}

const compacto = ({ mercados: _m, ...p }) => p;

export const listaBoxeo = () => memo('box-lista', 10 * 60e3, async () => {
  const partidos = (await peleasAbiertas()).map(p => compacto(analizarBoxeo(p)));
  return { actualizado: new Date().toISOString(), partidos, parlays: parlayLista(partidos) };
});

export async function peleaBoxeo(id, momios) {
  const p = (await peleasAbiertas()).find(x => x.id === id);
  return p ? analizarBoxeo(p, momios, { distancia: await distancia(id) }) : null;
}

export const pasadasBoxeo = () => memo('box-pasadas', 30 * 60e3, async () => {
  const todos = await eventos('KXBOXING', { abiertos: false, limite: 100 });
  const partidos = todos.map(e => {
    const [x, y] = e.mercados.filter(m => !/draw|tie|empate/i.test(m.nombre));
    if (!x || !y || (x.resultado !== 'yes' && y.resultado !== 'yes')) return null;
    const lado = (l, i) => ({ id: `${e.ticker}-${i}`, nombre: l.nombre, foto: null });
    return {
      id: clave(e.ticker), deporte: 'boxeo', fecha: x.fecha, torneo: 'Boxeo', local: lado(x, 0), visita: lado(y, 1),
      marcador: [[x.resultado === 'yes' ? 'Ganó' : ''], [y.resultado === 'yes' ? 'Ganó' : '']], favorito: null, acerto: null,
    };
  }).filter(Boolean).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 30);
  return { partidos };
});
