import Phaser from 'phaser';
import { floorFlavor, floorTitle, formatRunTime } from '@back/core/ui/runDisplay';
import { GAME_HEIGHT, GAME_WIDTH } from '@back/config/constants';
import { SCENE_KEYS } from '@front/config/keys';
import type { MinimapCell } from '@front/ui/GameHud';
import { drawPixelText } from '@front/ui/PixelText';

interface MapData {
  cells: MinimapCell[];
  floorName?: string;
  floor?: number;
  elapsedMs?: number;
  score?: number;
  slot?: number;
}

const INK = 0xf6e3b4;
const GOLD = 0xffd75e;
const GREEN = 0x9a9a9a;
const BOX_W = 16;
const BOX_H = 12;
const STEP = 24;

/**
 * Mapa ampliado superpuesto a la partida: translúcido, el jugador sigue
 * moviéndose y disparando, y el HUD se lee a través del fondo.
 */
export class MapScene extends Phaser.Scene {
  private mapData: MapData = { cells: [] };
  private graphics!: Phaser.GameObjects.Graphics;
  private lastSignature = '';
  private drawCount = 0;

  constructor() {
    super(SCENE_KEYS.Map);
  }

  init(data: MapData = { cells: [] }): void {
    this.mapData = data;
  }

  create(): void {
    this.graphics = this.add.graphics().setDepth(1);
    this.lastSignature = '';
    if (import.meta.env.DEV) {
      this.drawCount = 0;
    }
    this.render();

    this.input.keyboard?.on('keydown-TAB', (event: KeyboardEvent) => {
      event.preventDefault();
      this.close();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.close());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.removeAllListeners();
    });
  }

  /** Mantiene el mapa sincronizado mientras la partida sigue corriendo. */
  refresh(
    cells: MinimapCell[],
    floorName: string,
    elapsedMs = this.mapData.elapsedMs ?? 0,
    score = this.mapData.score ?? 0,
  ): void {
    this.mapData = { ...this.mapData, cells, floorName, elapsedMs, score };
    if (this.graphics) {
      this.render();
    }
  }

  private render(): void {
    const signature = JSON.stringify([
      this.mapData.cells.map((cell) => [
        cell.x,
        cell.y,
        cell.visited ? 1 : 0,
        cell.revealed ? 1 : 0,
        cell.current ? 1 : 0,
        cell.icon ? cell.icon.join('') : '',
        cell.links ? cell.links.join(',') : '',
      ]),
      this.mapData.floorName ?? '',
      this.mapData.floor ?? 1,
      formatRunTime(this.mapData.elapsedMs ?? 0),
      this.mapData.score ?? 0,
    ]);
    if (signature === this.lastSignature) {
      return;
    }
    this.lastSignature = signature;
    if (import.meta.env.DEV) {
      this.drawCount += 1;
    }
    const g = this.graphics;
    g.clear();
    g.fillStyle(0x05040a, 0.88);
    g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    g.lineStyle(2, 0x8f8f8f, 0.85);
    g.strokeRect(12, 10, GAME_WIDTH - 24, GAME_HEIGHT - 20);
    g.lineStyle(1, 0x000000, 0.9);
    g.strokeRect(15, 13, GAME_WIDTH - 30, GAME_HEIGHT - 26);

    const floor = this.mapData.floor ?? 1;
    drawPixelText(g, `TIME ${formatRunTime(this.mapData.elapsedMs ?? 0)}`, 26, 18, {
      font: 'counter',
      scale: 2,
      color: INK,
      outline: 0x000000,
    });
    const cells = this.mapData.cells;
    if (!cells.some((cell) => cell.visited || cell.revealed)) {
      drawPixelText(g, 'SIN SALAS DESCUBIERTAS', GAME_WIDTH / 2, 150, {
        font: 'body',
        scale: 1,
        color: INK,
        align: 'center',
      });
    } else {
      this.drawRooms(g, cells);
    }

    // Pie del mapa: nombre del piso y frase, como en la captura de "THE VOID".
    // Se coloca por encima del cartel del HUD para que no se vean dos titulos.
    g.fillStyle(0x000000, 0.8);
    g.fillRect(GAME_WIDTH / 2 - 130, GAME_HEIGHT - 92, 260, 30);
    drawPixelText(g, floorTitle(floor), GAME_WIDTH / 2, GAME_HEIGHT - 88, {
      font: 'display',
      scale: 2,
      color: INK,
      outline: 0x000000,
      align: 'center',
    });
    drawPixelText(g, floorFlavor(floor), GAME_WIDTH / 2, GAME_HEIGHT - 70, {
      font: 'body',
      scale: 1,
      color: GOLD,
      outline: 0x000000,
      align: 'center',
    });
    drawPixelText(g, 'TAB / ESC CERRAR', 26, GAME_HEIGHT - 30, {
      font: 'body',
      scale: 1,
      color: 0x9a9a9a,
      outline: 0x000000,
    });
  }

  private drawRooms(g: Phaser.GameObjects.Graphics, cells: readonly MinimapCell[]): void {
    const visible = cells.filter((cell) => cell.visited || cell.revealed);
    const current = visible.find((cell) => cell.current) ?? visible[0]!;
    const minX = Math.min(...visible.map((cell) => cell.x));
    const maxX = Math.max(...visible.map((cell) => cell.x));
    const minY = Math.min(...visible.map((cell) => cell.y));
    const maxY = Math.max(...visible.map((cell) => cell.y));
    const originX = GAME_WIDTH / 2 - ((minX + maxX) / 2 - current.x) * STEP;
    const originY = GAME_HEIGHT / 2 + 6 - ((minY + maxY) / 2 - current.y) * STEP;
    const position = (cell: MinimapCell): [number, number] => [
      originX + (cell.x - current.x) * STEP - BOX_W / 2,
      originY + (cell.y - current.y) * STEP - BOX_H / 2,
    ];

    cells.forEach((cell, index) => {
      if (!cell.visited) {
        return;
      }
      cells.forEach((other, otherIndex) => {
        if (!other.visited || otherIndex <= index || !cell.links?.includes(otherIndex)) {
          return;
        }
        const [ax, ay] = position(cell);
        const [bx, by] = position(other);
        g.lineStyle(2, GREEN, 0.85);
        g.lineBetween(ax + BOX_W / 2, ay + BOX_H / 2, bx + BOX_W / 2, by + BOX_H / 2);
      });
    });

    visible.forEach((cell) => {
      const [x, y] = position(cell);
      if (!cell.visited) {
        g.fillStyle(0x241d25, 0.8);
        g.fillRect(x, y, BOX_W, BOX_H);
        g.lineStyle(1, 0x6b5b4b, 0.8);
        g.strokeRect(x, y, BOX_W, BOX_H);
        return;
      }
      g.fillStyle(cell.current ? GOLD : GREEN, 1);
      g.fillRect(x, y, BOX_W, BOX_H);
      g.lineStyle(1, INK, 0.95);
      g.strokeRect(x, y, BOX_W, BOX_H);
      if (cell.icon) {
        g.fillStyle(0x101018, 1);
        cell.icon.forEach((row, rowIndex) => {
          for (let column = 0; column < row.length; column += 1) {
            if (row[column] === '#') {
              g.fillRect(x + 5 + column * 2, y + 3 + rowIndex * 2, 2, 2);
            }
          }
        });
      }
    });
  }

  private close(): void {
    const game = this.scene.get(SCENE_KEYS.Game) as { closeMap?: () => void } | undefined;
    game?.closeMap?.();
    this.scene.stop();
  }
}
