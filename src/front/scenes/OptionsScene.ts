import Phaser from 'phaser';
import { GAME_HEIGHT } from '@back/config/constants';
import { SCENE_KEYS } from '@front/config/keys';
import { SettingsService } from '@back/services/SettingsService';
import { MenuList } from '@front/ui/MenuList';
import type { MenuAction, MenuOption } from '@front/ui/MenuModel';
import { createLogo, drawRoom, showMenuNotice } from '@front/ui/theme';

interface OptionsData {
  slot?: number;
  returnTo?: 'menu' | 'pause';
}

/** Ajustes: audio, controles, pantalla, Active Cam y Found HUD. */
export class OptionsScene extends Phaser.Scene {
  private readonly settings = new SettingsService();
  private slot = 1;
  private returnTo: 'menu' | 'pause' = 'menu';
  private list!: MenuList;

  constructor() {
    super(SCENE_KEYS.Options);
  }

  init(data: OptionsData = {}): void {
    this.slot = data.slot ?? 1;
    this.returnTo = data.returnTo ?? 'menu';
  }

  create(): void {
    // OptionsScene está antes que GameScene en `gameConfig`: sin esto, la sala
    // pausada sigue renderizando encima del menú.
    this.scene.bringToTop();
    const settings = this.settings.read();
    drawRoom(this);
    createLogo(this, 34, 'OPCIONES', 32);

    const options: MenuOption[] = [
      { id: 'audio', label: `AUDIO: ${settings.audio ? 'ON' : 'OFF'}`, enabled: true },
      {
        id: 'controls',
        label: 'CONTROLES: VER AYUDA',
        enabled: true,
      },
      { id: 'display', label: 'PANTALLA: 640x360', enabled: true },
      {
        id: 'activeCam',
        label: `ACTIVE CAM: ${settings.activeCam ? 'ON' : 'OFF'}`,
        enabled: true,
      },
      {
        id: 'foundHud',
        label: `FOUND HUD: ${settings.foundHud ? 'ON' : 'OFF'}`,
        enabled: true,
      },
      {
        id: 'extraHud',
        label: `EXTRA HUD: ${settings.extraHud ? 'ON' : 'OFF'}`,
        enabled: true,
      },
      {
        id: 'back',
        label: this.returnTo === 'pause' ? 'VOLVER A LA PARTIDA' : 'VOLVER',
        enabled: true,
      },
    ];

    this.list = new MenuList(this, {
      options,
      panelTop: 96,
      gap: 30,
      panelWidth: 330,
      header: 'AJUSTES',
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
    this.input.keyboard?.on('keydown-ESC', () => this.goBack());

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.removeAllListeners();
    });
  }

  /** Alterna un ajuste y reutiliza el Text existente para no perder el cursor. */
  private toggle(id: 'audio' | 'activeCam' | 'foundHud' | 'extraHud'): void {
    const next =
      id === 'audio'
        ? this.settings.toggleAudio()
        : id === 'activeCam'
          ? this.settings.toggleActiveCam()
          : id === 'foundHud'
            ? this.settings.toggleFoundHud()
            : this.settings.toggleExtraHud();
    const labels: Record<typeof id, string> = {
      audio: 'AUDIO',
      activeCam: 'ACTIVE CAM',
      foundHud: 'FOUND HUD',
      extraHud: 'EXTRA HUD',
    };
    this.list.setLabel(id, `${labels[id]}: ${next[id] ? 'ON' : 'OFF'}`);
    this.list.release();
  }

  private runAction(action: MenuAction): void {
    switch (action) {
      case 'audio':
        this.toggle('audio');
        return;
      case 'activeCam':
        this.toggle('activeCam');
        return;
      case 'foundHud':
        this.toggle('foundHud');
        return;
      case 'extraHud':
        this.toggle('extraHud');
        return;
      case 'controls':
        showMenuNotice(
          this,
          GAME_HEIGHT / 2 - 56,
          'WASD MOVER / FLECHAS DISPARAR / ESPACIO ACTIVO / E BOMBA / Q CARTA',
          () => this.list.release(),
        );
        return;
      case 'display':
        showMenuNotice(
          this,
          GAME_HEIGHT / 2 - 56,
          '640x360 / PIXEL ART / ESCALA CENTRADA',
          () => this.list.release(),
        );
        return;
      default:
        this.goBack();
    }
  }

  private goBack(): void {
    if (this.returnTo === 'pause') {
      this.scene.stop();
      this.scene.wake(SCENE_KEYS.Pause);
      this.scene.bringToTop(SCENE_KEYS.Pause);
      return;
    }
    this.scene.start(SCENE_KEYS.MainMenu, { slot: this.slot });
  }
}
