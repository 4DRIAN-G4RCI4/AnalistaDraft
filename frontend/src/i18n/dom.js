// Traduce lo que React pinta, sin tocar los componentes. Solo cambia el contenido de los nodos.
// data-notr marca lo que no se traduce.
const ATRIBUTOS = ["aria-label", "placeholder", "title", "alt"];
const textos = new WeakMap(); // nodo -> { original, escrito }
const atributos = new WeakMap(); // elemento -> { atributo: { original, escrito } }

const originalDe = (guardado, actual) => (guardado && guardado.escrito === actual ? guardado.original : actual);

function hijos(el, t) {
  // React parte "Te quedan {n} análisis" en varios nodos: se traducen juntos
  let grupo = [];
  const cerrar = () => {
    if (!grupo.length) return;
    const originales = grupo.map((n) => originalDe(textos.get(n), n.nodeValue));
    const unido = originales.join("");
    const junto = t(unido);
    grupo.forEach((n, i) => {
      const nuevo = junto === unido ? t(originales[i]) : i ? "" : junto;
      textos.set(n, { original: originales[i], escrito: nuevo });
      if (n.nodeValue !== nuevo) n.nodeValue = nuevo;
    });
    grupo = [];
  };
  for (const n of el.childNodes) {
    if (n.nodeType === 3) grupo.push(n);
    else if (n.nodeType === 1) cerrar();
  }
  cerrar();
}

function propios(el, t) {
  for (const a of ATRIBUTOS) {
    const actual = el.getAttribute(a);
    if (actual == null) continue;
    const g = atributos.get(el) ?? {};
    const original = originalDe(g[a], actual);
    const nuevo = t(original);
    g[a] = { original, escrito: nuevo };
    atributos.set(el, g);
    if (actual !== nuevo) el.setAttribute(a, nuevo);
  }
}

const fuera = (el) => el.closest("[data-notr], script, style, textarea");

function recorrer(raiz, t) {
  if (raiz.nodeType !== 1 || fuera(raiz)) return;
  propios(raiz, t);
  hijos(raiz, t);
  for (const el of raiz.children) recorrer(el, t);
}

export function traducirPagina(t) {
  recorrer(document.documentElement, t);
  new MutationObserver((cambios) => {
    const tocados = new Set();
    for (const c of cambios) {
      if (c.type === "characterData") tocados.add(c.target.parentElement);
      else if (c.type === "attributes") tocados.add(c.target);
      else {
        tocados.add(c.target);
        for (const n of c.addedNodes) if (n.nodeType === 1) recorrer(n, t);
      }
    }
    for (const el of tocados) {
      if (!el?.isConnected || el.nodeType !== 1 || fuera(el)) continue;
      propios(el, t);
      hijos(el, t);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS });
}
