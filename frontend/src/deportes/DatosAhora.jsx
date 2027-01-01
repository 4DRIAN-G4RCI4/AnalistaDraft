// Lo que está pasando en el partido: equipos, jugadores encendidos o apagados y un parlay con eso.
import AddButton from "../components/AddButton";
import AnalisisIA from "../components/AnalisisIA";
import { ExplicaParlay } from "../components/Explica";
import Icono from "../components/Icono";
import { explicar } from "../explicar";
import { momio, pct } from "../format";
import { Foto, seleccion } from "./comunes";

const ANIMO = { encendido: "Anda encendido", apagado: "Anda apagado" };
const tiro = (t, p) => (t ? `${t.metidos}/${t.de}${p == null ? "" : ` (${p}%)`}` : "—");

function Equipos({ equipos }) {
  const [a, b] = equipos;
  if (!a.stats || !b.stats) return null;
  const filas = [
    ["Tiros de campo", tiro(a.stats.campo, a.stats.campoPct), tiro(b.stats.campo, b.stats.campoPct)],
    ["Triples", tiro(a.stats.triples, a.stats.triplesPct), tiro(b.stats.triples, b.stats.triplesPct)],
    ["Rebotes", a.stats.rebotes, b.stats.rebotes],
    ["Asistencias", a.stats.asistencias, b.stats.asistencias],
    ["Balones perdidos", a.stats.perdidas, b.stats.perdidas],
  ].filter(([, x, y]) => x != null && y != null && x !== "—");
  if (!filas.length) return null;
  return (
    <div className="table-wrap">
      <table className="prob-table comparativa">
        <thead><tr><th scope="col">{a.corto}</th><th scope="col">Estadística</th><th scope="col">{b.corto}</th></tr></thead>
        <tbody>{filas.map(([n, x, y]) => <tr key={n}><td>{x}</td><th scope="row">{n}</th><td>{y}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function Parlay({ p, parlay, boleto }) {
  const sel = (x) => seleccion(p, x.mercado, x.prob, x.cuota);
  return (
    <section className="panel parlay parlay-destacado">
      <div className="panel-head"><h2>Parlay en vivo</h2><span className="panel-sub">{parlay.piernas.length} selecciones</span></div>
      <p className="parlay-desc">Armado con lo que está pasando ahora. Cambia conforme avanza el partido.</p>
      <ul className="lista-mercados">
        {parlay.piernas.map((x) => (
          <li key={x.mercado} className="fila-mercado">
            <span className="fila-texto">
              <span>{x.mercado}</span>
              {explicar(x.mercado) && <small className="leg-explica">{explicar(x.mercado)}</small>}
              <small className="muted">{x.razon}</small>
            </span>
            <span className="fila-lado">
              <span className="prob-chip">{pct(x.prob)}</span>
              <AddButton boleto={boleto} sel={sel(x)} />
            </span>
          </li>
        ))}
      </ul>
      <div className="parlay-total">
        <div><span className="market-overview-label">Probabilidad combinada</span><span className="parlay-prob">{pct(parlay.prob)}</span></div>
        <div className="parlay-odds"><span>Cuota justa <b>{momio(1 / parlay.prob)}</b></span></div>
      </div>
      <ExplicaParlay prob={parlay.prob} cuota={1 / parlay.prob} />
      <button type="button" className="btn btn-secondary" onClick={() => boleto.agregar(...parlay.piernas.map(sel))}>
        <Icono nombre="mas" size={14} /> Agregar todo al simulador
      </button>
      <p className="muted nota-chica">Las líneas y probabilidades las calcula este sitio; las de tu casa en vivo pueden ser distintas. No sabe de faltas, lesiones ni cambios de último minuto.</p>
      <AnalisisIA
        etiqueta="Analizar parlay con IA"
        titulo={`Parlay en vivo: ${p.titulo}`}
        deporte={p.deporte}
        selecciones={parlay.piernas.map((x) => ({ partido: p.titulo, mercado: x.mercado, prob: x.prob, cuota: null }))}
        datos={[`Marcador ahora: ${p.visita.nombre} ${p.visita.marcador}, ${p.local.nombre} ${p.local.marcador} (${p.detalle}).`, ...p.ahora.avisos, ...parlay.piernas.map((x) => `${x.mercado}: ${x.razon}`)]}
      />
    </section>
  );
}

export default function DatosAhora({ p, boleto }) {
  const a = p.ahora;
  return (
    <>
      <section className="panel">
        <div className="panel-head"><h2>Datos del partido de ahora</h2><span className="panel-sub">{p.detalle}</span></div>
        {a.avisos.length > 0 && <ul className="avisos-ahora">{a.avisos.map((x) => <li key={x}>{x}</li>)}</ul>}
        <Equipos equipos={a.equipos} />
        {a.jugadores.length > 0 && (
          <>
            <h3 className="ahora-titulo">Quién anda encendido y quién apagado</h3>
            <ul className="mejores">
              {a.jugadores.map((j) => (
                <li key={j.id}>
                  <Foto src={j.foto} nombre={j.nombre} size={40} />
                  <div className="mejores-texto">
                    <span>{j.nombre}</span>
                    <small className="muted">{j.etiqueta}: lleva {j.lleva}; se esperaban {j.antes}; va para {j.proyeccion}.</small>
                  </div>
                  <span className={`va ${j.animo === "encendido" ? "bien" : "mal"}`}>{ANIMO[j.animo]}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      {a.parlay && <Parlay p={p} parlay={a.parlay} boleto={boleto} />}
    </>
  );
}
