import Phaser from 'phaser';
import type { DeathData } from '@front/scenes/DeathScene';
import { FLOOR_COUNT } from '@back/core/dungeon/types';
import { formatRunTime } from '@back/core/ui/runDisplay';
import { GAME_HEIGHT, GAME_WIDTH } from '@back/config/constants';
import { SCENE_KEYS } from '@front/config/keys';
import { WinStreakService } from '@back/services/WinStreakService';
import { MenuList } from '@front/ui/MenuList';
import type { MenuAction, MenuOption } from '@front/ui/MenuModel';
import { drawPixelText } from '@front/ui/PixelText';
import { drawRoom } from '@front/ui/theme';

export type VictoryData = DeathData;

/** Pantalla de victoria: cierre explícito de la run tras el último jefe. */
export class VictoryScene extends Phaser.Scene {
  private runInfo!: VictoryData;
  private list!: MenuList;

  constructor() {
    super(SCENE_KEYS.Victory);
  }

  init(data: VictoryData): void {
    this.runInfo = data;
  }

  create(): void {
    const streak = new WinStreakService().recordWin();
    drawRoom(this);
    const g = this.add.graphics().setDepth(1);
    g.fillStyle(0x0a140c, 0.86);
    g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    drawPixelText(g, 'HAS GANADO', GAME_WIDTH / 2, 26, {
      font: 'display',
      scale: 3,
      color: 0x8bff7a,
      outline: 0x0a1b0d,
      align: 'center',
    });
    drawPixelText(g, 'VICTORIA', GAME_WIDTH / 2, 74, {
      font: 'display',
      scale: 2,
      color: 0xf6e3b4,
      align: 'center',
    });

    const lines = [
      `SEED ${this.runInfo.seed}  RACHA ${streak}`,
      `TIEMPO ${formatRunTime(this.runInfo.elapsedMs ?? 0)}`,
      `PISO ${this.runInfo.floor}/${FLOOR_COUNT}  SALA ${this.runInfo.room}/${this.runInfo.roomCount}`,
      `PERSONAJE ${this.runInfo.character}`,
      `B ${this.runInfo.bombs}  C ${this.runInfo.coins}  L ${this.runInfo.keys}  Q ${this.runInfo.cards}`,
      `CADENCIA ${this.runInfo.stats.tears.toFixed(2)}  DANO ${this.runInfo.stats.damage.toFixed(2)}`,
    ];
    lines.forEach((line, index) => {
      drawPixelText(g, line, GAME_WIDTH / 2, 112 + index * 16, {
        font: 'body',
        scale: 1,
        color: index === 0 ? 0xffd75e : 0xf6e3b4,
        align: 'center',
      });
    });

    const options: MenuOption[] = [
      { id: 'newGame', label: 'NUEVA RUN', enabled: true },
      { id: 'quit', label: 'MENU PRINCIPAL', enabled: true },
    ];
    this.list = new MenuList(this, {
      options,
      panelTop: 220,
      gap: 32,
      panelWidth: 300,
      header: 'RUN COMPLETADA',
      fontSize: '20px',
      style: 'paper',
      onConfirm: (action) => this.runAction(action),
    });

    this.input.keyboard?.on('keydown-UP', () => this.list.move(-1));
    this.input.keyboard?.on('keydown-W', () => this.list.move(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.list.move(1));
    this.input.keyboard?.on('keydown-S', () => this.list.move(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.list.confirm());
    this.input.keyboard?.on('keydown-SPACE', () => this.list.confirm());

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.removeAllListeners();
    });
  }

  private runAction(action: MenuAction): void {
    if (action === 'newGame') {
      this.scene.stop(SCENE_KEYS.Game);
      this.scene.start(SCENE_KEYS.Game, {
        mode: 'newGame',
        slot: this.runInfo.slot,
        character: this.runInfo.character,
        difficulty: this.runInfo.difficulty,
      });
      return;
    }
    this.scene.stop(SCENE_KEYS.Game);
    this.scene.start(SCENE_KEYS.MainMenu, {
      slot: this.runInfo.slot,
      difficulty: this.runInfo.difficulty,
    });
  }
}
