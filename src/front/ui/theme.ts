import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '@back/config/constants';
import { PixelLabel } from '@front/ui/PixelText';

const INK = 0xf6e3b4;
const GOLD = 0xffd75e;
const SHADOW = 0x120d10;

/** Habitación base compartida por las tres pantallas del flujo de inicio. */
export function drawRoom(scene: Phaser.Scene): void {
  const g = scene.add.graphics();

  g.fillStyle(0x0c140d, 1);
  g.fillRect(0, 0, GAME_WIDTH, 190);
  g.fillStyle(0x1b2a1a, 1);
  g.fillRect(0, 16, GAME_WIDTH, 174);
  g.fillStyle(0x121b13, 1);
  g.fillRect(0, 16, GAME_WIDTH, 6);

  g.lineStyle(2, COLORS.crack, 0.35);
  for (let x = 0; x <= GAME_WIDTH; x += 40) {
    g.beginPath();
    g.moveTo(x, 16);
    g.lineTo(x + 12, 190);
    g.strokePath();
  }

  for (let y = 190, row = 0; y < GAME_HEIGHT; y += 18, row += 1) {
    for (let x = 0, col = 0; x < GAME_WIDTH; x += 32, col += 1) {
      const noise = (col * 17 + row * 29 + col * row * 7) % 10;
      g.fillStyle(noise < 4 ? 0x566a3c : noise < 8 ? 0x627944 : 0x4d6037, 1);
      g.fillRect(x, y, 32, 18);
      if (noise < 2) {
        g.fillStyle(noise === 0 ? 0x8fc63f : 0x4f9c2f, 1);
        g.fillRect(x + 6, y + 12, 2, 4);
        g.fillRect(x + 14, y + 14, 2, 3);
        g.fillRect(x + 24, y + 11, 2, 5);
      }
    }
  }

  g.lineStyle(1, COLORS.crack, 0.55);
  drawCrack(g, [[48, 258], [82, 244], [104, 262], [136, 250]]);
  drawCrack(g, [[470, 214], [498, 236], [534, 226], [560, 248]]);
  drawCrack(g, [[210, 330], [238, 314], [272, 326]]);

  drawCandles(scene);

  g.fillStyle(0x000000, 0.42);
  g.fillRect(0, 0, GAME_WIDTH, 14);
  g.fillRect(0, GAME_HEIGHT - 14, GAME_WIDTH, 14);
  g.fillRect(0, 0, 14, GAME_HEIGHT);
  g.fillRect(GAME_WIDTH - 14, 0, 14, GAME_HEIGHT);
}

/**
 * Fondo de pantalla de título inspirado en los Pokémon clásicos de Game Boy
 * Advance: rayos dorados que irradian desde el centro y marco de cartucho.
 * No incluye velas ni llamas: solo luz dorada.
 */
export function drawTitleBackdrop(scene: Phaser.Scene): void {
  const g = scene.add.graphics();
  const cx = GAME_WIDTH / 2;
  const cy = GAME_HEIGHT / 2;

  g.fillStyle(0x2a1608, 1);
  g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  const rayColors = [0xf6c84a, 0xd98b22, 0xffd75e, 0xc77a1c];
  const rayCount = 24;
  const radius = 720;
  for (let index = 0; index < rayCount; index += 1) {
    const from = ((index * 360) / rayCount - 7.5) * (Math.PI / 180);
    const to = ((index * 360) / rayCount + 7.5) * (Math.PI / 180);
    g.fillStyle(rayColors[index % rayColors.length]!, 0.62);
    g.fillTriangle(
      cx,
      cy,
      cx + Math.cos(from) * radius,
      cy + Math.sin(from) * radius,
      cx + Math.cos(to) * radius,
      cy + Math.sin(to) * radius,
    );
  }

  // Núcleo luminoso detrás del logotipo.
  g.fillStyle(0xffdf72, 0.3);
  g.fillCircle(cx, cy, 96);
  g.fillStyle(0xfff3b0, 0.22);
  g.fillCircle(cx, cy, 56);

  // Bandas oscuras para que el texto se lea siempre sobre los rayos.
  g.fillStyle(0x140c06, 0.78);
  g.fillRect(0, 0, GAME_WIDTH, 66);
  g.fillRect(0, 286, GAME_WIDTH, GAME_HEIGHT - 286);

  // Trama de puntos (dithering) solo en las bandas, nunca sobre el texto.
  for (let y = 8; y < 62; y += 6) {
    for (let x = 12 + ((y / 6) % 2) * 6; x < GAME_WIDTH - 8; x += 12) {
      g.fillStyle(0x6b4a15, 0.5);
      g.fillRect(x, y, 2, 2);
      g.fillRect(x + 6, y + 3, 2, 2);
    }
  }
  for (let y = 292; y < GAME_HEIGHT - 8; y += 6) {
    for (let x = 12 + ((y / 6) % 2) * 6; x < GAME_WIDTH - 8; x += 12) {
      g.fillStyle(0x6b4a15, 0.5);
      g.fillRect(x, y, 2, 2);
      g.fillRect(x + 6, y + 3, 2, 2);
    }
  }

  // Destellos de cuatro píxeles: pura luz dorada, sin fuego.
  for (const [x, y] of [[92, 96], [178, 210], [430, 88], [588, 244], [300, 262]]) {
    const px = x!;
    const py = y!;
    g.fillStyle(0xfff0a8, 0.75);
    g.fillRect(px - 1, py - 4, 3, 9);
    g.fillRect(px - 4, py - 1, 9, 3);
  }

  // Marco clásico de juego portátil.
  g.lineStyle(4, 0x120a04, 1);
  g.strokeRect(2, 2, GAME_WIDTH - 4, GAME_HEIGHT - 4);
  g.lineStyle(2, GOLD, 0.85);
  g.strokeRect(7, 7, GAME_WIDTH - 14, GAME_HEIGHT - 14);
}

function drawCrack(g: Phaser.GameObjects.Graphics, points: Array<[number, number]>): void {
  const [first, ...rest] = points;
  if (!first) {
    return;
  }
  g.beginPath();
  g.moveTo(first[0], first[1]);
  rest.forEach((point) => g.lineTo(point[0], point[1]));
  g.strokePath();
}

function drawCandles(scene: Phaser.Scene): void {
  [70, 220, 420, 570].forEach((x, index) => {
    const holder = scene.add.container(x, 214);
    const g = scene.add.graphics();

    g.fillStyle(COLORS.stone, 1);
    g.fillRect(-8, 2, 16, 4);
    g.fillStyle(COLORS.candleWax, 1);
    g.fillRect(-4, -18, 8, 20);
    g.fillStyle(COLORS.flame, 1);
    g.fillCircle(0, -22, 4);
    g.fillStyle(COLORS.flameCore, 0.9);
    g.fillCircle(0, -23, 2);

    holder.add(g);

    scene.tweens.add({
      targets: holder,
      alpha: { from: 0.78, to: 1 },
      scaleY: { from: 0.94, to: 1.06 },
      duration: 620 + index * 90,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
  });
}

/** Fondo oscurecido detrás de una lista para que el texto siempre sea legible. */
export function drawMenuPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(0x08060a, 0.92);
  g.fillRect(x, y, width, height);
  g.lineStyle(2, COLORS.flame, 0.85);
  g.strokeRect(x, y, width, height);
  return g;
}

export function createLogo(
  scene: Phaser.Scene,
  y: number,
  text = 'POKEISAAC',
  size = 54,
): PixelLabel {
  return new PixelLabel(scene, GAME_WIDTH / 2, y, text, {
    font: 'display',
    scale: Math.max(3, Math.round(size / 9)),
    color: INK,
    outline: 0x3a1210,
    align: 'center',
  });
}

/** Encabezado integrado en el panel, con el mismo dorado del cursor. */
export function createPanelHeader(scene: Phaser.Scene, y: number, text: string): PixelLabel {
  return new PixelLabel(scene, GAME_WIDTH / 2, y, text, {
    font: 'body',
    scale: 1,
    color: GOLD,
    outline: 0x3a1210,
    align: 'center',
  });
}

export function createSubtitle(scene: Phaser.Scene, y: number, text: string): PixelLabel {
  return new PixelLabel(scene, GAME_WIDTH / 2, y, text, {
    font: 'body',
    scale: 1,
    color: 0xc9a227,
    align: 'center',
  });
}

export function createPrompt(scene: Phaser.Scene, y: number, text: string): PixelLabel {
  const prompt = new PixelLabel(scene, GAME_WIDTH / 2, y, text, {
    font: 'body',
    scale: 1,
    color: INK,
    outline: SHADOW,
    align: 'center',
  }).setAlpha(0.6);

  scene.tweens.add({
    targets: prompt,
    alpha: 1,
    duration: 700,
    ease: 'Sine.easeInOut',
    yoyo: true,
    repeat: -1,
  });

  return prompt;
}

export function createControlBar(scene: Phaser.Scene, text: string): PixelLabel {
  return new PixelLabel(scene, GAME_WIDTH / 2, GAME_HEIGHT - 20, text, {
    font: 'body',
    scale: 1,
    color: 0xb8a68c,
    align: 'center',
  });
}

/** Alma-Pokéball compartida por todas las listas seleccionables. */
export function createCursor(
  scene: Phaser.Scene,
  x: number,
  y: number,
): Phaser.GameObjects.Container {
  const outer = scene.add.container(x, y);
  const inner = scene.add.container(0, 0);
  const g = scene.add.graphics();

  g.fillStyle(COLORS.pokeRed, 1);
  g.fillCircle(0, 0, 7);
  g.fillStyle(0xf5f5f5, 1);
  g.beginPath();
  g.slice(0, 0, 7, 0, Math.PI, false);
  g.fillPath();
  g.lineStyle(1.5, COLORS.crack, 1);
  g.strokeCircle(0, 0, 7);
  g.lineBetween(-7, 0, 7, 0);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(0, 0, 2.5);

  inner.add(g);
  outer.add(inner);

  scene.tweens.add({
    targets: inner,
    y: 5,
    duration: 700,
    ease: 'Sine.easeInOut',
    yoyo: true,
    repeat: -1,
  });

  return outer;
}

/** Aviso temporal centrado, reutilizado por los menús. */
export function showMenuNotice(
  scene: Phaser.Scene,
  y: number,
  text: string,
  onDone?: () => void,
): void {
  const label = new PixelLabel(scene, GAME_WIDTH / 2, y - 8, text, {
    font: 'body',
    scale: 1,
    color: GOLD,
    outline: SHADOW,
    align: 'center',
  })
    .setAlpha(0)
    .setDepth(30);

  scene.tweens.add({
    targets: label,
    alpha: 1,
    duration: 180,
    hold: 700,
    ease: 'Quad.easeOut',
    onComplete: () => {
      label.destroy();
      onDone?.();
    },
  });
}

export function showComingSoon(
  scene: Phaser.Scene,
  y: number,
  onDone?: () => void,
): void {
  showMenuNotice(scene, y, 'PROXIMAMENTE', onDone);
}
