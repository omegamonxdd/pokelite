# Pokelite

Roguelite 2D de salas inspirado en *The Binding of Isaac*, protagonizado por
Pokémon. Desciende por seis pisos de cueva, limpia salas, consigue objetos y
derrota al jefe de cada piso.

> **Fan made y sin ánimo de lucro.** Pokémon es propiedad de Nintendo, Game
> Freak y The Pokémon Company. Este proyecto no está afiliado a ellos y no
> vende ni licencia material de la franquicia. Atribuciones completas en
> [CREDITS.md](CREDITS.md).

## Jugar

El juego se publica automáticamente en GitHub Pages:

**<https://omegamonxdd.github.io/pokelite/>**

## Características

- Run de seis pisos con pools de salas por pareja y generación determinista por
  semilla.
- Mapa de salas conectadas, salas secretas revelables con bombas y salas de
  jefe.
- Combate cuerpo a cuerpo, a distancia e invocadores, con sprites animados de
  *Pokémon Mystery Dungeon*.
- Objetos pasivos, cartas, objeto activo, bombas, cofres y hierba alta
  destructible.
- Vida por medias corazones y daño entrante escalado por dificultad y piso.
- Guardado por ranura, tres archivos y progreso persistente.

## Controles

| Acción | Tecla |
| --- | --- |
| Mover | WASD |
| Disparar | Flechas |
| Usar bomba | E |
| Usar carta | Q |
| Usar activo | ESPACIO |
| Abrir mapa | TAB |
| Pausa | ESC |

En los menús se navega con las flechas y se confirma con ENTER o ESPACIO; ESC
vuelve atrás.

## Desarrollo

```powershell
npm install
npm run dev        # servidor de desarrollo en http://localhost:5173
npm run build      # typecheck + build de producción en dist/
npm test           # suite de Vitest
npm run typecheck  # comprobación estricta de tipos
```

Requisitos: Node.js 20 o superior.

### Estructura

```text
src/back/       lógica pura, servicios y persistencia
src/front/      escenas de Phaser, HUD, menús y estilos
content/        catálogos y plantillas en JSON
assets/         sprites, tipografías e interfaz
tests/          pruebas unitarias y utilidades compartidas
docs/           documentación técnica
```

## Documentación

| Documento | Contenido |
| --- | --- |
| [docs/Readme.md](docs/Readme.md) | Stack, comandos y estado del proyecto |
| [docs/Gameplay.md](docs/Gameplay.md) | Bucle de run, sistemas, contenido y persistencia |
| [docs/Salas.md](docs/Salas.md) | Plantillas, validación, generación y render |
| [docs/Ubicacion.md](docs/Ubicacion.md) | Dónde tocar cada sistema y reglas de capas |

## Créditos y licencia

- Autor: **OMEGAMON** ([omegamonxdd](https://github.com/omegamonxdd)).
- Código bajo licencia [MIT](LICENSE).
- Sprites, tipografías y marcas de terceros: ver [CREDITS.md](CREDITS.md).

Pokemon © Nintendo / Creatures Inc. / GAME FREAK inc. Pokémon y los nombres de
las criaturas son marcas registradas de sus titulares. Este es un proyecto de
fanáticos, gratuito y sin fines comerciales.
