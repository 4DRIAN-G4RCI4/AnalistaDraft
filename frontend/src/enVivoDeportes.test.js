import test from "node:test";
import assert from "node:assert/strict";
import { seguir, comoVa } from "./enVivoDeportes.js";

const p = { deporte: "nba", estado: "in", periodo: 4, local: { corto: "Kings", marcador: 97, periodos: [20, 25, 30, 22] }, visita: { corto: "Nets", marcador: 119, periodos: [35, 30, 30, 24] } };

test("totales: se decide al pasar la línea", () => {
  assert.equal(seguir("Más de 214.5 puntos", p).estado, "si");
  assert.equal(seguir("Menos de 214.5 puntos", p).estado, "no");
  assert.equal(comoVa(seguir("Menos de 234.5 puntos", p)), "Van 216: puede sumar 18 más");
  assert.equal(comoVa(seguir("Nets más de 128.5 puntos", p)), "Van 119: faltan 10");
});

test("ganador y hándicap van cambiando hasta el final", () => {
  assert.equal(comoVa(seguir("Gana Nets", p)), "Va ganando por 22: ahora mismo se cumple");
  assert.equal(seguir("Kings +11.5", p).vaBien, false);
  assert.equal(seguir("Kings +11.5", { ...p, estado: "post" }).estado, "no");
});

test("mitades y cuartos se cierran cuando terminan", () => {
  assert.equal(seguir("Nets gana la 1ª mitad", p).estado, "si");
  assert.equal(seguir("Nets gana el 1er cuarto", p).estado, "si");
  assert.equal(seguir("Más de 113.5 puntos en 1ª mitad", p).estado, "no");
});

test("sin marcador no se sigue", () => {
  assert.equal(seguir("Gana Nets", { ...p, estado: "pre" }), null);
  assert.equal(seguir("Habrá desempate (tie-break)", p), null);
});
