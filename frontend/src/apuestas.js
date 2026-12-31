// Mis apuestas: se guardan en este dispositivo (no hay cuentas) y se marcan ganadas o perdidas solas
// cuando el resultado se puede leer; lo demás se marca a mano.
import { evaluar } from "./evaluar.js";

const CLAVE = "analista-apuestas";
export const EVENTO = "analista-apuestas";

export function leer() {
  try {
    const x = JSON.parse(localStorage.getItem(CLAVE));
    return Array.isArray(x) ? x : [];
  } catch {
    return [];
  }
}

export function escribir(lista) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(lista.slice(0, 500)));
  } catch {
    // sin espacio o en modo privado: se pierde al cerrar
  }
  globalThis.dispatchEvent?.(new Event(EVENTO));
}

export function nueva(piernas, { monto, momio }) {
  return {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    creada: new Date().toISOString(),
    monto,
    momio,
    estado: "pendiente",
    piernas: piernas.map(({ partidoId, partido, fecha, mercado, prob, cuota, deporte, manual }) => ({ partidoId, partido, fecha, mercado, prob, cuota, deporte, manual })),
  };
}

const signo = (x) => (x > 0 ? "si" : x < 0 ? "no" : "nula");
const nombresDe = (l) => [l?.nombre, l?.corto].filter(Boolean).sort((a, b) => b.length - a.length);

// "si" | "no" | "nula" | "pendiente" | null (hay que marcarla a mano)
export function resolverPierna(x, r) {
  if (!r) return null;
  if (x.deporte === "futbol") {
    // el boleto guarda los nombres de los equipos; el evaluador habla de Local y Visita
    let m = x.mercado;
    for (const [lado, nombre] of [["Local", r.local.nombre], ["Visita", r.visita.nombre]]) m = m.split(nombre).join(lado);
    m = m.replace(/^Gana (Local|Visita)$/, "$1").replace(/^Empate$/, "Empate");
    return evaluar(m, r);
  }
  if (r.estado !== "post") return "pendiente";
  if (r.retiro) return null;
  let m = x.mercado;
  for (const n of nombresDe(r.local)) m = m.split(n).join("§L");
  for (const n of nombresDe(r.visita)) m = m.split(n).join("§V");
  let g = m.match(/^Gana §([LV])$/);
  if (g) return r.ganador !== undefined ? (r.ganador ? (r.ganador === (g[1] === "L" ? "local" : "visita") ? "si" : "no") : "nula") : signo((r.local.marcador - r.visita.marcador) * (g[1] === "L" ? 1 : -1));
  const l = r.local.marcador, v = r.visita.marcador;
  if (!Number.isFinite(l) || !Number.isFinite(v)) return null;
  g = m.match(/^§([LV]) ([+-]\d+(?:\.\d+)?)$/);
  if (g) return signo((g[1] === "L" ? l - v : v - l) + Number(g[2]));
  g = m.match(/^(?:§([LV]) )?([Mm]ás|[Mm]enos) de (\d+(?:\.\d+)?) (puntos|goles|carreras)$/);
  if (g) {
    const valor = g[1] === "L" ? l : g[1] === "V" ? v : l + v;
    return signo((valor - Number(g[3])) * (/m[aá]s/i.test(g[2]) ? 1 : -1));
  }
  g = m.match(/^§([LV]) gana por (\d+)(?: a (\d+)| o más)$/);
  if (g) {
    const dif = g[1] === "L" ? l - v : v - l;
    return dif >= Number(g[2]) && (!g[3] || dif <= Number(g[3])) ? "si" : "no";
  }
  return null; // mitades, cuartos, jugadores, método de victoria…
}

export function estadoDe(piernas) {
  if (piernas.some((x) => x.estado === "no")) return "perdida";
  if (piernas.every((x) => x.estado === "si" || x.estado === "nula")) return piernas.every((x) => x.estado === "nula") ? "anulada" : "ganada";
  return "pendiente";
}

export function ganancia(a) {
  if (a.estado === "perdida") return -a.monto;
  if (a.estado !== "ganada") return 0;
  // una selección anulada sale del parlay: su momio se quita del total
  const anuladas = a.piernas.filter((x) => x.estado === "nula").reduce((c, x) => c * (x.cuota ?? 1), 1);
  return a.monto * (Math.max(1, a.momio / anuladas) - 1);
}

export function resumenApuestas(lista) {
  const cerradas = lista.filter((a) => a.estado === "ganada" || a.estado === "perdida");
  const apostado = cerradas.reduce((s, a) => s + a.monto, 0);
  const neto = cerradas.reduce((s, a) => s + ganancia(a), 0);
  const ganadas = cerradas.filter((a) => a.estado === "ganada").length;
  let acumulado = 0;
  const curva = [...cerradas].sort((a, b) => a.creada.localeCompare(b.creada)).map((a) => ({ fecha: a.creada, total: (acumulado += ganancia(a)) }));
  return { total: lista.length, pendientes: lista.filter((a) => a.estado === "pendiente").length, ganadas, perdidas: cerradas.length - ganadas, apostado, neto, roi: apostado ? neto / apostado : null, acierto: cerradas.length ? ganadas / cerradas.length : null, curva };
}

export const claveDe = (x) => (x.deporte && !x.manual && x.partidoId && x.fecha ? `${x.deporte}:${x.partidoId}:${Date.parse(x.fecha)}` : null);

// Pide los resultados de lo pendiente y devuelve la lista actualizada con lo que cambió.
export async function actualizar(pedirJson) {
  const lista = leer();
  const claves = [...new Set(lista.filter((a) => a.estado === "pendiente").flatMap((a) => a.piernas.filter((x) => !["si", "no", "nula"].includes(x.estado) && Date.parse(x.fecha) < Date.now()).map(claveDe)).filter(Boolean))].slice(0, 20);
  if (!claves.length) return [];
  const datos = await pedirJson(`/api/resultados?p=${claves.join(",")}`);
  const cambios = [];
  const fresca = leer();
  for (const a of fresca) {
    if (a.estado !== "pendiente") continue;
    let decididas = 0;
    for (const x of a.piernas) {
      if (["si", "no", "nula"].includes(x.estado)) continue;
      const estado = resolverPierna(x, datos[`${x.deporte}:${x.partidoId}`]);
      if (estado && estado !== x.estado) {
        x.estado = estado;
        if (estado !== "pendiente") decididas++;
      }
    }
    a.estado = estadoDe(a.piernas);
    if (decididas || a.estado !== "pendiente") cambios.push(a);
  }
  escribir(fresca);
  return cambios;
}
