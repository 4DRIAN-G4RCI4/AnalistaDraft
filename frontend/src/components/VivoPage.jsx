import { useEffect, useState } from "react";
import { linkSeguro, momio, pct, chica } from "../format";
import { nombreMercado } from "../mercados";
import { evaluar } from "../evaluar";
import { VivoDetalle } from "./EnVivo";
import Ganador from "./Ganador";
import MejorApuesta from "./MejorApuesta";
import ParlayPartidoCard from "./ParlayPartidoCard";
import { armarParlaysPartido } from "../parlaysPartido";
import Icono from "./Icono";
import Videos from "./Videos";

const CADA = 60e3;
const PRINCIPALES = ["Local", "Empate", "Visita", "Local o empate", "Visita o empate", "Hay ganador (sin empate)", "Más de 1.5 goles", "Más de 2.5 goles", "Menos de 2.5 goles", "Menos de 3.5 goles", "Ambos anotan", "No ambos anotan"];
const ESTADO = { si: ["check", "Cumplida"], no: ["cruz", "Fallida"], pendiente: ["reloj", "En juego"] };

// Predicciones del prepartido a revisar: lo recomendado y los mercados principales que tenían 60% o más.
function predicciones(pre) {
  const lista = (pre.resumen.destacadas.lista ?? []).map((x) => ({ mercado: x.mercado, prob: x.prob }));
  const principales = PRINCIPALES.filter((m) => pre.probs[m] >= 0.6).map((m) => ({ mercado: m, prob: pre.probs[m] }));
  const vistos = new Set();
  return [...lista, ...principales].filter((x) => !vistos.has(x.mercado) && vistos.add(x.mercado));
}

function Cumplidas({ pre, vivo }) {
  const filas = predicciones(pre)
    .map((x) => ({ ...x, r: evaluar(x.mercado, vivo) }))
    .filter((x) => x.r);
  const cuenta = (r) => filas.filter((x) => x.r === r).length;
  return (
    <section className="panel cumplidas">
      <div className="panel-head">
        <h2>¿Se cumplió el prepartido?</h2>
        <span className="panel-sub">
          <Icono nombre="check" size={13} /> {cuenta("si")} · <Icono nombre="cruz" size={13} /> {cuenta("no")} · <Icono nombre="reloj" size={13} /> {cuenta("pendiente")}
        </span>
      </div>
      <ul className="cumplidas-lista">
        {filas.map((x) => (
          <li key={x.mercado} className={`res-${x.r}`}>
            <span className="res-icono"><Icono nombre={ESTADO[x.r][0]} size={16} /></span>
            <span className="res-mercado">{nombreMercado(x.mercado, pre)}</span>
            <span className="res-prob">
              {pct(x.prob)} · justa {momio(1 / x.prob)}
            </span>
            <span className="res-estado">{ESTADO[x.r][1]}</span>
          </li>
        ))}
      </ul>
      <p className="tab-nota">Se actualiza con cada refresco. Los tiros por jugador y medio tiempo/final no se pueden revisar con los datos en vivo de ESPN.</p>
    </section>
  );
}

// Las selecciones del boleto del usuario que son de este partido, con cómo van.
function MiBoleto({ vivo, boleto }) {
  const mias = boleto.piernas.filter((x) => (x.partidoId === vivo.id || x.partidoId === `vivo-${vivo.id}`) && x.prob);
  if (!mias.length) return null;
  // el boleto guarda nombres de equipo; para revisarlas se regresan a "Local" y "Visita"
  const generico = (m) => m.replaceAll(vivo.local.nombre, "Local").replaceAll(vivo.visita.nombre, "Visita").replace(/^Gana (Local|Visita)$/, "$1");
  const prob = mias.reduce((a, x) => a * x.prob, 1);
  const parlay = {
    titulo: "Tu boleto en este partido",
    descripcion: "Las selecciones que tienes en el simulador.",
    piernas: mias.map((x) => ({ categoria: "boleto", mercado: generico(x.mercado), nombre: x.mercado, prob: x.prob, cuota: x.cuota ?? 1 / x.prob, cuotaCasa: x.cuota ?? null })),
    prob,
    cuotaJusta: 1 / prob,
    cuotaCasa: null,
  };
  return (
    <div className="parlay-grid">
      <ParlayPartidoCard parlay={parlay} p={vivo} vivo={vivo} destacado />
    </div>
  );
}

// Parlays nuevos, armados en el servidor con el marcador y el minuto de este momento.
function ParlaysAhora({ vivo, pre, boleto }) {
  const { situacion, escenarios, parlays, conEstadisticas } = vivo.enVivo;
  const p = { id: vivo.id, titulo: `${vivo.local.nombre} vs ${vivo.visita.nombre}`, fecha: pre?.fecha, local: vivo.local, visita: vivo.visita };
  return (
    <section className="parlays-partido-container">
      <div className="section-head-simple">
        <h2 className="section-title">Parlays nuevos según cómo va</h2>
        <p className="muted parlays-nota">{situacion}</p>
      </div>
      <ul className="escenarios">
        {escenarios.map((x) => (
          <li key={x.texto} className="panel">
            <b>{pct(x.prob)}</b>
            <span>{x.texto}</span>
          </li>
        ))}
      </ul>
      {parlays.length ? (
        <div className="parlay-grid">
          {parlays.map((x) => (
            <ParlayPartidoCard key={x.tipo} parlay={x} p={p} boleto={boleto} destacado={x.tipo === "factible"} />
          ))}
        </div>
      ) : (
        <p className="tab-nota">Con lo que queda de partido ya no hay un parlay que valga la pena armar.</p>
      )}
      <p className="tab-nota">
        Cambian conforme avanza el partido. Son cálculos del modelo, no momios de la casa: compara antes de apostar.
        Corners, tarjetas y tiros en vivo son una aproximación todavía sin calibrar.
        {!conEstadisticas && " Aún sin los datos previos de los equipos: se usan promedios."}
      </p>
    </section>
  );
}

// Página de un partido en vivo (o recién terminado): marcador, estadísticas, prepartido y qué se cumplió.
export default function VivoPage({ liga, evento, ligas, boleto, onVolver }) {
  const [vivo, setVivo] = useState(null);
  const [error, setError] = useState(null);
  // el prepartido se pide solo: el progreso del parlay armado se ve sin tocar nada
  const [verPre, setVerPre] = useState(false);
  const [pre, setPre] = useState(null);
  const [errorPre, setErrorPre] = useState(false);
  const q = `liga=${encodeURIComponent(liga)}&evento=${encodeURIComponent(evento)}`;

  useEffect(() => {
    let activo = true;
    const cargar = () =>
      fetch(`/api/partido?${q}`)
        .then(async (r) => {
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
          if (activo) setVivo(j);
        })
        .catch((e) => activo && setError(e.message));
    cargar();
    const t = setInterval(cargar, CADA);
    return () => {
      activo = false;
      clearInterval(t);
    };
  }, [q]);

  useEffect(() => {
    let activo = true;
    setPre(null);
    setErrorPre(false);
    fetch(`/api/prepartido?${q}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => activo && setPre(j))
      .catch(() => activo && setErrorPre(true));
    return () => {
      activo = false;
    };
  }, [q]);

  if (error && !vivo) {
    return (
      <div className="panel state state-error" role="alert">
        <span className="state-title">No se pudo cargar el partido</span>
        <span className="state-desc">{error}</span>
        <button type="button" className="btn btn-secondary" onClick={onVolver}>
          <Icono nombre="flechaIzq" size={15} /> Volver
        </button>
      </div>
    );
  }
  if (!vivo) {
    return (
      <div className="panel state" aria-busy="true" role="status">
        <div className="server-wake-spinner" />
        <span className="state-title">Cargando partido…</span>
      </div>
    );
  }

  const terminado = vivo.estado === "post";
  const parlays = pre && (pre.resumen?.parlays ?? armarParlaysPartido(pre));
  const Escudo = ({ e }) => (
    <div className="vivo-hero-equipo">
      {linkSeguro(e.logo) && <img src={chica(e.logo, 64)} alt="" width="64" height="64" />}
      <b>{e.nombre}</b>
    </div>
  );

  return (
    <div className="partido-page">
      <button type="button" className="btn btn-secondary volver" onClick={onVolver}>
        <Icono nombre="flechaIzq" size={15} /> Volver a los partidos
      </button>

      <section className={`panel vivo-hero ${terminado ? "terminado" : ""}`}>
        <span className="match-liga">{ligas[liga]?.nombre}</span>
        <div className="vivo-hero-marcador">
          <Escudo e={vivo.local} />
          <div className="vivo-hero-centro">
            <span className="vivo-hero-goles">
              {vivo.local.goles} - {vivo.visita.goles}
            </span>
            <span className={terminado ? "vivo-hero-fin" : "vivo-minuto"}>
              {terminado ? "Final" : <><span className="vivo-punto" aria-hidden="true" /> {vivo.minuto}</>}
            </span>
          </div>
          <Escudo e={vivo.visita} />
        </div>
        <VivoDetalle p={vivo} boleto={terminado ? null : boleto} />
      </section>

      <MiBoleto vivo={vivo} boleto={boleto} />

      {errorPre ? (
        <p className="error">No se pudo reconstruir el prepartido.</p>
      ) : !pre ? (
        <div className="panel state" role="status">
          <div className="server-wake-spinner" />
          <span className="state-title">Reconstruyendo el análisis de antes del inicio…</span>
        </div>
      ) : (
        parlays &&
        (parlays.factible || parlays.sonador) && (
          <section className="parlays-partido-container">
            <div className="section-head-simple">
              <h2 className="section-title">Progreso del parlay de antes del inicio</h2>
              <p className="muted parlays-nota">Así va cada selección; se actualiza cada minuto.</p>
            </div>
            <div className="parlay-grid">
              {parlays.factible && <ParlayPartidoCard parlay={parlays.factible} p={pre} vivo={vivo} boleto={boleto} destacado />}
              {parlays.sonador && <ParlayPartidoCard parlay={parlays.sonador} p={pre} vivo={vivo} boleto={boleto} />}
            </div>
          </section>
        )
      )}

      {vivo.enVivo && <ParlaysAhora vivo={vivo} pre={pre} boleto={boleto} />}

      {/* ESPN publica los clips durante el partido, no solo al final */}
      <Videos liga={liga} evento={evento} />

      {pre && (
        <button type="button" className="btn ver-pre" onClick={() => setVerPre((v) => !v)} aria-expanded={verPre}>
          {verPre ? "Ocultar análisis prepartido" : "Ver análisis prepartido"}
        </button>
      )}

      {verPre && pre && (
        <>
          <Cumplidas pre={pre} vivo={vivo} />
          <section className="panel partido-hero">
            <div className="panel-head">
              <h2>Análisis prepartido</h2>
              <span className="panel-sub">{pre.ajustadoACasas ? "con los momios de antes del inicio" : "solo estadística (la casa ya no publica los momios previos)"}</span>
            </div>
            <Ganador local={pre.local.nombre} visita={pre.visita.nombre} prob={{ local: pre.probs.Local, empate: pre.probs.Empate, visita: pre.probs.Visita }} />
            <MejorApuesta p={pre} boleto={boleto} completa />
          </section>
        </>
      )}
    </div>
  );
}
