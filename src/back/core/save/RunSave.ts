/**
 * Serialización pura de una run. No conoce Phaser ni localStorage: solo convierte
 * `RunState` en datos JSON y los reconstruye con validación defensiva.
 *
 * Los pisos no se guardan: se regeneran de forma determinista con la seed, así
 * que basta con persistir la sala actual, las visitadas y el estado de cada sala.
 */
import {
  ACTIVE_CHARGE_MAX,
  createRunState,
  enemyBehavior,
  getEnemyStats,
  type BombRewardState,
} from '@back/core/combat/RoomCombat';
import type { Combatant, CombatantKind, RoomCombat, RunState } from '@back/core/combat/RoomCombat';
import { FLOOR_COUNT, type FloorIndex } from '@back/core/dungeon/types';
import {
  createHealth,
  HALF_HEARTS_PER_CONTAINER,
  MAX_TOTAL_HEALTH,
  type HealthState,
} from '@back/core/health/PlayerHealth';
import type { LootPickup, RoomLootState } from '@back/core/loot/RoomClearReward';
import { sanitizeStats, type PlayerStats } from '@back/core/stats/baseStats';

const RUN_SAVE_VERSION = 1;

export interface SerializedCombatant {
  id: string;
  kind: CombatantKind;
  variant: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  damage: number;
  alive: boolean;
}

export interface SerializedBombReward {
  id: string;
  variant: string;
  x: number;
  y: number;
  collected: boolean;
}

export interface SerializedRoomCombat {
  key: string;
  locked: boolean;
  cleared: boolean;
  rewarded: boolean;
  bombPlaced: boolean;
  enemies: SerializedCombatant[];
  bombRewards: SerializedBombReward[];
}

export interface SerializedRoomLoot {
  key: string;
  loot: LootPickup[];
  lootRolled: boolean;
}

/** Pedestal recogido en una sala: la clave es `roomKey(floor, roomId)`. */
export interface SerializedItemTaken {
  key: string;
  itemId: string;
}

export interface SerializedBrokenRocks {
  key: string;
  ids: string[];
}

/** Estado completo de la run tal como se escribe en la ranura. */
export interface SerializedRunState {
  version: number;
  seed: number;
  character: string;
  floor: FloorIndex;
  currentRoom: number;
  visitedRooms: number[];
  health: HealthState;
  stats: PlayerStats;
  hard: boolean;
  invulnerableMs: number;
  bombs: number;
  coins: number;
  keys: number;
  cards: number;
  trinket: string | null;
  activeCharges: number;
  nextProjectileId: number;
  rooms: SerializedRoomCombat[];
  loot: SerializedRoomLoot[];
  items: string[];
  /** Jefes ya usados, uno por piso de la pareja. */
  usedBossIds: string[];
  /** Objetos ya recogidos, uno por sala de tesoro. */
  itemTaken: SerializedItemTaken[];
  pedestals: SerializedItemTaken[];
  brokenRocks: SerializedBrokenRocks[];
  /** Hojas de hierba alta cortadas, por sala. Los guardados viejos no la traen. */
  brokenGrass?: SerializedBrokenRocks[];
  revealedSecrets: string[];
  /** Reloj y puntuación que se muestran en el HUD y en el mapa. */
  elapsedMs: number;
  score: number;
}

/**
 * Toda run nueva estrena seed; REINTENTAR no reutiliza la anterior.
 * La entropía la aporta el adaptador del navegador (crypto o reloj); aquí solo
 * se sanea y se acota para que la función siga siendo pura y determinista.
 */
/**
 * Parsea la seed escrita por el jugador. Devuelve `undefined` si el texto no
 * es un número entero válido, para que la run use una seed automática.
 */
export function parseSeedText(text: string): number | undefined {
  const value = text.trim();
  if (!/^\d{1,6}$/.test(value)) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

export function newRunSeed(entropy: number): number {
  const value = Number.isFinite(entropy) ? Math.abs(Math.floor(entropy)) : 0;
  return value % 1_000_000;
}

export interface RunSaveContext {
  seed: number;
  character: string;
  floor: FloorIndex;
  currentRoom: number;
  visitedRooms: ReadonlySet<number>;
}

export interface RestoredRunState {
  run: RunState;
  seed: number;
  character: string;
  floor: FloorIndex;
  currentRoom: number;
  visitedRooms: Set<number>;
}

const COMBATANT_KINDS: readonly CombatantKind[] = ['enemy', 'boss', 'trap'];
const PICKUP_TYPES: readonly string[] = [
  'card',
  'coin',
  'heart',
  'soulHeart',
  'key',
  'bomb',
  'chest',
];

function serializeCombatant(combatant: Combatant): SerializedCombatant {
  return {
    id: combatant.id,
    kind: combatant.kind,
    variant: combatant.variant,
    x: combatant.x,
    y: combatant.y,
    hp: combatant.hp,
    maxHp: combatant.maxHp,
    radius: combatant.radius,
    speed: combatant.speed,
    damage: combatant.damage,
    alive: combatant.alive,
  };
}

function serializeBombReward(reward: BombRewardState): SerializedBombReward {
  return {
    id: reward.id,
    variant: reward.variant,
    x: reward.x,
    y: reward.y,
    collected: reward.collected,
  };
}

function serializeRoomCombat(combat: RoomCombat): SerializedRoomCombat {
  return {
    key: combat.key,
    locked: combat.locked,
    cleared: combat.cleared,
    rewarded: combat.rewarded,
    bombPlaced: combat.bombPlaced,
    // Los proyectiles en vuelo se descartan: no son progreso de la run.
    enemies: combat.enemies.map(serializeCombatant),
    bombRewards: combat.bombRewards.map(serializeBombReward),
  };
}

function serializeRoomLoot(loot: RoomLootState): SerializedRoomLoot {
  return {
    key: loot.key,
    loot: loot.loot.map((pickup) => ({ ...pickup })),
    lootRolled: loot.lootRolled,
  };
}

/** Copia plana de todo el progreso relevante de la run. */
export function serializeRunState(run: RunState, context: RunSaveContext): SerializedRunState {
  return {
    version: RUN_SAVE_VERSION,
    seed: context.seed,
    character: context.character,
    floor: context.floor,
    currentRoom: context.currentRoom,
    visitedRooms: [...context.visitedRooms],
    health: { ...run.health },
    stats: { ...run.stats },
    hard: run.hard,
    invulnerableMs: run.invulnerableMs,
    bombs: run.bombs,
    coins: run.coins,
    keys: run.keys,
    cards: run.cards,
    trinket: run.trinket,
    activeCharges: run.activeCharges,
    nextProjectileId: run.nextProjectileId,
    rooms: [...run.rooms.values()].map(serializeRoomCombat),
    loot: [...run.loot.values()].map(serializeRoomLoot),
    items: [...run.items],
    usedBossIds: [...run.usedBossIds],
    itemTaken: [...run.itemTaken].map(([key, itemId]) => ({ key, itemId })),
    pedestals: [...run.pedestals].map(([key, itemId]) => ({ key, itemId })),
    brokenRocks: [...run.brokenRocks].map(([key, ids]) => ({ key, ids: [...ids] })),
    brokenGrass: [...run.brokenGrass].map(([key, ids]) => ({ key, ids: [...ids] })),
    revealedSecrets: [...run.revealedSecrets],
    elapsedMs: integer(run.elapsedMs, 0, 0, 360_000_000),
    score: integer(run.score, 0, 0, 999_999),
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function integer(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, parsed));
}

function decimal(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, parsed));
}

function boolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function restoreHealth(value: unknown): HealthState {
  const raw = asRecord(value);
  const health = createHealth();
  if (!raw) {
    return health;
  }
  health.maxRed = integer(raw.maxRed, health.maxRed, HALF_HEARTS_PER_CONTAINER, MAX_TOTAL_HEALTH);
  health.broken = integer(raw.broken, 0, 0, 5);
  health.red = integer(raw.red, health.maxRed, 0, health.maxRed);
  health.soul = integer(raw.soul, 0, 0, MAX_TOTAL_HEALTH - health.maxRed);
  health.black = integer(
    raw.black,
    0,
    0,
    MAX_TOTAL_HEALTH - health.maxRed - health.soul,
  );
  health.eternal = integer(raw.eternal, 0, 0, health.maxRed);
  return health;
}

function restoreCombatant(value: unknown): Combatant | null {
  const raw = asRecord(value);
  if (!raw || typeof raw.id !== 'string') {
    return null;
  }
  const variant = text(raw.variant, 'unknown');
  const stats = getEnemyStats(variant);
  const kind = COMBATANT_KINDS.find((candidate) => candidate === raw.kind) ?? 'enemy';
  const behavior = enemyBehavior(stats);
  return {
    id: raw.id,
    kind,
    variant,
    x: decimal(raw.x, 0, -1000, 1000),
    y: decimal(raw.y, 0, -1000, 1000),
    hp: decimal(raw.hp, stats.hp, 0, 10000),
    maxHp: decimal(raw.maxHp, stats.hp, 1, 10000),
    radius: decimal(raw.radius, stats.radius, 0.01, 10),
    speed: decimal(raw.speed, stats.speed, 0, 100),
    damage: decimal(raw.damage, stats.damage, 0, 100),
    alive: boolean(raw.alive, true),
    behavior,
    attack: stats.attack ? { ...stats.attack } : undefined,
    summon: stats.summon ? { ...stats.summon } : undefined,
    attackCooldownMs:
      behavior === 'ranged' ? (stats.attack?.cooldownMs ?? 0) : undefined,
    summonCooldownMs:
      behavior === 'summoner' ? (stats.summon?.cooldownMs ?? 0) : undefined,
  };
}

function restoreBombReward(value: unknown): BombRewardState | null {
  const raw = asRecord(value);
  if (!raw || typeof raw.id !== 'string') {
    return null;
  }
  return {
    id: raw.id,
    variant: text(raw.variant, 'unknown'),
    x: decimal(raw.x, 0, -1000, 1000),
    y: decimal(raw.y, 0, -1000, 1000),
    collected: boolean(raw.collected, false),
  };
}

function restoreRoomCombat(value: unknown): RoomCombat | null {
  const raw = asRecord(value);
  if (!raw || typeof raw.key !== 'string' || raw.key.length === 0) {
    return null;
  }
  return {
    key: raw.key,
    locked: boolean(raw.locked, false),
    cleared: boolean(raw.cleared, false),
    rewarded: boolean(raw.rewarded, false),
    bombPlaced: boolean(raw.bombPlaced, false),
    enemies: Array.isArray(raw.enemies)
      ? raw.enemies.map(restoreCombatant).filter((entry): entry is Combatant => entry !== null)
      : [],
    bombRewards: Array.isArray(raw.bombRewards)
      ? raw.bombRewards
          .map(restoreBombReward)
          .filter((entry): entry is BombRewardState => entry !== null)
      : [],
    projectiles: [],
    enemyProjectiles: [],
    nextEnemyProjectileId: 1,
    fireCooldown: 0,
  };
}

function pickupType(value: unknown): LootPickup['type'] | null {
  return typeof value === 'string' && PICKUP_TYPES.includes(value)
    ? (value as LootPickup['type'])
    : null;
}

function restoreLootPickup(value: unknown): LootPickup | null {
  const raw = asRecord(value);
  const type = raw ? pickupType(raw.type) : null;
  if (!raw || typeof raw.id !== 'string' || !type) {
    return null;
  }
  const content = pickupType(raw.content) ?? undefined;
  const chestType = shortText(raw.chestType);
  const itemId = shortText(raw.itemId);
  return {
    id: raw.id,
    type,
    ...(content ? { content } : {}),
    ...(chestType ? { chestType } : {}),
    ...(itemId ? { itemId } : {}),
    ...(boolean(raw.opened, false) ? { opened: true } : {}),
    x: decimal(raw.x, 0, -1000, 1000),
    y: decimal(raw.y, 0, -1000, 1000),
    collected: boolean(raw.collected, false),
  };
}

function restoreRoomLoot(value: unknown): RoomLootState | null {
  const raw = asRecord(value);
  if (!raw || typeof raw.key !== 'string' || raw.key.length === 0) {
    return null;
  }
  return {
    key: raw.key,
    loot: Array.isArray(raw.loot)
      ? raw.loot.map(restoreLootPickup).filter((entry): entry is LootPickup => entry !== null)
      : [],
    lootRolled: boolean(raw.lootRolled, false),
  };
}

function shortText(value: unknown): string | null {
  const valueText = text(value, '');
  return valueText.length > 0 ? valueText.slice(0, 64) : null;
}

/** Los jefes pueden repetirse en parejas distintas: conserva el orden y los duplicados. */
function restoreBossIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .slice(0, 16)
    .map((entry) => shortText(entry))
    .filter((id): id is string => id !== null && id.length > 0);
}

function restoreStringList(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const result: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    const item = shortText(entry);
    if (item && !seen.has(item) && result.length < max) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

/** Convierte pares `{key, itemId}` en el mapa de pedestals/itemTaken de la run. */
function restoreItemPairs(value: unknown): Map<string, string> {
  const result = new Map<string, string>();
  if (!Array.isArray(value)) {
    return result;
  }
  for (const entry of value) {
    const raw = asRecord(entry);
    const key = raw ? shortText(raw.key) : null;
    const itemId = raw ? shortText(raw.itemId) : null;
    if (key && itemId) {
      result.set(key, itemId);
    }
  }
  return result;
}

/** Rocas rotas por sala; solo ids cortos y finitos para no propagar datos corruptos. */
function restoreBrokenRocks(value: unknown): Map<string, string[]> {
  const result = new Map<string, string[]>();
  if (!Array.isArray(value)) {
    return result;
  }
  for (const entry of value) {
    const raw = asRecord(entry);
    const key = raw ? shortText(raw.key) : null;
    if (!key) {
      continue;
    }
    const ids = restoreStringList(raw?.ids, 500);
    if (ids.length > 0) {
      result.set(key, ids);
    }
  }
  return result;
}

function isCellKey(value: string): boolean {
  return /^-?\d+,-?\d+$/.test(value);
}

/** Comprueba que un valor leído de storage tiene forma de estado de run. */
export function isSerializedRunState(value: unknown): value is SerializedRunState {
  const raw = asRecord(value);
  return raw !== null && raw.version === RUN_SAVE_VERSION && Array.isArray(raw.rooms) && Array.isArray(raw.loot);
}

/**
 * Reconstruye la run. Devuelve `null` si el guardado es corrupto o de otra versión;
 * `GameScene` decide entonces qué hacer con la ranura.
 */
export function deserializeRunState(value: unknown): RestoredRunState | null {
  if (!isSerializedRunState(value)) {
    return null;
  }
  const raw = value as unknown as Record<string, unknown>;
  const stats = sanitizeStats(asRecord(raw.stats) as Partial<PlayerStats> | null);
  const run = createRunState({ stats, hard: boolean(raw.hard, false) });
  run.health = restoreHealth(raw.health);
  run.invulnerableMs = decimal(raw.invulnerableMs, 0, 0, 100000);
  run.bombs = integer(raw.bombs, 0, 0, 999);
  run.coins = integer(raw.coins, 0, 0, 999);
  run.keys = integer(raw.keys, 0, 0, 999);
  run.cards = integer(raw.cards, 0, 0, 999);
  run.trinket = typeof raw.trinket === 'string' && raw.trinket.length > 0 ? raw.trinket : null;
  run.activeCharges = integer(raw.activeCharges, 0, 0, ACTIVE_CHARGE_MAX);
  run.nextProjectileId = integer(raw.nextProjectileId, 1, 1, Number.MAX_SAFE_INTEGER);
  run.rooms = new Map(
    value.rooms
      .map((entry) => restoreRoomCombat(entry))
      .filter((entry): entry is RoomCombat => entry !== null)
      .map((entry) => [entry.key, entry]),
  );
  run.loot = new Map(
    value.loot
      .map((entry) => restoreRoomLoot(entry))
      .filter((entry): entry is RoomLootState => entry !== null)
      .map((entry) => [entry.key, entry]),
  );
  run.items = restoreStringList(raw.items, 200);
  run.usedBossIds = restoreBossIds(raw.usedBossIds);
  run.itemTaken = restoreItemPairs(raw.itemTaken);
  run.pedestals = restoreItemPairs(raw.pedestals);
  run.brokenRocks = restoreBrokenRocks(raw.brokenRocks);
  run.brokenGrass = restoreBrokenRocks(raw.brokenGrass);
  run.revealedSecrets = new Set(
    restoreStringList(raw.revealedSecrets, 200).filter(isCellKey),
  );
  run.elapsedMs = integer(raw.elapsedMs, 0, 0, 360_000_000);
  run.score = integer(raw.score, 0, 0, 999_999);

  const floor = integer(raw.floor, 1, 1, FLOOR_COUNT) as FloorIndex;
  const currentRoom = integer(raw.currentRoom, 0, 0, 10000);
  const visitedRooms = new Set(
    Array.isArray(raw.visitedRooms)
      ? value.visitedRooms.map((entry) => integer(entry, -1, -1, 10000)).filter((entry) => entry >= 0)
      : [],
  );
  return {
    run,
    seed: integer(raw.seed, 1, 0, Number.MAX_SAFE_INTEGER),
    character: text(raw.character, 'test'),
    floor,
    currentRoom,
    visitedRooms,
  };
}
