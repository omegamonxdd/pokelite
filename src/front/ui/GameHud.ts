import Phaser from 'phaser';
import type { HealthState } from '@back/core/health/PlayerHealth';
import { getItem } from '@back/core/items/itemCatalog';
import type { MinimapIcon } from '@back/core/minimap/minimap';
import { formatStatValue, STAT_LABELS, type PlayerStats } from '@back/core/stats/PlayerStats';
import { floorTitle, formatPickupCount, formatRunTime } from '@back/core/ui/runDisplay';
import { GAME_WIDTH } from '@back/config/constants';
import { hasItemTexture, itemTextureKey } from '@front/config/itemTextures';
import { drawPixelText } from '@front/ui/PixelText';
import {
  bossBarFillWidth,
  HUD_LAYOUT,
  hudHeartIcons,
  hudHeartPosition,
  type HudHeartIcon,
} from '@front/ui/hudLayout';

export interface MinimapCell {
  /** Centro real de la sala (media de sus celdas), no la primera celda. */
  x: number;
  y: number;
  visited: boolean;
  /** Descubierta por una puerta, pero aún sin entrar: tenue y sin icono. */
  revealed: boolean;
  current: boolean;
  /** Glifo 3x3 de sala especial, solo para salas visitadas. */
  icon?: MinimapIcon | null;
  /** Índices de salas unidas por puerta; si falta se usa proximidad en la rejilla. */
  links?: readonly number[];
}

export interface BossHudModel {
  name: string;
  hp: number;
  maxHp: number;
}

export interface GameHudModel {
  health: HealthState;
  charges: number;
  maxCharges: number;
  bombs: number;
  coins: number;
  keys: number;
  cards: number;
  /** Id del trinket equipado, o null si el slot está vacío. */
  trinket?: string | null;
  hard: boolean;
  activeCam: boolean;
  /** Milisegundos y puntos de la run, visibles arriba en el centro. */
  elapsedMs: number;
  score: number;
  floor: number;
  notice: string;
  /** Aviso de objeto: se dibuja como banda ancha, no como texto pequeno. */
  announcement?: string;
  foundHud: boolean;
  stats: PlayerStats;
  minimap: MinimapCell[];
  /** IDs de objetos pasivos recogidos, en orden. */
  items: readonly string[];
  showItems: boolean;
  /** Barra superior de jefe; ausente cuando la sala no tiene un jefe vivo. */
  boss?: BossHudModel | null;
}

const INK = 0xf6e3b4;
const SHADOW = 0x0b080c;
const GOLD = 0xffd75e;
const CYAN = 0x8be9fd;
const RED = 0xe04b3a;

/**
 * HUD de partida con la distribución de The Binding of Isaac: Rebirth/Repentance
 * y los iconos pixelados de Pokémon: Pokéball activa, bayas y corazones.
 * Cada texto usa el rol de tipografía que le corresponde: títulos en Upheaval,
 * contadores y stats en PF Tempesta Seven.
 */
export class GameHud {
  private readonly scene: Phaser.Scene;
  private readonly graphics: Phaser.GameObjects.Graphics;
  /** Imágenes de inventario; se recrean solo cuando la firma cambia. */
  private itemIcons: Phaser.GameObjects.Image[] = [];
  private readonly formatted = new Map<string, string>();
  private lastSignature = '';
  private redraws = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.graphics = scene.add.graphics().setScrollFactor(0).setDepth(10);
  }

  /** Solo para medición DEV: número de redibujados reales. */
  redrawCount(): number {
    return this.redraws;
  }

  update(model: GameHudModel): void {
    const signature = this.signature(model);
    if (signature === this.lastSignature) {
      return;
    }
    this.lastSignature = signature;
    this.redraws += 1;

    const g = this.graphics;
    g.clear();

    this.drawBossBar(g, model.boss);
    this.drawItemIcons(g, model);
    this.drawActiveItem(g, model);
    this.drawPickups(g, model);
    this.drawHearts(g, model);
    this.drawTrinket(g, model.trinket);
    this.drawCardSlot(g, model.cards);
    this.drawMinimap(g, model.minimap);
    this.drawIndicators(g, model);
    this.drawFoundHud(g, model);
    this.drawNotice(g, model.notice);
    this.drawAnnouncement(g, model.announcement ?? '');
    this.drawFloorBanner(g, model.floor);
    this.drawClock(g, model);
  }

  /** Textos formateados por valor de entrada, para repetir menos normalización. */
  private cachedText(kind: string, value: number, format: () => string): string {
    const key = `${kind}:${value}`;
    let text = this.formatted.get(key);
    if (text === undefined) {
      text = format();
      this.formatted.set(key, text);
    }
    return text;
  }

  private formatTime(elapsedMs: number): string {
    const second = Math.max(0, Math.floor(elapsedMs / 1000));
    return this.cachedText('time', second, () => formatRunTime(elapsedMs));
  }

  private formatCount(value: number): string {
    const bounded = Math.max(0, Math.min(99, Math.floor(value)));
    return this.cachedText('count', bounded, () => formatPickupCount(value));
  }

  private formatFloor(floor: number): string {
    return this.cachedText('floor', floor, () => floorTitle(floor));
  }

  /** Firma por valores: evita borrar el graphics si el modelo no cambió. */
  private signature(model: GameHudModel): string {
    const boss =
      model.boss && model.boss.maxHp > 0 && model.boss.hp > 0
        ? `${model.boss.name}|${model.boss.hp}|${model.boss.maxHp}`
        : '';
    const minimap = model.minimap
      .map((cell) =>
        [
          cell.x,
          cell.y,
          cell.visited ? 1 : 0,
          cell.revealed ? 1 : 0,
          cell.current ? 1 : 0,
          cell.icon ? JSON.stringify(cell.icon) : '',
          cell.links ? JSON.stringify(cell.links) : '',
        ].join('|'),
      )
      .join(';');
    const stats = model.foundHud
      ? STAT_LABELS.map(({ key }) => formatStatValue(model.stats[key] ?? 0)).join(',')
      : '';
    const items = model.showItems
      ? model.items
          .slice(0, HUD_LAYOUT.itemIcons.maxPerRow * 2)
          .map((id) => `${id}:${hasItemTexture(this.scene, id) ? 1 : 0}`)
          .join(',')
      : '';

    return JSON.stringify([
      hudHeartIcons(model.health).join(','),
      model.charges,
      model.maxCharges,
      model.bombs,
      model.coins,
      model.keys,
      model.cards,
      model.trinket ?? '',
      model.hard,
      model.activeCam,
      this.formatTime(model.elapsedMs),
      model.floor,
      model.notice,
      model.announcement ?? '',
      model.foundHud,
      stats,
      items,
      minimap,
      boss,
    ]);
  }

  /** Reloj, arriba en el centro, con el mismo font del resto. */
  private drawClock(g: Phaser.GameObjects.Graphics, model: GameHudModel): void {
    const label = `TIME ${this.formatTime(model.elapsedMs)}`;
    drawPixelText(g, label, GAME_WIDTH / 2, HUD_LAYOUT.clock.y, {
      font: 'counter',
      scale: 1,
      color: INK,
      outline: SHADOW,
      align: 'center',
    });
  }

  /** Banda inferior con el nombre del piso, como "BASEMENT II" en la referencia. */
  private drawFloorBanner(g: Phaser.GameObjects.Graphics, floor: number): void {
    const { y, width, height } = HUD_LAYOUT.floorBanner;
    const left = GAME_WIDTH / 2 - width / 2;
    g.fillStyle(SHADOW, 0.72);
    g.fillRect(left, y - 2, width, height);
    g.lineStyle(1, GOLD, 0.5);
    g.lineBetween(left + 12, y - 2, left + width - 12, y - 2);
    g.lineBetween(left + 12, y + height - 2, left + width - 12, y + height - 2);
    drawPixelText(g, this.formatFloor(floor), GAME_WIDTH / 2, y + 3, {
      font: 'display',
      scale: 2,
      color: GOLD,
      outline: SHADOW,
      align: 'center',
    });
  }

  /**
   * Anuncio de objeto estilo Isaac: franja oscura con dos lineas, titulo grande
   * y descripcion pequena. Se usa solo al recoger objetos, no para botin menor.
   */
  private drawAnnouncement(g: Phaser.GameObjects.Graphics, announcement: string): void {
    if (announcement.trim().length === 0) {
      return;
    }
    const [title = '', detail = ''] = announcement.split('\n', 2);
    const { y, width, height } = HUD_LAYOUT.announcement;
    const left = GAME_WIDTH / 2 - width / 2;
    g.fillStyle(0x1a0b0e, 0.88);
    g.fillRect(left, y, width, height);
    g.fillStyle(0x8b1a24, 0.9);
    g.fillRect(left, y, width, 2);
    g.fillRect(left, y + height - 2, width, 2);
    drawPixelText(g, title, GAME_WIDTH / 2, y + 6, {
      font: 'display',
      scale: title.length > 40 ? 1 : 2,
      color: 0xf6e3b4,
      outline: SHADOW,
      align: 'center',
    });
    if (detail.trim().length > 0) {
      drawPixelText(g, detail, GAME_WIDTH / 2, y + 26, {
        font: 'body',
        scale: 1,
        color: GOLD,
        outline: SHADOW,
        align: 'center',
      });
    }
  }

  /** Objeto activo arriba a la izquierda con la barra de cargas a su lado. */
  private drawActiveItem(g: Phaser.GameObjects.Graphics, model: GameHudModel): void {
    const { x, y, size } = HUD_LAYOUT.activeItem;

    g.fillStyle(SHADOW, 0.85);
    g.fillRect(x, y, size, size);
    g.lineStyle(1, INK, 0.9);
    g.strokeRect(x, y, size, size);

    // Pokéball pixelada: contorno redondeado, mitad roja/blanca y botón central.
    const centerX = x + size / 2;
    const centerY = y + size / 2;
    const rows = [8, 12, 16, 18, 20, 20, 20, 18, 18, 16, 12, 8];
    g.fillStyle(0x0b080c, 1);
    rows.forEach((width, row) => {
      g.fillRect(centerX - width / 2 - 1, y + row * 2 - 1, width + 2, 4);
    });
    for (let row = 0; row < rows.length; row += 1) {
      const width = rows[row]!;
      g.fillStyle(row < 6 ? RED : 0xf5f5f5, 1);
      g.fillRect(centerX - width / 2, y + row * 2, width, 2);
    }
    g.fillStyle(0x17131a, 1);
    g.fillRect(x + 2, centerY - 2, size - 4, 4);
    g.fillStyle(0x17131a, 1);
    g.fillRect(centerX - 3, centerY - 3, 6, 6);
    g.fillStyle(0xf5f5f5, 1);
    g.fillRect(centerX - 2, centerY - 2, 4, 4);
    g.fillStyle(0xffffff, 1);
    g.fillRect(centerX - 1, centerY - 1, 2, 2);

    // Barra verde segmentada, una celda por sala limpiada.
    const bar = HUD_LAYOUT.chargeBar;
    const segmentHeight = bar.height / Math.max(1, model.maxCharges);
    g.fillStyle(SHADOW, 0.9);
    g.fillRect(bar.x, bar.y, bar.width, bar.height);
    for (let index = 0; index < model.maxCharges; index += 1) {
      const filled = index < model.charges;
      g.fillStyle(filled ? (model.charges >= model.maxCharges ? 0x8bff7a : 0x38c95b) : 0x1f3a27, 1);
      g.fillRect(
        bar.x + 1,
        bar.y + 1 + (model.maxCharges - 1 - index) * segmentHeight,
        bar.width - 2,
        segmentHeight - 1,
      );
    }
  }

  /** Monedas, bombas y llaves bajo el objeto activo, como en Isaac. */
  private drawPickups(g: Phaser.GameObjects.Graphics, model: GameHudModel): void {
    const values = [model.coins, model.bombs, model.keys];

    values.forEach((value, index) => {
      const row = HUD_LAYOUT.pickups[index]!;
      drawPixelText(g, this.formatCount(value), HUD_LAYOUT.pickupTextX, row.y, {
        font: 'counter',
        // 1.5 es un 25% más pequeño que el 2 original.
        scale: 1.5,
      });
    });

    // Moneda
    const coinY = HUD_LAYOUT.pickups[0]!.iconY;
    g.fillStyle(0xf5c542, 1);
    g.fillCircle(16, coinY, 5);
    g.lineStyle(1, 0x6b4a12, 1);
    g.strokeCircle(16, coinY, 5);
    g.fillStyle(0xfff3b0, 1);
    g.fillRect(15, coinY - 3, 2, 5);

    // Bomba
    const bombY = HUD_LAYOUT.pickups[1]!.iconY;
    g.fillStyle(0x17131a, 1);
    g.fillCircle(16, bombY, 5);
    g.lineStyle(1, 0x9aa0a8, 1);
    g.strokeCircle(16, bombY, 5);
    g.lineStyle(1, 0xd8c7a1, 1);
    g.lineBetween(17, bombY - 5, 20, bombY - 8);

    // Llave
    const keyY = HUD_LAYOUT.pickups[2]!.iconY;
    g.fillStyle(0xf5c542, 1);
    g.fillCircle(14, keyY, 3);
    g.fillRect(16, keyY - 2, 6, 2);
    g.fillRect(20, keyY, 2, 3);
  }

  /** Dos filas de seis corazones arriba a la izquierda. */
  private drawHearts(g: Phaser.GameObjects.Graphics, model: GameHudModel): void {
    hudHeartIcons(model.health).forEach((kind, index) => {
      const { x, y } = hudHeartPosition(index);
      this.drawHeart(g, x, y, kind);
    });
  }

  /** Corazón pixelado de 12x11 px con los colores de Repentance. */
  private drawHeart(g: Phaser.GameObjects.Graphics, x: number, y: number, kind: HudHeartIcon): void {
    const palette: Record<HudHeartIcon, { fill: number; edge: number; dark: number }> = {
      red: { fill: 0xe04b3a, edge: 0x7a1f22, dark: 0x3a1418 },
      half: { fill: 0xe04b3a, edge: 0x7a1f22, dark: 0x3a1418 },
      empty: { fill: 0x2a1219, edge: 0x7a1f22, dark: 0x140b0f },
      soul: { fill: 0x7fd4f5, edge: 0x2b6f9e, dark: 0x183b57 },
      soulHalf: { fill: 0x7fd4f5, edge: 0x2b6f9e, dark: 0x183b57 },
      black: { fill: 0x3a2b4a, edge: 0x9a6fd0, dark: 0x120d16 },
      blackHalf: { fill: 0x3a2b4a, edge: 0x9a6fd0, dark: 0x120d16 },
      eternal: { fill: 0xf5d75e, edge: 0xfff3b0, dark: 0x6b4a12 },
      eternalHalf: { fill: 0xf5d75e, edge: 0xfff3b0, dark: 0x6b4a12 },
      broken: { fill: 0x5b3030, edge: 0x9a5b5b, dark: 0x1a0d0d },
    };
    const color = palette[kind];

    const block = (bx: number, by: number, w: number, h: number, fill: number): void => {
      g.fillStyle(fill, 1);
      g.fillRect(x + bx, y + by, w, h);
    };

    block(1, 0, 4, 2, color.edge);
    block(7, 0, 4, 2, color.edge);
    block(0, 2, 12, 3, color.edge);
    block(1, 5, 10, 3, color.edge);
    block(3, 8, 6, 2, color.edge);
    block(5, 10, 2, 1, color.edge);

    const fill = (left: number, right: number, shade: number): void => {
      if (left < right) {
        block(2, 1, Math.min(3, right - left), 2, shade);
      }
      if (left < right) {
        block(1, 3, Math.min(10, right - left), 2, shade);
      }
      if (left < right) {
        block(2, 5, Math.min(8, right - left), 2, shade);
      }
      if (left < right) {
        block(4, 8, Math.min(4, right - left), 1, shade);
      }
    };

    const isHalf =
      kind === 'half' || kind === 'soulHalf' || kind === 'blackHalf' || kind === 'eternalHalf';
    if (isHalf) {
      fill(2, 6, color.fill);
      fill(6, 10, color.dark);
    } else {
      fill(0, 12, kind === 'empty' ? color.dark : color.fill);
    }

    if (kind === 'soul' || kind === 'black' || kind === 'eternal') {
      block(3, 3, 2, 2, kind === 'black' ? 0x9a6fd0 : 0xffffff);
    } else if (kind === 'soulHalf' || kind === 'blackHalf' || kind === 'eternalHalf') {
      block(3, 3, 2, 2, kind === 'blackHalf' ? 0x9a6fd0 : 0xffffff);
    }
    if (kind === 'broken') {
      g.lineStyle(1, 0x120d10, 1);
      g.lineBetween(x + 3, y + 2, x + 9, y + 8);
      g.lineBetween(x + 9, y + 2, x + 4, y + 7);
    }
  }

  /** Espacio de trinket en la esquina inferior izquierda, como en Repentance. */
  private drawTrinket(g: Phaser.GameObjects.Graphics, trinket: string | null | undefined): void {
    const { x, y, width, height } = HUD_LAYOUT.trinket;
    g.fillStyle(SHADOW, 0.85);
    g.fillRect(x, y, width, height);
    g.lineStyle(1, trinket ? 0x6f9b45 : 0x4a4436, 0.9);
    g.strokeRect(x, y, width, height);

    if (!trinket) {
      // Slot vacío: solo el marco tenue, nunca una baya permanente.
      g.fillStyle(0x1a1812, 1);
      g.fillRect(x + 3, y + 3, width - 6, height - 6);
      g.lineStyle(1, 0x3a3427, 0.8);
      g.strokeRect(x + 5, y + 5, width - 10, height - 10);
      return;
    }

    // Baya / Nutrae como objeto pasivo equipado.
    g.fillStyle(0x8bc34a, 1);
    g.fillCircle(x + 10, y + 9, 4);
    g.fillStyle(0x3f6b23, 1);
    g.fillRect(x + 9, y + 2, 2, 5);
    g.fillStyle(0xd8e6c8, 1);
    g.fillRect(x + 4, y + 5, 3, 2);
  }

  /** Slot de carta/píldora abajo a la derecha, con la tecla Q del juego. */
  private drawCardSlot(g: Phaser.GameObjects.Graphics, cards: number): void {
    const { x, y, size } = HUD_LAYOUT.cardSlot;
    g.fillStyle(SHADOW, 0.85);
    g.fillRect(x, y, size, size);
    g.lineStyle(1, cards > 0 ? CYAN : 0x6b5b4b, 0.9);
    g.strokeRect(x, y, size, size);

    if (cards > 0) {
      g.lineStyle(2, 0xbdeeff, 1);
      g.strokeRect(x + 6, y + 4, 12, 16);
      drawPixelText(g, String(cards), x + size / 2, y + 7, {
        font: 'counter',
        scale: 1,
        color: CYAN,
        align: 'center',
      });
    } else {
      drawPixelText(g, '?', x + size / 2, y + 6, {
        font: 'counter',
        scale: 2,
        color: 0x5d5148,
        align: 'center',
      });
    }
  }

  /** Minimap arriba a la derecha: oculto, revelado tenue y visitado con icono. */
  private drawMinimap(g: Phaser.GameObjects.Graphics, cells: readonly MinimapCell[]): void {
    const layout = HUD_LAYOUT.minimap;
    if (cells.length === 0) {
      return;
    }
    const current = cells.find((cell) => cell.current) ?? cells[0]!;
    const visible = cells.filter((cell) => cell.visited || cell.revealed);
    const allX = visible.length > 0 ? visible : cells;
    const minX = Math.min(...allX.map((cell) => cell.x));
    const maxX = Math.max(...allX.map((cell) => cell.x));
    const minY = Math.min(...allX.map((cell) => cell.y));
    const maxY = Math.max(...allX.map((cell) => cell.y));
    const size = Math.max(
      5,
      Math.min(7, 104 / (maxX - minX + 1), 72 / (maxY - minY + 1)),
    );
    const step = size + 2;
    const position = (cell: MinimapCell): [number, number] => [
      layout.centerX + (cell.x - current.x) * step - size / 2,
      layout.centerY + (cell.y - current.y) * step - size / 2,
    ];

    // Marco del minimapa, como el recuadro negro de la captura anotada.
    g.fillStyle(0x05040a, 0.78);
    g.fillRect(layout.panelX, layout.panelY, layout.panelWidth, layout.panelHeight);
    g.lineStyle(2, 0x8f8f8f, 0.9);
    g.strokeRect(layout.panelX, layout.panelY, layout.panelWidth, layout.panelHeight);
    g.lineStyle(1, 0x000000, 0.9);
    g.strokeRect(layout.panelX + 2, layout.panelY + 2, layout.panelWidth - 4, layout.panelHeight - 4);

    const adjacent = (a: MinimapCell, b: MinimapCell): boolean =>
      Math.abs(a.x - b.x) <= 2 && Math.abs(a.y - b.y) <= 2 &&
      (Math.abs(a.x - b.x) < 1 || Math.abs(a.y - b.y) < 1);

    // Solo se unen salas visitadas: una revelada nunca dibuja conexiones.
    cells.forEach((cell, index) => {
      if (!cell.visited) {
        return;
      }
      cells.forEach((other, otherIndex) => {
        if (!other.visited || otherIndex <= index) {
          return;
        }
        const linked = cell.links ? cell.links.includes(otherIndex) : adjacent(cell, other);
        if (!linked) {
          return;
        }
        const [ax, ay] = position(cell);
        const [bx, by] = position(other);
        g.lineStyle(2, 0x6f9b45, 0.8);
        g.lineBetween(ax + size / 2, ay + size / 2, bx + size / 2, by + size / 2);
      });
    });

    cells.forEach((cell) => {
      if (!cell.visited && !cell.revealed) {
        return;
      }
      const [x, y] = position(cell);
      if (!cell.visited) {
        g.fillStyle(0x241d25, 0.55);
        g.fillRect(x, y, size, size);
        return;
      }
      g.fillStyle(cell.current ? 0xffe066 : 0x6f9b45, 1);
      g.fillRect(x, y, size, size);
      g.lineStyle(1, cell.current ? 0xffffff : 0xe0c774, 1);
      g.strokeRect(x - 1, y - 1, size + 2, size + 2);
      if (cell.icon) {
        const iconX = Math.round(x + (size - 3) / 2);
        const iconY = Math.round(y + (size - 3) / 2);
        g.fillStyle(0xfff3b0, 1);
        cell.icon.forEach((row, rowIndex) => {
          for (let column = 0; column < row.length; column += 1) {
            if (row[column] === '#') {
              g.fillRect(iconX + column, iconY + rowIndex, 1, 1);
            }
          }
        });
      }
      if (cell.current) {
        g.fillStyle(0xffffff, 1);
        g.fillRect(Math.round(x + size / 2) - 1, Math.round(y + size / 2) - 1, 2, 2);
      }
    });
  }

  /** Indicadores de modo debajo de los consumibles, igual que en Isaac. */
  private drawIndicators(g: Phaser.GameObjects.Graphics, model: GameHudModel): void {
    if (model.hard) {
      drawPixelText(g, 'HARD', 10, HUD_LAYOUT.indicatorsY, {
        font: 'counter',
        scale: 1,
        color: 0xff6b5e,
      });
    }
    if (model.activeCam) {
      drawPixelText(g, 'CAM', 10, HUD_LAYOUT.indicatorsY + (model.hard ? 12 : 0), {
        font: 'counter',
        scale: 1,
        color: CYAN,
      });
    }
  }

  /** Stats numéricas del Found HUD, bajo los indicadores y las llaves. */
  private drawFoundHud(g: Phaser.GameObjects.Graphics, model: GameHudModel): void {
    if (!model.foundHud) {
      return;
    }
    const colors: Record<string, number> = {
      speed: 0x8bd450,
      tears: 0x5bc8ff,
      damage: 0xe04b3a,
      range: 0xf5a742,
      shotSpeed: 0xf5d75e,
      luck: 0x6fce6f,
    };

    STAT_LABELS.forEach(({ key, label }, index) => {
      const y = HUD_LAYOUT.foundHudY + index * HUD_LAYOUT.foundHudStepY;
      const value = formatStatValue(model.stats[key] ?? 0);
      drawPixelText(g, `${label} ${value}`, 24, y, {
        font: 'stat',
        scale: 1,
        color: colors[key] ?? 0xffffff,
        outline: SHADOW,
      });
      g.fillStyle(colors[key] ?? 0xffffff, 1);
      g.fillRect(12, y, 8, 8);
      g.lineStyle(1, SHADOW, 1);
      g.strokeRect(12, y, 8, 8);
    });
  }

  /**
   * Inventario visual bajo la barra de jefe: sprite del objeto si la textura
   * está disponible y, si no, el glifo de categoría actual. Las imágenes se
   * reutilizan entre redibujados para no recrearlas cada segundo.
   */
  private drawItemIcons(g: Phaser.GameObjects.Graphics, model: GameHudModel): void {
    const { centerX, y, stepX, maxPerRow } = HUD_LAYOUT.itemIcons;
    const count =
      model.showItems && model.items.length > 0
        ? Math.min(model.items.length, maxPerRow * 2)
        : 0;
    const perRow = Math.max(1, Math.min(count, maxPerRow));
    let used = 0;

    model.items.slice(0, count).forEach((id, index) => {
      const item = getItem(id);
      const category = item?.category ?? 1;
      const column = index % maxPerRow;
      const row = Math.floor(index / maxPerRow);
      const x = centerX - (perRow * stepX) / 2 + column * stepX + stepX / 2;
      const iconY = y + row * stepX;

      g.fillStyle(SHADOW, 0.85);
      g.fillRect(x - 5, iconY - 5, 10, 10);

      const key = itemTextureKey(id);
      if (key && this.scene.textures.exists(key)) {
        let image = this.itemIcons[used];
        if (image) {
          image.setTexture(key);
        } else {
          image = this.scene.add.image(x, iconY, key);
          this.itemIcons.push(image);
        }
        image
          .setPosition(x, iconY)
          .setDisplaySize(11, 11)
          .setScrollFactor(0)
          .setDepth(10)
          .setVisible(true);
        used += 1;
        return;
      }

      g.fillStyle(category === 1 ? 0x8bff7a : 0x8be9fd, 1);
      if (category === 1) {
        g.fillRect(x - 1, iconY - 4, 2, 8);
        g.fillRect(x - 4, iconY - 1, 8, 2);
      } else {
        g.fillRect(x - 3, iconY - 3, 6, 6);
      }
      drawPixelText(g, String(category), x, iconY - 3, {
        font: 'counter',
        scale: 1,
        color: 0x101018,
        outline: null,
        align: 'center',
      });
    });

    for (let index = used; index < this.itemIcons.length; index += 1) {
      this.itemIcons[index]?.setVisible(false);
    }
  }

  /** Barra de vida del jefe, en la parte superior central. */
  private drawBossBar(g: Phaser.GameObjects.Graphics, boss: BossHudModel | null | undefined): void {
    if (!boss || boss.maxHp <= 0 || boss.hp <= 0) {
      return;
    }
    const { centerX, nameY, barY, width, height } = HUD_LAYOUT.bossBar;
    const left = centerX - width / 2;

    drawPixelText(g, boss.name, centerX, nameY, {
      font: 'display',
      scale: 2,
      color: INK,
      align: 'center',
    });

    g.fillStyle(SHADOW, 0.9);
    g.fillRect(left, barY, width, height);
    g.fillStyle(0xb32634, 1);
    g.fillRect(left + 1, barY + 1, bossBarFillWidth(boss.hp, boss.maxHp, width - 2), height - 2);
    g.lineStyle(1, 0x000000, 0.8);
    for (let tick = 1; tick < 12; tick += 1) {
      const x = left + (tick * width) / 12;
      g.lineBetween(x, barY, x, barY + height);
    }
    g.lineStyle(1, INK, 0.9);
    g.strokeRect(left, barY, width, height);
  }

  /** Avisos de botín centrados, sin franjas que tapen la sala. */
  private drawNotice(g: Phaser.GameObjects.Graphics, notice: string): void {
    if (notice.trim().length === 0) {
      return;
    }
    drawPixelText(g, notice, GAME_WIDTH / 2, HUD_LAYOUT.noticeY, {
      font: 'body',
      scale: 1,
      color: GOLD,
      align: 'center',
    });
  }
}
