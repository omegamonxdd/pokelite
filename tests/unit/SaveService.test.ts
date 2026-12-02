import { describe, expect, it } from 'vitest';
import { createRunState } from '../../src/core/combat/RoomCombat';
import { serializeRunState } from '../../src/core/save/RunSave';
import {
  hasResumableRun,
  SaveService,
  type StorageLike,
} from '../../src/game/services/SaveService';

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

describe('SaveService', () => {
  it('devuelve false sin almacenamiento', () => {
    expect(new SaveService(undefined).hasSave()).toBe(false);
  });

  it('devuelve false con JSON corrupto', () => {
    const storage = memoryStorage();
    storage.setItem('pokeisaac.save', '{ roto');
    expect(new SaveService(storage).hasSave()).toBe(false);
  });

  it('devuelve false con una versión de guardado desconocida', () => {
    const storage = memoryStorage();
    storage.setItem('pokeisaac.save', JSON.stringify({ version: 99 }));
    expect(new SaveService(storage).hasSave()).toBe(false);
  });

  it('reconoce y limpia un guardado válido', () => {
    const storage = memoryStorage();
    const service = new SaveService(storage);

    expect(service.write({ seed: 1234, floor: 3 })).toBe(true);
    expect(service.hasSave()).toBe(true);
    expect(service.read()?.seed).toBe(1234);

    service.clear();
    expect(service.hasSave()).toBe(false);
  });

  it('CONTINUAR solo se habilita con un estado de run guardado', () => {
    const storage = memoryStorage();
    const service = new SaveService(storage);
    service.write({ seed: 1, floor: 1 });
    expect(hasResumableRun(service.read())).toBe(false);

    const run = createRunState();
    service.write({
      seed: 5,
      floor: 1,
      runState: serializeRunState(run, {
        seed: 5,
        character: 'test',
        floor: 1,
        currentRoom: 0,
        visitedRooms: new Set([0]),
      }),
    });
    expect(hasResumableRun(service.read())).toBe(true);
  });

  it('persiste la dificultad elegida en la pantalla de personaje', () => {
    const storage = memoryStorage();
    const service = new SaveService(storage);

    expect(service.write({ seed: 99, floor: 1, difficulty: 'hard' })).toBe(true);
    expect(service.read()?.difficulty).toBe('hard');

    expect(service.write({ seed: 99, floor: 1, difficulty: 'normal' })).toBe(true);
    expect(service.read()?.difficulty).toBe('normal');
  });
});
