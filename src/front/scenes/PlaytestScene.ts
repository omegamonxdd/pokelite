import Phaser from 'phaser';
import { effectiveAllowed, refreshDoorBlocks } from '@back/core/rooms/doorSlots';
import { doorCellForSize } from '@back/core/rooms/RoomView';
import type { RoomEntity, RoomTemplate } from '@back/core/rooms/types';
import { validateRoomTemplate } from '@back/core/rooms/validateRoomTemplate';
import { GAME_HEIGHT, GAME_WIDTH } from '@back/config/constants';
import { SCENE_KEYS } from '@front/config/keys';
import {
  cellCenter,
  createPlaytestLayout,
  loadPlaytestTemplate,
  moveWithCollision,
  resolveSpawnCell,
  type PlaytestLayout,
} from '@front/playtest/playtestRoom';
import { fontFamily } from '@front/ui/typography';

const PLAYER_SPEED = 110;
const PLAYER_RADIUS = 6;
const TEXT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: `${fontFamily('display')}, monospace`,
  fontSize: '12px',
  color: '#f0e2c0',
  stroke: '#120d10',
  strokeThickness: 3,
};

const REWARD_GLYPHS: Record<string, { text: string; color: string }> = {
  heart: { text: '♥', color: '#e05260' },
  soulHeart: { text: '♥', color: '#6fb7ff' },
  coin: { text: 'o', color: '#ffd75e' },
  bomb: { text: 'b', color: '#9aa5b1' },
  key: { text: 'k', color: '#c084fc' },
  chest: { text: '▣', color: '#ff9f43' },
  card: { text: '▤', color: '#8be9fd' },
};

function entityGlyph(entity: RoomEntity): { text: string; color: string } {
  if (entity.kind === 'random') {
    return entity.type === 'reward'
      ? { text: '¿', color: '#f5d0fe' }
      : { text: '?', color: '#e879f9' };
  }
  if (entity.type === 'reward') {
    return REWARD_GLYPHS[entity.variant] ?? { text: 'R', color: '#ffe066' };
  }
  const glyphs: Record<string, string> = {
    rock: '●',
    pit: '○',
    tallGrass: '❦',
    enemy: 'E',
    boss: 'B',
    trap: 'T',
    reward: 'R',
    bombReward: 'C',
    itemPedestal: 'A',
    activeItem: 'A',
    playerSpawn: 'P',
    decoration: '·',
  };
  const colors: Record<string, string> = {
    rock: '#c9c2b4',
    pit: '#050608',
    tallGrass: '#8fc63f',
    enemy: '#ff7c85',
    boss: '#ff4f68',
    trap: '#ffb347',
    reward: '#ffe066',
    bombReward: '#ff9f43',
    itemPedestal: '#8be9fd',
    activeItem: '#8be9fd',
    playerSpawn: '#7fe0a3',
  };
  return {
    text: glyphs[entity.type] ?? '!',
    color: colors[entity.type] ?? '#ffffff',
  };
}

/** Escena de prueba: renderiza la sala que acaba de exportar el editor. */
export class PlaytestScene extends Phaser.Scene {
  private template?: RoomTemplate;
  private layout?: PlaytestLayout;
  private player?: Phaser.GameObjects.Container;
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd?: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;

  constructor() {
    super(SCENE_KEYS.Playtest);
  }

  create(): void {
    const template = loadPlaytestTemplate(window.localStorage);
    if (!template) {
      this.showError('No hay una sala de playtest.\nVuelve al editor y pulsa PLAYTEST.');
      return;
    }

    this.template = template;
    this.layout = createPlaytestLayout(template, GAME_WIDTH, GAME_HEIGHT);
    this.drawRoom();
    this.createPlayer();
    this.createHud();
    this.bindInput();
  }

  update(_time: number, delta: number): void {
    if (!this.template || !this.layout || !this.player) {
      return;
    }

    let dx = 0;
    let dy = 0;
    if (this.cursors?.left.isDown || this.wasd?.left.isDown) {
      dx -= 1;
    }
    if (this.cursors?.right.isDown || this.wasd?.right.isDown) {
      dx += 1;
    }
    if (this.cursors?.up.isDown || this.wasd?.up.isDown) {
      dy -= 1;
    }
    if (this.cursors?.down.isDown || this.wasd?.down.isDown) {
      dy += 1;
    }
    if (dx === 0 && dy === 0) {
      return;
    }

    const length = Math.hypot(dx, dy);
    const step = (PLAYER_SPEED * delta) / 1000;
    const next = moveWithCollision(
      this.template,
      this.layout,
      { x: this.player.x, y: this.player.y },
      (dx / length) * step,
      (dy / length) * step,
      PLAYER_RADIUS,
    );
    this.player.setPosition(next.x, next.y);
  }

  private drawRoom(): void {
    const template = this.template!;
    const layout = this.layout!;
    const graphics = this.add.graphics().setDepth(0);

    graphics.fillStyle(0x0d1116, 1);
    graphics.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    for (let y = 0; y < template.size.height; y += 1) {
      for (let x = 0; x < template.size.width; x += 1) {
        const px = layout.offsetX + x * layout.tileSize;
        const py = layout.offsetY + y * layout.tileSize;
        const isWall = template.grid[y]?.[x] === '#';
        graphics.fillStyle(isWall ? 0x1b2733 : (x + y) % 2 === 0 ? 0x405b3c : 0x375135, 1);
        graphics.fillRect(px, py, layout.tileSize, layout.tileSize);
        graphics.lineStyle(1, 0x26343f, 0.6);
        graphics.strokeRect(px, py, layout.tileSize, layout.tileSize);
      }
    }

    for (const entity of template.entities) {
      const center = cellCenter(layout, entity);
      const glyph = entityGlyph(entity);
      this.add
        .text(center.x, center.y, glyph.text, {
          fontFamily: `${fontFamily('display')}, monospace`,
          fontSize: `${Math.max(10, Math.floor(layout.tileSize * 0.7))}px`,
          color: glyph.color,
        })
        .setOrigin(0.5)
        .setDepth(2);
    }

    refreshDoorBlocks(template);
    for (const direction of ['up', 'down', 'left', 'right'] as const) {
      for (const slot of template.doors[direction]) {
        const size = Math.max(4, Math.floor(layout.tileSize / 3));
        const cell = doorCellForSize(direction, slot, template.size);
        let x = layout.offsetX + cell.x * layout.tileSize + (layout.tileSize - size) / 2;
        let y = layout.offsetY + cell.y * layout.tileSize + (layout.tileSize - size) / 2;
        if (direction === 'up') {
          y = layout.offsetY - size / 2;
        } else if (direction === 'down') {
          y = layout.offsetY + (cell.y + 1) * layout.tileSize - size / 2;
        } else if (direction === 'left') {
          x = layout.offsetX - size / 2;
        } else {
          x = layout.offsetX + (cell.x + 1) * layout.tileSize - size / 2;
        }
        graphics.fillStyle(effectiveAllowed(slot) ? 0x6fd39b : 0xe05260, 1);
        graphics.fillRect(x, y, size, size);
      }
    }
  }

  private createPlayer(): void {
    const spawn = cellCenter(this.layout!, resolveSpawnCell(this.template!));
    this.player = this.add
      .container(spawn.x, spawn.y, [
        this.add.circle(0, 0, PLAYER_RADIUS + 2, 0x000000, 0.35),
        this.add.circle(0, 0, PLAYER_RADIUS, 0x8fd6a8),
        this.add.circle(-2, -1, 1.2, 0x101820),
        this.add.circle(2, -1, 1.2, 0x101820),
      ])
      .setDepth(5);
  }

  private createHud(): void {
    const template = this.template!;
    const validation = validateRoomTemplate(template);
    const status = validation.ok
      ? 'VALIDA'
      : `${validation.errors.length} ERROR(ES)`;
    this.add
      .text(
        12,
        10,
        `PLAYTEST · ${template.id} · ${template.type} · ${template.shape} · ${template.size.width}x${template.size.height} · ${status}`,
        { ...TEXT_STYLE, fontSize: '11px', color: validation.ok ? '#8fd6a8' : '#ff9aa6' },
      )
      .setDepth(10);
    this.add
      .text(12, GAME_HEIGHT - 22, 'WASD/flechas: mover · ESC: volver al editor', TEXT_STYLE)
      .setDepth(10);
  }

  private bindInput(): void {
    this.cursors = this.input.keyboard?.createCursorKeys();
    this.wasd = this.input.keyboard?.addKeys({
      up: 'W',
      down: 'S',
      left: 'A',
      right: 'D',
    }) as Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key> | undefined;
    this.input.keyboard?.on('keydown-ESC', () => {
      window.location.href = '/editor.html';
    });
  }

  private showError(message: string): void {
    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 16, message, {
        fontFamily: `${fontFamily('display')}, monospace`,
        fontSize: '16px',
        color: '#ff9aa6',
        align: 'center',
      })
      .setOrigin(0.5);
    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 46, 'ESC: volver al editor', TEXT_STYLE)
      .setOrigin(0.5);
    this.input.keyboard?.on('keydown-ESC', () => {
      window.location.href = '/editor.html';
    });
  }
}
