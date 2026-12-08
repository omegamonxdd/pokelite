# Pokelite

Roguelite 2D de salas, inspirado en *The Binding of Isaac*, protagonizado por Pokémon. El jugador recorre seis pisos de cueva, limpia salas, recoge objetos y desciende tras derrotar al jefe de cada piso.

Proyecto **fan made, sin ánimo de lucro**. Pokémon y sus criaturas son propiedad de Nintendo, Game Freak y The Pokémon Company. Consulta los [créditos](../CREDITS.md) para las fuentes de sprites, fuentes tipográficas y librerías.

## Stack

- Phaser 4.2.1, Vite 6.4.6, TypeScript 5.7.2 en modo estricto y Vitest 5.1.2.
- `src/front`: escenas, HUD, menús y estilos. `src/back`: lógica pura y servicios.
- `content/`: datos JSON. `assets/`: sprites y fuentes. `tests/`: pruebas. `docs/`: documentación.
- Alias de importación: `@back/`, `@front/` y `@content/`.

## Puesta en marcha

```powershell
npm install
npm run dev        # servidor de desarrollo
npm run build      # typecheck + build de producción
npm test           # tests unitarios
npm run typecheck  # comprobación estricta de tipos
```

Con `npm run dev`, el juego está en `/`.

## Cómo se juega

| Acción | Tecla |
| --- | --- |
| Mover | WASD |
| Disparar | Flechas |
| Usar bomba | E |
| Usar carta | Q |
| Usar activo | ESPACIO |
| Abrir mapa | TAB |
| Pausa | ESC |

En los menús se navega con las flechas y se confirma con ENTER o ESPACIO; ESC vuelve atrás.

## Estado actual

Implementado: run de seis pisos con pools de salas por pareja, generación determinista por semilla, mapa de salas conectadas, combate, jefes aleatorios por pareja de pisos, botín, objetos pasivos, vida por medias corazones, bombas, objeto activo y cartas, hierba alta destructible, guardado por ranura, HUD y opciones.

Pendiente: los jefes finales, los personajes de desbloqueo que aún no tienen datos en el catálogo y el sistema de trinkets.

## Publicación

El juego se publica automáticamente en GitHub Pages al hacer push a `main`:

<https://omegamonxdd.github.io/pokelite/>

## Documentación

| Documento | Contenido |
| --- | --- |
| [Gameplay.md](Gameplay.md) | Bucle de run, sistemas, contenido y persistencia |
| [Salas.md](Salas.md) | Plantillas, validación, generación y render |
| [Ubicacion.md](Ubicacion.md) | Dónde tocar cada sistema, árbol y reglas de capas |
| [CREDITS.md](../CREDITS.md) | Atribuciones de sprites, fuentes y librerías |
| [LICENSE](../LICENSE) | Licencia del código |
