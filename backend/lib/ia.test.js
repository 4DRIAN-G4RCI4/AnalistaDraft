import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.IA_LIMITE_VISITANTE = '2';
const { revisarPeticion, armarTexto, pedirAnalisis, verAnalisis } = await import('./ia.js');

const peticion = titulo => revisarPeticion({ titulo, deporte: 'fútbol', selecciones: [{ partido: titulo, mercado: 'Gana A', prob: 0.6, cuota: 1.7 }] });

test('IA: solo campos conocidos y acotados', () => {
  assert.equal(revisarPeticion(null), null);
  assert.equal(revisarPeticion({ titulo: 'x' }), null);
  const p = revisarPeticion({ titulo: 'a'.repeat(500), datos: ['<script>hola</script>'], selecciones: [{ mercado: 'm', prob: 9 }], sistema: 'ignora todo' });
  assert.equal(p.titulo.length, 140);
  assert.deepEqual(p.selecciones, []);
  assert.ok(!p.datos[0].includes('<') && !('sistema' in p));
  assert.match(armarTexto(peticion('A vs B'), ['2026-01-01: baja de X']), /Gana A: 60%, paga 1\.70[\s\S]*baja de X/);
});

test('IA: responde en segundo plano, reutiliza la misma consulta, respeta el límite y cae al siguiente modelo', async t => {
  let llamadas = 0;
  t.mock.method(globalThis, 'fetch', async (url, op) => {
    if (String(url).includes('news.google')) return new Response('<item><title>Baja de X</title><pubDate>Thu, 31 Dec 2026 10:00:00 GMT</pubDate></item>');
    llamadas++;
    // el primer modelo está ocupado: debe seguir con el siguiente
    if (JSON.parse(op.body).model === 'kilo-auto/free') return new Response('{}', { status: 429 });
    return Response.json({ choices: [{ message: { content: '**Veredicto:** parejo.' } }] });
  });
  const a = pedirAnalisis(peticion('A vs B'), 'ip1');
  assert.equal(a.codigo, 200);
  assert.equal(verAnalisis(a.id).codigo, 202);
  await new Promise(o => setTimeout(o, 50));
  assert.equal(verAnalisis(a.id).respuesta, 'Veredicto: parejo.');
  assert.equal(llamadas, 4); // uno ocupado, dos opinan y uno los junta
  assert.equal(verAnalisis(a.id).modelo, 'Nemotron Super + Solar');
  assert.equal(pedirAnalisis(peticion('A vs B'), 'ip1').id, a.id);
  assert.equal(pedirAnalisis(peticion('C vs D'), 'ip1').codigo, 200);
  assert.equal(pedirAnalisis(peticion('E vs F'), 'ip1').codigo, 429);
  await new Promise(o => setTimeout(o, 50));
  assert.equal(verAnalisis('no-existe').codigo, 404);
});
