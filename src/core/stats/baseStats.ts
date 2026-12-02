/**
 * Constantes y conversiones base de las estadísticas del jugador.
 *
 * Este módulo no importa Phaser ni RoomCombat: es la fuente neutral compartida
 * por el catálogo de personajes, el combate, el movimiento y el HUD.
 */

export interface PlayerStats {
  /** Multiplicador de movimiento; 1.00 es la base. */
  speed: number;
  /** Cadencia de disparo (proyectiles por segundo). */
  tears: number;
  /** Daño base de cada proyectil, sin efectos especiales. */
  damage: number;
  /** Distancia máxima en celdas. */
  range: number;
  /** Velocidad del proyectil en celdas por segundo. */
  shotSpeed: number;
  /** Suerte de la run, clampada solo al tirar botín. */
  luck: number;
}

export const BASE_STATS: Readonly<PlayerStats> = Object.freeze({
  speed: 1,
  tears: 5.55,
  damage: 1,
  range: 10.8,
  shotSpeed: 9,
  luck: 0,
});

/** Velocidad del personaje en píxeles por segundo con `speed = 1`. */
export const BASE_MOVE_SPEED_PX = 120;

/** Número finito o fallback, para que JSON corruptos no rompan la partida. */
export function finiteStat(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Copia segura y normalizada de un objeto de stats. */
export function sanitizeStats(value: Partial<PlayerStats> | null | undefined): PlayerStats {
  const source = value ?? {};
  return {
    speed: Math.max(0.01, finiteStat(source.speed, BASE_STATS.speed)),
    tears: Math.max(0.1, finiteStat(source.tears, BASE_STATS.tears)),
    damage: Math.max(0, finiteStat(source.damage, BASE_STATS.damage)),
    range: Math.max(0.1, finiteStat(source.range, BASE_STATS.range)),
    shotSpeed: Math.max(0.1, finiteStat(source.shotSpeed, BASE_STATS.shotSpeed)),
    luck: finiteStat(source.luck, BASE_STATS.luck),
  };
}

/** CADENCIA -> milisegundos entre disparos. Al mantener la tecla, esta es la tasa real. */
export function tearsToCooldownMs(tears: number): number {
  return 1000 / Math.max(finiteStat(tears, BASE_STATS.tears), 0.1);
}

/** DISP -> velocidad del proyectil en celdas por segundo. */
export function shotSpeedToProjectileSpeed(shotSpeed: number): number {
  return Math.max(finiteStat(shotSpeed, BASE_STATS.shotSpeed), 0.1);
}

/** RANGO / DISP -> segundos de vida del proyectil. */
export function rangeToProjectileLife(range: number, shotSpeed: number): number {
  const safeRange = Math.max(finiteStat(range, BASE_STATS.range), 0.1);
  return safeRange / shotSpeedToProjectileSpeed(shotSpeed);
}

/** DANO -> daño aplicado por cada proyectil. */
export function damageToProjectileDamage(damage: number): number {
  return Math.max(finiteStat(damage, BASE_STATS.damage), 0);
}

/** VEL -> velocidad de movimiento en píxeles por segundo. */
export function speedToMoveSpeedPx(speed: number): number {
  return BASE_MOVE_SPEED_PX * Math.max(finiteStat(speed, BASE_STATS.speed), 0.01);
}
