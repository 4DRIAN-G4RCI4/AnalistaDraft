import test from "node:test";
import assert from "node:assert/strict";
import { crearTraductor } from "./traducir.js";
import diccionario from "./en.js";

const t = crearTraductor(diccionario);

test("frases exactas, huecos y textos compuestos", () => {
  assert.equal(t("Mis apuestas"), "My bets");
  assert.equal(t(" Próximos 7 días "), " Next 7 days ");
  assert.equal(t("Más de 2.5 goles"), "Over 2.5 goals");
  assert.equal(t("Te quedan 3 análisis hoy."), "3 analyses left today.");
  assert.equal(t("Local o empate · paga 1.30"), "Home or draw · pays 1.30");
  assert.equal(t("Real Madrid ganó 2-1."), "Real Madrid won 2-1.");
});

test("gana la plantilla más específica", () => {
  assert.equal(t("Leeds United más de 2.5 corners"), "Leeds United over 2.5 corners");
  assert.equal(t("Jake LaRavia más de 0.5 robos"), "Jake LaRavia over 0.5 steals");
  assert.equal(t("Corners: se esperan 9.4 (Leeds 5.1, Everton 4.3), según sus últimos partidos."), "Corners: 9.4 expected (Leeds 5.1, Everton 4.3), based on recent matches.");
  assert.equal(t("Se esperan 9.4 corners: Leeds genera 4.6 y Everton 5.8 por partido; conceden 3.8 y 3.0."), "9.4 corners expected: Leeds create 4.6 and Everton 5.8 per match; they concede 3.8 and 3.0.");
  assert.equal(t("Joe Burrow más de 281.5 yardas por pase"), "Joe Burrow over 281.5 passing yards");
  assert.equal(t("Favorito: Lakers (61%)."), "Favorite: Lakers (61%).");
  assert.equal(t("Nuggets gana el 1er cuarto"), "Nuggets wins the 1st quarter");
});

test("lo desconocido y los nombres se quedan igual", () => {
  assert.equal(t("Los Angeles Lakers"), "Los Angeles Lakers");
  assert.equal(t("+150"), "+150");
});

test("ninguna línea del diccionario está mal formada ni repetida", () => {
  const lineas = diccionario.split("\n").filter(Boolean);
  const vistas = new Set();
  for (const l of lineas) {
    const partes = l.split(" => ");
    assert.equal(partes.length, 2, l);
    assert.ok(!vistas.has(partes[0]), `repetida: ${partes[0]}`);
    vistas.add(partes[0]);
  }
});
