export const GAME_WIDTH = 640;
export const GAME_HEIGHT = 360;

export const SAVE_KEY = 'pokeisaac.save';
export const SAVE_VERSION = 1;
export const UNLOCKS_CACHE_KEY = 'pokeisaac.unlocks';
export const PLAYTEST_TEMPLATE_KEY = 'pokeisaac.playtest.template';
export const SETTINGS_KEY = 'pokeisaac.settings';

/** Desplazamiento máximo de la cámara hacia delante al disparar en salas grandes. */
export const ACTIVE_CAM_LEAD_PX = 72;
export const ACTIVE_CAM_SPEED_PX = 220;

export const COLORS = {
  wall: 0x2a1d20,
  wallDark: 0x1a1216,
  floor: 0x352722,
  floorAlt: 0x2c201d,
  crack: 0x120d10,
  stone: 0x4a3b34,
  stoneLight: 0x665247,
  candleWax: 0xd8c7a1,
  flame: 0xf5c542,
  flameCore: 0xfff3b0,
  pokeRed: 0xe04b3a,
  text: 0xf0e2c0,
  textSelected: 0xffd75e,
  textDisabled: 0x5d5148,
} as const;
