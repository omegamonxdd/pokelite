---
name: pokemon-roguelite-art
description: "Genera sprites e interfaz de pixel art 16 bits para un roguelite protagonizado exclusivamente por Pokémon y objetos (sin entrenadores humanos): criaturas 32/48/64 px, spritesheets de 5 fotogramas, ítems 24/32 px y UI estilo Pokémon, con Python y Pillow. Úsala cuando pidan sprites, animaciones, objetos o interfaz para Pokeisaac."
---

# Pokémon Roguelite Art

Genera **pixel art 16 bits** para un roguelite cuyos únicos protagonistas son **Pokémon y objetos**: nunca dibujes entrenadores humanos ni partes de cuerpo humano. Todo se dibuja en código Python con Pillow: primero la matriz o las primitivas exactas, después se valida, se guarda el PNG nativo y se genera su vista previa escalada.

## 1. Categorías y medidas exactas (nativas 1x)

| Categoría | Lienzo nativo | Notas |
| --- | --- | --- |
| Pokémon jugables / enemigos pequeños y medianos | 32×32 px | Vista cenital (*top-down*) o isométrico ligero. |
| Jefes y evoluciones grandes | 48×48 px u 64×64 px | Mismo estilo, más detalle y presencia en pantalla. |
| Bayas, MT, reliquias y objetos | 24×24 px o 32×32 px | **Alto contraste** para que destaquen sobre el suelo de la mazmorra. |
| Interfaz (UI) estilo 16-bit Pokémon | Rectangular (p. ej. 80×24, 96×48) | Bordes nítidos de 1–2 px, fondos sólidos o con *dithering* simple. |

- Guarda siempre el asset original en su **tamaño nativo** con fondo transparente (`RGBA`).
- La vista previa se genera siempre a **4×** con `NEAREST`. Opcionalmente admite **8×** con `--scale 8`.
- **Nunca** uses `BILINEAR`, `BICUBIC`, `LANCZOS` ni ningún filtro suavizante.

### Animaciones base de Pokémon

Cada Pokémon se entrega como una **spritesheet horizontal** de **5 fotogramas** del mismo tamaño nativo:

| # | Fotograma | Descripción |
| --- | --- | --- |
| 0 | `idle_1` | Reposo, postura base. |
| 1 | `idle_2` | Reposo, respiración: 1 px de desplazamiento vertical. |
| 2 | `move_1` | Movimiento, paso A (desplazamiento y alteración de extremidades). |
| 3 | `move_2` | Movimiento, paso B. |
| 4 | `hurt` | Daño/ataque: parpadeo de paleta + ojos en «X». |

El ancho total de la hoja es `largo_del_lado × 5` y su alto es `largo_del_lado`. Ejemplo: un Pokémon de 32×32 produce una hoja de **160×32 px**.

## 2. Estilo visual y técnica

### Contorno (sel-out)

- Grosor de **1 píxel**, continuo y cerrado. Dibuja primero la silueta y después el relleno.
- El contorno es **oscuro en la base** y **ligeramente más claro en las zonas iluminadas** (canto superior-izquierdo). En el script, cada material expone `outline` y `outline_lit`.
- `#181818` se usa **solo en sombras profundas**: pupilas y huecos. Nunca como contorno general ni como relleno de áreas amplias.

### Paleta y sombreado

- **3 a 4 tonos por color**: `outline`, `shadow`, `base` y `light` (más la variante `outline_lit` del contorno). Paleta vibrante de 16 bits.
- Iluminación fija desde **arriba-izquierda**: `light` en el cuadrante superior-izquierdo, `shadow` en el inferior-derecho, con bloques duros (`pieslice`/`polygon`/`rectangle`).
- **Sin gradientes ni antialiasing**: todos los píxeles son opacos (alpha 0 o 255). Pillow dibuja sin suavizado por defecto.

### Legibilidad de la interfaz

- Bordes de **1–2 px** en tonos oscuros azulados, nunca negros puros.
- Fondos **sólidos** o con **tramas de píxeles** (*checker/dithering* simple) siempre detrás del texto, jamás sobre él.
- Texto dibujado con la matriz `FONT_3x5` del script: caracteres nítidos de 3×5 px escalados por enteros.

## 3. Flujo de trabajo en Python

1. **Elige la categoría y el tamaño** según la tabla. Define solo Pokémon y objetos.
2. **Dibuja en `scripts/render_sprite.py`** con `new_canvas()`, matrices 1:1 (`paint_matrix()`) y primitivas exactas (`ellipse`, `rectangle`, `polygon`, `pieslice`, `arc`). Usa `tones(material)` para mantener los 4 tonos consistentes y `lit arc/line` para el sel-out iluminado.
3. **Animación**: una función `draw_*_base()` devuelve el fotograma 0; `animation_frames()` genera los 5 fotogramas (desplazamiento con `ImageChops.offset` y parpadeo de paleta para `hurt`), y `build_sheet()` los concatena.
4. **Valida** con `validate_asset()`: tamaño, transparencia dura, margen, rango de paleta y uso restringido de `#181818`.
5. **Guarda** con `save_asset()`:
   - Nativo en `assets/sprites/` para criaturas y objetos.
   - Nativo en `assets/ui/` para la interfaz.
   - Vista previa `4x`/`8x` en `assets/preview/` (créala si no existe) con `NEAREST`.
6. **Revisa la vista previa** y corrige contorno, contraste o legibilidad antes de integrar el asset en el juego.

## Uso del script

Instala la dependencia si hace falta:

```bash
python -m pip install pillow
```

Genera todos los assets de ejemplo:

```bash
python .opencode/skills/pokemon-roguelite-art/scripts/render_sprite.py
```

Genera uno solo y cambia la escala de la vista previa:

```bash
python .opencode/skills/pokemon-roguelite-art/scripts/render_sprite.py --asset berry --scale 8
```

Cambia el directorio base de salida:

```bash
python .opencode/skills/pokemon-roguelite-art/scripts/render_sprite.py --assets-root assets
```

Assets incluidos como referencia: `electric_mouse` y `fire_boss` (spritesheets de 5 fotogramas), `berry`, `tm_disc`, `relic`, `hp_bar` y `dialogue_box`.

## Cómo ampliar la skill

Añade una función que devuelva una imagen RGBA y regístrala en `ASSETS`:

```python
def draw_my_pokemon_base() -> Image.Image:
    img, d = new_canvas(32)
    water = tones("water")
    d.ellipse((4, 4, 28, 28), fill=water["outline"])          # sel-out 1 px
    d.arc((4, 4, 28, 28), 180, 270, fill=water["outline_lit"]) # canto iluminado
    d.ellipse((6, 6, 26, 26), fill=water["base"])
    d.pieslice((6, 6, 26, 26), 0, 90, fill=water["shadow"])
    d.pieslice((6, 6, 26, 26), 180, 270, fill=water["light"])
    return img

ASSETS["my_pokemon"] = {
    "kind": "sheet", "size": 32, "folder": "sprites",
    "draw": draw_my_pokemon_base,
    "hurt_map": hurt_map("water"),
    "hurt_eyes": [(9, 10, 14, 16), (18, 10, 23, 16)],
}
```

Para un objeto suelto usa `"kind": "still"` y `"size": 24` o `32`. Para UI, `"folder": "ui"` y un tamaño rectangular `(ancho, alto)`.

## Checklist antes de dar por terminado un asset

- [ ] Solo Pokémon y objetos; no hay entrenadores humanos.
- [ ] Lienzo nativo correcto: 32/48/64 para criaturas, 24/32 para objetos, rectangular para UI.
- [ ] Si es criatura: spritesheet horizontal de 5 fotogramas (2 idle, 2 move, 1 hurt).
- [ ] Contorno de 1 px con `outline` oscuro y `outline_lit` en el canto superior-izquierdo.
- [ ] `#181818` únicamente en pupilas o huecos profundos.
- [ ] 3–4 tonos por material, luz arriba-izquierda, sin gradientes ni antialiasing.
- [ ] Objetos con alto contraste sobre el suelo; UI con bordes nítidos y texto legible.
- [ ] Fondo transparente, alpha solo 0 o 255.
- [ ] PNG nativo en `assets/sprites/` o `assets/ui/` y vista previa 4×/8× en `assets/preview/` (créala si no existe) con `NEAREST`.
