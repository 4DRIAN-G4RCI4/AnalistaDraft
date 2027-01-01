import test from 'node:test';
import assert from 'node:assert/strict';
import { parlaysVivo } from './parlaysVivo.js';
import { evaluar } from '../../frontend/src/evaluar.js';

const partido = (gl, gv, jugado, extra = {}) => ({
  id: '1', jugado, eventos: [],
  local: { nombre: 'Necaxa', goles: gl, corners: 4, tiros: 8, tirosPuerta: 3 },
  visita: { nombre: 'Toluca', goles: gv, corners: 3, tiros: 7, tirosPuerta: 2 },
  ...extra,
});
const goles = { local: 1.4, visita: 1.2 };

test('arma parlays seguibles y sin selecciones ya decididas', () => {
  for (const [gl, gv, min] of [[0, 0, 10], [1, 1, 60], [2, 0, 75], [0, 3, 40], [1, 0, 89]]) {
    const p = partido(gl, gv, min);
    const r = parlaysVivo(p, goles);
    assert.ok(r.parlays.length >= 1, `${gl}-${gv} al ${min}`);
    for (const parlay of r.parlays) {
      assert.ok(parlay.prob > 0 && parlay.prob <= Math.min(...parlay.piernas.map(x => x.prob)) + 1e-9);
      for (const x of parlay.piernas) {
        assert.equal(evaluar(x.mercado, { ...p, estado: 'in' }), 'pendiente', x.mercado);
        assert.ok(x.prob > 0 && x.prob <= 0.92, x.mercado);
      }
    }
    assert.ok(Math.abs(r.escenarios.slice(1).reduce((a, x) => a + x.prob, 0) - 1) < 1e-9);
  }
});

test('el plan cambia según el marcador', () => {
  assert.ok(parlaysVivo(partido(1, 1, 60), goles).parlays.some(x => x.titulo === 'Si se rompe el empate'));
  const reaccion = parlaysVivo(partido(0, 1, 70), goles).parlays.find(x => x.titulo === 'Si Necaxa reacciona');
  assert.ok(reaccion.piernas.some(x => x.mercado === 'Local más de 0.5 goles'), 'el que va perdiendo tiene que anotar');
  const quieto = parlaysVivo(partido(1, 1, 60), goles).parlays.find(x => x.titulo === 'Si se queda como va');
  assert.ok(quieto.piernas.some(x => x.mercado === 'Empate'), 'con empate, el plan quieto incluye el empate');
});

test('sin estadísticas de ESPN no inventa corners ni tiros', () => {
  const p = partido(1, 1, 60);
  for (const e of [p.local, p.visita]) Object.assign(e, { corners: 0, tiros: 0, tirosPuerta: 0 });
  const cats = parlaysVivo(p, goles).parlays.flatMap(x => x.piernas.map(y => y.categoria));
  assert.ok(!cats.includes('corners') && !cats.includes('tirosPuerta'));
});
