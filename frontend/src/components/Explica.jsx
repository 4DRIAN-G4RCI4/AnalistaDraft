// Explicaciones en palabras simples para quien no conoce de apuestas. No cambian ningún número.
export default function Explica({ titulo = "¿Qué significa?", children }) {
  return (
    <details className="explica">
      <summary>{titulo}</summary>
      <div>{children}</div>
    </details>
  );
}

export function ExplicaParlay({ prob, cuota }) {
  return (
    <Explica titulo="¿Qué es un parlay y qué significan estos números?">
      <p>Un parlay junta varias apuestas en una sola. Solo paga si se cumplen todas: con una que falle, se pierde todo.</p>
      <p>De cada 100 veces, este parlay se cumpliría unas {Math.round(prob * 100)}.</p>
      {cuota > 1 && <p>Si pones $100 y se cumple, recibes ${Math.round(cuota * 100)} (ya con tus $100).</p>}
      <p>Entre más selecciones, más paga y más difícil es que salga.</p>
    </Explica>
  );
}

export function Guia() {
  return (
    <Explica titulo="Guía para principiantes: qué significa cada cosa">
      <dl className="glosario">
        <dt>Probabilidad (%)</dt><dd>Qué tan seguido pasaría. 70% es como 7 de cada 10 veces; las otras 3 falla.</dd>
        <dt>Momio o cuota</dt><dd>Lo que paga la casa. Cuota 2.00: pones $100 y recibes $200 si aciertas. Entre paréntesis va el formato americano.</dd>
        <dt>Cuota justa</dt><dd>Lo que debería pagar según la probabilidad. Las casas suelen pagar un poco menos.</dd>
        <dt>Ganador</dt><dd>Apostar a quién gana el partido.</dd>
        <dt>Hándicap (spread)</dt><dd>Se le da ventaja a un equipo. +8.5 puede perder por 8 y aun así cobras; -8.5 tiene que ganar por 9 o más.</dd>
        <dt>Total (más / menos)</dt><dd>Apostar a cuántos puntos, goles o carreras harán entre los dos.</dd>
        <dt>Parlay</dt><dd>Varias apuestas juntas. Paga más, pero tienen que salir todas.</dd>
        <dt>Apuesta con valor</dt><dd>Cuando una casa paga más de lo que vale según la probabilidad. No garantiza ganar.</dd>
        <dt>Simulador o boleto</dt><dd>Para ver cuánto ganarías. Aquí no se apuesta dinero.</dd>
      </dl>
    </Explica>
  );
}
