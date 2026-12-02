# Plan de implementación — Pokeisaac

Proyecto: roguelite 2D estilo *The Binding of Isaac* adaptado a Pokémon, para navegador.
Stack: Phaser 4 + TypeScript + Vite + Vitest.

## Fases

| Fase | Objetivo | Entregable principal | Estado |
| --- | --- | --- | --- |
| 0 | Fundación del proyecto | Scaffold, convenciones, arquitectura `core` puro / `game` adaptador, CI local | ✅ Completada |
| 1 | Menú de inicio | `TitleScene` → `SaveSlotsScene` (3 archivos) → `MainMenuScene` (5 opciones) → `CharacterSelectScene` (1 tarjeta), componentes compartidos y revisión visual con modelo VL | ✅ Completada (boceto) |
| 2 | Bucle jugable mínimo | `GameScene` real: jugador, sala, cámara, input y colisiones AABB | ✅ Completada (boceto) |
| 3 | Generación procedural | `SeededRng`, esqueleto BFS con salas especiales y dificultad, salas base 14×14, spawn determinista, replay por seed; pisos 1-2 de Cueva Pradera con hierba y rocas | ✅ Completada (esqueleto) |
| 4 | Combate y enemigos | Proyectiles con pool, IA simple, daño, estados, muerte, balance data-driven | ◑ Parcial (mínimo en Fase 6) |
| 5 | Objetos y sinergias | JSON de ítems, loot tables, inventario, evoluciones tipo Pokémon | ◑ Parcial (4 pasivos base y pools; faltan sinergias/evoluciones) |
| 6 | Progresión y Pokédex | Meta-estado persistente, desbloqueos, Pokédex (aquí PokeAPI pasa a ser útil) | ⬜ Pendiente |
| 7 | UI/HUD y audio | HUD, pausa, opciones, créditos, audio con autoplay gates | ⬜ Pendiente |
| 8 | Pulido y publicación | Performance, tests de balance masivos, build para portales, ADRs | ⬜ Pendiente |

## Roadmap de salas y editor (Fases 0-8)

| Fase | Objetivo | Estado |
| --- | --- | --- |
| 0 | Contrato de datos: `RoomTemplate` (ID, tipo, bioma/piso, peso, forma, tamaño, máscara de puertas y entidades por coordenadas), validador Flood Fill y plantillas JSON en `content/rooms/` | ✅ Completada |
| 1 | Biblioteca de plantillas: carga de JSON y selección ponderada con `SeededRng` | ✅ Completada |
| 2 | Instanciación: resolución de marcadores aleatorios e integración con `FloorModel` | ✅ Completada |
| 3 | Editor integrado en Vite: paleta por capas, pincel/borrador/selección/espejo, deshacer/rehacer y exportación JSON | ✅ Completada |
| 4 | Playtest instantáneo desde el editor, sin menú ni mapa completo | ✅ Completada |
| 5 | Salas a pantalla completa y cámara: estática en 1x1, seguimiento en grandes, cambio solo al entrar a sala | ✅ Completada |
| 6 | Puertas, estado de sala, bomba y cargas del objeto activo (+2 en 2x2/L) con enemigo y disparo mínimos | ✅ Completada |
| 7 | Salas con trampas que no cierran puertas, recompensas que exigen bomba y controles dibujados en el suelo del piso 1 | ✅ Completada |
| 8 | Active Cam en OPCIONES: desplazamiento según dirección de disparo en salas grandes | ✅ Completada |
| 9 | Botín al limpiar sala (suerte clampada, Hard y cargas) y sistema de vida Repentance | ✅ Completada |
| 10 | HUD limpio, minimapa/pickups, Found HUD, pausa con datos de run y disparo en cruz con flechas | ✅ Completada |

Decisiones tomadas: editor como página de desarrollo integrada en Vite; combate mínimo (enemigo de prueba + disparo) para validar el cierre de sala. La sala normal usa una matriz lógica **15x9** (anillo de pared/puerta de 1 celda + **13x7 interiores**); el arte en perspectiva de las paredes no añade filas de colisión. Las puertas sustituyen celdas del anillo en el centro de cada muro y son ranuras fijas por forma, nunca entidades que aparecen y desaparecen.

## Convenciones de la rejilla de sala

- Matriz normal `15x9`: borde en `x=0`, `x=14`, `y=0`, `y=8`; suelo jugable en `x=1..13`, `y=1..7`.
- Puertas centradas en la sala normal: arriba `(7,0)`, abajo `(7,8)`, izquierda `(0,4)`, derecha `(14,4)`.
- Formas multi-celda: `2x1` 29x9, `1x2` 15x17, `2x2`/`L` 29x17. Comparten un único muro en la costura, con paso de bandas `bandPitchX = 14` y `bandPitchY = 8`, de modo que cada bloque conserva 13x7 celdas jugables. `thinH` 15x5 y `thinV` 5x15 solo ofrecen dos ranuras en el eje largo.
- Ranuras canónicas por forma: `1x1` 4 (`up/down` 7, `left/right` 4); `2x1` 6 (`up/down` 7,21); `1x2` 6 (`left/right` 4,12); `2x2`/`L` 8 (X 7,21; Y 4,12); `L` añade las caras cóncavas `down[21]` y `right[12]` con `edgeCell: 0`; `thinH`/`thinV` 2. `doorConnectionKey` sigue usando el span completo 15/9 para emparejar bandas con el grafo.
- El esqueleto del piso es una cuadrícula de `13x13` celdas (centro `(6,6)`); cada celda ocupa `14x14` bloques. Las plantillas se filtran por las claves de conexión del grafo y las ranuras sin vecino se sellan (`allowed: false`). Solo cuentan como abiertas las que pasan `effectiveAllowed` (`allowed && (forceOpen || !autoBlocked)`).
- La primera sala de cada piso es el origen del BFS y una zona segura con plantilla propia y etiqueta `start` (`INICIO` en el HUD): `inicio-pradera-01` y `inicio-sotobosque-01`. No entra en la selección ponderada; solo contiene el spawn, sin enemigos, trampas, rocas, recompensas ni cargas. Es el punto de aparición; el cambio de piso se hace por la escalera tras el jefe.
- En el piso 1, la sala inicial dibuja en el suelo los controles básicos: `WASD` (mover), `FLECHAS` (disparar en cruz), `Q` (bomba) y `E` (objeto activo, reservado para futuras fases).

## Reglas transversales

1. `src/core/**` nunca importa Phaser. Es lógica pura y testeable en Node.
2. Las escenas solo orquestan: render, input y transiciones.
3. El contenido (enemigos, ítems, salas, loot) vive en JSON con IDs únicos.
4. Toda aleatoriedad del juego pasa por un RNG con seed inyectado. Nada de `Math.random()` en reglas.
5. Los sprites de Pokémon vienen de **PMD Collab** copiado a mano (`assets/sprites/personajes|enemigos|jefes/`), sin cliente de API ni peticiones en runtime; los objetos de pedestal usan la URL directa de `raw.githubusercontent.com` y conservan su fallback local. Ver [`docs/ITEMS_API.md`](ITEMS_API.md).

## Criterio de cierre de la Fase 1

- `npm run dev` muestra el flujo completo: inicio con cualquier botón, 3 archivos, menú de 5 opciones y selector de un personaje; `CONTINUAR` solo se habilita si la ranura tiene una run pendiente.
- `npm test` pasa sin red.
- `npm run build` genera `dist/` relativo, desplegable en iframe/subcarpeta.
- Sin lógica de juego real implementada todavía.

## Criterio de cierre de la Fase 2 (parcial)

- `npm run dev` permite entrar a la Cueva Pradera, mover al jugador con WASD/flechas y alternar entre los pisos 1 y 2 con `1`/`2`.
- `src/core/dungeon` genera mapas deterministas por seed con un esqueleto BFS de salas base 14×14, callejones mínimos, habitaciones especiales marcadas, hierba alta y rocas que no bloquean las salas.
- La dificultad se elige en `CharacterSelectScene`, se guarda en la ranura y afecta al número de salas; Normal no desbloquea nada y Difícil desbloqueará todo en fases futuras.
- No hay enemigos, objetos, consumibles ni disparos: la hierba se romperá en una fase futura y las rocas quedan como tiles de Golpe Roca. El contenido de Jefe/Tienda/Tesoro/secretas tampoco existe todavía.
- `npm test` pasa sin red (incluye `SeededRng`, `DungeonLayoutGenerator` y `FloorGenerator`).

## Criterio de cierre de la Fase 6 (salas y combate mínimo)

- `src/core/combat/RoomCombat.ts` concentra la lógica pura: combatientes desde entidades `enemy`/`boss`/`trap`, datos en `content/enemies/enemies.json`, proyectiles, daño con invulnerabilidad, muertes, bombas y cargas.
- Las plantillas normales usan la rejilla `15x9` con puertas centradas; la vista filtra entidades según la instancia. La sala inicial usa sus propias plantillas `start`, vacías salvo el spawn, en lugar de sanitizar una plantilla aleatoria.
- Al entrar en una sala con `lockDoors` y combatientes vivos, las puertas se cierran; al despejarla o usar una bomba se abren. La bomba se gasta una sola vez por sala. La sala inicial de cada piso es segura y no cierra puertas.
- `ESPACIO`/`J` dispara en la dirección de movimiento; `Q` usa una bomba. El HUD muestra HP, cargas, bombas, estado de puerta y enemigos vivos.
- Cada sala entrega su recompensa una sola vez: `+1` carga en salas `1x1`/`2x1`/`1x2`, `+2` en `2x2`/`L`, con tope de 6.
- Verificado en navegador: salas iniciales `inicio-pradera-01` e `inicio-sotobosque-01`, etiqueta `INICIO`, solo `playerSpawn`, 0 combatientes y HUD `SALA LIMPIA`; sala vecina cerrada con enemigos; sala `2x2` de `30x18` con cámara de seguimiento. Sin errores de consola.
- `npm test` 93/93 ✅ y `npm run build` ✅ (con el aviso habitual de chunk grande de Phaser).

## Criterio de cierre de la Fase 7 (trampas, bomba y controles)

- Las trampas son peligros pasivos: siguen haciendo daño por contacto, pero nunca cierran puertas ni cuentan para despejar una sala. Solo los enemigos/jefes vivos bloquean las salas con `lockDoors`. Una sala que solo tiene trampas se considera despejada y no regala cargas.
- Las plantillas `normal-trampa-pradera-01` y `normal-trampa-sotobosque-01` entran en la selección normal con `lockDoors: false`, así que las trampas aparecen de verdad en el dungeon.
- Tipo de entidad `bombReward`: recompensa oculta que solo se canjea al usar `Q`. Según su tipo (`potion`, `poke-ball`, `active-charge`) devuelve vida, la bomba gastada o una carga del activo; las magnitudes se leen de los datos y se ajustarán en el balance. Cada recompensa se entrega una sola vez.
- Las salas de tesoro `tesoro-bomba-pradera-01` y `tesoro-bomba-sotobosque-01` contienen recompensas con bomba. El editor incluye la capa `Recompensa con bomba` y el HUD avisa al revelarlas.
- `RoomLibrary.query` excluye las plantillas `start` de la selección aleatoria: la sala inicial sigue siendo fija por piso incluso aunque cambie el número de plantillas.
- `src/game/ui/ControlHints.ts` define las pistas dibujadas en el suelo de la sala inicial del piso 1; se comprueba que caben en el interior `13x7` y que no tapan el spawn.
- `npm test` 99/99 ✅ y `npm run build` ✅ (con el aviso habitual de chunk grande de Phaser).

## Criterio de cierre de la Fase 8 (Active Cam)

- `SettingsService` guarda de forma defensiva los ajustes en `pokeisaac.settings`; el valor por defecto es `activeCam: false`.
- `OptionsScene` se abre desde `OPCIONES` en el menú del archivo: alterna `ACTIVE CAM: ON/OFF` con ENTER y vuelve con `VOLVER` o ESC. El HUD muestra `CAM ON` cuando el ajuste está activo.
- `src/core/camera/ActiveCam.ts` calcula el objetivo como un desplazamiento de hasta `72 px` en la dirección normalizada del último disparo y se acerca a él a `220 px/s`. Es lógica pura: sin Phaser ni DOM.
- El desplazamiento solo actúa en salas grandes (`2x1`, `1x2`, `2x2`, `L`); en `1x1` la cámara sigue siendo estática. Al cambiar de sala se reinicia el objetivo y el desfase.
- Verificado en navegador con seed `5`: sala `1x2`, disparo abajo/arriba → `camLead (0, ±72)` y `followOffset (0, ∓72)`; sala `1x1` → sin desplazamiento; con el ajuste OFF → sin desplazamiento. Sin errores de consola.
- `npm test` 107/107 ✅ y `npm run build` ✅ (con el aviso habitual de chunk grande de Phaser).

## Criterio de cierre de la Fase 9 (botín y vida Repentance)

- `src/core/loot/RoomClearReward.ts` aplica la ruleta oficial: `roll = r1 * (suerte/10) + r2` con dos floats uniformes y suerte clampada a `[0, 10]`. Los umbrales fijos son `0.22` nada, `0.30` carta, `0.45` moneda, `0.60` corazón, `0.80` llave, `0.95` bomba y el resto cofre. A suerte 0: 22% nada / 5% cofre; a suerte 10: ~2,4% nada / ~54,9% cofre. `Perfection` u otras fuentes por encima de 10 no mejoran el botín; la suerte negativa no baja del 0.
- Hard cambia por "nada" un tercio de los corazones de la ruleta; no afecta al resto de botín ni a la tirada base. Las cargas del activo van aparte: siempre `+1` en salas `1x1`/`2x1`/`1x2` y `+2` en `2x2`/`L`, con tope 6, y las salas solo con trampas no dan carga.
- `grantRoomClearLoot` tira una sola vez por sala con una seed derivada de la run y de la clave de sala; el pickup se deja en el centro y se recoge al caminar sobre él. El HUD avisa del botín y de lo recogido.
- `src/core/health/PlayerHealth.ts` modelo medias vidas: la reserva inicial se define en los datos del personaje, alma/negra hasta el tope del sistema, eterna solo como último recurso, corazones rotos que reducen contenedores y Necronomicon al agotar una negra. Daño de contacto de los enemigos convertido de corazones a medias vidas, con un periodo de invulnerabilidad configurable.
- `RoomCombat` integra ambos sistemas sin importar Phaser: `RunState` guarda vida, suerte, Hard, recursos y botín por sala. Se eliminó un export accidental del editor (`content/rooms/normal-pradera-01.json`) que duplicaba el ID de `normal-01.json` y rompía la biblioteca.
- Verificado en navegador con seed 5 y Hard: HUD `♥♥♥/♥♥♥ · SUERTE 0 HARD`, contacto con enemigo → `♥♥/♥♥♥`, sala despejada con suerte 10 → `+1` carga y pickup de bomba que al recogerse suma `B4`. Sin errores de consola.
- `npm test` 124/124 ✅ y `npm run build` ✅ (con el aviso habitual de chunk grande de Phaser).

## Criterio de cierre de la Fase 10 (HUD y menú de pausa)

- `src/game/ui/GameHud.ts` reproduce la distribución de Repentance en vez de franjas de texto: corazones de 12x11 px arriba a la izquierda en dos filas de seis (rojo/eterna/alma/negra/rota), objeto activo Pokéball con barra verde segmentada a su lado, iconos de moneda/bomba/llave debajo, indicadores `HARD`/`CAM` bajo las llaves, minimapa arriba a la derecha centrado en la sala actual y con conexiones, barra de jefe con nombre arriba en el centro y slot de carta abajo a la derecha. `FOUND HUD` se activa desde Opciones y se dibuja bajo las llaves con VEL/CADENCIA/DANO/RANGO/DISP/SUERTE a dos decimales desde `src/core/stats/PlayerStats.ts`. La tipografía del HUD y de las pistas del suelo usa Upheaval, rasterizado desde su TTF (`src/game/ui/fontAtlas.ts`, `src/core/ui/pixelText.ts` + `src/game/ui/PixelText.ts`); las coordenadas viven en `src/game/ui/hudLayout.ts`. Comparativa detallada en `docs/HUD_COMPARISON.md`.
- `ESC` pausa `GameScene` y lanza `PauseScene`: menú compacto estilo *Mini Pause Menu* con `SEED`, datos de la run, stats en pips de 0 a 7 y las marcas de jefes finales; opciones `OPCIONES`, `REANUDAR PARTIDA` y `SALIR DE LA PARTIDA`. Opciones se abre desde la pausa con `returnTo: 'pause'`, duerme la pausa y al volver actualiza la información en vivo y libera la lista. Los ajustes se leen de nuevo al reanudar la partida. `statPips` traduce las stats reales a la escala de pausa de Repentance.
- `src/core/progress/RunMarks.ts` define los jefes finales y sus marcas; `UnlockProgressService.unlockMarkForBoss` permite entregarlas cuando se implementen. El catálogo ya reserva esas entradas y la pausa muestra las pendientes, sin fijar cifras (la cantidad y los valores se ajustarán en el balance).
- `SettingsService` persiste `activeCam`, `foundHud` y `audio`, con migración defensiva de guardados antiguos que solo tenían `activeCam`.
- Las flechas disparan con un vector fijo en cruz y `WASD` controla el movimiento; `ESPACIO` usa el activo, `E` la bomba y `Q` la carta/píldora. El disparo se evalúa en `update()` con `Key.isDown` (sin handlers `keydown` de disparo), así que mantener la tecla respeta la cadencia de disparo y alimenta Active Cam.
- Verificado en navegador con seed 5 y Hard: HUD con corazones, objeto activo, consumibles, minimapa y Found HUD de seis líneas; pausa con `SEED 5`, `MODO HARD`, las marcas pendientes, pips y lista `OPCIONES`/`REANUDAR PARTIDA`/`SALIR DE LA PARTIDA`; Opciones → FOUND HUD OFF → pausa actualizada → partida reanudada; salida desde la pausa → `MainMenuScene`. Sin errores de consola.
- `npm test` 132/132 ✅ y `npm run build` ✅ (con el aviso habitual de chunk grande de Phaser).

## Criterio de cierre de la consistencia de stats

- `content/characters/characters.json` contiene al personaje de prueba; `src/core/characters/characterCatalog.ts` lo valida al cargar con el mismo patrón que los enemigos y ofrece stats base seguras.
- `createRunState({ character })` guarda `PlayerStats` en `RunState.stats`; `run.luck` es un alias sincronizado. `GameScene` crea la run con `this.character`, mueve al jugador con `speedToMoveSpeedPx(run.stats.speed)`, dispara con los parámetros derivados de `run.stats`, y pasa `run.stats` al HUD y a `PauseScene` (`PauseData.stats`).
- `src/core/stats/baseStats.ts` contiene las constantes y las conversiones puras (`tears -> ms`, `shotSpeed -> celdas/s`, `range/shotSpeed -> vida`, `damage`, `speed -> px/s`), eliminando la dependencia circular con `RoomCombat`. El cooldown conserva el exceso entre frames para sostener la tasa media exacta.
- `src/core/input/fireDirection.ts` elige como máximo una dirección en cruz por frame; se eliminaron los `keydown` de flechas/ESPACIO/J, por lo que una pulsación larga ya no dispara más rápido que la cadencia de disparo.
- Verificado en navegador: la cadencia medida con la flecha mantenida coincide con la stat del JSON, y HUD y pausa muestran el mismo valor y los mismos pips. Al cambiar temporalmente `tears` en el JSON, run/HUD/pausa reflejaron el nuevo valor y la cadencia medida varió en consecuencia; se restauró el valor original. Las cifras concretas no se fijan aquí porque se ajustarán en el balance. Sin errores de consola.
- `npm test` 148/148 ✅, `npm run typecheck` ✅ y `npm run build` ✅ (con el aviso habitual de chunk grande de Phaser).

## Criterio de cierre de CONTINUAR, muerte, controles y minimapa

- `SaveSnapshot` incorpora `character` y `runState`; `SaveService.hasResumableRun` solo habilita CONTINUAR cuando hay un estado serializado. `isSerializedRunState` valida versión y forma antes de aceptarlo; los guardados antiguos sin run quedan como ranura ocupada pero no reanudable.
- `src/core/save/RunSave.ts` expone `serializeRunState` / `deserializeRunState` sin Phaser: vida con todas sus reservas, stats, suerte, `hard`, recursos, cargas, `nextProjectileId`, piso, sala, visitadas y estado de salas/botín. Los proyectiles se descartan; los pisos se regeneran con la seed. La reconstrucción sanea valores corruptos y devuelve `null` si el guardado no es válido.
- `GameScene` guarda al entrar en sala, recibir daño, despejar, usar bomba/carta/activo, pausar y salir (SHUTDOWN), nunca por frame. `CharacterSelectScene` no escribe la ranura durante el flash: lo hace `GameScene.create()` con `mode === 'newGame'`. CONTINUAR restaura la run en el mismo `RunState` (no llama a `createRunState()` para empezar de cero).
- `SCENE_KEYS.Death` y `DeathScene` registradas en `gameConfig`. La muerte detecta `playerDead`/`totalHealth === 0`, borra la ranura, pausa `GameScene` y lanza la pantalla con `HAS MUERTO`, `GAME OVER`, datos de la run en Upheaval y `REINTENTAR` (nueva seed) / `MENÚ PRINCIPAL`. Se eliminó `resetRun()`.
- Controles definitivos: `WASD` mover, flechas disparar en cruz, `ESPACIO` activo, `E` bomba, `Q` carta. `FireKeyState` ya no incluye ESPACIO/J; `useActiveItem(run, combat)` y `useCard(run, combat)` son funciones puras con aviso para el HUD. Las pistas del suelo y CONTROLES dicen exactamente `WASD MOVER · FLECHAS DISPARAR · ESPACIO ACTIVO · E BOMBA · Q CARTA`. `1`/`2` ya no cambian de piso: solo `Shift+1`/`Shift+2` en `import.meta.env.DEV`.
- `MinimapCell` añade `revealed`, `icon` y `links`; `roomCenter` usa la media de `room.cells`, `revealedRooms` sigue `room.doors` y `specialRoomIcon` devuelve un glifo 3×3 por tipo (nulo en normales). Visitada = normal + icono + borde; revelada = tenue sin icono ni conexiones; oculta = no dibujada.
- `MenuList.setLabel` actualiza el `Text` existente y `OptionsScene` ya no usa `scene.restart()` para AUDIO/CAM/FOUND HUD, así que la selección y el foco se conservan.
- Contrato de seed: `CONTINUAR` restaura `runState.seed` (semántica de guardado), mientras que `REINTENTAR` es una run nueva y **no** recibe la seed anterior. `DeathScene.runAction('newGame')` pasa solo `slot`/`character`/`difficulty`; `GameScene` eliminó `seedOverride` y usa `freshRunSeed()`. La entropía real viene de `crypto.getRandomValues` (con `Date.now()` como reserva) en el adaptador de navegador; `newRunSeed(entropy)` es la función pura que la sanea y acota a `[0, 999999]`, sin `Math.random()` en `src/core`.
- Tests añadidos para serialización, seed nueva, items, minimapa, pistas y menú, incluida una comprobación de regresión de que la ruta de muerte no pasa `seed`. `npm test` 162/162 ✅, `npm run typecheck` ✅ y `npm run build` ✅ (con el aviso habitual de chunk grande de Phaser).

## Criterio de cierre de la escalera y la victoria

- `src/core/progression/stairs.ts` decide sin Phaser que solo la sala `boss` despejada ofrece descenso (`canDescend`), coloca la escalera dos casillas arriba del centro (`stairsCell` → `(7,2)` en sala 15×9) y el pedestal en la segunda casilla sobre la puerta inferior (`bossPedestalCell()` → `(7,6)`), sin solaparse. `onStairs` detecta al jugador sobre la escalera. No se persiste estado extra para la escalera: se reconstruye al reanudar desde `instance.special` + `combat.cleared`.
- `GameScene` dibuja la escalera en el `roomLayer` en cuanto `roomCleared` es verdadero y, al pisarla, `descend()` lleva al piso 2 o, desde el piso 2, lanza `VictoryScene`. `runOver` sustituye a `dead` para que ni la derrota ni la victoria escriban la ranura al apagar la escena; ambas borran la partida terminada.
- `SCENE_KEYS.Victory` y `VictoryScene` registradas en `gameConfig`: `HAS GANADO` / `VICTORIA` en Upheaval con datos de la run y opciones `NUEVA RUN` (seed nueva) y `MENÚ PRINCIPAL`. `die()` y `win()` comparten `runEndData()`.
- `Shift+1`/`Shift+2` siguen siendo solo debug de desarrollo; ya no son la única forma de cambiar de piso.
- `tests/unit/Stairs.test.ts` cubre las tres funciones puras.

## Criterio de cierre de objetos pasivos, bomba y mapa completo

- `content/items/items.json` define cuatro objetos base con ids numéricos `1`-`4` (`HP UP`, `PROTEINA`, `CARBOHIDRATOS`, `PP UP`) con `id`, `name`, `description`, `category` (1|2), `pools`, `effect` y `unlock`. `src/core/items/itemCatalog.ts` carga y sanea el JSON: un registro corrupto se descarta sin romper la partida. El formato de unlock admite `{kind:'base'}` y `{kind:'event', id, count}` genérico, preparado para jefes y futuros pools.
- `applyItem(run, itemId)` es pura y aplica los efectos reales sobre `RunState` según los datos del objeto: HP UP amplía la vida, PROTEINA aumenta el daño (impacta en el proyectil y en la bomba vía `damageToProjectileDamage`), CARBOHIDRATOS aumenta la velocidad (movimiento real vía `speedToMoveSpeedPx`) y PP UP mejora la cadencia (vía `tearsToCooldownMs`). Las magnitudes concretas viven en `content/items/items.json` y se ajustarán en el balance. `describeItem` da la misma línea a pedestal, HUD y pausa.
- `pickItem(pool, rng, quality?, unlockedIds?, eventCounts?)` es pura y determinista: `itemSeed(seed, floor, roomId)` deriva una seed por sala sin consumir la secuencia principal. Filtra por pool, categoría y desbloqueos; devuelve `null` si no hay candidatos. Los cuatro objetos base están siempre disponibles vía `isItemUnlocked` (`kind:'base'`), pero `BASE_UNLOCK_IDS` queda fuera de `UnlockProgressService`: no cuentan ni para los desbloqueos ni para los logros.
- `RunState` guarda `items`, `itemTaken`, `pedestals`, `brokenRocks` y `revealedSecrets`; `RunSave` los serializa y restaura con saneamiento defensivo (listas acotadas, pares clave/id y claves de celda `x,y`). El pedestal de tesoro se elige por seed de sala y se recoge al pisarlo: aplica el efecto, muestra nombre y descripción del JSON en Upheaval, actualiza el Extra HUD y el inventario de «MIS OBJETOS».
- `explodeBomb(run, combat, origin, options)` es pura: daña enemigos en radio ~2 con `stats.damage`, devuelve ids/celdas afectadas, registra rocas rotas en `brokenRocks`, revela secretas adyacentes desde `layout.specials` y abre puertas. `breakRocks` quita la entidad, convierte la celda en suelo y actualiza colisiones y dibujo. `GameScene.useBomb()` orquesta todo y avisa en el HUD.
- `MapScene` muestra el mapa completo con Tab desde `core/minimap/minimap.ts`: solo visitadas y reveladas, con iconos y conexiones, en Upheaval. **No pausa** la partida: el jugador sigue moviéndose y disparando; TAB/ESC lo cierra. Las secretas reveladas se añaden al mismo grafo visual.
- `GameHud` dibuja el Extra HUD arriba al centro, por debajo de la barra de jefe, con un glifo por objeto; `SettingsService.extraHud` lo activa desde Opciones y `MenuList.setLabel` conserva el cursor. `PauseScene` incluye «MIS OBJETOS» con las mismas descripciones del catálogo.
- `OptionsScene` llama a `scene.bringToTop()` en `create()` porque está antes que `GameScene` en `gameConfig` y, si no, la sala pausada sigue renderizando encima del menú. Al volver desde la pausa se vuelve a traer `PauseScene` al frente. El pedestal usa `pedestalArmed`: si el jugador aparece sobre él (spawn 7,4 == centro 7,4), debe alejarse más de 1.5 celdas antes de poder recogerlo, así puede verlo y acercarse en lugar de recogerlo automáticamente.
- Verificado en navegador: pedestal del objeto `3` (CARBOHIDRATOS) en sala de tesoro (sin recogida al aparecer sobre él; recogida tras alejarse y volver, con el cambio de velocidad y el inventario correspondientes), OPCIONES por encima del juego desde pausa y desde menú principal con retorno limpio, bomba con enemigos y rocas, revelación de las dos secretas, mapa Tab con iconos y cierre limpio, pausa con «MIS OBJETOS», toggle de Extra HUD y guardado/restauración de `items`/`itemTaken`/`pedestals`/`brokenRocks`/`revealedSecrets`. Sin errores ni warnings de consola. `npm test` 259/259 ✅, `npm run typecheck` ✅ y `npm run build` ✅ (con el aviso habitual de chunk grande de Phaser).

## Criterio de cierre del editor de salas (forms limpias)

- `src/core/rooms/roomShapes.ts` es la única fuente de verdad de las nueve formas del editor: `ROOM_SHAPE_SPECS` fija ID, etiqueta en español, tamaño y cámara. `1x1` 15x9, `2x2` 29x17, `L` 29x17 con recorte inferior derecho, `2x1` 29x9 («lineal H»), `1x2` 15x17 («lineal V»), `thinH` 15x5, `thinV` 5x15, `corridor` 5x14 y `small` 5x7. No se crean IDs paralelos: las lineales reutilizan los IDs de `DungeonRoomShape`, documentados en `RoomShape`, `DungeonRoomShape` y `expectedGridSize`.
- `RoomView.expectedGridSize`, `expandTemplate` y `createRoomView` usan el mismo catálogo para las nueve formas; `buildShapeGrid` genera borde completo de `#`, interior de `.` y el recorte de `L`. `repeatX`/`repeatY` se derivan de `(size-1)/(pitch)` con pitch 14/8 y las plantillas guardadas a tamaño completo no se duplican. `RoomInstance.defaultActiveCharges` sigue dando 2 cargas a `2x2`/`L` y 1 al resto. `DungeonLayoutGenerator` no se toca: la generación de pisos y su balance quedan intactos.
- El editor ya no expone `meta-width`, `meta-height` ni «Redimensionar». `ROOM_SHAPES` solo ofrece las nueve formas con etiquetas legibles; `applyShape` regenera tamaño y grid al instante, siembra las ranuras canónicas conservando `allowed`/`forceOpen` de la misma posición, recoloca la aparición del jugador si se pierde y limpia la selección.
- `src/core/rooms/doorSlots.ts` centraliza `canonicalDoorSlots`, `isDoorBlocked`, `refreshDoorBlocks` y `effectiveAllowed`. Todas las ranuras existen siempre; doble clic en el marco (o «Alternar puerta») solo alterna entre abierta y cerrada. Una roca/hueco delante la cierra automáticamente; borrarla la reabre; el clic sobre una cerrada por un bloqueador la fuerza. `noBlockDoors` exime a esa entidad. El editor dibuja todas las ranuras (verde/rojo/ámbar discontinuo) y el generador, el sellado y el juego solo usan `effectiveAllowed`.
- `validateRoomTemplate` añade `internal-wall` con el mensaje «La sala no puede tener muros internos; usa rocas/huecos como obstáculos» y `forced-door-blocked` para las puertas forzadas inalcanzables; el Flood Fill ignora las puertas auto-bloqueadas, así que una roca delante de una puerta no impide guardar ni hacer playtest. El editor muestra el error en rojo y deshabilita «Guardar en content/rooms» y «▶ Playtest» mientras haya cualquier error.
- Tests `tests/unit/RoomShapes.test.ts`, `RoomEditor.test.ts`, `RoomView.test.ts`, `RoomTemplate.test.ts`, `RoomExpansionValidation.test.ts` y `FloorGenerator.test.ts` cubren las nueve formas, las posiciones exactas de las ranuras, el toggle de dos estados, el auto-bloqueo/`noBlockDoors`, el sellado y el filtrado de conexiones del generador.
- `npm test`: 259/259 ✅, `npm run typecheck` ✅ y `npm run build` ✅ (solo el aviso habitual de chunk grande de Phaser). Las plantillas incluidas son 11, con `trap-01.json`, `normal-02.json` y `large-2x2-01.json` migrado a 29x17.

## Criterio de cierre del sistema de jefes (Fases 1-5)

- **Pool y determinismo:** `content/bosses/pools.json` mapea la pareja `1-2` a `wishiwashi` y `pidgeot` (peso 1 cada uno). `src/core/boss/bossCatalog.ts` sanea la pool y elige con RNG derivado de `(seed, piso, sala)`; hay un jefe por piso y el ya usado en el piso anterior queda excluido del siguiente. `usedBossIds` se serializa en `RunSave` y sobrevive a guardar/cargar. El piso 2 usa `boss-sotobosque-01.json`, sin fallback al del piso 1. `pradera-guardian` ya no está en los datos.
- **Fases y sprites:** `src/core/boss/bossPhases.ts` deriva `solo`/`school` de `hp/maxHp` con umbral `0,75` (30/40 sigue solo, 29/40 pasa a cardumen) y aplica ×1,1 a la velocidad solo en `kind === 'boss'` (0,9 → 0,99). Los jefes usan PMD (`jefes/wishiwashi`, `jefes/wishiwashi-school`, `jefes/pidgeot`) vía `src/game/config/pmdSprites.ts`, con el círculo de color como fallback si falta la carpeta. Durante el cardumen la barra muestra `Wishiwashi · CARDUMEN` sin tocar `getEnemyStats`.
- **Objetos base:** `content/items/items.json` añade los objetos `5` «PAÑUELO ELECCIÓN» (+0,3 vel) y `6` «CINTA ELECCIÓN» (+1 daño, +0,1 cadencia, −0,3 vel) al pool `boss`, con `effects` ordenados y negativos permitidos. `pickBossItem` excluye objetos ya poseídos; ambos ids están en `BASE_UNLOCK_IDS`, fuera de `UNLOCK_CATALOG`, y no suman progreso ni logros.
- **Recompensa y posiciones:** al despejar la sala de jefe aparecen el pedestal en `(7,6)` y la escalera en `(7,2)`. El pedestal se guarda en `run.pedestals`, reaparece al reanudar, se recoge una sola vez (+100 puntos, anuncio del JSON, Extra HUD y «MIS OBJETOS») y se agota con los dos objetos. No se genera botín genérico en la sala de jefe (D12), pero sí se entregan cargas y se abren puertas.
- **Marcas:** `RunMarks` / `unlockMarkForBoss` siguen sin conectarse y `achievement.first_boss` no se concede. Los ids actuales, incluido `mark.pradera`, permanecen como placeholders inactivos; las marcas se reservan para jefes de historia pendientes de añadir.
- **Documentación y balance:** `README.md` describe pools, fases, sprites, objetos, pedestal y escalera; `docs/BALANCE_JEFES.md` recoge los valores provisionales y su justificación. No se modifica el balance de los enemigos normales ni ninguna stat base.
- **Optimización incluida (O1-O6):** `drawRoom()` idempotente; cachés de sala, colores, HUD, ajustes y minimapa; `map.refresh()` a 4 Hz con firma de dibujo; buffers reutilizados en `applyCombatUpdate()`/`canStand()` y compactación in situ de proyectiles. El listener `RESUME` se da de baja en `SHUTDOWN` y la caché de ajustes se invalida al escribir una opción o al reanudar, sin perder toggles en vivo. Solo hay contadores en `import.meta.env.DEV`; no cambian guardados, cadencia de `updateHud()`, stats, daños, invulnerabilidad ni prioridad de direcciones. Procedimiento y cifras en `docs/PERF_NOTES.md`.
- **QA en navegador:** con seed `12345`, dos runs seguidas dieron `wishiwashi` en piso 1 y `pidgeot` en piso 2, sin repeticiones; tras guardar y reanudar, el objeto del pedestal no se duplicó (`items` y `itemTaken` unchanged, pedestal ausente, escalera activa); con `tears 5,55` se dispararon 12 tiros en 2 s frente a 11 esperados (dentro de un frame de cadencia); consola sin errores.
- `npm test`: **305/305** ✅, `npm run typecheck` ✅ y `npm run build` ✅ (solo el aviso histórico de Phaser >500 kB).

## Criterio de cierre de objetos y sprites (Fases 1-4)

- `ItemDefinition.apiId` es opcional y se valida con el mismo nombre seguro que `spriteFolder`; `POKE_ITEM_SLUGS` actúa como reserva. Los ids `"1"`…`"6"`, textos, efectos, pools y desbloqueos no cambian.
- `itemSpriteUrl.ts` construye la URL directa del PNG de `raw.githubusercontent.com` sin `fetch` a `/api/v2/item/...` ni metadatos remotos; `BootScene` encola las seis texturas `item.<id>` y `addItemIcon()` decide entre sprite y fallback (círculo `C1`/`C2` en pedestal, glifo en Extra HUD, texto sin desplazar en «MIS OBJETOS»).
- Se elimina `PokeApiService` y toda llamada a `pokeapi.co/api`. `src/game/config/pmdSprites.ts` descubre `AnimData.xml` y `<Anim>-Anim.png` en `personajes/`, `enemigos/` y `jefes/` con `import.meta.glob`, usa el frame 0 de `Idle` (o la primera animación) y respeta `FrameWidth`/`FrameHeight`. Título, selector y jefes tienen fallback local; los enemigos sin especie siguen siendo círculos.
- `docs/ITEMS_API.md` recoge ids/slugs, URL directa, convención PMD de tres carpetas, el ejemplo de Pichu y los fallbacks, sin cifras de balance nuevas.
- QA en navegador: con seed `424242` el jefe del piso 1 es `pidgeot` y su sprite PMD cambia a `pmd.jefes.wishiwashi` / `pmd.jefes.wishiwashi-school` al forzar 30/40 y 29/40 HP, sin tocar `bossPhases.ts`; al retirar las carpetas de jefes vuelve el círculo de color. Título con `pmd.personajes.pichu` en frame 0 (32×48 escalado a 144 px de alto) y, sin esa carpeta, el PNG histórico. Los seis sprites de objeto cargan y no hay peticiones a `pokeapi.co/api`, errores ni warnings en consola.
