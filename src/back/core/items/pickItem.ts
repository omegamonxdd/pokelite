import {
  isItemUnlocked,
  ITEM_CATALOG,
  type ItemCategory,
  type ItemDefinition,
  type ItemPool,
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
function itemSeed(seed: number, floor: number, roomId: number): number {
  return (
    seed ^ Math.imul(roomId + 1, 0x85ebca6b) ^ Math.imul(floor, 0xc2b2ae35)
  ) >>> 0;
}

export function itemRng(seed: number, floor: number, roomId: number): ItemRng {
  return new SeededRng(itemSeed(seed, floor, roomId));
}

function hashText(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * RNG derivado de la sala y de la entidad concreta. Se usa para que dos
 * pedestales colocados en la misma sala no reciban siempre el mismo objeto.
 */
export function itemRngForEntity(
  seed: number,
  floor: number,
  roomId: number,
  entityId: string,
): ItemRng {
  return new SeededRng((itemSeed(seed, floor, roomId) ^ hashText(entityId)) >>> 0);
}

/** Estado mínimo de la run para saber qué objetos ya aparecieron. */
export interface ItemRunState {
  /** Objetos ya aplicados al jugador. */
  items: readonly string[];
  /** Objetos generados en un pedestal, aunque aún no se hayan recogido. */
  pedestals?: ReadonlyMap<string, string>;
  /** Objetos recogidos por sala; cubre guardados antiguos sin `items`. */
  itemTaken?: ReadonlyMap<string, string>;
}

/**
 * Un objeto aparece una sola vez por run. Cuenta como aparecido si ya está en el
 * inventario, si sigue en un pedestal o si se recogió y quedó registrado.
 */
export function appearedItemIds(run: ItemRunState): Set<string> {
  const ids = new Set(run.items);
  for (const itemId of run.pedestals?.values() ?? []) {
    ids.add(itemId);
  }
  for (const itemId of run.itemTaken?.values() ?? []) {
    ids.add(itemId);
  }
  return ids;
}

/**
 * Elige del catálogo filtrando por pool, calidad opcional, desbloqueos y
 * objetos ya aparecidos. Devuelve `null` si no hay candidatos.
 */
export function pickItem(
  pool: ItemPool,
  rng: ItemRng,
  quality?: ItemCategory,
  unlockedIds: Iterable<string> = [],
  eventCounts: Readonly<Record<string, number>> = {},
  excludedIds: ReadonlySet<string> = new Set(),
): ItemDefinition | null {
  const candidates = ITEM_CATALOG.filter(
    (item) =>
      item.pools.includes(pool) &&
      (quality === undefined || item.category === quality) &&
      isItemUnlocked(item, unlockedIds, eventCounts) &&
      !excludedIds.has(item.id),
  );
  return candidates.length > 0 ? rng.pick(candidates) : null;
}

/**
 * Igual que `pickItem` pero deriva el filtro de la run completa. Es la vía que
 * usan los pedestales para no repetir un objeto que ya apareció.
 */
export function pickPoolItem(
  pool: ItemPool,
  run: ItemRunState,
  rng: ItemRng,
  quality?: ItemCategory,
  unlockedIds: Iterable<string> = [],
  eventCounts: Readonly<Record<string, number>> = {},
): ItemDefinition | null {
  return pickItem(
    pool,
    rng,
    quality,
    unlockedIds,
    eventCounts,
    appearedItemIds(run),
  );
}

/** Objeto del pedestal de jefe, sin repetir los que ya aparecieron en la run. */
export function pickBossItem(
  run: ItemRunState,
  seed: number,
  floor: number,
  roomId: number,
  unlockedIds: Iterable<string> = [],
  eventCounts: Readonly<Record<string, number>> = {},
): ItemDefinition | null {
  return pickPoolItem(
    'boss',
    run,
    itemRng(seed, floor, roomId),
    undefined,
    unlockedIds,
    eventCounts,
  );
}

/** Estado de pedestals y objetos ya recogidos, tal como se guarda en la run. */
export interface BossPedestalRun extends ItemRunState {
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
