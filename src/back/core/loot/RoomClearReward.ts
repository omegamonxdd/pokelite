import { healHealth, type HealthState } from '@back/core/health/PlayerHealth';
import { SeededRng } from '@back/core/rng/SeededRng';

export type LootType = 'nothing' | 'card' | 'coin' | 'heart' | 'key' | 'bomb' | 'chest';
export type PickupType = Exclude<LootType, 'nothing'>;

export interface LootPickup {
  id: string;
  type: PickupType;
  /** Los cofres guardan un botín secundario elegido al generarse. */
  content?: PickupType;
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
export const LOOT_THRESHOLDS: readonly { max: number; type: LootType }[] = [
  { max: 0.22, type: 'nothing' },
  { max: 0.3, type: 'card' },
  { max: 0.45, type: 'coin' },
  { max: 0.6, type: 'heart' },
  { max: 0.8, type: 'key' },
  { max: 0.95, type: 'bomb' },
];
export const NOTHING_THRESHOLD = 0.22;

export const LOOT_LABELS: Record<PickupType, string> = {
  card: 'CARTA',
  coin: 'MONEDA',
  heart: 'CORAZON',
  key: 'LLAVE',
  bomb: 'BOMBA',
  chest: 'COFRE',
};

export const LOOT_COLORS: Record<PickupType, number> = {
  card: 0x8be9fd,
  coin: 0xffd75e,
  heart: 0xe05260,
  key: 0xc084fc,
  bomb: 0x9aa5b1,
  chest: 0xff9f43,
};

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
export function rollRoomClearPickup(
  id: string,
  options: RoomClearLootOptions,
  rng: SeededRng,
): LootPickup | null {
  const type = rollRoomClearLoot(options.luck, options.hard, rng);
  if (type === 'nothing') {
    return null;
  }
  const content =
    type === 'chest' ? rng.pick(['coin', 'bomb', 'key', 'heart', 'card'] as const) : undefined;
  return {
    id,
    type,
    content,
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

/** Aplica un pickup al objetivo. Un cofre entrega su contenido. */
export function applyLootPickup(target: RewardTarget, pickup: LootPickup): LootApplication | null {
  if (pickup.collected) {
    return null;
  }
  pickup.collected = true;
  const type = pickup.type === 'chest' ? (pickup.content ?? 'coin') : pickup.type;
  switch (type) {
    case 'card':
      target.cards += 1;
      break;
    case 'coin':
      target.coins += 1;
      break;
    case 'heart':
      // Como en Repentance, un corazón rojo con todos los contenedores llenos se desperdicia.
      healHealth(target.health, 'red', 2);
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
