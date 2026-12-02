import Phaser from 'phaser';

/** Palette de las notas de papel de las capturas de referencia de Isaac. */
export const PAPER = {
  fill: 0xe8e0c8,
  fillLight: 0xf3ead2,
  edge: 0x6b5b4b,
  ink: 0x3a2f24,
  muted: 0x8b8270,
  accent: 0x8b1a24,
  pin: 0x8bbf6a,
} as const;

export interface PaperNoteOptions {
  /** Chinchetas en las dos esquinas superiores. */
  pinned?: boolean;
  /** Color de las chinchetas. */
  pinColor?: number;
  /** Color del papel. */
  fill?: number;
  depth?: number;
}

/** Jitter determinista para que el borde rasgado no cambie entre frames. */
function edgeJitter(index: number, seed: number): number {
  const value = Math.sin((index + 1) * 12.9898 + seed * 78.233) * 43758.5453;
  return Math.round((value - Math.floor(value)) * 3) - 1;
}

/**
 * Nota de papel con borde ligeramente rasgado, sombra y chinchetas opcionales.
 * Es el contenedor visual de menús, pausa y pantalla de selección.
 */
export function drawPaperNote(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  options: PaperNoteOptions = {},
): Phaser.GameObjects.Graphics {
  const { pinned = true, pinColor = PAPER.pin, fill = PAPER.fill, depth = 0 } = options;
  const g = scene.add.graphics().setDepth(depth);
  const seed = x + y * 3;
  const stepsX = Math.max(2, Math.round(width / 18));
  const stepsY = Math.max(2, Math.round(height / 18));

  const outline = (offsetX: number, offsetY: number): void => {
    g.beginPath();
    g.moveTo(x + offsetX, y + offsetY);
    for (let step = 1; step <= stepsX; step += 1) {
      g.lineTo(
        x + offsetX + (width * step) / stepsX,
        y + offsetY + edgeJitter(step, seed),
      );
    }
    for (let step = 1; step <= stepsY; step += 1) {
      g.lineTo(
        x + offsetX + width + edgeJitter(step + stepsX, seed),
        y + offsetY + (height * step) / stepsY,
      );
    }
    for (let step = stepsX - 1; step >= 0; step -= 1) {
      g.lineTo(
        x + offsetX + (width * step) / stepsX,
        y + offsetY + height + edgeJitter(step + stepsX + stepsY, seed),
      );
    }
    for (let step = stepsY - 1; step >= 1; step -= 1) {
      g.lineTo(
        x + offsetX + edgeJitter(step + 2 * stepsX + stepsY, seed),
        y + offsetY + (height * step) / stepsY,
      );
    }
    g.closePath();
  };

  g.fillStyle(0x000000, 0.35);
  outline(4, 5);
  g.fillPath();

  g.fillStyle(fill, 1);
  outline(0, 0);
  g.fillPath();
  g.lineStyle(2, PAPER.edge, 0.95);
  outline(0, 0);
  g.strokePath();

  // Arrugas diagonales muy tenues, como en el papel de las referencias.
  g.lineStyle(1, PAPER.muted, 0.18);
  g.lineBetween(x + 12, y + height - 16, x + 34, y + height - 8);
  g.lineBetween(x + width - 40, y + 12, x + width - 14, y + 6);

  if (pinned) {
    drawPaperPin(g, x + 18, y + 7, pinColor);
    drawPaperPin(g, x + width - 18, y + 7, pinColor);
  }
  return g;
}

/** Chincheta redonda con brillo, reutilizada en todas las notas. */
export function drawPaperPin(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  color: number = PAPER.pin,
): void {
  g.fillStyle(0x000000, 0.3);
  g.fillCircle(x + 1, y + 2, 5);
  g.fillStyle(0x2b2320, 1);
  g.fillCircle(x, y, 5);
  g.fillStyle(color, 1);
  g.fillCircle(x - 1, y - 1, 3);
  g.fillStyle(0xffffff, 0.85);
  g.fillCircle(x - 2, y - 2, 1);
}
