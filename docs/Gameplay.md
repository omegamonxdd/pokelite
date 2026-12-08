# Gameplay

Resumen de la run y de los sistemas que la sostienen. La estructura de plantillas, generación y render se documenta en `docs/Salas.md`.

## Bucle de run

Inicio de run (personaje, semilla y ranura) → seis pisos con salas conectadas de combate y tesoro → jefe de piso elegido al azar dentro de la pool de su pareja → escalera → victoria tras el sexto piso, o muerte. La navegación la orquesta `src/front/scenes/GameScene.ts`; el grafo sale de `src/back/core/dungeon/DungeonLayoutGenerator.ts` y los tiles de `src/back/core/dungeon/FloorGenerator.ts`; la escalera y la condición de descenso están en `src/back/core/progression/stairs.ts`.

## Sistemas

| Sistema | Qué hace | Archivo |
| --- | --- | --- |
| Combate de sala | Enemigos, jefes, trampas y hierba alta. Las puertas se bloquean hasta despejar la sala o usar una bomba; las trampas dañan pero no cuentan para el despeje, y los disparos cortan las hojas de hierba. Los enemigos pueden ser cuerpo a cuerpo (daño por contacto), de rango (proyectiles) o invocadores (crean crías). | `src/back/core/combat/RoomCombat.ts`, `src/back/core/rooms/RoomView.ts` |
| Disparo y stats | Dirección de disparo y proyectiles con vida ligada al rango. `PlayerStats` es la fuente única para movimiento y disparo. | `src/back/core/combat/RoomCombat.ts`, `src/back/core/stats/baseStats.ts`, `src/back/core/stats/PlayerStats.ts` |
| Vida por medias corazones | Hasta doce corazones en dos filas de seis. Corazones rojo, de alma, negro, eterno y roto. El daño consume negro, luego alma y luego rojo; consumir un corazón negro provoca una explosión y el roto reduce la capacidad. Cada golpe normal quita media vida; en difícil, desde el piso 7 quita una vida entera. El daño especial tiene su propia cantidad y no depende de dificultad ni piso. Un corazón rojo solo se recoge si queda un contenedor libre, y con los doce corazones ocupados ningún corazón se recoge: el pickup permanece en el suelo. | `src/back/core/health/PlayerHealth.ts`, `src/back/core/health/IncomingDamage.ts`, `src/back/core/loot/RoomClearReward.ts` |
| Bombas | Se plantan y detonan a los 2 s. La explosión ocupa 3x3, daña, rompe rocas, canjea las recompensas ocultas y revela salas secretas. | `src/back/core/combat/RoomCombat.ts`, `src/back/core/combat/bombExplosion.ts`, `src/front/scenes/GameScene.ts` |
| Activo y cartas | El activo solo se usa con las cargas llenas y golpea a toda la sala; la carta cura o entrega una carga. | `src/back/core/combat/RoomCombat.ts` |
| Botín de sala | Nada, carta, moneda, corazón, corazón de alma, llave, bomba o cofre. La suerte y la dificultad influyen; se hace una tirada por sala. Cada hoja de hierba alta cortada tira su propio botín: 2,5 % corazón rojo, 5 % moneda y 1 % corazón azul. | `src/back/core/loot/RoomClearReward.ts` |
| Cofres | Cada tipo de cofre define sus resultados en `content/chests/chests.json`. El Gimmighoul dorado reparte 40 % una carta, 40 % de 2 a 4 monedas, bombas o llaves y 20 % un objeto. El botín cae al suelo alrededor del cofre; el objeto se queda flotando encima hasta que el jugador se aleja y vuelve a pasar. | `src/back/core/loot/chestCatalog.ts`, `content/chests/chests.json`, `src/front/scenes/GameScene.ts` |
| Objetos pasivos | Catálogo por pools y categorías, con efectos de contenedor o de stats. La elección es determinista por semilla y un objeto que ya apareció no vuelve a salir en la run. | `src/back/core/items/itemCatalog.ts`, `src/back/core/items/applyItem.ts`, `src/back/core/items/pickItem.ts` |
| Pedestal de jefe | Objeto del pool `boss` sin repetir, disponible solo tras despejar y persistido por sala. | `src/back/core/items/pickItem.ts`, `src/front/scenes/GameScene.ts` |
| Jefes por pareja de pisos | Pool por pareja de pisos, exclusión del jefe ya visto en la pareja y fases de forma solo/cardumen. | `src/back/core/boss/bossCatalog.ts`, `src/back/core/boss/bossPhases.ts` |
| Salas y pisos | Seis pisos con pools de salas por pareja, mapa conectado, tesoro del segundo piso con llave, escalera que desciende y victoria tras el sexto piso. | `src/front/scenes/GameScene.ts`, `src/back/core/dungeon/FloorGenerator.ts` |
| HUD y opciones | Reloj, minimapa, pausa, cámara activa, HUD de hallazgos/objetos y audio. | `src/front/scenes/GameScene.ts`, `src/front/ui/GameHud.ts`, `src/back/services/SettingsService.ts` |
| Semilla determinista | Pisos, botín y pedestales reproducibles; la run guarda la semilla. | `src/back/core/save/RunSave.ts`, `src/back/core/loot/RoomClearReward.ts`, `src/back/core/items/pickItem.ts` |

## Contenido actual

Solo se listan nombres; los valores concretos viven en `content/` y no se fijan en esta documentación.

- **Personajes jugables:** Pichu (`content/characters/characters.json`).
- **Jefes:** Wishiwashi y Pidgeot, presentes en las pools `1-2`, `3-4` y `5-6` (`content/bosses/pools.json`, `content/enemies/enemies.json`).
- **Enemigos:** Makuhita, cuerpo a cuerpo, con sprites PMD de caminar y desmayarse (`content/enemies/enemies.json`, `assets/sprites/enemigos/makuhita/`). El modelo de combate admite además arquetipos de rango (proyectiles) e invocador (crías), listos para futuras variantes.
- **Objetos:** HP UP, PROTEINA, CARBOHIDRATOS, PP UP, PAÑUELO ELECCIÓN y CINTA ELECCIÓN; pools `treasure` y `boss` (`content/items/items.json`). Las pools `secret`, `chest`, `shop`, `pactArceus` y `pactGiratina` están definidas para contenido futuro.

## Persistencia

| Clave de `localStorage` | Contenido | Archivo |
| --- | --- | --- |
| `pokeisaac.slot.1`, `pokeisaac.slot.2`, `pokeisaac.slot.3` (respaldo `pokeisaac.save`) | Run en curso serializada. | `src/back/services/SaveSlotService.ts`, `src/back/core/save/RunSave.ts` |
| `pokeisaac.settings` | Cámara activa, HUD de hallazgos, audio y HUD de objetos. | `src/back/services/SettingsService.ts` |
| `pokeisaac.unlocks` | Logros, objetos, personajes y marcas de jefes finales. Los objetos base no cuentan. | `src/back/services/UnlockProgressService.ts`, `src/back/core/progress/RunMarks.ts` |
| `pokeisaac.winStreak` | Victorias consecutivas. | `src/back/services/WinStreakService.ts` |

`RunSave` guarda seed, personaje, piso, sala, salas visitadas, vida, stats, inventario, botín, jefes usados, pedestales, rocas, hierba cortada, secretos, tiempo y puntuación de la run. `CONTINUAR` solo se habilita con un `runState` serializado; los pisos se regeneran desde la seed. Al morir o ganar se limpia la ranura, y la partida no se guarda frame a frame.

## Controles

| Acción | Tecla |
| --- | --- |
| Mover | WASD |
| Disparar | Flechas |
| Usar bomba | E |
| Usar carta | Q |
| Usar activo | ESPACIO |
| Abrir mapa | TAB |
| Pausa | ESC |

En menús: flechas para navegar, ENTER o ESPACIO para confirmar y ESC para volver.

## Pendientes no implementados

- Los jefes finales `pradera-guardian`, `sotobosque-guardian` y `pokeisaac-final` solo existen como marcas previstas en `src/back/core/progress/RunMarks.ts`; no están en `content/enemies/enemies.json`.
- `character.test` y `character.shadow` figuran en el catálogo de desbloqueos de `src/back/services/UnlockProgressService.ts`, pero `content/characters/characters.json` solo contiene a Pichu.
- `trinket` está reservado y siempre es nulo: el sistema de trinkets no existe.
