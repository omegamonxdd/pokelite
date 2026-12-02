import { HALF_HEARTS_PER_CONTAINER, MAX_HEART_SLOTS, type HealthState } from '@back/core/health/PlayerHealth';
import { GAME_HEIGHT, GAME_WIDTH } from '@back/config/constants';

/**
 * Única fuente de verdad de la posición de los elementos del HUD.
 * La distribución sigue a The Binding of Isaac: Rebirth/Repentance y sustituye
 * los iconos de Isaac por sus equivalentes Pokémon (Pokéball, bayas, etc.).
 */
export const HUD_LAYOUT = {
  activeItem: { x: 18, y: 12, size: 24 },
  chargeBar: { x: 10, y: 13, width: 4, height: 22 },
  hearts: { x: 46, y: 8, stepX: 13, stepY: 12, perRow: 6 },
  pickupTextX: 24,
  pickups: [
    { y: 43, iconY: 49 },
    { y: 59, iconY: 65 },
    { y: 75, iconY: 81 },
  ],
  indicatorsY: 90,
  foundHudY: 118,
  foundHudStepY: 13,
  minimap: {
    panelX: GAME_WIDTH - 130,
    panelY: 26,
    panelWidth: 122,
    panelHeight: 76,
    centerX: GAME_WIDTH - 76,
    centerY: 58,
  },
  /** Reloj HH:MM:SS y puntos, arriba en el centro como en las referencias. */
  clock: { y: 6 },
  bossBar: {
    centerX: GAME_WIDTH / 2,
    nameY: 22,
    barY: 36,
    width: 220,
    height: 7,
  },
  /** Extra HUD: debajo de la barra de jefe para no taparla nunca. */
  itemIcons: { centerX: GAME_WIDTH / 2, y: 48, stepX: 13, maxPerRow: 9 },
  /** Banda de anuncio de objeto: dos lineas sobre el centro de la sala. */
  announcement: { y: 66, width: 548, height: 40 },
  /** Cartel del piso en la parte inferior central. */
  floorBanner: { y: 300, width: 268, height: 18 },
  trinket: { x: 10, y: GAME_HEIGHT - 32, width: 20, height: 16 },
  cardSlot: { x: GAME_WIDTH - 34, y: GAME_HEIGHT - 34, size: 24 },
  noticeY: 274,
} as const;

export type HudHeartIcon = 'red' | 'half' | 'empty' | 'soul' | 'black' | 'eternal' | 'broken';

/**
 * Orden de los corazones en el HUD de Repentance: rojos, eterna, alma, negra y
 * rotos. Las variantes que aún no existen en el juego (podrida, hueso, moneda)
 * se añadirían entre los rojos y la eterna.
 */
export function hudHeartIcons(health: HealthState): HudHeartIcon[] {
  const icons: HudHeartIcon[] = [];
  const containers = Math.max(1, Math.round(health.maxRed / HALF_HEARTS_PER_CONTAINER));

  for (let container = 0; container < containers; container += 1) {
    const offset = container * HALF_HEARTS_PER_CONTAINER;
    const red = health.red - offset;
    icons.push(red >= HALF_HEARTS_PER_CONTAINER ? 'red' : red === 1 ? 'half' : 'empty');
  }
  for (let half = 0; half < health.eternal; half += 1) {
    icons.push('eternal');
  }
  for (let half = 0; half < health.soul; half += 1) {
    icons.push('soul');
  }
  for (let half = 0; half < health.black; half += 1) {
    icons.push('black');
  }
  for (let broken = 0; broken < health.broken; broken += 1) {
    icons.push('broken');
  }

  return icons.slice(0, MAX_HEART_SLOTS);
}

/** Los doce espacios se distribuyen en dos filas de seis, como en Isaac. */
export function hudHeartPosition(index: number): { x: number; y: number } {
  const { x, y, stepX, stepY, perRow } = HUD_LAYOUT.hearts;
  return {
    x: x + (index % perRow) * stepX,
    y: y + Math.floor(index / perRow) * stepY,
  };
}

/** Ancho relleno de la barra de vida del jefe, limitado al intervalo [0, width]. */
export function bossBarFillWidth(hp: number, maxHp: number, width: number): number {
  if (!Number.isFinite(hp) || !Number.isFinite(maxHp) || maxHp <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(1, hp / maxHp)) * width;
}
