import { FINAL_BOSS_MARKS, markForBoss } from '@back/core/progress/RunMarks';
import { UNLOCKS_CACHE_KEY } from '@back/config/constants';
import { defaultStorage, type StorageLike } from '@back/services/SaveService';

export type UnlockType = 'logro' | 'objeto' | 'desbloqueo';

/** Objetos pasivos base: siempre disponibles en partida, fuera del progreso de la cuenta. */
export const BASE_UNLOCK_IDS: readonly string[] = [
  'item.1',
  'item.2',
  'item.3',
  'item.4',
  'item.5',
  'item.6',
];

const BASE_UNLOCK_SET: ReadonlySet<string> = new Set(BASE_UNLOCK_IDS);

export interface UnlockEntry {
  id: string;
  type: UnlockType;
  label: string;
}

/** Catálogo base. Fase 6 ampliará la lista con el contenido real del juego. */
export const UNLOCK_CATALOG: readonly UnlockEntry[] = [
  { id: 'achievement.first_run', type: 'logro', label: 'Primera run' },
  { id: 'achievement.first_floor', type: 'logro', label: 'Primer piso' },
  { id: 'achievement.first_boss', type: 'logro', label: 'Primer jefe' },
  { id: 'achievement.first_death', type: 'logro', label: 'Primera muerte' },
  // Los objetos base no se incluyen: están siempre disponibles y no cuentan
  // como desbloqueos ni como logros.
  { id: 'item.lucky_egg', type: 'objeto', label: 'Huevo de la suerte' },
  { id: 'item.thunder_stone', type: 'objeto', label: 'Piedra trueno' },
  { id: 'item.mystery_gift', type: 'objeto', label: 'Regalo misterioso' },
  { id: 'item.master_ball', type: 'objeto', label: 'Master Ball' },
  { id: 'character.test', type: 'desbloqueo', label: 'Personaje de prueba' },
  { id: 'character.shadow', type: 'desbloqueo', label: 'Personaje sombra' },
  // Los jefes finales aún no están en el juego, pero su marca ya reserva progreso.
  ...FINAL_BOSS_MARKS.map((mark) => ({
    id: mark.id,
    type: 'desbloqueo' as const,
    label: `Marca: ${mark.label}`,
  })),
];

/** Progreso de desbloqueos de la cuenta (logros + objetos + personajes). */
export class UnlockProgressService {
  constructor(
    private readonly storage: StorageLike | undefined = defaultStorage(),
    private readonly catalog: readonly UnlockEntry[] = UNLOCK_CATALOG,
  ) {}

  /** Entradas que cuentan: cualquier objeto base del catálogo queda excluido. */
  private get progressCatalog(): readonly UnlockEntry[] {
    return this.catalog.filter((entry) => !BASE_UNLOCK_SET.has(entry.id));
  }

  get total(): number {
    return this.progressCatalog.length;
  }

  /** IDs válidos conocidos por el catálogo; ignora base, datos corruptos o desactualizados. */
  getUnlockedIds(): string[] {
    const raw = this.storage?.getItem(UNLOCKS_CACHE_KEY);
    if (!raw) {
      return [];
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      const known = new Set(this.progressCatalog.map((entry) => entry.id));
      const unlocked = parsed.filter(
        (id): id is string =>
          typeof id === 'string' && known.has(id) && !BASE_UNLOCK_SET.has(id),
      );
      return [...new Set(unlocked)];
    } catch {
      return [];
    }
  }

  /** Porcentaje redondeado de la cuenta, de 0 a 100. */
  getPercentage(): number {
    if (this.total === 0) {
      return 0;
    }
    return Math.round((this.getUnlockedIds().length / this.total) * 100);
  }

  /** Marcas de jefes finales ya obtenidas, en el orden del catálogo. */
  getUnlockedMarks(): string[] {
    const known = new Set(FINAL_BOSS_MARKS.map((mark) => mark.id));
    return this.getUnlockedIds().filter((id) => known.has(id));
  }

  /** Derrota futura de un jefe final: entrega su marca y su desbloqueo. */
  unlockMarkForBoss(bossId: string): boolean {
    const mark = markForBoss(bossId);
    return mark !== null && this.unlock(mark.id);
  }

  /** Registra un desbloqueo. Devuelve false si ya estaba, es base o no existe en el catálogo. */
  unlock(id: string): boolean {
    const known = this.progressCatalog.some((entry) => entry.id === id);
    if (!known || !this.storage || BASE_UNLOCK_SET.has(id)) {
      return false;
    }

    const current = this.getUnlockedIds();
    if (current.includes(id)) {
      return false;
    }

    try {
      this.storage.setItem(UNLOCKS_CACHE_KEY, JSON.stringify([...current, id]));
      return true;
    } catch {
      return false;
    }
  }

  clear(): void {
    try {
      this.storage?.removeItem(UNLOCKS_CACHE_KEY);
    } catch {
      // Almacenamiento no disponible: nada que limpiar.
    }
  }
}
