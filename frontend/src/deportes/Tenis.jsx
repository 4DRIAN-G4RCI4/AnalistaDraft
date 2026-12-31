// Página de un partido de tenis.
import { useState } from "react";
import { fecha, pct } from "../format";
import Icono from "../components/Icono";
import Puntos from "../components/Puntos";
import { Cargando, Duelo, Falla, FilaMercado, Foto, ParlaysDelPartido, useRecurso, paraIA } from "./comunes";
import AnalisisIA from "../components/AnalisisIA";

export const SUPERFICIE = { Hard: "Cancha dura", Clay: "Arcilla", Grass: "Pasto", Carpet: "Carpeta" };

export const numero = (v) => {
  const n = parseFloat(String(v).replace(",", "."));
  return n > 1 && n < 100 ? n : null;
};

export default function Tenis({ circuito, id, boleto, onVolver }) {
  const [campos, setCampos] = useState(["", ""]);
  const [momios, setMomios] = useState(null);
  const url = `/api/tenis/partido?circuito=${circuito}&id=${encodeURIComponent(id)}${momios ? `&m1=${momios[0]}&m2=${momios[1]}` : ""}`;
  const { data: p, error, refrescar } = useRecurso(url, { cada: 60e3 });
  const [previo, setPrevio] = useState(null);
  if (p && p !== previo) setPrevio(p); // mientras recalcula con el momio se sigue viendo lo anterior
  const d = p ?? previo;

  const volver = (
    <button type="button" className="volver link-btn" onClick={onVolver}><Icono nombre="flechaIzq" size={15} /> Volver a los partidos</button>
  );
  if (!d) return <>{volver}{error ? <Falla error={error} onReintentar={refrescar} /> : <Cargando texto="Analizando el partido…" />}</>;

  const [a, b] = [d.local, d.visita];
  const [m1, m2] = [numero(campos[0]), numero(campos[1])];
  const lado = (j) => (
    <div className="juego-equipo">
      <Foto src={j.foto} nombre={j.nombre} size={84} insignia={j.bandera} />
      <h2>{j.nombre}</h2>
      <span className="muted">{j.ranking ? `#${j.ranking}` : "sin ranking"}{j.siembra && j.siembra < 40 ? ` · sembrado ${j.siembra}` : ""}</span>
    </div>
  );
  const filas = [
    ["Ranking", a.ranking, b.ranking],
    ["Puntos", a.puntos, b.puntos],
    ["Ganados-perdidos (12 meses)", `${a.ganados}-${a.perdidos}`, `${b.ganados}-${b.perdidos}`],
    [`En ${SUPERFICIE[d.superficie]?.toLowerCase() ?? d.superficie}`, a.superficie && `${a.superficie.g}-${a.superficie.n - a.superficie.g}`, b.superficie && `${b.superficie.g}-${b.superficie.n - b.superficie.g}`],
    ["Aces por partido", a.saque?.aces, b.saque?.aces],
    ["Dobles faltas por partido", a.saque?.dobles, b.saque?.dobles],
    ["Puntos ganados al saque", a.saque && pct(a.saque.puntosGanados), b.saque && pct(b.saque.puntosGanados)],
  ].filter(([, x, y]) => x || y);
  const grupos = [...new Set(d.mercados.map((m) => m.grupo))];

  return (
    <div className="juego">
      {volver}
      <header className="panel juego-hero">
        <span className="muted">{d.torneo} · {d.ronda} · {d.estado === "in" ? d.detalle : fecha(d.fecha)}</span>
        <div className="juego-duelo">
          {lado(a)}
          <div className="juego-centro">
            {d.estado === "pre" ? <b className="juego-marcador tenue">vs</b> : (
              <b className="juego-marcador">{d.marcador[0].map((s, i) => `${s}-${d.marcador[1][i] ?? 0}`).join(" ")}</b>
            )}
            <small className="muted">{SUPERFICIE[d.superficie] ?? d.superficie} · a {d.sets} sets</small>
          </div>
          {lado(b)}
        </div>
        <Duelo izquierda={a.nombre} derecha={b.nombre} prob={d.ganador.local} />
      </header>

      <form
        className="panel momio-casa"
        onSubmit={(e) => {
          e.preventDefault();
          setMomios(m1 && m2 ? [m1, m2] : null);
        }}
      >
        <div className="panel-head"><h2>Momio de tu casa</h2><span className="panel-sub">se combina con el mercado</span></div>
        <div className="momio-casa-campos">
          {[a, b].map((j, i) => (
            <label key={j.id}>
              <span>{j.nombre}</span>
              <input inputMode="decimal" placeholder="Ej. 1.65" value={campos[i]} onChange={(e) => setCampos((c) => c.map((x, k) => (k === i ? e.target.value : x)))} />
            </label>
          ))}
          <button type="submit" className="btn btn-secondary">{m1 && m2 ? "Recalcular" : "Quitar mi momio"}</button>
        </div>
      </form>

      <div className="juego-columnas">
        <section className="panel">
          <div className="panel-head"><h2>Lo más recomendable</h2><span className={`reco-nivel ${d.resumen.nivel}`}>{d.resumen.nivel}</span></div>
          <ul className="lista-mercados">
            {d.resumen.destacadas.lista.map((x) => <FilaMercado key={x.mercado} p={d} x={x} boleto={boleto} />)}
          </ul>
          <Puntos fuertes={d.resumen.fuertes} alertas={d.resumen.alertas} balance={[]} />
          <AnalisisIA {...paraIA(d, "tenis")} />
        </section>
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
          {d.esperado && <p className="muted">Se esperan {d.esperado.juegos} juegos en {d.esperado.sets} sets{d.esperado.aces ? ` y ${d.esperado.aces[0]} / ${d.esperado.aces[1]} aces` : ""}.</p>}
        </section>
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

      <div className="juego-columnas">
        {[a, b].map((j) => (
          <section key={j.id} className="panel">
            <div className="panel-head"><h2>{j.nombre}</h2><span className="panel-sub">últimos partidos</span></div>
            <ul className="ultimos">
              {(j.ultimos ?? []).map((u) => (
                <li key={u.fecha}>
                  <span className={`res ${u.gano ? "w" : "l"}`}>{u.gano ? "G" : "P"}</span>
                  <span>{u.rival}<small className="muted">{u.torneo}</small></span>
                  <b>{u.marcador}</b>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="muted nota-chica">Resultados y ranking: ESPN. Saque, aces y superficie (solo ATP): TennisMyLife.</p>
    </div>
  );
}
