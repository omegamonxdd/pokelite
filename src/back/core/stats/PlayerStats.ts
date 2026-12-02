import {
  BASE_STATS,
  finiteStat,
  sanitizeStats,
  type PlayerStats,
} from '@back/core/stats/baseStats';

export type { PlayerStats } from '@back/core/stats/baseStats';

/** Alias público de las constantes base, ahora definidas en `baseStats.ts`. */
export const BASE_PLAYER_STATS: Readonly<PlayerStats> = BASE_STATS;

export const STAT_LABELS: readonly { key: keyof PlayerStats; label: string }[] = [
  { key: 'speed', label: 'VEL' },
  { key: 'tears', label: 'CADENCIA' },
  { key: 'damage', label: 'DANO' },
  { key: 'range', label: 'RANGO' },
  { key: 'shotSpeed', label: 'DISP' },
  { key: 'luck', label: 'SUERTE' },
];

/**
 * Stats de una run para el HUD. Si se omite `luck`, se conserva el del personaje;
 * si se pasa, se usa ese valor (clampado solo al tirar botín).
 */
export function getPlayerStats(luck?: number, stats: PlayerStats = BASE_STATS): PlayerStats {
  const copy = sanitizeStats(stats);
  if (luck !== undefined) {
    copy.luck = finiteStat(luck, copy.luck);
  }
  return copy;
}

export function formatStatValue(value: number): string {
  return value.toFixed(2);
}

/** Tres líneas compactas para el panel lateral izquierdo. */
export function formatStatsLines(stats: PlayerStats): string[] {
  const safe = sanitizeStats(stats);
  const value = (key: keyof PlayerStats): string => formatStatValue(safe[key]);
  return [
    `VEL ${value('speed')}  CADENCIA ${value('tears')}`,
    `DANO ${value('damage')}  RANGO ${value('range')}`,
    `DISP ${value('shotSpeed')}  SUERTE ${value('luck')}`,
  ];
}

/**
 * Umbrales de la barra de 0 a 7 del menú de pausa de Repentance.
 * La velocidad del proyectil se normaliza: internamente se mide en celdas/segundo.
 */
const PIP_THRESHOLDS: Record<keyof PlayerStats, readonly number[]> = {
  speed: [0.66, 0.88, 1.11, 1.33, 1.55, 1.77, 1.99],
  tears: [1.58, 2.32, 3.13, 3.99, 4.91, 5.86, 6.86],
  damage: [1.69, 2.83, 4.21, 5.84, 7.69, 9.77, 12.06],
  range: [4.24, 5.74, 7.24, 8.74, 10.24, 11.74, 13.24],
  shotSpeed: [0.69, 0.89, 1.09, 1.29, 1.49, 1.69, 1.89],
  luck: [-1.51, -0.51, 0.49, 1.49, 2.49, 3.49, 4.49],
};

/** Nivel de stat (0-7) que Isaac dibuja con velas en la pantalla de pausa. */
export function statPips(key: keyof PlayerStats, stats: PlayerStats): number {
  const safe = sanitizeStats(stats);
  const raw =
    key === 'shotSpeed'
      ? safe.shotSpeed / BASE_STATS.shotSpeed
      : safe[key];
  const thresholds = PIP_THRESHOLDS[key];
  for (let index = 0; index < thresholds.length; index += 1) {
    if (raw <= thresholds[index]!) {
      return index;
    }
  }
  return thresholds.length;
}
