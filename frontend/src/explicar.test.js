import test from "node:test";
import assert from "node:assert/strict";
import { explicar } from "./explicar.js";

test("explica las líneas con su número real", () => {
  assert.equal(explicar("Más de 2.5 goles"), "Se cumple si entre los dos juntan 3 goles o más.");
  assert.equal(explicar("Menos de 6.5 tarjetas"), "Se cumple si entre los dos juntan 6 tarjetas o menos.");
  assert.equal(explicar("Kings +8.5"), "Ventaja de regalo: se cumple si Kings gana, o si pierde por 8 o menos.");
  assert.equal(explicar("Lakers -5.5"), "Lakers da ventaja: se cumple solo si gana por 6 o más.");
  assert.equal(explicar("Nets más de 108.5 puntos"), "Se cumple si Nets llega a 109 puntos o más.");
  assert.equal(explicar("Más de 0.5 goles en 2T"), "Se cumple si entre los dos juntan 1 goles o más. Solo cuenta la segunda mitad.");
  assert.equal(explicar("algo raro"), null);
});
