// Elige qué deporte se está viendo. Fútbol es la app de siempre (URLs sin ?deporte=).
import { useEffect, useState } from "react";
import App from "./App";
import DeporteApp from "./deportes/DeporteApp";
import { DEPORTES_UI } from "./deportes/Selector";
import "./deportes/deportes.css";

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

  if (deporte !== "futbol") return <DeporteApp key={deporte} deporte={deporte} onDeporte={elegir} />;
  return <App onDeporte={elegir} />;
}
