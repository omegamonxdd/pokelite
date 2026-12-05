import Phaser from 'phaser';
import type { DungeonDifficulty } from '@back/core/dungeon/types';
import { FLOOR_COUNT } from '@back/core/dungeon/types';
import { SCENE_KEYS } from '@front/config/keys';
import { SaveSlotService } from '@back/services/SaveSlotService';
import { WinStreakService } from '@back/services/WinStreakService';
import { hasResumableRun } from '@back/services/SaveService';
import { formatRunTime } from '@back/core/ui/runDisplay';
import { MenuList } from '@front/ui/MenuList';
import { drawPixelText } from '@front/ui/PixelText';
import { PAPER, drawPaperNote } from '@front/ui/paper';
import type { MenuAction, MenuOption } from '@front/ui/MenuModel';
import { createLogo, drawRoom, showComingSoon } from '@front/ui/theme';

/** Pantalla 3: menú del archivo elegido. */
export class MainMenuScene extends Phaser.Scene {
  private readonly slotService = new SaveSlotService();

  private slot = 1;
  private difficulty: DungeonDifficulty = 'normal';
  private list!: MenuList;

  constructor() {
    super(SCENE_KEYS.MainMenu);
  }

  init(data: { slot?: number; difficulty?: DungeonDifficulty } = {}): void {
    this.slot = data.slot ?? 1;
    this.difficulty = data.difficulty ?? this.slotService.read(this.slot)?.difficulty ?? 'normal';
  }

  create(): void {
    drawRoom(this);
    createLogo(this, 30, 'POKEISAAC', 40);

    const saved = this.slotService.read(this.slot);
    const hasPendingRun = hasResumableRun(saved);
    this.drawNotes(saved?.runState?.elapsedMs ?? 0, saved?.runState?.floor ?? 1);

    const options: MenuOption[] = [
      { id: 'newGame', label: 'NUEVA RUN', enabled: true },
      { id: 'continue', label: 'CONTINUAR', enabled: hasPendingRun },
      { id: 'challenges', label: 'DESAFIOS', enabled: true },
      { id: 'mods', label: 'MODS', enabled: true },
      { id: 'statistics', label: 'ESTADISTICAS', enabled: true },
      { id: 'options', label: 'OPCIONES', enabled: true },
    ];

    this.list = new MenuList(this, {
      options,
      panelTop: 96,
      gap: 30,
      fontSize: '20px',
      header: `ARCHIVO ${this.slot}`,
      style: 'paper',
      onConfirm: (action) => this.runAction(action),
    });

    this.input.keyboard?.on('keydown-UP', () => this.list.move(-1));
    this.input.keyboard?.on('keydown-W', () => this.list.move(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.list.move(1));
    this.input.keyboard?.on('keydown-S', () => this.list.move(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.list.confirm());
    this.input.keyboard?.on('keydown-SPACE', () => this.list.confirm());
    this.input.keyboard?.on('keydown-R', () =>
      showComingSoon(this, 78, () => this.list.release()),
    );
    this.input.keyboard?.on('keydown-ESC', () => {
      this.scene.start(SCENE_KEYS.SaveSlots);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.removeAllListeners();
    });
  }

  /** Notas laterales: ultima run y acceso al reto diario de la referencia. */
  private drawNotes(elapsedMs: number, floor: number): void {
    const runCard = drawPaperNote(this, 14, 14, 148, 88);
    const lines = [
      'ULTIMA RUN',
      `RACHA ${new WinStreakService().get()}`,
      `TIEMPO ${formatRunTime(elapsedMs)}`,
      `PISO ${floor}/${FLOOR_COUNT}`,
    ];
    lines.forEach((line, index) => {
      drawPixelText(runCard, line, 24, 20 + index * 16, {
        font: 'body',
        scale: 1,
        color: index === 0 ? PAPER.accent : PAPER.ink,
      });
    });

    const daily = drawPaperNote(this, 470, 14, 156, 48);
    drawPixelText(daily, 'PULSA R', 548, 22, {
      font: 'body',
      scale: 1,
      color: PAPER.accent,
      align: 'center',
    });
    drawPixelText(daily, 'RETO DIARIO', 548, 36, {
      font: 'body',
      scale: 1,
      color: PAPER.ink,
      align: 'center',
    });
  }

  private runAction(action: MenuAction): void {
    if (action === 'newGame') {
      this.scene.start(SCENE_KEYS.CharacterSelect, { slot: this.slot, difficulty: this.difficulty });
      return;
    }

    if (action === 'continue') {
      this.scene.start(SCENE_KEYS.Game, {
        mode: action,
        slot: this.slot,
        difficulty: this.difficulty,
      });
      return;
    }

    if (action === 'options') {
      this.scene.start(SCENE_KEYS.Options, { slot: this.slot });
      return;
    }

    showComingSoon(this, 78, () => this.list.release());
  }
}
