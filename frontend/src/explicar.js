// Qué tiene que pasar para que una selección se cumpla, dicho sin jerga.
const DONDE = {
  "1t": "la primera mitad", "2t": "la segunda mitad", "1ª mitad": "la primera mitad", "2ª mitad": "la segunda mitad",
  "1er cuarto": "el primer cuarto", "2º cuarto": "el segundo cuarto", "3er cuarto": "el tercer cuarto", "4º cuarto": "el último cuarto",
  "el 1er periodo": "el primer periodo", "1er periodo": "el primer periodo", "las primeras 5 entradas": "las primeras 5 entradas", "primeras 5 entradas": "las primeras 5 entradas",
};
const solo = (periodo) => (periodo ? ` Solo cuenta ${DONDE[periodo.toLowerCase()] ?? periodo}.` : "");
const minimo = (n) => Math.floor(Number(n)) + 1; // "más de 2.5" = 3 o más
const maximo = (n) => Math.ceil(Number(n)) - 1; // "menos de 2.5" = 2 o menos

export function explicar(mercado) {
  const s = String(mercado ?? "").trim();
  let m;
  if (/^Hay ganador/.test(s)) return "Se cumple si cualquiera de los dos gana. Falla si empatan.";
  if (s === "Empate") return "Se cumple si terminan empatados.";
  if (s === "Ambos anotan") return "Se cumple si cada equipo mete al menos un gol.";
  if (s === "No ambos anotan") return "Se cumple si al menos un equipo se queda sin anotar.";
  if (/^No se va a tiempo extra|^No se va a entradas extra/.test(s)) return "Se cumple si el partido se decide en el tiempo normal.";
  if (/^Se va a (tiempo|entradas) extra/.test(s)) return "Se cumple si van empatados al final del tiempo normal.";
  if ((m = /^(.+) o empate$/.exec(s))) return `Se cumple si ${m[1]} gana o empata. Solo falla si pierde.`;
  if ((m = /^Ambos equipos hacen (\d+) o más (.+)$/.exec(s))) return `Se cumple si cada equipo hace al menos ${m[1]} ${m[2]}.`;
  if ((m = /^(Más|Menos) de ([\d.]+) (.+?)(?: en (.+))?$/.exec(s))) {
    return (m[1] === "Más" ? `Se cumple si entre los dos juntan ${minimo(m[2])} ${m[3]} o más.` : `Se cumple si entre los dos juntan ${maximo(m[2])} ${m[3]} o menos.`) + solo(m[4]);
  }
  if ((m = /^(.+) (más|menos) de ([\d.]+) (.+?)(?: en (.+))?(?: \(equipo\))?$/.exec(s))) {
    return (m[2] === "más" ? `Se cumple si ${m[1]} llega a ${minimo(m[3])} ${m[4]} o más.` : `Se cumple si ${m[1]} se queda en ${maximo(m[3])} ${m[4]} o menos.`) + solo(m[5]);
  }
  if ((m = /^(.+) gana (?:el|la) (1T|2T|1er cuarto|2º cuarto|3er cuarto|4º cuarto|1ª mitad|2ª mitad|1er periodo|1er set)$/.exec(s))) {
    return m[2] === "1er set" ? `Se cumple si ${m[1]} gana el primer set.` : `Se cumple si ${m[1]} va ganando ese tramo.${solo(m[2])}`;
  }
  if ((m = /^(.+) gana por (\d+) o más$/.exec(s))) return `Se cumple si ${m[1]} gana con ${m[2]} o más de diferencia.`;
  if ((m = /^(.+) gana por (\d+) a (\d+)$/.exec(s))) return `Se cumple si ${m[1]} gana con una diferencia de ${m[2]} a ${m[3]}.`;
  if ((m = /^(.+) ([+-][\d.]+)$/.exec(s))) {
    const n = Number(m[2]);
    if (n > 0) return `Ventaja de regalo: se cumple si ${m[1]} gana, o si pierde por ${maximo(n)} o menos.`;
    return `${m[1]} da ventaja: se cumple solo si gana por ${minimo(-n)} o más.`;
  }
  if ((m = /^Gana (.+)$/.exec(s))) return `Se cumple si ${m[1]} gana.`;
  return null;
}
