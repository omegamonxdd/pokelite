import { describe, expect, it } from 'vitest';
import type { StorageLike } from '../../src/game/services/SaveService';
import {
  FINAL_BOSS_MARKS,
  countMarks,
  formatMarks,
  formatMarksDetail,
  markForBoss,
} from '../../src/core/progress/RunMarks';
import { UnlockProgressService } from '../../src/game/services/UnlockProgressService';

function memoryStorage(): StorageLike {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

describe('RunMarks (jefes finales futuros)', () => {
  it('reserva tres marcas y las busca por jefe', () => {
    expect(FINAL_BOSS_MARKS).toHaveLength(3);
    expect(markForBoss('pradera-guardian')?.id).toBe('mark.pradera');
    expect(markForBoss('desconocido')).toBeNull();
  });

  it('cuenta solo marcas válidas y sin repetir', () => {
    expect(countMarks([])).toBe(0);
    expect(countMarks(['mark.pradera', 'mark.pradera', 'falso'])).toBe(1);
    expect(formatMarks(['mark.pradera'])).toBe('MARCAS 1/3');
    expect(formatMarksDetail([])).toBe('MARCAS 0/3 · 3 PENDIENTE(S)');
  });

  it('derrotar un jefe final desbloquea su marca una sola vez', () => {
    const storage = memoryStorage();
    const service = new UnlockProgressService(storage);
    expect(service.getUnlockedMarks()).toEqual([]);
    expect(service.unlockMarkForBoss('pradera-guardian')).toBe(true);
    expect(service.unlockMarkForBoss('pradera-guardian')).toBe(false);
    expect(service.getUnlockedMarks()).toEqual(['mark.pradera']);
    expect(formatMarks(service.getUnlockedMarks())).toBe('MARCAS 1/3');
    expect(service.unlockMarkForBoss('inexistente')).toBe(false);
  });
});
