import { Guia } from "./components/Explica";
import { LOCALE } from "./i18n/idioma.js";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import NavBar from "./components/NavBar";
import Disclaimer from "./components/Disclaimer";
import Footer from "./components/Footer";
import ParlayCard from "./components/ParlayCard";
import MatchCard from "./components/MatchCard";
import Recomendaciones from "./components/Recomendaciones";
import EnVivo from "./components/EnVivo";
import Icono from "./components/Icono";
import InstalarApp from "./components/InstalarApp";
import { nombreMercado } from "./mercados";
import BoletoPanel from "./components/BoletoPanel";
import { useBoleto } from "./hooks/useBoleto";
import Selector from "./deportes/Selector";
import { useAnalisis, useLigas } from "./hooks/useAnalisis";
import perezoso from "./perezoso";

const Valor = perezoso(() => import("./components/Valor"));
const ValorDestacado = perezoso(() => import("./components/Valor").then((m) => ({ default: m.ValorDestacado })));
const MisApuestas = perezoso(() => import("./components/MisApuestas"));
const PartidoPage = perezoso(() => import("./components/PartidoPage"));
const Tablas = perezoso(() => import("./components/Tablas"));
const VivoPage = perezoso(() => import("./components/VivoPage"));
const PasadasHoy = perezoso(() => import("./components/PasadasHoy"));
const ResultadoPage = perezoso(() => import("./components/ResultadoPage"));
const Jugadores = perezoso(() => import("./components/Jugadores"));

const DIAS = [3, 7, 14];
const HOY = "hoy"; // todos los partidos de hoy de todas las ligas
const VIVO = "vivo"; // solo los partidos en juego, de todas las ligas


const parametro = (k) => new URLSearchParams(window.location.search).get(k);

// Qué tan viejo es el dato que se está viendo. Solo aparece si ya pasó un rato: quien va a apostar
// necesita saber si el marcador que lee es de ahora o de hace media hora.
function Antiguedad({ desde }) {
  const min = Math.floor((Date.now() - new Date(desde).getTime()) / 60000);
  if (!Number.isFinite(min) || min < 5) return null;
  const texto = min < 60 ? `hace ${min} min` : min < 1440 ? `hace ${Math.floor(min / 60)} h` : "de ayer o antes";
  return <span className={`dato-viejo${min >= 30 ? " dato-rancio" : ""}`}> · datos {texto}</span>;
}

function ligaInicial() {
  if (parametro("liga")) return parametro("liga");
  try {
    return localStorage.getItem("analista-liga") || HOY;
  } catch {
    return HOY;
  }
}

export default function App({ onDeporte }) {
  const ligas = useLigas();
  const [liga, setLiga] = useState(ligaInicial);
  const [dias, setDias] = useState(7);
  // "En vivo" no tiene análisis propio: se piden los de Hoy (ya en caché) para no dejar la página vacía al volver
  const { data, loading, error, despertando, actualizando, refrescar } = useAnalisis(liga === VIVO ? HOY : liga, dias);
  const boleto = useBoleto();
  const [boletoAbierto, setBoletoAbierto] = useState(false);

  // Página de un partido: ?liga=…&partido=… (sirve el botón Atrás y los enlaces directos)
  const [partidoId, setPartidoId] = useState(() => parametro("partido"));
  const [vista, setVista] = useState(() => parametro("vista")); // ?vista=tablas | aciertos
  const [vivoId, setVivoId] = useState(() => parametro("vivo")); // ?liga=…&vivo=… página de un partido en juego
  const [resultadoId, setResultadoId] = useState(() => parametro("resultado")); // ?liga=…&resultado=… partido terminado
  const scrollLista = useRef(0);
  useEffect(() => {
    const alNavegar = () => {
      setPartidoId(parametro("partido"));
      setVista(parametro("vista"));
      setVivoId(parametro("vivo"));
      setResultadoId(parametro("resultado"));
    };
    window.addEventListener("popstate", alNavegar);
    return () => window.removeEventListener("popstate", alNavegar);
  }, []);
  const partido = partidoId && data?.partidos.find((x) => x.id === partidoId);
  useEffect(() => {
    if (partidoId && data && !partido && dias < 14) setDias(14); // enlace a un partido más lejano
  }, [partidoId, data, partido, dias]);
  useEffect(() => {
    window.scrollTo(0, partidoId || vista || vivoId || resultadoId ? 0 : scrollLista.current);
  }, [partidoId, vista, vivoId, resultadoId]);

  function abrirPartido(p) {
    scrollLista.current = window.scrollY;
    // la liga real del partido (no "hoy"): así el enlace sigue sirviendo otro día
    window.history.pushState(null, "", `?liga=${encodeURIComponent(p.liga ?? liga)}&partido=${encodeURIComponent(p.id)}`);
    setPartidoId(p.id);
  }
  function volver() {
    window.history.pushState(null, "", window.location.pathname);
    setPartidoId(null);
    setVista(null);
    setVivoId(null);
    setResultadoId(null);
  }
  function abrirVivo(p) {
    scrollLista.current = window.scrollY;
    window.history.pushState(null, "", `?liga=${encodeURIComponent(p.liga)}&vivo=${encodeURIComponent(p.id)}`);
    setVivoId(p.id);
  }
  // Desde "Pasadas": el partido ya terminó, se abre su página de resultado
  function abrirResultado(p) {
    scrollLista.current = window.scrollY;
    window.history.pushState(null, "", `?liga=${encodeURIComponent(p.liga)}&resultado=${encodeURIComponent(p.id)}`);
    setResultadoId(p.id);
  }
  function abrirVista(v) {
    if (!partidoId && !vista && !vivoId && !resultadoId) scrollLista.current = window.scrollY;
    window.history.pushState(null, "", `?vista=${v}`);
    setPartidoId(null);
    setVivoId(null);
    setResultadoId(null);
    setVista(v);
  }

  // Cada selección del parlay con la fecha del partido y el nombre del equipo en vez de "Local"/"Visita".
  const conDetalle = (parlay) =>
    parlay && {
      ...parlay,
      piernas: parlay.piernas.map((x) => {
        const p = data.partidos.find((y) => y.id === x.partidoId);
        return { ...x, fecha: p?.fecha, mercado: p ? nombreMercado(x.mercado, p) : x.mercado };
      }),
    };
  const parlays = data && { masProbable: conDetalle(data.parlays.masProbable), conValor: conDetalle(data.parlays.conValor) };

  function elegirLiga(id) {
    setLiga(id);
    try {
      localStorage.setItem("analista-liga", id);
    } catch {
      // sin persistencia: solo no recuerda la liga
    }
  }

  const cargando = (
    <>
    <div className="panel state" aria-busy="true" role="status">
      <div className="server-wake-spinner" />
      <span className="state-title">{despertando ? "Despertando el servidor…" : "Analizando partidos…"}</span>
      <span className="state-desc">
        {despertando
          ? "Estaba dormido por falta de visitas; tarda alrededor de un minuto. No cierres la página."
          : "La primera vez descarga plantillas y estadísticas de los últimos partidos (~20 s); después queda guardado."}
      </span>
    </div>
    <div className="esqueletos" aria-hidden="true"><i /><i /><i /></div>
    </>
  );

  return (
    <div className="app">
      <NavBar enBoleto={boleto.piernas.length} base={partidoId || vista || vivoId || resultadoId ? "/" : ""} onBoleto={() => setBoletoAbierto(true)} onVista={abrirVista} onInicio={volver} activa={vista ?? (partidoId || vivoId || resultadoId ? null : "inicio")} />
      <Selector deporte="futbol" onElegir={onDeporte} />

      <Suspense fallback={<div className="esqueletos" aria-hidden="true"><i /><i /><i /></div>}>
      {resultadoId ? (
        <ResultadoPage liga={parametro("liga")} evento={resultadoId} ligas={ligas} onVolver={volver} />
      ) : vivoId ? (
        <VivoPage liga={parametro("liga")} evento={vivoId} ligas={ligas} boleto={boleto} onVolver={volver} />
      ) : vista === "valor" ? (
        <Valor deporte="futbol" ligas={ligas} ligaInicial={liga} boleto={boleto} onVolver={volver} />
      ) : vista === "misapuestas" ? (
        <MisApuestas onVolver={volver} />
      ) : vista === "pasadas" ? (
        <PasadasHoy ligas={ligas} onAbrir={abrirResultado} onVolver={volver} />
      ) : vista === "jugadores" ? (
        <Jugadores ligas={ligas} ligaInicial={liga} onVolver={volver} />
      ) : vista === "tablas" ? (
        <Tablas ligas={ligas} ligaInicial={liga} onVolver={volver} />
      ) : partidoId ? (
        partido ? (
          <PartidoPage p={partido} boleto={boleto} onVolver={volver} />
        ) : error || (data && !loading && dias >= 14) ? (
          <div className="panel state state-error" role="alert">
            <span className="state-title">No se encontró el partido</span>
            <span className="state-desc">{error || "Puede que ya se haya jugado o que no esté en los próximos 14 días."}</span>
            <button type="button" className="btn btn-secondary" onClick={volver}>
              <Icono nombre="flechaIzq" size={15} /> Volver a los partidos
            </button>
          </div>
        ) : (
          cargando
        )
      ) : (
        <>
          <header className="home-head">
            <h1>
              Partidos y <span className="text-gradient">apuestas más probables</span>
            </h1>
            <p className="muted">Toca un partido para ver todo su análisis. Probabilidades estimadas con datos públicos, no certezas.</p>
          </header>

          <div className="filters">
            <div className="news-filter-bar" role="group" aria-label="Liga">
              {Object.entries({ [VIVO]: { nombre: "● En vivo" }, [HOY]: { nombre: "Hoy" }, ...ligas }).map(([id, l]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={liga === id}
                  className={`coin-filter-chip ${liga === id ? "active" : ""}`}
                  onClick={() => elegirLiga(id)}
                >
                  {l.nombre}
                </button>
              ))}
            </div>
          </div>

          {liga !== VIVO && <ValorDestacado deporte="futbol" liga={liga === HOY ? "eng.1" : liga} boleto={boleto} onVer={() => abrirVista("valor")} />}

          {liga === VIVO ? (
            <EnVivo liga={HOY} ligas={ligas} boleto={boleto} soloVivo onAbrir={abrirVivo} />
          ) : (
          <>
          {/* Tablero: filtro de días arriba de los partidos */}
          <div className="tablero-head">
            <div>
              <h2 id="partidos-titulo">{liga === HOY ? "Partidos de hoy" : "Próximos partidos"}</h2>
              <span className="tablero-sub">
                {data ? `${data.liga} · ${data.partidos.length} partidos` : "Cargando…"}
                {actualizando && <span className="actualizando"> · actualizando…</span>}
                {!actualizando && data && <Antiguedad desde={data.actualizado} />}
              </span>
            </div>
            {liga !== HOY && (
            <div className="timeframe-group dias" role="group" aria-label="Rango de días">
              {DIAS.map((d) => (
                <button key={d} type="button" aria-pressed={dias === d} className={`timeframe-btn ${dias === d ? "active" : ""}`} onClick={() => setDias(d)}>
                  Próximos {d} días
                </button>
              ))}
            </div>
            )}
          </div>

          {error ? (
            <div className="panel state state-error" role="alert">
              <span className="state-icon"><Icono nombre="alerta" size={20} /></span>
              <span className="state-title">No se pudo cargar el análisis</span>
              <span className="state-desc">{error}</span>
            </div>
          ) : loading || !data ? (
            cargando
          ) : (
            <>
              {/* Partidos a la izquierda; lo más recomendable en una columna aparte a la derecha */}
              <div className="home-grid">
                <section id="partidos" aria-labelledby="partidos-titulo">
                  <EnVivo liga={liga} ligas={ligas} boleto={boleto} onAbrir={abrirVivo} />
                  {data.partidos.length ? (
                    <div className="match-grid">
                      {data.partidos.map((p) => (
                        <MatchCard key={p.id} p={p} boleto={boleto} onAbrir={abrirPartido} ligaNombre={liga === HOY ? ligas[p.liga]?.nombre : null} />
                      ))}
                    </div>
                  ) : (
                    <div className="panel state">
                      <span className="state-title">{liga === HOY ? "Hoy no hay partidos en estas ligas" : "No hay partidos programados"}</span>
                      <span className="state-desc">{liga === HOY ? "Elige una liga para ver sus próximos partidos." : "Prueba con un rango de días mayor."}</span>
                    </div>
                  )}
                </section>
                <aside id="recomendado" className="home-aside">
                  <Recomendaciones partidos={data.partidos} boleto={boleto} onAbrir={abrirPartido} />
                </aside>
              </div>

              <h2 id="parlays" className="section-title">Parlays sugeridos</h2>
              <p className="muted parlays-nota">Ideas de combinación para analizar. Aquí no se apuesta: si te late, ármalo en tu casa de apuestas.</p>
              <div className="parlay-grid">
                <ParlayCard
                  destacado
                  titulo="Más probable"
                  descripcion="La selección más probable de cada partido, una por partido. Paga poco, falla menos."
                  parlay={parlays.masProbable}
                />
                <ParlayCard
                  titulo="Con valor vs casas"
                  descripcion="Donde la estadística ve más probabilidad que lo que pagan las casas. Más riesgo, mejor pago."
                  parlay={parlays.conValor}
                />
              </div>

              <p className="updated">
                Datos de las {new Date(data.actualizado).toLocaleTimeString(LOCALE)} {actualizando ? "· actualizando…" : "(guardados en caché)"}{" "}
                <button type="button" className="link-btn" onClick={refrescar}>
                  Actualizar
                </button>
              </p>
            </>
          )}
          </>
          )}
        </>
      )}

      </Suspense>

      <BoletoPanel boleto={boleto} abierto={boletoAbierto} setAbierto={setBoletoAbierto} />
      <InstalarApp />
      <Guia />
      <Disclaimer />
      <Footer />
    </div>
  );
}
