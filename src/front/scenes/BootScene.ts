import Phaser from 'phaser';
import pichuUrl from '../../../assets/sprites/pichu.png';
import isaacSansUrl from '../../../assets/fonts/IsaacSans.ttf?url';
import tempestaUrl from '../../../assets/fonts/pf_tempesta_seven.ttf?url';
import upheavalUrl from '../../../assets/fonts/upheavtt.ttf?url';
import { loadItemTextures } from '@front/config/itemTextures';
import { createPmdAnimations, loadPmdSprites } from '@front/config/pmdSprites';
import { SCENE_KEYS } from '@front/config/keys';
import { buildAllFontAtlases } from '@front/ui/fontAtlas';
import { FONT_DEFINITIONS } from '@front/ui/typography';

/** Punto de arranque: precarga las tres fuentes permitidas y el Pichu local. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.Boot);
  }

  preload(): void {
    Object.values(FONT_DEFINITIONS).forEach((definition) => {
      const url =
        definition.family === 'Upheaval'
          ? upheavalUrl
          : definition.family === 'IsaacSans'
            ? isaacSansUrl
            : tempestaUrl;
      this.load.font(definition.family, url, 'truetype');
    });
    this.load.image('titlePichu', pichuUrl);
    loadItemTextures(this);
    loadPmdSprites(this);
  }

  async create(): Promise<void> {
    createPmdAnimations(this);
    await buildAllFontAtlases();
    const playtest = new URLSearchParams(window.location.search).get('playtest') === '1';
    this.scene.start(playtest ? SCENE_KEYS.Playtest : SCENE_KEYS.Title);
  }
}
