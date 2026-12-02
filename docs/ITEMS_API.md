# Objetos y sprites (sin API en runtime)

Este documento describe de dónde salen los sprites de objetos y Pokémon, y qué
fallback se usa cuando un archivo no está disponible. **No fija cifras de
balance**: nombres, textos, efectos, pools y desbloqueos siguen viviendo en
`content/items/items.json` y se ajustarán en futuras pasadas.

## 1. Objetos de pedestal

`content/items/items.json` es la fuente única de los seis objetos. Sus ids son
cadenas numéricas `"1"`…`"6"`; el slug inglés solo se usa para construir la URL
del sprite.

| id local | Nombre en juego | `apiId` | URL del sprite |
| --- | --- | --- | --- |
| `1` | HP UP | `hp-up` | `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/hp-up.png` |
| `2` | PROTEINA | `protein` | `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/protein.png` |
| `3` | CARBOHIDRATOS | `carbos` | `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/carbos.png` |
| `4` | PP UP | `pp-up` | `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/pp-up.png` |
| `5` | PAÑUELO ELECCIÓN | `choice-scarf` | `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/choice-scarf.png` |
| `6` | CINTA ELECCIÓN | `choice-band` | `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/choice-band.png` |

- `src/core/items/itemSpriteUrl.ts` expone `ITEM_SPRITE_BASE` y
  `itemSpriteUrl(itemId)`. La función es pura: resuelve `apiId` y, si falta,
  cae en `POKE_ITEM_SLUGS`; un id desconocido o un slug inválido devuelve
  `null`. No hay `fetch`, ni consulta a `/api/v2/item/...`, ni nombres,
  `flavor_text_entries`, `sprites.default` ni caché en `localStorage`.
- **No se consulta `pokeapi.co/api`.** Solo se descarga el PNG estático de
  `raw.githubusercontent.com`, que responde con CORS abierto.
- `src/game/config/itemTextures.ts` encola las seis texturas (`item.<id>`) en
  `BootScene.preload()`. `addItemIcon()` centraliza la creación de la imagen y
  devuelve `null` si la textura no existe.
- Fallbacks, sin textura rota:
  - **Pedestal:** se dibuja el círculo original con `C1`/`C2`.
  - **Extra HUD:** glifo de categoría.
  - **Pausa → «MIS OBJETOS»:** la línea de texto queda en su `x` original.
- Los ids `"1"`…`"6"`, los textos y los efectos no cambian al editar `apiId`.

## 2. Pokémon: convención PMD Collab

Título, selector de personaje, enemigos con especie y jefes usan sprites de
**PMD Collab**. El usuario copia las carpetas a mano; no hay descarga
automática desde el juego.

```text
assets/sprites/
  personajes/<slug>/AnimData.xml
  personajes/<slug>/<Anim>-Anim.png
  personajes/<slug>/<Anim>-Offsets.png
  personajes/<slug>/<Anim>-Shadow.png
  enemigos/<slug>/...
  jefes/<slug>/...
```

- Ejemplo real: `C:\Users\omegamon\Desktop\Pichu_Sprites` se copia a
  `assets/sprites/personajes/pichu/`. `AnimData.xml` declara `FrameWidth`,
  `FrameHeight` y `Duration` por animación (`Walk` = 32×48, `Attack` = 72×80).
- `src/game/config/pmdSprites.ts` lee `AnimData.xml` con `import.meta.glob`
  (`?raw`) y carga `<Anim>-Anim.png` como spritesheet con
  `load.spritesheet(key, url, { frameWidth, frameHeight })`. La clave es
  `pmd.<kind>.<slug>`; para imágenes estáticas se usa el **frame 0** de `Idle`
  o, si no existe, de la primera animación. Las capas `-Offsets` y `-Shadow` se
  ignoran en esta entrega.
- Carpetas de personajes: `eevee`, `pikachu`, `bulbasaur`, `charmander` (según
  `spriteFolder`). Jefes: `wishiwashi`, `wishiwashi-school` y `pidgeot`,
  derivados de `sprite.species` / `sprite.forms`.
- Los enemigos genéricos sin `spriteFolder` siguen siendo círculos.

### Fallbacks

| Caso | Comportamiento |
| --- | --- |
| Falta la carpeta o el PNG | Se mantiene el dibujo anterior: PNG histórico en el título, retrato/círculo de reserva en el selector y círculo de color en jefes. |
| Falta una animación | Se usa `Idle`; si tampoco existe, la primera declarada. |
| `FrameWidth`/`FrameHeight` inválidos | La especie se ignora y no se encola. |
| Nombre de carpeta inseguro | Se descarta con `isSafeSpriteName`; nunca se construye una ruta arbitraria. |

En todos los casos el juego arranca sin texturas rotas, sin errores de consola y
sin peticiones a `pokeapi.co`.
