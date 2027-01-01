import test from 'node:test';
import assert from 'node:assert/strict';
import { datosAhora, avance } from './ahora.js';

const p = {
  periodo: 3, reloj: 720, estadisticas: { local: { pc: 112 }, visita: { pc: 110 } },
  local: { id: 'H', corto: 'Suns', nombre: 'Phoenix Suns', marcador: 70 }, visita: { id: 'A', corto: 'Lakers', nombre: 'Los Angeles Lakers', marcador: 50 },
};
const grupo = filas => ({ nombre: '', etiquetas: ['MIN', 'PTS', 'FG', '3PT', 'REB', 'AST', 'TO'], filas });
const caja = [
  { equipo: 'A', grupos: [grupo([{ id: '1', stats: ['20', '4', '2-10', '0-5', '3', '2', '1'] }])] },
  { equipo: 'H', grupos: [grupo([{ id: '2', stats: ['20', '24', '9-12', '4-6', '2', '1', '0'] }])] },
];
const m = (tipo, etiqueta, linea) => ({ tipo, etiqueta, linea, esperado: linea });
const jugadores = [
  { id: '1', nombre: 'LeBron James', mercados: [m('Total 3-Point Field Goals', 'Triples metidos', 2.5)] },
  { id: '2', nombre: 'Devin Booker', mercados: [m('Total Points', 'Puntos', 27.5)] },
];

test('avance del partido', () => assert.equal(avance('nba', p), 0.5));

test('detecta al apagado y al encendido y arma el parlay con eso', () => {
  const d = datosAhora('nba', { sdTotal: 18 }, p, caja, jugadores, { local: 0.97, visita: 0.03, totalProyectado: 232 });
  assert.deepEqual(d.jugadores.map(x => [x.nombre, x.animo]).sort(), [['Devin Booker', 'encendido'], ['LeBron James', 'apagado']]);
  assert.ok(d.parlay.piernas.some(x => x.mercado === 'LeBron James menos de 2.5 triples metidos'));
  assert.ok(d.avisos.some(a => a.startsWith('Los Angeles Lakers está defendiendo peor')));
  assert.ok(d.parlay.prob > 0 && d.parlay.prob < 1);
});
