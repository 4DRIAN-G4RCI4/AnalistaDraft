// Traduce frases ya armadas en pantalla. "{}" en el diccionario es un hueco (equipo, número...);
// en la traducción se rellenan en orden, o por posición con {1}, {2}.
const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function crearTraductor(diccionario) {
  const exactas = new Map(), plantillas = [];
  for (const linea of diccionario.split("\n")) {
    const [es, en] = linea.split(" => ");
    if (en === undefined) continue;
    if (!es.includes("{}")) exactas.set(es, en);
    else {
      const trozos = es.split("{}");
      // pesan las letras fijas y, más, la puntuación: es lo que distingue una frase de otra
      const fijo = trozos.join("");
      const peso = 2 * (fijo.match(/[\p{L}\d]/gu)?.length ?? 0) + 6 * (fijo.match(/[^\p{L}\d\s]/gu)?.length ?? 0);
      plantillas.push({ re: new RegExp(`^${trozos.map(escapar).join("(.*?)")}$`), peso, en });
    }
  }
  // las más específicas primero
  plantillas.sort((a, b) => b.peso - a.peso);

  const memo = new Map();
  function frase(s, nivel) {
    if (!/\p{L}/u.test(s) || nivel > 4) return s;
    const directa = exactas.get(s);
    if (directa !== undefined) return directa;
    // "yardas por pase" a media frase: se busca "Yardas por pase"
    const mayuscula = exactas.get(s[0].toUpperCase() + s.slice(1));
    if (mayuscula !== undefined && s[0] !== s[0].toUpperCase()) return mayuscula[0].toLowerCase() + mayuscula.slice(1);
    for (const { re, en } of plantillas) {
      const m = re.exec(s);
      // un hueco no puede tragarse un separador: eso son dos textos distintos
      if (!m || m.slice(1).some((h) => h.includes("·"))) continue;
      let i = 0;
      return en.replace(/\{(\d*)\}/g, (_, n) => texto(m[n ? Number(n) : ++i] ?? "", nivel + 1));
    }
    // textos compuestos: se traduce cada parte por su cuenta
    for (const corte of [/( · )/, /(?<=[.!?])( )(?=[\p{Lu}¿¡+−])/u, /( \+ )/, /(, )/]) {
      const partes = s.split(corte);
      if (partes.length > 1) return partes.map((p, i) => (i % 2 ? p : texto(p, nivel + 1))).join("");
    }
    return s;
  }

  function texto(s, nivel = 0) {
    const [, antes, medio, despues] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    if (!medio) return s;
    const llave = medio.replace(/\s+/g, " ");
    let r = memo.get(llave);
    if (r === undefined) {
      r = frase(llave, nivel);
      if (memo.size > 4000) memo.clear();
      if (!nivel) memo.set(llave, r);
    }
    return r === llave ? s : antes + r + despues;
  }
  return (s) => texto(String(s ?? ""));
}
