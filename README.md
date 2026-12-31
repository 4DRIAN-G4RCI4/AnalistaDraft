# AnalistaDraft

Analista de fútbol gratuito: partidos, tabla, forma, valor de plantilla, noticias y lo que pagan las casas, combinados en un modelo estadístico para encontrar las apuestas más probables de cada partido.

> Probabilidades estimadas con datos públicos. **Ninguna apuesta es 100% segura.** Es información, no asesoría de apuestas.

## Nueve deportes

Arriba se elige **Fútbol**, **NBA**, **Fútbol Americano (NFL)**, **Tenis (ATP y WTA)**, **Béisbol (MLB)**, **Hockey (NHL)**, **Fórmula 1**, **UFC** o **Boxeo**.

- **NBA y NFL:** ganador, hándicap, puntos totales y por equipo, mitades y cuartos, margen de victoria; líneas por jugador "más o menos" y "X o más" (puntos, rebotes, asistencias, triples, combinados, doble-doble; yardas, touchdowns, recepciones, pateo, tacleadas) con foto, promedios y sus últimos 10 partidos contra la línea; bajas, videos, marcador en vivo, tablas y líderes.
- **Tenis:** ganador, 1er set, marcador en sets, total y hándicap de juegos, desempate y aces (ATP), con ranking, forma, superficie y saque. ESPN no publica momios de tenis: se puede capturar el de tu casa y pesa 70%.

- **NHL y MLB:** se calcula cada marcador posible (con tiempo extra o entradas extra): ganador, hándicap, totales, por equipo, 1er periodo / primeras 5 entradas, margen y marcador exacto; líneas por jugador (tiros a gol, puntos, goles, atajadas; hits, bases totales, jonrón, ponches del pitcher y más). En MLB pesa el abridor probable.
- **UFC:** ganador con momio, método de victoria, asaltos y si llega a decisión, con la comparativa de cada peleador.
- **Boxeo:** no hay estadística pública. La probabilidad sale del mercado Kalshi y del momio que captures; incluye calculadora y resultados recientes.
- **Fórmula 1:** 20,000 carreras simuladas: ganador, podio, top 6, puntos y duelos; calendario, campeonato y carreras recientes.

Fuentes de estos deportes: [Kalshi](https://kalshi.com) (boxeo y F1), ESPN (partidos, momios y líneas de DraftKings, predictor, estadísticas), Sleeper (lesiones) y [TennisMyLife](https://stats.tennismylife.org) (saque y aces). El código está en `backend/lib/deportes/` y `frontend/src/deportes/`.

## Qué hace (fútbol)

- **Partidos** de 14 ligas: Liga MX, Premier League, LaLiga, Serie A, Bundesliga, Ligue 1, Champions League, Europa League, Conference League, Eredivisie, Saudi Pro League, MLS, Liga Argentina y Brasileirão (hoy, en vivo o próximos 3, 7 o 14 días).
- **En vivo:** marcador, estadísticas, alineaciones y sugerencias que toman en cuenta el tiempo que queda y las expulsiones.
- **Tablas de posiciones** de todas las ligas.
- **Lo más recomendable** de cada partido entre goles, tiempos, corners, tarjetas, tiros a puerta, tiros y jugadores, con su razón, lo que paga (decimal y americano) y cuándo conviene apostar.
- **Página por partido** con todos los mercados, análisis, últimos 5 partidos de cada equipo y noticias.
- **Parlays sugeridos** (más probable y con valor) y un **simulador de boleto** con ganancia estimada. Aquí no se apuesta.

## Cómo calcula

- Goles esperados con un modelo Poisson (goles a favor y en contra, localía y valor de plantilla) **ajustado a lo que pagan las casas** (70% casas, 30% estadística): cuota baja = las casas lo ven factible.
- Corners, tarjetas y tiros con binomial negativa a partir de los últimos 5 partidos de cada equipo (incluye copas).
- Por tiempos: según en qué tiempo suelen caer los goles de ambos equipos. Jugadores: su parte de los tiros y goles del equipo.

## Fuentes (gratis, sin registro)

| Fuente | Datos | Caché |
|---|---|---|
| ESPN | partidos, tabla, momios DraftKings, noticias, estadísticas, alineaciones | 20 min – 2 h; partidos jugados para siempre |
| [transfermarkt-datasets](https://github.com/dcaribou/transfermarkt-datasets) | valor de plantilla | 24 h |
| [The Odds API](https://the-odds-api.com) (opcional) | cuotas de varias casas | 12 h |
