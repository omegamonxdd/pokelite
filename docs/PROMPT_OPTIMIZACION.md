# Prompt por fases — Optimización sin cambios de jugabilidad

> **Estado actual:** O1-O6 están implementadas y las fases 1-5 de
> `PROMPT_JEFES.md` también. Este documento se ejecutó **una fase a la vez**;
> las fases siguientes quedan como registro histórico de los criterios aplicados.
>
> **Regla de oro:** optimizar **cuándo y cómo se dibuja/cachea**, nunca **qué
> ocurre**. El jugador no debe notar ningún cambio: mismos inputs, mismos tipos,
> mismos daños, mismos cooldowns, mismos textos, mismos guardados y mismo orden
> de prioridad de direcciones.

---

## 0. Diagnóstico de partida (no medido; derivado del código)

| # | Hallazgo | Ubicación | Impacto |
|---|---|---|---|
| H1 | `drawRoom()` crea un `Container` + `Graphics` nuevo y **no destruye el anterior**; solo se destruye al cambiar de sala. Se llama además en cada golpe al jefe, daño, cargas, loot, bomba/carta/activo. | `GameScene.ts` `drawRoom()` / `enterRoom()` / `applyCombatUpdate()` | **Alto** (fuga) |
| H2 | `redrawDynamic()` reconstruye todo el graphics cada frame, y además se llama dos veces por disparo (en `fire()` y al final de `applyCombatUpdate()`). | `GameScene.ts:579-681`, `:1000`, `:1266` | **Alto** |
| H3 | HUD completo 4×/s: 14 bloques de dibujo y hasta ~35 `drawPixelText` × 2 pasadas × `fillRect` por píxel. | `GameHud.ts:85-103`, `PixelText.ts:62-81` | **Alto** |
| H4 | `SettingsService.read()` se llama 2× por actualización de HUD (2 `localStorage.getItem` + `JSON.parse`). | `GameScene.ts:811,814` | Medio |
| H5 | Con el mapa abierto, `minimapCells()` + `MapScene.render()` se ejecutan **60 Hz**; `minimapCells` usa `findIndex`/`some` anidados. | `GameScene.ts:1144-1161`, `823-865`, `MapScene.ts:55-120` | **Alto** solo con TAB |
| H6 | `updateRoomCombat` crea ~10 puntos por enemigo/frame y `isWalkable` hace `.some()` sobre todas las entidades por muestra. | `RoomCombat.ts`, `RoomView.ts:451-461` | Medio |
| H7 | `applyCombatUpdate` crea un `Map`, dos literales de punto y hace dos `Array.find` (`activeBoss`) por frame. | `GameScene.ts:1230-1268` | Medio |
| H8 | `HexStringToColor()` parsea el color y crea un objeto por enemigo y frame. | `GameScene.ts:612` | Bajo |
| H9 | `GameScene` registra `events.on(RESUME)` y no lo quita en SHUTDOWN; se acumula una llamada por partida. | `GameScene.ts:206-215` | Medio-bajo |
| H10 | Bundle: chunk de Phaser ~1,68 MB de ~1,85 MB totales. Sin source maps (correcto). | `dist/`, `vite.config.ts:69-82` | Informativo |

---

## 1. Reglas inviolables (leer antes de cada fase)

1. **No tocar** valores de `BASE_STATS`, `content/*.json`, conversiones de stats, `fireProjectile`, cadencia, timers de invulnerabilidad ni prioridad de `resolveFireDirection`.
2. **No cambiar la frecuencia** de `updateHud()` (250 ms) ni los eventos que disparan `saveRun()` (entrar en sala, daño, despeje, objeto, bomba, carta, pausa, salida). **No debouncear ni diferir guardados**: cambiaría las garantías de persistencia.
3. **No eliminar ni reordenar** textos, avisos, colores ni formas. La salida debe ser **pixel-idéntica**; verificar con capturas antes/después de cada fase.
4. Los **259+ tests existentes deben seguir pasando sin editar expectativas**. Si un test falla, la optimización cambió comportamiento: revertir.
5. Solo se permite introducir código nuevo en `import.meta.env.DEV` para **medir** (contadores, `performance.now()`), nunca lógica que afecte a producción.
6. Cada fase termina con: `npm test`, `npm run typecheck`, `npm run build` y una comprobación manual en navegador (disparo sostenido, recibir daño, bomba, pausa/reanudar, TAB y 3 partidas seguidas).

---

## 2. Orden respecto al prompt de jefes

| Orden | Tarea | Por qué |
|---|---|---|
| 1 | **O1** (fuga de `roomLayer`) | Independiente; toca `drawRoom()`, que luego usarán los pedestales. |
| 2 | **Jefes Fase 3** (objetos de pool) | Independiente de render. |
| 3 | **O2 + O3** (redraw dinámico y HUD) | Deben terminar **antes** de la Fase 4 de jefes, que añadirá el pedestal a `drawRoom()`/`redrawDynamic()`. |
| 4 | **Jefes Fase 4** (pedestal y escalera en `(7,6)` / `(7,2)`) | Se implementa sobre las APIs ya optimizadas: `drawRoom()` idempotente y flag de cambios dinámicos. |
| 5 | **O4 + O5** (mapa y asignaciones) | Afectan al loop; se validan con el pedestal ya integrado. |
| 6 | **Jefes Fase 5** (documentación y balance) | Incluye el resumen de optimización. |

---

## 3. Fase O1 — `drawRoom()` idempotente (sin fugas)

**Prompt:**

> Haz que `drawRoom()` sea seguro de llamar repetidamente: al inicio, destruye
> el `Container` anterior (`this.roomLayer?.destroy(true)`) antes de crear el
> nuevo, de modo que no queden contenedores huérfanos en la display list.
> Comprueba que `drawStairs()`, `drawDoors()` y `drawFloorControlHints()` siguen
> añadiéndose al contenedor vigente y que no se use ninguna referencia al
> anterior después de destruirlo. No cambies el orden de dibujo ni los colores.
>
> Añade una comprobación DEV-only (detrás de `import.meta.env.DEV`) que exponga
> el número de hijos de la display list, y verifica manualmente que tras 50
> llamadas a `drawRoom()` en la misma sala (disparando a un jefe) ese número no
> crece. Compara una captura antes y después: deben verse idénticas.
> No cambies cuándo se llama a `drawRoom()`.
>
> Verifica con `npm test`, `npm run typecheck`, `npm run build` y la comprobación
> manual de fuga.

**Criterios de aceptación:** cero contenedores acumulados; imagen idéntica; ningún test modificado.

---

## 4. Fase O2 — `redrawDynamic()` sin trabajo redundante

**Prompt:**

> Reduce el trabajo por frame del graphics dinámico **sin cambiar lo que se ve**:
>
> 1. Elimina el `redrawDynamic()` de `fire()` (`GameScene.ts:1000`): `applyCombatUpdate()`
>    ya lo llama al final del mismo frame, así que el segundo dibujado es
>    redundante. Comprueba que el proyectil sigue apareciendo en el frame en que
>    se dispara.
> 2. Cachea el color de cada variante una sola vez: convierte `color` a número
>    al cargar `enemies.json` (o memoiza `HexStringToColor` por string en un
>    `Map`) para no parsear por enemigo y frame. El color resultante debe ser
>    exactamente el mismo.
> 3. Cachea la clave de sala y el `RoomLootState` de la sala actual en
>    `enterRoom()` para que `lootState()` no reconstruya el string y haga
>    `Map.get` cada frame.
> 4. Introduce un flag `dynamicDirty` que marque los cambios estructurales
>    (aparición/muerte de combatientes, spawn/expiración de proyectiles, loot
>    recogido, pedestal creado/recogido, cambio de fase del jefe, textura de
>    jefe cargada). `redrawDynamic()` solo reconstruye el graphics cuando el flag
>    está activo; en los demás frames se limita a actualizar posiciones de los
>    objetos ya existentes. **Si esto requiere migrar enemigos/proyectiles a
>    `Image`s persistentes**, hazlo en un sub-paso separado y conserva sombras,
>    ojos y barras de HP exactamente iguales. Si no puedes garantizar
>    equivalencia visual, deja el redibujado completo y limitate a los puntos
>    1-3.
>
> No modifiques `updateRoomCombat`, la cadencia, el daño ni el orden de los
> proyectiles. Verifica con `npm test`, `npm run typecheck`, `npm run build` y
> capturas comparativas en combate con 5 enemigos y con jefe.

**Criterios de aceptación:** un solo redibujado por frame como máximo; color y posiciones idénticos; proyectil visible desde el primer frame.

---

## 5. Fase O3 — HUD con diff y caché de texto

**Prompt:**

> Mantén `updateHud()` a 250 ms pero evita redibujar si nada cambió:
>
> 1. Lee `settings.read()` **una sola vez** por actualización y reutiliza el
>    resultado para `foundHud` y `extraHud` (`GameScene.ts:811,814`).
> 2. Cachea los strings formateados por valor de entrada (reloj
>    `formatRunTime`, contadores `formatPickupCount`, banner de piso,
>    `describeItem`) en un `Map` pequeño dentro de `GameHud`, para no repetir
>    normalización y medición de glifos.
> 3. Calcula una **firma** de los campos del `GameHudModel` que afectan al dibujo
>    (incluye `formatRunTime(elapsedMs)`, que cambia 1×/s). Si la firma es igual
>    a la anterior, haz `return` antes de `g.clear()`. Si cambia, redibuja todo
>    igual que ahora.
> 4. Opcional en DEV: contador de redibujados reales del HUD para confirmar que
>    baja de 4/s a ~1/s en reposo.
>
> No cambies ningún texto, color, posición ni la cadencia de llamada a
> `updateHud()`. No caches el modelo por referencia: compara valores.
>
> Verifica con `npm test`, `npm run typecheck`, `npm run build` y capturas del
> HUD con Found HUD ON/OFF, 0/6 cargas, jefe vivo y avisos activos.

**Criterios de aceptación:** HUD pixel-idéntico; menos redibujados; settings leídos 1× por update.

---

## 6. Fase O4 — Mapa y minimapa sin trabajo a 60 Hz

**Prompt:**

> Evita reconstruir el grafo del minimapa cada frame:
>
> 1. Precalcula una vez por piso (`enterFloor()`) la relación
>    `door → sala vecina` en un `Map`, y reutilízala en `minimapCells()` en lugar
>    de los `findIndex`/`some` anidados. El resultado debe ser exactamente el
>    mismo (mismas celdas visitadas/reveladas y mismo orden).
> 2. Cachea el array devuelto por `minimapCells()` e invalícalo solo cuando
>    cambie `visitedRooms`, la sala actual o el piso.
> 3. Limita `map.refresh()` a la misma cadencia del HUD (250 ms) mientras TAB
>    está abierto. El reloj del mapa puede actualizarse a 4 Hz, igual que el del
>    HUD; no es jugabilidad.
> 4. En `MapScene.render()`, salta el dibujado si la firma de `cells` +
>    `floorName` + `formatRunTime` + `score` no cambió.
>
> No cambies la información mostrada, los glifos 3×3 ni el hecho de que la
> partida siga activa con el mapa abierto.
>
> Verifica con `npm test`, `npm run typecheck`, `npm run build` y comprobación
> manual: abrir TAB en sala grande, moverse, cerrar y comparar captura.

**Criterios de aceptación:** 0 reconstrucciones del grafo por frame; mapa idéntico; partida sigue corriendo.

---

## 7. Fase O5 — Asignaciones del loop (solo con equivalencia demostrable)

**Prompt:**

> Reduce asignaciones por frame **únicamente donde la equivalencia sea
> demostrable por test**:
>
> 1. `applyCombatUpdate()`: sustituye el `new Map(...)` de estados anteriores
>    por un array booleano reutilizado; calcula `activeBoss()` una sola vez;
>    reutiliza un único objeto `Point` para `player` y `rewardPosition`.
> 2. `updateRoomCombat()` / `canStand()`: reutiliza el array de 5 muestras y sus
>    objetos en vez de crear 10 puntos por enemigo y frame. Mantén el mismo
>    orden de comprobación y el mismo resultado de colisión.
> 3. Compacta `combat.projectiles` en el propio array conservando el orden
>    exacto (los tests de colisión y los IDs deben seguir pasando igual).
> 4. Reutiliza el objeto de retorno cuando no haya cambios, sin mutar el
>    `EMPTY_RESULT` compartido.
>
> **No** cambies el orden de actualización (disparo → combate → recogida →
> cámara → escalera → puertas), porque eso alteraría la cadencia ya corregida.
> Añade tests de orden de proyectiles y de colisión antes de tocar el código.
>
> Verifica con `npm test`, `npm run typecheck`, `npm run build` y una partida
> completa con disparo sostenido y jefe.

**Criterios de aceptación:** mismos IDs, mismos HP, mismos eventos; menos objetos por frame; ningún test cambiado.

---

## 8. Fase O6 — Cierre, listeners y medición

**Prompt:**

> Termina la limpieza:
>
> 1. Registra el listener `RESUME` de `GameScene` con `events.on` **y quítalo en
>    SHUTDOWN** (`this.events.off(Phaser.Scenes.Events.RESUME, handler)`), igual
>    que hace `PauseScene` con `WAKE`. Guarda el handler en un campo para poder
>    referenciarlo.
> 2. Cachea los ajustes leídos de `SettingsService` en memoria e invalídalos al
>    cambiar una opción o al volver de pausa (`RESUME`). Sigue respetando los
>    toggles en vivo.
> 3. Documenta en `README.md` y `docs/PLAN.md` qué se optimizó y qué **no** se
>    tocó (stats, cadencia, guardado, input). No cambies cifras de balance.
> 4. Añade `docs/PERF_NOTES.md` con: cómo medir con DevTools (Performance y
>    Memory), el contador DEV de redibujados del HUD y el procedimiento de
>    comparación visual. No incluyas números inventados: si no se midió, di
>    «estimado».
>
> Verificación final: `npm test`, `npm run typecheck`, `npm run build`, tres
> partidas seguidas sin crecimiento de heap y sin errores de consola.

**Criterios de aceptación:** sin listeners acumulados; ajustes en vivo intactos; documentación honesta sobre lo medido y lo estimado.

---

## 9. Comandos de verificación

```powershell
npm test
npm run typecheck
npm run build
```

> En equipos cargados, Vitest puede lanzar `TestTimeoutError` en tests de
> generación de mapas (no relacionados). Repetir con:
> `npx vitest run --pool=threads --maxWorkers=2 --testTimeout=60000`.
