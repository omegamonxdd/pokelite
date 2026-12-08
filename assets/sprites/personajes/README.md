# Sprites PMD — personajes

Procedencia: **PMD Collab (copia manual)**. El usuario copia cada carpeta de
especie desde su colección local; el juego no descarga nada.

Convenio por especie:

```text
personajes/<slug>/
  AnimData.xml
  Idle-Anim.png
  Sleep-Anim.png
  Walk-Anim.png
  Hurt-Anim.png
  Shock-Anim.png
  Faint-Anim.png
```

- `<slug>` es un nombre seguro: minúsculas, números y guiones simples
  (`eevee`, `pikachu`, `bulbasaur`, `charmander`).
- `AnimData.xml` declara `FrameWidth`, `FrameHeight` y `Duration` de cada
  animación.
- Solo se conservan las capas `-Anim` que usa el jugador. Las animaciones
  declaradas sin PNG se ignoran; las capas `-Offsets` y `-Shadow` no se usan y
  se han retirado para no empaquetar archivos muertos.
- No anides copias completas de PMD dentro de `personajes/`: Vite empaqueta
  cualquier `*-Anim.png` que encuentre un nivel por debajo, aunque su carpeta no
  sea un slug válido.

Ejemplo de origen:

```text
C:\Users\omegamon\Desktop\Pichu_Sprites
```

Si falta la carpeta o una animación, se mantiene el retrato de reserva sin
textura rota ni petición extra.
