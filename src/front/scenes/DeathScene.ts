import Phaser from 'phaser';
import type { DungeonDifficulty } from '@back/core/dungeon/types';
import { FLOOR_COUNT } from '@back/core/dungeon/types';
import type { HealthState } from '@back/core/health/PlayerHealth';
import type { PlayerStats } from '@back/core/stats/PlayerStats';
import { formatRunTime } from '@back/core/ui/runDisplay';
import { GAME_HEIGHT, GAME_WIDTH } from '@back/config/constants';
import { SCENE_KEYS } from '@front/config/keys';
import { WinStreakService } from '@back/services/WinStreakService';
import { MenuList } from '@front/ui/MenuList';
import type { MenuAction, MenuOption } from '@front/ui/MenuModel';
import { drawPixelText } from '@front/ui/PixelText';
import { drawRoom } from '@front/ui/theme';

export interface DeathData {
  slot: number;
  seed: number;
  floor: number;
  room: number;
  roomCount: number;
  character: string;
  difficulty?: DungeonDifficulty;
  stats: PlayerStats;
  health: HealthState;
  bombs: number;
  coins: number;
  keys: number;
  cards: number;
  activeCharges: number;
  items?: string[];
  elapsedMs?: number;
  score?: number;
}

/** Pantalla de muerte explícita: sin reinicio silencioso y sin guardado de run. */
export class DeathScene extends Phaser.Scene {
  private runInfo!: DeathData;
  private list!: MenuList;

  constructor() {
    super(SCENE_KEYS.Death);
  }

  init(data: DeathData): void {
    this.runInfo = data;
  }

  create(): void {
    new WinStreakService().reset();
    drawRoom(this);
    const g = this.add.graphics().setDepth(1);
    g.fillStyle(0x120609, 0.84);
    g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    drawPixelText(g, 'HAS MUERTO', GAME_WIDTH / 2, 26, {
      font: 'display',
      scale: 3,
      color: 0xe05260,
      outline: 0x1a0508,
      align: 'center',
    });
    drawPixelText(g, 'GAME OVER', GAME_WIDTH / 2, 74, {
      font: 'display',
      scale: 2,
      color: 0xf6e3b4,
      align: 'center',
    });

    const lines = [
      `SEED ${this.runInfo.seed}  TIEMPO ${formatRunTime(this.runInfo.elapsedMs ?? 0)}`,
      `PISO ${this.runInfo.floor}/${FLOOR_COUNT}  SALA ${this.runInfo.room}/${this.runInfo.roomCount}`,
      `PERSONAJE ${this.runInfo.character}`,
      `ROJA ${this.runInfo.health.red}/${this.runInfo.health.maxRed}  ALMA ${this.runInfo.health.soul}  NEGRA ${this.runInfo.health.black}`,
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
      { id: 'newGame', label: 'REINTENTAR', enabled: true },
      { id: 'quit', label: 'MENU PRINCIPAL', enabled: true },
    ];
    this.list = new MenuList(this, {
      options,
      panelTop: 220,
      gap: 32,
      panelWidth: 300,
      header: 'FIN DE LA RUN',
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
      // REINTENTAR es una run nueva: no se reenvía la seed de la run muerta.
      this.scene.start(SCENE_KEYS.Game, {
        mode: 'newGame',
        slot: this.runInfo.slot,
        character: this.runInfo.character,
        difficulty: this.runInfo.difficulty,
      });
      return;
    }
    this.scene.stop(SCENE_KEYS.Game);
    this.scene.start(SCENE_KEYS.MainMenu, { slot: this.runInfo.slot, difficulty: this.runInfo.difficulty });
  }
}
