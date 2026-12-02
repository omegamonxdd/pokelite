import Phaser from 'phaser';
import { BootScene } from '../scenes/BootScene';
import { TitleScene } from '../scenes/TitleScene';
import { SaveSlotsScene } from '../scenes/SaveSlotsScene';
import { MainMenuScene } from '../scenes/MainMenuScene';
import { OptionsScene } from '../scenes/OptionsScene';
import { CharacterSelectScene } from '../scenes/CharacterSelectScene';
import { GameScene } from '../scenes/GameScene';
import { PauseScene } from '../scenes/PauseScene';
import { DeathScene } from '../scenes/DeathScene';
import { VictoryScene } from '../scenes/VictoryScene';
import { MapScene } from '../scenes/MapScene';
import { PlaytestScene } from '../scenes/PlaytestScene';
import { GAME_HEIGHT, GAME_WIDTH } from './constants';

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
