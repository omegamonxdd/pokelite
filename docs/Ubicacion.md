# Ubicación

Guía para localizar el código de cada sistema. No explica mecánicas: solo indica dónde está cada cosa y qué reglas de capas hay que respetar.

## Tarea frecuente → archivo

| Tarea | Archivo principal |
| --- | --- |
| Añadir o editar una sala | `content/rooms/<id>.json`, `src/back/core/rooms/validateRoomTemplate.ts`, `src/back/core/rooms/roomShapes.ts`, `src/back/core/rooms/RoomLibrary.ts` |
| Cambiar el botín de sala | `src/back/core/loot/RoomClearReward.ts` |
| Cambiar las stats base | `content/characters/characters.json`, `src/back/core/stats/baseStats.ts`, `src/back/core/stats/PlayerStats.ts` |
| Añadir un objeto | `content/items/items.json`, `src/back/core/items/itemCatalog.ts`, `src/back/core/items/applyItem.ts`, `src/back/core/items/pickItem.ts`, `src/front/config/itemTextures.ts` |
| Añadir un jefe | `content/enemies/enemies.json`, `content/bosses/pools.json`, `src/back/core/boss/bossCatalog.ts`, `src/back/core/boss/bossPhases.ts`, `content/rooms/boss-01.json`, `content/rooms/boss-sotobosque-01.json` |
| Tocar el HUD | `src/front/ui/GameHud.ts`, `src/front/ui/hudLayout.ts`, `src/front/ui/theme.ts`, `src/back/core/ui/runDisplay.ts` |
| Tocar los menús | `src/front/scenes/`, `src/front/ui/MenuList.ts`, `src/front/ui/MenuModel.ts`, `src/front/ui/paper.ts`, `src/front/ui/theme.ts` |
| Cambiar el guardado | `src/back/core/save/RunSave.ts`, `src/back/services/SaveService.ts`, `src/back/services/SaveSlotService.ts`, `src/back/config/constants.ts` |
| Cambiar la generación de piso | `src/back/core/dungeon/DungeonLayoutGenerator.ts`, `src/back/core/dungeon/FloorGenerator.ts`, `src/back/core/dungeon/types.ts` |
| Tocar el editor de salas | `tools/editor/editorState.ts`, `tools/editor/main.ts`, `tools/editor/editor.css`, `editor.html`, `vite.config.ts` |
| Cambiar el combate | `src/back/core/combat/RoomCombat.ts`, `src/back/core/combat/bombExplosion.ts` |
| Cambiar la vida | `src/back/core/health/PlayerHealth.ts`, `src/back/core/health/IncomingDamage.ts` |
| Cambiar la semilla o el RNG | `src/back/core/rng/SeededRng.ts`, `src/back/core/save/RunSave.ts` |
| Tocar el minimapa | `src/back/core/minimap/minimap.ts`, `src/front/scenes/MapScene.ts` |
| Tocar la cámara | `src/back/core/camera/ActiveCam.ts`, `src/front/scenes/GameScene.ts` |
| Cambiar controles o escenas | `src/front/config/keys.ts`, `src/front/scenes/GameScene.ts` |
| Tocar sprites PMD | `src/front/config/pmdSprites.ts`, `assets/sprites/personajes/`, `assets/sprites/enemigos/`, `assets/sprites/jefes/` |
| Tocar el playtest del editor | `src/front/playtest/playtestRoom.ts`, `src/front/scenes/PlaytestScene.ts`, `src/front/scenes/BootScene.ts` |

## Árbol resumido

```text
src/
  back/
    config/            constantes, claves de localStorage
    core/
      boss/ camera/ characters/ combat/ dungeon/ health/ input/
      items/ loot/ minimap/ progress/ progression/ rooms/ rng/
      save/ sprites/ stats/ ui/
    services/          guardado, ajustes, desbloqueos, racha
  front/
    config/            Phaser, teclas, texturas, sprites PMD
    playtest/          puente de la sala de prueba
    scenes/            Boot, Title, SaveSlots, MainMenu, Options,
                       CharacterSelect, Game, Pause, Death, Victory,
                       Map, Playtest
    styles/            font.css
    ui/                HUD, menús, papel, tipografía
tools/editor/          editor de salas
content/               bosses, characters, enemies, items, rooms
tests/unit/            Vitest
assets/                fonts, sprites, ui
docs/                  esta documentación
```

## Reglas de capas

- Dependencias permitidas: `tools → front → back`. `tools` puede importar de ambos; `front` importa `back`; `back` nunca importa `front` ni `tools`.
- `src/back` no importa Phaser. `@back/core` es lógica pura y `src/back/services` solo toca almacenamiento y DOM cuando corresponde.
- `content/` son datos, no código. `assets/` son binarios. `tests/unit/` prueba lógica pura.
- Los alias se declaran a la vez en `tsconfig.json` y `vite.config.ts`.

## Trampas que rompen el build en silencio

- El glob de `content/rooms` es relativo: `import.meta.glob('../../../../content/rooms/*.json')` en `src/back/core/rooms/bundledRooms.ts`. No acepta `@content/`; si se cambia a alias, la librería queda vacía.
- Los `url()` de `src/front/styles/font.css` son relativos a `src/front/styles/` (`../../../assets/fonts/...`). Un alias o una ruta absoluta rompe las fuentes.
- Los alias solo valen para imports. No funcionan en `import.meta.glob`, `new URL()`, `url()`, rutas de `fs` ni claves de `localStorage`.
- El glob de sprites PMD usa la ruta absoluta de Vite `/assets/...`, no un alias.
- Añadir un JSON a `content/rooms/` basta para incluirlo; no hay registro que actualizar. Un id repetido hace fallar `RoomLibrary` al arrancar.
- `POST /__room-editor/save` solo existe en `configureServer` de `vite.config.ts`; en `dist/` no está disponible.
- `npm run build` ejecuta `tsc --noEmit`; `npm run typecheck` es la comprobación rápida antes de tocar rutas o tipos.
