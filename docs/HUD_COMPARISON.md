# Comparativa de HUD: Pokeisaac vs. The Binding of Isaac: Repentance

Objetivo: conservar la **distribución funcional** del HUD de Repentance y sustituir
únicamente los iconos por equivalentes Pokémon, de modo que ambos pixel art se lean
como un mismo juego. La resolución lógica es `640x360` en los dos casos.

## Fuentes de la comparación

- [HUD — Binding of Isaac: Rebirth Wiki (wiki.gg)](https://bindingofisaacrebirth.wiki.gg/wiki/HUD):
  posiciones de corazones, mapa, slots, consumibles, indicadores, Extra HUD y Found HUD,
  además de las novedades marcadas como *in Repentance*.
- [Health — wiki.gg](https://bindingofisaacrebirth.wiki.gg/wiki/Health): hasta doce
  espacios en **dos filas de seis**, orden de los tipos de corazón y medias vidas.
- [Attributes — wiki.gg](https://bindingofisaacrebirth.wiki.gg/wiki/Attributes): escala de
  pips 0–7 de la pausa y unidades del Found HUD de Repentance (lágrimas por segundo y
  rango en baldosas).
- Capturas de referencia: `Binding_of_Isaac_Rebirth_HUD.png` de la wiki (anotada) y
  capturas de la tienda de Steam (app 250900) para comprobar la posición exacta de
  corazones, barra de jefe y slot de carta. La distribución básica del HUD se mantiene
  en Repentance; las diferencias del DLC se enumeran en la tabla.

## Mapa de pantalla

```text
REPENTANCE (referencia)            POKEISAAC (unificado)
┌──────────────────────────┐       ┌──────────────────────────┐
│   TIME 00:02:49  SCORE   │       │   TIME 00:02:49  SCORE   │
│ CARGA ACTIVO CORAZONES   MAPA │       │ CARGA POKÉBALL CORAZONES MAPA │
│ MONEDA BOMBA LLAVE            │       │ MONEDA BOMBA LLAVE            │
│ HARD                          │       │ HARD / CAM                    │
│ VEL / CADENCIA / DANO ...     │       │ VEL / LÁGR / DAÑO ...         │
│      NOMBRE DEL JEFE          │       │      NOMBRE DEL JEFE          │
│      ███████░░░░░             │       │      ███████░░░░░             │
│   ==== ANUNCIO DE ITEM ====   │       │   ==== ANUNCIO DE ITEM ====   │
│ TRINKET     PISO I      CARTA │       │   BAYA    ENTRADA I    ? CARTA│
└──────────────────────────┘       └──────────────────────────┘
```

## Comparación elemento por elemento

| Elemento | Isaac Repentance | Pokeisaac antes | Pokeisaac ahora |
| --- | --- | --- | --- |
| Corazones | Arriba a la izquierda, a la derecha del activo; hasta 12 en 2 filas de 6; rojo → eterna → alma → negra → rota | Abajo a la izquierda, en una sola fila; alma y negra delante de las rojas | **Arriba a la izquierda, 2×6**; orden rojo → eterna → alma → negra → rota; medias vidas y colores de Repentance |
| Objeto activo | Arriba a la izquierda; barra verde segmentada a su izquierda (1–6 cargas) | Igual, con icono Pokéball | Igual; Pokéball roja/blanca como identidad Pokémon |
| Consumibles | Monedas, bombas y llaves bajo el activo, con icono y número | Igual, número con `Courier New` | Igual, número con **Upheaval** |
| Indicadores | Bajo los consumibles (`HARD`, desafíos, logros desactivados…) | `HARD` bajo el minimapa | **`HARD`/`CAM` bajo las llaves**, como en Isaac |
| Trinket | Esquina inferior izquierda | Abajo a la izquierda, pero pegado a los corazones | Abajo a la izquierda, como **baya/Nutrae** |
| Carta / píldora | Esquina inferior derecha; `???` si está vacío | Igual, con `?` y contador | Igual, dibujado con Upheaval y contador dentro del marco |
| Minimap | Arriba a la derecha; sala actual centrada y conexiones; iconos de salas especiales y maldiciones bajo el mapa | Arriba a la derecha, centrado y con conexiones | Sin cambios en la posición; **faltan iconos de maldiciones/mapeo** (no hay sistema aún) |
| Barra de jefe | Arriba en el centro, con el nombre del jefe sobre la barra segmentada | No existía | **Añadida**: nombre + barra roja segmentada desde `RoomCombat` |
| Found HUD | Bajo el contador de llaves; `VEL`, `CADENCIA` (disparos/seg), `DANO`, `RANGO` (baldosas), `DISP`, `SUERTE`; en Repentance también probabilidades de diablo/ángel/planetario | Bajo las llaves, seis stats, con `Courier New` | Bajo las llaves, seis stats, **Upheaval**; probabilidades aún pendientes |
| Tipografía | Font bitmap pixelado | `Courier New` 10–12 px (antialiasing) | **Upheaval** (Ænigma Fonts), desde `assets/fonts/upheavtt.ttf`; se rasteriza en `src/game/ui/fontAtlas.ts` |
| Reloj | `TIME` arriba al centro y en el mapa ampliado | No existía | **Añadido**: `TIME HH:MM:SS`, guardado en la partida; el contador de puntos se ha eliminado |
| Nombre del piso | Cartel inferior (`BASEMENT II`, `THE VOID`) | No existía | **Añadido**: `ENTRADA I` / `SOTOBOSQUE II` con banda oscura; el mapa añade una frase de pie |
| Anuncio de objeto | Banda ancha con nombre y descripción | Texto dorado pequeño mezclado con el botín | **Separado**: los objetos usan banda roja de dos lineas; el botín sigue siendo texto pequeno |
| Minimap | Recuadro con marco y sala actual resaltada | Fondo translúcido sin marco | **Marco gris**: sala actual con punto blanco y conexiones sobre fondo oscuro |
| Found HUD | Texto coloreado por stat | Texto monocromo con icono de color | **Texto coloreado** con la misma paleta que el icono |
| Papel de menús | Notas de papel con chinchetas en menú, pausa y selección | Paneles oscuros y caja de PC | **Notas de papel** (`ui/paper.ts`) en menús, pausa, selección y fin de run; la caja PC se conserva solo como identidad temática en el selector |
| Curse of the Unknown / Lost | Oculta corazones / mapa | No existe | Sin cambios |
| Corazones podrido, hueso, moneda | Propios de Repentance | No existen | Sin cambios; el modelo `PlayerHealth` solo tiene rojo, eterna, alma, negra y rota |

## Decisiones de unificación

1. **La estructura manda, el tema decora.** Se mantienen las coordenadas relativas de
   Repentance (activo + corazones arriba a la izquierda, mapa arriba a la derecha, baya
   abajo a la izquierda, carta abajo a la derecha). Solo cambian los dibujos: Pokéball,
   baya y paleta Pokémon en los corazones.
2. **Dos filas de seis corazones.** Aunque caben doce en una fila de 640 px, Repentance
   usa dos filas de seis; respetarlo hace que el HUD se reconozca al instante. El orden
   de dibujo sigue al de Repentance y el drenaje sigue siendo el de `PlayerHealth`.
3. **Un solo font para todo el HUD.** Se usa Upheaval (Ænigma Fonts), un font
   bitmap pixelado distribuido como TTF. Se rasteriza una sola vez en el arranque
   y se reduce a media retícula; así el HUD, los avisos, la barra del jefe y las
   pistas de control del suelo comparten el mismo pixel art sin depender de la red.
4. **La barra de jefe se deriva del combate real**, no de un valor maqueta: `GameScene`
   toma el `Combatant` de tipo `boss` vivo de `RoomCombat` y actualiza el HUD cuando
   cambia su HP.
5. **Posiciones centralizadas.** `src/game/ui/hudLayout.ts` es la única fuente de
   verdad de coordenadas y del orden de corazones, con tests unitarios.

## Verificación

- `npm run typecheck` y `npm run build`: correctos (solo el aviso de chunk grande de Phaser).
- Comprobación visual en navegador (`npm run dev`): menú, selector, partida, mapa y
  pausa revisados con las capturas de `Referencias hud`; sin errores en consola.
- `npm test`: 210/218 pasan. Los 8 fallos son **preexistentes** y no dependen de la UI:
  hay una divergencia entre los valores del personaje `test` en
  `content/characters/characters.json` y los que esperan `BASE_PLAYER_STATS`
  y los tests. Las cifras concretas son provisionales y se unificarán al ajustar
  el balance; ver la nota de balance en `README.md`.

## Pendiente para una unificación total

- Iconos de maldiciones y efectos de mapa bajo el minimapa.
- Extra HUD de objetos pasivos recientes (iconos reales, hoy son glifos de categoria).
- Probabilidades de diablo/ángel/planetario en el Found HUD.
- Corazones podridos, de hueso y de moneda cuando el modelo de vida los incorpore.
- Modos `GREED` / `GREEDIER` del selector (solo se anuncia `PRÓXIMAMENTE`; el
  generador de pisos solo soporta `normal` y `hard`).
- Resolver la diferencia de stats del personaje `test` indicada arriba.
