// Piezas compartidas por las pantallas de NBA, NFL y tenis.
import { Barra } from "../components/ParlayPartidoCard";
import { seguir, comoVa } from "../enVivoDeportes";
import { explicar } from "../explicar";
import { ExplicaParlay } from "../components/Explica";
import AnalisisIA from "../components/AnalisisIA";
import { useCallback, useEffect, useState } from "react";
import { pedir, guardar, leerGuardado } from "../hooks/useAnalisis";
import { momio, pct, chica } from "../format";
import AddButton from "../components/AddButton";
import Icono from "../components/Icono";

const memoria = new Map();

// Pide una ruta de la API. Si responde "pendiente" (el servidor sigue calculando) vuelve a preguntar;
// con `cada` se actualiza sola (marcadores en vivo).
export function useRecurso(url, { cada = 0, guardarlo = false } = {}) {
  const [estado, setEstado] = useState(() => ({ url, data: memoria.get(url) ?? (guardarlo ? leerGuardado(url) : null), error: null }));
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!url) return;
    const ctrl = new AbortController();
    let timer;
    setEstado({ url, data: memoria.get(url) ?? (guardarlo ? leerGuardado(url) : null), error: null });
    const cargar = async (intento = 0) => {
      try {
        const j = await pedir(url, ctrl.signal, () => {});
        if (j?.pendiente) {
          if (intento > 20) throw new Error("El servidor está tardando demasiado. Intenta de nuevo en un momento.");
          timer = setTimeout(() => cargar(intento + 1), 4000);
          return;
        }
        memoria.set(url, j);
        if (guardarlo) guardar(url, j);
        setEstado({ url, data: j, error: null });
        if (cada) timer = setTimeout(cargar, cada);
      } catch (e) {
        if (e.name === "AbortError") return;
        setEstado((s) => ({ ...s, error: e.message }));
        if (cada) timer = setTimeout(cargar, cada);
      }
    };
    cargar();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [url, version, cada, guardarlo]);

  const refrescar = useCallback(() => setVersion((v) => v + 1), []);
  // al cambiar de url no se muestra por un instante lo de la anterior
  return { ...(estado.url === url ? estado : { data: null, error: null }), refrescar };
}

// Lo que se le manda a la IA de un partido, pelea o carrera
export function paraIA(p, deporte) {
  const r = p.resumen ?? {};
  const titulo = p.titulo ?? p.nombre ?? "Evento";
  return {
    titulo,
    deporte,
    selecciones: (r.destacadas?.lista ?? []).slice(0, 6).map((x) => ({ partido: titulo, mercado: x.nombre ?? x.mercado, prob: x.prob, cuota: x.cuota ?? null })),
    datos: [p.fecha ? `Fecha: ${String(p.fecha).slice(0, 10)}` : "", ...(r.fuertes ?? []), ...(r.alertas ?? [])].filter(Boolean),
  };
}

export function Cargando({ texto = "Analizando…", detalle = "La primera vez se descargan las estadísticas; puede tardar hasta un minuto." }) {
  return (
    <>
      <div className="panel state" role="status" aria-busy="true">
        <div className="server-wake-spinner" />
        <span className="state-title">{texto}</span>
        <span className="state-desc">{detalle}</span>
      </div>
      <div className="esqueletos" aria-hidden="true"><i /><i /><i /></div>
    </>
  );
}

export function Vacio({ titulo, children }) {
  return (
    <div className="panel state">
      <span className="state-title">{titulo}</span>
      <span className="state-desc">{children}</span>
    </div>
  );
}

export function Falla({ error, onReintentar }) {
  return (
    <div className="panel state state-error" role="alert">
      <span className="state-icon"><Icono nombre="alerta" size={20} /></span>
      <span className="state-title">No se pudo cargar</span>
      <span className="state-desc">{error}</span>
      {onReintentar && <button type="button" className="btn btn-secondary" onClick={onReintentar}>Reintentar</button>}
    </div>
  );
}

const iniciales = (n = "") => n.split(/\s+/).map((x) => x[0]).filter(Boolean).slice(0, 2).join("");

// Foto del jugador; si ESPN no la tiene, su monograma (y la bandera o el escudo, si se pasa).
export function Foto({ src, nombre, size = 48, insignia }) {
  const [fallo, setFallo] = useState(null);
  return (
    <span className="foto" style={{ width: size, height: size }}>
      {src && fallo !== src ? (
        <img src={chica(src, size, false)} width={size} height={size} alt="" loading="lazy" onError={() => setFallo(src)} />
      ) : (
        <span className="foto-ph" style={{ fontSize: size * 0.34 }} aria-hidden="true">{iniciales(nombre)}</span>
      )}
      {insignia && <img className="foto-insignia" src={chica(insignia, 24)} width="20" height="20" alt="" loading="lazy" />}
    </span>
  );
}

export function Logo({ src, nombre, size = 44 }) {
  return src ? (
    <img className="logo-eq" src={chica(src, size)} alt="" width={size} height={size} loading="lazy" />
  ) : (
    <span className="foto-ph logo-eq" style={{ width: size, height: size }} aria-hidden="true">{iniciales(nombre)}</span>
  );
}

// Barra de probabilidad de dos lados.
export function Duelo({ izquierda, derecha, prob }) {
  return (
    <div className="duelo" role="img" aria-label={`${izquierda} ${pct(prob)}, ${derecha} ${pct(1 - prob)}`}>
      <div className="duelo-textos">
        <span><b>{pct(prob)}</b> {izquierda}</span>
        <span>{derecha} <b>{pct(1 - prob)}</b></span>
      </div>
      <div className="duelo-barra">
        <i style={{ width: `${prob * 100}%` }} />
        <i style={{ width: `${(1 - prob) * 100}%` }} />
      </div>
    </div>
  );
}

export const seleccion = (p, mercado, prob, cuota = null) => ({ partidoId: p.id, partido: p.titulo, fecha: p.fecha, mercado, prob, cuota });

export function Paga({ cuota, prob }) {
  return <span className="reco-paga">{cuota ? `paga ${momio(cuota)}` : `justa ${momio(1 / prob)}`}</span>;
}

// Una fila "selección + probabilidad + pago + agregar".
export function FilaMercado({ p, x, boleto, detalle, simple = Boolean(detalle) }) {
  const va = seguir(x.mercado, p);
  return (
    <li className="fila-mercado">
      <span className="fila-texto">
        <span>{x.mercado}</span>
        {simple && explicar(x.mercado) && <small className="leg-explica">{explicar(x.mercado)}</small>}
        {detalle && <small className="muted">{detalle}</small>}
        {va && (
          <>
            <small className={`va ${va.estado === "si" || (va.estado === "pendiente" && va.vaBien) ? "bien" : "mal"}`}>{va.final ? "" : "● "}{comoVa(va)}</small>
            {va.valor !== undefined && <Barra progreso={va} estado={va.estado} />}
          </>
        )}
      </span>
      <span className="fila-lado">
        <span className={`prob-chip ${x.prob < 0.55 ? "riesgo" : ""}`}>{pct(x.prob)}</span>
        <Paga cuota={x.cuota} prob={x.prob} />
        <AddButton boleto={boleto} sel={seleccion(p, x.mercado, x.prob, x.cuota)} />
      </span>
    </li>
  );
}

// Ya empezado el partido se siguen los parlays de antes del inicio: si no, cambiarían mientras los miras.
function parlaysFijos(p) {
  const clave = `analista-parlays:${p.deporte}:${p.id}`;
  try {
    const guardado = p.estado !== "pre" && JSON.parse(localStorage.getItem(clave));
    if (guardado?.length) return guardado;
    if (p.deporte && p.resumen.parlays.length) localStorage.setItem(clave, JSON.stringify(p.resumen.parlays));
  } catch {
    // sin almacenamiento: se usan los de ahora
  }
  return p.resumen.parlays;
}

function EstadoParlay({ p, piernas }) {
  const vas = piernas.map((x) => seguir(x.mercado, p));
  if (vas.every((v) => !v)) return null;
  if (vas.some((v) => v?.estado === "no")) return <span className="parlay-live-badge caido">Se cayó</span>;
  if (vas.every((v) => v?.estado === "si")) return <span className="parlay-live-badge cobrado">¡Cobrado!</span>;
  return <span className="parlay-live-badge vivo">Sigue vivo</span>;
}

export function ParlaysDelPartido({ p, boleto }) {
  const parlays = parlaysFijos(p);
  return parlays.length ? (
    <div className="parlay-grid">
      {parlays.map((pl) => (
        <section key={pl.nombre} className={`panel parlay ${pl.nombre === "Factible" ? "parlay-destacado" : ""}`}>
          <div className="panel-head">
            <h2>Parlay {pl.nombre}</h2>
            <span className="panel-sub">{pl.piernas.length} selecciones</span>
            <EstadoParlay p={p} piernas={pl.piernas} />
          </div>
          <p className="parlay-desc">{pl.descripcion}</p>
          <ul className="lista-mercados">
            {pl.piernas.map((x) => <FilaMercado key={x.mercado} p={p} x={x} boleto={boleto} simple />)}
          </ul>
          <div className="parlay-total">
            <div>
              <span className="market-overview-label">Probabilidad combinada</span>
              <span className="parlay-prob">{pct(pl.prob)}</span>
            </div>
            <div className="parlay-odds">
              <span>Cuota justa <b>{momio(1 / pl.prob)}</b></span>
              {pl.cuotaCasa && <span>Casa aprox. <b>{momio(pl.cuotaCasa)}</b></span>}
            </div>
          </div>
          <ExplicaParlay prob={pl.prob} cuota={pl.cuotaCasa || 1 / pl.prob} />
          <button type="button" className="btn btn-secondary" onClick={() => boleto.agregar(...pl.piernas.map((x) => seleccion(p, x.mercado, x.prob, x.cuota)))}>
            <Icono nombre="mas" size={14} /> Agregar todo al simulador
          </button>
          <p className="muted nota-chica">Son del mismo partido y están relacionadas: la probabilidad real puede variar y tu casa calcula su propio momio.</p>
          {p.estado === "in" && <p className="alert-text nota-chica">El partido ya empezó: estas probabilidades son de antes del inicio.</p>}
          <AnalisisIA
            etiqueta="Analizar parlay con IA"
            titulo={`Parlay ${pl.nombre}: ${p.titulo ?? p.nombre ?? "Evento"}`}
            deporte={p.deporte ?? ""}
            selecciones={pl.piernas.map((x) => ({ partido: p.titulo ?? p.nombre ?? "Evento", mercado: x.mercado, prob: x.prob, cuota: x.cuota ?? null }))}
            datos={p.estado === "in" ? [`El partido va en vivo: ${p.visita.nombre} ${p.visita.marcador}, ${p.local.nombre} ${p.local.marcador} (${p.detalle}). Las probabilidades son de antes del inicio.`] : []}
          />
        </section>
      ))}
    </div>
  ) : null;
}

export function Pestanas({ opciones, activa, onElegir, etiqueta }) {
  return (
    <div className="news-filter-bar pestanas" role="group" aria-label={etiqueta}>
      {opciones.map(([id, texto]) => (
        <button key={id} type="button" aria-pressed={activa === id} className={`coin-filter-chip ${activa === id ? "active" : ""}`} onClick={() => onElegir(id)}>
          {texto}
        </button>
      ))}
    </div>
  );
}

export function Noticias({ lista }) {
  if (!lista?.length) return null;
  return (
    <section className="panel">
      <div className="panel-head"><h2>Noticias</h2><span className="panel-sub">ESPN (en inglés)</span></div>
      <ul className="noticias-dep">
        {lista.slice(0, 8).map((n) => (
          <li key={n.titulo}>
            {/^https:\/\//.test(n.url || "") ? (
              <a href={n.url} target="_blank" rel="noopener noreferrer">{n.titulo}</a>
            ) : (
              <span>{n.titulo}</span>
            )}
            {n.resumen && <small className="muted">{n.resumen}</small>}
          </li>
        ))}
      </ul>
    </section>
  );
}
