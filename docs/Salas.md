# Sistema de salas

Una sala nace como plantilla JSON, se valida al construir la librería, se instancia durante la generación del piso y se dibuja en pantalla. Esta página describe esa estructura; las mecánicas de combate y botín están en `docs/Gameplay.md`.

## Pipeline

| Etapa | Archivo | Responsabilidad |
| --- | --- | --- |
| 1. JSON | `content/rooms/*.json` y `src/back/core/rooms/bundledRooms.ts` | Las plantillas se recogen en build con `import.meta.glob`; no hay registro manual. |
| 2. Validación | `src/back/core/rooms/validateRoomTemplate.ts` | `validateRoomTemplate` comprueba una plantilla; `validateRoomLibrary` añade la unicidad de ids. |
| 3. Librería | `src/back/core/rooms/RoomLibrary.ts` | `RoomLibrary` es inmutable, lanza error si la validación falla, `query()` filtra y `pick()` elige ponderado por seed. |
| 4. Generación | `src/back/core/dungeon/DungeonLayoutGenerator.ts`, `src/back/core/dungeon/FloorGenerator.ts` y `src/back/core/rooms/RoomInstance.ts` | El generador crea el grafo, talla el piso, elige plantilla y resuelve entidades. |
| 5. Render | `src/back/core/rooms/RoomView.ts` | `expandTemplate` reparte grid, puertas y entidades por bandas; `createRoomView` calcula escala, offset y cámara. |

`loadBundledRoomLibrary` construye la librería una sola vez y `generateFloor` la reutiliza. La validación ocurre al construir la librería: una plantilla inválida impide jugar, no se ignora en silencio.

## Conceptos

| Concepto | Definición |
| --- | --- |
| `shape` | Forma de tamaño fijo en `ROOM_SHAPE_SPECS` (`src/back/core/rooms/roomShapes.ts`). Las formas multicelda comparten un único muro en la costura. |
| `grid` | Filas de `#` (pared) y `.` (suelo); una fila por unidad de `height` (`src/back/core/rooms/types.ts`). |
| `doors` | `RoomDoorMask` por dirección. Cada `DoorSlot` tiene `index`, `allowed`, `edgeCell`, `forceOpen` y el derivado `autoBlocked` (`src/back/core/rooms/doorSlots.ts`). |
| `entity` | `fixed` con `variant` o `random` con `group` y `options` ponderadas. Rocas, huecos y hierba alta bloquean el paso; las hojas se cortan con disparos. |
| `template` | `RoomTemplate` serializable: id, type, biome, floor, weight, shape, size, grid, doors, entities, `lockDoors` y `activeCharges`. |
| `hidden` | `DungeonRoom` opcional: la sala existe en `layout.rooms` desde la generación, pero nace sin puertas y con `hidden: true`. Una bomba en el muro compartido llama a `revealSecretRoom` y añade la puerta a ambos lados. |
| `secretLink` | En `RoomInstance`: índice de la sala padre y claves de la puerta vista desde cada lado. Se calcula al construir las instancias, antes de que la bomba revele la sala. |
| id de sala | `template.id`, único en la librería. Al instanciar, cada entidad pasa a `roomId:entityId` (`src/back/core/rooms/RoomInstance.ts`). |
| bioma / piso | `FloorIndex` de 1 a 6; `ROOM_BIOMES` lista los biomas válidos y ya no ata cada bioma a un piso concreto (`src/back/core/rooms/types.ts`). El tema visual vive en `FLOOR_THEMES` (`src/back/core/dungeon/FloorGenerator.ts`). |

| Forma | Tamaño |
| --- | --- |
| `1x1` | 15x9 |
| `2x1` | 29x9 |
| `1x2` | 15x17 |
| `2x2` y `L` | 29x17 |
| `thinH` | 15x5 |
| `thinV` | 5x15 |
| `corridor` | 5x14 |
| `small` | 5x7 |

La forma `L` recorta su cuadrante inferior derecho; es el único muro interior permitido. Las plantillas multicelda pueden guardarse en el bloque base o ya expandidas, pero el editor guarda el tamaño completo.

## Invariantes de validación

- El id no puede estar vacío, `weight` debe ser positivo, el `floor` debe estar entre 1 y 6 y el bioma debe existir en `ROOM_BIOMES`.
- `size` debe ser entero (mínimo 3) y compatible con la `shape`; el grid debe tener exactamente `height` filas de `width` caracteres y usar solo `#` o `.`.
- No se admiten muros internos salvo el recorte de la `L`; la comprobación se repite sobre la vista expandida.
- Cada puerta necesita un índice válido y único, y debe estar sobre un muro. Debe existir al menos una puerta permitida.
- Todas las puertas permitidas deben ser alcanzables por flood-fill sin cruzar rocas, huecos ni hierba alta, tanto en la plantilla como en la vista expandida.
- Las entidades necesitan id único, tipo conocido, estar dentro del grid y sobre suelo. Las `random` exigen `group` y opciones con variante no vacía y peso válido.
- Una entidad sólida delante de una puerta la auto-bloquea salvo `forceOpen` o `noBlockDoors`.
- Dos plantillas con el mismo id hacen fallar la librería (`duplicate-room-id`).

## Cómo añadir una sala

1. Copiar `content/rooms/normal-01.json` a `content/rooms/<id>.json` y asignar un `id` único.
2. Elegir `shape` y `size` exactos en `src/back/core/rooms/roomShapes.ts`, y escribir `grid` y `doors` coherentes con esa forma.
3. Añadir entidades `fixed` o `random`. `playerSpawn` solo se usa en plantillas `start`; ajustar `weight`, `lockDoors` y `activeCharges` si hace falta.
4. Validar con `importTemplate` (`src/back/core/rooms/importTemplate.ts`) o abrir el editor. El glob incluye el archivo automáticamente; no hay que registrarlo.

`RoomLibrary.query` excluye las plantillas `start` de la selección aleatoria salvo que se pida explícitamente ese tipo, así que la sala inicial no sale por sorteo. Todos los pisos usan la misma plantilla `content/rooms/start-01.json`; el color por piso queda pendiente de aplicar desde el tema.

Las recompensas `random` se resuelven con la seed de la sala al instanciarla, así que la vista muestra ya la variante concreta (corazón, moneda, bomba, llave, cofre, carta o pedestal) en lugar de un signo de interrogación. El marcador aleatorio del editor usa el grupo `object` y sortea entre todas las variantes del catálogo de objetos, incluido el pedestal.

## Pools por pareja de pisos

La run completa tiene seis pisos. Las plantillas se agrupan por parejas mediante `roomPoolForFloor` (`src/back/core/dungeon/types.ts`): los pisos 1-2 comparten la pool 1, los 3-4 la pool 2 y los 5-6 la pool 3. Una sala marcada con `floor: 2` también puede aparecer en el piso 1, y lo mismo ocurre en las otras parejas.

`RoomLibrary.query` compara la pool del filtro con la de la plantilla, y `pickRoomTemplate` relaja tipo y forma dentro de esa misma pool. En cada nivel de búsqueda se prueba primero la pool de la pareja y después el catálogo completo, de modo que una pool incompleta (por ejemplo, sin jefe propio) sigue generando pisos jugables. El editor acepta `floor` de 1 a 6 y guarda la sala en la pool correspondiente.

## Enemigos y arquetipos

El catálogo `content/enemies/enemies.json` alimenta a la vez el combate y la paleta del editor. Cada entrada declara `hp`, `speed`, `radius`, `damage`, `color` y, opcionalmente, `behavior`:

- `melee` (por defecto): persigue al jugador y daña por contacto.
- `ranged`: se acerca hasta `attack.range` y dispara proyectiles con `attack.cooldownMs`.
- `summoner`: se acerca hasta `summon.range` y crea crías de `summon.variant`, respetando `summon.maxAlive` y el tope de la sala.

Los jefes (`wishiwashi`, `pidgeot`) conservan el comportamiento cuerpo a cuerpo histórico y se referencian desde `content/bosses/pools.json`. Makuhita es el único enemigo normal actual; sus sprites PMD (`Walk` y `Faint` en cuatro direcciones) viven en `assets/sprites/enemigos/makuhita/`. Si una variante no tiene carpeta válida, se dibuja con el fallback circular.

La IA persigue en línea recta y, si una roca bloquea ambos ejes, rodea el obstáculo por un lado fijo por enemigo para no oscilar.

## Salas secretas

Las secretas usan el mismo sistema que cualquier sala: son `DungeonRoom` reales con su plantilla, sus entidades y su vista. La diferencia es que `DungeonLayoutGenerator.assignSpecials` las añade al final de `layout.rooms` con `hidden: true` y `doors: []`, de modo que los índices, el guardado y el minimapa no cambian de forma.

1. `FloorGenerator.buildInstances` marca la instancia como `hidden` y guarda un `secretLink` con el índice del padre y las claves de la puerta en ambos lados.
2. La sala no se revela hasta que una bomba detona en el centro del muro compartido (`src/back/core/combat/bombExplosion.ts`).
3. `revealSecretRoom` añade la puerta a los dos extremos del grafo, limpia `hidden` y recalcula `connections`/`connectionRoutes` con el filtro de ranuras de cada plantilla.
4. `GameScene` reconstruye las vistas del padre y de la secreta para que la puerta quede abierta y se pueda entrar.

Las plantillas secretas incluidas son `content/rooms/secret-pradera-01.json`, `secret-sotobosque-01.json` y `secret-editor-01.json`. Las dos primeras son layouts provisionales con tres recompensas `coin`; la tercera se creó con el editor y usa el mismo sistema de plantillas. Si el piso no encuentra una plantilla de tipo `secret`, el fallback de `pickRoomTemplate` usa una normal; la sala sigue siendo revelable por bomba.

## Editor de salas

El editor es una página de Vite independiente del juego. Se abre en `/editor.html` con `npm run dev`.

- `tools/editor/editorState.ts` concentra el estado, undo/redo, importación y `exportTemplate`.
- `tools/editor/main.ts` dibuja la interfaz, pinta grid, puertas y entidades, y conecta guardado y playtest.
- La paleta se agrupa en Suelo, Obstáculos, Trampas, Enemigos, Objetos y Aparición. La lista de enemigos se genera desde `content/enemies/enemies.json`; no hay capas de Muro ni Hueco: los muros solo existen en el borde y los obstáculos internos se pintan con roca, hierba alta o trampas. Una sala importada que ya tenga `pit` sigue cargando, pero esa capa ya no se ofrece.
- Objetos incluye corazón rojo, corazón azul, moneda, bomba, llave, cofre, carta, pedestal de objeto y un marcador aleatorio que sortea entre todos ellos (incluido el propio pedestal) al cargar la sala.
- Los pedestales colocados resuelven su objeto con una seed derivada de la sala y del id de la entidad, respetan la regla de no repetición por run y se recogen al pasar por encima.
- El editor arranca con una identidad nueva (`sala-…`) para no sobrescribir `normal-01.json`; para editar una sala existente se usa `Importar JSON`. `Nueva sala` parte de un grid vacío con puertas canónicas.
- `Guardar en content/rooms` envía `POST /__room-editor/save`; el endpoint está en `vite.config.ts`, escribe en `content/rooms/<archivo>.json` y rechaza ids repetidos. El nombre se normaliza a minúsculas y guiones. Solo existe en desarrollo y no se publica en `dist/`.
- También se puede importar o exportar JSON y descargar el archivo localmente.
- La validación es en vivo: con errores, guardar y playtest quedan deshabilitados.
- `Playtest` guarda la plantilla en `localStorage` (`pokeisaac.playtest.template`) y abre `PlaytestScene` con `?playtest=1`. `BootScene` detecta el parámetro y salta los menús.

## Nota conocida

`pickRoomTemplate` en `src/back/core/dungeon/FloorGenerator.ts` relaja los filtros de tipo, forma y puertas por orden hasta llegar a `{}`. Si no existe una plantilla del tipo o la forma solicitada, una sala especial puede recaer en una normal. Es un fallback deliberado, no un fallo de validación.

Las plantillas se guardan como bloques 15x9 y se expanden a la forma real de la sala, así que las conexiones se calculan con `RoomQuery.targetShape` (la forma del piso), no con `template.shape`. Sin eso, un jefe 1x1 expandido a L no encontraba su puerta de banda 1 y caía a una plantilla normal sin entidad `boss`.
