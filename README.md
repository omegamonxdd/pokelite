# Pokeisaac

Roguelite 2D estilo *The Binding of Isaac* adaptado al universo Pokémon, para navegador.

> **Nota de balance:** los valores numéricos de personajes jugables, objetos, enemigos y jefes son provisionales: se definirán y ajustarán en futuras pasadas de balance. Esta documentación describe sistemas y archivos de datos, sin fijar cifras concretas.

**Stack:** Phaser 4.2.1 · TypeScript 5.7.2 · Vite 6.4.6 · Vitest 5.1.2 · @types/node 24 (solo build/editor)

## Comandos

```powershell
npm install
npm run dev        # servidor local
npm test           # tests unitarios (sin red)
npm run typecheck  # comprobación estricta de tipos
npm run build      # genera dist/
npm run preview    # sirve dist/
```

> `npm test` pasa sin red: **305/305** tests en 40 archivos. `npm run typecheck`
> y `npm run build` también pasan; el build mantiene el aviso histórico del chunk
> grande de Phaser (>500 kB). Las cifras concretas siguen siendo provisionales
> (ver la nota de balance de arriba y [`docs/BALANCE_JEFES.md`](docs/BALANCE_JEFES.md)).

## Flujo del menú (boceto)

```text
BootScene
  → TitleScene            "Presiona cualquier botón para iniciar"
  → SaveSlotsScene        ARCHIVO 1 / ARCHIVO 2 / ARCHIVO 3
  → MainMenuScene         NUEVA RUN · CONTINUAR · DESAFIOS · MODS · ESTADISTICAS · OPCIONES
  → CharacterSelectScene  WHO AM I: personajes, stats, racha, TAB seed, dificultad
  → GameScene             Cueva Pradera: pisos 1 y 2 → VictoryScene
```

- **Inicio:** logo grande, prompt parpadeante; reacciona a cualquier tecla, clic o toque.
- **Archivos:** tres ranuras independientes con estado `VACÍO` o `<%> DESBLOQUEOS`. El porcentaje es de la cuenta y se calcula con `UnlockProgressService` sobre logros, objetos y personajes desbloqueados; los objetos base (`HP UP`, `PROTEINA`, `CARBOHIDRATOS` y `PP UP`) siempre se pueden obtener pero quedan excluidos del cálculo, por lo que el progreso empieza al 0%.
- **Menú del archivo:** seis opciones (`MODS` se añade para igualar la referencia). Todo el menú va sobre una **nota de papel con chinchetas**; a los lados hay una tarjeta de `ULTIMA RUN` (racha, tiempo y piso guardados) y una nota de `RETO DIARIO` (`R`). `CONTINUAR` queda **bloqueado** mientras la ranura no tenga una run pendiente; las opciones sin implementar muestran `PROXIMAMENTE`. Los menús no llevan texto de ayuda inferior ni el contador de puntos.
- **Selector de personaje:** estilo `WHO AM I?` de Repentance sobre una **hoja de papel** con chinchetas rojas (la caja PC Pokémon se conserva como identidad temática en el fondo/carrusel). Carrusel con retratos anterior/seleccionado/siguiente y todos los personajes visibles arriba; debajo, nombre, corazones iniciales y **cuatro stats** (VEL, CADENCIA, DANO, RANGO) además de los consumibles. Esquinas: marcas, dificultad (`GREED`/`GREEDIER` se anuncia como `PROXIMAMENTE`), racha y seed. El único jugable es **Pichu**; los retratos salen de **PMD Collab** (`assets/sprites/personajes/<slug>/`, copia manual) y muestran la animación `Idle` (fila mirando al frente); si falta la carpeta o el `Idle-Anim.png`, se dibuja un retrato de reserva sin peticiones de red. `←/→` no cambia de personaje (catálogo en `content/characters`), `↑/↓` cambia entre Normal y Difícil, `TAB` abre el campo de seed (hasta 6 dígitos; `AUTO` si se deja vacío) y `ENTER` confirma. Los textos de ayuda bajo la hoja se han eliminado. Muestra stats del personaje en pips y la racha de victorias (`WinStreakService`); la victoria la incrementa y la muerte la reinicia. `REINTENTAR` sigue estrenando seed; la seed escrita aquí se usa solo en esta run nueva.
- **ESC** vuelve al paso anterior. Ratón/táctil también funciona en todas las listas y en la tarjeta.

## Pisos 1 y 2 (Cueva Pradera)

Basado en las *Grassland Caves* del Gran Subterráneo de **Pokémon Diamante Brillante**: cuevas pequeñas y boscosas con rocas sueltas, troncos y hierba. El boceto usa una paleta verde tierra, dos temas distintos (entrada y sotobosque) y generación determinista por seed.

- **Esqueleto de salas:** grafo expandido desde el centro exacto con BFS y randomness por seed. Número de salas `3.33 × piso + 5 o 6` (tope 20), `+2 o 3` en Difícil; un 2% de los pisos son XL (`×1,5`, tope 35). Mínimo de 5 callejones sin salida en el piso 1 y 6 desde el 2. Se descartan vecinas ocupadas, con más de un vecino conectado o por 50% aleatorio; las salas grandes pueden ocupar `2×2`, `2×1`, `1×2` o `L` si hay hueco.
- Cada sala base mide **14×14 bloques** sobre una cuadrícula lógica de 13×13 celdas. El Jefe ocupa el callejón más lejano; el Tesoro es un callejón 1×1 cerca del inicio (gratis en el piso 1, con llave en el 2); Tienda y (en pisos largos) Sacrificio y Arcade ocupan los siguientes; la Súper Sala Secreta busca la proximidad al Jefe y la Sala Secreta prefiere huecos con 3-4 vecinos y muros sin rocas. Las plantillas se eligen solo si permiten las direcciones que exige el grafo, y las ranuras sin vecino se sellan como muro liso.
- Salas unidas por pasillos, con hierba alta en parches y rocas de **Golpe Roca** como tiles sólidos (aún no se rompen).
- El jugador se mueve con WASD/flechas y colisiona con paredes y rocas; no hay teletransporte entre pisos: se baja por la escalera que aparece tras el jefe (`Shift+1`/`Shift+2` solo en DEV). El HUD muestra dificultad, salas, callejones y si el piso es XL.
- La hierba sigue siendo decorativa; las rocas de Golpe Roca no se rompen.
- Las salas pueden contener enemigos o trampas. Al entrar con `lockDoors`, las puertas se cierran si hay enemigos o jefes vivos, y se abren al despejar la sala o usar una bomba; las trampas no cierran puertas y las recompensas ocultas exigen bomba.
- El combate incluye disparo en cruz con las flechas, enemigos con HP/IA simple, contacto que quita vida, botín al limpiar y cargas para el activo. El objeto activo (`ESPACIO`) y las cartas (`Q`) ya están implementados como lógica pura.
- **Escalera y recompensa tras el jefe:** al despejar la sala de jefe aparecen la escalera en `(7,2)` —dos casillas arriba del centro `(7,4)`— y un pedestal en `(7,6)` —segunda casilla arriba de la puerta inferior `(7,8)`—. Pisar la escalera baja al piso 2 o abre `VictoryScene` con `HAS GANADO`. No hay teletransporte en la partida normal; `Shift+1`/`Shift+2` siguen siendo solo debug. Ambos se derivan de la plantilla y del estado despejado, así que reaparecen al reanudar. La sala de jefe **no** genera botín genérico: entrega cargas, abre puertas y ofrece solo el pedestal.

### Jefes (pool `1-2`)

- `content/bosses/pools.json` es la fuente de verdad: pareja `1-2` con `wishiwashi` y `pidgeot` (peso 1 cada uno). Hay **un jefe por piso** y, dentro de la pareja, el jefe ya visto en el piso anterior queda excluido del siguiente. `usedBossIds` se persiste en la run, así que guardar/cargar conserva la exclusión. La elección es determinista según `(seed, piso, sala)`.
- **Wishiwashi:** 40 HP, 0,9 celdas/s, radio 0,4 y 2 daños. Con `hp/maxHp >= 0,75` usa la forma `solo` (PMD `jefes/wishiwashi`); por debajo pasa a `school` (PMD `jefes/wishiwashi-school`) con velocidad ×1,1 (0,99 celdas/s). La fase se recalcula desde el HP en cada frame, sin estado persistido, y la barra del HUD muestra `Wishiwashi · CARDUMEN`. No añade ataques ni invocaciones.
- **Pidgeot:** 30 HP, 1,25 celdas/s, radio 0,38 y 2 daños; PMD `jefes/pidgeot`. Es más rápido y frágil, sin fases. Si falta la carpeta PMD se mantiene el círculo de color.
- El pedestal ofrece `PAÑUELO ELECCIÓN` (+0,3 de velocidad) o `CINTA ELECCIÓN` (+1 de daño, +0,1 de cadencia, −0,3 de velocidad), ambos objetos base del pool `boss`; excluye los que ya están en `run.items`. Se guarda en `run.pedestals` y se recoge una sola vez.
- **Marcas:** ningún jefe de esta entrega concede marca de personaje ni `achievement.first_boss`. `RunMarks` conserva los ids actuales como placeholders; las marcas se reservan para futuros jefes de historia.
- Los valores son provisionales; la justificación corta está en [`docs/BALANCE_JEFES.md`](docs/BALANCE_JEFES.md).

### Controles del piso

| Acción | Tecla |
| --- | --- |
| Mover | WASD |
| Disparar | Flechas (en cruz) |
| Usar activo | ESPACIO |
| Usar bomba | `E` |
| Usar carta | `Q` |
| Cambiar de piso | escalera tras el jefe (`Shift+1`/`Shift+2` solo en DEV) |
| Pausar | ESC |

### Controles

| Acción | Tecla |
| --- | --- |
| Iniciar | cualquier tecla / clic / toque |
| Navegar | ↑ / ↓ |
| Confirmar | ENTER o ESPACIO |
| Volver | ESC |

## Consistencia visual

Todas las pantallas comparten los mismos componentes de `src/game/ui/theme.ts`:

- habitación de cueva de pradera (Brilliant Diamond): suelo con variación y matas de hierba deterministas por seed, paredes en capas, grietas y velas parpadeantes;
- cuatro roles de tipografía con fuentes libres (`PixelLabel` / `drawPixelText`, sin fuentes del sistema): menús y textos generales en IsaacSans, logo/títulos/avisos en Upheaval, contadores en PF Tempesta Seven y Found HUD en PF Tempesta Seven reducida. No se usan Team Meat Font ni Luamini (copyright); detalle y créditos en `docs/TYPOGRAPHY.md`;
- las listas, la pausa y la selección usan **notas de papel con borde rasgado y chinchetas** (`src/game/ui/paper.ts`), como las capturas de referencia; el mapa ampliado (Tab) oscurece casi por completo la sala pero la partida sigue activa; los avisos temporales se desvanecen a los 2,4 s;
- cursor alma-Pokéball, barra inferior de controles y encabezado integrado en el panel;
- geometría centralizada: los paneles se calculan desde `GAME_WIDTH`, el texto va centrado y el cursor se pega a la opción seleccionada; el canvas usa solo el centrado de Phaser (sin flex CSS duplicado).

El boceto fue revisado con un modelo con visión (`nemotron-3.5-super-vl`); a partir de su crítica se subió el contraste de las opciones inactivas, se dio más aire a la lista y se unificaron los componentes. La mascota decorativa (Pikachu) fue eliminada a petición del usuario. Una segunda revisión visual contra `C:\Users\omegamon\Desktop\Referencias hud` añadió el reloj, cartel de piso, banda de anuncio de objetos, marco del minimapa, Found HUD coloreado y el estilo de notas de papel; el detalle está en `docs/HUD_COMPARISON.md`.

## Plantillas de sala (Fase 0)

`src/core/rooms/types.ts` define `RoomTemplate`: ID único, tipo, bioma/piso, peso, forma, tamaño en celdas, máscara de puertas por borde y entidades `{tipo, variante, x, y}` (fijas o marcadores aleatorios, con `noBlockDoors` opcional). Cada `DoorSlot` es una ranura siempre presente con `allowed`, `forceOpen` y el derivado `autoBlocked`. `validateRoomTemplate` / `validateRoomLibrary` comprueban el contrato y usan Flood Fill para garantizar que todas las puertas **efectivamente activas** sean alcanzables sin atravesar rocas ni huecos.

Las plantillas de ejemplo viven en `content/rooms/` (`normal`, `boss`, `trampa` y `2x2`). `RoomLibrary` las carga con `import.meta.glob`, las valida al construirse y permite consultar por tipo, bioma, piso, forma o dirección de puerta; `pick(filtros, rng)` elige por `weight` de forma determinista.

`RoomInstance` es la sala ya instanciada: cada sala del esqueleto BFS recibe una plantilla acorde a su tipo/piso/forma (con fallback si no existe una exacta) y sus entidades se traducen a tiles del piso. Los marcadores aleatorios resuelven su variante con la seed de la sala; las salas `2x2`/`L` dan 2 cargas al activo y el resto 1, salvo `activeCharges` explícito en la plantilla. `RoomView` convierte cada instancia en la sala que se ve en pantalla; las variantes ya resueltas se conservan para que el combate use los mismos enemigos que muestra la sala. `GameScene` dibuja la sala, permite caminar por ella y gestiona puertas, disparos, bombas y recompensas.

## Editor de salas (Fase 3)

Con `npm run dev`, abre **`http://localhost:5173/editor.html`**. Es una página de Vite dentro del proyecto, separada del juego (`/`), que reutiliza los mismos tipos y validadores.

- **Lienzo:** pincel, borrador y selección rectangular; dibujo con arrastre; espejo horizontal/vertical de la selección o de toda la sala; deshacer/rehacer con `Ctrl+Z` / `Ctrl+Y` (o botones). Atajos `B`, `E`, `S`, `H`, `V`.
- **Paleta por capas:** suelo/muro, rocas, huecos, enemigos (incluido marcador aleatorio), trampas, recompensas (también aleatoria) y punto de aparición. Pintar una entidad talla suelo automáticamente; el borrador solo quita entidades.
- **Forma de la sala:** un único selector con nueve opciones de tamaño fijo: `1x1` (15x9), `2x2` (29x17), `L` (29x17 con el cuadrante inferior derecho recortado), `Lineal H` (`2x1`, 29x9), `Lineal V` (`1x2`, 15x17), `Linea fina H` (`thinH`, 15x5), `Linea fina V` (`thinV`, 5x15), `Pasillo` (`corridor`, 5x14) y `Sala pequeña` (`small`, 5x7). Las formas multi-celda comparten un único muro en la costura (paso de bandas 14 en X y 8 en Y), así que cada bloque sigue teniendo 13x7 celdas jugables. Al cambiarla se regenera el grid completo y se conservan las puertas de la misma posición; no hay campos de ancho/alto ni botón de redimensionar. Los tamaños viven en `src/core/rooms/roomShapes.ts` y los comparte `RoomView.expectedGridSize`.
- **Puertas:** cada forma tiene un conjunto fijo de ranuras (4 en `1x1`, 6 en `2x1`/`1x2`, 8 en `2x2`/`L`, 2 en `thinH`/`thinV`), todas dibujadas siempre: verde si están activas, rojo si están cerradas y ámbar discontinuo si están forzadas o auto-bloqueadas. Doble clic en el marco (o el selector de borde + índice y «Alternar puerta») alterna entre abierta y cerrada; una ranura nunca desaparece. Si hay una roca o un hueco justo delante, la ranura se cierra sola y el siguiente clic la fuerza (`forceOpen`, equivalente a `NoBlockDoors`). Una entidad sólida con `noBlockDoors: true` no la cierra.
- **Validación en vivo:** Flood Fill sobre el grid y las rocas/huecos (salvo `noBlockDoors`), más la regla `internal-wall` (un `#` interior se rechaza; usa rocas/huecos como obstáculos, salvo el recorte de `L`). Las puertas auto-bloqueadas no cuentan como abiertas y no invalidan la sala; solo se emite `forced-door-blocked` si una puerta forzada sigue inalcanzable. Con cualquier error, «Guardar en content/rooms» y «▶ Playtest» quedan deshabilitados.
- **JSON:** edición directa en el textarea, importación desde archivo y exportación. `Guardar en content/rooms` usa un endpoint solo de desarrollo (`/__room-editor/save`) que escribe el archivo en la carpeta de recursos; también hay botón de descarga.
- **Playtest instantáneo:** el botón `▶ Playtest` guarda la sala en `localStorage` (`pokeisaac.playtest.template`) y abre `/index.html?playtest=1` en una pestaña nueva. `BootScene` detecta el parámetro y entra directamente en `PlaytestScene`: dibuja la plantilla escalada y centrada, muestra su estado de validación y permite mover al jugador con WASD/flechas con colisión en muros, rocas y huecos. `ESC` vuelve al editor. No se generan pisos ni se pasa por los menús.

`vite.config.ts` incluye `editor.html` como segundo entrada del build y registra el endpoint de guardado únicamente en `configureServer` (no se publica en `dist/`).

## Salas a pantalla completa (Fase 5)

- `src/core/rooms/RoomView.ts` prepara la sala activa sin modificar la plantilla: simple para `1x1`, expandida para `2x1`, `1x2`, `2x2` y `L` (esta última deja el cuadrante inferior derecho como muro). `src/core/rooms/doorSlots.ts` es la fuente única de las ranuras canónicas, su bloqueo automático y el estado efectivo (`effectiveAllowed`).
- La matriz lógica de una sala normal es **15×9**: un anillo de 1 celda de pared/puerta y **13×7 celdas interiores** de suelo jugable. Aunque el arte de las paredes superior e inferior sugiera más altura por perspectiva, la colisión solo cuenta 1 fila por borde.
- Las puertas sustituyen celdas del anillo, nunca se añaden fuera: en la sala normal están en `(7,0)`, `(7,8)`, `(0,4)` y `(14,4)`, el centro exacto de cada muro. En las multi-celda se repiten con paso 14/8: `up/down` en X 7 y 21, `left/right` en Y 4 y 12; la `L` sustituye las caras del recorte por `down[21]` y `right[12]` con `edgeCell: 0`.
- Con un tile de **40 px** la sala normal ocupa 600×360 px sobre 640×360. Las salas grandes repiten esa rejilla compartiendo muro (`29×9`, `15×17`, `29×17`) y desbordan la pantalla: la cámara sigue al jugador con `setBounds`. En `1x1` (y en `thinH`/`thinV`) la cámara es estática.
- La cámara se reconfigura solo en `enterFloor()` y `changeRoom()`: al cruzar una puerta se entra por la puerta opuesta de la sala vecina; mientras se camina dentro de la misma sala no hay cambios de cámara.
- El HUD indica piso, dificultad, salas, callejones, sala actual, forma, tipo especial y plantilla. `WASD` mueve al jugador con colisión en muros, rocas y huecos; las flechas disparan, `ESC` pausa. El descenso sale de la escalera que aparece tras el jefe, no de un teletransporte. Solo en `import.meta.env.DEV`, `Shift+1`/`Shift+2` cambian de piso como debug.

## Combate, puertas y cargas (Fase 6)

- `src/core/combat/RoomCombat.ts` implementa la lógica pura del combate mínimo y `content/enemies/enemies.json` concentra los atributos configurables (HP, velocidad, radio, daño y color) de cada variante; sus valores son provisionales y se ajustarán en el balance.
- Al entrar en una sala con enemigos o jefes y `lockDoors`, las puertas se muestran rojas y bloquean el cruce. Con las **flechas** se dispara en cruz; los proyectiles impactan, reducen HP y eliminan al combatiente al llegar a cero.
- `E` gasta una bomba y abre inmediatamente las puertas de la sala actual, incluso si quedan enemigos; cada sala solo admite una bomba. El contacto con un enemigo quita vida según los datos del enemigo, con un breve periodo de invulnerabilidad; al agotar la vida aparece la pantalla de muerte (no hay reinicio silencioso).
- Al limpiar una sala se entregan cargas del objeto activo una sola vez: `+1` en salas normales y `+2` en `2x2`/`L`, con tope de 6. El HUD muestra `HP`, `A` (cargas), `B` (bombas), el estado de la puerta y los enemigos vivos.
- La **primera sala de cada piso** es el origen del mapa y una zona segura con plantilla propia: `inicio-pradera-01` o `inicio-sotobosque-01`, con etiqueta `start` (`INICIO` en el HUD y en el editor). No se elige al azar: solo contiene el spawn, sin enemigos, trampas, rocas, recompensas ni cargas, y sus puertas están abiertas. La vista filtra las entidades de la plantilla usando las resueltas en la instancia, así que no aparecen combatientes “fantasma”.
- Los controles dibujados en el suelo de la sala inicial del piso 1 se describen en la sección siguiente.

## Trampas, tesoros con bomba y controles (Fase 7)

- Las trampas (`spore-trap`) hacen daño por contacto pero **no cierran puertas** y no cuentan para despejar la sala; las salas que solo contienen trampas están abiertas desde el principio. Aparecen en las plantillas `normal-trampa-pradera-01` y `normal-trampa-sotobosque-01`.
- Las entidades `bombReward` son cofres ocultos que solo se abren con `E`: según su tipo (`potion`, `poke-ball`, `active-charge`) devuelven vida, una bomba o una carga del activo; las magnitudes se leen de los datos y se ajustarán en el balance. Cada cofre se canjea una sola vez por sala; el HUD muestra `+N RECOMPENSA(S)`.
- Las salas de tesoro `tesoro-bomba-pradera-01` y `tesoro-bomba-sotobosque-01` las generan los callejones sin salida. El editor tiene la capa **Recompensa con bomba** (`C`) para colocarlas.
- La sala inicial del piso 1 dibuja en el suelo `WASD`/MOVER, `FLECHAS`/DISPARAR, `ESPACIO`/ACTIVO, `E`/BOMBA y `Q`/CARTA.
- Las plantillas `start` quedan fuera de la selección ponderada de `RoomLibrary`, por lo que la sala inicial nunca se genera al azar.

## Active Cam y opciones (Fase 8)

- `OPCIONES` abre `OptionsScene`: audio, controles, pantalla, `ACTIVE CAM: ON/OFF` y `FOUND HUD: ON/OFF`. Cada alternancia se guarda en `pokeisaac.settings` y actualiza la etiqueta existente sin reiniciar la escena, así que el cursor no se pierde. ESC o `VOLVER` regresan al menú (o a la pausa si se abrió desde la partida). El HUD añade `CAM` cuando Active Cam está activo. CONTROLES muestra exactamente `WASD MOVER · FLECHAS DISPARAR · ESPACIO ACTIVO · E BOMBA · Q CARTA`.
- Con Active Cam activo, la cámara se adelanta hasta **72 px** hacia la dirección del último disparo, acercándose a **220 px/s**. Solo actúa en salas grandes (`2x1`, `1x2`, `2x2`, `L`); en `1x1` permanece estática. Al cambiar de sala el desplazamiento se reinicia.
- La lógica pura vive en `src/core/camera/ActiveCam.ts`: dirección normalizada, objetivo y aproximación gradual, sin importar Phaser ni DOM.

## Botín de sala y vida (Fase 9)

- Al despejar una sala con enemigos se tira **un solo número**: `roll = r1 × (suerte/10) + r2`, con dos floats uniformes. La suerte se clampa entre 0 y 10: ni negativa ni `Perfection` cambian el resultado. Con 0 de suerte hay 22% de no recibir nada y 5% de cofre; con 10 baja a ~2,4% de nada y sube a ~54,9% de cofre.
- Umbrales fijos: `<0,22` nada, `<0,30` carta/píldora/trinket, `<0,45` moneda, `<0,60` corazón, `<0,80` llave, `<0,95` bomba y el resto cofre. En Difícil un tercio de los corazones se cambia por nada; el resto del botín no se toca.
- Las cargas del activo son independientes: `+1` por sala normal y `+2` en `2x2`/`L` (tope 6). Cada sala entrega su botín una sola vez, con seed determinista por run y sala; el pickup aparece en el centro y se recoge al pasar por encima.
- La vida usa **medias vidas** estilo Repentance: la reserva inicial se define en los datos del personaje, con corazones de alma y negra hasta el tope del sistema, eterna solo cuando es lo último que queda, corazones rotos que reducen contenedores y necronomicon al agotar una negra. El daño se rige por un periodo de invulnerabilidad configurable y el HUD muestra todas las reservas.
- La lógica pura está en `src/core/loot/RoomClearReward.ts` y `src/core/health/PlayerHealth.ts`; `RunState` concentra el estado de la run sin depender de Phaser.

## HUD, menú de pausa y Found HUD (Fase 10)

- `ESC` dentro de la partida **pausa el juego** y abre un menú compacto inspirado en *Mini Pause Menu*: fondo atenuado, notas de papel con chinchetas, `SEED`/`TIEMPO`/piso/racha a la izquierda, `PAUSA` centrado, **stats en pips de 0 a 7** en dos columnas y las marcas de jefes finales arriba a la derecha. Las acciones son `OPCIONES`, `REANUDAR PARTIDA` y `SALIR DE LA PARTIDA`; Opciones vuelve a la pausa sin reiniciar la run y refresca los ajustes en vivo. No se muestra el panel de `CONSUMIBLES` ni la barra de ayuda inferior.
- La pausa sigue el orden de Isaac (`OPCIONES` → `REANUDAR PARTIDA` → `SALIR DE LA PARTIDA`), con `MIS OBJETOS` como panel lateral con Tab; `TAB` en partida abre el mapa ampliado sin pausar, con el HUD visible a través del fondo.
- El HUD sigue la distribución real de Repentance: **corazones pixelados arriba a la izquierda**, en dos filas de seis y en orden rojo/eterna/alma/negra/rota, **objeto activo (Pokéball) arriba a la izquierda** con barra verde segmentada a su lado, **monedas/bombas/llaves en iconos** debajo, indicadores `HARD`/`CAM` bajo las llaves, **minimapa arriba a la derecha** centrado en la sala actual y con conexiones, **barra de jefe con nombre arriba en el centro**, **slot de carta/píldora abajo a la derecha** y **baya/trinket abajo a la izquierda**. Toda la tipografía del HUD (y de las pistas del suelo) usa Upheaval, rasterizado desde su TTF. Ver [`docs/HUD_COMPARISON.md`](docs/HUD_COMPARISON.md) para la comparativa completa con Isaac. Los avisos de botín aparecen en el centro, sin franjas de texto que tapen la sala.
- Arriba en el centro se muestra solo `TIME HH:MM:SS`; el contador de puntos ya no se dibuja en ningún menú ni en el HUD (`src/core/ui/runDisplay.ts`). Abajo, una banda con `ENTRADA I` o `SOTOBOSQUE II`. Al recoger un objeto pasivo aparece una **banda de anuncio** de dos lineas; el botín menor sigue siendo un texto pequeno. El tiempo se guarda en `SerializedRunState` y sobrevive a `CONTINUAR`. Las monedas, llaves y bombas del HUD se muestran con dos dígitos (`00` a `99`) y una retícula un 25% más pequeña; las cartas conservan su formato.
- `TAB` abre el mapa con marco gris, `TIME` arriba a la izquierda, salas grises con conexiones y el nombre del piso con una frase en el pie; la partida sigue activa mientras está abierto.
- `FOUND HUD` se activa en Opciones (OFF por defecto) y se dibuja **debajo del contador de llaves**, como en Afterbirth+: **VEL**, **CADENCIA** (cadencia de disparo), **DANO**, **RANGO**, **DISP** y **SUERTE** con dos decimales y **texto e icono coloreados por stat**. Los valores salen de `run.stats`, no de constantes sueltas.
- Las **flechas disparan en cruz** (arriba/abajo/izquierda/derecha, sin diagonales) y `WASD` mueve. `ESPACIO` usa el objeto activo, `E` la bomba y `Q` la carta/píldora. El disparo se resuelve en `update()` con `Key.isDown`, así que mantener la tecla dispara exactamente a la **CADENCIA**; no hay handlers `keydown` de disparo que dupliquen tiros. Active Cam usa solo la dirección del disparo de flecha.

## Optimización del bucle (O1-O6)

La salida visible y la cadencia no cambian: solo se evita trabajo redundante.

- **O1:** `drawRoom()` destruye el `roomLayer` anterior, así que llamadas repetidas no acumulan hijos.
- **O2:** entrar en sala cachea la clave y el estado de botín; el disparo ya no fuerza un redibujo dinámico y los colores de enemigos se memoizan.
- **O3:** `updateHud()` sigue a 250 ms, pero calcula una firma del modelo y redibuja solo si cambia; los textos formateados se cachean y los ajustes se leen una sola vez por actualización.
- **O4:** el grafo `door → sala` se calcula una vez por piso; `minimapCells()` se cachea por piso/sala/visitadas/secretos, `map.refresh()` va a 4 Hz y `MapScene` salta el dibujado si su firma no cambia.
- **O5:** reutilización de buffers del loop (estados anteriores, puntos de combate, muestras de colisión y objeto de retorno) y compactación in situ de proyectiles, con tests que fijan el orden de IDs y de colisiones.
- **O6:** el listener `RESUME` se guarda en un campo y se quita en `SHUTDOWN`; los ajustes se leen de una caché compartida que se invalida al escribir una opción y al volver de la pausa, así que los toggles en vivo siguen funcionando. Procedimiento de medición en [`docs/PERF_NOTES.md`](docs/PERF_NOTES.md).

Solo se añadieron contadores en `import.meta.env.DEV` para medir; no debouncean guardados ni alteran stats, daños, cadencia, invulnerabilidad, dirección de disparo ni la prioridad de `resolveFireDirection`. Verifica los números medidos y los estimados en [`docs/PERF_NOTES.md`](docs/PERF_NOTES.md).

## Datos de personajes, objetos, enemigos y jefes (fuente única)

Siguiendo la nota de balance de arriba, **aquí no se fijan valores numéricos**: las stats de personajes jugables, objetos, enemigos y jefes se definen en los JSON de `content/` y se ajustarán en futuras pasadas de balance. Las cifras que puedan aparecer en el código, en los tests o en `docs/BALANCE_JEFES.md` son provisionales.

- `content/characters/characters.json` define las stats base del único personaje jugable, **Pichu** (velocidad, cadencia de lágrimas, daño, rango, velocidad de tiro y suerte). Se carga y valida igual que `content/enemies/enemies.json`, con fallback seguro (`src/core/characters/characterCatalog.ts`).
- `createRunState({ character })` guarda esas stats en `RunState.stats`; `run.luck` queda como alias sincronizado de `stats.luck` para no romper código anterior. El botín, el HUD y la pausa leen el mismo objeto.
- `src/core/stats/baseStats.ts` rompe la dependencia circular con `RoomCombat` y convierte cada stat en parámetro real: `tears -> 1000/tears` ms, `shotSpeed -> celdas/s`, `range/shotSpeed -> vida`, `damage -> daño` y `speed -> px/s`. El cooldown conserva el exceso de un frame para que la cadencia media sea exacta aunque el juego corra a 30 fps, pero descarta la deuda acumulada durante la inactividad: al reanudar el disparo se aplica siempre una cadencia completa (sin dobles tiros al empezar).
- Cambiar una stat en el JSON cambia a la vez movimiento, disparo, Found HUD y pips de la pausa; `PauseScene` recibe `stats` desde `GameScene.openPause()`.
- `content/bosses/pools.json` define la pool `1-2`; `src/core/boss/bossCatalog.ts` la sanea y selecciona con RNG, y `src/core/boss/bossPhases.ts` deriva la fase de Wishiwashi de `hp/maxHp`. Las plantillas de jefe viven en `content/rooms/boss-01.json` (piso 1) y `content/rooms/boss-sotobosque-01.json` (piso 2), sin caer en fallback.
- `content/items/items.json` incluye los dos objetos base del pool `boss` con `effects` (multi-efecto y valores negativos permitidos). `BASE_UNLOCK_IDS` los deja siempre disponibles y fuera de desbloqueos/logros; no están en `UNLOCK_CATALOG`. Los 6 objetos conservan ids `"1"`…`"6"`, `apiId` y su sprite por URL directa; el detalle está en [`docs/ITEMS_API.md`](docs/ITEMS_API.md).
- `src/core/progress/RunMarks.ts` reserva los jefes finales y sus marcas como **placeholders inactivos**. `UnlockProgressService.unlockMarkForBoss` sigue sin conectarse: los jefes actuales no entregan marcas ni `achievement.first_boss`; la pausa muestra las pendientes y `JEFES FINALES: PRÓXIMAMENTE`.

## Partida guardada, muerte y minimapa

- `CONTINUAR` solo aparece habilitado si la ranura contiene un `SerializedRunState` de verdad (`hasResumableRun`). `CharacterSelectScene` ya no escribe la ranura: la escritura ocurre en `GameScene.create()` cuando la partida arranca de verdad, así que cerrar la pestaña durante el flash no deja un guardado huérfano.
- `src/core/save/RunSave.ts` serializa y reconstruye sin Phaser vida de todos los tipos, suerte, `hard`, bombas/monedas/llaves/cartas, cargas del activo, `nextProjectileId`, piso, sala actual, salas visitadas y el estado de `rooms`/`loot` (enemigos con HP y `alive`, `collect`, flags `locked`/`cleared`/`rewarded`/`bombPlaced`). Los proyectiles en vuelo se descartan. Los pisos se regeneran con la seed, así que no se guardan.
- `GameScene` guarda de forma puntual al entrar en sala, recibir daño, despejar sala, usar bomba/carta/activo, pausar y salir; nunca en cada frame. Al morir se borra la ranura, se pausa la partida y se abre `DeathScene` con `HAS MUERTO` / `GAME OVER` en Upheaval y las opciones `REINTENTAR` (nueva seed aleatoria) y `MENÚ PRINCIPAL`. `CONTINUAR`, en cambio, restaura la seed guardada en `runState.seed`; las dos rutas no se confunden.
- `useActiveItem()` exige seis cargas, las gasta todas y aplica un Necronomicon mínimo (daño a todos los enemigos vivos); `useCard()` consume una carta y cura media vida o entrega una carga. Ambas son lógica pura y devuelven el mensaje que muestra el HUD.
- El minimapa distingue **visitada**, **revelada por puerta** (tenue, sin icono y sin conexiones) y **oculta** (no se dibuja). `src/core/minimap/minimap.ts` calcula el centro como media de todas las celdas —las salas `2x2`/`L` quedan centradas—, revela solo vecinos por `room.doors` y mapea cada tipo especial a un glifo 3×3 que solo se pinta en salas visitadas.

## Sprites de Pokémon (PMD Collab)

No queda cliente de API: título, selector, enemigos con especie y jefes usan sprites locales de **PMD Collab**, copiados a mano en `assets/sprites/personajes|enemigos|jefes/<slug>/` (por ejemplo `C:\Users\omegamon\Desktop\Pichu_Sprites` → `assets/sprites/personajes/pichu/`). Cada carpeta debe traer `AnimData.xml` y `<Anim>-Anim.png`; `src/game/config/pmdSprites.ts` lee `FrameWidth`/`FrameHeight` y las duraciones con `import.meta.glob`, carga las hojas `Idle/Sleep/Walk/Hurt/Shock/Faint` y registra animaciones PMD en `BootScene` (filas cardinales 0, 2, 4 y 6 para caminar/herir). Pichu duerme al estar quieto, camina en cuatro direcciones, usa `Shock` al disparar, `Hurt` al recibir daño y `Faint` al perder; el título y el selector usan `Idle` mirando al frente. Las capas `-Offsets`/`-Shadow` se ignoran. Si falta una carpeta o textura, el título conserva `assets/sprites/pichu.png`, el selector dibuja su retrato de reserva y los jefes usan el círculo de color; nunca se pide nada a `pokeapi.co`. Los objetos de pedestal son la excepción: usan la URL directa de `raw.githubusercontent.com/PokeAPI/sprites/.../items/<slug>.png` (ver [`docs/ITEMS_API.md`](docs/ITEMS_API.md)).

## Estructura

```text
src/
  main.ts
  core/
    boss/         bossCatalog y bossPhases: pools por pareja de pisos y fases (sin Phaser)
    camera/       ActiveCam: desplazamiento según el disparo (sin Phaser)
    characters/   catálogo validado de personajes desde content/characters (sin Phaser)
    combat/       RoomCombat: enemigos, proyectiles, bombas y cargas (sin Phaser)
    items/        catálogo, efectos y selección de objetos (sin Phaser)
    input/        resolveFireDirection: un disparo en cruz por frame (sin Phaser)
    minimap/      centro real, revelado por puertas y glifos 3x3 (sin Phaser)
    save/         serializeRunState / deserializeRunState (sin Phaser)
    dungeon/      DungeonLayoutGenerator, FloorGenerator y tipos (sin Phaser)
    health/       PlayerHealth: medias vidas, tipos de corazón y daño (sin Phaser)
    loot/         RoomClearReward: ruleta de suerte, botín y recogida (sin Phaser)
    progress/     RunMarks: jefes finales, marcas y desbloqueos futuros (sin Phaser)
    progression/  stairs: escalera tras el jefe y victoria (sin Phaser)
    rooms/        RoomTemplate, RoomLibrary, RoomInstance, RoomView y validadores
    rng/          SeededRng determinista
    stats/        baseStats + PlayerStats: constantes, conversiones y Found HUD (sin Phaser)
    ui/           pixelText: glifos por rol de tipografía y runDisplay: reloj/score/rotulos (sin Phaser)
  game/
    config/       constantes, keys, configuración de Phaser, texturas de objetos y PMD
    scenes/       Boot, Title, SaveSlots, MainMenu, Options, CharacterSelect, Game, Pause, Death, Victory, Playtest
    playtest/     lógica pura de la sala de prueba (layout, colisiones, storage)
    ui/           theme, paper (notas de papel), MenuList, MenuModel, GameHud, hudLayout, PixelText, fontAtlas, typography, ControlHints
    services/     SaveService, SaveSlotService, SettingsService, UnlockProgressService
  editor/         página de desarrollo del editor de salas
tests/unit/       Vitest
docs/PLAN.md      fases del proyecto
```

Ver [`docs/PLAN.md`](docs/PLAN.md) para el roadmap completo,
[`docs/HUD_COMPARISON.md`](docs/HUD_COMPARISON.md) para la comparativa del HUD con Repentance y
[`docs/TYPOGRAPHY.md`](docs/TYPOGRAPHY.md) para los cuatro roles de tipografía y sus licencias.

## Créditos de tipografía

IsaacSans se distribuye desde [WebFontFree](http://www.webfontfree.com) bajo CC BY 4.0;
Upheaval es de Brian Kent (Ænigma Fonts) y PF Tempesta Seven de Yusuke Kamiyamane,
ambas freeware. No se usan Team Meat Font ni Luamini por copyright.
