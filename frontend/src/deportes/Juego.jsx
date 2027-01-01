// Página de un partido de NBA o NFL.
import DatosAhora from "./DatosAhora";
import { TablaConferencia, LeyendaTabla } from "./Vistas";
import { explicar } from "../explicar";
import Explica from "../components/Explica";
import { useState } from "react";
import { fecha, momio, pct } from "../format";
import Icono from "../components/Icono";
import Puntos from "../components/Puntos";
import { MOMENTO } from "../components/Recomendaciones";
import Props, { MejoresProps } from "./Props";
import { Cargando, Duelo, Falla, FilaMercado, Foto, Logo, Noticias, ParlaysDelPartido, Pestanas, useRecurso, paraIA } from "./comunes";
import AnalisisIA from "../components/AnalisisIA";

const signo = (x) => (x > 0 ? `+${x}` : `${x}`);
const UNIDAD = { nhl: "goles", mlb: "carreras" };
const esperado = (p, x) => (UNIDAD[p.deporte] ? x.toFixed(1) : Math.round(x));

// Los puntos de los dos juntos, en grande: lo que se lleva el partido (o lo que se espera).
function Total({ p, jugando }) {
  const total = jugando ? Number(p.visita.marcador) + Number(p.local.marcador) : esperado(p, p.esperado.total);
  const unidad = UNIDAD[p.deporte] ?? "puntos";
  const notas = [p.momios?.total != null ? `Línea ${p.momios.total}` : "", p.vivo ? `proyección ${p.vivo.totalProyectado}` : ""].filter(Boolean).join(" · ");
  return (
    <div className="juego-total">
      <b>{total}</b>
      <span>{jugando ? `${unidad} totales` : `${unidad} totales esperados`}</span>
      {notas && <small className="muted">{notas}</small>}
    </div>
  );
}

function Cabecera({ p }) {
  const jugando = p.estado !== "pre";
  const lado = (e) => (
    <div className="juego-equipo">
      <Logo src={e.logo} nombre={e.nombre} size={72} />
      <h2>{e.nombre}</h2>
      <span className="muted">{e.record ?? ""}{e.recordCasa && e === p.local ? ` · casa ${e.recordCasa}` : ""}{e.recordFuera && e === p.visita ? ` · fuera ${e.recordFuera}` : ""}</span>
    </div>
  );
  return (
    <header className="panel juego-hero" style={{ "--c1": p.visita.color ?? "var(--accent)", "--c2": p.local.color ?? "var(--accent)" }}>
      <span className="muted">{p.estado === "in" ? p.detalle : fecha(p.fecha)}{p.estadio ? ` · ${p.estadio}` : ""}{p.tv ? ` · ${p.tv}` : ""}</span>
      <Total p={p} jugando={jugando} />
      <div className="juego-duelo">
        {lado(p.visita)}
        <div className="juego-centro">
          {jugando ? (
            <b className="juego-marcador">{p.visita.marcador} – {p.local.marcador}</b>
          ) : (
            <b className="juego-marcador tenue">{esperado(p, p.esperado.visita)} – {esperado(p, p.esperado.local)}</b>
          )}
          <small className="muted">{jugando ? (p.estado === "in" ? "En vivo" : "Final") : "Marcador esperado"}</small>
        </div>
        {lado(p.local)}
      </div>
      <Duelo izquierda={p.visita.corto} derecha={p.local.corto} prob={p.vivo ? p.vivo.visita : p.ganador.visita} />
      {p.momios && (
        <dl className="juego-lineas">
          <div><dt>Hándicap</dt><dd>{p.momios.spread != null ? `${p.local.abrev} ${signo(p.momios.spread)}` : "—"}</dd></div>
          <div><dt>Total</dt><dd>{p.momios.total ?? "—"}</dd></div>
          <div><dt>Ganador {p.visita.abrev}</dt><dd>{p.momios.visita ? momio(p.momios.visita) : "—"}</dd></div>
          <div><dt>Ganador {p.local.abrev}</dt><dd>{p.momios.local ? momio(p.momios.local) : "—"}</dd></div>
        </dl>
      )}
      <Explica titulo="¿Qué significan estos números?">
        <p>Los números grandes son lo que suman los dos equipos juntos; abajo está lo de cada uno.</p>
        <p>La barra dice quién es más probable que gane: el porcentaje es de cada 100 veces.</p>
        {p.momios?.spread != null && <p>Hándicap {p.local.abrev} {signo(p.momios.spread)}: {explicar(`${p.local.corto} ${signo(p.momios.spread)}`)}</p>}
        {p.momios?.total != null && <p>Total {p.momios.total}: la casa calcula que entre los dos harán más o menos esa cantidad, y se apuesta a si serán más o menos.</p>}
        {p.momios?.local && <p>Ganador {p.local.corto}: si pones $100 y gana, recibes ${Math.round(p.momios.local * 100)}.</p>}
        {p.momios?.visita && <p>Ganador {p.visita.corto}: si pones $100 y gana, recibes ${Math.round(p.momios.visita * 100)}.</p>}
      </Explica>
      {(p.visita.abridor || p.local.abridor) && (
        <p className="muted">
          {p.deporte === "nhl" ? "Porteros probables: " : "Abridores: "}
          {[p.visita, p.local]
            .map((e) => {
              if (!e.abridor) return "por confirmar";
              const datos = [e.abridor.record, e.abridor.era != null ? `ERA ${e.abridor.era}` : ""].filter(Boolean).join(", ");
              return datos ? `${e.abridor.nombre} (${datos})` : e.abridor.nombre;
            })
            .join(" vs ")}
        </p>
      )}
    </header>
  );
}

function Resumen({ p, boleto }) {
  const r = p.resumen;
  const fuentes = [["Casas", p.fuentes.casas], ["Nuestra estadística", p.fuentes.propia], ["Predictor de ESPN", p.fuentes.espn], ["Mercado Kalshi", p.fuentes.kalshi]].filter((x) => x[1] != null);
  return (
    <>
      {p.ahora && <DatosAhora p={p} boleto={boleto} />}
      <div className="juego-columnas">
        <section className="panel">
          <div className="panel-head"><h2>Lo más recomendable</h2><span className={`reco-nivel ${r.nivel}`}>{r.nivel}</span></div>
          <p className={`reco-cuando-mini ${r.cuando.momento}`}>{MOMENTO[r.cuando.momento][0]} {r.cuando.texto}</p>
          {r.destacadas.lista.length ? (
            <ul className="lista-mercados">
              {r.destacadas.lista.map((x) => <FilaMercado key={x.mercado} p={p} x={x} boleto={boleto} detalle={x.razon} />)}
            </ul>
          ) : (
            <p className="muted">Nada con probabilidad suficiente. A veces lo mejor es no apostar.</p>
          )}
        </section>
        <section className="panel">
          <div className="panel-head"><h2>Quién gana según cada fuente</h2><span className="panel-sub">{p.local.corto}</span></div>
          <ul className="fuentes">
            {fuentes.map(([nombre, v]) => (
              <li key={nombre}>
                <span>{nombre}</span>
                <span className="prob-bar"><i style={{ width: `${v * 100}%` }} /></span>
                <b>{pct(v)}</b>
              </li>
            ))}
            <li className="final">
              <span>Final</span>
              <span className="prob-bar"><i style={{ width: `${p.ganador.local * 100}%` }} /></span>
              <b>{pct(p.ganador.local)}</b>
            </li>
          </ul>
          <Puntos fuertes={r.fuertes} alertas={r.alertas} balance={[]} />
          <AnalisisIA {...paraIA(p, p.deporte.toUpperCase())} />
        </section>
      </div>
      {(p.estado !== "post" || localStorage.getItem(`analista-parlays:${p.deporte}:${p.id}`)) && <ParlaysDelPartido p={p} boleto={boleto} />}
      <MejoresProps lista={p.mejoresProps} boleto={boleto} />
    </>
  );
}

function Mercados({ p, boleto }) {
  const grupos = [...new Set(p.mercados.map((m) => m.grupo))];
  return (
    <div className="mercados-grid">
      {grupos.map((g) => (
        <section key={g} className="panel">
          <div className="panel-head"><h2>{g}</h2></div>
          <ul className="lista-mercados">
            {p.mercados.filter((m) => m.grupo === g).map((x) => <FilaMercado key={x.mercado} p={p} x={x} boleto={boleto} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}

const ESTADS = {
  avgPoints: "Puntos", avgRebounds: "Rebotes", avgAssists: "Asistencias", fieldGoalPct: "% de campo",
  threePointFieldGoalPct: "% de triples", freeThrowPct: "% de libres", threePointFieldGoalsMade: "Triples en la temporada",
  avg: "Promedio de bateo", homeRuns: "Jonrones", runs: "Carreras", ERA: "ERA del equipo",
  goals: "Goles", assists: "Asistencias totales", savePct: "% de atajadas",
};

function Equipos({ p }) {
  const [a, b] = [p.visita, p.local];
  const [ta, tb] = [p.estadisticas.visita, p.estadisticas.local];
  const filas = [
    ["Récord", ta && `${ta.g}-${ta.p}`, tb && `${tb.g}-${tb.p}`],
    [`${UNIDAD[p.deporte] ?? "puntos"} a favor`.replace(/^./, (c) => c.toUpperCase()), ta?.pf.toFixed(UNIDAD[p.deporte] ? 2 : 1), tb?.pf.toFixed(UNIDAD[p.deporte] ? 2 : 1)],
    [`${UNIDAD[p.deporte] ?? "puntos"} en contra`.replace(/^./, (c) => c.toUpperCase()), ta?.pc.toFixed(UNIDAD[p.deporte] ? 2 : 1), tb?.pc.toFixed(UNIDAD[p.deporte] ? 2 : 1)],
    ["Racha", ta?.racha, tb?.racha],
    ["Posición en su conferencia", ta?.pos, tb?.pos],
    ...Object.entries(ESTADS).map(([k, nombre]) => [nombre, a.stats[k], b.stats[k]]),
  ].filter(([, x, y]) => x || y);
  return (
    <>
      <section className="panel">
        <div className="panel-head"><h2>Temporada</h2></div>
        <div className="table-wrap">
          <table className="prob-table comparativa">
            <thead><tr><th scope="col">{a.abrev}</th><th scope="col">Estadística</th><th scope="col">{b.abrev}</th></tr></thead>
            <tbody>
              {filas.map(([nombre, x, y]) => (
                <tr key={nombre}><td>{x || "—"}</td><th scope="row">{nombre}</th><td>{y || "—"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="juego-columnas">
        {[a, b].map((e) => (
          <section key={e.id} className="panel">
            <div className="panel-head"><h2>{e.corto}</h2><span className="panel-sub">figuras y últimos 5</span></div>
            <ul className="mejores">
              {e.lideres.map((l) => (
                <li key={l.categoria + l.id}>
                  <Foto src={l.foto} nombre={l.nombre} size={46} />
                  <div className="mejores-texto"><span>{l.nombre}</span><small className="muted">{l.categoria} · {l.valor}</small></div>
                </li>
              ))}
            </ul>
            <ul className="ultimos">
              {(p.ultimos.find((u) => u.equipo === e.id)?.juegos ?? []).map((g) => (
                <li key={g.fecha}>
                  <span className={`res ${g.res === "W" ? "w" : "l"}`}>{g.res === "W" ? "G" : "P"}</span>
                  <Logo src={g.logo} nombre={g.rival} size={22} />
                  <span>{g.casa ? "vs" : "en"} {g.rival}</span>
                  <b>{g.marcador}</b>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

function Bajas({ p }) {
  return (
    <>
      <div className="juego-columnas">
        {[p.visita, p.local].map((e) => {
          const lista = p.lesiones.find((x) => x.equipo === e.id)?.lista ?? [];
          return (
            <section key={e.id} className="panel">
              <div className="panel-head"><h2>Lesionados: {e.corto}</h2></div>
              {!lista.length && <p className="muted">Sin reportes.</p>}
              <ul className="mejores">
                {lista.map((j) => (
                  <li key={j.id}>
                    <Foto src={j.foto} nombre={j.nombre} size={40} />
                    <div className="mejores-texto"><span>{j.nombre}</span><small className="muted">{j.pos} {j.detalle}</small></div>
                    <span className="fuente-chip neutro">{j.estado}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <Noticias lista={p.noticias} />
      {p.videos.length > 0 && (
        <section className="panel">
          <div className="panel-head"><h2>Videos</h2><span className="panel-sub">ESPN</span></div>
          <div className="videos-dep">
            {p.videos.map((v) => (
              <figure key={v.mp4}>
                <video controls preload="none" poster={v.img} src={v.mp4} />
                <figcaption>{v.titulo}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

// La tabla donde están los dos equipos, con ellos resaltados.
function Posiciones({ p }) {
  const { data, error, refrescar } = useRecurso(`/api/${p.deporte}/tablas`);
  if (!data) return error ? <Falla error={error} onReintentar={refrescar} /> : <Cargando />;
  const ids = [p.local.id, p.visita.id];
  const propias = data.filter((c) => c.equipos.some((t) => ids.includes(t.id)));
  return (
    <>
      <LeyendaTabla deporte={p.deporte} />
      <div className="juego-columnas">
        {propias.map((c) => <TablaConferencia key={c.nombre} deporte={p.deporte} c={c} marcar={ids} />)}
      </div>
    </>
  );
}

// Marcador por jugador (en juego o terminado).
function Caja({ p }) {
  const equipos = [p.visita, p.local];
  return (
    <>
      {equipos.map((e) => (
        <section key={e.id} className="panel">
          <div className="panel-head"><h2>{e.nombre}</h2></div>
          {(p.caja.find((t) => t.equipo === e.id)?.grupos ?? []).filter((g) => g.filas.length).map((g) => (
            <div key={g.nombre} className="table-wrap">
              <table className="prob-table caja">
                <thead><tr><th scope="col">{g.nombre || "Jugador"}</th>{g.etiquetas.map((x, i) => <th key={i} scope="col">{x}</th>)}</tr></thead>
                <tbody>
                  {g.filas.map((f) => (
                    <tr key={f.id}><th scope="row">{f.nombre}</th>{f.stats.map((x, i) => <td key={i}>{x}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </section>
      ))}
    </>
  );
}

export default function Juego({ deporte, id, boleto, onVolver }) {
  const { data: p, error, refrescar } = useRecurso(`/api/${deporte}/partido?id=${encodeURIComponent(id)}`, { cada: 60e3 });
  const [pestana, setPestana] = useState("resumen");
  const volver = (
    <button type="button" className="volver link-btn" onClick={onVolver}><Icono nombre="flechaIzq" size={15} /> Volver a los partidos</button>
  );
  if (!p) return <>{volver}{error ? <Falla error={error} onReintentar={refrescar} /> : <Cargando texto="Analizando el partido…" detalle="Se revisa el historial de cada jugador; la primera vez tarda hasta un minuto." />}</>;

  const pestanas = [["resumen", "Resumen"], ["jugadores", "Jugadores"], ["mercados", "Todos los mercados"], ["equipos", "Equipos"], ["posiciones", "Tabla de posiciones"], ["bajas", "Bajas y noticias"], ...(p.caja.length ? [["caja", "Marcador por jugador"]] : [])];
  return (
    <div className="juego">
      {volver}
      <Cabecera p={p} />
      {p.estado === "in" && (
        <p className="en-vivo-aviso muted">
          El marcador y las selecciones se actualizan solos cada minuto. <button type="button" className="link-btn" onClick={refrescar}>Actualizar ahora</button>
        </p>
      )}
      <Pestanas etiqueta="Sección del partido" opciones={pestanas} activa={pestana} onElegir={setPestana} />
      {pestana === "resumen" && <Resumen p={p} boleto={boleto} />}
      {pestana === "jugadores" && <Props p={p} boleto={boleto} />}
      {pestana === "mercados" && <Mercados p={p} boleto={boleto} />}
      {pestana === "equipos" && <Equipos p={p} />}
      {pestana === "posiciones" && <Posiciones p={p} />}
      {pestana === "bajas" && <Bajas p={p} />}
      {pestana === "caja" && <Caja p={p} />}
    </div>
  );
}
