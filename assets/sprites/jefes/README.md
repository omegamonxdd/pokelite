# Sprites PMD — jefes

Procedencia: **PMD Collab (copia manual)**. El usuario copia cada carpeta de
especie desde su colección local; el juego no descarga nada.

Convenio por especie:

```text
jefes/<slug>/
  AnimData.xml
  <Anim>-Anim.png
  <Anim>-Offsets.png
  <Anim>-Shadow.png
```

- `<slug>` es un nombre seguro: minúsculas, números y guiones simples.
- `AnimData.xml` declara `FrameWidth`, `FrameHeight` y `Duration` de cada
  animación.
- La capa `-Anim` es la única que se usa en esta entrega; `-Offsets` y
  `-Shadow` se conservan para una fase posterior.

Los jefes derivan su carpeta de `sprite.species` / `sprite.forms`:

| Jefe / forma | `species` o `form` | Carpeta |
| --- | --- | --- |
| Wishiwashi (solo) | `746` | `wishiwashi` |
| Wishiwashi (cardumen) | `wishiwashi-school` | `wishiwashi-school` |
| Pidgeot | `18` | `pidgeot` |

Si falta la carpeta, se mantiene el círculo de color sin textura rota ni
petición extra.

Ejemplo de origen:

```text
C:\Users\omegamon\Desktop\Pichu_Sprites
```
