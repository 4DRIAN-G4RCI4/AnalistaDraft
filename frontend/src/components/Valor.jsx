// Momios de varias casas lado a lado y las apuestas donde una paga más de lo que vale.
import { useEffect, useState } from "react";
import { useRecurso, Cargando, Falla, Pestanas, Vacio } from "../deportes/comunes";
import AddButton from "./AddButton";
import BotonAvisos from "./BotonAvisos";
import { fecha, momio, pct } from "../format";

const urlDe = (deporte, liga, circuito) => `/api/comparar?deporte=${deporte}${deporte === "futbol" ? `&liga=${encodeURIComponent(liga)}` : ""}${deporte === "tenis" ? `&circuito=${circuito}` : ""}`;

export const conValor = (data) =>
  (data?.partidos ?? []).flatMap((p) => p.opciones.filter((o) => o.valor).map((o) => ({ p, o }))).sort((a, b) => b.o.ev - a.o.ev);

const seleccionDe = ({ p, o }) => ({ partidoId: p.id, partido: p.titulo, fecha: p.fecha, mercado: o.nombre === "Empate" ? "Empate" : `Gana ${o.nombre}`, prob: o.prob, cuota: o.mejor.momio });

// Avisa una sola vez de cada apuesta con valor nueva.
function avisarNuevas(lista) {
  try {
    const vistas = JSON.parse(localStorage.getItem("analista-valor-visto") || "[]");
    const nuevas = lista.filter((x) => !vistas.includes(`${x.p.id}|${x.o.nombre}`));
    if (!nuevas.length) return;
    localStorage.setItem("analista-valor-visto", JSON.stringify([...nuevas.map((x) => `${x.p.id}|${x.o.nombre}`), ...vistas].slice(0, 200)));
    const { p, o } = nuevas[0];
    dispatchEvent(new CustomEvent("analista-aviso", { detail: { titulo: "Apuesta con valor", cuerpo: `${o.nombre} paga ${o.mejor.momio.toFixed(2)} en ${o.mejor.casa} (${p.titulo})` } }));
  } catch {
    // sin almacenamiento: no se avisa
  }
}

// Franja destacada de la portada: las mejores del momento.
export function ValorDestacado({ deporte, liga, circuito, boleto, onVer }) {
  const { data, error } = useRecurso(deporte === "f1" ? null : urlDe(deporte, liga, circuito), { cada: 5 * 60e3 });
  const lista = conValor(data);
  useEffect(() => {
    if (lista.length) avisarNuevas(lista);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (deporte === "f1") return null;
  // ocupa siempre el mismo alto: si apareciera o se encogiera al llegar los datos, la portada brincaría
  return (
    <section className="valor-destacado" aria-label="Apuestas con valor">
      <div className="panel-head">
        <h2>Apuestas con valor</h2>
        <button type="button" className="link-btn" onClick={onVer}>{lista.length ? `Ver todas (${lista.length})` : "Comparar casas"}</button>
      </div>
      {!lista.length && <p className="valor-vacio muted">{data ? "Ahora no hay apuestas con valor" : error ? "No se pudo comparar" : "Comparando casas…"}</p>}
      {lista.length > 0 && <ul>
        {lista.slice(0, 3).map((x) => (
          <li key={`${x.p.id}|${x.o.nombre}`}>
            <span className="valor-ev">+{pct(x.o.ev)}</span>
            <span className="valor-texto">
              <b>{x.o.nombre}</b>
              <small>{x.p.titulo}</small>
              <small>{x.o.mejor.casa} paga {x.o.mejor.momio.toFixed(2)}</small>
            </span>
            <AddButton boleto={boleto} sel={seleccionDe(x)} />
          </li>
        ))}
      </ul>}
    </section>
  );
}

export default function Valor({ deporte, ligas, ligaInicial, boleto, onVolver }) {
  const futbol = deporte === "futbol";
  const [liga, setLiga] = useState(() => (futbol && ligas?.[ligaInicial] ? ligaInicial : "eng.1"));
  const [circuito, setCircuito] = useState("atp");
  const [soloValor, setSoloValor] = useState(false);
  const { data, error, refrescar } = useRecurso(urlDe(deporte, liga, circuito), { cada: 3 * 60e3 });
  const partidos = (data?.partidos ?? []).filter((p) => Object.keys(p.casas).length && (!soloValor || p.opciones.some((o) => o.valor)));

  return (
    <div className="juego valor-vista">
      <button type="button" className="link-btn volver" onClick={onVolver}>← Volver</button>
      <header className="home-head">
        <h1>Momios y <span className="text-gradient">apuestas con valor</span></h1>
        <p className="muted">
          Compara quién paga más. Hay valor cuando el mejor momio paga más de lo que vale según nuestra probabilidad. No es ganancia segura: la probabilidad puede estar equivocada.
        </p>
      </header>
      <BotonAvisos />
      {futbol && ligas && <Pestanas etiqueta="Liga" opciones={Object.entries(ligas).map(([id, l]) => [id, l.nombre])} activa={liga} onElegir={setLiga} />}
      {deporte === "tenis" && <Pestanas etiqueta="Circuito" opciones={[["atp", "ATP (varonil)"], ["wta", "WTA (femenil)"]]} activa={circuito} onElegir={setCircuito} />}
      <Pestanas etiqueta="Filtro" opciones={[["todo", "Todos los partidos"], ["valor", `Solo con valor (${conValor(data).length})`]]} activa={soloValor ? "valor" : "todo"} onElegir={(x) => setSoloValor(x === "valor")} />

      {!data ? (error ? <Falla error={error} onReintentar={refrescar} /> : <Cargando texto="Comparando casas…" detalle="Se consultan DraftKings, Bovada, Kalshi y Polymarket." />) : !partidos.length ? (
        <Vacio titulo={soloValor ? "Ahora no hay apuestas con valor" : "Ninguna casa ha publicado momios"}>Vuelve más tarde: los precios se mueven durante el día.</Vacio>
      ) : (
        <div className="valor-grid">
          {partidos.map((p) => (
            <article key={p.id} className="panel">
              <div className="match-date">{fecha(p.fecha)}</div>
              <h2>{p.titulo}</h2>
              <div className="table-wrap">
                <table className="prob-table valor-tabla">
                  <thead>
                    <tr>
                      <th>Casa</th>
                      {p.opciones.map((o) => <th key={o.nombre}>{o.nombre}<small>{pct(o.prob)}</small></th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(p.casas).map(([casa, precios]) => (
                      <tr key={casa}>
                        <th>{casa}</th>
                        {p.opciones.map((o, i) => <td key={o.nombre} className={o.mejor?.casa === casa ? "mejor-precio" : ""}>{precios[i] ? precios[i].toFixed(2) : "—"}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="lista-mercados">
                {p.opciones.filter((o) => o.valor || o.revisar).map((o) => (
                  <li key={o.nombre} className="fila-mercado">
                    <span className="fila-texto">
                      <b>{o.nombre}</b>
                      <small>{o.revisar ? `${o.mejor.casa} paga demasiado: revisa ese precio antes de creerlo.` : `Paga ${momio(o.mejor.momio)} en ${o.mejor.casa}`}</small>
                    </span>
                    {o.valor && (
                      <span className="fila-lado">
                        <span className="valor-ev">+{pct(o.ev)}</span>
                        <AddButton boleto={boleto} sel={seleccionDe({ p, o })} />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}
      <p className="muted nota-chica">
        Momios decimales. Kalshi y Polymarket son mercados de predicción y no se descuentan sus comisiones.
        {data?.caidas?.length ? ` No respondieron: ${data.caidas.join(", ")}.` : ""}
      </p>
    </div>
  );
}
