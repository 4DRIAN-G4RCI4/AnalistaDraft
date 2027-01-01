import Explica from "../components/Explica";
import { LOCALE } from "../i18n/idioma.js";
// Tablas, jugadores y resultados recientes de NBA, NFL y tenis.
import { useState } from "react";
import { fecha, pct } from "../format";
import Icono from "../components/Icono";
import { Cargando, Falla, Foto, Logo, Pestanas, Vacio, useRecurso } from "./comunes";

function Marco({ titulo, subtitulo, onVolver, children }) {
  return (
    <>
      <button type="button" className="volver link-btn" onClick={onVolver}><Icono nombre="flechaIzq" size={15} /> Volver a los partidos</button>
      <header className="home-head">
        <h1>{titulo}</h1>
        {subtitulo && <p className="muted">{subtitulo}</p>}
      </header>
      {children}
    </>
  );
}

function ElegirCircuito({ circuito, onCircuito }) {
  return <Pestanas etiqueta="Circuito" opciones={[["atp", "ATP (varonil)"], ["wta", "WTA (femenil)"]]} activa={circuito} onElegir={onCircuito} />;
}

const UNIDAD_TABLA = { nhl: "goles", mlb: "carreras" };

export function LeyendaTabla({ deporte }) {
  const u = UNIDAD_TABLA[deporte] ?? "puntos";
  return (
    <Explica titulo="¿Cómo se lee esta tabla?">
      <p>Los equipos van del mejor al peor: el número 1 es el líder.</p>
      <p>G son partidos ganados y P perdidos. % es qué parte de sus partidos ha ganado: .750 es 75 de cada 100.</p>
      <p>PF son {u} que hace por partido y PC {u} que le hacen. Entre más alto PF y más bajo PC, mejor.</p>
      <p>Racha: W3 es que ganó sus últimos 3; L2 es que perdió sus últimos 2.</p>
    </Explica>
  );
}

export function TablaConferencia({ deporte, c, marcar = [] }) {
  return (
    <section className="panel">
      <div className="panel-head"><h2>{c.nombre}</h2></div>
      <div className="table-wrap">
        <table className="prob-table tabla-dep">
          <thead><tr><th>#</th><th>Equipo</th><th>G</th><th>P</th>{deporte === "nfl" && <th>E</th>}{deporte === "nhl" && <><th>OT</th><th>PTS</th></>}<th>%</th><th>PF</th><th>PC</th><th>Racha</th></tr></thead>
          <tbody>
            {c.equipos.map((t, i) => (
              <tr key={t.id} className={marcar.includes(t.id) ? "fila-propia" : undefined}>
                <td>{i + 1}</td>
                <th scope="row"><span className="celda-nombre"><Logo src={t.logo} nombre={t.nombre} size={24} />{t.nombre}</span></th>
                <td>{t.g}</td><td>{t.p}</td>{deporte === "nfl" && <td>{t.e}</td>}{deporte === "nhl" && <><td>{t.otl}</td><td>{t.pts}</td></>}
                <td>{t.pct.toFixed(3)}</td><td>{t.pf.toFixed(1)}</td><td>{t.pc.toFixed(1)}</td><td>{t.racha}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function Tablas({ deporte, circuito, onCircuito, onVolver }) {
  const tenis = deporte === "tenis";
  const { data, error, refrescar } = useRecurso(tenis ? `/api/tenis/ranking?circuito=${circuito}` : `/api/${deporte}/tablas`);
  return (
    <Marco titulo={tenis ? "Ranking mundial" : "Tablas de posiciones"} onVolver={onVolver}>
      {tenis && <ElegirCircuito circuito={circuito} onCircuito={onCircuito} />}
      {!data ? (error ? <Falla error={error} onReintentar={refrescar} /> : <Cargando />) : tenis ? (
        <section className="panel">
          <div className="table-wrap">
            <table className="prob-table tabla-dep">
              <thead><tr><th>#</th><th>Jugador</th><th>Puntos</th><th>Cambio</th></tr></thead>
              <tbody>
                {data.map((j) => (
                  <tr key={j.id}>
                    <td>{j.pos}</td>
                    <th scope="row"><span className="celda-nombre"><Foto src={`https://a.espncdn.com/i/headshots/tennis/players/full/${j.id}.png`} nombre={j.nombre} size={34} insignia={j.bandera} />{j.nombre}</span></th>
                    <td>{j.puntos?.toLocaleString(LOCALE)}</td>
                    <td>{j.antes && j.antes !== j.pos ? <><Icono nombre={j.antes > j.pos ? "flechaArriba" : "flechaAbajo"} size={12} titulo={j.antes > j.pos ? "Subió" : "Bajó"} /> {Math.abs(j.antes - j.pos)}</> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <>
        <LeyendaTabla deporte={deporte} />
        <div className="juego-columnas">
          {data.map((c) => <TablaConferencia key={c.nombre} deporte={deporte} c={c} />)}
        </div>
        </>
      )}
    </Marco>
  );
}

export function Lideres({ deporte, onVolver }) {
  const { data, error, refrescar } = useRecurso(`/api/${deporte}/jugadores`);
  const [pestana, setPestana] = useState(0);
  const [orden, setOrden] = useState(null);
  const [buscar, setBuscar] = useState("");
  const [cuantos, setCuantos] = useState(50);
  const t = data?.[pestana];
  const columna = orden ?? Math.max(0, t?.columnas.findIndex((c) => ["PTS", "YDS", "TCK", "HR", "K"].includes(c)) ?? 0);
  const valor = (j) => parseFloat(String(j.valores[columna]).replace(",", "")) || 0;
  const lista = t
    ? t.jugadores.filter((j) => `${j.nombre} ${j.equipo}`.toLowerCase().includes(buscar.trim().toLowerCase())).sort((a, b) => valor(b) - valor(a))
    : [];
  return (
    <Marco titulo="Jugadores" subtitulo="Estadísticas de la temporada. Toca una columna para ordenar." onVolver={onVolver}>
      {!data ? (error ? <Falla error={error} onReintentar={refrescar} /> : <Cargando />) : (
        <>
          {data.length > 1 && <Pestanas etiqueta="Categoría" opciones={data.map((x, i) => [i, x.titulo])} activa={pestana} onElegir={(i) => { setPestana(i); setOrden(null); }} />}
          <div className="props-filtros">
            <input type="search" placeholder="Buscar jugador o equipo (ej. LAL)" aria-label="Buscar jugador o equipo" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
          </div>
          <section className="panel">
            <div className="table-wrap">
              <table className="prob-table tabla-dep">
                <thead>
                  <tr>
                    <th>Jugador</th>
                    {t.columnas.map((c, i) => (
                      <th key={c} aria-sort={i === columna ? "descending" : undefined}>
                        <button type="button" className={`link-plano ${i === columna ? "activo" : ""}`} onClick={() => setOrden(i)}>{c}</button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lista.slice(0, cuantos).map((j) => (
                    <tr key={j.id}>
                      <th scope="row"><span className="celda-nombre"><Foto src={j.foto} nombre={j.nombre} size={34} />{j.nombre}<small className="muted">{j.equipo} {j.pos}</small></span></th>
                      {j.valores.map((v, i) => <td key={i} className={i === columna ? "final" : ""}>{v}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {lista.length > cuantos && <button type="button" className="link-btn" onClick={() => setCuantos((n) => n + 50)}>Ver más ({lista.length - cuantos})</button>}
          </section>
        </>
      )}
    </Marco>
  );
}

export function Pasadas({ deporte, circuito, onCircuito, onAbrir, onVolver }) {
  const tenis = deporte === "tenis";
  const pelea = deporte === "ufc" || deporte === "boxeo";
  const individual = tenis || pelea;
  const { data, error, refrescar } = useRecurso(tenis ? `/api/tenis/pasadas?circuito=${circuito}` : `/api/${deporte}/pasadas`);
  const conPick = data?.partidos.filter((p) => p.acerto != null) ?? [];
  const buenos = conPick.filter((p) => p.acerto).length;
  return (
    <Marco titulo="Resultados recientes" subtitulo={tenis ? "Qué favorito daba la estadística antes de cada partido." : deporte === "boxeo" ? "Ganadores de las últimas peleas." : "Qué favorito daban las casas al cierre."} onVolver={onVolver}>
      {tenis && <ElegirCircuito circuito={circuito} onCircuito={onCircuito} />}
      {!data ? (error ? <Falla error={error} onReintentar={refrescar} /> : <Cargando />) : !data.partidos.length ? (
        <Vacio titulo="Sin resultados recientes">No hay partidos terminados en estos días{deporte === "mlb" ? ": la MLB está fuera de temporada" : ""}.</Vacio>
      ) : (
        <>
          {conPick.length > 0 && <p className="panel aciertos-dep">El favorito ganó <b>{buenos} de {conPick.length}</b> ({pct(buenos / conPick.length)}).</p>}
          <div className="match-grid">
            {data.partidos.map((p) => (
              <article key={p.id} className="panel match match-finalizado">
                <div className="match-date">{individual ? `${p.torneo} · ` : ""}{fecha(p.fecha)}</div>
                {(individual ? ["local", "visita"] : ["visita", "local"]).map((lado, i) => {
                  const e = p[lado];
                  return (
                    <div key={lado} className="resultado-fila">
                      {individual ? <Foto src={e.foto} nombre={e.nombre} size={32} insignia={e.bandera} /> : <Logo src={e.logo} nombre={e.nombre} size={28} />}
                      <span>{e.nombre}{p.favorito === lado && <span className="fuente-chip neutro">favorito</span>}</span>
                      <b>{individual ? p.marcador[i].join(" ") : e.marcador}</b>
                    </div>
                  );
                })}
                {deporte !== "boxeo" && <p className={p.acerto == null ? "muted" : p.acerto ? "acierto" : "fallo"}>
                  {p.acerto == null ? "Sin momio de cierre" : <><Icono nombre={p.acerto ? "check" : "cruz"} size={14} /> {p.acerto ? "Ganó el favorito" : "Sorpresa"}</>}
                  {p.totalRes && ` · total: ${p.totalRes.toLowerCase()} de ${p.cierre.total}`}
                </p>}
                {!individual && <button type="button" className="btn ver-mas" onClick={() => onAbrir(p.id)}>Ver marcador por jugador <Icono nombre="flechaDer" size={15} /></button>}
              </article>
            ))}
          </div>
        </>
      )}
    </Marco>
  );
}
