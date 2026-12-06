/**
 * Catálogo de objetos pasivos, cargado desde JSON y validado de forma defensiva
 * igual que personajes y enemigos. Es lógica pura: sin Phaser ni almacenamiento.
 */
import itemData from '@content/items/items.json';
import { safeSpriteName } from '@back/core/sprites/spriteNames';

export type ItemCategory = 1 | 2;
export type ItemEffectType = 'healthContainer' | 'damage' | 'speed' | 'tears';

/**
 * Origen de los objetos pasivos. `chest`, `pactArceus` y `pactGiratina` quedan
 * reservadas para sistemas futuros; el resto ya tiene flujo de aparición.
 */
export const ITEM_POOLS = [
  'treasure',
  'boss',
  'secret',
  'chest',
  'shop',
  'pactArceus',
  'pactGiratina',
] as const;

export type ItemPool = (typeof ITEM_POOLS)[number];

export interface ItemEffect {
  type: ItemEffectType;
  /** Medias vidas en `healthContainer`; unidades de stat en el resto. */
  amount: number;
}

/** Los cuatro objetos base están disponibles desde el inicio. */
export interface BaseItemUnlock {
  kind: 'base';
}

/**
 * Formato preparado para objetos futuros: se desbloquea al alcanzar `count`
 * eventos `id` (por ejemplo, derrotar N veces a un jefe).
 */
export interface EventItemUnlock {
  kind: 'event';
  id: string;
  count: number;
}

export type ItemUnlock = BaseItemUnlock | EventItemUnlock;

export interface ItemDefinition {
  id: string;
  /** Slug inglés del sprite (PokeAPI); opcional y validado como nombre seguro. */
  apiId?: string;
  name: string;
  description: string;
  category: ItemCategory;
  pools: readonly ItemPool[];
  /** Primer efecto; se conserva por compatibilidad con el formato original. */
  effect: ItemEffect;
  /** Todos los efectos, aplicados en orden. Ausente en definiciones antiguas. */
  effects?: readonly ItemEffect[];
  unlock: ItemUnlock;
}

const EFFECT_TYPES: readonly ItemEffectType[] = ['healthContainer', 'damage', 'speed', 'tears'];

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function nonEmptyText(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function parseEffect(value: unknown): ItemEffect | null {
  const raw = record(value);
  const type = EFFECT_TYPES.find((candidate) => candidate === raw?.type);
  if (!raw || !type || typeof raw.amount !== 'number' || !Number.isFinite(raw.amount)) {
    return null;
  }
  // Los contenedores siguen siendo positivos; las stats admiten valores negativos.
  if (type === 'healthContainer' ? raw.amount <= 0 : raw.amount === 0) {
    return null;
  }
  return { type, amount: raw.amount };
}

function parseEffects(raw: Record<string, unknown>): ItemEffect[] | null {
  if (!Array.isArray(raw.effects)) {
    const single = parseEffect(raw.effect);
    return single ? [single] : null;
  }
  if (raw.effects.length === 0) {
    return null;
  }
  const effects: ItemEffect[] = [];
  for (const entry of raw.effects) {
    const effect = parseEffect(entry);
    if (!effect) {
      return null;
    }
    effects.push(effect);
  }
  return effects;
}

function parseUnlock(value: unknown): ItemUnlock | null {
  const raw = record(value);
  if (!raw) {
    return null;
  }
  if (raw.kind === 'base') {
    return { kind: 'base' };
  }
  const id = nonEmptyText(raw.id);
  const count =
    typeof raw.count === 'number' && Number.isFinite(raw.count)
      ? Math.max(1, Math.floor(raw.count))
      : 1;
  return raw.kind === 'event' && id ? { kind: 'event', id, count } : null;
}

/** Parser defensivo exportado para validar entradas del catálogo en tests. */
export function parseItemDefinition(value: unknown): ItemDefinition | null {
  const raw = record(value);
  if (!raw) {
    return null;
  }
  const id = nonEmptyText(raw.id);
  const apiId = safeSpriteName(raw.apiId);
  const name = nonEmptyText(raw.name);
  const description = nonEmptyText(raw.description);
  const effects = parseEffects(raw);
  const unlock = parseUnlock(raw.unlock);
  const category: ItemCategory = raw.category === 2 ? 2 : raw.category === 1 ? 1 : null as never;
  if (!id || !name || !description || !effects || !unlock || (category !== 1 && category !== 2)) {
    return null;
  }
  const pools = Array.isArray(raw.pools)
    ? raw.pools.filter((pool): pool is ItemPool =>
        ITEM_POOLS.includes(pool as ItemPool),
      )
    : [];
  if (pools.length === 0) {
    return null;
  }
  return {
    id,
    ...(apiId ? { apiId } : {}),
    name,
    description,
    category,
    pools,
    effect: effects[0]!,
    effects,
    unlock,
  };
}

/** Solo entradas válidas; un JSON corrupto nunca rompe la partida. */
export const ITEM_CATALOG: readonly ItemDefinition[] = Object.freeze(
  (itemData as unknown[])
    .map(parseItemDefinition)
    .filter((item): item is ItemDefinition => item !== null),
);

const ITEMS = new Map(ITEM_CATALOG.map((item) => [item.id, item]));

export function getItem(itemId: string): ItemDefinition | null {
  return ITEMS.get(itemId) ?? null;
}

export function allItems(): readonly ItemDefinition[] {
  return ITEM_CATALOG;
}

/**
 * ID de desbloqueo usable con `UnlockProgressService.unlock()`. Los objetos base
 * siempre están disponibles y no cuentan para el progreso; los eventales usan su propio id.
 */
export function itemUnlockId(item: ItemDefinition): string {
  return item.unlock.kind === 'event' ? item.unlock.id : `item.${item.id}`;
}

/** Comprueba el unlock genérico con ids ya desbloqueados y/o contadores de eventos. */
export function isItemUnlocked(
  item: ItemDefinition,
  unlockedIds: Iterable<string> = [],
  eventCounts: Readonly<Record<string, number>> = {},
): boolean {
  if (item.unlock.kind === 'base') {
    return true;
  }
  const unlocked = new Set(unlockedIds);
  return (
    unlocked.has(item.unlock.id) || (eventCounts[item.unlock.id] ?? 0) >= item.unlock.count
  );
}

/** Línea legible y compartida por pedestal, HUD y «MIS OBJETOS». */
export function describeItem(item: ItemDefinition): string {
  return `${item.name} · C${item.category} · ${item.description}`;
}

export function describeItemById(itemId: string): string | null {
  const item = getItem(itemId);
  return item ? describeItem(item) : null;
}
