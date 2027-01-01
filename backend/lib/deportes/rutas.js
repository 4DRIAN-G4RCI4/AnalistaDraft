// Rutas /api/nba/…, /api/nfl/… y /api/tenis/…
import { datosAhora } from './ahora.js';
import { memo } from '../datos.js';
import { espn } from './fuentes.js';
import { DEPORTES, lista, analizarPartido, marcadores, resumen, tablas, enVivo, pasadas, probVivo } from './equipos.js';
import { propsDe, mejoresProps } from './props.js';
import { mercadosDeCasa } from './lineas.js';
import { lideres } from './lideres.js';
import { listaUFC, peleaUFC, pasadasUFC } from './ufc.js';
import { listaBoxeo, peleaBoxeo, pasadasBoxeo } from './boxeo.js';
import { listaF1, carreraF1, pasadasF1, tablasCampeonato } from './f1.js';
import { vivoGoles, mercadosDeCasaGoles } from './goles.js';
import { CIRCUITOS, listaTenis, partidoTenis, enVivoTenis, pasadasTenis, ranking } from './tenis.js';

const ESPERA = 18e3; // el proxy de Netlify corta a los ~26 s
const PENDIENTE = Symbol('pendiente');

// Lo pesado sigue calculándose aunque la petición ya haya respondido "pendiente": el reintento lo encuentra listo.
async function sinColgar(promesa) {
  promesa.catch(() => {});
  let t;
  const r = await Promise.race([promesa, new Promise(ok => { t = setTimeout(() => ok(PENDIENTE), ESPERA); })]);
  clearTimeout(t);
  return r;
}

const RUTA_NOTICIAS = { ufc: 'mma/ufc', boxeo: 'boxing', f1: 'racing/f1' };
const noticias = deporte => memo(`dep-noticias:${deporte}`, 30 * 60e3, () =>
  espn(`/site/v2/sports/${DEPORTES[deporte]?.ruta ?? RUTA_NOTICIAS[deporte]}/news?limit=12`, 30 * 60e3, j => ({
    articulos: (j.articles ?? []).map(a => ({ titulo: a.headline, resumen: a.description ?? '', url: a.links?.web?.href ?? null, fecha: a.published, img: a.images?.[0]?.url ?? null })),
  })).then(x => x.articulos));

async function partidoCompleto(deporte, id) {
  const atras = deporte === 'nfl' ? -7 : -3;
  const todos = await marcadores(deporte, atras, DEPORTES[deporte].dias + 2, 60e3);
  const base = todos.find(p => p.id === id);
  if (!base) return null;
  const analizado = await analizarPartido(deporte, base);
  const { res, soloEstadistica: _s, ...p } = analizado;
  const cfg = DEPORTES[deporte], goles = cfg.modelo === 'goles';
  const props = await propsDe(deporte, p).catch(e => {
    console.warn(`Sin líneas por jugador de ${id}: ${e.message}`);
    return { sinLineas: true, jugadores: [], lineasEquipo: [] };
  });
  let vivo = null, caja = [];
  if (p.estado !== 'pre') {
    // en juego o terminado: marcador de jugadores fresco
    const fresco = await resumen(deporte, id, p.estado === 'in' ? 45e3 : 30 * 60e3).catch(() => null);
    caja = fresco?.jugadores ?? [];
    if (p.estado === 'in') vivo = (goles ? vivoGoles : probVivo)(cfg, p, p.esperado.margen, p.esperado.total);
  }
  const { lineasEquipo, ...jugadores } = props;
  const ahora = p.estado === 'in' && caja.length ? datosAhora(deporte, cfg, p, caja, props.jugadores, vivo) : null;
  return {
    ...p, vivo, caja, ahora,
    mercados: [...p.mercados, ...(goles ? mercadosDeCasaGoles : mercadosDeCasa)(cfg, p, lineasEquipo)],
    props: jugadores,
    mejoresProps: p.estado === 'pre' ? mejoresProps(p, props.jugadores) : [],
    lesiones: res?.lesiones ?? [], ultimos: res?.ultimos ?? [], videos: res?.videos ?? [], noticias: res?.noticias ?? [],
  };
}

// Lo mejor por jugador de los próximos partidos (se limita a unos cuantos: cada uno lee ~30 historiales).
const propsDelDia = deporte => memo(`dep-mejores:${deporte}`, 15 * 60e3, async () => {
  const l = await lista(deporte, DEPORTES[deporte].dias);
  const salida = [];
  for (const p of l.partidos.slice(0, deporte === 'nfl' ? 4 : 5)) {
    const props = await propsDe(deporte, p).catch(() => null);
    if (props) salida.push(...mejoresProps(p, props.jugadores, 6));
  }
  return salida.sort((a, b) => b.nota - a.nota).slice(0, 18);
});

const momio = v => {
  const n = parseFloat(v);
  return n > 1 && n < 100 ? n : null;
};

export async function rutaDeportes(url) {
  const [, , deporte, recurso] = url.pathname.split('/');
  const id = url.searchParams.get('id') ?? '';

  if (deporte === 'tenis') {
    const c = url.searchParams.get('circuito') ?? 'atp';
    if (!Object.hasOwn(CIRCUITOS, c)) return [400, { error: 'Circuito inválido' }];
    if (recurso === 'partidos') return sinColgar(listaTenis(c, 7)).then(respuesta);
    if (recurso === 'envivo') return sinColgar(enVivoTenis(c)).then(respuesta);
    if (recurso === 'pasadas') return sinColgar(pasadasTenis(c)).then(respuesta);
    if (recurso === 'ranking') return [200, await ranking(c)];
    if (recurso === 'partido') {
      if (!/^\d{1,12}$/.test(id)) return [400, { error: 'Partido inválido' }];
      const momios = [momio(url.searchParams.get('m1')), momio(url.searchParams.get('m2'))];
      return sinColgar(partidoTenis(c, id, momios)).then(respuesta);
    }
    return [404, { error: 'No encontrado' }];
  }

  if (deporte === 'ufc' || deporte === 'boxeo') {
    const ufc = deporte === 'ufc';
    if (recurso === 'partidos') return sinColgar(ufc ? listaUFC() : listaBoxeo()).then(respuesta);
    if (recurso === 'pasadas') return sinColgar(ufc ? pasadasUFC() : pasadasBoxeo()).then(respuesta);
    if (recurso === 'noticias') return [200, await noticias(deporte).catch(() => [])];
    if (recurso === 'partido') {
      if (!/^[A-Z0-9]{1,30}$/.test(id)) return [400, { error: 'Pelea inválida' }];
      const momios = [momio(url.searchParams.get('m1')), momio(url.searchParams.get('m2'))];
      return sinColgar(ufc ? peleaUFC(id) : peleaBoxeo(id, momios)).then(respuesta);
    }
    return [404, { error: 'No encontrado' }];
  }

  if (deporte === 'f1') {
    if (recurso === 'partidos') return sinColgar(listaF1()).then(respuesta);
    if (recurso === 'pasadas') return sinColgar(pasadasF1()).then(respuesta);
    if (recurso === 'tablas') return [200, await tablasCampeonato()];
    if (recurso === 'noticias') return [200, await noticias(deporte).catch(() => [])];
    if (recurso === 'partido') {
      if (!/^\d{1,12}$/.test(id)) return [400, { error: 'Carrera inválida' }];
      return sinColgar(carreraF1(id)).then(respuesta);
    }
    return [404, { error: 'No encontrado' }];
  }

  if (!Object.hasOwn(DEPORTES, deporte)) return [404, { error: 'No encontrado' }];
  if (recurso === 'partidos') return sinColgar(lista(deporte, DEPORTES[deporte].dias)).then(respuesta);
  if (recurso === 'props') return sinColgar(propsDelDia(deporte)).then(respuesta);
  if (recurso === 'envivo') return sinColgar(enVivo(deporte)).then(respuesta);
  if (recurso === 'pasadas') return sinColgar(pasadas(deporte)).then(respuesta);
  if (recurso === 'tablas') return [200, await tablas(deporte)];
  if (recurso === 'jugadores') return sinColgar(lideres(deporte)).then(respuesta);
  if (recurso === 'noticias') return [200, await noticias(deporte)];
  if (recurso === 'partido') {
    if (!/^\d{1,12}$/.test(id)) return [400, { error: 'Partido inválido' }];
    return sinColgar(memo(`dep-partido:${deporte}:${id}`, 45e3, () => partidoCompleto(deporte, id))).then(respuesta);
  }
  return [404, { error: 'No encontrado' }];
}

function respuesta(r) {
  if (r === PENDIENTE) return [202, { pendiente: true }];
  if (!r) return [404, { error: 'No se encontró el partido' }];
  return [200, r];
}
