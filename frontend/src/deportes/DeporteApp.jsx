// NBA, Fútbol Americano y Tenis: lista de partidos y sus páginas.
import { useEffect, useRef, useState } from "react";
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
import Juego from "./Juego";
import Tenis, { SUPERFICIE } from "./Tenis";
import { MejoresProps } from "./Props";
import { Lideres, Pasadas, Tablas } from "./Vistas";
import { Cargando, Duelo, Falla, Foto, Logo, Noticias, Pestanas, Vacio, seleccion, useRecurso } from "./comunes";
import AddButton from "../components/AddButton";

const TITULOS = { nba: "NBA", nfl: "Fútbol Americano", tenis: "Tenis" };
const parametro = (k) => new URLSearchParams(window.location.search).get(k);
const signo = (x) => (x > 0 ? `+${x}` : `${x}`);

function Tarjeta({ p, boleto, onAbrir }) {
  const tenis = p.deporte === "tenis";
  const top = p.resumen.destacadas.lista[0];
  const lados = tenis ? [["local", p.local], ["visita", p.visita]] : [["visita", p.visita], ["local", p.local]];
  return (
    <article className="panel match">
      <div className="match-date">
        {tenis && <span className="match-liga">{p.torneo} · {p.ronda}</span>}
        {p.estado === "in" ? <span className="parlay-live-badge vivo">{p.detalle}</span> : fecha(p.fecha)}
      </div>
      {lados.map(([lado, e], i) => (
        <div key={lado} className="tarjeta-equipo">
          {tenis ? <Foto src={e.foto} nombre={e.nombre} size={44} insignia={e.bandera} /> : <Logo src={e.logo} nombre={e.nombre} />}
          <span className="tarjeta-nombre">
            <b>{e.nombre}</b>
            <small className="muted">{tenis ? `${e.ranking ? `#${e.ranking} · ` : ""}${e.ganados}-${e.perdidos}` : e.record}</small>
          </span>
          <span className="tarjeta-num">
            {p.estado === "in" ? (tenis ? p.marcador[i].join(" ") : e.marcador) : tenis ? pct(p.ganador[lado]) : Math.round(p.esperado[lado])}
          </span>
        </div>
      ))}
      <Duelo izquierda={tenis ? lados[0][1].nombre.split(" ").at(-1) : p.visita.abrev} derecha={tenis ? lados[1][1].nombre.split(" ").at(-1) : p.local.abrev} prob={p.vivo ? p.vivo.visita : p.ganador[lados[0][0]]} />
      {!tenis && p.momios && (
        <div className="match-chips">
          {p.momios.spread != null && <span className="fuente-chip neutro">{p.local.abrev} {signo(p.momios.spread)}</span>}
          {p.momios.total != null && <span className="fuente-chip neutro">Total {p.momios.total}</span>}
          {p.momios.local && p.momios.visita && <span className="fuente-chip casas">{momio(p.momios.visita)} / {momio(p.momios.local)}</span>}
        </div>
      )}
      {tenis && <div className="match-chips"><span className="fuente-chip neutro">{SUPERFICIE[p.superficie] ?? p.superficie}</span></div>}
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
        {tenis ? "Ver más: todos los datos del partido" : "Ver más: jugadores, líneas y mercados"} <Icono nombre="flechaDer" size={15} />
      </button>
      {p.bajas > 0 && <span className="ver-mas-nota alert-text">{p.bajas} baja(s) reportada(s)</span>}
    </article>
  );
}

function Lista({ deporte, circuito, onCircuito, boleto, onAbrir }) {
  const tenis = deporte === "tenis";
  const q = tenis ? `?circuito=${circuito}` : "";
  const { data, error, refrescar } = useRecurso(`/api/${deporte}/partidos${q}`, { cada: 5 * 60e3, guardarlo: true });
  const vivos = useRecurso(`/api/${deporte}/envivo${q}`, { cada: 45e3 });
  const props = useRecurso(tenis ? null : `/api/${deporte}/props`);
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

      {!data ? (error ? <Falla error={error} onReintentar={refrescar} /> : <Cargando />) : (
        <>
          <div className="home-grid">
            <section id="partidos">
              {vivos.data?.length > 0 && (
                <>
                  <h2 className="section-title">En vivo</h2>
                  <div className="match-grid">{vivos.data.map((p) => <Tarjeta key={p.id} p={p} boleto={boleto} onAbrir={onAbrir} />)}</div>
                </>
              )}
              <h2 className="section-title">Próximos partidos <span className="panel-sub">{partidos.length}</span></h2>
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
                <Vacio titulo="Todavía no hay partidos definidos">
                  {tenis ? "El cuadro de estos torneos aún no tiene jugadores confirmados. Prueba el otro circuito o vuelve mañana." : "No hay partidos programados en estos días."}
                </Vacio>
              )}
            </section>
            <aside id="recomendado" className="home-aside">
              <Recomendaciones partidos={partidos} boleto={boleto} onAbrir={(p) => onAbrir(p.id)} />
              {!tenis && (props.data ? <MejoresProps titulo="Jugadores: lo mejor de la jornada" lista={props.data} boleto={boleto} onAbrir={onAbrir} /> : !props.error && <Cargando texto="Revisando jugadores…" />)}
            </aside>
          </div>

          <h2 id="parlays" className="section-title">Parlays sugeridos</h2>
          <p className="muted parlays-nota">Ideas de combinación para analizar. Aquí no se apuesta: si te late, ármalo en tu casa de apuestas.</p>
          <div className="parlay-grid">
            <ParlayCard destacado titulo="Más probable" descripcion="La selección más probable de cada partido, una por partido." parlay={conFecha(data.parlays.masProbable)} />
            {!tenis && <ParlayCard titulo="Con valor vs casas" descripcion="Donde la estadística ve más probabilidad que lo que pagan las casas." parlay={conFecha(data.parlays.conValor)} />}
          </div>
          <Noticias lista={noticias.data} />
          <p className="updated">Datos de las {new Date(data.actualizado).toLocaleTimeString("es-MX")}. <button type="button" className="link-btn" onClick={refrescar}>Actualizar</button></p>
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
      <NavBar enBoleto={boleto.piernas.length} base={ruta.juego || ruta.vista ? `/?deporte=${deporte}` : ""} onBoleto={() => setBoletoAbierto(true)} onVista={(vista) => ir({ vista })} />
      <Selector deporte={deporte} onElegir={onDeporte} />

      {ruta.juego ? (
        deporte === "tenis" ? (
          <Tenis key={ruta.juego} circuito={ruta.circuito} id={ruta.juego} boleto={boleto} onVolver={volver} />
        ) : (
          <Juego key={ruta.juego} deporte={deporte} id={ruta.juego} boleto={boleto} onVolver={volver} />
        )
      ) : ruta.vista === "tablas" ? (
        <Tablas deporte={deporte} circuito={ruta.circuito} onCircuito={cambiarCircuito} onVolver={volver} />
      ) : ruta.vista === "jugadores" && deporte !== "tenis" ? (
        <Lideres deporte={deporte} onVolver={volver} />
      ) : ruta.vista === "jugadores" ? (
        <Tablas deporte={deporte} circuito={ruta.circuito} onCircuito={cambiarCircuito} onVolver={volver} />
      ) : ruta.vista === "pasadas" || ruta.vista === "aciertos" ? (
        <Pasadas deporte={deporte} circuito={ruta.circuito} onCircuito={cambiarCircuito} onAbrir={abrir} onVolver={volver} />
      ) : (
        <Lista deporte={deporte} circuito={ruta.circuito} onCircuito={cambiarCircuito} boleto={boleto} onAbrir={abrir} />
      )}

      <BoletoPanel boleto={boleto} abierto={boletoAbierto} setAbierto={setBoletoAbierto} />
      <InstalarApp />
      <Disclaimer />
      <Footer />
    </div>
  );
}
