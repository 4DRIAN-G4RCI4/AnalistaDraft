# AnalistaDraft

Analista de fútbol gratuito: partidos, tabla, forma, valor de plantilla, noticias y lo que pagan las casas, combinados en un modelo estadístico para encontrar las apuestas más probables de cada partido.

> Probabilidades estimadas con datos públicos. **Ninguna apuesta es 100% segura.** Es información, no asesoría de apuestas.

## Nueve deportes

Arriba se elige **Fútbol**, **NBA**, **Fútbol Americano (NFL)**, **Tenis (ATP y WTA)**, **Béisbol (MLB)**, **Hockey (NHL)**, **Fórmula 1**, **UFC** o **Boxeo**.

- **NBA y NFL:** ganador, hándicap, puntos totales y por equipo, mitades y cuartos, margen de victoria; líneas por jugador "más o menos" y "X o más" (puntos, rebotes, asistencias, triples, combinados, doble-doble; yardas, touchdowns, recepciones, pateo, tacleadas) con foto, promedios y sus últimos 10 partidos contra la línea; bajas, videos, marcador en vivo, tablas y líderes.
- **Tenis:** ganador, 1er set, marcador en sets, total y hándicap de juegos, desempate y aces (ATP), con ranking, forma, superficie y saque. ESPN no publica momios de tenis: se puede capturar el de tu casa y pesa 95%.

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

- Goles esperados con un modelo Poisson (goles a favor y en contra, localía y valor de plantilla) **ajustado a lo que pagan las casas** (90% casas, 10% estadística): cuota baja = las casas lo ven factible.
- Corners, tarjetas y tiros con binomial negativa a partir de los últimos 5 partidos de cada equipo (incluye copas).
- Por tiempos: según en qué tiempo suelen caer los goles de ambos equipos. Jugadores: su parte de los tiros y goles del equipo.

## Calibración

Los modelos se comparan contra resultados reales (`backend/calibracion/`, se corren con `node calibracion/<archivo>.js`). Error medido como *log loss* en partidos que no se usaron para ajustar (menor es mejor):

| Deporte | Datos | Antes | Después |
|---|---|---|---|
| Fútbol, goles | 5,652 partidos (football-data.co.uk) | 0.598 | 0.595 |
| Fútbol, tiros | mismos | 0.639 | 0.634 |
| NFL | 3,001 partidos (nflverse) | 0.647 | 0.642 |
| NBA | 2,126 partidos, muestra con cierre (ESPN) | 0.662 | 0.659 |
| NHL | 2,030 partidos, muestra con cierre | 0.650 | 0.649 |
| MLB | 4,789 partidos, muestra con cierre | 0.676 | 0.675 |
| Tenis ATP | 11,427 partidos (TennisMyLife) | 0.625 | 0.621 |
| Fórmula 1 | 93 carreras | 0.257 | 0.245 |
| Líneas por jugador NBA | 13,915 líneas reales de DraftKings | 0.692 | 0.686 |
| Líneas por jugador NHL | 7,962 líneas reales | 0.657 | 0.655 |
| Líneas por jugador MLB | 22,402 líneas reales | 0.603 | 0.600 |
| Líneas por jugador NFL | 6,403 líneas reales (sin momio) | 0.697 | 0.691 |
| UFC (ganador)* | 1,800 peleas con momio | 0.594 | 0.593 |

En todos los deportes con momios, la estadística sola predijo peor que las casas; en las líneas por jugador no sumaba nada, así que ahí se muestra pero no mueve la probabilidad.

\* En UFC, el momio solo da 0.599 sobre las 1,800 peleas y el ajuste por edad lo baja en la mitad de prueba de 0.594 a 0.593; la estadística de golpeo no se puede validar (ESPN solo da la actual). Las líneas "X o más" y "anota" tienen su propia corrección. 

### Qué factores se probaron

| Factor | Dónde se probó | Resultado |
|---|---|---|
| Momios por jugador corregidos (anota, tiros) | ~18,000 momios de fútbol | **Entra.** Tiros: el momio insinúa 50% y pasa 27% |
| Quitar la comisión por "potencia" | 17,300 partidos de fútbol | **Entra** en fútbol; en dos resultados no cambia nada |
| Racha en la superficie, actividad, historial directo, parón | 25,589 partidos ATP | **Entra** en ATP (0.6329 → 0.6278) |
| Actividad reciente | 13,553 partidos WTA | **Entra** en WTA; lo demás de ATP no sirve ahí |
| Sesgo de líneas de equipo (NBA y MLB) | líneas reales de ESPN | **Entra** |
| Historial entre equipos, racha, Elo, tiros, descanso | 61,875 partidos de fútbol (football-data, 20 ligas) | No entra: la casa ya lo cobra |
| Historial, racha, descanso | NBA, NHL, MLB, NFL contra la línea de cierre | No entra |
| Lesiones | NFL, reportes de nflverse | No entra |
| Racha, inactividad, experiencia, revancha | 1,800 peleas de UFC | No entra (la edad sí) |

Sin calibrar: boxeo (no hay datos), el partido en vivo y Fórmula 1 contra momios.

## Momios, valor, avisos e historial

- **Valor:** compara el mejor momio entre DraftKings, Bovada, Kalshi y Polymarket (fuentes sin clave) y destaca las apuestas donde paga más de lo que vale según el modelo. No descuenta las comisiones de Kalshi y Polymarket. Las casas mexicanas no publican API.
- **Mis apuestas:** historial con ganancia neta, acierto, rendimiento, gráfica y qué selección pasó o no. Se califica sola con el resultado; boxeo, F1, líneas por jugador y mitades se marcan a mano. Se guarda **solo en el dispositivo** (sin cuentas), con exportar e importar.
- **Avisos:** apuesta ganada, perdida, selección cumplida y valor nuevo. Solo con la app abierta o instalada en segundo plano (no hay servidor de notificaciones).
- **Idioma:** español o inglés, con el botón de la barra. `frontend/src/i18n/en.js` traduce lo que se pinta en pantalla; una frase nueva se agrega ahí.

## Para quien empieza

Cada selección de un parlay o recomendada dice en palabras simples qué tiene que pasar (`frontend/src/explicar.js`); hay una guía de términos al final de la portada, la explicación de los números de cada partido y de las tablas. Cada partido de NBA, NFL, NHL y MLB muestra el total de los dos en grande, la tabla de posiciones de sus equipos y los parlays Factible y Soñador (sin selecciones que se contradigan), con su botón de IA.

## En vivo (NBA, NFL, NHL, MLB)

Cada selección del partido muestra cómo va (barra y estado) y los parlays se quedan como estaban antes del inicio. Con el partido en curso aparece **Datos del partido de ahora** (`backend/lib/deportes/ahora.js`): tiros, defensa, quién anda encendido o apagado (NBA y NFL) y un parlay armado con eso. Las líneas en vivo las calcula el sitio, no son de una casa.

## Análisis con IA

El botón **Analizar con IA** (partidos, peleas, carreras y el boleto) manda los datos de la pantalla y los titulares recientes a modelos gratuitos. **No necesita claves ni cuentas**: usa el acceso anónimo de [Kilo Gateway](https://kilo.ai/docs/gateway/usage-and-billing) (200 peticiones por hora por IP) y de respaldo Pollinations. El modelo corre en el proveedor, así que no gasta memoria del servidor. No cambia ninguna probabilidad.

- **Fusión:** dos modelos opinan a la vez y un tercero junta las respuestas.
- **Relevo:** si un modelo se queda sin cupo se pasa al siguiente; si al servidor no le responde ninguno, el navegador los consulta directo con su propia IP.
- **Límites:** 10 análisis por persona y 1500 en total al día (`IA_LIMITE_VISITANTE`, `IA_LIMITE_DIA`).
- Los proveedores gratuitos pueden guardar lo que se les manda: solo se envían datos del partido, nada del usuario.

## Caché

Memoria y disco siempre; Netlify guarda las respuestas 30–120 s; opcionalmente [Upstash](https://upstash.com) (`UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`) para que sobreviva a los reinicios.

## Fuentes (gratis, sin registro)

| Fuente | Datos | Caché |
|---|---|---|
| ESPN | partidos, tabla, momios DraftKings, noticias, estadísticas, alineaciones | 20 min – 2 h; partidos jugados para siempre |
| [transfermarkt-datasets](https://github.com/dcaribou/transfermarkt-datasets) | valor de plantilla | 24 h |
| [The Odds API](https://the-odds-api.com) (opcional) | cuotas de varias casas | 12 h |
