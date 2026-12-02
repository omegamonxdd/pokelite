# Notas de rendimiento (O1-O6)

Este documento describe **cómo medir** y qué se observó en las comprobaciones
locales. No cambia ningún valor de balance. Lo que no se midió aparece marcado
como **estimado**.

## Cómo medir

### DevTools → Performance

1. Abrir `npm run dev` y entrar en una partida con una seed fija.
2. En *Performance*, grabar ~10 s en tres escenarios: reposo, combate con
   disparo mantenido y TAB abierto en sala grande.
3. Comparar *Scripting* / *Rendering* / *Painting*. La optimización debe reducir
   trabajo redundante sin alterar la secuencia de eventos de entrada (mismos keys,
   mismo orden de actualización).

### DevTools → Memory

1. Tomar un *heap snapshot*, repetir tres partidas seguidas y tomar otro.
2. Usar *Compare* en lugar de mirar un único snapshot: un solo número no prueba
   una fuga.
3. Repetir la búsqueda de `GameScene`, `EventEmitter` y `Container` para ver si
   crece el número de objetos de escena/listeners.

## Contadores DEV

Solo existen con `import.meta.env.DEV`:

| Hook | Qué mide |
| --- | --- |
| `window.__pokeisaacDisplayChildren()` | Hijos de la display list de `GameScene`. Tras 50 llamadas a `drawRoom()` sigue en **4** (medido en O1). |
| `window.__pokeisaacHudRedraws()` | Redibujos reales de `GameHud`. `updateHud()` sigue llamándose cada 250 ms; el redibujo salta si la firma no cambia. En reposo se espera ~1/s por el reloj (**estimado**; medir con el contador). |
| `window.__pokeisaacMapStats()` | `{ rebuilds, refreshes }` del minimapa y del mapa. Con TAB abierto en sala grande `1x2`, `rebuilds` se mantuvo en **3** y `refreshes` subió **5 en ~1,3 s** (~4 Hz), medido en O4. |
| `scene.drawCount` de `MapScene` | Redibujos del mapa. Con la misma firma no aumenta; al cambiar el score aumenta **+1** (medido en O4). |

## Comparación visual

1. Usar la misma seed, personaje, dificultad y sala antes y después del cambio.
2. Para HUD/mapa, comparar **secuencias de comandos de dibujo**, no solo
   capturas: en O4, dos renders con la misma firma produjeron **4318 comandos
   idénticos** (`clear`, `fillStyle`, `fillRect`, `lineStyle`, `strokeRect`,
   `lineBetween`). Las capturas de escenas animadas pueden diferir por cámara,
   texturas PokeAPI o reloj aunque el dibujo estático sea igual.
3. Para congelar, pausar todas las escenas animadas y fijar `elapsedMs`; si aún
   hay diferencias, repetir con logging de `Graphics` en lugar de píxeles.
4. En O2, el HUD omitido frente al redibujo forzado dio **0 píxeles de
   diferencia** y el proyectil apareció en el mismo frame del disparo.

## Observaciones de la sesión final (O6)

- Tres reinicios seguidos de `GameScene`: `events.listenerCount('resume')` se
  mantuvo en **1** y los hijos de la display list en **4**. El listener `RESUME`
  se quita en `SHUTDOWN`, igual que `WAKE` en `PauseScene`.
- `performance.memory.usedJSHeapSize` pasó de **26,4 MB** a **30,8 MB** en esos
  tres reinicios, sin GC forzado. Un `heap.compare` entre dos snapshots no mostró
  crecimiento de `GameScene` ni de listeners; los deltas fueron de objetos del
  motor (`InstructionStream`, `heap number`, buffers). **No se interpreta como
  fuga**, pero tampoco se afirma que el heap sea plano: solo se descartó la
  acumulación de listeners/escenas.
- La caché de ajustes se invalidó al escribir una opción y al reanudar: un
  `extraHud: false` escrito desde otra instancia de `SettingsService` se vio en
  la caché de la partida después del `RESUME`. Los toggles en vivo siguen
  funcionando.
- Pausa/reanudar con `ESC`, TAB y disparo/bomba: partida activa, 4 disparos en
  600 ms, bomba gastada y consola sin errores.

## Qué no se tocó

- `BASE_STATS`, conversiones de stats, `fireProjectile`, cadencia, timers de
  invulnerabilidad ni prioridad de `resolveFireDirection`.
- Frecuencia de `updateHud()` (250 ms) ni eventos de `saveRun()`. No hay
  debounce ni guardados diferidos.
- Textos, colores, posiciones, recompensas ni balance de enemigos normales.

El ahorro global de CPU es **estimado**: no se aisló un benchmark comparativo
antes/después. Lo que sí está medido son los contadores y las comparaciones
visuales indicadas arriba.
