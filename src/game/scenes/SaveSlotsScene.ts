import Phaser from 'phaser';
import { SCENE_KEYS } from '../config/keys';
import { SaveSlotService } from '../services/SaveSlotService';
import { UnlockProgressService } from '../services/UnlockProgressService';
import { MenuList } from '../ui/MenuList';
import type { MenuAction, MenuOption } from '../ui/MenuModel';
import { createLogo, drawRoom } from '../ui/theme';

/** Pantalla 2: tres archivos de guardado. */
export class SaveSlotsScene extends Phaser.Scene {
  private readonly slotService = new SaveSlotService();
  private readonly unlocks = new UnlockProgressService();
  private list!: MenuList;

  constructor() {
    super(SCENE_KEYS.SaveSlots);
  }

  create(): void {
    drawRoom(this);
    createLogo(this, 30, 'ARCHIVOS', 40);

    const slots = this.slotService.getSlots();
    const percent = this.unlocks.getPercentage();
    const options: MenuOption[] = slots.map((slot) => ({
      id: `slot${slot.index}` as MenuAction,
      label: slot.exists
        ? `ARCHIVO ${slot.index} - ${percent}% DESBLOQUEOS`
        : `ARCHIVO ${slot.index} - VACIO`,
      enabled: true,
    }));

    this.list = new MenuList(this, {
      options,
      panelTop: 96,
      panelWidth: 370,
      gap: 48,
      fontSize: '20px',
      header: 'ELIGE UN ARCHIVO',
      style: 'paper',
      onConfirm: (action) => this.chooseSlot(action),
    });

    this.input.keyboard?.on('keydown-UP', () => this.list.move(-1));
    this.input.keyboard?.on('keydown-W', () => this.list.move(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.list.move(1));
    this.input.keyboard?.on('keydown-S', () => this.list.move(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.list.confirm());
    this.input.keyboard?.on('keydown-SPACE', () => this.list.confirm());
    this.input.keyboard?.on('keydown-ESC', () => {
      this.scene.start(SCENE_KEYS.Title);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.removeAllListeners();
    });
  }

  private chooseSlot(action: MenuAction): void {
    const slot = Number(action.replace('slot', ''));
    this.scene.start(SCENE_KEYS.MainMenu, { slot });
  }
}
