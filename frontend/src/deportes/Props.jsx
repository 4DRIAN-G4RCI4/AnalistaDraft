import { LOCALE } from "../i18n/idioma.js";
// Líneas por jugador, al estilo "más o menos".
import { useState } from "react";
import { momio, pct } from "../format";
import AddButton from "../components/AddButton";
import { Foto, Pestanas, Vacio, seleccion } from "./comunes";

const corta = (f) => new Date(f).toLocaleDateString(LOCALE, { day: "numeric", month: "short" });

// Últimos partidos contra la línea: verde si la superó, rojo si no; el número siempre va escrito.
function Barras({ ultimos, linea }) {
  const juegos = [...ultimos].reverse();
  const max = Math.max(linea * 1.4, ...juegos.map((x) => x.v), 1);
  return (
    <div className="barras" role="img" aria-label={`Últimos ${juegos.length} partidos contra la línea ${linea}: ${juegos.map((x) => x.v).join(", ")}`}>
      <div className="barras-linea" style={{ bottom: `calc(${(linea / max) * 56}px + 30px)` }} aria-hidden="true" />
      {juegos.map((x) => (
        <div key={x.fecha} className="barra" title={`${corta(x.fecha)} ${x.casa ? "vs" : "en"} ${x.rival}: ${x.v}`}>
          <div className="barra-alto"><i className={x.v > linea ? "si" : "no"} style={{ height: `${Math.max((x.v / max) * 56, 2)}px` }} /></div>
          <b>{x.v}</b>
          <small>{x.rival}</small>
        </div>
      ))}
    </div>
  );
}

function Lado({ texto, prob, cuota, boleto, sel }) {
  return (
    <div className={`lado ${prob >= 0.6 ? "favorito" : ""}`}>
      <span className="lado-texto">{texto}</span>
      <b>{pct(prob)}</b>
      <small>{cuota ? momio(cuota) : `justa ${(1 / prob).toFixed(2)}`}</small>
      <AddButton boleto={boleto} sel={sel} />
    </div>
  );
}

function Linea({ p, j, m, boleto }) {
  const [escalera, setEscalera] = useState(false);
  const nombre = m.etiqueta.toLowerCase();
  const texto = (lado) => (m.soloSi ? `${j.nombre}: ${m.etiqueta}` : `${j.nombre} ${lado} de ${m.linea} ${nombre}`);
  const sel = (lado, prob, cuota) => seleccion(p, texto(lado), prob, cuota);
  return (
    <div className="linea">
      <div className="linea-titulo">
        <span className="linea-nombre">{m.etiqueta}</span>
        {!m.soloSi && <span className="linea-num">{m.linea}</span>}
        {m.sinLineaDeCasa && <span className="fuente-chip neutro">línea del modelo</span>}
      </div>
      <div className="lados">
        <Lado texto={m.soloSi ? "Sí" : "Más"} prob={m.probMas} cuota={m.cuotaMas} boleto={boleto} sel={sel("más", m.probMas, m.cuotaMas)} />
        {!m.soloSi && <Lado texto="Menos" prob={m.probMenos} cuota={m.cuotaMenos} boleto={boleto} sel={sel("menos", m.probMenos, m.cuotaMenos)} />}
      </div>
      {m.partidos > 0 ? (
        <>
          <dl className="linea-stats">
            <div><dt>Temporada</dt><dd>{m.promedio}</dd></div>
            <div><dt>Últ. 10</dt><dd>{m.l10}</dd></div>
            <div><dt>Últ. 5</dt><dd>{m.l5}</dd></div>
            <div><dt>{m.soloSi ? "Lo logró" : "Superó"} en 10</dt><dd>{m.hit.l10[0]}/{m.hit.l10[1]}</dd></div>
            <div><dt>En la temporada</dt><dd>{m.hit.temporada[0]}/{m.hit.temporada[1]}</dd></div>
          </dl>
          {!m.soloSi && <Barras ultimos={m.ultimos} linea={m.linea} />}
        </>
      ) : (
        <p className="muted nota-chica">Sin partidos registrados esta temporada.</p>
      )}
      {m.escalera.length > 0 && (
        <>
          <button type="button" className="link-btn" onClick={() => setEscalera((v) => !v)} aria-expanded={escalera}>
            {escalera ? "− Ocultar" : `+ Ver ${m.escalera.length}`} líneas "X o más"
          </button>
          {escalera && (
            <ul className="escalera">
              {m.escalera.map((e) => (
                <li key={e.n}>
                  <b>{e.n}+</b>
                  <span>{pct(e.prob)}</span>
                  <small className="muted">{e.cuota ? momio(e.cuota) : `justa ${(1 / e.prob).toFixed(2)}`} · {e.hit[0]}/{e.hit[1]}</small>
                  <AddButton boleto={boleto} sel={seleccion(p, `${j.nombre} ${e.n}+ ${nombre}`, e.prob, e.cuota)} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

export default function Props({ p, boleto }) {
  const { jugadores, sinLineas } = p.props;
  const tipos = [...new Set(jugadores.flatMap((j) => j.mercados.map((m) => m.etiqueta)))];
  const [tipo, setTipo] = useState(null);
  const [equipo, setEquipo] = useState("todos");
  const [buscar, setBuscar] = useState("");
  const [abiertos, setAbiertos] = useState(12);
  const elegido = tipos.includes(tipo) ? tipo : tipos[0];
  const lista = jugadores
    .filter((j) => equipo === "todos" || j.equipoId === equipo)
    .filter((j) => j.nombre.toLowerCase().includes(buscar.trim().toLowerCase()))
    .map((j) => ({ j, m: j.mercados.find((m) => m.etiqueta === elegido) }))
    .filter((x) => x.m)
    .sort((a, b) => (a.m.soloSi ? b.m.probMas - a.m.probMas : b.m.linea - a.m.linea));

  if (!jugadores.length) return <Vacio titulo="Todavía no hay líneas por jugador">Las casas las publican el día del partido. Vuelve más tarde.</Vacio>;

  return (
    <div className="props">
      {sinLineas && <p className="muted">La casa aún no publica líneas: estas son las figuras de cada equipo con líneas calculadas de sus promedios.</p>}
      <Pestanas etiqueta="Estadística" opciones={tipos.map((t) => [t, t])} activa={elegido} onElegir={setTipo} />
      <div className="props-filtros">
        <Pestanas etiqueta="Equipo" activa={equipo} onElegir={setEquipo} opciones={[["todos", "Ambos"], [p.local.id, p.local.corto], [p.visita.id, p.visita.corto]]} />
        <input type="search" placeholder="Buscar jugador" aria-label="Buscar jugador" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      </div>
      <div className="props-grid">
        {lista.slice(0, abiertos).map(({ j, m }) => (
          <article key={j.id} className={`panel prop ${j.fuera ? "prop-fuera" : ""}`}>
            <header className="prop-jugador">
              <Foto src={j.foto} nombre={j.nombre} size={56} insignia={j.logo} />
              <div>
                <h3>{j.nombre}</h3>
                <span className="muted">{j.equipo} · {j.pos}{j.numero ? ` · #${j.numero}` : ""}</span>
                {j.lesion && <span className="alert-text"> · {j.lesion}</span>}
              </div>
            </header>
            <Linea key={m.tipo} p={p} j={j} m={m} boleto={boleto} />
          </article>
        ))}
      </div>
      {lista.length > abiertos && (
        <button type="button" className="btn btn-secondary" onClick={() => setAbiertos((n) => n + 12)}>Ver {Math.min(12, lista.length - abiertos)} jugadores más</button>
      )}
      <p className="muted nota-chica">
        Línea y momio: DraftKings vía ESPN. La probabilidad sale de lo que paga la casa (en NFL, donde no hay momio, de cuántas veces sale cada tipo de línea),
        corregido con resultados reales. Los promedios y rachas son de referencia. Draftea y otras casas pueden tener líneas distintas: compara antes de entrar.
      </p>
    </div>
  );
}

// Tarjetas de "lo mejor por jugador" (del partido o del día).
export function MejoresProps({ lista, boleto, onAbrir, titulo = "Mejores líneas por jugador" }) {
  if (!lista?.length) return null;
  return (
    <section className="panel">
      <div className="panel-head"><h2>{titulo}</h2><span className="panel-sub">una por jugador</span></div>
      <ul className="mejores">
        {lista.map((x) => (
          <li key={x.partidoId + x.mercado}>
            <Foto src={x.foto} nombre={x.jugador} size={46} />
            <div className="mejores-texto">
              {onAbrir ? (
                <button type="button" className="link-plano" onClick={() => onAbrir(x.partidoId)}>{x.mercado}</button>
              ) : (
                <span>{x.mercado}</span>
              )}
              <small className="muted">Cumplido {x.racha}{x.promedio != null ? ` · promedio reciente ${x.promedio}` : ""}{onAbrir ? ` · ${x.partido}` : ""}</small>
            </div>
            <div className="fila-lado">
              <span className="prob-chip">{pct(x.prob)}</span>
              <span className="reco-paga">{x.cuota ? momio(x.cuota) : `justa ${(1 / x.prob).toFixed(2)}`}</span>
              <AddButton boleto={boleto} sel={{ partidoId: x.partidoId, partido: x.partido, fecha: x.fecha, mercado: x.mercado, prob: x.prob, cuota: x.cuota }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
