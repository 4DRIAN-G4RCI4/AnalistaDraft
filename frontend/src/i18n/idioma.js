// Idioma de la interfaz: lo elegido por el usuario o, la primera vez, el del navegador.
const guardado = globalThis.localStorage?.getItem("analista-idioma");
export const idioma = guardado ?? (/^en\b/i.test(globalThis.navigator?.language ?? "") ? "en" : "es");
export const LOCALE = idioma === "en" ? "en-US" : "es-MX";
