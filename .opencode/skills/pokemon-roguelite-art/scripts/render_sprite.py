#!/usr/bin/env python3
"""Genera sprites e interfaz pixel art 16 bits para un roguelite de Pokémon.

Reglas aplicadas:
- Solo Pokémon y objetos; nunca entrenadores humanos.
- Criaturas: 32x32, 48x48 o 64x64 nativas (top-down / isométrico ligero).
- Animaciones: spritesheet horizontal de 5 fotogramas (2 idle, 2 move, 1 daño).
- Objetos: 24x24 o 32x32 con alto contraste.
- UI: bordes de 1-2 px, fondos sólidos o con dithering simple.
- Sel-out de 1 px: contorno oscuro en la base y más claro en el canto iluminado.
- #181818 SOLO en sombras profundas (pupilas y huecos).
- 3-4 tonos por material (outline, shadow, base, light), luz arriba-izquierda.
- Sin gradientes ni antialiasing; escalado SOLO con NEAREST.

Uso:
    python .opencode/skills/pokemon-roguelite-art/scripts/render_sprite.py
    python .opencode/skills/pokemon-roguelite-art/scripts/render_sprite.py --asset berry --scale 8
"""

from __future__ import annotations

import argparse
from pathlib import Path

try:
    from PIL import Image, ImageChops, ImageDraw
except ImportError as exc:  # pragma: no cover - mensaje amigable
    raise SystemExit("Pillow no está instalado. Ejecuta: python -m pip install pillow") from exc


# ---------------------------------------------------------------------------
# Constantes de estilo
# ---------------------------------------------------------------------------

DEEP = "#181818"   # único negro: sombras profundas (pupilas y huecos)
WHITE = "#FFFFFF"  # brillos de ojos y realces de objeto

# 4 tonos por material + variante clara del contorno para el canto iluminado.
# Orden: outline, shadow, base, light, outline_lit.
TONES: dict[str, tuple[str, str, str, str, str]] = {
    "electric": ("#5A3A00", "#C8841A", "#F6D33C", "#FFF3A0", "#7A5200"),
    "fire":     ("#6B1E12", "#C33A1E", "#F2622E", "#FFB35C", "#8A2C16"),
    "water":    ("#143A63", "#2C6BB0", "#4FA8E8", "#A6E3FF", "#20548A"),
    "leaf":     ("#1E4D1A", "#3E8A2C", "#6CC24A", "#B6E878", "#2F6B24"),
    "berry":    ("#5E1626", "#B32A3E", "#FF5470", "#FFC2C8", "#86203A"),
    "gold":     ("#5A3B0A", "#B87A18", "#F2C33C", "#FFF0A8", "#7E560F"),
    "metal":    ("#2E3540", "#5E6B7A", "#9AA9BC", "#DCE6F2", "#414B58"),
    "cream":    ("#6A5230", "#B08D55", "#EAD3A0", "#FFF6DC", "#826638"),
    "stone":    ("#3A3A44", "#6A6A7A", "#A8A8BC", "#E2E2F0", "#51515E"),
}

# Colores de interfaz 16-bit: azulados oscuros, nunca negro puro.
UI_BORDER = "#242438"
UI_PANEL = "#1E2038"
UI_BG = "#3C3C58"
UI_DITHER = "#555575"
UI_TEXT = "#F0F0FF"
UI_ACCENT = "#7C8CE8"
GREEN = ("#1E5A2A", "#3CAA4A", "#8CE870")  # sombra, base, luz

# Brillo blanco de 1-2 px: "X" pinta, "." deja vacío. Nunca un degradado.
BRILLO_OJO = ["XX", ".."]

# 5 fotogramas: idle_1, idle_2, move_1, move_2, hurt.
FRAME_OFFSETS = ((0, 0), (0, 1), (0, -1), (0, 1))
FRAME_NAMES = ("idle_1", "idle_2", "move_1", "move_2", "hurt")

# __file__ = <root>/.opencode/skills/pokemon-roguelite-art/scripts/render_sprite.py
SKILL_DIR = Path(__file__).resolve().parents[1]
PROJECT_ROOT = Path(__file__).resolve().parents[4]
DEFAULT_ASSETS = PROJECT_ROOT / "assets"

NEAREST = getattr(Image, "Resampling", Image).NEAREST


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def rgba(color: str) -> tuple[int, int, int, int]:
    """Hex -> tupla RGBA opaca."""
    h = color.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def tones(material: str) -> dict[str, str]:
    """Devuelve {'outline', 'shadow', 'base', 'light', 'outline_lit'}."""
    outline, shadow, base, light, outline_lit = TONES[material]
    return {
        "outline": outline,
        "shadow": shadow,
        "base": base,
        "light": light,
        "outline_lit": outline_lit,
    }


def new_canvas(size: int | tuple[int, int]) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    """Lienzo RGBA transparente. Pillow dibuja sin antialiasing por defecto."""
    w, h = size if isinstance(size, tuple) else (size, size)
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def paint_matrix(
    draw: ImageDraw.ImageDraw,
    matrix: list[str],
    x: int,
    y: int,
    color: str,
) -> None:
    """Pinta una matriz de píxeles 1:1, sin escalado ni suavizado."""
    for row_idx, row in enumerate(matrix):
        for col_idx, char in enumerate(row):
            if char == "X":
                draw.point((x + col_idx, y + row_idx), fill=color)


def sel_out_ellipse(d: ImageDraw.ImageDraw, box: tuple[int, int, int, int], mat: dict[str, str]) -> None:
    """Sel-out elíptico: contorno oscuro + canto superior-izquierdo más claro."""
    d.ellipse(box, fill=mat["outline"])
    d.arc(box, 180, 270, fill=mat["outline_lit"], width=1)


def recolor(img: Image.Image, mapping: dict[tuple[int, int, int, int], tuple[int, int, int, int]]) -> Image.Image:
    """Sustituye colores exactos (RGBA) para el parpadeo del fotograma de daño."""
    out = img.copy()
    out.putdata([mapping.get(px, px) for px in out.getdata()])
    return out


def hurt_map(material: str) -> dict[tuple[int, int, int, int], tuple[int, int, int, int]]:
    """base -> shadow y light -> base: parpadeo sin introducir nuevos tonos."""
    mat = tones(material)
    return {
        rgba(mat["base"]): rgba(mat["shadow"]),
        rgba(mat["light"]): rgba(mat["base"]),
    }


def animation_frames(
    base: Image.Image,
    damage_map: dict[tuple[int, int, int, int], tuple[int, int, int, int]],
    hurt_eyes: tuple[tuple[int, int, int, int], ...] = (),
) -> list[Image.Image]:
    """Construye los 5 fotogramas a partir del fotograma de reposo base."""
    frames = [ImageChops.offset(base, dx, dy) for dx, dy in FRAME_OFFSETS]
    hurt = recolor(base, damage_map)
    d = ImageDraw.Draw(hurt)
    for (x0, y0, x1, y1) in hurt_eyes:
        d.line((x0, y0, x1, y1), fill=DEEP, width=1)
        d.line((x1, y0, x0, y1), fill=DEEP, width=1)
    frames.append(hurt)
    return frames


def build_sheet(frames: list[Image.Image]) -> Image.Image:
    """Concatena los fotogramas en una spritesheet horizontal."""
    size = frames[0].height
    sheet = Image.new("RGBA", (size * len(frames), size), (0, 0, 0, 0))
    for index, frame in enumerate(frames):
        sheet.paste(frame, (index * size, 0))
    return sheet


def validate_asset(
    img: Image.Image,
    name: str,
    expected_size: tuple[int, int],
    margin: int = 2,
    ui: bool = False,
) -> None:
    """Comprueba tamaño, transparencia dura, margen, paleta y uso de #181818."""
    if img.size != expected_size:
        raise ValueError(f"{name}: se esperaba {expected_size}, tiene {img.size}")

    alpha = img.getchannel("A")
    min_a, max_a = alpha.getextrema()
    if min_a not in (0, 255) or max_a not in (0, 255):
        raise ValueError(f"{name}: hay píxeles semitransparentes (antialiasing)")

    bbox = alpha.getbbox()
    if bbox is None:
        raise ValueError(f"{name}: el sprite está vacío")
    limit_w, limit_h = expected_size[0] - margin, expected_size[1] - margin
    if bbox[0] < margin or bbox[1] < margin or bbox[2] > limit_w or bbox[3] > limit_h:
        raise ValueError(f"{name}: contenido fuera del margen de {margin} px (bbox={bbox})")

    pixels = list(img.getdata())
    colors = {px[:3] for px in pixels if px[3] > 0}
    low, high = (4, 16) if ui else (6, 24)
    if not low <= len(colors) <= high:
        raise ValueError(f"{name}: la paleta tiene {len(colors)} colores; debe tener {low}-{high}")

    deep_rgb = rgba(DEEP)[:3]
    deep = sum(1 for px in pixels if px[3] > 0 and px[:3] == deep_rgb)
    budget = max(16, (img.width * img.height) // 16)
    if deep > budget:
        raise ValueError(f"{name}: #181818 fuera de sombras profundas ({deep} px)")


def save_asset(
    img: Image.Image,
    name: str,
    folder: str,
    scale: int,
    assets_root: Path,
) -> list[Path]:
    """Guarda el PNG nativo y una vista previa escalada con NEAREST."""
    native_dir = assets_root / folder
    preview_dir = assets_root / "preview"
    native_dir.mkdir(parents=True, exist_ok=True)
    preview_dir.mkdir(parents=True, exist_ok=True)

    native = native_dir / f"{name}.png"
    preview = preview_dir / f"{name}_{scale}x.png"
    img.save(native)
    img.resize((img.width * scale, img.height * scale), NEAREST).save(preview)
    return [native, preview]


# ---------------------------------------------------------------------------
# Criaturas (spritesheets de 5 fotogramas)
# ---------------------------------------------------------------------------

def draw_electric_mouse_base() -> Image.Image:
    """Pokémon pequeño 32x32: ratón eléctrico, orejas, cola rayo y mejillas."""
    img, d = new_canvas(32)
    e = tones("electric")
    c = tones("cream")
    f = tones("fire")

    # Orejas (detrás de la cabeza), con sel-out y puntas en sombra profunda.
    d.polygon([(7, 12), (4, 3), (13, 9)], fill=e["outline"])
    d.line((5, 4, 12, 9), fill=e["outline_lit"], width=1)
    d.polygon([(8, 11), (6, 5), (11, 9)], fill=e["base"])
    d.polygon([(5, 3), (6, 3), (6, 5)], fill=DEEP)

    d.polygon([(19, 9), (27, 3), (26, 13)], fill=e["outline"])
    d.line((26, 4, 20, 10), fill=e["outline_lit"], width=1)
    d.polygon([(21, 9), (25, 5), (24, 11)], fill=e["base"])
    d.polygon([(26, 3), (27, 3), (26, 5)], fill=DEEP)

    # Cola en forma de rayo.
    d.polygon([(23, 20), (28, 13), (27, 19), (29, 20), (24, 27), (22, 24)], fill=e["outline"])
    d.line((28, 14, 24, 25), fill=e["outline_lit"], width=1)
    d.polygon([(24, 20), (27, 15), (26, 20), (28, 21), (24, 25), (23, 23)], fill=e["base"])

    # Cuerpo cel-shaded.
    sel_out_ellipse(d, (7, 17, 24, 29), e)
    d.ellipse((9, 19, 22, 27), fill=e["base"])
    d.pieslice((9, 19, 22, 27), 0, 90, fill=e["shadow"])
    d.pieslice((9, 19, 22, 27), 180, 270, fill=e["light"])

    # Panza crema.
    d.ellipse((11, 21, 20, 27), fill=e["outline"])
    d.ellipse((12, 22, 19, 26), fill=c["base"])
    d.pieslice((12, 22, 19, 26), 180, 270, fill=c["light"])

    # Pies pequeños.
    for box in ((9, 26, 14, 29), (18, 26, 23, 29)):
        d.rectangle(box, fill=e["outline"])
        d.rectangle((box[0] + 1, box[1] + 1, box[2] - 1, box[3] - 1), fill=e["shadow"])

    # Cabeza grande y expresiva.
    sel_out_ellipse(d, (4, 6, 26, 21), e)
    d.ellipse((6, 8, 24, 19), fill=e["base"])
    d.pieslice((6, 8, 24, 19), 0, 90, fill=e["shadow"])
    d.pieslice((6, 8, 24, 19), 180, 270, fill=e["light"])

    # Mejillas rojas de tres tonos.
    for box in ((6, 14, 11, 18), (19, 14, 24, 18)):
        d.ellipse(box, fill=f["outline"])
        d.ellipse((box[0] + 1, box[1] + 1, box[2] - 1, box[3] - 1), fill=f["base"])
        d.point((box[0] + 1, box[1] + 1), fill=f["light"])

    # Ojos amplios con pupila de sombra profunda y brillo de 2 px.
    for outer, inner, pupil, shine in (
        ((9, 10, 14, 16), (10, 11, 13, 15), (12, 13, 13, 15), (10, 11)),
        ((18, 10, 23, 16), (19, 11, 22, 15), (20, 13, 21, 15), (19, 11)),
    ):
        d.rectangle(outer, fill=e["outline"])
        d.rectangle(inner, fill=WHITE)
        d.rectangle(pupil, fill=DEEP)
        paint_matrix(d, BRILLO_OJO, shine[0], shine[1], WHITE)

    d.line((14, 17, 18, 17), fill=e["outline"], width=1)
    d.point((15, 17), fill=WHITE)
    d.point((17, 17), fill=WHITE)
    return img


def draw_pichu_base() -> Image.Image:
    """Pichu protagonista 48x48: orejas grandes, cola rayo y mejillas rojas."""
    img, d = new_canvas(48)
    e = tones("electric")
    c = tones("cream")
    b = tones("berry")

    # Orejas detrás de la cabeza: contorno, relleno, canto iluminado y punta oscura.
    for outer, inner, lit, tip in (
        ([(12, 14), (7, 3), (18, 10)], [(13, 13), (9, 5), (16, 10)],
         [(9, 5), (13, 13), (11, 8)], [(7, 3), (11, 4), (9, 8)]),
        ([(36, 14), (41, 3), (30, 10)], [(35, 13), (39, 5), (32, 10)],
         [(39, 5), (35, 13), (37, 8)], [(41, 3), (37, 4), (39, 8)]),
    ):
        d.polygon(outer, fill=e["outline"])
        d.polygon(inner, fill=e["base"])
        d.polygon(lit, fill=e["light"])
        d.polygon(tip, fill=DEEP)

    # Cola en forma de rayo, a la derecha y por detrás del cuerpo.
    d.polygon(
        [(31, 37), (40, 29), (38, 23), (45, 21), (40, 34), (43, 35), (33, 43)],
        fill=e["outline"],
    )
    d.line((40, 30, 35, 40), fill=e["outline_lit"], width=1)
    d.polygon(
        [(33, 37), (39, 29), (39, 25), (43, 23), (39, 33), (41, 34), (34, 41)],
        fill=e["base"],
    )
    d.polygon([(33, 37), (39, 29), (39, 25)], fill=e["light"])

    # Cuerpo pequeño con luz arriba-izquierda.
    sel_out_ellipse(d, (13, 25, 35, 45), e)
    d.ellipse((15, 27, 33, 43), fill=e["base"])
    d.pieslice((15, 27, 33, 43), 0, 90, fill=e["shadow"])
    d.pieslice((15, 27, 33, 43), 180, 270, fill=e["light"])

    # Panza crema.
    d.ellipse((18, 30, 30, 44), fill=e["outline"])
    d.ellipse((19, 31, 29, 43), fill=c["base"])
    d.pieslice((19, 31, 29, 43), 180, 270, fill=c["light"])

    # Pies diminutos.
    for box in ((15, 40, 22, 45), (26, 40, 33, 45)):
        d.rectangle(box, fill=e["outline"])
        d.rectangle((box[0] + 1, box[1] + 1, box[2] - 1, box[3] - 1), fill=e["shadow"])

    # Cabeza grande y expresiva: cubre la base de las orejas.
    sel_out_ellipse(d, (4, 7, 44, 32), e)
    d.ellipse((6, 9, 42, 30), fill=e["base"])
    d.pieslice((6, 9, 42, 30), 0, 90, fill=e["shadow"])
    d.pieslice((6, 9, 42, 30), 180, 270, fill=e["light"])

    # Mejillas rojas (berry, sin ninguna llama).
    for box in ((9, 22, 17, 29), (31, 22, 39, 29)):
        d.ellipse(box, fill=b["outline"])
        d.ellipse((box[0] + 1, box[1] + 1, box[2] - 1, box[3] - 1), fill=b["base"])
        d.point((box[0] + 2, box[1] + 2), fill=b["light"])

    # Ojos amplios y oscuros, con brillo de 2 px en el canto superior-izquierdo.
    for outer, shine in (
        ((15, 16, 22, 23), (16, 17)),
        ((26, 16, 33, 23), (27, 17)),
    ):
        x0, y0, x1, y1 = outer
        d.rectangle(outer, fill=e["outline"])
        d.rectangle((x0 + 1, y0 + 1, x1 - 1, y1 - 1), fill=DEEP)
        paint_matrix(d, BRILLO_OJO, shine[0], shine[1], WHITE)

    # Bocita con dos dientes.
    d.line((22, 26, 26, 26), fill=e["outline"], width=1)
    d.point((23, 26), fill=WHITE)
    d.point((25, 26), fill=WHITE)
    return img


def draw_fire_boss_base() -> Image.Image:
    """Jefe 64x64: evolución grande de fuego/piedra con alas y cuernos."""
    img, d = new_canvas(64)
    f = tones("fire")
    s = tones("stone")
    c = tones("cream")

    # Alas detrás del cuerpo.
    for outer, inner in (
        ([(4, 30), (16, 12), (23, 27), (19, 44), (6, 44)],
         [(7, 30), (16, 16), (20, 27), (17, 40), (8, 40)]),
        ([(60, 30), (48, 12), (41, 27), (45, 44), (58, 44)],
         [(57, 30), (48, 16), (44, 27), (47, 40), (56, 40)]),
    ):
        d.polygon(outer, fill=s["outline"])
        d.polygon(inner, fill=s["base"])
    d.line((16, 13, 7, 29), fill=s["outline_lit"], width=1)
    d.line((48, 13, 57, 29), fill=s["outline_lit"], width=1)

    # Cuernos.
    for outer, inner in (
        ([(18, 14), (15, 3), (26, 12)], [(19, 12), (17, 6), (24, 11)]),
        ([(46, 12), (49, 3), (38, 14)], [(45, 11), (47, 6), (40, 13)]),
    ):
        d.polygon(outer, fill=f["outline"])
        d.polygon(inner, fill=f["light"])

    # Cola.
    d.polygon([(46, 48), (56, 44), (60, 50), (54, 57), (44, 58)], fill=f["outline"])
    d.line((56, 45, 53, 55), fill=f["outline_lit"], width=1)
    d.polygon([(47, 49), (55, 46), (58, 50), (53, 55), (46, 56)], fill=f["base"])

    # Cuerpo.
    sel_out_ellipse(d, (14, 24, 50, 58), f)
    d.ellipse((16, 26, 48, 56), fill=f["base"])
    d.pieslice((16, 26, 48, 56), 0, 90, fill=f["shadow"])
    d.pieslice((16, 26, 48, 56), 180, 270, fill=f["light"])

    # Panza clara.
    d.ellipse((24, 38, 42, 56), fill=f["outline"])
    d.ellipse((26, 40, 40, 54), fill=c["base"])
    d.pieslice((26, 40, 40, 54), 180, 270, fill=c["light"])

    # Cabeza.
    sel_out_ellipse(d, (12, 8, 52, 36), f)
    d.ellipse((14, 10, 50, 34), fill=f["base"])
    d.pieslice((14, 10, 50, 34), 0, 90, fill=f["shadow"])
    d.pieslice((14, 10, 50, 34), 180, 270, fill=f["light"])

    # Cejas enojadas y ojos grandes.
    d.line((17, 15, 27, 19), fill=f["outline"], width=2)
    d.line((47, 15, 37, 19), fill=f["outline"], width=2)
    for outer, inner, pupil, shine in (
        ((18, 18, 29, 28), (20, 20, 27, 26), (24, 22, 26, 26), (20, 20)),
        ((35, 18, 46, 28), (37, 20, 44, 26), (38, 22, 40, 26), (37, 20)),
    ):
        d.rectangle(outer, fill=f["outline"])
        d.rectangle(inner, fill=WHITE)
        d.rectangle(pupil, fill=DEEP)
        paint_matrix(d, BRILLO_OJO, shine[0], shine[1], WHITE)

    # Boca con colmillos.
    d.rectangle((22, 29, 42, 34), fill=f["outline"])
    d.rectangle((24, 30, 40, 33), fill=f["shadow"])
    for x in (26, 32, 38):
        d.polygon([(x, 30), (x + 2, 30), (x + 1, 33)], fill=WHITE)
    return img


# ---------------------------------------------------------------------------
# Objetos: bayas, MT y reliquias (alto contraste)
# ---------------------------------------------------------------------------

def draw_berry() -> Image.Image:
    """Baya 24x24: rojo muy saturado sobre contorno oscuro y hoja verde."""
    img, d = new_canvas(24)
    b = tones("berry")
    l = tones("leaf")

    # Tallito y hoja.
    d.line((12, 5, 12, 9), fill=l["outline"], width=1)
    d.line((12, 5, 12, 8), fill=l["light"], width=1)
    d.polygon([(7, 8), (10, 3), (16, 4), (17, 8), (12, 10)], fill=l["outline"])
    d.line((11, 4, 15, 5), fill=l["outline_lit"], width=1)
    d.polygon([(8, 8), (11, 5), (15, 5), (15, 7), (12, 9)], fill=l["base"])
    d.point((11, 5), fill=l["light"])

    # Cuerpo de la baya con luz arriba-izquierda.
    sel_out_ellipse(d, (4, 7, 20, 21), b)
    d.ellipse((6, 9, 18, 19), fill=b["base"])
    d.pieslice((6, 9, 18, 19), 0, 90, fill=b["shadow"])
    d.pieslice((6, 9, 18, 19), 180, 270, fill=b["light"])

    # Reflejo blanco de 2 px y semillas: alto contraste sobre el suelo.
    paint_matrix(d, BRILLO_OJO, 8, 11, WHITE)
    d.point((13, 13), fill=WHITE)
    d.point((10, 16), fill=WHITE)
    return img


def draw_tm_disc() -> Image.Image:
    """MT 32x32: disco metálico con núcleo eléctrico y rayo blanco."""
    img, d = new_canvas(32)
    m = tones("metal")
    e = tones("electric")

    # Anillo metálico.
    sel_out_ellipse(d, (3, 3, 29, 29), m)
    d.ellipse((5, 5, 27, 27), fill=m["base"])
    d.pieslice((5, 5, 27, 27), 0, 90, fill=m["shadow"])
    d.pieslice((5, 5, 27, 27), 180, 270, fill=m["light"])

    # Muescas cardinales del disco.
    for box in ((14, 4, 17, 6), (14, 26, 17, 28), (4, 14, 6, 17), (26, 14, 28, 17)):
        d.rectangle(box, fill=m["outline"])

    # Núcleo eléctrico.
    sel_out_ellipse(d, (8, 8, 24, 24), e)
    d.ellipse((10, 10, 22, 22), fill=e["base"])
    d.pieslice((10, 10, 22, 22), 0, 90, fill=e["shadow"])
    d.pieslice((10, 10, 22, 22), 180, 270, fill=e["light"])

    # Glifo del rayo, matriz 1:1 sin suavizado.
    rayo = [
        "...XX",
        "..XX.",
        ".XXXX",
        "..XX.",
        ".XX..",
    ]
    paint_matrix(d, rayo, 14, 14, WHITE)
    return img


def draw_relic() -> Image.Image:
    """Reliquia 32x32: tableta de oro con gema azul y runas."""
    img, d = new_canvas(32)
    g = tones("gold")
    w = tones("water")

    # Tableta: sel-out de 1 px con canto superior-izquierdo más claro.
    d.polygon([(9, 3), (23, 3), (28, 8), (28, 24), (23, 29), (9, 29), (4, 24), (4, 8)], fill=g["outline"])
    d.line((9, 4, 4, 9), fill=g["outline_lit"], width=1)
    d.line((9, 4, 23, 4), fill=g["outline_lit"], width=1)
    d.polygon([(11, 5), (21, 5), (26, 9), (26, 23), (21, 27), (11, 27), (6, 23), (6, 9)], fill=g["base"])
    d.polygon([(21, 5), (26, 9), (26, 23), (21, 27)], fill=g["shadow"])
    d.polygon([(11, 5), (6, 9), (6, 23), (11, 27), (11, 5)], fill=g["light"])

    # Gema central en rombo.
    d.polygon([(16, 10), (22, 16), (16, 22), (10, 16)], fill=w["outline"])
    d.line((16, 11, 11, 16), fill=w["outline_lit"], width=1)
    d.polygon([(16, 12), (20, 16), (16, 20), (12, 16)], fill=w["base"])
    d.polygon([(16, 12), (12, 16), (16, 16)], fill=w["light"])
    d.point((16, 14), fill=WHITE)

    # Runas simples: matrices de píxeles, sin texto suavizado.
    runas = [
        "X.X",
        "XXX",
        "X.X",
    ]
    paint_matrix(d, runas, 14, 23, g["light"])
    return img


# ---------------------------------------------------------------------------
# Interfaz 16-bit Pokémon
# ---------------------------------------------------------------------------

FONT_3x5 = {
    "A": ["X.X", "X.X", "XXX", "X.X", "X.X"],
    "E": ["XXX", "X..", "XX.", "X..", "XXX"],
    "H": ["X.X", "X.X", "XXX", "X.X", "X.X"],
    "I": ["XXX", ".X.", ".X.", ".X.", "XXX"],
    "L": ["X..", "X..", "X..", "X..", "XXX"],
    "M": ["X.X", "XXX", "XXX", "X.X", "X.X"],
    "P": ["XX.", "X.X", "XX.", "X..", "X.."],
    "T": ["XXX", ".X.", ".X.", ".X.", ".X."],
    "V": ["X.X", "X.X", "X.X", ".X.", ".X."],
    " ": ["...", "...", "...", "...", "..."],
}


def draw_text(
    d: ImageDraw.ImageDraw,
    text: str,
    x: int,
    y: int,
    color: str,
    scale: int = 1,
) -> None:
    """Texto nítido de 3x5 px escalado por enteros."""
    for char_idx, char in enumerate(text.upper()):
        glyph = FONT_3x5.get(char, FONT_3x5[" "])
        ox = x + char_idx * 4 * scale
        for row_idx, row in enumerate(glyph):
            for col_idx, cell in enumerate(row):
                if cell == "X":
                    d.rectangle(
                        (ox + col_idx * scale, y + row_idx * scale,
                         ox + (col_idx + 1) * scale - 1, y + (row_idx + 1) * scale - 1),
                        fill=color,
                    )


def draw_hp_bar() -> Image.Image:
    """Barra de PS 80x24: borde de 2 px, fondo con trama y texto legible."""
    img, d = new_canvas((80, 24))
    shadow, base, light = GREEN

    d.rectangle((0, 0, 79, 23), fill=UI_BORDER)
    d.line((2, 2, 77, 2), fill=UI_ACCENT, width=1)
    d.rectangle((2, 3, 77, 21), fill=UI_BG)

    # Dithering de checker detrás del texto, nunca encima.
    for yy in range(4, 21, 2):
        for xx in range(3 + (yy % 4), 78, 2):
            d.point((xx, yy), fill=UI_DITHER)

    draw_text(d, "HP", 5, 9, UI_TEXT, scale=2)

    # Barra de vida con borde de 1 px y tres tonos de verde.
    d.rectangle((23, 6, 75, 17), fill=UI_BORDER)
    d.rectangle((25, 8, 73, 15), fill=shadow)
    d.rectangle((25, 8, 60, 15), fill=base)
    d.rectangle((25, 8, 60, 9), fill=light)
    return img


def draw_dialogue_box() -> Image.Image:
    """Cuadro de diálogo 96x48: panel sólido para el texto y trama abajo."""
    img, d = new_canvas((96, 48))

    d.rectangle((0, 0, 95, 47), fill=UI_BORDER)
    d.rectangle((2, 2, 93, 45), fill=UI_BG)
    d.rectangle((4, 4, 91, 32), fill=UI_PANEL)
    d.line((4, 4, 91, 4), fill=UI_ACCENT, width=1)
    d.line((4, 32, 91, 32), fill=UI_BORDER, width=1)

    # Texto grande y nítido sobre fondo completamente sólido.
    draw_text(d, "ITEM", 9, 10, UI_TEXT, scale=2)

    # Trama simple solo en la franja inferior.
    for yy in range(35, 45, 2):
        offset = 2 if (yy // 2) % 2 else 0
        for xx in range(5 + offset, 92, 4):
            d.point((xx, yy), fill=UI_DITHER)

    # Cursor de avance, triángulo blanco de pocos píxeles.
    d.polygon([(86, 38), (90, 42), (86, 46)], fill=WHITE)
    return img


# ---------------------------------------------------------------------------
# Registro de assets
# ---------------------------------------------------------------------------

ASSETS: dict[str, dict] = {
    "electric_mouse": {
        "kind": "sheet", "size": 32, "folder": "sprites",
        "draw": draw_electric_mouse_base,
        "hurt_map": hurt_map("electric"),
        "hurt_eyes": ((9, 10, 14, 16), (18, 10, 23, 16)),
    },
    "pichu": {
        "kind": "still", "size": 48, "folder": "sprites", "draw": draw_pichu_base,
    },
    "fire_boss": {
        "kind": "sheet", "size": 64, "folder": "sprites",
        "draw": draw_fire_boss_base,
        "hurt_map": hurt_map("fire"),
        "hurt_eyes": ((18, 18, 29, 28), (35, 18, 46, 28)),
    },
    "berry": {
        "kind": "still", "size": 24, "folder": "sprites", "draw": draw_berry,
    },
    "tm_disc": {
        "kind": "still", "size": 32, "folder": "sprites", "draw": draw_tm_disc,
    },
    "relic": {
        "kind": "still", "size": 32, "folder": "sprites", "draw": draw_relic,
    },
    "hp_bar": {
        "kind": "still", "size": (80, 24), "folder": "ui", "draw": draw_hp_bar,
    },
    "dialogue_box": {
        "kind": "still", "size": (96, 48), "folder": "ui", "draw": draw_dialogue_box,
    },
}


def render_asset(name: str, cfg: dict, scale: int, assets_root: Path) -> list[Path]:
    """Dibuja, valida y guarda un asset (suelto o spritesheet)."""
    if cfg["kind"] == "sheet":
        size = cfg["size"]
        base = cfg["draw"]()
        validate_asset(base, name, (size, size), margin=1)
        frames = animation_frames(base, cfg["hurt_map"], cfg.get("hurt_eyes", ()))
        for index, frame in enumerate(frames):
            validate_asset(frame, f"{name}[{FRAME_NAMES[index]}]", (size, size), margin=1)
        img = build_sheet(frames)
        validate_asset(img, name, (size * len(frames), size), margin=1)
    else:
        img = cfg["draw"]()
        size = cfg["size"]
        expected = (size, size) if isinstance(size, int) else tuple(size)
        is_ui = cfg["folder"] == "ui"
        validate_asset(img, name, expected, margin=0 if is_ui else 2, ui=is_ui)

    return save_asset(img, name, cfg["folder"], scale, assets_root)


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--asset",
        default="all",
        choices=["all", *ASSETS],
        help="Asset a generar (por defecto, todos)",
    )
    parser.add_argument(
        "--scale",
        type=int,
        default=4,
        choices=(4, 8),
        help="Escala entera de la vista previa (4 u 8)",
    )
    parser.add_argument(
        "--assets-root",
        type=Path,
        default=DEFAULT_ASSETS,
        help=f"Directorio base de salida (por defecto: {DEFAULT_ASSETS})",
    )
    args = parser.parse_args()

    selected = ASSETS if args.asset == "all" else {args.asset: ASSETS[args.asset]}
    written: list[Path] = []

    for name, cfg in selected.items():
        written.extend(render_asset(name, cfg, args.scale, args.assets_root))

    for path in written:
        print(path)


if __name__ == "__main__":
    main()
