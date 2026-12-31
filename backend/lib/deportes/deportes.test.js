import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phi, phiInv, probMasConteo, probCasa } from './mate.js';
import { DEPORTES, puntosMercado, puntosEstadistica, mercadosPartido, probVivo, partidoDe } from './equipos.js';
import { agrupar, evaluarLinea, TIPOS, mejoresProps } from './props.js';
import { juegoAlSaque, marcadoresSet, ajustarSaque, mercadosTenis, probPartido, calcularElo, ajustarTenis } from './tenis.js';
import { ajustarPorEdad, metodos } from './ufc.js';

const cerca = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} no está cerca de ${b}`);

test('normal e inversa', () => {
  cerca(phi(0), 0.5, 1e-6);
  cerca(phi(1.96), 0.975, 1e-3);
  cerca(phiInv(phi(0.7)), 0.7, 1e-4);
});

test('conteos: la probabilidad baja al subir la línea', () => {
  const a = probMasConteo(25, 1.5, 20.5), b = probMasConteo(25, 1.5, 30.5);
  assert.ok(a > 0.7 && b < 0.3 && a > b);
  assert.equal(probMasConteo(0, 1.5, 0.5), 0);
});

test('probabilidad de casa sin margen', () => {
  cerca(probCasa(1.91, 1.91), 0.5, 1e-9);
  assert.ok(probCasa(1.25, null) < 0.8);
  assert.equal(probCasa(null, null), null);
});

const equipo = (nombre, id) => ({ id, nombre, corto: nombre, abrev: nombre.slice(0, 3) });
const partido = { id: '1', titulo: 'B @ A', local: equipo('Alfa', '1'), visita: equipo('Beta', '2'), momios: { casa: 'X', spread: -6.5, spreadLocal: 1.91, spreadVisita: 1.91, total: 224.5, mas: 1.91, menos: 1.91, local: 1.4, visita: 3.0 } };

test('el mercado marca margen y total', () => {
  const r = puntosMercado(DEPORTES.nba, partido.momios);
  assert.ok(r.margen > 5 && r.margen < 9, `margen ${r.margen}`);
  cerca(r.total, 224.5, 0.01);
});

test('estadística: el mejor equipo sale con margen positivo', () => {
  const r = puntosEstadistica(DEPORTES.nba, { pj: 30, pf: 120, pc: 108 }, { pj: 30, pf: 108, pc: 120 });
  assert.ok(r.margen > 10 && r.total > 200);
});

test('mercados del partido: las dos caras suman 1', () => {
  const m = mercadosPartido(DEPORTES.nba, partido, 6.5, 224.5);
  const de = n => m.find(x => x.mercado === n).prob;
  cerca(de('Gana Alfa') + de('Gana Beta'), 1, 1e-6);
  cerca(de('Alfa -6.5') + de('Beta +6.5'), 1, 1e-6);
  cerca(de('Más de 224.5 puntos'), 0.5, 1e-6);
});

test('en vivo: ir ganando al final casi lo asegura', () => {
  const p = { periodo: 4, reloj: 60, local: { marcador: 110 }, visita: { marcador: 98 } };
  assert.ok(probVivo(DEPORTES.nba, p, 0, 220).local > 0.99);
});

test('scoreboard: toma línea y momios de la casa', () => {
  const comp = (lado, id) => ({ homeAway: lado, team: { id, displayName: id, abbreviation: id }, score: '0' });
  const p = partidoDe({ id: '9', date: '2027-01-01T00:00Z', status: { type: { state: 'pre' } }, competitions: [{ competitors: [comp('home', 'A'), comp('away', 'B')], odds: [{ overUnder: 50.5, spread: -3, moneyline: { home: { close: { odds: '-150' } }, away: { close: { odds: 'EVEN' } } } }] }] });
  assert.equal(p.momios.spread, -3);
  assert.equal(p.momios.visita, 2);
});

const juego = pts => ({ fecha: '2026-12-01', rival: 'X', casa: true, g: { points: String(pts) } });

test('línea por jugador: manda lo que paga la casa', () => {
  const [etiqueta, valor] = TIPOS.nba['Total Points'];
  const juegos = [30, 28, 35, 22, 31, 27, 29, 33, 26, 30].map(juego);
  const parejo = evaluarLinea({ tipo: 'Total Points', etiqueta, valor, juegos, lados: [{ linea: 29.5, cuota: 1.91 }, { linea: 29.5, cuota: 1.91 }] });
  cerca(parejo.probMas + parejo.probMenos, 1, 1e-9);
  cerca(parejo.probMas, 0.5, 0.06);
  assert.deepEqual(parejo.hit.l10, [5, 10]);
  const favorito = evaluarLinea({ tipo: 'Total Points', etiqueta, valor, juegos, lados: [{ linea: 29.5, cuota: 1.4 }, { linea: 29.5, cuota: 2.9 }] });
  assert.ok(favorito.probMas > parejo.probMas);
});

test('la casa publica primero el más y luego el menos; las escaleras se cuelgan', () => {
  const g = agrupar('nba', [
    { tipo: 'Total Points', jugador: '7', linea: 20.5, cuota: 1.8 },
    { tipo: 'Total Points', jugador: '7', linea: 20.5, cuota: 2.0 },
    { tipo: 'Points Milestones', jugador: '7', linea: 25, cuota: 3 },
    { tipo: 'First Basket', jugador: '7', linea: null, cuota: 8 },
  ]);
  assert.equal(g['7']['Total Points'].lados.length, 2);
  assert.equal(g['7']['Total Points'].escalera.length, 1);
  assert.equal(Object.keys(g['7']).length, 1);
});

test('no se recomienda a un jugador lesionado', () => {
  const m = { partidos: 10, l5: 20, l10: 20, etiqueta: 'Puntos', linea: 18.5, probMas: 0.7, probMenos: 0.3, cuotaMas: 1.6, hit: { l10: [8, 10] } };
  const j = { id: '1', nombre: 'N', mercados: [m] };
  assert.equal(mejoresProps(partido, [j]).length, 1);
  assert.equal(mejoresProps(partido, [{ ...j, fuera: true }]).length, 0);
});

test('tenis: marcadores de set suman 1 y saque parejo da 50%', () => {
  const s = marcadoresSet(0.64, 0.64);
  cerca(Object.values(s).reduce((a, b) => a + b, 0), 1, 1e-9);
  cerca(juegoAlSaque(0.5), 0.5, 1e-9);
});

test('tenis: el ajuste de saque reproduce la probabilidad y los mercados cuadran', () => {
  const [a, b] = ajustarSaque(0.72, 0.62, 3);
  assert.ok(a > b);
  const { mercados } = mercadosTenis({ nombre: 'A' }, { nombre: 'B' }, 0.72, { sets: 3, base: 0.62 });
  const suma = mercados.filter(m => m.grupo === 'Marcador en sets').reduce((t, m) => t + m.prob, 0);
  cerca(suma, 1, 1e-6);
  const gana = mercados.filter(m => m.grupo === 'Marcador en sets' && m.mercado.startsWith('A ')).reduce((t, m) => t + m.prob, 0);
  cerca(gana, 0.72, 0.005);
});

test('tenis: fuerza por Elo y ranking', () => {
  const j = (id, gano) => ({ id, gano });
  const elo = calcularElo(Array.from({ length: 12 }, () => ({ jugadores: [j('a', true), j('b', false)] })));
  const p = probPartido({ eloA: elo.get('a'), eloB: elo.get('b'), puntosA: 3000, puntosB: 500 });
  assert.ok(p > 0.75);
  cerca(p + probPartido({ eloA: elo.get('b'), eloB: elo.get('a'), puntosA: 500, puntosB: 3000 }), 1, 1e-9);
});

test('props: la racha del jugador no mueve una línea con momio', () => {
  const [etiqueta, valor] = TIPOS.nba['Total Points'];
  const lados = [{ linea: 6.5, cuota: 2.03 }, { linea: 6.5, cuota: 1.76 }];
  const frio = evaluarLinea({ tipo: 'Total Points', etiqueta, valor, juegos: Array(15).fill(0).map(juego), lados });
  const caliente = evaluarLinea({ tipo: 'Total Points', etiqueta, valor, juegos: Array(15).fill(20).map(juego), lados });
  assert.equal(frio.probMas, caliente.probMas);
  cerca(frio.probMas, 0.45, 0.03);
});

test('props: un momio muy alto nunca se presenta como ventaja', () => {
  const [etiqueta, valor] = TIPOS.nhl['To Score 2+ Goals'];
  for (const cuota of [20, 56, 101]) {
    const m = evaluarLinea({ deporte: 'nhl', tipo: 'To Score 2+ Goals', etiqueta, valor, dist: 'si', juegos: [], lados: [{ linea: 0.5, cuota }] });
    assert.ok(m.probMas * cuota < 1, `${cuota}: ${m.probMas}`);
  }
});

test('ufc: el más joven sube un poco y los métodos suman 1', () => {
  cerca(ajustarPorEdad(0.5, 30, 30), 0.5, 1e-9);
  assert.ok(ajustarPorEdad(0.5, 25, 35) > 0.55 && ajustarPorEdad(0.5, 35, 25) < 0.45);
  cerca(ajustarPorEdad(0.7, null, 30), 0.7, 1e-9);
  const m = metodos({}, {}, 0.6, 3);
  cerca(Object.values(m.a).reduce((x, y) => x + y) + Object.values(m.b).reduce((x, y) => x + y), 1, 1e-9);
  cerca(m.porAsalto.reduce((x, y) => x + y) + m.decision, 1, 1e-9);
});

test('tenis: la racha en la superficie y el historial mueven ATP; sin historia no se toca', () => {
  const partido = (dia, gana, pierde) => ({ fecha: `2026-05-${String(dia).padStart(2, '0')}T12:00Z`, jugadores: [{ id: gana, gano: true }, { id: pierde, gano: false }] });
  const hist = [1, 2, 3, 4, 5, 6].flatMap(d => [partido(d, 'a', 'x'), partido(d, 'y', 'b')]).concat(partido(10, 'a', 'b'));
  const op = { fecha: '2026-05-20T12:00Z', superficie: 'Clay', superficieDe: () => 'Clay' };
  const atp = ajustarTenis(0.5, hist, 'a', 'b', op);
  assert.ok(atp.prob > 0.6);
  assert.deepEqual(atp.factores.a, { ganados: 7, total: 7 });
  cerca(ajustarTenis(0.5, hist, 'b', 'a', op).prob, 1 - atp.prob, 1e-9);
  assert.equal(ajustarTenis(0.62, [], 'a', 'b', op).prob, 0.62);
});
