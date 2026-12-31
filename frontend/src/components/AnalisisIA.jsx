// Botón "Analizar con IA": manda los datos de la pantalla al servidor y muestra la lectura del modelo.
// Si el servidor no tiene IA activada, copia el mismo texto para pegarlo en cualquier IA.
import { useEffect, useRef, useState } from "react";
import { pct } from "../format";

const espera = (ms) => new Promise((o) => setTimeout(o, ms));

export function textoParaCopiar({ titulo, deporte, selecciones = [], datos = [] }) {
  return [
    "Analiza esta apuesta deportiva. Busca noticias recientes y dime a favor, riesgos y qué revisar. No prometas ganancias.",
    `Deporte: ${deporte}`,
    `Consulta: ${titulo}`,
    ...selecciones.map((s) => `- ${s.partido ? `[${s.partido}] ` : ""}${s.mercado}: ${pct(s.prob)}${s.cuota ? `, paga ${s.cuota.toFixed(2)}` : ""}`),
    ...datos.map((d) => `- ${d}`),
  ].join("\n");
}

async function json(url, opciones) {
  const r = await fetch(url, opciones);
  const j = await r.json().catch(() => ({}));
  if (!r.ok && r.status !== 202) throw new Error(j.error || "No se pudo consultar la IA. Intenta de nuevo.");
  return j;
}

export default function AnalisisIA({ titulo, deporte, selecciones = [], datos = [], etiqueta = "Analizar con IA" }) {
  const [estado, setEstado] = useState({ paso: "listo" });
  const turno = useRef(0);
  const firma = JSON.stringify([titulo, selecciones.map((s) => s.mercado)]);

  // si cambia el partido o el boleto, la respuesta anterior ya no corresponde
  useEffect(() => {
    turno.current++;
    setEstado({ paso: "listo" });
    return () => turno.current++;
  }, [firma]);

  async function copiar(mensaje) {
    try {
      await navigator.clipboard.writeText(textoParaCopiar({ titulo, deporte, selecciones, datos }));
      setEstado({ paso: "copiado", mensaje });
    } catch {
      setEstado({ paso: "error", mensaje: "No se pudo copiar. Tu navegador no lo permite." });
    }
  }

  async function analizar() {
    const mio = ++turno.current;
    const sigue = () => turno.current === mio;
    setEstado({ paso: "pensando" });
    try {
      const inicio = await fetch("/api/ia", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ titulo, deporte, selecciones, datos }),
      });
      const j = await inicio.json().catch(() => ({}));
      if (inicio.status === 503) return sigue() && setEstado({ paso: "sinIA" });
      if (!inicio.ok) throw new Error(j.error || "No se pudo consultar la IA. Intenta de nuevo.");
      for (let i = 0; i < 30 && sigue(); i++) {
        await espera(2000);
        const r = await json(`/api/ia?id=${encodeURIComponent(j.id)}`);
        if (!r.pendiente) return sigue() && setEstado({ paso: "respuesta", ...r, quedan: j.quedan });
      }
      if (sigue()) setEstado({ paso: "error", mensaje: "La IA está tardando demasiado. Intenta de nuevo." });
    } catch (e) {
      if (sigue()) setEstado({ paso: "error", mensaje: e.message });
    }
  }

  return (
    <div className="ia" aria-live="polite">
      {estado.paso !== "respuesta" && (
        <button type="button" className="btn btn-secondary ia-boton" onClick={analizar} disabled={estado.paso === "pensando"}>
          {estado.paso === "pensando" ? "Analizando con IA…" : etiqueta}
        </button>
      )}
      {estado.paso === "sinIA" && (
        <p className="muted nota-chica">
          La IA del sitio todavía no está activada.{" "}
          <button type="button" className="link-btn" onClick={() => copiar("Copiado. Pégalo en Gemini, ChatGPT o la IA que uses.")}>Copiar el análisis para tu IA</button>
        </p>
      )}
      {estado.paso === "copiado" && <p className="muted nota-chica">{estado.mensaje}</p>}
      {estado.paso === "error" && <p className="alert-text nota-chica" role="alert">{estado.mensaje}</p>}
      {estado.paso === "respuesta" && (
        <div className="ia-respuesta">
          <p className="ia-texto">{estado.respuesta}</p>
          <p className="muted nota-chica">
            Lo escribió una IA ({estado.modelo}) y puede equivocarse o traer datos atrasados. No cambia las probabilidades del sitio.
            {estado.quedan != null && ` Te quedan ${estado.quedan} análisis hoy.`}
          </p>
          <button type="button" className="link-btn" onClick={() => copiar("Copiado.")}>Copiar para preguntarle a otra IA</button>
        </div>
      )}
    </div>
  );
}
