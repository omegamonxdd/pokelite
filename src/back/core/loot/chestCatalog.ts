import chestData from '@content/chests/chests.json';
import { ITEM_POOLS, type ItemPool } from '@back/core/items/itemCatalog';
import { pickPoolItem, type ItemRunState } from '@back/core/items/pickItem';
import { SeededRng } from '@back/core/rng/SeededRng';

/** Botín que puede salir al abrir un cofre. Los cofres no se anidan. */
export const CHEST_DROP_TYPES = [
  'card',
  'coin',
  'heart',
  'soulHeart',
  'key',
  'bomb',
] as const;

export type ChestDropType = (typeof CHEST_DROP_TYPES)[number];

export interface ChestPickupOutcome {
  kind: 'pickups';
  weight: number;
  types: readonly ChestDropType[];
  min: number;
  max: number;
}

export interface ChestItemOutcome {
  kind: 'item';
  weight: number;
  pool: ItemPool;
  fallbackPool?: ItemPool;
}

export type ChestOutcome = ChestPickupOutcome | ChestItemOutcome;

/** Definición de un tipo de cofre; el reparto de resultados vive en el JSON. */
export interface ChestDefinition {
  id: string;
  name: string;
  weight: number;
  primaryColor: number;
  accentColor: number;
  outcomes: readonly ChestOutcome[];
}

export interface ChestOpenOptions {
  unlockedIds?: Iterable<string>;
  eventCounts?: Readonly<Record<string, number>>;
}

export interface ChestOpenResult {
  drops: ChestDropType[];
  /** Objeto que queda sobre el cofre abierto, pendiente de recoger. */
  itemId?: string;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function nonEmptyText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function positiveNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function integer(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(1, Math.min(8, Math.floor(value)))
    : fallback;
}

function parseColor(value: unknown, fallback: number): number {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) {
    return fallback;
  }
  return Number.parseInt(value.slice(1), 16);
}

function parseDropType(value: unknown): ChestDropType | null {
  return CHEST_DROP_TYPES.find((type) => type === value) ?? null;
}

function parseOutcome(value: unknown): ChestOutcome | null {
  const raw = record(value);
  const weight = raw ? positiveNumber(raw.weight) : null;
  if (!raw || weight === null) {
    return null;
  }

  if (raw.kind === 'item') {
    const pool = ITEM_POOLS.find((candidate) => candidate === raw.pool);
    if (!pool) {
      return null;
    }
    const fallbackPool = ITEM_POOLS.find((candidate) => candidate === raw.fallbackPool);
    return {
      kind: 'item',
      weight,
      pool,
      ...(fallbackPool ? { fallbackPool } : {}),
    };
  }

  if (raw.kind !== 'pickups' || !Array.isArray(raw.types) || raw.types.length === 0) {
    return null;
  }
  const types: ChestDropType[] = [];
  for (const entry of raw.types) {
    const type = parseDropType(entry);
    if (!type || types.includes(type)) {
      return null;
    }
    types.push(type);
  }
  const min = integer(raw.min, 1);
  const max = Math.max(min, integer(raw.max, min));
  return { kind: 'pickups', weight, types, min, max };
}

/** Parser defensivo: un JSON corrupto nunca rompe la partida. */
export function parseChestDefinition(value: unknown): ChestDefinition | null {
  const raw = record(value);
  const id = raw ? nonEmptyText(raw.id) : null;
  const name = raw ? nonEmptyText(raw.name) : null;
  const weight = raw ? (raw.weight === undefined ? 1 : positiveNumber(raw.weight)) : null;
  if (!raw || !id || !name || weight === null || !Array.isArray(raw.outcomes)) {
    return null;
  }

  const outcomes: ChestOutcome[] = [];
  for (const entry of raw.outcomes) {
    const outcome = parseOutcome(entry);
    if (!outcome) {
      return null;
    }
    outcomes.push(outcome);
  }
  if (outcomes.length === 0) {
    return null;
  }

  return {
    id,
    name,
    weight,
    primaryColor: parseColor(raw.primaryColor, 0x8b5a2b),
    accentColor: parseColor(raw.accentColor, 0xffd75e),
    outcomes,
  };
}

export const CHEST_CATALOG: readonly ChestDefinition[] = Object.freeze(
  (chestData as unknown[])
    .map(parseChestDefinition)
    .filter((chest): chest is ChestDefinition => chest !== null),
);

const CHESTS = new Map(CHEST_CATALOG.map((chest) => [chest.id, chest]));

export function getChest(chestId: string | undefined): ChestDefinition | null {
  return chestId ? (CHESTS.get(chestId) ?? null) : null;
}

/** Elección ponderada del tipo de cofre; hoy solo existe el Gimmighoul dorado. */
export function pickChest(rng: SeededRng): ChestDefinition | null {
  if (CHEST_CATALOG.length === 0) {
    return null;
  }
  const total = CHEST_CATALOG.reduce((sum, chest) => sum + chest.weight, 0);
  let roll = rng.next() * total;
  for (const chest of CHEST_CATALOG) {
    roll -= chest.weight;
    if (roll < 0) {
      return chest;
    }
  }
  return CHEST_CATALOG[CHEST_CATALOG.length - 1]!;
}

function hashText(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** RNG estable por cofre: misma run, misma sala y mismo id dan el mismo botín. */
export function chestRng(seed: number, roomKey: string, chestId: string): SeededRng {
  return new SeededRng(hashText(`${seed}:${roomKey}:chest:${chestId}`));
}

/**
 * Abre un cofre: devuelve los pickups que caen al suelo o el objeto que queda
 * sobre el cofre. No aplica nada directamente al jugador.
 */
export function openChest(
  definition: ChestDefinition,
  run: ItemRunState,
  rng: SeededRng,
  options: ChestOpenOptions = {},
): ChestOpenResult {
  const total = definition.outcomes.reduce((sum, outcome) => sum + outcome.weight, 0);
  let roll = rng.next() * total;
  let outcome = definition.outcomes[definition.outcomes.length - 1]!;
  for (const candidate of definition.outcomes) {
    roll -= candidate.weight;
    if (roll < 0) {
      outcome = candidate;
      break;
    }
  }

  if (outcome.kind === 'pickups') {
    const count = rng.int(outcome.min, outcome.max);
    const drops: ChestDropType[] = [];
    for (let index = 0; index < count; index += 1) {
      drops.push(rng.pick(outcome.types));
    }
    return { drops };
  }

  const item =
    pickPoolItem(
      outcome.pool,
      run,
      rng,
      undefined,
      options.unlockedIds,
      options.eventCounts,
    ) ??
    (outcome.fallbackPool
      ? pickPoolItem(
          outcome.fallbackPool,
          run,
          rng,
          undefined,
          options.unlockedIds,
          options.eventCounts,
        )
      : null);

  // Si la run ya agotó todos los objetos elegibles, el cofre nunca queda vacío.
  return item ? { drops: [], itemId: item.id } : { drops: ['coin'] };
}
