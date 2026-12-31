// Página de una pelea de UFC o boxeo, y la calculadora de momios.
import { useState } from "react";
import { fecha, momio, pct } from "../format";
import Icono from "../components/Icono";
import Puntos from "../components/Puntos";
import { Cargando, Duelo, Falla, FilaMercado, Foto, ParlaysDelPartido, useRecurso, paraIA } from "./comunes";
import AnalisisIA from "../components/AnalisisIA";
import { numero } from "./Tenis";

// Probabilidad sin el margen de la casa a partir de los dos momios.
export function Calculadora() {
  const [campos, setCampos] = useState(["", ""]);
  const [a, b] = [numero(campos[0]), numero(campos[1])];
  const pa = a && b ? 1 / a / (1 / a + 1 / b) : null;
  return (
    <section className="panel momio-casa">
      <div className="panel-head"><h2>Calculadora de pelea</h2><span className="panel-sub">momios de tu casa</span></div>
      <div className="momio-casa-campos">
        {["Peleador 1", "Peleador 2"].map((t, i) => (
          <label key={t}>
            <span>{t}</span>
            <input inputMode="decimal" placeholder="Ej. 1.65" value={campos[i]} onChange={(e) => setCampos((c) => c.map((x, k) => (k === i ? e.target.value : x)))} />
          </label>
        ))}
      </div>
      {pa == null ? (
        <p className="muted">Escribe los dos momios decimales para ver la probabilidad real, sin la ganancia de la casa.</p>
      ) : (
        <>
          <Duelo izquierda="Peleador 1" derecha="Peleador 2" prob={pa} />
          <p className="muted">La casa se queda con {((1 / a + 1 / b - 1) * 100).toFixed(1)}% de margen.</p>
        </>
      )}
    </section>
  );
}

export default function Pelea({ deporte, id, boleto, onVolver }) {
  const [campos, setCampos] = useState(["", ""]);
  const [momios, setMomios] = useState(null);
  const url = `/api/${deporte}/partido?id=${encodeURIComponent(id)}${momios ? `&m1=${momios[0]}&m2=${momios[1]}` : ""}`;
  const { data, error, refrescar } = useRecurso(url, { cada: 5 * 60e3 });
  const [previo, setPrevio] = useState(null);
  if (data && data !== previo) setPrevio(data); // mientras recalcula se sigue viendo lo anterior
  const d = data ?? previo;

  const volver = (
    <button type="button" className="volver link-btn" onClick={onVolver}><Icono nombre="flechaIzq" size={15} /> Volver a las peleas</button>
  );
  if (!d) return <>{volver}{error ? <Falla error={error} onReintentar={refrescar} /> : <Cargando texto="Analizando la pelea…" />}</>;

  const [a, b] = [d.local, d.visita];
  const [m1, m2] = [numero(campos[0]), numero(campos[1])];
  const lado = (j) => (
    <div className="juego-equipo">
      <Foto src={j.foto} nombre={j.nombre} size={96} insignia={j.bandera} />
      <h2>{j.nombre}</h2>
      <span className="muted">{j.record}</span>
    </div>
  );
  const s = (j, k, dec = 2) => (j.perfil?.stats?.[k] != null ? j.perfil.stats[k].toFixed(dec) : null);
  const r = (j, k) => j.perfil?.record?.[k] ?? null;
  const filas = [
    ["Edad", a.perfil?.edad, b.perfil?.edad],
    ["Estatura", a.perfil?.altura, b.perfil?.altura],
    ["Alcance (pulgadas)", a.perfil?.alcance, b.perfil?.alcance],
    ["Guardia", a.perfil?.guardia, b.perfil?.guardia],
    ["Golpes significativos por minuto", s(a, "strikeLPM"), s(b, "strikeLPM")],
    ["Precisión de golpeo %", s(a, "strikeAccuracy", 0), s(b, "strikeAccuracy", 0)],
    ["Derribos por 15 min", s(a, "takedownAvg"), s(b, "takedownAvg")],
    ["Precisión de derribo %", s(a, "takedownAccuracy", 0), s(b, "takedownAccuracy", 0)],
    ["Sumisiones intentadas por 15 min", s(a, "submissionAvg"), s(b, "submissionAvg")],
    ["Victorias por KO/TKO", r(a, "tkos"), r(b, "tkos")],
    ["Victorias por sumisión", r(a, "submissions"), r(b, "submissions")],
    ["Derrotas por KO/TKO", r(a, "tkoLosses"), r(b, "tkoLosses")],
    ["Derrotas por sumisión", r(a, "submissionLosses"), r(b, "submissionLosses")],
  ].filter(([, x, y]) => (x ?? "") !== "" || (y ?? "") !== "");
  const grupos = [...new Set(d.mercados.map((m) => m.grupo))];

  return (
    <div className="juego">
      {volver}
      <header className="panel juego-hero">
        <span className="muted">{d.torneo} · {d.ronda} · {fecha(d.fecha)}{d.estadio ? ` · ${d.estadio}` : ""}</span>
        <div className="juego-duelo">
          {lado(a)}
          <div className="juego-centro"><b className="juego-marcador tenue">vs</b></div>
          {lado(b)}
        </div>
        <Duelo izquierda={a.nombre} derecha={b.nombre} prob={d.ganador.local} />
        {d.momios && (
          <dl className="juego-lineas">
            <div><dt>{a.nombre} ({d.momios.casa})</dt><dd>{momio(d.momios.local)}</dd></div>
            <div><dt>{b.nombre} ({d.momios.casa})</dt><dd>{momio(d.momios.visita)}</dd></div>
          </dl>
        )}
      </header>

      {deporte === "boxeo" && (
        <form className="panel momio-casa" onSubmit={(e) => { e.preventDefault(); setMomios(m1 && m2 ? [m1, m2] : null); }}>
          <div className="panel-head"><h2>Momio de tu casa</h2><span className="panel-sub">pesa la mitad del cálculo</span></div>
          <div className="momio-casa-campos">
            {[a, b].map((j, i) => (
              <label key={j.id}>
                <span>{j.nombre}</span>
                <input inputMode="decimal" placeholder="Ej. 1.65" value={campos[i]} onChange={(e) => setCampos((c) => c.map((x, k) => (k === i ? e.target.value : x)))} />
              </label>
            ))}
            <button type="submit" className="btn btn-secondary">{m1 && m2 ? "Recalcular" : "Usar solo el mercado"}</button>
          </div>
        </form>
      )}

      <div className="juego-columnas">
        <section className="panel">
          <div className="panel-head"><h2>Lo más recomendable</h2><span className={`reco-nivel ${d.resumen.nivel}`}>{d.resumen.nivel}</span></div>
          {d.resumen.destacadas.lista.length ? (
            <ul className="lista-mercados">
              {d.resumen.destacadas.lista.map((x) => <FilaMercado key={x.mercado} p={d} x={x} boleto={boleto} detalle={x.razon} />)}
            </ul>
          ) : (
            <p className="muted">Nada con probabilidad suficiente. A veces lo mejor es no apostar.</p>
          )}
          <Puntos fuertes={d.resumen.fuertes} alertas={d.resumen.alertas} balance={[]} />
          <AnalisisIA {...paraIA(d, deporte === "ufc" ? "UFC (artes marciales mixtas)" : "boxeo")} />
        </section>
        {deporte === "ufc" && (
          <section className="panel">
            <div className="panel-head"><h2>Comparativa</h2></div>
            <div className="table-wrap">
              <table className="prob-table comparativa">
                <tbody>
                  {filas.map(([nombre, x, y]) => (
                    <tr key={nombre}><td>{x ?? "—"}</td><th scope="row">{nombre}</th><td>{y ?? "—"}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted">Probabilidad de llegar a decisión: {pct(d.decision)}.</p>
          </section>
        )}
      </div>

      <ParlaysDelPartido p={d} boleto={boleto} />

      <div className="mercados-grid">
        {grupos.map((g) => (
          <section key={g} className="panel">
            <div className="panel-head"><h2>{g}</h2></div>
            <ul className="lista-mercados">
              {d.mercados.filter((m) => m.grupo === g).map((x) => <FilaMercado key={x.mercado} p={d} x={x} boleto={boleto} />)}
            </ul>
          </section>
        ))}
      </div>
      <p className="muted nota-chica">{deporte === "ufc" ? "Cartelera y estadísticas: ESPN. Momios: DraftKings vía ESPN." : "Precios de mercado: Kalshi."}</p>
    </div>
  );
}
