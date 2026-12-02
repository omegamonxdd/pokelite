import Phaser from 'phaser';
import type { DungeonDifficulty } from '@back/core/dungeon/types';
import { describeItemById } from '@back/core/items/itemCatalog';
import { FINAL_BOSS_MARKS } from '@back/core/progress/RunMarks';
import {
  BASE_PLAYER_STATS,
  formatStatValue,
  STAT_LABELS,
  statPips,
  type PlayerStats,
} from '@back/core/stats/PlayerStats';
import { floorTitle, formatRunTime } from '@back/core/ui/runDisplay';
import { GAME_HEIGHT, GAME_WIDTH } from '@back/config/constants';
import { addItemIcon } from '@front/config/itemTextures';
import { SCENE_KEYS } from '@front/config/keys';
import { SettingsService } from '@back/services/SettingsService';
import { WinStreakService } from '@back/services/WinStreakService';
import { UnlockProgressService } from '@back/services/UnlockProgressService';
import { MenuList } from '@front/ui/MenuList';
import type { MenuAction, MenuOption } from '@front/ui/MenuModel';
import { drawPixelText, PixelLabel } from '@front/ui/PixelText';
import { PAPER, drawPaperNote } from '@front/ui/paper';

export interface PauseData {
  slot?: number;
  mode?: string;
  character?: string;
  difficulty?: DungeonDifficulty;
  seed?: number;
  floor?: number;
  floorName?: string;
  room?: number;
  roomCount?: number;
  elapsedMs?: number;
  score?: number;
  /** Stats de la run: las mismas que usa el combate y el HUD. */
  stats?: PlayerStats;
  /** Objetos pasivos recogidos: los mismos que muestra el Extra HUD. */
  items?: string[];
  bombs?: number;
  coins?: number;
  keys?: number;
  cards?: number;
}

const STAT_ICON_COLORS: Record<keyof PlayerStats, number> = {
  speed: 0x8bd450,
  tears: 0x5bc8ff,
  damage: 0xe04b3a,
  range: 0xf5a742,
  shotSpeed: 0xf5d75e,
  luck: 0x6fce6f,
};

/** Menú de pausa estilo Isaac: compacto, con stats en pips y marcas de progreso. */
export class PauseScene extends Phaser.Scene {
  private runData: Required<PauseData> = {
    slot: 1,
    mode: 'newGame',
    character: 'test',
    difficulty: 'normal',
    seed: 1,
    floor: 1,
    floorName: 'ENTRADA',
    room: 1,
    roomCount: 1,
    elapsedMs: 0,
    score: 0,
    stats: BASE_PLAYER_STATS,
    items: [],
    bombs: 0,
    coins: 0,
    keys: 0,
    cards: 0,
  };
  private list!: MenuList;
  private infoText?: PixelLabel;
  private marksText?: PixelLabel;
  private itemsGraphics?: Phaser.GameObjects.Graphics;
  private itemIcons: Phaser.GameObjects.Image[] = [];
  private statObjects: Array<PixelLabel | Phaser.GameObjects.Graphics> = [];
  private showItems = false;

  constructor() {
    super(SCENE_KEYS.Pause);
  }

  init(data: PauseData = {}): void {
    this.runData = { ...this.runData, ...data };
  }

  create(): void {
    const overlay = this.add.graphics();
    overlay.fillStyle(0x05040a, 0.62);
    overlay.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    drawPaperNote(this, 164, 8, 292, 178);
    const title = this.add.graphics().setDepth(1);
    drawPixelText(title, 'PAUSA', GAME_WIDTH / 2, 20, {
      font: 'display',
      scale: 3,
      color: PAPER.ink,
      outline: PAPER.fillLight,
      align: 'center',
    });

    this.drawMarks();
    this.drawRunInfo();
    this.drawStats();
    this.drawItemsPanel();
    this.refreshItems();

    const options: MenuOption[] = [
      { id: 'options', label: 'OPCIONES', enabled: true },
      { id: 'resume', label: 'REANUDAR PARTIDA', enabled: true },
      { id: 'quit', label: 'SALIR DE LA PARTIDA', enabled: true },
    ];

    this.list = new MenuList(this, {
      options,
      panelTop: 196,
      gap: 27,
      panelWidth: 320,
      fontSize: '20px',
      style: 'paper',
      onConfirm: (action) => this.runAction(action),
    });

    this.events.on(Phaser.Scenes.Events.WAKE, () => this.refreshInfo());
    this.input.keyboard?.on('keydown-UP', () => this.list.move(-1));
    this.input.keyboard?.on('keydown-W', () => this.list.move(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.list.move(1));
    this.input.keyboard?.on('keydown-S', () => this.list.move(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.list.confirm());
    this.input.keyboard?.on('keydown-SPACE', () => this.list.confirm());
    this.input.keyboard?.on('keydown-TAB', (event: KeyboardEvent) => {
      event.preventDefault();
      this.toggleItems();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.resume());

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.removeAllListeners();
      this.events.off(Phaser.Scenes.Events.WAKE);
    });
  }

  /** Marcas de jefes finales en la esquina superior derecha, como los completion marks. */
  private drawMarks(): void {
    drawPaperNote(this, 464, 8, 164, 74, { pinned: false });
    const g = this.add.graphics().setDepth(1);
    const unlocked = new UnlockProgressService().getUnlockedMarks();

    FINAL_BOSS_MARKS.forEach((mark, index) => {
      const x = 478 + index * 28;
      const y = 16;
      const done = unlocked.includes(mark.id);
      g.fillStyle(done ? 0x6f9b45 : PAPER.muted, 1);
      g.fillRect(x, y, 20, 20);
      g.lineStyle(1, done ? 0x3a2f24 : PAPER.edge, 1);
      g.strokeRect(x, y, 20, 20);
      if (done) {
        g.lineStyle(2, 0xf3ead2, 1);
        g.lineBetween(x + 4, y + 10, x + 8, y + 14);
        g.lineBetween(x + 8, y + 14, x + 15, y + 6);
      }
    });

    this.marksText = new PixelLabel(this, 620, 42, this.marksLines().join('\n'), {
      font: 'body',
      scale: 1,
      color: PAPER.ink,
      outline: PAPER.fillLight,
      align: 'right',
      lineHeight: 16,
    }).setDepth(1);
  }

  private marksLines(): string[] {
    const progress = new UnlockProgressService();
    return [
      `MARCAS ${progress.getUnlockedMarks().length}/${FINAL_BOSS_MARKS.length}`,
      `DESBLOQUEOS ${progress.getPercentage()}%`,
      'JEFES: PROX.',
    ];
  }

  /** Datos de la run en una nota de papel a la izquierda, como la seed de Isaac. */
  private drawRunInfo(): void {
    drawPaperNote(this, 12, 8, 148, 174);
    this.infoText = new PixelLabel(this, 22, 22, this.runInfoLines().join('\n'), {
      font: 'body',
      scale: 1,
      color: PAPER.ink,
      outline: PAPER.fillLight,
      lineHeight: 16,
    }).setDepth(1);
  }

  private runInfoLines(): string[] {
    const settings = new SettingsService().read();
    const hard = this.runData.difficulty === 'hard';
    return [
      `SEED ${this.runData.seed}`,
      `TIEMPO ${formatRunTime(this.runData.elapsedMs)}`,
      `PERSONAJE ${this.runData.character}`,
      `PISO ${floorTitle(this.runData.floor)}`,
      `SALA ${this.runData.room}/${this.runData.roomCount}`,
      `MODO ${hard ? 'HARD' : 'NORMAL'}${this.runData.mode === 'playtest' ? ' PRUEBA' : ''}`,
      `FOUND HUD ${settings.foundHud ? 'ON' : 'OFF'}`,
      `CAM ${settings.activeCam ? 'ON' : 'OFF'}`,
      `RACHA ${new WinStreakService().get()}`,
    ];
  }

  /** Rejilla de stats con pips de 0 a 7, igual que la pantalla de pausa de Isaac. */
  private drawStats(): void {
    const g = this.add.graphics().setDepth(1);
    this.statObjects.push(g);
    const stats = this.runData.stats;

    STAT_LABELS.forEach(({ key, label }, index) => {
      const x = index % 2 === 0 ? 182 : 386;
      const y = 58 + Math.floor(index / 2) * 40;
      const level = statPips(key, stats);

      g.fillStyle(STAT_ICON_COLORS[key], 1);
      g.fillRect(x, y, 10, 10);
      g.lineStyle(1, PAPER.ink, 1);
      g.strokeRect(x, y, 10, 10);

      this.statObjects.push(
        new PixelLabel(this, x + 14, y - 2, `${label} ${formatStatValue(stats[key] ?? 0)}`, {
          font: 'stat',
          scale: 1,
          color: PAPER.ink,
          outline: PAPER.fillLight,
        }).setDepth(1),
      );

      for (let pip = 0; pip < 7; pip += 1) {
        g.fillStyle(pip < level ? PAPER.ink : PAPER.muted, 1);
        g.fillRect(x + 14 + pip * 7, y + 13, 5, 7);
        g.lineStyle(1, PAPER.fillLight, 1);
        g.strokeRect(x + 14 + pip * 7, y + 13, 5, 7);
      }
    });
  }

  /** Pestaña «MIS OBJETOS»: misma descripción del JSON que el pedestal. */
  private drawItemsPanel(): void {
    const g = drawPaperNote(this, 174, 46, 452, 126, { pinned: false, depth: 2 });
    drawPixelText(g, 'MIS OBJETOS', 400, 54, {
      font: 'body',
      scale: 1,
      color: PAPER.accent,
      align: 'center',
    });
    const itemIds = this.runData.items.slice(0, 6);
    this.itemLines().forEach((line, index) => {
      const y = 74 + index * 16;
      const itemId = itemIds[index];
      const icon = itemId ? addItemIcon(this, itemId, 191, y + 6, 13) : null;
      if (icon) {
        icon.setDepth(3);
        this.itemIcons.push(icon);
      }
      drawPixelText(g, line, icon ? 202 : 184, y, {
        font: 'body',
        scale: 1,
        color: index === 0 ? PAPER.ink : PAPER.muted,
      });
    });
    this.itemsGraphics = g;
  }

  private itemLines(): string[] {
    const lines = this.runData.items.slice(0, 6).map((id) =>
      describeItemById(id) ?? id,
    );
    return lines.length > 0 ? lines : ['SIN OBJETOS / ABRE COFRES DE TESORO'];
  }

  private toggleItems(): void {
    this.showItems = !this.showItems;
    this.refreshItems();
    this.list.release();
  }

  private refreshItems(): void {
    this.itemsGraphics?.setVisible(this.showItems);
    this.itemIcons.forEach((icon) => icon.setVisible(this.showItems));
    this.statObjects.forEach((object) => object.setVisible(!this.showItems));
  }

  private refreshInfo(): void {
    this.infoText?.setText(this.runInfoLines().join('\n'));
    this.marksText?.setText(this.marksLines().join('\n'));
    this.list.release();
  }

  private runAction(action: MenuAction): void {
    if (action === 'items') {
      this.toggleItems();
    } else if (action === 'resume') {
      this.resume();
    } else if (action === 'options') {
      this.scene.sleep();
      this.scene.launch(SCENE_KEYS.Options, {
        slot: this.runData.slot,
        returnTo: 'pause',
      });
    } else {
      this.quit();
    }
  }

  private resume(): void {
    this.scene.stop();
    this.scene.resume(SCENE_KEYS.Game);
  }

  private quit(): void {
    this.scene.stop(SCENE_KEYS.Game);
    this.scene.stop();
    this.scene.start(SCENE_KEYS.MainMenu, {
      slot: this.runData.slot,
      difficulty: this.runData.difficulty,
    });
  }
}
