# Sprites PMD — personajes

Procedencia: **PMD Collab (copia manual)**. El usuario copia cada carpeta de
especie desde su colección local; el juego no descarga nada.

Convenio por especie:

```text
personajes/<slug>/
  AnimData.xml
  <Anim>-Anim.png
  <Anim>-Offsets.png
  <Anim>-Shadow.png
```

- `<slug>` es un nombre seguro: minúsculas, números y guiones simples
  (`eevee`, `pikachu`, `bulbasaur`, `charmander`).
- `AnimData.xml` declara `FrameWidth`, `FrameHeight` y `Duration` de cada
  animación.
- La capa `-Anim` es la única que se usa en esta entrega; `-Offsets` y
  `-Shadow` se conservan para una fase posterior.

Ejemplo de origen:

```text
C:\Users\omegamon\Desktop\Pichu_Sprites
```

Si falta la carpeta o una animación, se mantiene el retrato de reserva sin
textura rota ni petición extra.
