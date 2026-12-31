// Cómo va o cómo quedó cada evento de una apuesta guardada, para marcarla ganada o perdida.
import { json, vivoDe, ESPN } from './datos.js';
import { marcadores } from './deportes/equipos.js';
import { resultadoUFC } from './deportes/ufc.js';
import { resultadoTenis } from './deportes/tenis.js';

const dia = t => new Date(t).toISOString().slice(0, 10).replaceAll('-', '');

async function futbol(id, fecha) {
  for (const corrimiento of [0, -864e5]) {
    const f = dia(fecha + corrimiento);
    const j = await json(`${ESPN}/site/v2/sports/soccer/all/scoreboard?dates=${f}&limit=600`, 60e3, `resultados_${f}`);
    const ev = j.events?.find(e => e.id === id);
    if (ev) {
      const v = vivoDe(ev, null);
      return { ...v, estado: ev.status.type.state };
    }
  }
  return null;
}

async function equipos(deporte, id, fecha) {
  const d = Math.round((fecha - Date.now()) / 864e5);
  const p = (await marcadores(deporte, d - 1, d + 1, 60e3)).find(x => x.id === id);
  if (!p) return null;
  const lado = l => ({ nombre: l.nombre, corto: l.corto, marcador: l.marcador });
  return { estado: p.estado, local: lado(p.local), visita: lado(p.visita) };
}

export async function resultado(deporte, id, fecha) {
  if (deporte === 'futbol') return futbol(id, fecha);
  if (['nba', 'nfl', 'nhl', 'mlb'].includes(deporte)) return equipos(deporte, id, fecha);
  if (deporte === 'ufc') return resultadoUFC(id, fecha);
  if (deporte === 'tenis') return resultadoTenis(id, fecha);
  return null; // boxeo y F1 se marcan a mano
}

// "deporte:id:fechaEnMilisegundos", hasta 20 separados por comas.
export async function resultados(lista) {
  const claves = String(lista ?? '').split(',').filter(x => /^[a-z0-9]{2,6}:[A-Z0-9]{1,30}:\d{12,14}$/.test(x)).slice(0, 20);
  const salida = {};
  for (const clave of claves) {
    const [deporte, id, fecha] = clave.split(':');
    const r = await resultado(deporte, id, Number(fecha)).catch(e => (console.warn(`Resultado ${clave}: ${e.message}`), null));
    if (r) salida[`${deporte}:${id}`] = r;
  }
  return salida;
}
