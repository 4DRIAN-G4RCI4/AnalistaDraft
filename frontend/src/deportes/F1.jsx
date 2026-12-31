// Fórmula 1: próximo Gran Premio, probabilidades por piloto, campeonato y resultados.
import { useState } from "react";
import { fecha, pct } from "../format";
import AddButton from "../components/AddButton";
import Icono from "../components/Icono";
import Puntos from "../components/Puntos";
import { Cargando, Falla, FilaMercado, Foto, Noticias, ParlaysDelPartido, Pestanas, Vacio, seleccion, useRecurso, paraIA } from "./comunes";
import AnalisisIA from "../components/AnalisisIA";

const Volver = ({ onVolver, texto = "Volver a la carrera" }) => (
  <button type="button" className="volver link-btn" onClick={onVolver}><Icono nombre="flechaIzq" size={15} /> {texto}</button>
);

function Carrera({ c, boleto }) {
  const [pestana, setPestana] = useState("pilotos");
  const grupos = [...new Set(c.mercados.map((m) => m.grupo))];
  const pilotos = [...c.pilotos].sort((a, b) => b.gana - a.gana);
  return (
    <>
      <header className="panel juego-hero">
        <span className="muted">{fecha(c.fecha)} · {c.circuito}{c.lugar ? ` · ${c.lugar}` : ""}</span>
        <h2>{c.titulo}</h2>
        {c.favorito && (
          <>
            <Foto src={c.favorito.foto} nombre={c.favorito.nombre} size={96} insignia={c.favorito.bandera} />
            <p><b>{c.favorito.nombre}</b> · favorito con {pct(c.favorito.gana)}</p>
          </>
        )}
      </header>
      <Puntos fuertes={c.resumen.fuertes} alertas={c.resumen.alertas} balance={[]} />
      <AnalisisIA {...paraIA(c, "Fórmula 1")} />
      {c.resultado?.length > 0 && (
        <section className="panel">
          <div className="panel-head"><h2>Resultado</h2></div>
          <ol className="consejos">{c.resultado.slice(0, 10).map((p) => <li key={p.id}>{p.nombre}</li>)}</ol>
        </section>
      )}
      <Pestanas etiqueta="Sección de la carrera" opciones={[["pilotos", "Pilotos"], ["mercados", "Todos los mercados"], ["parlays", "Recomendado y parlays"]]} activa={pestana} onElegir={setPestana} />

      {pestana === "pilotos" && (
        <div className="props-grid">
          {pilotos.map((p) => (
            <article key={p.id} className="panel prop">
              <header className="prop-jugador">
                <Foto src={p.foto} nombre={p.nombre} size={56} insignia={p.bandera} />
                <div>
                  <h3>{p.nombre}</h3>
                  <span className="muted">Últimas: {p.forma.join(" · ")}</span>
                </div>
              </header>
              <ul className="lista-mercados">
                {[["Gana", p.gana, `Gana ${p.nombre}`], ["Podio", p.podio, `${p.nombre} sube al podio`], ["Top 6", p.top6, `${p.nombre} termina en el top 6`], ["Puntos (top 10)", p.top10, `${p.nombre} termina en los puntos`]].map(([nombre, prob, mercado]) => (
                  <li key={nombre} className="fila-mercado">
                    <span className="fila-texto">{nombre}</span>
                    <span className="fila-lado">
                      <span className={`prob-chip ${prob < 0.55 ? "riesgo" : ""}`}>{pct(prob)}</span>
                      <AddButton boleto={boleto} sel={seleccion(c, mercado, prob)} />
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}
      {pestana === "mercados" && (
        <div className="mercados-grid">
          {grupos.map((g) => (
            <section key={g} className="panel">
              <div className="panel-head"><h2>{g}</h2></div>
              <ul className="lista-mercados">
                {c.mercados.filter((m) => m.grupo === g).map((x) => <FilaMercado key={x.mercado} p={c} x={x} boleto={boleto} />)}
              </ul>
            </section>
          ))}
        </div>
      )}
      {pestana === "parlays" && (
        <>
          <section className="panel">
            <div className="panel-head"><h2>Lo más recomendable</h2><span className={`reco-nivel ${c.resumen.nivel}`}>{c.resumen.nivel}</span></div>
            <ul className="lista-mercados">
              {c.resumen.destacadas.lista.map((x) => <FilaMercado key={x.mercado} p={c} x={x} boleto={boleto} detalle={x.razon} />)}
            </ul>
          </section>
          <ParlaysDelPartido p={c} boleto={boleto} />
        </>
      )}
    </>
  );
}

function Detalle({ id, boleto, onVolver }) {
  const { data, error, refrescar } = useRecurso(`/api/f1/partido?id=${encodeURIComponent(id)}`, { cada: 5 * 60e3 });
  return (
    <div className="juego">
      <Volver onVolver={onVolver} texto="Volver al calendario" />
      {data ? <Carrera c={data} boleto={boleto} /> : error ? <Falla error={error} onReintentar={refrescar} /> : <Cargando texto="Simulando la carrera…" />}
    </div>
  );
}

function Inicio({ boleto, onAbrir }) {
  const { data, error, refrescar } = useRecurso("/api/f1/partidos", { cada: 10 * 60e3, guardarlo: true });
  const noticias = useRecurso("/api/f1/noticias");
  return (
    <>
      <header className="home-head">
        <h1>Fórmula 1: <span className="text-gradient">próximo Gran Premio</span></h1>
        <p className="muted">Probabilidades de 20,000 carreras simuladas con las posiciones recientes. No son certezas.</p>
      </header>
      {!data ? (error ? <Falla error={error} onReintentar={refrescar} /> : <Cargando />) : (
        <div className="juego">
          {data.siguiente ? <Carrera c={data.siguiente} boleto={boleto} /> : <Vacio titulo="Sin carreras programadas">El calendario nuevo todavía no está publicado.</Vacio>}
          <div className="juego-columnas">
            {data.campeonato.lista.length > 0 && (
              <section className="panel">
                <div className="panel-head"><h2>Quién será campeón</h2><span className="panel-sub">mercado Kalshi</span></div>
                <ul className="lista-mercados">
                  {data.campeonato.lista.map((x) => (
                    <li key={x.nombre} className="fila-mercado">
                      <span className="fila-texto">{x.nombre}</span>
                      <span className="prob-chip">{pct(x.prob)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className="panel" id="partidos">
              <div className="panel-head"><h2>Calendario</h2><span className="panel-sub">{data.calendario.length} carreras</span></div>
              <ul className="lista-mercados calendario">
                {data.calendario.map((x) => (
                  <li key={x.id}>
                    <span>
                      <button type="button" className="link-plano" onClick={() => onAbrir(x.id)}>{x.nombre}</button>
                      <small className="muted">{fecha(x.fecha)} · {x.circuito}</small>
                    </span>
                    <Icono nombre="flechaDer" size={15} />
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <Noticias lista={noticias.data} />
        </div>
      )}
    </>
  );
}

export default function F1({ id, boleto, onAbrir, onVolver }) {
  return id ? <Detalle id={id} boleto={boleto} onVolver={onVolver} /> : <Inicio boleto={boleto} onAbrir={onAbrir} />;
}

export function CampeonatoF1({ onVolver }) {
  const { data, error, refrescar } = useRecurso("/api/f1/tablas");
  return (
    <>
      <Volver onVolver={onVolver} />
      <header className="home-head"><h1>Campeonato</h1></header>
      {!data ? (error ? <Falla error={error} onReintentar={refrescar} /> : <Cargando />) : (
        <div className="juego-columnas">
          {data.map((t, i) => (
            <section key={t.nombre} className="panel">
              <div className="panel-head"><h2>{i === 0 ? "Pilotos" : "Constructores"}</h2><span className="panel-sub">{t.temporada}</span></div>
              <div className="table-wrap">
                <table className="prob-table tabla-dep">
                  <thead><tr><th>#</th><th>{i === 0 ? "Piloto" : "Equipo"}</th><th>Puntos</th></tr></thead>
                  <tbody>
                    {t.filas.map((f) => (
                      <tr key={f.id}><td>{f.pos}</td><th scope="row">{f.nombre}</th><td>{f.puntos}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

export function PasadasF1({ onVolver }) {
  const { data, error, refrescar } = useRecurso("/api/f1/pasadas");
  const aciertos = data?.carreras.filter((c) => c.acerto).length ?? 0;
  const podios = data?.carreras.filter((c) => c.enPodio).length ?? 0;
  return (
    <>
      <Volver onVolver={onVolver} />
      <header className="home-head">
        <h1>Carreras recientes</h1>
        <p className="muted">A quién daba como favorito el modelo con lo que se sabía antes de cada carrera.</p>
      </header>
      {!data ? (error ? <Falla error={error} onReintentar={refrescar} /> : <Cargando />) : (
        <>
          <p className="panel aciertos-dep">El favorito ganó <b>{aciertos} de {data.carreras.length}</b> y subió al podio en <b>{podios}</b>.</p>
          <div className="match-grid">
            {data.carreras.map((c) => (
              <article key={c.id} className="panel match">
                <div className="match-date">{c.nombre} · {fecha(c.fecha)}</div>
                {c.podio.map((p) => (
                  <div key={p.id} className="resultado-fila">
                    <Foto src={p.foto} nombre={p.nombre} size={32} insignia={p.bandera} />
                    <span>{p.nombre}</span>
                    <b>{p.pos}º</b>
                  </div>
                ))}
                {c.favorito && (
                  <p className={c.acerto ? "acierto" : c.enPodio ? "muted" : "fallo"}>
                    <Icono nombre={c.acerto ? "check" : "cruz"} size={14} /> Favorito: {c.favorito.nombre} ({pct(c.favorito.prob)})
                  </p>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </>
  );
}
