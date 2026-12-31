import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armar, parecido, leerPolymarket } from './comparar.js';

test('nombres: apodo, inicial y derbis', () => {
  assert.ok(parecido('Sacramento Kings', 'Kings', 'nba'));
  assert.ok(!parecido('Ana Serrano', 'Lucia Serrano', 'boxeo'));
  assert.ok(parecido('Manchester United', 'Manchester United', 'futbol') > parecido('Manchester United', 'Manchester City', 'futbol'));
});

test('elige el mejor momio, respeta el orden local/visita y marca valor solo con dos casas', () => {
  const juego = { id: '1', fecha: '2027-01-01T20:00Z', titulo: 'B @ A', lados: [{ nombre: 'Utah Jazz', prob: 0.5, dk: 1.9 }, { nombre: 'Boston Celtics', prob: 0.5, dk: 1.9 }], empate: null };
  const r = armar(juego, { Bovada: [{ inicio: Date.parse(juego.fecha), nombres: ['Boston Celtics', 'Utah Jazz'], precios: [1.8, 2.1] }] }, 'nba');
  assert.deepEqual(r.casas.Bovada.slice(0, 2), [2.1, 1.8]);
  assert.equal(r.opciones[0].mejor.casa, 'Bovada');
  assert.ok(r.opciones[0].valor && !r.opciones[1].valor);
  assert.ok(!armar(juego, {}, 'nba').opciones[0].valor);
});

test('Polymarket: sin liquidez no hay precio', () => {
  const m = (bid, ask) => [{ markets: [{ sportsMarketType: 'moneyline', outcomes: '["A","B"]', bestBid: bid, bestAsk: ask, gameStartTime: '2027-01-01 20:00:00+00' }] }];
  assert.equal(leerPolymarket(m(0.28, 0.73)).length, 0);
  assert.equal(leerPolymarket(m(0.49, 0.5))[0].precios[0], 2);
});
