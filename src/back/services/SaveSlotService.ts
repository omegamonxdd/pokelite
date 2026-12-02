import { SaveService, type SaveSnapshot, type StorageLike } from '@back/services/SaveService';

export type SlotIndex = 1 | 2 | 3;

export interface SaveSlot {
  index: SlotIndex;
  key: string;
  exists: boolean;
  snapshot: SaveSnapshot | null;
}

export const SLOT_KEYS = [
  'pokeisaac.slot.1',
  'pokeisaac.slot.2',
  'pokeisaac.slot.3',
] as const;

/** Tres ranuras independientes, construidas sobre SaveService. */
export class SaveSlotService {
  private readonly services: SaveService[];

  constructor(storage?: StorageLike) {
    this.services = SLOT_KEYS.map((key) => new SaveService(storage, key));
  }

  getSlots(): SaveSlot[] {
    return SLOT_KEYS.map((key, index) => {
      const snapshot = this.services[index]?.read() ?? null;
      return {
        index: (index + 1) as SlotIndex,
        key,
        exists: snapshot !== null,
        snapshot,
      };
    });
  }

  read(index: number): SaveSnapshot | null {
    return this.serviceAt(index)?.read() ?? null;
  }

  write(index: number, snapshot: Omit<SaveSnapshot, 'version'>): boolean {
    return this.serviceAt(index)?.write(snapshot) ?? false;
  }

  clear(index: number): void {
    this.serviceAt(index)?.clear();
  }

  private serviceAt(index: number): SaveService | undefined {
    return this.services[index - 1];
  }
}
