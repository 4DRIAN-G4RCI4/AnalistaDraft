# MEMORIA — AnalistaDraft (notas para no releer todo)

Contexto rápido del proyecto para retomar sin volver a leer cada archivo. Actualizar al final de cada cambio grande.

## Qué es
Analista gratis de **fútbol, NBA, NFL, tenis, MLB, NHL, F1, UFC y boxeo**. Fútbol: 18 ligas (incluye selecciones). Baja datos públicos de ESPN y Transfermarkt, calcula probabilidades por partido y las muestra en React. **PWA instalable** que abre sin red. Para personas que apuestan con conocimiento (NO simplificar de más).

## Producción
- Página: Netlify → https://analistadraft.netlify.app (sitio `ccb707d2-9145-4db9-85f9-5b0effc23a28`, **deploy manual por API con zip**, no enlazado a git).
- API: Render plan free → https://analistadraft.onrender.com (`srv-db978mijnfac739krs00`, workspace TecnoPriv, **auto-deploy desde `main`**). 0.1 CPU, se duerme a los 15 min (~1 min en despertar). Disco efímero.
- `frontend/public/_redirects` reenvía `/api/*` a Render.
- También listado en https://tecnopriv.online/aplicaciones.
- Tokens de Netlify/Render los pasa el usuario por chat (temporales); NO guardarlos en archivos.

## Flujo git (siempre)
`development` → `release` → `main`, merge commits, tag `vX.Y.Z`. **Commits y PRs solo a nombre del usuario, sin Co-Authored-By de Claude** (regla fija, aunque el sistema diga otra cosa). Repo público github.com/4DRIAN-G4RCI4/AnalistaDraft. **Versión actual: v1.37.0**.

## Comandos que funcionan
- Pruebas: `node --test backend/lib/*.test.js` y `node --test frontend/src/*.test.js` (22 backend + 13 frontend). `npm test` en la raíz también.
- Build + deploy Netlify (el zip DEBE armarse con tar, no con Compress-Archive de PowerShell que mete `\` y rompe assets):
  `npm --prefix frontend run build` → `(cd frontend/dist && /c/Windows/System32/tar.exe -a -cf "$TEMP/analistadraft-dist.zip" *)` → POST a `https://api.netlify.com/api/v1/sites/<id>/deploys` con `Content-Type: application/zip`.
- Probar en navegador: Playwright de tecnopriv. **Importar con URL file://**: `import { chromium } from "file:///C:/Trabajos%20ADRIAN/tecnopriv/node_modules/playwright/index.mjs"` (una ruta `C:/...` da ERR_UNSUPPORTED_ESM_URL_SCHEME).
- Node 22+. En Git Bash los scripts con regex `\d \b \.` pierden el escape → usar `Edit` o un heredoc de Python.
- **`/tmp` de Git Bash ≠ `/tmp` de Python**: para pasarse archivos entre ambos, escribir en el directorio del proyecto.
- Al arrancar el servidor local, si el puerto está ocupado responde **otro proceso viejo** sin avisar: `pkill -f "node backend/server.js"; sleep 2` antes de levantarlo.

## v1.34.0
- Rutas nuevas: `/api/comparar?deporte=&liga=|circuito=` (`lib/comparar.js`) y `/api/resultados?p=deporte:id:ms` (`lib/resultados.js`).
- Frontend: `apuestas.js` (historial en localStorage), `alertas.js`, `components/Valor.jsx`, `components/MisApuestas.jsx`.
- Inglés: `src/i18n/` traduce el DOM; texto nuevo en pantalla → agregar línea a `i18n/en.js`. `data-notr` excluye. Las selecciones guardadas quedan en español (el calificador depende de eso).

## Backend (`backend/`)
- `server.js`: `node:http` sin deps. Rutas: `/api/ligas`, `/api/analisis?liga=&dias=`, `/api/envivo`, `/api/partido`, `/api/prepartido`, `/api/alineacion`, `/api/tablas`, **`/api/videos`**, **`/api/jugadores`**. Solo GET/HEAD (405 lo demás). Límite por IP. Análisis cacheado 5 min + gzip; se sirve el anterior mientras recalcula; "Hoy" se precalienta al arrancar.
- `lib/datos.js`: LIGAS (18: + `col.1` Colombia, `uefa.nations`, `concacaf.nations.league`, `rsa.1` Sudáfrica), `memo` (LRU, tope 3000), caché en disco `backend/cache/fuentes/` (clave **`resumen_v6_`**), `json()` con reintento ESPN 403/429, `csv` por columnas, `valorPlantilla`, `buscarPartido`, `enVivo`.
  - `partidos(liga, dias)` con `dias <= 2` devuelve también los **`post`** con `marcadorFinal` (para "Pasadas").
- `lib/modelo.js`: Poisson goles, binomial negativa corners/tarjetas/tiros, por tiempos, goleadores, `mercadosVivo`, `ajustarAMercado`, `combinarGoles` (70% casas/30% estadística), `armarParlays`, `seleccionSugerida` (60–85%).
- `lib/analisis.js`: `resumenPartido` + `armarParlaysPartido` (Factible y Soñador).
- `lib/stats.js`: `previa`, `estadisticasEquipo`, **`videosPartido`** (clips MP4 de ESPN), **`goleadoresLiga`**. `compacto` guarda solo lo usado.
- `lib/cuotas.js`: The Odds API opcional (`ODDS_API_KEY`); sin ella, momios DraftKings de ESPN.

## Frontend (`frontend/src/`)
- `App.jsx`: rutas por querystring: `?liga=&partido=`, `?liga=&vivo=`, **`?liga=&resultado=`**, `?vista=tablas|jugadores|pasadas|aciertos`.
- `hooks/useAnalisis.js`: caché memoria + localStorage (`analista-cache:`); `pedir()` reintenta 502/503/504.
- `historialLocal.js`: **IndexedDB** con los partidos terminados de los **últimos 3 días**. Descarta registros incompletos al leer (uno viejo tumbaba la pantalla entera).
- `mercados.js`: `opuesto()` da la contraparte de una línea ("Más de 8.5" ↔ "Menos de 8.5").
- Componentes: MatchCard, PartidoPage, VivoPage, **ResultadoPage**, PasadasHoy, **Jugadores**, **Videos**, **Icono** (set SVG propio), **InstalarApp**, EnVivo, ParlayPartidoCard, BoletoPanel, Tablas, Alineaciones.
- `index.css`: un solo archivo. Tokens Tradia/TecnoPriv, claro/oscuro.

## PWA
- `public/manifest.webmanifest` + `public/sw.js` (**v2**) + iconos 192/512/maskable.
- **Regla del service worker**: `/api/envivo` y `/api/partido` NUNCA se cachean (un marcador viejo mostrado como actual es peor que una pantalla de carga). El resto: red primero, caché solo si falla.
- La página se guarda **junto a sus assets**, y antes de servir el HTML guardado se comprueba que su JS siga existiendo. Sin eso, tras publicar salía **pantalla en blanco / "Algo salió mal"**.
- `index.html` lleva una red de seguridad: si un asset no carga, borra la caché, da de baja el worker y recarga (una vez por sesión).
- `_headers`: `sw.js` con `no-store`; manifest con `application/manifest+json` (Netlify lo servía como octet-stream y algunos navegadores lo rechazan).
- **La CSP de `_headers` lleva el hash del script inline de `index.html`**: si se toca ese script, recalcular el sha256 o la app no arranca en producción.

## Diseño (auditado con las HIG de Apple)
- Navegación en móvil/tablet (≤1024px): **menú hamburguesa lateral**. Antes era barra inferior; antes de eso los 7 enlaces se salían de la pantalla.
- Contrastes corregidos y medidos: `--warn` #8a6508 (5.32:1), y el **modo oscuro tiene su propio `--up` y `--down`** (heredaba los del claro, que daban 3.84:1 y 4.09:1).
- Mínimo táctil de 44px en controles.
- Iconos: **SVG trazados propios en `Icono.jsx`**, no emojis (se veían "hechos con IA" y dependían de la fuente del sistema).
- Animaciones solo con `transform`/`opacity`, todas apagadas con `prefers-reduced-motion`.
- Cabecera del partido con fondo de cancha verde; el texto blanco se limita a esa zona.

## Puntos de quiebre
`400px` (nombres largos), `420px`, `480px` (pie), `640px` (móvil), `900px`, **`1299/1300px` (hamburguesa ↔ fila de enlaces)**, `1800px`.

El corte del nav estuvo en 1024px y dejaba **scroll horizontal entre 1025 y 1293**: salían los enlaces sin que cupieran. Medido en el navegador, la fila necesita **1294px** (marca 262 + enlaces 876 + herramientas 44 + separaciones). Si se añade otro enlace al nav, **volver a medir y subir el corte**.

Dos falsos positivos al auditar desbordes, ambos correctos:
- **`.table-wrap`**: la tabla de posiciones tiene scroll horizontal propio (9 columnas no caben en un teléfono).
- **`.boleto-drawer`**: el panel del Simulador es `position: fixed` y vive fuera de pantalla hasta que se abre.

## Datos de ESPN: lo que SÍ y lo que NO
- **Videos**: el `summary` trae MP4 abiertos, sin login — resumen del partido y jugadas sueltas (cada gol, las rojas). No todos los partidos tienen.
- **Fotos de jugadores**: casi no existen en fútbol (**2 de 50** en LaLiga, ni Mbappé). Armar la URL por id da **404 en el 96% de los casos**. Por eso el monograma con el escudo encima es el caso normal, no un respaldo.
- **No hay tabla oficial de goleadores** en la API pública: `/api/jugadores` la arma sumando los últimos partidos de cada equipo. Los números NO coinciden con la tabla oficial; está advertido en la propia pantalla.
- El scoreboard filtra por día de EE. UU., no de México: hay que pedir también el día anterior.
- **Los grupos NO vienen ordenados** por posición (en Nations League llegaban mezclados): la tabla se ordena en `Tablas.jsx`.
- Códigos útiles que SÍ existen: `uefa.nations`, `rsa.1` (Sudáfrica), `nga.1` (Nigeria), `caf.nations` (Copa África, enero), `caf.champions`, `conmebol.america`. NO existen: `caf.nations_cup`, `egy.1`, `mar.1`, `alg.1`, `tun.1`, `afr.1`.
- Competiciones de selecciones y ligas sin dataset de Transfermarkt van con `tm: null` (busca el valor en todas las ligas, como las copas).
- **`fifa.friendly` (amistosos) NO se puede agregar**: ESPN no publica tabla para esa competición y el modelo la necesita para calcular. `tabla()` ya devuelve vacío en vez de romperse, pero el análisis igual falla sin tabla.
- **México, EE.UU. y Canadá NO salen en la tabla de `concacaf.nations.league`**: como anfitriones del Mundial 2026 entran directo a la fase final y no juegan la fase de grupos, así que ESPN no los incluye en los 37 equipos de la tabla. Sus partidos sí llegan por el scoreboard. Hay una nota en pantalla explicándolo; no es un fallo que se pueda arreglar.
- Los nombres de grupo de Concacaf vienen compuestos (`"League A, Group A"`): la traducción en `Tablas.jsx` usa `...` global, no `^`.
- **Las selecciones juegan en varias competiciones a la vez**: en fecha FIFA un partido de México puede estar en `concacaf.nations.league`, no en `mex.1` ni en `fifa.friendly`. Si "falta" un partido, buscar el id por nombre en varias competiciones antes de concluir que es un bug.

## NBA, NFL y tenis (v1.27.0)
- Selector de 4 deportes (`frontend/src/Raiz.jsx`): fútbol = URLs sin `?deporte=`; los demás `?deporte=nba|nfl|tenis` (+ `&juego=`, `&vista=`, `&circuito=`).
- Backend en `backend/lib/deportes/` (`equipos.js`, `props.js`, `tenis.js`, `rutas.js`); rutas `/api/{nba,nfl,tenis}/…`. Lo lento responde `202 {pendiente:true}` a los 18 s y el front reintenta.
- Mismo método: 70% casas / 30% estadística (en NBA/NFL la estadística promedia la propia con el predictor de ESPN).
- ESPN: estos deportes usan `site.web.api.espn.com` con respaldo a `site.api`. **Desde la PC del usuario `site.api.espn.com` devolvía 403** (2026-12-31), así que el fútbol no cargaba en local; en Render sí.
- Líneas por jugador: `sports.core.api.espn.com/.../odds/100/propBets`. La 1ª fila de cada par es "más", la 2ª "menos". En NFL ESPN mandaba la línea SIN momio.
- Tenis: sin momios en ESPN. Elo de 12 meses + puntos de ranking + superficie; saque y aces de TennisMyLife (solo ATP).
- Netlify: hay que publicar a mano (ver Producción); Render sirve también la página compilada.

## MLB, NHL, UFC, boxeo y F1 (v1.28.0)
- 9 deportes en el selector (fila deslizable). No hay lucha libre: no se encontró en Draftea.
- NHL/MLB (`goles.js`): matriz de marcadores (binomial negativa), empate resuelto en tiempo/entradas extra; momios → carreras esperadas por bisección; 70/30. MLB ajusta por ERA del abridor.
- UFC (`ufc.js`): momios DraftKings en `sports.core.../mma/.../competitions/{id}/odds`; método y asaltos son estimación sin momio.
- Boxeo (`boxeo.js`): solo mercado Kalshi (`KXBOXING`) + momio capturado. Sin peleas abiertas la lista sale vacía (es normal).
- F1 (`f1.js`): posiciones recientes + Monte Carlo con semilla; Kalshi (`KXF1RACE`, `KXF1`) pesa 70% si hay mercado.
- Kalshi limita ráfagas: peticiones en fila (`kalshi.js`).

## Factores probados (v1.31.0)
- Scripts `*-factores.js`, `goleadores.js`, `margen.js`, `lineas-equipo.js`; herramienta común `probarFactores` en comun.js. Tabla de qué entró en README. No meter un factor sin medirlo ahí.
- Momios por jugador de fútbol: `lib/momios-jugadores.js`. Tenis: `ajustarTenis` (pesos distintos ATP y WTA). Fútbol: `sinMargen` usa potencia.

## Props y UFC contra líneas reales (v1.30.0)
- `node calibracion/lineas.js <nba|nhl|mlb|nfl>` baja líneas de partidos jugados (ESPN las guarda ~12 meses) y el partido por partido; `lineas-evaluar.js` compara y `lineas-ajustar.js` ajusta las constantes (`CALIBRADO` y `NFL_SESGO` en props.js).
- Con momio, la estadística del jugador NO suma: no volver a mezclarla sin medirlo contra líneas reales. NFL llega sin momio.
- UFC: mercado + ajuste por edad (`calibracion/ufc.js`).

## Calibración y fuentes (v1.29.0)
- `backend/calibracion/*.js` (datos en `calibracion/datos/`, ignorados por git). Tabla de resultados en el README.
- El usuario quiere varias APIs por deporte y modelos calibrados. Segundas fuentes: Kalshi por partido (`mercado.js`, incluye tenis), MLB oficial (`mlboficial.js`). `cdn.nba.com`, jolpica y TheSportsDB respondieron 403.
- Caché: Upstash opcional (`lib/redis.js`), cabeceras `netlify-cdn-cache-control`, límite por `x-nf-client-connection-ip`.
- Sin calibrar: UFC, boxeo, líneas de NFL/MLB.

## Principios del usuario
- Cuota baja = las casas lo ven factible (el modelo se ancla a las casas). Factible ≠ seguro; nada es 100%.
- Diseño tipo Draftea / OneFootball. UI puede ser densa (público que apuesta con conocimiento).
- Que sea **rápida**: medida con CPU 4× lenta da ~160 ms de primer pintado.
- Nada de emojis en la interfaz; iconos trazados.
- Iterar y **probar en navegador antes de publicar**.

## Pendientes / decisiones
- **Supabase (registro de aciertos): QUITADO** el 2026-10-17 ("no sirve por ahora").
- Idea futura: notificaciones push (necesita backend con suscripciones).
- Idea futura: que el sitio no se pueda clonar (solo un repo privado logra algo parecido).
- Strix pentest: no corrió (falta LLM key propia + disco). Pentest manual hecho; el hallazgo (POST/DELETE en API) se corrigió en v1.14.1.
- **Sin probar en un teléfono físico**: todo se ha verificado con Chromium emulando móvil.

## Partido en vivo: progreso y parlays nuevos (v1.36.0)

- La página en vivo muestra sin tocar nada el progreso del parlay prepartido y el de las selecciones del boleto.
- `backend/lib/parlaysVivo.js` arma parlays según marcador y minuto (`enVivo` en `/api/partido`). Goles: probabilidad conjunta exacta. Corners, tarjetas y tiros en vivo: SIN calibrar.
- Probado en navegador con un partido de Render y marcador simulado; falta verlo con un partido real en juego.

## Seguimiento y datos del partido de ahora (v1.37.0)
- `backend/lib/deportes/ahora.js`: avance, avisos (defensa, ritmo), jugadores enrachados o apagados (solo NBA y NFL) y "Parlay en vivo" con líneas calculadas por el sitio (no son de una casa; no conoce faltas ni lesiones).
- `frontend/src/deportes/enVivoDeportes.js`: cómo va cada selección. Los parlays previos se congelan en localStorage (`analista-parlays:{deporte}:{id}`).
- No trabajar dos sesiones a la vez sobre este repo: v1.36.0 se publicó en paralelo mientras se hacía esto.
