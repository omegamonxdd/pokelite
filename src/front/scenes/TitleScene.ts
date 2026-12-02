import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '@back/config/constants';
import { SCENE_KEYS } from '@front/config/keys';
import { addPmdSprite } from '@front/config/pmdSprites';
import { PixelLabel } from '@front/ui/PixelText';
import { createPrompt, drawTitleBackdrop } from '@front/ui/theme';

const GOLD = 0xffd75e;
const TITLE_LIGHT = 0xfff0a8;
const TITLE_SHADOW = 0x4a2406;

const PICHU_DISPLAY_SIZE = 144; // 48 px del sprite local * 3

/** Pantalla 1: título dorado, Pichu protagonista y "cualquier botón" para entrar. */
export class TitleScene extends Phaser.Scene {
  private ready = false;
  private transitioning = false;

  constructor() {
    super(SCENE_KEYS.Title);
  }

  create(): void {
    this.ready = false;
    this.transitioning = false;

    drawTitleBackdrop(this);

    // Relieve clásico: una copia desplazada oscura bajo el logotipo dorado.
    new PixelLabel(this, 302, 129, 'POKEMON EDICION ROGUELITE', {
      font: 'body',
      scale: 2,
      color: TITLE_SHADOW,
      align: 'center',
    });
    new PixelLabel(this, 300, 126, 'POKEMON EDICION ROGUELITE', {
      font: 'body',
      scale: 2,
      color: GOLD,
      outline: 0x2a1304,
      align: 'center',
    });

    // Pichu un poco más abajo, con el Idle PMD mirando al frente (fila 0).
    const pichu = addPmdSprite(this, 'personajes', 'pichu', 'idle', 536, 224, PICHU_DISPLAY_SIZE);
    if (!pichu) {
      // Reserva histórica sin animación: se conserva el vaivén suave.
      const fallback = this.add.image(536, 224, 'titlePichu').setScale(PICHU_DISPLAY_SIZE / 48);
      this.tweens.add({
        targets: fallback,
        y: 218,
        duration: 900,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1,
      });
    }

    createPrompt(this, 300, 'Presiona cualquier boton para comenzar');

    new PixelLabel(this, GAME_WIDTH / 2, GAME_HEIGHT - 26, '@2026 OMEGAMON', {
      font: 'body',
      scale: 1,
      color: TITLE_LIGHT,
      align: 'center',
    });

    this.time.delayedCall(250, () => {
      this.ready = true;
    });

    this.input.keyboard?.on('keydown', () => this.start());
    this.input.on('pointerdown', () => this.start());

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.removeAllListeners();
      this.input.removeAllListeners();
    });
  }

  private start(): void {
    if (!this.ready || this.transitioning) {
      return;
    }
    this.transitioning = true;
    this.scene.start(SCENE_KEYS.SaveSlots);
  }
}
