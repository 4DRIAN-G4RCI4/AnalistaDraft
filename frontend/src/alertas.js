// Avisos: mientras la app está abierta (o instalada en segundo plano) revisa las apuestas pendientes
// y los partidos con valor. No hay avisos con la app cerrada: eso pediría un servidor siempre encendido.
import { useEffect, useState } from "react";
import { actualizar, ganancia, leer } from "./apuestas";
import { pedir } from "./hooks/useAnalisis";
import { t } from "./i18n";

const CLAVE = "analista-avisos";
export const permitidos = () => globalThis.Notification?.permission === "granted" && localStorage.getItem(CLAVE) === "si";

export async function activarAvisos() {
  if (!("Notification" in globalThis)) return false;
  const p = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
  localStorage.setItem(CLAVE, p === "granted" ? "si" : "no");
  return p === "granted";
}
export const apagarAvisos = () => localStorage.setItem(CLAVE, "no");

async function avisar(titulo, cuerpo) {
  if (!permitidos()) return;
  [titulo, cuerpo] = [t(titulo), t(cuerpo)];
  const opciones = { body: cuerpo, icon: "/icono-192.png", tag: titulo + cuerpo };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(titulo, opciones);
    else new Notification(titulo, opciones);
  } catch {
    // el navegador no lo permite: queda el aviso dentro de la app
  }
}

const pedirJson = (url) => pedir(url, undefined, () => {});

const textoDe = (a) => {
  const que = a.piernas.map((x) => x.mercado).join(" + ").slice(0, 90);
  if (a.estado === "ganada") return ["Apuesta ganada", `${que} (+${ganancia(a).toFixed(2)})`];
  if (a.estado === "perdida") return ["Apuesta perdida", que];
  return ["Se cumplió una selección", que];
};

// Devuelve el aviso a mostrar dentro de la app, o null.
export function useAlertas() {
  const [aviso, setAviso] = useState(null);
  useEffect(() => {
    let vivo = true, t;
    const revisar = async () => {
      try {
        if (leer().some((a) => a.estado === "pendiente")) {
          for (const a of await actualizar(pedirJson)) {
            const [titulo, cuerpo] = textoDe(a);
            avisar(titulo, cuerpo);
            if (vivo) setAviso({ titulo, cuerpo });
          }
        }
      } catch {
        // sin red o servidor dormido: se intenta en la siguiente vuelta
      }
      if (vivo) t = setTimeout(revisar, 90e3);
    };
    const escuchar = (e) => {
      setAviso(e.detail);
      avisar(e.detail.titulo, e.detail.cuerpo);
    };
    addEventListener("analista-aviso", escuchar);
    t = setTimeout(revisar, 4000);
    return () => {
      vivo = false;
      clearTimeout(t);
      removeEventListener("analista-aviso", escuchar);
    };
  }, []);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 9000);
    return () => clearTimeout(t);
  }, [aviso]);
  return aviso;
}
