import test from 'node:test';
import assert from 'node:assert/strict';
import { compatibles } from './resumen.js';

const partido = { local: { corto: 'Pelicans' }, visita: { corto: 'Lakers' } };
const s = mercado => ({ mercado });

test('no combina selecciones que juntas casi no pueden pasar', () => {
  const cabe = compatibles(partido, { margen: -12.9, total: 226.3, sdMargen: 13.5, sdTotal: 18 });
  const dos = [s('Lakers -11.5'), s('Menos de 226.5 puntos')];
  assert.ok(cabe([dos[0]], dos[1]));
  assert.ok(!cabe(dos, s('Pelicans más de 106.5 puntos')));
  assert.ok(!cabe(dos, s('Más de 113.5 puntos en 1ª mitad')));
  assert.ok(cabe(dos, s('Lakers gana la 1ª mitad')));
  assert.ok(!cabe([s('Gana Pelicans')], s('Lakers -5.5')));
  assert.ok(!cabe([s('Gana Lakers')], s('Lakers -5.5')), 'redundantes');
});

test('con goles usa marcadores enteros', () => {
  const cabe = compatibles(partido, { margen: 0.5, total: 6, sdMargen: 0 });
  assert.ok(cabe([s('Gana Pelicans')], s('Más de 5.5 goles')));
  assert.ok(!cabe([s('Menos de 2.5 goles')], s('Lakers más de 2.5 goles')));
});
