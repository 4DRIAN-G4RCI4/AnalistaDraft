// Botón "Analizar con IA": manda los datos de la pantalla al servidor y muestra la lectura del modelo.
// Son modelos abiertos sin clave; si al servidor no le responden, el navegador los consulta directo.
import { useEffect, useRef, useState } from "react";
import { pct } from "../format";
import { t } from "../i18n";
import { idioma } from "../i18n/idioma.js";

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

const FALLO = "No se pudo consultar la IA. Intenta de nuevo.";

async function directo({ sistema, texto, modelos }) {
  for (const [modelo, url, id] of modelos) {
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: id, messages: [{ role: "system", content: sistema }, { role: "user", content: texto }], max_tokens: 1500, temperature: 0.3 }),
        signal: AbortSignal.timeout(20000),
      });
      const t = r.ok && (await r.json()).choices?.[0]?.message?.content;
      if (t) return { respuesta: t.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/\*\*|^#+\s*/gm, "").trim(), modelo };
    } catch {
      // probar el siguiente
    }
  }
  return null;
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
      await navigator.clipboard.writeText(textoParaCopiar({ titulo, deporte, selecciones, datos }).split("\n").map(t).join("\n"));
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
        body: JSON.stringify({ titulo, deporte, selecciones, datos, idioma }),
      });
      const j = await inicio.json().catch(() => ({}));
      if (!inicio.ok) throw new Error(j.error || FALLO);
      for (let i = 0; i < 40 && sigue(); i++) {
        await espera(1500);
        const res = await fetch(`/api/ia?id=${encodeURIComponent(j.id)}`);
        let r = await res.json().catch(() => ({}));
        if (r.pendiente) continue;
        if (!res.ok) {
          const local = r.directo && (await directo(r.directo));
          if (!local) throw new Error(r.error || FALLO);
          r = local;
        }
        return sigue() && setEstado({ paso: "respuesta", ...r, quedan: j.quedan });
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
      {estado.paso === "copiado" && <p className="muted nota-chica">{estado.mensaje}</p>}
      {estado.paso === "error" && <p className="alert-text nota-chica" role="alert">{estado.mensaje}</p>}
      {estado.paso === "respuesta" && (
        <div className="ia-respuesta">
          <p className="ia-texto" data-notr>{estado.respuesta}</p>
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
