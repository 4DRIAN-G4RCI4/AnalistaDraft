// Historial de tus apuestas: cuáles pasaron, cuánto llevas ganado o perdido y tu porcentaje de acierto.
import { useEffect, useState } from "react";
import { EVENTO, actualizar, escribir, estadoDe, ganancia, leer, resumenApuestas } from "../apuestas";
import { pedir } from "../hooks/useAnalisis";
import { fecha, pct } from "../format";
import BotonAvisos from "./BotonAvisos";
import Icono from "./Icono";

const dinero = (n) => `${n < 0 ? "-" : ""}$${Math.abs(n).toFixed(2)}`;
const ESTADOS = { pendiente: "Pendiente", ganada: "Ganada", perdida: "Perdida", anulada: "Anulada" };
const MARCA = { si: ["check", "Pasó"], no: ["cruz", "No pasó"], nula: ["prohibido", "Anulada"] };

function Curva({ puntos }) {
  if (puntos.length < 2) return <p className="muted nota-chica">La gráfica aparece con dos apuestas terminadas.</p>;
  const valores = [0, ...puntos.map((p) => p.total)];
  const min = Math.min(...valores), max = Math.max(...valores), rango = max - min || 1;
  const x = (i) => (i / (valores.length - 1)) * 600, y = (v) => 150 - ((v - min) / rango) * 140;
  return (
    <svg className="curva" viewBox="0 0 600 160" role="img" aria-label={`Ganancia acumulada: ${dinero(valores.at(-1))}`} preserveAspectRatio="none">
      <line x1="0" x2="600" y1={y(0)} y2={y(0)} className="curva-cero" />
      <polyline points={valores.map((v, i) => `${x(i)},${y(v)}`).join(" ")} className={valores.at(-1) >= 0 ? "curva-arriba" : "curva-abajo"} />
    </svg>
  );
}

export default function MisApuestas({ onVolver }) {
  const [lista, setLista] = useState(leer);
  const [filtro, setFiltro] = useState("todas");
  useEffect(() => {
    const recargar = () => setLista(leer());
    addEventListener(EVENTO, recargar);
    actualizar((url) => pedir(url, undefined, () => {})).catch(() => {});
    return () => removeEventListener(EVENTO, recargar);
  }, []);
  const s = resumenApuestas(lista);

  const marcar = (id, indice, estado) =>
    escribir(leer().map((a) => {
      if (a.id !== id) return a;
      const piernas = a.piernas.map((x, i) => (i === indice ? { ...x, estado } : x));
      return { ...a, piernas, estado: estadoDe(piernas) };
    }));
  const borrar = (id) => escribir(leer().filter((a) => a.id !== id));

  function exportar() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(leer(), null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "mis-apuestas.json" });
    a.click();
    URL.revokeObjectURL(url);
  }
  async function importar(e) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo || archivo.size > 1e6) return;
    try {
      const datos = JSON.parse(await archivo.text());
      const validas = (Array.isArray(datos) ? datos : []).filter((a) => typeof a?.id === "string" && Number.isFinite(a.monto) && Number.isFinite(a.momio) && Array.isArray(a.piernas) && ESTADOS[a.estado]);
      const actuales = leer();
      escribir([...actuales, ...validas.filter((a) => !actuales.some((b) => b.id === a.id))]);
    } catch {
      // archivo que no es de la app: no se cambia nada
    }
  }

  const visibles = lista.filter((a) => filtro === "todas" || a.estado === filtro);
  return (
    <div className="juego">
      <button type="button" className="link-btn volver" onClick={onVolver}>← Volver</button>
      <header className="home-head">
        <h1>Mis <span className="text-gradient">apuestas</span></h1>
        <p className="muted">Se guardan solo en este dispositivo. Arma tu boleto, pon cuánto apostaste y toca “Guardar en mis apuestas”.</p>
      </header>
      <BotonAvisos />
      <dl className="apuestas-cifras">
        <div className="panel"><dt>Ganancia neta</dt><dd className={s.neto > 0 ? "up" : s.neto < 0 ? "baja" : ""}>{dinero(s.neto)}</dd></div>
        <div className="panel"><dt>Acierto</dt><dd>{s.acierto == null ? "—" : pct(s.acierto)}</dd></div>
        <div className="panel"><dt>Rendimiento (ROI)</dt><dd>{s.roi == null ? "—" : `${s.roi > 0 ? "+" : ""}${Math.round(s.roi * 100)}%`}</dd></div>
        <div className="panel"><dt>Ganadas / perdidas</dt><dd>{s.ganadas} / {s.perdidas}</dd></div>
      </dl>
      <section className="panel">
        <div className="panel-head"><h2>Cómo va tu dinero</h2><span className="panel-sub">{s.pendientes} pendiente(s)</span></div>
        <Curva puntos={s.curva} />
      </section>

      <div className="news-filter-bar" role="group" aria-label="Estado">
        {[["todas", "Todas"], ["pendiente", "Pendientes"], ["ganada", "Ganadas"], ["perdida", "Perdidas"]].map(([id, texto]) => (
          <button key={id} type="button" className={`coin-filter-chip ${filtro === id ? "active" : ""}`} aria-pressed={filtro === id} onClick={() => setFiltro(id)}>{texto}</button>
        ))}
      </div>

      {!visibles.length && <div className="panel state"><span className="state-title">Sin apuestas aquí</span><span className="state-desc">Las que guardes desde el simulador aparecerán en esta lista.</span></div>}
      <div className="valor-grid">
        {visibles.map((a) => (
          <article key={a.id} className={`panel apuesta apuesta-${a.estado}`}>
            <div className="panel-head">
              <h2>{ESTADOS[a.estado]}{a.estado === "ganada" || a.estado === "perdida" ? ` ${a.estado === "ganada" ? "+" : ""}${dinero(ganancia(a))}` : ""}</h2>
              <span className="panel-sub">{fecha(a.creada)}</span>
            </div>
            <p className="muted nota-chica">Apostaste {dinero(a.monto)} con momio {a.momio.toFixed(2)}</p>
            <ul className="lista-mercados">
              {a.piernas.map((x, i) => (
                <li key={i} className="fila-mercado">
                  <span className="fila-texto">
                    <b>{x.mercado}</b>
                    <small>{x.partido}</small>
                  </span>
                  {MARCA[x.estado] ? (
                    <button type="button" className={`marca marca-${x.estado}`} onClick={() => marcar(a.id, i, undefined)} title="Toca para corregir">
                      <Icono nombre={MARCA[x.estado][0]} size={13} /> {MARCA[x.estado][1]}
                    </button>
                  ) : (
                    <span className="fila-lado">
                      <button type="button" className="marca" onClick={() => marcar(a.id, i, "si")} aria-label={`Marcar que pasó: ${x.mercado}`}><Icono nombre="check" size={13} /></button>
                      <button type="button" className="marca" onClick={() => marcar(a.id, i, "no")} aria-label={`Marcar que no pasó: ${x.mercado}`}><Icono nombre="cruz" size={13} /></button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <button type="button" className="link-btn" onClick={() => borrar(a.id)}>Borrar</button>
          </article>
        ))}
      </div>
      <p className="avisos-fila">
        <button type="button" className="link-btn" onClick={exportar}>Exportar historial</button>
        <label className="link-btn">Importar historial<input type="file" accept="application/json" className="visually-hidden" onChange={importar} /></label>
      </p>
    </div>
  );
}
