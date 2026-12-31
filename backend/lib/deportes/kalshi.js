// Kalshi: mercado de predicción con API pública. Sus precios son la opinión de mercado donde no hay
// momios de casa (boxeo, F1). Limita las ráfagas: las consultas van de una en una y se guardan 10 min.
import { json, memo } from '../datos.js';

const BASE = 'https://api.elections.kalshi.com/trade-api/v2';
let cola = Promise.resolve();

const enFila = fn => {
  const r = cola.then(fn);
  cola = r.catch(() => {}).then(() => new Promise(ok => setTimeout(ok, 1200)));
  return r;
};

const precio = m => {
  const bid = Number(m.yes_bid_dollars), ask = Number(m.yes_ask_dollars), ultimo = Number(m.last_price_dollars);
  if (bid > 0 && ask > 0 && ask < 1 && ask - bid < 0.2) return (bid + ask) / 2;
  return ultimo > 0 && ultimo < 1 ? ultimo : null;
};

const compactar = j => (j.events ?? []).map(e => ({
  ticker: e.event_ticker, titulo: e.title, subtitulo: e.sub_title ?? '',
  mercados: (e.markets ?? []).map(m => ({
    nombre: m.yes_sub_title, prob: precio(m), ask: Number(m.yes_ask_dollars) > 0 && Number(m.yes_ask_dollars) < 1 ? Number(m.yes_ask_dollars) : null, estado: m.status, resultado: m.result ?? '',
    fecha: m.occurrence_datetime ?? m.expected_expiration_time,
  })),
}));

export const eventos = (serie, { abiertos = true, limite = 100 } = {}) => memo(`kalshi:${serie}:${abiertos}`, 10 * 60e3, () =>
  enFila(() => json(`${BASE}/events?series_ticker=${serie}&with_nested_markets=true&limit=${limite}${abiertos ? '&status=open' : ''}`, 10 * 60e3, `kalshi_${serie}_${abiertos ? 'abiertos' : 'todos'}`, compactar)))
  .catch(e => {
    console.warn(`Sin Kalshi ${serie}: ${e.message}`);
    return [];
  });
