import { describe, expect, it } from 'vitest';
import { SaveSlotService } from '../../src/game/services/SaveSlotService';
import type { StorageLike } from '../../src/game/services/SaveService';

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

describe('SaveSlotService', () => {
  it('expone tres ranuras vacías por defecto', () => {
    const service = new SaveSlotService(memoryStorage());
    const slots = service.getSlots();

    expect(slots).toHaveLength(3);
    expect(slots.map((slot) => slot.index)).toEqual([1, 2, 3]);
    expect(slots.every((slot) => !slot.exists)).toBe(true);
  });

  it('escribe y lee una ranura concreta sin afectar a las demás', () => {
    const service = new SaveSlotService(memoryStorage());

    expect(service.write(2, { seed: 777, floor: 4 })).toBe(true);

    const slots = service.getSlots();
    expect(slots[0]?.exists).toBe(false);
    expect(slots[1]?.exists).toBe(true);
    expect(slots[1]?.snapshot?.seed).toBe(777);
    expect(slots[2]?.exists).toBe(false);
  });

  it('permite borrar una ranura', () => {
    const service = new SaveSlotService(memoryStorage());
    service.write(1, { seed: 1 });
    service.clear(1);
    expect(service.read(1)).toBeNull();
  });
});
