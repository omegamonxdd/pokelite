# Prompt por fases — Objetos: sprite directo + PMD Collab para Pokémon

> **Modo de uso:** ejecutar **una fase a la vez**. Al terminar cada fase, reportar
> qué se cambió, qué tests se añadieron y si `npm test` / `npm run typecheck`
> siguen en verde. **No implementar todas las fases de golpe.**
>
> **Regla de oro:** para los objetos **solo se necesita el sprite** y se arma la
> URL directamente a partir del nombre inglés conocido: **cero peticiones a la
> API**, cero metadatos textuales, cero script de sincronización. PMD Collab es
> solo para Pokémon. Las reglas de juego siguen en los JSON de `content/`.

---

## 0. Contexto actual (leer antes de empezar)

- `PokeApiService` (`src/game/services/PokeApiService.ts`) solo consulta
  `/pokemon/{id}`: Pichu del título (`TitleScene`, id 172), retratos del selector
  (`CharacterSelectScene`, `character.sprite`) y sprites de jefes
  (`GameScene.getBossSprite`). Timeout 4 s, caché en `localStorage`, fallback
  silencioso. Se elimina en la Fase 4.
- `content/items/items.json` es la fuente de verdad de los 6 objetos de pedestal.
  Sus ids son numéricos `"1"`…`"6"` en orden (cadenas para conservar el tipo
  `string` de catálogo y guardado). Contienen `name`/`description` en español,
  `category` (1|2), `pools`, `effect`/`effects` y `unlock`. **No** se consulta
  texto desde ninguna API: los textos locales son los que ve el jugador.
- `GameScene.drawPedestal()` dibuja el objeto como un **círculo con `C1`/`C2`**;
  es el fallback cuando no hay sprite. Los pickups de botín siguen siendo
  círculos con `LOOT_COLORS`.
- `src/game/config/gameConfig.ts` ya tiene `pixelArt: true`, así que los sprites
  se ven con `image-rendering: pixelated` sin trabajo extra.
- `assets/sprites/` contiene `pichu.png`, `electric_mouse.png`, `fire_boss.png`,
  `berry.png`, `relic.png`, `tm_disc.png`. Convención del repo: importar PNG con
  Vite (`BootScene`: `import pichuUrl from '../../../assets/sprites/pichu.png'`).
- `content/characters/characters.json`: 4 personajes con `sprite` numérico
  (133 = Eevee, 25 = Pikachu, 1 = Bulbasaur, 4 = Charmander).
  `content/enemies/enemies.json`: 4 enemigos genéricos sin especie
  (`slime-l1`, `bug-l1`, `slime-l2`, `bug-l2`) y 2 jefes con
  `sprite.species` 746 (Wishiwashi) y 18 (Pidgeot), más `wishiwashi-school`.

### URL del sprite del objeto (sin fetch previo)

Host y ruta correctos (el `https://githubusercontent.com` del ejemplo es un
marcador de posición, no una URL válida):

```text
https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/<slug>.png
```

| id local | Nombre en juego | slug inglés (`apiId`) | URL resultante |
| --- | --- | --- | --- |
| `1` | HP UP | `hp-up` | `.../items/hp-up.png` |
| `2` | PROTEINA | `protein` | `.../items/protein.png` |
| `3` | CARBOHIDRATOS | `carbos` | `.../items/carbos.png` |
| `4` | PP UP | `pp-up` | `.../items/pp-up.png` |
| `5` | PAÑUELO ELECCIÓN | `choice-scarf` | `.../items/choice-scarf.png` |
| `6` | CINTA ELECCIÓN | `choice-band` | `.../items/choice-band.png` |

- `carbs` ≠ `carbos`; el objeto `5` es `choice-scarf` (+velocidad) y el `6` es
  `choice-band` (+daño). `choice-specs` no se usa.
- No se lee `/api/v2/item/...`: ni nombres, ni `flavor_text_entries`, ni
  `sprites.default`, ni caché en `localStorage`. Solo la URL construida.
- `raw.githubusercontent.com` responde con CORS abierto, así que Phaser puede
  cargar la textura directamente. Si falla la carga, se conserva el círculo.

### Convención PMD Collab (solo Pokémon)

- Tres subcarpetas: `assets/sprites/personajes/<slug>/`,
  `assets/sprites/enemigos/<slug>/` y `assets/sprites/jefes/<slug>/`.
- Cada carpeta de especie trae `AnimData.xml` y, por animación, tres PNG:
  `<Anim>-Anim.png`, `<Anim>-Offsets.png` y `<Anim>-Shadow.png`.
- Ejemplo real: `C:\Users\omegamon\Desktop\Pichu_Sprites` (35 animaciones;
  `AnimData.xml` declara `FrameWidth`/`FrameHeight` y `Duration` por animación:
  `Walk` = 32×48, `Attack` = 72×80). El usuario copia las carpetas a mano.

---

## 1. Decisiones (leer ANTES de la Fase 1)

| # | Decisión | Estado |
|---|---|---|
| A1 | ¿Sustituir el uso de `/pokemon` (título, retratos y jefes) por sprites locales? | **RESUELTO: sí.** Fase 4 obligatoria: se elimina el cliente `/pokemon`. |
| A2 | ¿Metadatos en runtime o congelados? | **ANULADO.** No se consultan metadatos: solo se construye la URL del sprite. |
| A3 | ¿Qué texto ve el jugador? | **RESUELTO:** `name`/`description` de `items.json`. Ningún texto viene de una API. |
| A4 | ¿Incluir consumibles? | **RESUELTO: no.** Solo los 6 objetos de pedestal. |
| A5 | ¿Dónde van los sprites? | **RESUELTO:** PMD Collab solo para Pokémon, en `personajes/`, `enemigos/` y `jefes/`. Los sprites de objetos se cargan por URL directa de PokeAPI, sin copiarlos al repo. |
| A6 | ¿Si falta un sprite? | **RESUELTO:** se mantiene el dibujo actual (círculo + `C1`/`C2` en pedestal; retrato/círculo de reserva en personajes/jefes), sin textura rota ni petición extra. |
| A7 | ¿Script `items:sync` / caché congelada? | **ANULADO** por la instrucción posterior: no hay API, ni script, ni JSON de metadatos. |
| A8 | ¿Eliminar `getPokemonSprites` / `getBossSprite` / `getFeatured`? | **RESUELTO: sí**, en la Fase 4, con sus llamadas en las tres escenas. |
| A9 | ¿Qué significa «sprites de 4ª a 7ª generación» para los objetos? | **RESUELTO: no aplica.** Solo importa que sea el sprite del juego; se usa el PNG del repositorio de sprites por slug inglés, sin consultar la API. |
| A10 | ¿Formato de los ids de objeto? | **RESUELTO:** ids numéricos `"1"`…`"6"` en orden. El slug inglés se guarda aparte en `apiId`. |

---

## 2. Fase 1 — Contrato: `apiId` y carpetas PMD

**Prompt:**

> Amplía `ItemDefinition` en `src/core/items/itemCatalog.ts` con un campo
> **opcional** y retrocompatible: `apiId?: string` = el slug inglés del sprite
> (`hp-up`, `protein`, `carbos`, `pp-up`, `choice-scarf`, `choice-band`). Valida
> que sea `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`. No añadas campos de sprite local ni
> de texto remoto. Un valor inválido se ignora sin romper el catálogo;
> documenta la regla en un test.

> Añade `apiId` a los 6 objetos de `content/items/items.json` según la tabla de
> la sección 0, conservando los ids `"1"`…`"6"`. Crea
> `src/core/items/pokeItemSlugs.ts` con
> `POKE_ITEM_SLUGS: Readonly<Record<string, string>>` como fuente única del
> mapeo (clave = id local `"1"`…`"6"`, valor = slug), usado como reserva cuando
> `apiId` falte. **No cambies** nombres, descripciones, efectos, pools ni
> `unlock`.

> Añade `spriteFolder?: string` a los tipos de personaje y enemigo con la misma
> validación de nombre seguro. Valores propuestos: `eevee`, `pikachu`,
> `bulbasaur`, `charmander`. Los jefes derivan su carpeta de
> `sprite.species` / `forms` (`wishiwashi`, `wishiwashi-school`, `pidgeot`) y
> los enemigos genéricos se dejan sin carpeta hasta recibir especie (A6).

> Crea las tres carpetas PMD (`assets/sprites/personajes/`, `enemigos/`,
> `jefes/`), cada una con un `README.md` que indique procedencia «PMD Collab
> (copia manual)», convenio `<slug>/<Anim>-Anim.png`, `<Anim>-Offsets.png`,
> `<Anim>-Shadow.png` y `AnimData.xml`, y el ejemplo
> `C:\Users\omegamon\Desktop\Pichu_Sprites`. No crees carpetas de sprites de
> objeto: esas imágenes se cargan por URL.

> Tests: los 6 objetos conservan ids, textos y efectos; `apiId` se parsea; un
> slug inválido se rechaza; el mapa acierta para `"3"` → `carbos`, `"5"` →
> `choice-scarf` y `"6"` → `choice-band`. Verifica con `npm test`,
> `npm run typecheck` y `npm run build`.

**Criterios de aceptación:** catálogo retrocompatible, mapeo centralizado y
estructura PMD lista sin descargas automáticas.

---

## 3. Fase 2 — URL del sprite sin peticiones a la API

**Prompt:**

> Crea `src/core/items/itemSpriteUrl.ts` (lógica pura, sin Phaser ni DOM):
>
> ```ts
> export const ITEM_SPRITE_BASE =
>   'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items';
> export function itemSpriteUrl(itemId: string): string | null;
> ```
>
> La función resuelve `apiId` (o `POKE_ITEM_SLUGS`) y devuelve
> `${ITEM_SPRITE_BASE}/${slug}.png`, o `null` si el objeto no existe o no tiene
> slug. **No** uses `fetch`, `AbortController`, `localStorage` ni ningún
> endpoint `/api/v2/...`. No hay caché: la URL es determinista.

> Crea `src/game/config/itemTextures.ts` con `itemTextureKey(itemId): string |
> null` (clave estable `item.<id>`) y `loadItemTextures(scene)` que recorra
> `allItems()` y llame a `scene.load.image(key, itemSpriteUrl(item.id)!)` solo
> para los que tengan URL. Registra un handler `loaderror` que ignore el fallo
> silenciosamente, de modo que `GameScene` siga usando el círculo (A6). Llama a
> `loadItemTextures(this)` desde `BootScene.preload()`.

> Tests: las 6 URLs exactas (con `carbos`, `choice-scarf` y `choice-band`),
> `null` para id desconocido y para objeto sin slug, y que el módulo no importe
> `fetch` ni servicios HTTP. Verifica con `npm test`, `npm run typecheck` y
> `npm run build`, y comprueba en la pestaña Red que **no** hay llamadas a
> `pokeapi.co/api`.

**Criterios de aceptación:** sprites por URL directa, cero peticiones a la API
de datos, fallback intacto.

---

## 4. Fase 3 — Integración del sprite en pedestal e inventario

**Prompt:**

> En `GameScene.drawPedestal()`, muestra la textura `item.<id>` cuando exista,
> manteniendo la celda, la sombra elíptica y el orden de dibujo. Si la textura
> no se cargó, conserva **exactamente** el círculo con `C1`/`C2` (A6). No toques
> la recogida (`pedestalArmed`, `run.pedestals`) ni el anuncio del HUD.

> Añade el sprite a «MIS OBJETOS» (pausa) y al inventario del HUD si existe,
> con escalado pixel art (ya activo en `gameConfig.ts`) y el texto actual como
> fallback.

> Tests: `itemTextureKey` devuelve `null` para id sin sprite y la clave canónica
> para id con sprite; el catálogo pasa aunque no se cargue ninguna textura.
> Comprobación manual: pedestal con sprite, pedestal con red cortada (círculo) y
> «MIS OBJETOS» con los 6 objetos. Verifica con `npm test`, `npm run typecheck`,
> `npm run build` y capturas antes/después.

**Criterios de aceptación:** sprite visible con red, fallback idéntico sin red,
recogida de pedestal intacta.

---

## 5. Fase 4 — Retirada de `/pokemon` e integración de PMD Collab (A1/A8)

**Prompt:**

> Elimina `getPokemonSprites`, `getBossSprite` y `getFeatured` y sus llamadas
> en `TitleScene`, `CharacterSelectScene` y `GameScene`; borra
> `PokeApiService.ts` cuando no queden referencias. Toda imagen de Pokémon pasa
> a venir de PMD Collab.

> Crea `src/game/config/pmdSprites.ts` con `import.meta.glob` sobre las tres
> carpetas y `pmdTextureKey(kind, slug)` (`kind = 'personajes' | 'enemigos' |
> 'jefes'`). Importa cada `AnimData.xml` con `?raw`, extrae `FrameWidth`/
> `FrameHeight` de la animación elegida y carga `<Anim>-Anim.png` con
> `this.load.spritesheet(key, url, { frameWidth, frameHeight })`. Para imágenes
> estáticas usa el **frame 0 de `Idle-Anim.png`**; si no existe `Idle`, toma la
> primera animación. Las capas `-Offsets`/`-Shadow` se ignoran en esta entrega.

> Sustituye el Pichu del título por `personajes/pichu/Idle-Anim.png` frame 0
> (el usuario copiará `C:\Users\omegamon\Desktop\Pichu_Sprites` a
> `assets/sprites/personajes/pichu/`; hasta entonces se mantiene
> `assets/sprites/pichu.png`). En el selector usa el `spriteFolder` de cada
> personaje con el retrato de reserva si falta. En `GameScene` usa
> `jefes/wishiwashi`, `jefes/wishiwashi-school` y `jefes/pidgeot`; el cambio de
> fase de Wishiwashi solo cambia la clave de textura y **no** toca
> `bossPhases.ts` ni la barra del HUD. Los enemigos sin `spriteFolder` siguen
> siendo círculos.

> Actualiza `README.md` (sección «PokeAPI» y «Datos de…»), `docs/PLAN.md`
> (Fase 6) y crea `docs/ITEMS_API.md` con: ids numéricos y slugs de la sección 0,
> URL directa de los sprites de objeto (sin fetch ni metadatos), convención PMD
> de tres carpetas con el ejemplo de Pichu y los fallbacks. Sin cifras de
> balance nuevas.

> QA: misma seed → mismos objetos/pedestal/jefe; **cero peticiones a
> `pokeapi.co/api`** en la pestaña Red; sin errores en consola; `npm test`,
> `npm run typecheck`, `npm run build` en verde (se mantiene el aviso del chunk
> grande de Phaser).

**Criterios de aceptación:** no queda cliente de API; retratos, título y jefes
usan PMD con fallback; los objetos usan URL directa sin fetch.

---

## 6. Verificación recomendada

```powershell
npm test
npm run typecheck
npm run build
```

> En equipos cargados, Vitest puede lanzar `TestTimeoutError` en tests de
> generación de mapas (no relacionados). Repetir con:
> `npx vitest run --pool=threads --maxWorkers=2 --testTimeout=60000`.

---

## 7. Orden de ejecución recomendado

| Orden | Fase | Por qué |
|---|---|---|
| 1 | Fase 1 (slug `apiId` y carpetas PMD) | No depende de red ni de sprites descargados. |
| 2 | Fase 2 (URL directa) | Se testea sin red y no produce peticiones. |
| 3 | Fase 3 (pedestal e inventario) | Se apoya en la Fase 2. |
| 4 | Fase 4 (PMD + retirada del cliente) | Requiere las carpetas PMD copiadas. |
