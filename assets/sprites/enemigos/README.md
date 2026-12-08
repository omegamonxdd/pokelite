# Sprites PMD — enemigos

Procedencia: **PMD Collab / SpriteCollab** (<https://sprites.pmdcollab.org>).
Cada carpeta de especie se copia manualmente; el juego no descarga nada.

Convenio por especie:

```text
enemigos/<slug>/
  AnimData.xml
  Walk-Anim.png
  Faint-Anim.png
```

- `<slug>` es un nombre seguro: minúsculas, números y guiones simples.
- Solo se usan `Walk` y `Faint`, en las cuatro direcciones cardinales (filas 0,
  2, 4 y 6 de la hoja PMD). No hay diagonales.
- `AnimData.xml` declara `FrameWidth`, `FrameHeight` y `Duration` de cada
  animación. Las animaciones declaradas sin `-Anim.png` se ignoran.
- Las capas `-Offsets` y `-Shadow` no se usan y no se incluyen en el repositorio.
- Makuhita es el enemigo normal actual. Cualquier variante sin carpeta válida
  sigue usando el fallback circular, sin textura rota ni petición extra.
