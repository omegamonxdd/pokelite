import { SAVE_KEY, SAVE_VERSION } from '@back/config/constants';
import type { DungeonDifficulty } from '@back/core/dungeon/types';
import { isSerializedRunState, type SerializedRunState } from '@back/core/save/RunSave';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SaveSnapshot {
  version: number;
  seed?: number;
  floor?: number;
  difficulty?: DungeonDifficulty;
  character?: string;
  updatedAt?: number;
  /** Estado completo de la run; sin él CONTINUAR queda deshabilitado. */
  runState?: SerializedRunState;
}

export type SaveInput = Omit<SaveSnapshot, 'version'>;

export function defaultStorage(): StorageLike | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

function isSaveSnapshot(value: unknown): value is SaveSnapshot {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as { version?: unknown; runState?: unknown };
  return (
    candidate.version === SAVE_VERSION &&
    (candidate.runState === undefined || isSerializedRunState(candidate.runState))
  );
}

/** Solo una run guardada de verdad habilita CONTINUAR. */
export function hasResumableRun(snapshot: SaveSnapshot | null): boolean {
  return snapshot !== null && isSerializedRunState(snapshot.runState);
}

/** Acceso defensivo al guardado. Nunca lanza, ni en modo privado ni con JSON corrupto. */
export class SaveService {
  constructor(
    private readonly storage: StorageLike | undefined = defaultStorage(),
    private readonly key: string = SAVE_KEY,
  ) {}

  hasSave(): boolean {
    return this.read() !== null;
  }

  read(): SaveSnapshot | null {
    const raw = this.safeGet();
    if (!raw) {
      return null;
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      return isSaveSnapshot(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  write(snapshot: SaveInput): boolean {
    if (!this.storage) {
      return false;
    }

    try {
      this.storage.setItem(this.key, JSON.stringify({ ...snapshot, version: SAVE_VERSION }));
      return true;
    } catch {
      return false;
    }
  }

  clear(): void {
    try {
      this.storage?.removeItem(this.key);
    } catch {
      // almacenamiento no disponible: no hacemos nada
    }
  }

  private safeGet(): string | null {
    try {
      return this.storage?.getItem(this.key) ?? null;
    } catch {
      return null;
    }
  }
}
