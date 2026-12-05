import { describe, expect, it } from 'vitest';
import {
  bossExclusionsForFloor,
  bossPairKey,
  bossPoolForFloor,
  pickBoss,
  pickBossForFloor,
  recordBossForFloor,
  sanitizeBossPools,
} from '@back/core/boss/bossCatalog';
import { SeededRng } from '@back/core/rng/SeededRng';

describe('bossCatalog', () => {
  it('comparte la pool entre los pisos de cada pareja', () => {
    const pool = [
      { id: 'wishiwashi', weight: 1 },
      { id: 'pidgeot', weight: 1 },
    ];
    expect(bossPoolForFloor(1)).toEqual(pool);
    expect(bossPoolForFloor(2)).toEqual(pool);
    expect(bossPoolForFloor(3)).toEqual(pool);
    expect(bossPoolForFloor(4)).toEqual(pool);
    expect(bossPoolForFloor(5)).toEqual(pool);
    expect(bossPoolForFloor(6)).toEqual(pool);
    expect(bossPoolForFloor(7)).toEqual([]);
  });

  it('sanea ids, pesos y entradas corruptas', () => {
    const pools = sanitizeBossPools({
      '1-2': [
        { id: 'a', weight: 1 },
        { id: 'a', weight: 5 },
        { id: '', weight: 1 },
        { id: 'b', weight: 0 },
        { id: 'c', weight: Number.NaN },
        null,
        { id: 'd', weight: 2 },
      ],
      rota: 'no-es-array',
    });
    expect(pools['1-2']).toEqual([
      { id: 'a', weight: 1 },
      { id: 'd', weight: 2 },
    ]);
    expect(pools.rota).toBeUndefined();
    expect(sanitizeBossPools(null)).toEqual({});
  });

  it('selecciona de forma determinista y respeta exclusiones', () => {
    const pool = bossPoolForFloor(1);
    expect(pickBoss(pool, new SeededRng(77))).toBe(pickBoss(pool, new SeededRng(77)));
    expect(pickBoss(pool, new SeededRng(77), ['wishiwashi'])).toBe('pidgeot');
    expect(pickBoss(pool, new SeededRng(77), ['pidgeot'])).toBe('wishiwashi');
    expect(() => pickBoss(pool, new SeededRng(77), ['wishiwashi', 'pidgeot'])).toThrow(
      /No hay jefes/,
    );
  });

  it('excluye solo pisos anteriores de la misma pareja', () => {
    expect(bossPairKey(1)).toBe('1-2');
    expect(bossPairKey(2)).toBe('1-2');
    expect(bossPairKey(3)).toBe('3-4');
    expect(bossPairKey(4)).toBe('3-4');
    expect(bossPairKey(5)).toBe('5-6');
    expect(bossPairKey(6)).toBe('5-6');
    expect(bossExclusionsForFloor([], 1)).toEqual([]);
    expect(bossExclusionsForFloor(['wishiwashi'], 2)).toEqual(['wishiwashi']);
    expect(bossExclusionsForFloor(['wishiwashi', 'pidgeot'], 3)).toEqual([]);
    expect(bossExclusionsForFloor(['wishiwashi', 'pidgeot', 'pidgeot'], 4)).toEqual(['pidgeot']);
  });

  it('elige uno de los dos jefes actuales en los seis pisos', () => {
    const current = ['wishiwashi', 'pidgeot'];
    for (let floor = 1; floor <= 6; floor += 1) {
      const first = pickBossForFloor(floor, new SeededRng(100 + floor));
      expect(current).toContain(first);
      // La pool de cada pareja tiene dos jefes: el segundo piso de la pareja
      // no repite el del primero.
      if (floor % 2 === 0) {
        const second = pickBossForFloor(floor, new SeededRng(200 + floor), [first]);
        expect(current).toContain(second);
        expect(second).not.toBe(first);
      }
    }
  });

  it('registra el jefe en el índice de su piso aunque se salten pisos', () => {
    const used: string[] = ['pidgeot'];
    recordBossForFloor(used, 6, 'wishiwashi');
    expect(used).toHaveLength(6);
    expect(used[0]).toBe('pidgeot');
    expect(used[5]).toBe('wishiwashi');
    expect(used.slice(1, 5).every((id) => id === '')).toBe(true);
  });
});
