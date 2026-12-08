# Sprites PMD — jefes

Procedencia: **PMD Collab / SpriteCollab** (<https://sprites.pmdcollab.org>).
Cada carpeta de especie se copia manualmente; el juego no descarga nada.

Convenio por especie:

```text
jefes/<slug>/
  AnimData.xml
  Walk-Anim.png
  Faint-Anim.png
```

- `<slug>` es un nombre seguro: minúsculas, números y guiones simples.
- Solo se usan las capas `-Anim`; las capas `-Offsets` y `-Shadow` no se incluyen.
- Las animaciones declaradas sin `-Anim.png` se ignoran.

Los jefes derivan su carpeta de `sprite.species` / `sprite.forms`:

| Jefe / forma | `species` o `form` | Carpeta |
| --- | --- | --- |
| Wishiwashi (solo) | `746` | `wishiwashi` |
| Wishiwashi (cardumen) | `wishiwashi-school` | `wishiwashi-school` |
| Pidgeot | `18` | `pidgeot` |

Si falta la carpeta, se mantiene el círculo de color sin textura rota ni
petición extra.
