// Utilidades de la calibración: descarga con caché, lectura de CSV y métricas.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const DIR = new URL('datos/', import.meta.url);

export async function bajar(url, nombre = url.replace(/^https?:\/\//, '').replace(/[^a-z0-9.]+/gi, '_')) {
  const archivo = new URL(nombre.slice(-150), DIR);
  try {
    return await readFile(archivo, 'utf8');
  } catch {
    for (const espera of [2000, 8000, null]) {
      const r = await fetch(url, { signal: AbortSignal.timeout(40000) });
      if (r.ok) {
        const t = await r.text();
        await mkdir(DIR, { recursive: true });
        await writeFile(archivo, t);
        await new Promise(o => setTimeout(o, 250));
        return t;
      }
      if (espera === null || ![403, 429, 500, 502, 503].includes(r.status)) throw new Error(`${r.status} ${url}`);
      await new Promise(o => setTimeout(o, espera));
    }
  }
}

export function csv(texto) {
  const filas = texto.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map(l => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map(c => c.replace(/,$/, '').replace(/^"|"$/g, '')));
  const [cab, ...resto] = filas;
  return resto.map(f => Object.fromEntries(cab.map((c, i) => [c, f[i] ?? ''])));
}

export const logLoss = (p, ocurrio) => -Math.log(Math.max(1e-6, ocurrio ? p : 1 - p));
export const media = xs => xs.reduce((a, b) => a + b, 0) / xs.length;

// Tabla de fiabilidad: de lo que se dijo con X% ¿cuánto pasó?
export function fiabilidad(pares, cortes = [0, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 1.01]) {
  return cortes.slice(0, -1).map((a, i) => {
    const x = pares.filter(([p]) => p >= a && p < cortes[i + 1]);
    return x.length ? `${Math.round(a * 100)}+: dijo ${(100 * media(x.map(y => y[0]))).toFixed(1)} pasó ${(100 * media(x.map(y => (y[1] ? 1 : 0)))).toFixed(1)} (n=${x.length})` : null;
  }).filter(Boolean);
}
