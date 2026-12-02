import Phaser from 'phaser';
import {
  getGlyphAtlas,
  glyphAdvance,
  glyphRows,
  normalizeHudText,
  pixelTextWidth,
  type FontRole,
} from '@back/core/ui/pixelText';

const DEFAULT_INK = 0xf6e3b4;

export type PixelTextAlign = 'left' | 'center' | 'right';

export interface PixelTextOptions {
  /**
   * Rol de tipografía (`body`, `display`, `counter` o `stat`).
   * Por defecto `display` (Upheaval) para conservar el aspecto original.
   */
  font?: FontRole;
  /** Tamaño de cada píxel del glifo (1 = retícula de ~10 px). */
  scale?: number;
  color?: number;
  /** Color del contorno de 1 px; `null` lo desactiva. */
  outline?: number | null;
  align?: PixelTextAlign;
}

/**
 * Dibuja texto usando el atlas del rol indicado sobre el graphics compartido.
 * El contorno se pinta primero para que el relleno quede encima, igual que en
 * los fonts de Isaac.
 */
export function drawPixelText(
  g: Phaser.GameObjects.Graphics,
  text: string,
  x: number,
  y: number,
  options: PixelTextOptions = {},
): number {
  const { font = 'display', scale = 1, color = DEFAULT_INK, outline = 0x0b080c, align = 'left' } =
    options;
  const atlas = getGlyphAtlas(font);
  if (!atlas) {
    return 0;
  }

  const value = normalizeHudText(text, atlas);
  if (value.length === 0) {
    return 0;
  }

  const width = pixelTextWidth(value, scale, atlas);
  let startX = x;
  if (align === 'center') {
    startX = x - width / 2;
  } else if (align === 'right') {
    startX = x - width;
  }
  startX = Math.round(startX);

  const paint = (shade: number, inset: number, size: number): void => {
    g.fillStyle(shade, 1);
    let penX = startX;
    Array.from(value, (character) => {
      const glyphX = penX + inset;
      glyphRows(character, atlas).forEach((row, rowIndex) => {
        for (let column = 0; column < atlas.columns; column += 1) {
          if ((row & (1 << (atlas.columns - 1 - column))) !== 0) {
            g.fillRect(glyphX + column * scale, y + rowIndex * scale + inset, size, size);
          }
        }
      });
      penX += glyphAdvance(character, atlas) * scale;
    });
  };

  if (outline !== null) {
    paint(outline, -1, scale + 2);
  }
  paint(color, 0, scale);
  return width;
}

export interface PixelLabelOptions extends PixelTextOptions {
  /** Separación entre líneas cuando el texto contiene saltos. */
  lineHeight?: number;
}

/**
 * Etiqueta reutilizable en menús, pausa y HUD. Sustituye a Phaser.Text para
 * que todo el juego use las fuentes del proyecto, sin antialiasing ni fuentes
 * del sistema.
 */
export class PixelLabel {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly x: number;
  private readonly y: number;
  private readonly options: Omit<PixelLabelOptions, 'color'>;
  private text: string;
  private color: number;
  private currentAlpha = 1;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    text: string,
    options: PixelLabelOptions = {},
  ) {
    const { color = DEFAULT_INK, ...rest } = options;
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.options = rest;
    this.graphics = scene.add.graphics();
    this.redraw();
  }

  get width(): number {
    const atlas = getGlyphAtlas(this.options.font ?? 'display');
    if (!atlas) {
      return 0;
    }
    return Math.max(
      0,
      ...this.text.split('\n').map((line) =>
        pixelTextWidth(normalizeHudText(line, atlas), this.options.scale ?? 1, atlas),
      ),
    );
  }

  get alpha(): number {
    return this.currentAlpha;
  }

  set alpha(value: number) {
    this.currentAlpha = value;
    this.graphics.setAlpha(value);
  }

  setText(text: string): this {
    this.text = text;
    this.redraw();
    return this;
  }

  setColor(color: number): this {
    this.color = color;
    this.redraw();
    return this;
  }

  setAlpha(value: number): this {
    this.alpha = value;
    return this;
  }

  setVisible(visible: boolean): this {
    this.graphics.setVisible(visible);
    return this;
  }

  setDepth(depth: number): this {
    this.graphics.setDepth(depth);
    return this;
  }

  destroy(): void {
    this.graphics.destroy();
  }

  private redraw(): void {
    const g = this.graphics;
    g.clear();
    this.text.split('\n').forEach((line, index) => {
      const step = this.options.lineHeight ?? (this.options.scale ?? 1) * 16;
      drawPixelText(g, line, this.x, this.y + index * step, { ...this.options, color: this.color });
    });
    g.setAlpha(this.currentAlpha);
  }
}
