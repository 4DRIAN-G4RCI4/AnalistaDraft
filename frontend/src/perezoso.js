import { lazy } from "react";

// Cada pantalla se descarga solo al abrirla. Si el archivo ya no existe (se publicó una versión
// nueva con la pestaña abierta) se recarga una vez para tomar la actual.
export default function perezoso(cargar) {
  return lazy(async () => {
    try {
      const m = await cargar();
      sessionStorage.removeItem("analista-recarga");
      return m;
    } catch (e) {
      if (sessionStorage.getItem("analista-recarga")) throw e;
      sessionStorage.setItem("analista-recarga", "1");
      window.location.reload();
      return new Promise(() => {});
    }
  });
}
