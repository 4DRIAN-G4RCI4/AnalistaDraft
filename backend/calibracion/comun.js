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

// ---------- ¿un factor aporta algo sobre lo que ya se sabe? ----------
export const logit = p => Math.log(Math.min(0.999, Math.max(0.001, p)) / (1 - Math.min(0.999, Math.max(0.001, p))));
export const logistica = z => 1 / (1 + Math.exp(-z));

// Regresión logística por Newton (con una pizca de ridge). X: filas de números; y: 0/1.
export function regresion(X, y, ridge = 1) {
  const k = X[0].length;
  let w = Array(k).fill(0);
  for (let it = 0; it < 12; it++) {
    const g = w.map(v => ridge * v), H = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? ridge : 0)));
    for (let n = 0; n < X.length; n++) {
      const x = X[n], p = logistica(x.reduce((a, v, i) => a + v * w[i], 0)), e = p - y[n], h = p * (1 - p);
      for (let i = 0; i < k; i++) { g[i] += e * x[i]; for (let j = 0; j < k; j++) H[i][j] += h * x[i] * x[j]; }
    }
    // resolver H·d = g (Gauss)
    const M = H.map((f, i) => [...f, g[i]]);
    for (let c = 0; c < k; c++) for (let f = 0; f < k; f++) if (f !== c && M[c][c]) { const m = M[f][c] / M[c][c]; for (let j = c; j <= k; j++) M[f][j] -= m * M[c][j]; }
    w = w.map((v, i) => v - (M[i][i] ? M[i][k] / M[i][i] : 0));
  }
  return w;
}

// Compara variantes: se ajusta con los casos viejos y se mide en los recientes.
// casos: [{ si, base, f: { nombre: número } }] en orden de fecha. base es la probabilidad del mercado.
export function probarFactores(casos, variantes, titulo = '', corte = 0.6) {
  const n = Math.floor(casos.length * corte), ent = casos.slice(0, n), pru = casos.slice(n);
  const filas = (xs, cols) => xs.map(c => [1, logit(c.base), ...cols.map(k => c.f[k])]);
  const perdidas = cols => {
    const w = regresion(filas(ent, cols), ent.map(c => +c.si));
    return { w, l: filas(pru, cols).map((x, i) => logLoss(logistica(x.reduce((a, v, j) => a + v * w[j], 0)), pru[i].si)) };
  };
  const cruda = pru.map(c => logLoss(c.base, c.si)), base = perdidas([]);
  console.log(`${titulo} n=${casos.length} prueba=${pru.length} | mercado tal cual ${media(cruda).toFixed(5)} | recalibrado ${media(base.l).toFixed(5)} (b=${base.w[1].toFixed(3)})`);
  for (const cols of variantes) {
    const r = perdidas(cols);
    const d = r.l.map((x, i) => base.l[i] - x), m = media(d), ee = Math.sqrt(media(d.map(x => (x - m) ** 2)) / d.length);
    console.log(`   +${cols.join(',').padEnd(34)} mejora ${(m * 1e4).toFixed(2).padStart(7)}e-4  (t=${(m / (ee || 1)).toFixed(1)})  pesos ${r.w.slice(2).map(v => v.toFixed(3)).join(' ')}`);
  }
}
