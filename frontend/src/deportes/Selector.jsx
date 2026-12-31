import { useEffect, useRef } from "react";

const ICONOS = {
  futbol: <><circle cx="12" cy="12" r="9" /><path d="M12 7.5l3.5 2.5-1.3 4.2H9.8L8.5 10z" /></>,
  nba: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3v18M5.6 5.6c3.5 3 3.5 9.8 0 12.8M18.4 5.6c-3.5 3-3.5 9.8 0 12.8" /></>,
  nfl: <><path d="M4 20C2.5 12 12 2.5 20 4c1.5 8-8 17.5-16 16z" /><path d="M9 15l6-6M10.5 11.5l2 2M12.5 9.5l2 2" /></>,
  tenis: <><circle cx="12" cy="12" r="9" /><path d="M5.5 5.8c4 3.2 4 9.2 0 12.4M18.5 5.8c-4 3.2-4 9.2 0 12.4" /></>,
  nhl: <><ellipse cx="12" cy="15" rx="8" ry="3" /><path d="M4 15v-4c0-1.7 3.6-3 8-3s8 1.3 8 3v4" /></>,
  mlb: <><circle cx="12" cy="12" r="9" /><path d="M6.5 5c2.5 2.5 2.5 11.5 0 14M17.5 5c-2.5 2.5-2.5 11.5 0 14" /><path d="M7 9l2 .5M7 15l2-.5M17 9l-2 .5M17 15l-2-.5" /></>,
  ufc: <><path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z" /><path d="M8.5 12h7" /></>,
  boxeo: <><path d="M6 14V8a4 4 0 014-4h4a4 4 0 014 4v5a3 3 0 01-3 3H8z" /><path d="M8 16v4h7v-4M6 10h5v3" /></>,
  f1: <><path d="M5 21V4" /><path d="M5 4h14l-3 4.5 3 4.5H5" /></>,
};

export const DEPORTES_UI = [
  ["futbol", "Fútbol", "Fútbol"],
  ["nba", "NBA", "NBA"],
  ["nfl", "Fútbol Americano", "Americano"],
  ["tenis", "Tenis", "Tenis"],
  ["mlb", "Béisbol", "Béisbol"],
  ["nhl", "Hockey", "Hockey"],
  ["f1", "Fórmula 1", "F1"],
  ["ufc", "UFC", "UFC"],
  ["boxeo", "Boxeo", "Boxeo"],
];

// Los segmentos de hasta arriba: en pantallas chicas la fila se desliza.
export default function Selector({ deporte, onElegir }) {
  const fila = useRef(null);
  useEffect(() => {
    // el deporte elegido queda a la vista (sin mover la página)
    const nav = fila.current, activo = nav?.querySelector(".activo");
    if (activo) nav.scrollLeft = activo.offsetLeft - (nav.clientWidth - activo.clientWidth) / 2;
  }, [deporte]);
  return (
    <nav ref={fila} className="selector-deporte" aria-label="Deporte">
      {DEPORTES_UI.map(([id, largo, corto]) => (
        <button key={id} type="button" className={deporte === id ? "activo" : ""} aria-current={deporte === id ? "page" : undefined} onClick={() => onElegir(id)} aria-label={largo}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONOS[id]}</svg>
          <span className="sel-largo">{largo}</span>
          <span className="sel-corto">{corto}</span>
        </button>
      ))}
    </nav>
  );
}
