# Prompt por fases — Sistema de jefes (Wishiwashi y Pidgeot)

> **Modo de uso:** ejecutar **una fase a la vez**. Al terminar cada fase, reportar
> qué se cambió, qué tests se añadieron y si `npm test` / `npm run typecheck`
> siguen en verde. **No implementar todas las fases de golpe.**
> Los valores numéricos son **provisionales** y se ajustarán en una pasada de balance.

---

## 0. Contexto actual (leer antes de empezar)

- Hay **un solo jefe** en `content/enemies/enemies.json`: `pradera-guardian`
  (hp 12, speed 0.8, radius 0.42, damage 2, color `#ff4f68`). **Se eliminará**
  en la Fase 1 (D3) y será sustituido por `wishiwashi` y `pidgeot`.
- Hay **una sola plantilla de jefe**: `content/rooms/boss-01.json`
  (`floor: 1`, `variant: "pradera-guardian"` fijo). El piso 2 **no tiene plantilla
  de jefe** y cae por fallback a esta misma. La variante está escrita en el JSON
  (`kind: "fixed"`), no depende de la seed. Ambos puntos se corrigen en la Fase 1.
- El jefe es un `Combatant` más: misma IA de persecución (`RoomCombat.ts`,
  `moveEnemy`), mismo daño por contacto y mismos proyectiles. Solo se distingue
  por `kind === 'boss'` para la barra del HUD (`GameScene.activeBoss`) y para la
  puntuación (`killScore('boss') = 100`).
- Al despejar la sala de jefe: botín genérico de sala, cargas del activo,
  puertas abiertas y **escalera en el centro** (`src/core/progression/stairs.ts`,
  `stairsCell` → `(7,4)` en sala 15×9), que baja al piso 2 o abre `VictoryScene`.
  No hay recompensa exclusiva de jefe. En la Fase 4 la escalera se moverá a
  **dos casillas arriba del centro `(7,2)`** y el pedestal a **la segunda casilla
  arriba de la puerta inferior `(7,6)`**.
- `FloorIndex = 1 | 2` está fijado en tipos, temas, textos (`/2`) y guardado.
- Los pedestales solo existen en salas `special === 'treasure'`
  (`GameScene.ensurePedestal` / `pedestalItemId` / `collectPedestal`).
- `content/items/items.json` tiene 4 objetos base, todos con **un único**
  `effect` con `amount > 0`, todos en el pool `treasure` y con
  `unlock: { "kind": "base" }`. `UNLOCK_CATALOG` / `BASE_UNLOCK_IDS` excluyen
  esos 4 ids del progreso y de logros.
- `PokeApiService` solo se usa fuera de partida (menús). En combate todos los
  combatientes se dibujan como **círculos de color** (`GameScene.redrawDynamic`).
  No soporta formas alternas.
- Endpoints PokeAPI verificados: `/pokemon/746` → `wishiwashi-solo`
  (`sprites.front_default = .../pokemon/746.png`); `/pokemon/wishiwashi-school`
  → id `10127` (`.../pokemon/10127.png`).

---

## 1. Decisiones (D1-D16 resueltas; leer ANTES de la Fase 1)

| # | Decisión (confirmada por el usuario) | Consecuencia para el código |
|---|---|---|
| D1 | **RESUELTO.** Los pools se agrupan cada dos pisos y hay **un jefe por piso**. El jefe se elige de la pool de su pareja. Un mismo jefe puede aparecer en el piso 1 o en el 2, **pero nunca en ambos en la misma run**: si ya apareció en el piso anterior, no puede salir en el siguiente. | Pool `1-2` con 2 jefes; selección sin repetición dentro de la pareja. Persistir los ids ya usados en `RunState` / `RunSave` y excluirlos en el piso siguiente. Guardar/cargar debe conservar la exclusión. |
| D2 | **RESUELTO.** Añadir un segundo jefe: **Pidgeot**, con stats provisionales, para arrancar la pool por semilla. | `pidgeot` en `enemies.json` y en la pool `1-2`. Stats provisionales: hp 30, speed 1.25, radius 0.38, damage 2, color `#8ec9e8`, sprite PokeAPI id 18 (`/pokemon/18`). Más rápido y frágil que Wishiwashi. |
| D3 | **RESUELTO.** Eliminar `pradera-guardian` y añadir `pidgeot`. | La pool `1-2` queda `[wishiwashi, pidgeot]` (pesos 1 y 1). Actualizar `boss-01.json`, que hoy apunta al guardian. Ver D16. |
| D4 | **RESUELTO (sí).** Selección determinista por seed. | `pickBoss` deriva RNG de `(seed, piso, sala)`, como el resto del juego. Misma seed = mismo jefe, respetando D1. |
| D5 | **RESUELTO.** Parámetros de modo difícil **a futuro**, cuando esté todo configurado. | Fuera de alcance: no escalar HP/velocidad con `hard`. Dejar solo el gancho. |
| D6 | **RESUELTO.** Solo velocidad y sprite en la fase cardumen; el sprite «School Form» existe en PokeAPI con id **10127**. | Sin nuevos ataques ni invocaciones; misma IA de persecución. Usar `/pokemon/wishiwashi-school` → sprite `10127.png`. |
| D7 | **RESUELTO (sí).** La fase se recalcula desde el HP. | Derivar de `hp / maxHp` cada frame; **sin estado extra persistido**. Con 40 HP: a 30/40 sigue normal, a 29/40 pasa a cardumen. |
| D8 | **RESUELTO (sí).** Sprite de PokeAPI dentro de partida. | Cargar texturas en `GameScene` con fallback al círculo de color si falla red o textura. `front_default`, no artwork. |
| D9 | **RESUELTO (sí).** Excluir objetos ya poseídos del pedestal. | `pickBossItem` filtra `run.items`; si no quedan candidatos, no hay pedestal. |
| D10 | **RESUELTO.** Posiciones exactas: pedestal en la **segunda casilla arriba de la puerta inferior**; escalera en **dos casillas arriba del centro**. | En sala 15×9: puerta inferior `(7,8)` → pedestal `(7,6)`; centro `(7,4)` → escalera `(7,2)`. Cambiar `stairsCell` y generalizar `drawPedestal` para recibir celda. Actualizar tests que asumen el centro. |
| D11 | **RESUELTO.** Los dos objetos son base y no cuentan para logros; **ningún jefe de esta entrega entrega marca de personaje**. Las marcas solo se otorgan al derrotar un **jefe de historia** (aún no listado). | `unlock.kind = 'base'` + `BASE_UNLOCK_IDS`. No tocar `RunMarks` ni conceder `achievement.first_boss`. |
| D12 | **RESUELTO (no).** En la sala de jefe **no** se genera el botín genérico de sala; el pedestal del jefe es la única recompensa de objeto. | En `updateRoomCombat`, omitir `grantRoomClearLoot` cuando la sala sea de jefe. Sí se mantienen las cargas del activo, la apertura de puertas y la escalera. Actualizar los tests de recompensa de sala. |
| D13 | **RESUELTO.** Nombres `PAÑUELO ELECCIÓN` y `CINTA ELECCIÓN`. | Texto en español, estilo Upheaval del pedestal. |
| D14 | **RESUELTO (no).** No ampliar a pisos > 2 en esta entrega. | Solo estructura de pool por parejas; sin cambios a tipos/textos/guardado para más de 2 pisos. |
| D15 | **RESUELTO.** El resto de `FINAL_BOSS_MARKS` se deja como placeholders hasta añadir jefes de historia. | No renombrar ni conectar ids; ver D16. |
| D16 | **RESUELTO**, consecuencia de D3: al borrar `pradera-guardian` quedan referencias colgantes en `content/rooms/boss-01.json` y en `mark.pradera` (`RunMarks.ts`), además de tests que esperan 3 marcas. | Actualizar la plantilla al nuevo pool y **dejar `mark.pradera` como placeholder inactivo**: no se borra el id, no se renombra y no se conecta a ningún jefe actual. Los tests siguen contando 3 marcas. |

> Todas las decisiones D1-D16 están resueltas. Si alguna cambia, **actualizar
> este documento antes de tocar código** y ajustar los criterios de las fases
> afectadas.

---

## 2. Fase 1 — Infraestructura de jefes y pools por pareja de pisos

**Prompt:**

> Implementa la infraestructura de jefes y la pool, **sin aún las fases de
> Wishiwashi ni el pedestal**. Crea la carpeta `content/bosses/` con
> `pools.json`, que mapeará parejas de pisos a ids de jefe con pesos:
>
> ```json
> { "1-2": [
>   { "id": "wishiwashi", "weight": 1 },
>   { "id": "pidgeot", "weight": 1 }
> ] }
> ```
>
> Crea la lógica pura de selección en `src/core/boss/bossCatalog.ts` (sin
> Phaser): carga y sanea el JSON, expone `bossPoolForFloor(floor)` y
> `pickBoss(pool, rng, excludedIds)` con el `SeededRng` existente. Añade al
> `RunState` un campo `usedBossIds: string[]` (serializado en `RunSave`) y
> registra ahí el jefe elegido al crear cada sala de jefe. **Regla D1:** si el
> jefe ya está en `usedBossIds`, se excluye de la selección del piso siguiente
> de la misma pareja; la exclusión se reinicia al entrar en una pareja nueva
> (preparado para `(3,4)`, aunque hoy solo existan los pisos 1 y 2).
>
> Sustituye la entidad `boss` de la plantilla por la variante elegida en
> `RoomInstance`/`FloorGenerator` (pasando `usedBossIds` desde la run), de modo
> que `combatSpawns` reciba el id correcto. Añade los dos jefes a
> `content/enemies/enemies.json` con stats provisionales:
>
> ```json
> { "id": "wishiwashi", "name": "Wishiwashi", "hp": 40, "speed": 0.9,
>   "radius": 0.4, "damage": 2, "color": "#4aa3df",
>   "sprite": { "species": 746, "forms": { "school": "wishiwashi-school" } },
>   "phases": [{ "id": "school", "belowHpRatio": 0.75, "speedMultiplier": 1.1 }] }
> ```
> ```json
> { "id": "pidgeot", "name": "Pidgeot", "hp": 30, "speed": 1.25,
>   "radius": 0.38, "damage": 2, "color": "#8ec9e8",
>   "sprite": { "species": 18 } }
> ```
>
> **Elimina** `pradera-guardian` del JSON y actualiza `content/rooms/boss-01.json`
> para que no apunte a él (D3/D16). Añade además una plantilla `boss` para el
> piso 2 (`content/rooms/boss-sotobosque-01.json`) con bioma del sotobosque.
> Mantén determinismo: misma seed + mismo piso + misma sala + mismo historial de
> jefes = mismo jefe. **No** modifiques la IA ni los objetos. Añade tests de
> carga, saneamiento, selección determinista, de que piso 1 y piso 2 nunca
> repiten jefe, de persistencia de `usedBossIds` y de que el piso 2 ya no cae en
> fallback. Verifica con `npm test`, `npm run typecheck` y `npm run build`.

**Criterios de aceptación:** `content/bosses/` existe y es la fuente de verdad;
el guardian ya no está; piso 1 y piso 2 sacan jefes distintos de la misma pool;
la exclusión sobrevive a guardar/cargar; el piso 2 usa plantilla propia.

---

## 3. Fase 2 — Wishiwashi: fases y sprites de los dos jefes

**Prompt:**

> Wishiwashi ya está registrado en `enemies.json` y en la pool desde la Fase 1.
> Ahora implementa sus **dos fases**. Sus stats provisionales son 40 HP,
> 0,9 celdas/s, radio 0,4, 2 daños; en cardumen 0,99 celdas/s (×1,10).
> Pidgeot no tiene fases: mantiene sus stats y usa solo el sprite de la especie.
>
> Implementa la lógica de fases como **función pura** en
> `src/core/boss/bossPhases.ts`: `phaseForBoss(boss)` devuelve `'solo'` si
> `hp >= 0,75 * maxHp` y `'school'` si `hp < 0,75 * maxHp`;
> `effectiveBossSpeed(boss)` aplica el multiplicador de la fase. Aplica la
> velocidad efectiva en `moveEnemy` **solo** cuando `enemy.kind === 'boss'`,
> sin alterar la de los enemigos normales. La fase se deriva del HP en cada
> frame, así que sobrevive a guardar/cargar sin estado nuevo.
>
> Para los sprites, amplía `PokeApiService` con un método que acepte un
> identificador de forma y consulte `/pokemon/wishiwashi-school` (id 10127,
> sprite `.../pokemon/10127.png`), con caché por clave de forma, timeout y
> fallback silencioso. En `GameScene` precarga/crea las texturas de los dos
> jefes: Wishiwashi forma `solo` → sprite 746, forma `school` → sprite 10127;
> Pidgeot → `/pokemon/18`. Si falla la carga, se mantiene el círculo de color
> actual. La barra del HUD sigue mostrando el nombre del jefe.
>
> Añade tests: umbral exacto (75% = solo, 74% = school), multiplicador 1,1,
> que un enemigo normal no se vea afectado, que la fase se recalcula desde
> `hp/maxHp`, y del servicio con `fetch` simulado (éxito, forma, error, caché).
> Verifica con `npm test`, `npm run typecheck` y `npm run build`.

**Criterios de aceptación:** Wishiwashi aparece en el pool `1-2`; a 30/40 HP
sigue en forma normal y a 29/40 pasa a cardumen; la velocidad pasa de 0,9 a
0,99; el sprite cambia con la fase y hay fallback sin red.

---

## 4. Fase 3 — Objetos del pool de jefe

**Prompt:**

> Amplía el catálogo de objetos para soportar **varios efectos por objeto** y
> **valores negativos**, manteniendo compatibilidad con los 4 objetos actuales.
> En `src/core/items/itemCatalog.ts`, permite `effects: ItemEffect[]` (nuevo)
> además del `effect` actual, y valida rangos: positivos para
> `healthContainer`, y permitir negativos en `speed`, `tears` y `damage`.
> En `applyItem`, aplica todos los efectos en orden y compone el mensaje.
>
> Añade a `content/items/items.json`:
>
> ```json
> { "id": "choice-bandana", "name": "PAÑUELO ELECCIÓN",
>   "description": "+0.3 de velocidad de movimiento.", "category": 1,
>   "pools": ["boss"], "effects": [{ "type": "speed", "amount": 0.3 }],
>   "unlock": { "kind": "base" } }
> ```
> ```json
> { "id": "choice-ribbon", "name": "CINTA ELECCIÓN",
>   "description": "+1 de daño, +0.1 de cadencia, -0.3 de velocidad.", "category": 2,
>   "pools": ["boss"],
>   "effects": [
>     { "type": "damage", "amount": 1 },
>     { "type": "tears", "amount": 0.1 },
>     { "type": "speed", "amount": -0.3 }
>   ],
>   "unlock": { "kind": "base" } }
> ```
>
> Registra `item.choice-bandana` e `item.choice-ribbon` en `BASE_UNLOCK_IDS`
> (`UnlockProgressService`) para que estén siempre disponibles y **no cuenten**
> para desbloqueos ni logros. No los añadas a `UNLOCK_CATALOG`.
>
> Añade `pickBossItem` en `pickItem.ts`: elige del pool `boss` con la seed
> derivada de la sala y excluye los objetos ya presentes en `run.items`.
> Tests: multi-effecto aplicado en orden (damage 1→2, tears 5,55→5,65,
> speed 1→0,7), effects negativos aceptados, objetos corruptos descartados,
> exclusión de ya poseídos, y que los dos ids quedan fuera del progreso.
> Verifica con `npm test`, `npm run typecheck` y `npm run build`.

**Criterios de aceptación:** los dos objetos son base, no suman progreso,
sus efectos son reales en `run.stats` y el pool `boss` nunca devuelve un objeto
ya recogido.

---

## 5. Fase 4 — Pedestal de jefe e integración en la partida

**Prompt:**

> Integra la recompensa: al morir el jefe, debe aparecer **un pedestal** con un
> objeto del pool `boss`, sin romper la escalera. Generaliza
> `GameScene.pedestalItemId()` / `ensurePedestal()` / `drawPedestal()` /
> `collectPedestal()` para aceptar también salas `special === 'boss'`, usando
> **posiciones fijas derivadas de la plantilla**, no la muerte del jefe:
> pedestal en la **segunda casilla arriba de la puerta inferior** (en sala
> 15×9, puerta `(7,8)` → pedestal `(7,6)`) y escalera en **dos casillas arriba
> del centro** (centro `(7,4)` → escalera `(7,2)`). Modifica
> `stairs.stairsCell()` y los tests que asumen el centro. Usa `pickBossItem`
> con RNG derivado de `(seed, piso, sala)` y
> guarda el resultado en `run.pedestals[key]` (ya se serializa en `RunSave`), de
> forma que reaparezca al reanudar. La recogida mantiene `pedestalArmed`, suma
> 100 puntos, muestra el anuncio con nombre y descripción del JSON y actualiza
> el Extra HUD y «MIS OBJETOS». **No se genera botín genérico de sala en la
> sala de jefe** (D12): la recompensa es solo el pedestal; sí se mantienen las
> cargas del activo, la apertura de puertas y la escalera.
>
> Actualiza el HUD para que, durante la fase cardumen, el nombre de la barra
> sea `Wishiwashi · CARDUMEN` (sin cambiar `getEnemyStats`). **No entregues
> marcas de personaje por derrotar al jefe**: están reservadas a los jefes de
> historia (aún no listados), así que `RunMarks` / `unlockMarkForBoss` quedan
> sin conectar en esta entrega. No concedas tampoco `achievement.first_boss`.
>
> Tests: el pedestal solo se crea tras la muerte del jefe, se guarda y restaura,
> no se solapa con la escalera, se recoge una sola vez, no aparece si ya se
> poseen los dos objetos y la sala de jefe **no** genera loot genérico (sí
> entregas cargas). Verifica con `npm test`, `npm run typecheck` y
> `npm run build`, y haz una comprobación manual en navegador (piso 1 y 2).

**Criterios de aceptación:** pedestal tras la muerte, distinto de la escalera,
persistente, recogida única y HUD coherente.

---

## 6. Fase 5 — Cierre, documentación y balance

**Prompt:**

> Actualiza `README.md` (sección de combate/jefes y la nota de «fuente única»)
> y `docs/PLAN.md` para describir: carpeta `content/bosses/`, pools por pareja
> de pisos con un jefe por piso y sin repeticiones, Wishiwashi y sus dos fases,
> Pidgeot, los dos objetos de pool base, el pedestal en `(7,6)` y la escalera
> en `(7,2)`. Deja constancia de que **las marcas de personaje solo se
> entregan al derrotar jefes de historia (pendientes de añadir)** y de que las
> marcas actuales son placeholders. Añade un `docs/BALANCE_JEFES.md` con los valores
> provisionales y la justificación corta de cada uno (Wishiwashi HP 40,
> speed 0,9/0,99, umbral 75%; Pidgeot HP 30, speed 1,25; +0,3 vel,
> +1 daño/+0,1 cadencia/-0,3 vel). Haz una pasada de
> QA: misma seed → mismo jefe, sin duplicados al reanudar, sin regresión de
> cadencia de disparo, y sin errores en consola. No cambies el balance de los
> enemigos normales. Verifica con `npm test`, `npm run typecheck` y `npm run build`.

---

## 7. Verificación recomendada

```powershell
npm test
npm run typecheck
npm run build
```

> Nota: en equipos cargados, Vitest puede lanzar `TestTimeoutError` en los
> tests de generación de mapas (no relacionados). Si ocurre, repetir con
> `npx vitest run --pool=threads --maxWorkers=2 --testTimeout=60000`.
