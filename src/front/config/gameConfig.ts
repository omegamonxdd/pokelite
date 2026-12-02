import Phaser from 'phaser';
import { BootScene } from '@front/scenes/BootScene';
import { TitleScene } from '@front/scenes/TitleScene';
import { SaveSlotsScene } from '@front/scenes/SaveSlotsScene';
import { MainMenuScene } from '@front/scenes/MainMenuScene';
import { OptionsScene } from '@front/scenes/OptionsScene';
import { CharacterSelectScene } from '@front/scenes/CharacterSelectScene';
import { GameScene } from '@front/scenes/GameScene';
import { PauseScene } from '@front/scenes/PauseScene';
import { DeathScene } from '@front/scenes/DeathScene';
import { VictoryScene } from '@front/scenes/VictoryScene';
import { MapScene } from '@front/scenes/MapScene';
import { PlaytestScene } from '@front/scenes/PlaytestScene';
import { GAME_HEIGHT, GAME_WIDTH } from '@back/config/constants';

export const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  pixelArt: true,
  backgroundColor: '#120d10',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
  },
  scene: [
    BootScene,
    TitleScene,
    SaveSlotsScene,
    MainMenuScene,
    OptionsScene,
    CharacterSelectScene,
    GameScene,
    PauseScene,
    DeathScene,
    VictoryScene,
    MapScene,
    PlaytestScene,
  ],
};
