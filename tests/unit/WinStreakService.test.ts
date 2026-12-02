import { describe, expect, it } from 'vitest';
import { WinStreakService } from '../../src/game/services/WinStreakService';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

describe('WinStreakService', () => {
  it('acumula victorias y se reinicia al morir', () => {
    const service = new WinStreakService(memoryStorage());
    expect(service.get()).toBe(0);
    expect(service.recordWin()).toBe(1);
    expect(service.recordWin()).toBe(2);
    service.reset();
    expect(service.get()).toBe(0);
  });

  it('sanea datos corruptos', () => {
    const storage = memoryStorage();
    storage.setItem('pokeisaac.winStreak', 'no-numero');
    expect(new WinStreakService(storage).get()).toBe(0);
  });
});
