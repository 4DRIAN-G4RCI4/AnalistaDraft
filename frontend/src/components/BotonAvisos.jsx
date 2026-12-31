import { useState } from "react";
import { activarAvisos, apagarAvisos, permitidos } from "../alertas";

export default function BotonAvisos() {
  const [activos, setActivos] = useState(permitidos);
  const [nota, setNota] = useState("");
  async function cambiar() {
    if (activos) {
      apagarAvisos();
      return setActivos(false);
    }
    const ok = await activarAvisos();
    setActivos(ok);
    setNota(ok ? "" : "Tu navegador tiene bloqueados los avisos de esta página.");
  }
  return (
    <div className="avisos-fila">
      <button type="button" className={`coin-filter-chip ${activos ? "active" : ""}`} aria-pressed={activos} onClick={cambiar}>
        {activos ? "Avisos activados" : "Activar avisos"}
      </button>
      <span className="muted nota-chica">{nota || "Llegan mientras la app está abierta o instalada en segundo plano."}</span>
    </div>
  );
}
