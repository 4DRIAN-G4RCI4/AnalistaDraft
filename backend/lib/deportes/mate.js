// Utilidades estadísticas compartidas por NBA, NFL y tenis.
import { distNB, decimal } from '../modelo.js';

// Peso del mercado al mezclarlo con la estadística. En todo lo que se pudo medir contra momios reales,
// la estadística sola fue peor que el mercado y casi no le sumaba.
export const PESO_CASAS = 0.95;
export const acotar = (x, a, b) => Math.min(b, Math.max(a, x));

// Normal estándar acumulada (Abramowitz-Stegun 26.2.17, error < 1e-7)
export function phi(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const p = 0.3989422804014327 * Math.exp(-z * z / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

// Inversa de phi por bisección
export function phiInv(p) {
  const x = acotar(p, 0.001, 0.999);
  let a = -4, b = 4;
  for (let i = 0; i < 50; i++) {
    const m = (a + b) / 2;
    if (phi(m) < x) a = m; else b = m;
  }
  return (a + b) / 2;
}

// Línea de casa más cercana terminada en .5
export const media5 = x => Math.floor(x) + 0.5;

export const promedio = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export function desviacion(xs) {
  if (xs.length < 2) return 0;
  const m = promedio(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

// P(X > linea) para un conteo (puntos, rebotes, triples, recepciones...): binomial negativa.
export function probMasConteo(media, dispersion, linea) {
  if (!(media > 0)) return 0;
  const k = acotar(dispersion, 1.02, 8);
  const max = Math.ceil(Math.max(media + 8 * Math.sqrt(media * k), linea)) + 10;
  return distNB(media, k, max).reduce((a, p, n) => (n > linea ? a + p : a), 0);
}

// Corrige el sesgo medido de un momio: [a, b] -> logística(a + b * logit(p)). Sin ajuste, p tal cual.
export function corregirSesgo(p, ajuste) {
  if (!ajuste || p == null) return p;
  const x = acotar(p, 0.004, 0.996);
  return 1 / (1 + Math.exp(-(ajuste[0] + ajuste[1] * Math.log(x / (1 - x)))));
}

// Probabilidad de la primera opción sin el margen de la casa. Con un solo lado se quita ~7% de margen.
export function probCasa(cuotaSi, cuotaNo) {
  if (cuotaSi > 1 && cuotaNo > 1) return (1 / cuotaSi) / (1 / cuotaSi + 1 / cuotaNo);
  if (cuotaSi > 1) return acotar(0.93 / cuotaSi, 0.01, 0.97);
  return null;
}

// Momio americano (texto de ESPN) -> decimal; "EVEN" es +100
export const dec = m => (m === 'EVEN' ? 2 : decimal(m));
export const redondear = (x, n = 2) => (x == null ? null : Math.round(x * 10 ** n) / 10 ** n);
