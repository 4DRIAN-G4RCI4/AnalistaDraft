const ICONOS = {
  futbol: <><circle cx="12" cy="12" r="9" /><path d="M12 7.5l3.5 2.5-1.3 4.2H9.8L8.5 10z" /></>,
  nba: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3v18M5.6 5.6c3.5 3 3.5 9.8 0 12.8M18.4 5.6c-3.5 3-3.5 9.8 0 12.8" /></>,
  nfl: <><path d="M4 20C2.5 12 12 2.5 20 4c1.5 8-8 17.5-16 16z" /><path d="M9 15l6-6M10.5 11.5l2 2M12.5 9.5l2 2" /></>,
  tenis: <><circle cx="12" cy="12" r="9" /><path d="M5.5 5.8c4 3.2 4 9.2 0 12.4M18.5 5.8c-4 3.2-4 9.2 0 12.4" /></>,
};

export const DEPORTES_UI = [
  ["futbol", "Fútbol", "Fútbol"],
  ["nba", "NBA", "NBA"],
  ["nfl", "Fútbol Americano", "Americano"],
  ["tenis", "Tenis", "Tenis"],
];

// Los 4 segmentos de hasta arriba.
export default function Selector({ deporte, onElegir }) {
  return (
    <nav className="selector-deporte" aria-label="Deporte">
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
