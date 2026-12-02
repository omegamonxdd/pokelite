import {
  isItemUnlocked,
  ITEM_CATALOG,
  type ItemCategory,
  type ItemDefinition,
} from '@back/core/items/itemCatalog';
import { SeededRng } from '@back/core/rng/SeededRng';

/** Interfaz mínima para no acoplar la selección a una implementación concreta de RNG. */
export interface ItemRng {
  next(): number;
  pick<T>(items: readonly T[]): T;
}

/**
 * Misma seed + misma sala = mismo objeto. El hash deriva por sala y piso, como
 * en el generador de pisos, sin consumir la secuencia principal de la run.
 */
export function itemSeed(seed: number, floor: number, roomId: number): number {
  return (
    seed ^ Math.imul(roomId + 1, 0x85ebca6b) ^ Math.imul(floor, 0xc2b2ae35)
  ) >>> 0;
}

export function itemRng(seed: number, floor: number, roomId: number): ItemRng {
  return new SeededRng(itemSeed(seed, floor, roomId));
}

/**
 * Elige del catálogo filtrando por pool, calidad opcional y desbloqueos.
 * Devuelve `null` si no hay candidatos (por ejemplo, un pool aún vacío).
 */
export function pickItem(
  pool: string,
  rng: ItemRng,
  quality?: ItemCategory,
  unlockedIds: Iterable<string> = [],
  eventCounts: Readonly<Record<string, number>> = {},
): ItemDefinition | null {
  const candidates = ITEM_CATALOG.filter(
    (item) =>
      item.pools.includes(pool) &&
      (quality === undefined || item.category === quality) &&
      isItemUnlocked(item, unlockedIds, eventCounts),
  );
  return candidates.length > 0 ? rng.pick(candidates) : null;
}

/** Objeto del pedestal de jefe, sin repetir los que ya están en el inventario. */
export function pickBossItem(
  run: { items: readonly string[] },
  seed: number,
  floor: number,
  roomId: number,
  unlockedIds: Iterable<string> = [],
  eventCounts: Readonly<Record<string, number>> = {},
): ItemDefinition | null {
  const owned = new Set(run.items);
  const candidates = ITEM_CATALOG.filter(
    (item) =>
      item.pools.includes('boss') &&
      !owned.has(item.id) &&
      isItemUnlocked(item, unlockedIds, eventCounts),
  );
  return candidates.length > 0 ? itemRng(seed, floor, roomId).pick(candidates) : null;
}

/** Estado de pedestals y objetos ya recogidos, tal como se guarda en la run. */
export interface BossPedestalRun {
  items: readonly string[];
  pedestals: ReadonlyMap<string, string>;
  itemTaken: ReadonlyMap<string, string>;
}

/**
 * Solo ofrece el pedestal de jefe tras despejar la sala. Si ya está generado o
 * recogido devuelve `null`, de modo que reanudar no duplica ni reelige el objeto.
 */
export function bossPedestalItem(
  run: BossPedestalRun,
  key: string,
  seed: number,
  floor: number,
  roomId: number,
  cleared: boolean,
  unlockedIds: Iterable<string> = [],
  eventCounts: Readonly<Record<string, number>> = {},
): ItemDefinition | null {
  if (!cleared || run.itemTaken.has(key) || run.pedestals.has(key)) {
    return null;
  }
  return pickBossItem(run, seed, floor, roomId, unlockedIds, eventCounts);
}
