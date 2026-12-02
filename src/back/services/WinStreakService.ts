import { defaultStorage, type StorageLike } from '@back/services/SaveService';

const STREAK_KEY = 'pokeisaac.winStreak';

/** Racha de victorias consecutivas de la cuenta, persistida de forma defensiva. */
export class WinStreakService {
  constructor(private readonly storage: StorageLike | undefined = defaultStorage()) {}

  get(): number {
    try {
      const raw = this.storage?.getItem(STREAK_KEY);
      const value = raw === null || raw === undefined ? 0 : Number(raw);
      return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
    } catch {
      return 0;
    }
  }

  recordWin(): number {
    const next = this.get() + 1;
    this.write(next);
    return next;
  }

  reset(): void {
    this.write(0);
  }

  private write(value: number): void {
    try {
      this.storage?.setItem(STREAK_KEY, String(value));
    } catch {
      // Almacenamiento no disponible: la racha simplemente no persiste.
    }
  }
}
