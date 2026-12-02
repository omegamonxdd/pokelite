import { describe, expect, it } from 'vitest';
import { allItems, isItemUnlocked } from '../../src/core/items/itemCatalog';
import type { StorageLike } from '../../src/game/services/SaveService';
import {
  BASE_UNLOCK_IDS,
  UnlockProgressService,
  type UnlockEntry,
} from '../../src/game/services/UnlockProgressService';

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

const catalog: readonly UnlockEntry[] = [
  { id: 'a', type: 'logro', label: 'A' },
  { id: 'b', type: 'objeto', label: 'B' },
  { id: 'c', type: 'desbloqueo', label: 'C' },
  { id: 'd', type: 'logro', label: 'D' },
];

describe('UnlockProgressService', () => {
  it('empieza al 0% sin almacenamiento ni datos', () => {
    expect(new UnlockProgressService(undefined, catalog).getPercentage()).toBe(0);
    expect(new UnlockProgressService(memoryStorage(), catalog).getPercentage()).toBe(0);
  });

  it('calcula el porcentaje según los desbloqueos de la cuenta', () => {
    const service = new UnlockProgressService(memoryStorage(), catalog);

    expect(service.unlock('a')).toBe(true);
    expect(service.getPercentage()).toBe(25);

    expect(service.unlock('b')).toBe(true);
    expect(service.getPercentage()).toBe(50);

    expect(service.unlock('a')).toBe(false);
    expect(service.getPercentage()).toBe(50);
  });

  it('ignora IDs desconocidos y datos corruptos', () => {
    const storage = memoryStorage();
    storage.setItem('pokeisaac.unlocks', '{"roto":true}');
    expect(new UnlockProgressService(storage, catalog).getPercentage()).toBe(0);

    storage.setItem('pokeisaac.unlocks', JSON.stringify(['a', 'inexistente']));
    const service = new UnlockProgressService(storage, catalog);
    expect(service.getUnlockedIds()).toEqual(['a']);
    expect(service.getPercentage()).toBe(25);
    expect(service.unlock('inexistente')).toBe(false);
  });

  it('los objetos base están disponibles pero no cuentan para el progreso', () => {
    const service = new UnlockProgressService(memoryStorage());
    const unlocked = service.getUnlockedIds();

    for (const id of BASE_UNLOCK_IDS) {
      expect(unlocked).not.toContain(id);
      expect(service.unlock(id)).toBe(false);
    }
    for (const item of allItems()) {
      expect(isItemUnlocked(item, unlocked)).toBe(true);
    }
  });

  it('el catálogo real empieza al 0% y solo cuenta lo desbloqueado de verdad', () => {
    const service = new UnlockProgressService(memoryStorage());

    expect(service.total).toBe(13);
    expect(service.getPercentage()).toBe(0);

    expect(service.unlock('achievement.first_run')).toBe(true);
    expect(service.getPercentage()).toBe(8);
  });

  it('ignora los objetos base aunque aparezcan en el catálogo y en storage', () => {
    const storage = memoryStorage();
    storage.setItem('pokeisaac.unlocks', JSON.stringify([...BASE_UNLOCK_IDS, 'a']));
    const withBaseEntries: readonly UnlockEntry[] = [
      ...BASE_UNLOCK_IDS.map((id) => ({ id, type: 'objeto' as const, label: id })),
      ...catalog,
    ];
    const service = new UnlockProgressService(storage, withBaseEntries);

    expect(service.total).toBe(4);
    expect(service.getUnlockedIds()).toEqual(['a']);
    expect(service.getPercentage()).toBe(25);
  });

  it('permite limpiar el progreso', () => {
    const service = new UnlockProgressService(memoryStorage(), catalog);
    service.unlock('a');
    service.clear();
    expect(service.getPercentage()).toBe(0);
  });
});
