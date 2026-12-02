import { describe, expect, it } from 'vitest';
import {
  bossExclusionsForFloor,
  bossPairKey,
  bossPoolForFloor,
  pickBoss,
  sanitizeBossPools,
} from '../../src/core/boss/bossCatalog';
import { SeededRng } from '../../src/core/rng/SeededRng';

describe('bossCatalog', () => {
  it('carga la pool 1-2 y la comparte entre ambos pisos', () => {
    const pool = [
      { id: 'wishiwashi', weight: 1 },
      { id: 'pidgeot', weight: 1 },
    ];
    expect(bossPoolForFloor(1)).toEqual(pool);
    expect(bossPoolForFloor(2)).toEqual(pool);
    expect(bossPoolForFloor(3)).toEqual([]);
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
    expect(bossExclusionsForFloor([], 1)).toEqual([]);
    expect(bossExclusionsForFloor(['wishiwashi'], 2)).toEqual(['wishiwashi']);
    expect(bossExclusionsForFloor(['wishiwashi', 'pidgeot'], 3)).toEqual([]);
    expect(bossExclusionsForFloor(['wishiwashi', 'pidgeot', 'pidgeot'], 4)).toEqual(['pidgeot']);
  });
});
