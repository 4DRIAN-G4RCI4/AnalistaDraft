import { idioma } from "./idioma.js";
import { crearTraductor } from "./traducir.js";
import { traducirPagina } from "./dom.js";

export { idioma };
let traductor = (s) => s;
export const t = (s) => traductor(s);

// El diccionario solo se descarga si se usa inglés.
export async function iniciarIdioma() {
  document.documentElement.lang = idioma === "en" ? "en" : "es-MX";
  if (idioma !== "en") return;
  const { default: diccionario } = await import("./en.js");
  traductor = crearTraductor(diccionario);
  traducirPagina(traductor);
}

export function cambiarIdioma(nuevo) {
  localStorage.setItem("analista-idioma", nuevo);
  location.reload();
}
