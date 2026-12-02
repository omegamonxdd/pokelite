import Phaser from 'phaser';
import './styles/font.css';
import { gameConfig } from './game/config/gameConfig';

const game = new Phaser.Game(gameConfig);

if (import.meta.env.DEV) {
  (window as unknown as { __POKEISAAC__?: Phaser.Game }).__POKEISAAC__ = game;
}
