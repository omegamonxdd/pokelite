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

Los enemigos genéricos actuales no tienen especie ni carpeta: siguen
dibujándose como círculos hasta recibir una. Si falta una carpeta, se usa el
mismo fallback sin textura rota ni petición extra.

Ejemplo de origen:

```text
C:\Users\omegamon\Desktop\Pichu_Sprites
```
