import Phaser from 'phaser';
import '@front/styles/font.css';
import { gameConfig } from '@front/config/gameConfig';

const game = new Phaser.Game(gameConfig);

if (import.meta.env.DEV) {
  (window as unknown as { __POKEISAAC__?: Phaser.Game }).__POKEISAAC__ = game;
}
