// Elige qué deporte se está viendo. Fútbol es la app de siempre (URLs sin ?deporte=).
import { Suspense, useEffect, useState } from "react";
import App from "./App";
import perezoso from "./perezoso";
import { useAlertas } from "./alertas";
import { DEPORTES_UI } from "./deportes/Selector";
import "./deportes/deportes.css";
import "./md3.css";

const DeporteApp = perezoso(() => import("./deportes/DeporteApp"));

const VALIDOS = DEPORTES_UI.map(([id]) => id);

function deporteDeURL() {
  const d = new URLSearchParams(window.location.search).get("deporte");
  return VALIDOS.includes(d) ? d : "futbol";
}

function inicial() {
  if (window.location.search && !window.location.search.startsWith("?fuente=")) return deporteDeURL();
  try {
    const guardado = localStorage.getItem("analista-deporte");
    if (VALIDOS.includes(guardado) && guardado !== "futbol") {
      window.history.replaceState(null, "", `?deporte=${guardado}`);
      return guardado;
    }
  } catch {
    // sin almacenamiento: se abre en fútbol
  }
  return "futbol";
}

export default function Raiz() {
  const [deporte, setDeporte] = useState(inicial);
  useEffect(() => {
    const alNavegar = () => setDeporte(deporteDeURL());
    window.addEventListener("popstate", alNavegar);
    return () => window.removeEventListener("popstate", alNavegar);
  }, []);

  // cada deporte tiene su color (md3.css)
  useEffect(() => {
    document.documentElement.dataset.deporte = deporte;
  }, [deporte]);

  const aviso = useAlertas();

  function elegir(d) {
    window.history.pushState(null, "", d === "futbol" ? window.location.pathname : `?deporte=${d}`);
    try {
      localStorage.setItem("analista-deporte", d);
    } catch {
      // solo no recuerda el deporte
    }
    window.scrollTo(0, 0);
    setDeporte(d);
  }

  return (
    <>
    <Suspense fallback={<div className="server-wake" role="status"><div className="server-wake-spinner" /></div>}>
      {deporte !== "futbol" ? <DeporteApp key={deporte} deporte={deporte} onDeporte={elegir} /> : <App onDeporte={elegir} />}
    </Suspense>
    <div role="status" aria-live="polite">{aviso && <div className="aviso-app"><b>{aviso.titulo}</b>{aviso.cuerpo}</div>}</div>
    </>
  );
}
