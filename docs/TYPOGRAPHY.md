# Tipografía

El juego usa **cuatro roles de tipografía**, todos con fuentes libres. Las dos
fuentes internas de *The Binding of Isaac* (**Team Meat Font** y **Luamini**)
tienen copyright y **no se usan**: se sustituyen por alternativas libres.

La configuración central está en `src/game/ui/typography.ts`, los `@font-face`
en `src/styles/font.css` y la generación de atlas en `src/game/ui/fontAtlas.ts`.
Cada rol tiene su propio atlas de glifos; `drawPixelText` / `PixelLabel`
seleccionan el atlas con la opción `font`.

| Rol | Uso | Fuente | Origen / licencia | Archivo |
| --- | --- | --- | --- | --- |
| `body` | Menús principales, selector de personaje, descripciones de objetos, notas y textos de lectura general | **IsaacSans** | Recreación fan-art (MyScriptFont.com). Uso personal / fan-art; distribuida por WebFontFree bajo CC BY 4.0 con obligación de crédito | `assets/fonts/IsaacSans.ttf` |
| `display` | Logotipo, títulos de piso y avisos grandes al recoger objetos | **Upheaval** | Brian Kent (Ænigma Fonts), freeware (personal y comercial) | `assets/fonts/upheavtt.ttf` |
| `counter` | Monedas, bombas, llaves, reloj, puntos y etiquetas pequeñas del HUD | **PF Tempesta Seven** | Yusuke Kamiyamane, freeware (personal y comercial) | `assets/fonts/pf_tempesta_seven.ttf` |
| `stat` | Números diminutos del Found HUD (VEL, CADENCIA, DANO, RANGO, DISP, SUERTE) | **PF Tempesta Seven** | Igual que `counter`, pero rasterizada a 16 px (retícula de 8 px) | `assets/fonts/pf_tempesta_seven.ttf` |

## Por qué estas fuentes

- **Team Meat Font** fue dibujada a mano por el equipo de desarrollo para el
  juego. No se usa en proyectos externos. Su alternativa es **IsaacSans**,
  gratuita para uso personal o fan-art, que conserva la estética indie
  manuscrita en menús y textos generales.
- **Upheaval** es gratuita y de uso libre; es la fuente ya incluida en el
  proyecto y la que mejor encaja con el logotipo y los carteles grandes.
- **PF Tempesta Seven** es freeware para cualquier proyecto; sirve para los
  contadores de recursos y, a tamaño muy pequeño, para las stats laterales.
- **Luamini** es interna del motor de Isaac y solo es libre para mods o
  contenido derivado. No se usa: se sustituye por PF Tempesta Seven reducida.

## Cómo funciona

1. `src/styles/font.css` registra los tres TTF como familias CSS.
2. `BootScene` los precarga con Phaser y llama a `buildAllFontAtlases()`, que
   espera a `document.fonts` y rasteriza cada fuente a su retícula.
3. Upheaval y Tempesta usan muestreo `point` (bloques cuadrados); IsaacSans se
   rasteriza a 20 px y sin reducir (`downsample: 1`) para que los menús se lean
   correctamente y no se pierdan sus trazos finos. El muestreo `coverage` conserva
   los trazos al promediar cada píxel de la retícula.
4. El atlas guarda un mapa de `fallback`: si una fuente no tiene un acento, cae
   a la letra base (É → E) en vez de dibujar `?`.
5. Cada texto del juego pasa `font: 'body' | 'display' | 'counter' | 'stat'` a
   `drawPixelText` o `PixelLabel`. Si no se indica, se usa `display`.

## Créditos

IsaacSans se distribuye desde [WebFontFree](http://www.webfontfree.com) bajo
CC BY 4.0. Se agradece conservar el enlace en cualquier redistribución:

> Fonts made from [Web Font Free](http://www.webfontfree.com) is licensed by CC BY 4.0

Los textos de licencia originales están en `assets/fonts/IsaacSans-LICENSE.txt`
y `assets/fonts/upheaval.txt`.
