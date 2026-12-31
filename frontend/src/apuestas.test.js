import { test } from "node:test";
import assert from "node:assert/strict";
import { resolverPierna, estadoDe, ganancia, resumenApuestas } from "./apuestas.js";

const nba = { estado: "post", local: { nombre: "Atlanta Hawks", corto: "Hawks", marcador: 114 }, visita: { nombre: "Milwaukee Bucks", corto: "Bucks", marcador: 99 } };
const r = (mercado, ev = nba, deporte = "nba") => resolverPierna({ mercado, deporte }, ev);

test("resuelve ganador, hándicap, totales y margen", () => {
  assert.equal(r("Gana Hawks"), "si");
  assert.equal(r("Gana Bucks"), "no");
  assert.equal(r("Bucks +15.5"), "si");
  assert.equal(r("Hawks -15"), "nula");
  assert.equal(r("Más de 213 puntos"), "nula");
  assert.equal(r("Bucks menos de 100.5 puntos"), "si");
  assert.equal(r("Hawks gana por 11 a 15"), "si");
  assert.equal(r("Hawks gana la 1ª mitad"), null);
  assert.equal(r("Gana Hawks", { ...nba, estado: "in" }), "pendiente");
});

test("fútbol usa los nombres de los equipos", () => {
  const ev = { estado: "post", local: { nombre: "Leeds United", goles: 2 }, visita: { nombre: "Everton", goles: 0 }, eventos: [] };
  assert.equal(r("Leeds United o empate", ev, "futbol"), "si");
  assert.equal(r("Menos de 2.5 goles", ev, "futbol"), "si");
  assert.equal(r("Ambos anotan", ev, "futbol"), "no");
});

test("ganancia y resumen", () => {
  const a = { creada: "2026-12-01", monto: 100, momio: 3, piernas: [{ estado: "si", cuota: 2 }, { estado: "nula", cuota: 1.5 }] };
  a.estado = estadoDe(a.piernas);
  assert.equal(a.estado, "ganada");
  assert.equal(ganancia(a), 100);
  const s = resumenApuestas([a, { creada: "2026-12-02", monto: 50, momio: 2, estado: "perdida", piernas: [] }]);
  assert.deepEqual([s.neto, s.ganadas, s.perdidas, s.curva.length], [50, 1, 1, 2]);
});
