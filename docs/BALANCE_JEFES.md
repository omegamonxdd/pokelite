# Balance provisional de jefes

Valores orientativos de la entrega `Wishiwashi` / `Pidgeot`. Se recogen aquí para
hacer explícita la intención de diseño, **sin fijarlos como definitivos**: las
stats efectivas siguen leyéndose de `content/enemies/enemies.json`,
`content/bosses/pools.json` y `content/items/items.json`.

| Jefe | HP | Velocidad | Radio | Daño | Fase | Intención |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| `wishiwashi` | 40 | 0,9 | 0,4 | 2 | `solo` ≥ 75 % HP; `school` < 75 % (×1,1 vel) | Tanque lento que entra en cardumen al perder sangre. |
| `pidgeot` | 30 | 1,25 | 0,38 | 2 | — | Alternativa rápida y frágil, misma amenaza de contacto. |

La fase de `wishiwashi` se deriva solo de `hp / maxHp` con umbral `0,75`: con
40/40 o 30/40 sigue `solo`; con 29/40 pasa a `school`. El multiplicador `1,1`
se aplica únicamente al jefe en cardumen (0,9 → 0,99 celdas/s) dentro de la IA
de persecución existente. No se añaden patrones de ataque, invocaciones ni
estados nuevos: solo cambia la velocidad y el sprite/HUD.

Se eligió una pareja de pool para los pisos 1-2 con un jefe por piso y
exclusión del ya visto, de modo que una partida completa vea ambos sin
repetición y la elección sea reproducible desde `(seed, piso, sala)`.

El pedestal de jefe ofrece el objeto `5` «PAÑUELO ELECCIÓN» (+0,3 vel) o el
`6` «CINTA ELECCIÓN» (+1 daño, +0,1 cadencia, −0,3 vel), excluyendo los objetos
ya poseídos. Son
objetos base del pool `boss`: siempre disponibles, sin desbloqueos ni logros.
La escalera se coloca en `(7,2)` y el pedestal en `(7,6)` para que no se
solapen y ambos se deriven de la sala despejada, sin estado extra.

Los jefes actuales no entregan marcas de personaje ni
`achievement.first_boss`; `mark.pradera` y las demás marcas siguen siendo
placeholders inactivos para futuros jefes de historia.

Los enemigos normales, `BASE_STATS`, las conversiones de stats, la cadencia de
disparo y la invulnerabilidad no se modifican. Las cifras de personajes, objetos
y enemigos del README siguen siendo igualmente provisionales.
