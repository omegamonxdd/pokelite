import { canHealHealth, healHealth, type HealthState, type HeartKind } from '@back/core/health/PlayerHealth';
import { pickChest } from '@back/core/loot/chestCatalog';
import { SeededRng } from '@back/core/rng/SeededRng';

export type LootType =
  | 'nothing'
  | 'card'
  | 'coin'
  | 'heart'
  | 'soulHeart'
  | 'key'
  | 'bomb'
  | 'chest';
export type PickupType = Exclude<LootType, 'nothing'>;

export interface LootPickup {
  id: string;
  type: PickupType;
  /** Los cofres antiguos guardan un contenido directo; los nuevos usan `chestType`. */
  content?: PickupType;
  /** Tipo de cofre (`content/chests/chests.json`). */
  chestType?: string;
  /** El cofre ya se abrió y no puede volver a abrirse. */
  opened?: boolean;
  /** Objeto del cofre que sigue visible sobre él, pendiente de recoger. */
  itemId?: string;
  x: number;
  y: number;
  collected: boolean;
}

export interface RewardTarget {
  health: HealthState;
  bombs: number;
  coins: number;
  keys: number;
  cards: number;
}

export interface LootPoint {
  x: number;
  y: number;
}

export interface RoomLootState {
  key: string;
  loot: LootPickup[];
  lootRolled: boolean;
}

export interface RoomClearLootOptions {
  seed: number;
  luck: number;
  hard: boolean;
  position: LootPoint;
}

export interface LootApplication {
  type: PickupType;
  label: string;
}

/** Umbrales oficiales: el roll se compara con el extremo superior de cada banda. */
const LOOT_THRESHOLDS: readonly { max: number; type: LootType }[] = [
  { max: 0.22, type: 'nothing' },
  { max: 0.3, type: 'card' },
  { max: 0.45, type: 'coin' },
  { max: 0.6, type: 'heart' },
  { max: 0.8, type: 'key' },
  { max: 0.95, type: 'bomb' },
];

export const LOOT_LABELS: Record<PickupType, string> = {
  card: 'CARTA',
  coin: 'MONEDA',
  heart: 'CORAZON',
  soulHeart: 'CORAZON AZUL',
  key: 'LLAVE',
  bomb: 'BOMBA',
  chest: 'COFRE',
};

export const LOOT_COLORS: Record<PickupType, number> = {
  card: 0x8be9fd,
  coin: 0xffd75e,
  heart: 0xe05260,
  soulHeart: 0x6fb7ff,
  key: 0xc084fc,
  bomb: 0x9aa5b1,
  chest: 0xff9f43,
};

/**
 * Botín al cortar una hoja de hierba alta. Un único roll acumulado reparte
 * 2,5 % corazón rojo, 5 % moneda y 1 % corazón azul; el resto no suelta nada.
 */
export const TALL_GRASS_DROP_CHANCES = {
  heart: 0.025,
  coin: 0.05,
  soulHeart: 0.01,
} as const;

export function tallGrassDropForRoll(roll: number): PickupType | null {
  if (!Number.isFinite(roll) || roll < 0) {
    return null;
  }
  // Umbrales literales para que los bordes exactos (0,075 y 0,085) no cambien
  // por el redondeo binario de sumar 0,025 + 0,05.
  if (roll < TALL_GRASS_DROP_CHANCES.heart) {
    return 'heart';
  }
  if (roll < 0.075) {
    return 'coin';
  }
  if (roll < 0.085) {
    return 'soulHeart';
  }
  return null;
}

/** Tirada reproducible por hoja, sala y seed de la run. */
export function rollTallGrassDrop(seed: number, key: string, grassId: string): PickupType | null {
  const rng = new SeededRng(hashKey(`${seed}:${key}:grass:${grassId}`));
  return tallGrassDropForRoll(rng.next());
}

/** En Repentance la suerte solo cuenta entre 0 y 10 para botín de sala. */
export function clampLuck(luck: number): number {
  return Number.isFinite(luck) ? Math.max(0, Math.min(10, luck)) : 0;
}

/** Clasifica un roll ya calculado: por debajo de 0.22 no cae nada. */
export function lootTypeForRoll(roll: number): LootType {
  if (!Number.isFinite(roll)) {
    return 'nothing';
  }
  for (const band of LOOT_THRESHOLDS) {
    if (roll < band.max) {
      return band.type;
    }
  }
  return 'chest';
}

/**
 * Tira una recompensa de sala: `roll = r1 * (suerte/10) + r2`, con dos floats
 * uniformes. Hard cambia un tercio de los corazones por "nada".
 */
export function rollRoomClearLoot(luck: number, hard: boolean, rng: SeededRng): LootType {
  const clamped = clampLuck(luck);
  const roll = rng.next() * (clamped / 10) + rng.next();
  const type = lootTypeForRoll(roll);
  if (type === 'heart' && hard && rng.chance(1 / 3)) {
    return 'nothing';
  }
  return type;
}

/** Genera el pickup de una sala despejada; devuelve null si no cae nada. */
function rollRoomClearPickup(
  id: string,
  options: RoomClearLootOptions,
  rng: SeededRng,
): LootPickup | null {
  const type = rollRoomClearLoot(options.luck, options.hard, rng);
  if (type === 'nothing') {
    return null;
  }
  const chest = type === 'chest' ? pickChest(rng) : null;
  // Si no hay catálogo de cofres, se conserva el contenido antiguo como respaldo.
  const content =
    type === 'chest' && !chest
      ? rng.pick(['coin', 'bomb', 'key', 'heart', 'card'] as const)
      : undefined;
  return {
    id,
    type,
    ...(content ? { content } : {}),
    ...(chest ? { chestType: chest.id } : {}),
    x: options.position.x,
    y: options.position.y,
    collected: false,
  };
}

export function createRoomLoot(key: string): RoomLootState {
  return { key, loot: [], lootRolled: false };
}

function hashKey(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Tira el botín una sola vez por sala. La seed combina la de la run con la
 * clave de la sala, así que el resultado es reproducible.
 */
export function grantRoomClearLoot(
  room: RoomLootState,
  options: RoomClearLootOptions,
): LootPickup | null {
  if (room.lootRolled) {
    return null;
  }
  room.lootRolled = true;
  const rng = new SeededRng(hashKey(`${options.seed}:${room.key}`));
  const pickup = rollRoomClearPickup(`${room.key}:loot`, options, rng);
  if (pickup) {
    room.loot.push(pickup);
  }
  return pickup;
}

/** Tipo de efecto real de un pickup; los cofres antiguos guardan su contenido. */
function appliedType(pickup: LootPickup): PickupType {
  return pickup.type === 'chest' ? (pickup.content ?? 'coin') : pickup.type;
}

function heartKindFor(type: PickupType): HeartKind | null {
  if (type === 'heart') {
    return 'red';
  }
  if (type === 'soulHeart') {
    return 'soul';
  }
  return null;
}

/**
 * Un corazón solo se puede recoger si cura algo: rojo con contenedor libre y
 * alma/negra con hueco antes de los doce corazones. Si no, queda en el suelo.
 */
export function canCollectPickup(target: RewardTarget, pickup: LootPickup): boolean {
  if (pickup.collected) {
    return false;
  }
  const kind = heartKindFor(appliedType(pickup));
  return kind ? canHealHealth(target.health, kind) : true;
}

/** Aplica un pickup al objetivo. Un cofre entrega su contenido. */
export function applyLootPickup(target: RewardTarget, pickup: LootPickup): LootApplication | null {
  if (!canCollectPickup(target, pickup)) {
    return null;
  }
  const type = appliedType(pickup);
  pickup.collected = true;
  switch (type) {
    case 'card':
      target.cards += 1;
      break;
    case 'coin':
      target.coins += 1;
      break;
    case 'heart':
      // Ya se comprobó que hay contenedor rojo libre; si está lleno no se recoge.
      healHealth(target.health, 'red', 2);
      break;
    case 'soulHeart':
      healHealth(target.health, 'soul', 2);
      break;
    case 'key':
      target.keys += 1;
      break;
    case 'bomb':
      target.bombs += 1;
      break;
  }
  return { type, label: LOOT_LABELS[type] };
}

/** Radio de contacto con un cofre cerrado, en celdas. */
export const CHEST_OPEN_RADIUS = 0.7;

/** Recoge los pickups que toca el jugador (distancia en celdas). */
export function collectLootAt(
  target: RewardTarget,
  room: RoomLootState,
  player: LootPoint,
  radius = 0.5,
): LootApplication[] {
  const collected: LootApplication[] = [];
  for (const pickup of room.loot) {
    if (pickup.collected) {
      continue;
    }
    // Los cofres se abren aparte para poder colocar su botín en el suelo o
    // dejar el objeto sobre el cofre; nunca se aplican al tocarlos.
    if (pickup.type === 'chest') {
      continue;
    }
    if (Math.hypot(pickup.x - player.x, pickup.y - player.y) > radius) {
      continue;
    }
    const result = applyLootPickup(target, pickup);
    if (result) {
      collected.push(result);
    }
  }
  return collected;
}
