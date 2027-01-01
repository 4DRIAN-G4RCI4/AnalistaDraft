import { Guia } from "../components/Explica";
import { LOCALE } from "../i18n/idioma.js";
// NBA, Fútbol Americano y Tenis: lista de partidos y sus páginas.
import { Suspense, useEffect, useRef, useState } from "react";
import NavBar from "../components/NavBar";
import BoletoPanel from "../components/BoletoPanel";
import Disclaimer from "../components/Disclaimer";
import Footer from "../components/Footer";
import InstalarApp from "../components/InstalarApp";
import Recomendaciones from "../components/Recomendaciones";
import ParlayCard from "../components/ParlayCard";
import Icono from "../components/Icono";
import { useBoleto } from "../hooks/useBoleto";
import { fecha, momio, pct } from "../format";
import Selector from "./Selector";
import Tenis, { SUPERFICIE } from "./Tenis";
import Pelea, { Calculadora } from "./Pelea";
import F1, { CampeonatoF1, PasadasF1 } from "./F1";
import { MejoresProps } from "./Props";
import { Lideres, Pasadas, Tablas } from "./Vistas";
import { Cargando, Duelo, Falla, Foto, Logo, Noticias, Pestanas, Vacio, seleccion, useRecurso } from "./comunes";
import AddButton from "../components/AddButton";
import perezoso from "../perezoso";

const Juego = perezoso(() => import("./Juego"));
const Valor = perezoso(() => import("../components/Valor"));
const ValorDestacado = perezoso(() => import("../components/Valor").then((m) => ({ default: m.ValorDestacado })));
const MisApuestas = perezoso(() => import("../components/MisApuestas"));

const TITULOS = { nba: "NBA", nfl: "Fútbol Americano", tenis: "Tenis", nhl: "Hockey NHL", mlb: "Béisbol MLB", ufc: "UFC", boxeo: "Boxeo", f1: "Fórmula 1" };
// deportes de uno contra uno: se muestran fotos y probabilidad en lugar de marcador esperado
const INDIVIDUAL = ["tenis", "ufc", "boxeo"];
const PELEAS = ["ufc", "boxeo"];
const SIN_VISTAS = { ufc: ["tablas", "jugadores"], boxeo: ["tablas", "jugadores"], f1: ["jugadores", "valor"] };
const BAJO = ["nhl", "mlb"]; // marcadores con un decimal
const parametro = (k) => new URLSearchParams(window.location.search).get(k);
const signo = (x) => (x > 0 ? `+${x}` : `${x}`);

function Tarjeta({ p, boleto, onAbrir }) {
  const tenis = p.deporte === "tenis";
  const pelea = PELEAS.includes(p.deporte);
  const individual = INDIVIDUAL.includes(p.deporte);
  const top = p.resumen.destacadas.lista[0];
  const lados = individual ? [["local", p.local], ["visita", p.visita]] : [["visita", p.visita], ["local", p.local]];
  return (
    <article className="panel match">
      <div className="match-date">
        {individual && <span className="match-liga">{p.torneo} · {p.ronda}</span>}
        {p.estado === "in" ? <span className="parlay-live-badge vivo">{p.detalle}</span> : fecha(p.fecha)}
      </div>
      {lados.map(([lado, e], i) => (
        <div key={lado} className="tarjeta-equipo">
          {individual ? <Foto src={e.foto} nombre={e.nombre} size={44} insignia={e.bandera} /> : <Logo src={e.logo} nombre={e.nombre} />}
          <span className="tarjeta-nombre">
            <b>{e.nombre}</b>
            <small className="muted">{tenis ? `${e.ranking ? `#${e.ranking} · ` : ""}${e.ganados}-${e.perdidos}` : e.record}{p.deporte === "mlb" && e.abridor ? ` · abre ${e.abridor.nombre}` : ""}</small>
          </span>
          <span className="tarjeta-num">
            {individual ? (p.estado === "in" && tenis ? p.marcador[i].join(" ") : pct(p.ganador[lado])) : p.estado === "in" ? e.marcador : BAJO.includes(p.deporte) ? p.esperado[lado].toFixed(1) : Math.round(p.esperado[lado])}
          </span>
        </div>
      ))}
      <Duelo izquierda={individual ? lados[0][1].nombre.split(" ").at(-1) : p.visita.abrev} derecha={individual ? lados[1][1].nombre.split(" ").at(-1) : p.local.abrev} prob={p.vivo ? p.vivo.visita : p.ganador[lados[0][0]]} />
      {!individual && p.momios && (
        <div className="match-chips">
          {p.momios.spread != null && <span className="fuente-chip neutro">{p.local.abrev} {signo(p.momios.spread)}</span>}
          {p.momios.total != null && <span className="fuente-chip neutro">Total {p.momios.total}</span>}
          {p.momios.local && p.momios.visita && <span className="fuente-chip casas">{momio(p.momios.visita)} / {momio(p.momios.local)}</span>}
        </div>
      )}
      {tenis && <div className="match-chips"><span className="fuente-chip neutro">{SUPERFICIE[p.superficie] ?? p.superficie}</span></div>}
      {pelea && p.momios && (
        <div className="match-chips"><span className="fuente-chip casas">{p.momios.casa}: {momio(p.momios.local)} / {momio(p.momios.visita)}</span></div>
      )}
      {top && p.estado === "pre" && (
        <div className="tarjeta-pick">
          <span><small className="muted">Lo más probable</small>{top.nombre}</span>
          <span className="fila-lado">
            <span className="prob-chip">{pct(top.prob)}</span>
            <AddButton boleto={boleto} sel={seleccion(p, top.mercado, top.prob, top.cuota)} />
          </span>
        </div>
      )}
      <button type="button" className="btn ver-mas" onClick={() => onAbrir(p.id)}>
        {pelea ? "Ver más: método, asaltos y mercados" : tenis ? "Ver más: todos los datos del partido" : "Ver más: jugadores, líneas y mercados"} <Icono nombre="flechaDer" size={15} />
      </button>
      {p.bajas > 0 && <span className="ver-mas-nota alert-text">{p.bajas} baja(s) reportada(s)</span>}
    </article>
  );
}

function Lista({ deporte, circuito, onCircuito, boleto, onAbrir, onValor }) {
  const tenis = deporte === "tenis";
  const pelea = PELEAS.includes(deporte);
  const conJugadores = !tenis && !pelea;
  const q = tenis ? `?circuito=${circuito}` : "";
  const { data, error, refrescar } = useRecurso(`/api/${deporte}/partidos${q}`, { cada: 5 * 60e3, guardarlo: true });
  const vivos = useRecurso(pelea ? null : `/api/${deporte}/envivo${q}`, { cada: 45e3 });
  const props = useRecurso(conJugadores ? `/api/${deporte}/props` : null);
  const noticias = useRecurso(tenis ? null : `/api/${deporte}/noticias`);
  const partidos = data?.partidos ?? [];
  const [cuantos, setCuantos] = useState(10);
  const conFecha = (pl) => pl && { ...pl, piernas: pl.piernas.map((x) => ({ ...x, fecha: x.fecha ?? partidos.find((p) => p.id === x.partidoId)?.fecha })) };

  return (
    <>
      <header className="home-head">
        <h1>{TITULOS[deporte]}: <span className="text-gradient">apuestas más probables</span></h1>
        <p className="muted">Toca un partido para ver todo su análisis. Probabilidades estimadas con datos públicos, no certezas.</p>
      </header>
      {tenis && <div className="filters"><Pestanas etiqueta="Circuito" opciones={[["atp", "ATP (varonil)"], ["wta", "WTA (femenil)"]]} activa={circuito} onElegir={onCircuito} /></div>}

      {deporte !== "f1" && <ValorDestacado deporte={deporte} circuito={circuito} boleto={boleto} onVer={onValor} />}

      {/* también se espera a "En vivo": si llegara después, empujaría la lista */}
      {!data || (!pelea && !vivos.data && !vivos.error) ? (error ? <Falla error={error} onReintentar={refrescar} /> : <Cargando />) : (
        <>
          <div className="home-grid">
            <section id="partidos">
              {vivos.data?.length > 0 && (
                <>
                  <h2 className="section-title">En vivo</h2>
                  <div className="match-grid">{vivos.data.map((p) => <Tarjeta key={p.id} p={p} boleto={boleto} onAbrir={onAbrir} />)}</div>
                </>
              )}
              <h2 className="section-title">{pelea ? "Próximas peleas" : "Próximos partidos"} <span className="panel-sub">{partidos.length}</span></h2>
              {partidos.length ? (
                <>
                  <div className="match-grid">{partidos.slice(0, cuantos).map((p) => <Tarjeta key={p.id} p={p} boleto={boleto} onAbrir={onAbrir} />)}</div>
                  {partidos.length > cuantos && (
                    <button type="button" className="btn btn-secondary ver-todos" onClick={() => setCuantos((n) => n + 10)}>
                      Ver más partidos ({partidos.length - cuantos})
                    </button>
                  )}
                </>
              ) : (
                <Vacio titulo={deporte === "boxeo" ? "Sin peleas con mercado abierto" : "Todavía no hay partidos definidos"}>
                  {tenis
                    ? "El cuadro de estos torneos aún no tiene jugadores confirmados. Prueba el otro circuito o vuelve mañana."
                    : deporte === "boxeo"
                      ? "Las peleas aparecen cuando abre su mercado, por lo general unos días antes. Mientras, usa la calculadora de abajo."
                      : data.proximo
                        ? `Fuera de temporada o en descanso. Los juegos vuelven el ${new Date(data.proximo).toLocaleDateString(LOCALE, { day: "numeric", month: "long", year: "numeric" })}. Mientras puedes ver tablas y jugadores del último año.`
                        : "No hay partidos programados en estos días."}
                </Vacio>
              )}
              {deporte === "boxeo" && <Calculadora />}
            </section>
            <aside id="recomendado" className="home-aside">
              <Recomendaciones partidos={partidos} boleto={boleto} onAbrir={(p) => onAbrir(p.id)} />
              {conJugadores && (props.data ? <MejoresProps titulo="Jugadores: lo mejor de la jornada" lista={props.data} boleto={boleto} onAbrir={onAbrir} /> : !props.error && <Cargando texto="Revisando jugadores…" />)}
            </aside>
          </div>

          <h2 id="parlays" className="section-title">Parlays sugeridos</h2>
          <p className="muted parlays-nota">Ideas de combinación para analizar. Aquí no se apuesta: si te late, ármalo en tu casa de apuestas.</p>
          <div className="parlay-grid">
            <ParlayCard destacado deporte={TITULOS[deporte]} titulo="Más probable" descripcion="La selección más probable de cada partido, una por partido." parlay={conFecha(data.parlays.masProbable)} />
            {conJugadores && <ParlayCard deporte={TITULOS[deporte]} titulo="Con valor vs casas" descripcion="Donde la estadística ve más probabilidad que lo que pagan las casas." parlay={conFecha(data.parlays.conValor)} />}
          </div>
          <Noticias lista={noticias.data} />
          <p className="updated">Datos de las {new Date(data.actualizado).toLocaleTimeString(LOCALE)}. <button type="button" className="link-btn" onClick={refrescar}>Actualizar</button></p>
        </>
      )}
    </>
  );
}

export default function DeporteApp({ deporte, onDeporte }) {
  const boleto = useBoleto();
  const [boletoAbierto, setBoletoAbierto] = useState(false);
  const leer = () => ({ juego: parametro("juego"), vista: parametro("vista"), circuito: parametro("circuito") === "wta" ? "wta" : "atp" });
  const [ruta, setRuta] = useState(leer);
  const scroll = useRef(0);

  useEffect(() => {
    const alNavegar = () => setRuta(leer());
    window.addEventListener("popstate", alNavegar);
    return () => window.removeEventListener("popstate", alNavegar);
  }, []);
  useEffect(() => {
    window.scrollTo(0, ruta.juego || ruta.vista ? 0 : scroll.current);
  }, [ruta.juego, ruta.vista]);
  useEffect(() => {
    document.title = `AnalistaDraft — ${TITULOS[deporte]}`;
  }, [deporte]);

  function ir(cambios, reemplazar = false) {
    if (!ruta.juego && !ruta.vista) scroll.current = window.scrollY;
    const nueva = { juego: null, vista: null, circuito: ruta.circuito, ...cambios };
    const q = new URLSearchParams({ deporte });
    if (deporte === "tenis") q.set("circuito", nueva.circuito);
    if (nueva.juego) q.set("juego", nueva.juego);
    if (nueva.vista) q.set("vista", nueva.vista);
    window.history[reemplazar ? "replaceState" : "pushState"](null, "", `?${q}`);
    setRuta(nueva);
  }
  const volver = () => ir({});
  const abrir = (juego) => ir({ juego });
  const cambiarCircuito = (circuito) => ir({ ...ruta, circuito }, true);

  return (
    <div className="app">
      <NavBar sinVistas={SIN_VISTAS[deporte]} enBoleto={boleto.piernas.length} base={ruta.juego || ruta.vista ? `/?deporte=${deporte}` : ""} onBoleto={() => setBoletoAbierto(true)} onVista={(vista) => ir({ vista })} onInicio={volver} activa={ruta.vista ?? (ruta.juego ? null : "inicio")} />
      <Selector deporte={deporte} onElegir={onDeporte} />

      <Suspense fallback={<Cargando />}>
      {ruta.juego ? (
        deporte === "f1" ? (
          <F1 key={ruta.juego} id={ruta.juego} boleto={boleto} onAbrir={abrir} onVolver={volver} />
        ) : PELEAS.includes(deporte) ? (
          <Pelea key={ruta.juego} deporte={deporte} id={ruta.juego} boleto={boleto} onVolver={volver} />
        ) : deporte === "tenis" ? (
          <Tenis key={ruta.juego} circuito={ruta.circuito} id={ruta.juego} boleto={boleto} onVolver={volver} />
        ) : (
          <Juego key={ruta.juego} deporte={deporte} id={ruta.juego} boleto={boleto} onVolver={volver} />
        )
      ) : ruta.vista === "misapuestas" ? (
        <MisApuestas onVolver={volver} />
      ) : ruta.vista === "valor" && deporte !== "f1" ? (
        <Valor deporte={deporte} boleto={boleto} onVolver={volver} />
      ) : deporte === "f1" && ruta.vista === "tablas" ? (
        <CampeonatoF1 onVolver={volver} />
      ) : deporte === "f1" && (ruta.vista === "pasadas" || ruta.vista === "aciertos") ? (
        <PasadasF1 onVolver={volver} />
      ) : deporte === "f1" ? (
        <F1 boleto={boleto} onAbrir={abrir} />
      ) : ruta.vista === "tablas" && !PELEAS.includes(deporte) ? (
        <Tablas deporte={deporte} circuito={ruta.circuito} onCircuito={cambiarCircuito} onVolver={volver} />
      ) : ruta.vista === "jugadores" && !INDIVIDUAL.includes(deporte) ? (
        <Lideres deporte={deporte} onVolver={volver} />
      ) : ruta.vista === "jugadores" && deporte === "tenis" ? (
        <Tablas deporte={deporte} circuito={ruta.circuito} onCircuito={cambiarCircuito} onVolver={volver} />
      ) : ruta.vista === "pasadas" || ruta.vista === "aciertos" ? (
        <Pasadas deporte={deporte} circuito={ruta.circuito} onCircuito={cambiarCircuito} onAbrir={abrir} onVolver={volver} />
      ) : (
        <Lista onValor={() => ir({ vista: "valor" })} deporte={deporte} circuito={ruta.circuito} onCircuito={cambiarCircuito} boleto={boleto} onAbrir={abrir} />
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
