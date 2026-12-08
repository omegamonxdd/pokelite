# Sprites PMD — enemigos

Procedencia: **PMD Collab (copia manual)**. El usuario copia cada carpeta de
especie desde su colección local; el juego no descarga nada.

Convenio por especie:

```text
enemigos/<slug>/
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

Makuhita es el enemigo normal actual: usa únicamente `Walk-Anim.png` y
`Faint-Anim.png` en las cuatro direcciones cardinales. `Idle`, `Attack` y el
resto de animaciones pueden estar declaradas en `AnimData.xml`; si no existe su
`-Anim.png`, se ignoran. Cualquier variante sin carpeta válida sigue usando el
fallback circular, sin textura rota ni petición extra.

Ejemplo de origen:

```text
C:\Users\omegamon\Desktop\Pichu_Sprites
```
