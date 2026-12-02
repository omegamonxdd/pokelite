import { describe, expect, it } from 'vitest';
import { createRunState } from '../../src/core/combat/RoomCombat';
import { getCharacterStats } from '../../src/core/characters/characterCatalog';
import { BASE_STATS } from '../../src/core/stats/baseStats';
import {
  BASE_PLAYER_STATS,
  formatStatsLines,
  formatStatValue,
  getPlayerStats,
  statPips,
} from '../../src/core/stats/PlayerStats';
import {
  damageToProjectileDamage,
  rangeToProjectileLife,
  shotSpeedToProjectileSpeed,
  speedToMoveSpeedPx,
  tearsToCooldownMs,
} from '../../src/core/stats/baseStats';

describe('PlayerStats (Found HUD)', () => {
  it('usa las mismas constantes base que el catálogo de personajes', () => {
    expect(BASE_PLAYER_STATS).toBe(BASE_STATS);
    expect(BASE_PLAYER_STATS.speed).toBe(1);
    expect(BASE_PLAYER_STATS.tears).toBe(5.55);
    expect(BASE_PLAYER_STATS.damage).toBe(1);
    expect(BASE_PLAYER_STATS.range).toBe(10.8);
    expect(BASE_PLAYER_STATS.shotSpeed).toBe(9);
    expect(BASE_PLAYER_STATS.luck).toBe(0);
    expect(getCharacterStats('test')).toEqual(BASE_PLAYER_STATS);
    expect(getCharacterStats('inexistente')).toEqual(BASE_PLAYER_STATS);
  });

  it('la suerte se muestra sin clamp porque el botín ya la clampa', () => {
    expect(getPlayerStats(5.5)).toEqual({ ...BASE_PLAYER_STATS, luck: 5.5 });
    expect(getPlayerStats(20).luck).toBe(20);
    expect(getPlayerStats(Number.NaN).luck).toBe(0);
    expect(getPlayerStats()).toEqual(BASE_PLAYER_STATS);
    expect(getPlayerStats(undefined, { ...BASE_STATS, tears: 9 }).tears).toBe(9);
  });

  it('formatea tres líneas compactas con dos decimales', () => {
    expect(formatStatValue(1000 / 5.55)).toBe('180.18');
    expect(formatStatsLines(getPlayerStats(0))).toEqual([
      'VEL 1.00  CADENCIA 5.55',
      'DANO 1.00  RANGO 10.80',
      'DISP 9.00  SUERTE 0.00',
    ]);
    expect(formatStatsLines(getPlayerStats(7))[2]).toContain('SUERTE 7.00');
  });

  it('convierte las stats en los parámetros reales de movimiento y disparo', () => {
    expect(tearsToCooldownMs(5.55)).toBeCloseTo(1000 / 5.55, 4);
    expect(tearsToCooldownMs(10)).toBe(100);
    expect(tearsToCooldownMs(Number.NaN)).toBeCloseTo(1000 / BASE_STATS.tears, 4);
    expect(shotSpeedToProjectileSpeed(12)).toBe(12);
    expect(shotSpeedToProjectileSpeed(0)).toBeCloseTo(0.1, 6);
    expect(rangeToProjectileLife(10.8, 9)).toBeCloseTo(1.2, 6);
    expect(rangeToProjectileLife(12, 12)).toBeCloseTo(1, 6);
    expect(damageToProjectileDamage(3.5)).toBe(3.5);
    expect(damageToProjectileDamage(Number.NaN)).toBe(1);
    expect(speedToMoveSpeedPx(1)).toBe(120);
    expect(speedToMoveSpeedPx(1.5)).toBe(180);
  });

  it('las stats del run alimentan igual al HUD y a los pips de la pausa', () => {
    const run = createRunState({ character: 'test', luck: 4 });
    expect(run.stats.tears).toBe(5.55);
    expect(formatStatsLines(run.stats)[0]).toContain('CADENCIA 5.55');
    expect(statPips('luck', run.stats)).toBe(6);
    expect(run.luck).toBe(4);
    run.luck = 7;
    expect(run.stats.luck).toBe(7);
    expect(statPips('luck', run.stats)).toBe(7);
  });

  it('traduce las stats a los pips de 0 a 7 del menú de pausa', () => {
    const base = getPlayerStats(0);
    expect(statPips('speed', base)).toBe(2);
    expect(statPips('tears', base)).toBe(5);
    expect(statPips('damage', base)).toBe(0);
    expect(statPips('range', base)).toBe(5);
    expect(statPips('shotSpeed', base)).toBe(2);
    expect(statPips('luck', base)).toBe(2);
    expect(statPips('luck', getPlayerStats(3))).toBe(5);
    expect(statPips('luck', getPlayerStats(5))).toBe(7);
    expect(statPips('speed', { ...base, speed: 2 })).toBe(7);
  });
});
