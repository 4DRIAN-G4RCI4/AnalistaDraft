// Caché permanente opcional en Upstash (Redis por HTTP, sin librerías). En Render gratis el disco y la
// memoria se borran al dormirse el servidor; con esto lo ya descargado sobrevive.
// Se activa solo si existen UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_TOKEN.
import zlib from 'node:zlib';

const GUARDAR_SEG = 3 * 24 * 3600; // copia de respaldo por si la fuente falla
const MAX_BYTES = 900_000; // el plan gratis no acepta valores enormes

export const activo = () => Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);

async function comando(cmd) {
  const r = await fetch(process.env.UPSTASH_REDIS_REST_URL, {
    method: 'POST', body: JSON.stringify(cmd), signal: AbortSignal.timeout(4000),
    headers: { authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}` },
  });
  if (!r.ok) throw new Error(`Redis ${r.status}`);
  return (await r.json()).result;
}

// { t: cuándo se guardó, v: datos } o null. Un fallo de Redis nunca rompe el sitio.
export async function leer(clave) {
  if (!activo()) return null;
  try {
    const x = await comando(['GET', `ad:${clave}`]);
    return x ? JSON.parse(zlib.gunzipSync(Buffer.from(x, 'base64')).toString()) : null;
  } catch {
    return null;
  }
}

export function guardar(clave, v, ttlMs) {
  if (!activo()) return;
  const x = zlib.gzipSync(JSON.stringify({ t: Date.now(), v })).toString('base64');
  if (x.length > MAX_BYTES) return;
  comando(['SET', `ad:${clave}`, x, 'EX', Math.max(Math.ceil(ttlMs / 1000), GUARDAR_SEG)]).catch(e => console.warn(e.message));
}
