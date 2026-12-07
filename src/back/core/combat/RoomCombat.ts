import enemyData from '@content/enemies/enemies.json';
import { safeSpriteName } from '@back/core/sprites/spriteNames';
import { effectiveBossSpeed } from '@back/core/boss/bossPhases';
import { getCharacter } from '@back/core/characters/characterCatalog';
import {
  createHealth,
  damageHealth,
  healHealth,
  STARTING_HEART_CONTAINERS,
  totalHealth,
  type HealthState,
} from '@back/core/health/PlayerHealth';
import {
  incomingDamageHalves,
  NORMAL_DAMAGE,
  type IncomingDamageSource,
} from '@back/core/health/IncomingDamage';
import {
  damageToProjectileDamage,
  finiteStat,
  rangeToProjectileLife,
  sanitizeStats,
  shotSpeedToProjectileSpeed,
  tearsToCooldownMs,
  type PlayerStats,
} from '@back/core/stats/baseStats';
import {
  createRoomLoot,
  grantRoomClearLoot,
  rollTallGrassDrop,
  type LootPickup,
  type PickupType,
  type RoomLootState,
} from '@back/core/loot/RoomClearReward';
import { defaultActiveCharges } from '@back/core/rooms/RoomInstance';
import type { RoomShape } from '@back/core/rooms/types';

export interface Point {
  x: number;
  y: number;
}

export type CombatantKind = 'enemy' | 'boss' | 'trap';

export interface EnemySpriteInfo {
  species?: number;
  forms?: Record<string, string | number>;
}

export interface EnemyPhaseInfo {
  id: string;
  belowHpRatio: number;
  speedMultiplier?: number;
}

export interface EnemyStats {
  id: string;
  name: string;
  hp: number;
  speed: number;
  radius: number;
  damage: number;
  color: string;
  sprite?: EnemySpriteInfo;
  /** Carpeta PMD opcional; los jefes también pueden derivarla de `sprite`. */
  spriteFolder?: string;
  phases?: EnemyPhaseInfo[];
}

export interface Combatant {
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

export interface Projectile {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  radius: number;
  damage: number;
}

export interface RoomCombat {
  key: string;
  locked: boolean;
  cleared: boolean;
  rewarded: boolean;
  bombPlaced: boolean;
  enemies: Combatant[];
  /** Recompensas ocultas que solo se obtienen al usar una bomba en la sala. */
  bombRewards: BombRewardState[];
  projectiles: Projectile[];
  /** Milisegundos restantes; puede ser negativo para conservar el exceso entre frames. */
  fireCooldown: number;
}

export interface RunState {
  health: HealthState;
  /** Stats del personaje: única fuente de verdad de MOV/DISP/CADENCIA/DANO/RANGO/SUERTE. */
  stats: PlayerStats;
  /** Alias de `stats.luck` mantenido por compatibilidad; se mantiene sincronizado. */
  luck: number;
  hard: boolean;
  invulnerableMs: number;
  bombs: number;
  coins: number;
  keys: number;
  cards: number;
  /** Objeto pasivo menor equipado; null mientras no exista el sistema de trinkets. */
  trinket: string | null;
  activeCharges: number;
  nextProjectileId: number;
  rooms: Map<string, RoomCombat>;
  loot: Map<string, RoomLootState>;
  /** IDs de objetos pasivos recogidos, en orden de adquisición. */
  items: string[];
  /** Jefe usado en cada piso de la pareja; evita repetirlo en el piso siguiente. */
  usedBossIds: string[];
  /** Pedestal ya recogido por sala: `key -> itemId`. */
  itemTaken: Map<string, string>;
  /** Pedestal pendiente en cada sala de tesoro: `key -> itemId`. */
  pedestals: Map<string, string>;
  /** IDs de rocas destruidas a bomba, por sala. */
  brokenRocks: Map<string, string[]>;
  /** IDs de hojas de hierba alta cortadas a disparo, por sala. */
  brokenGrass: Map<string, string[]>;
  /** Celdas `x,y` de salas secretas reveladas a bomba. */
  revealedSecrets: Set<string>;
  /** Milisegundos jugados; alimenta el reloj HH:MM:SS del HUD y del mapa. */
  elapsedMs: number;
  /** Puntuación acumulada; se muestra junto al reloj en el mapa y el HUD. */
  score: number;
}

export interface CombatantSpawn {
  id: string;
  kind: CombatantKind;
  variant: string;
  x: number;
  y: number;
}

export interface BombRewardSpawn {
  id: string;
  variant: string;
  x: number;
  y: number;
}

/** Hoja de hierba alta viva, tal como viene de `RoomView.entities`. */
export interface TallGrassSource {
  id: string;
  x: number;
  y: number;
}

export interface BombRewardState extends BombRewardSpawn {
  collected: boolean;
}

export interface CombatUpdateOptions {
  deltaMs: number;
  player: Point;
  isWalkable: (x: number, y: number) => boolean;
  chargeReward: number;
  /** Seed de la run: hace reproducible el botín de cada sala. */
  seed: number;
  /** Piso actual; decide el daño normal en difícil desde el piso 7. */
  floor?: number;
  rewardPosition?: Point;
  /** Las salas de jefe entregan solo el pedestal, no botín genérico. */
  lootEnabled?: boolean;
  /** Hojas de hierba alta vivas de la sala; los disparos las cortan. */
  tallGrass?: readonly TallGrassSource[];
}

export interface CombatUpdateResult {
  /** Medias vidas perdidas en este update. */
  damageTaken: number;
  roomCleared: boolean;
  chargesGained: number;
  loot: LootPickup | null;
  playerDead: boolean;
  /** Hojas cortadas por proyectiles en este update. */
  brokenGrassIds: string[];
  /** Botín que soltaron esas hojas, en el mismo orden. */
  grassDrops: PickupType[];
}

export const ACTIVE_CHARGE_MAX = 6;
export const STARTING_BOMBS = 3;
export const PLAYER_RADIUS = 0.18;
/** El daño de los JSON se expresa en corazones; la vida interna va en medias. */
const HEALTH_HALVES_PER_DAMAGE = 2;
const BLACK_BURST_DAMAGE = HEALTH_HALVES_PER_DAMAGE;
const HIT_INVULNERABILITY_MS = 800;
/** Exceso de cooldown que se conserva entre frames (≈1 frame a 20 fps). */
const MAX_FIRE_OVERSHOOT_MS = 50;

function sanitizeEnemyStats(stats: EnemyStats): EnemyStats {
  const sanitized = { ...stats };
  const spriteFolder = safeSpriteName(stats.spriteFolder);
  if (spriteFolder) {
    sanitized.spriteFolder = spriteFolder;
  } else {
    delete sanitized.spriteFolder;
  }
  return sanitized;
}

const ENEMY_STATS: Map<string, EnemyStats> = new Map(
  (enemyData as EnemyStats[]).map((stats) => [stats.id, sanitizeEnemyStats(stats)]),
);
const FALLBACK_STATS: EnemyStats = {
  id: 'unknown',
  name: 'Enemigo',
  hp: 1,
  speed: 1,
  radius: 0.25,
  damage: 1,
  color: '#ffffff',
};

/** Identifica cada sala dentro de la run sin mezclar salas de pisos distintos. */
export function roomKey(floor: number, roomId: number): string {
  return `${floor}:${roomId}`;
}

export function getEnemyStats(variant: string): EnemyStats {
  return ENEMY_STATS.get(variant) ?? { ...FALLBACK_STATS, id: variant };
}

export function createRunState(
  options: {
    luck?: number;
    hard?: boolean;
    character?: string;
    stats?: PlayerStats;
    hearts?: number;
  } = {},
): RunState {
  const character = getCharacter(options.character ?? 'pichu');
  const stats = sanitizeStats(options.stats ?? character.stats);
  if (options.luck !== undefined) {
    stats.luck = finiteStat(options.luck, stats.luck);
  }

  const run = {
    health: createHealth(options.hearts ?? character.hearts ?? STARTING_HEART_CONTAINERS),
    stats,
    hard: options.hard ?? false,
    invulnerableMs: 0,
    bombs: character.bombs ?? STARTING_BOMBS,
    coins: character.coins ?? 0,
    keys: character.keys ?? 0,
    cards: character.cards ?? 0,
    trinket: null,
    activeCharges: 0,
    nextProjectileId: 1,
    luck: stats.luck,
    rooms: new Map(),
    loot: new Map(),
    items: [],
    usedBossIds: [],
    itemTaken: new Map(),
    pedestals: new Map(),
    brokenRocks: new Map(),
    brokenGrass: new Map(),
    revealedSecrets: new Set(),
    elapsedMs: 0,
    score: 0,
  } as RunState;

  // `run.luck` sigue existiendo para el código antiguo, pero lee/escribe `stats.luck`.
  Object.defineProperty(run, 'luck', {
    enumerable: true,
    configurable: true,
    get: () => run.stats.luck,
    set: (value: number) => {
      run.stats.luck = finiteStat(value, 0);
    },
  });
  return run;
}

/** Estado de botín de una sala; se crea la primera vez que se visita. */
export function getRoomLoot(run: RunState, key: string): RoomLootState {
  let loot = run.loot.get(key);
  if (!loot) {
    loot = createRoomLoot(key);
    run.loot.set(key, loot);
  }
  return loot;
}

/** Extrae combatientes de las entidades ya resueltas de la vista. */
export function combatSpawns(
  entities: readonly { id: string; type: string; variant: string; x: number; y: number }[],
): CombatantSpawn[] {
  const spawns: CombatantSpawn[] = [];
  for (const entity of entities) {
    if (entity.type === 'enemy' || entity.type === 'boss' || entity.type === 'trap') {
      spawns.push({
        id: entity.id,
        kind: entity.type,
        variant: entity.variant,
        x: entity.x,
        y: entity.y,
      });
    }
  }
  return spawns;
}

/** Extrae recompensas ocultas de las entidades ya resueltas de la vista. */
export function bombRewardSpawns(
  entities: readonly { id: string; type: string; variant: string; x: number; y: number }[],
): BombRewardSpawn[] {
  return entities
    .filter((entity) => entity.type === 'bombReward')
    .map((entity) => ({
      id: entity.id,
      variant: entity.variant,
      x: entity.x,
      y: entity.y,
    }));
}

/** Solo los enemigos y jefes cierran puertas; las trampas son peligros pasivos. */
function isThreat(enemy: Combatant): boolean {
  return enemy.kind !== 'trap';
}

export function createRoomCombat(
  key: string,
  spawns: readonly CombatantSpawn[],
  lockDoors: boolean,
  rewards: readonly BombRewardSpawn[] = [],
): RoomCombat {
  const enemies = spawns.map((spawn) => {
    const stats = getEnemyStats(spawn.variant);
    return {
      id: spawn.id,
      kind: spawn.kind,
      variant: spawn.variant,
      x: spawn.x,
      y: spawn.y,
      hp: stats.hp,
      maxHp: stats.hp,
      radius: stats.radius,
      speed: stats.speed,
      damage: stats.damage,
      alive: true,
    };
  });
  const hasThreats = enemies.some(isThreat);
  return {
    key,
    locked: lockDoors && hasThreats,
    cleared: !hasThreats,
    // Una sala solo de trampas no entrega cargas; una sala vacía sí, como en Fase 6.
    rewarded: enemies.length > 0 && !hasThreats,
    bombPlaced: false,
    enemies,
    bombRewards: rewards.map((reward) => ({ ...reward, collected: false })),
    projectiles: [],
    fireCooldown: 0,
  };
}

export function getRoomCombat(
  run: RunState,
  key: string,
  spawns: readonly CombatantSpawn[],
  lockDoors: boolean,
  rewards: readonly BombRewardSpawn[] = [],
): RoomCombat {
  let combat = run.rooms.get(key);
  if (!combat) {
    combat = createRoomCombat(key, spawns, lockDoors, rewards);
    run.rooms.set(key, combat);
  }
  return combat;
}

/** Las puertas vuelven a abrirse al despejar la sala o al usar una bomba. */
export function canExitRoom(combat: RoomCombat): boolean {
  return !combat.locked || combat.cleared || combat.bombPlaced;
}

export function grantActiveCharges(run: RunState, amount: number): number {
  const before = run.activeCharges;
  run.activeCharges = Math.max(0, Math.min(ACTIVE_CHARGE_MAX, run.activeCharges + amount));
  return run.activeCharges - before;
}

/** Canjea las recompensas ocultas de la sala. Devuelve cuántas se revelaron. */
export function revealBombRewards(run: RunState, combat: RoomCombat): number {
  let revealed = 0;
  for (const reward of combat.bombRewards) {
    if (reward.collected) {
      continue;
    }
    reward.collected = true;
    revealed += 1;
    if (reward.variant === 'potion') {
      healHealth(run.health, 'red', HEALTH_HALVES_PER_DAMAGE);
    } else if (reward.variant === 'poke-ball') {
      run.bombs += 1;
    } else {
      grantActiveCharges(run, 1);
    }
  }
  return revealed;
}

/** Gasta una bomba y abre las puertas; la explosión y revelado ocurren al detonar. */
export function placeBomb(run: RunState, combat: RoomCombat): boolean {
  if (run.bombs <= 0 || combat.bombPlaced) {
    return false;
  }
  run.bombs -= 1;
  combat.bombPlaced = true;
  combat.locked = false;
  return true;
}

export interface ItemUseResult {
  ok: boolean;
  message: string;
  enemiesHit?: number;
  healed?: number;
  charges?: number;
}

/**
 * Objeto activo estilo Necronomicon: solo se activa con las seis cargas llenas,
 * gasta todas y daña a todos los enemigos vivos de la sala.
 */
export function useActiveItem(run: RunState, combat: RoomCombat): ItemUseResult {
  if (run.activeCharges !== ACTIVE_CHARGE_MAX) {
    return {
      ok: false,
      message: `ACTIVO ${run.activeCharges}/${ACTIVE_CHARGE_MAX} CARGAS`,
    };
  }
  const damage = Math.max(2, damageToProjectileDamage(run.stats.damage) * 3);
  const enemiesHit = damageAllEnemies(combat, damage);
  run.activeCharges = 0;
  return { ok: true, message: `NECRONOMICON · ${enemiesHit} ENEMIGO(S)`, enemiesHit };
}

/** Carta/píldora: consume una y cura media vida o entrega una carga de activo. */
export function useCard(run: RunState, _combat: RoomCombat): ItemUseResult {
  if (run.cards <= 0) {
    return { ok: false, message: 'SIN CARTAS' };
  }
  run.cards -= 1;
  const redHealed = healHealth(run.health, 'red', 1);
  const soulHealed = redHealed > 0 ? 0 : healHealth(run.health, 'soul', 1);
  const healed = redHealed + soulHealed;
  if (healed > 0) {
    return { ok: true, message: `CARTA - +${healed} CORAZON(ES)`, healed };
  }
  const charges = grantActiveCharges(run, 1);
  return { ok: true, message: charges > 0 ? 'CARTA · +1 CARGA' : 'CARTA · SIN EFECTO', charges };
}

/** Disparo en la dirección indicada; dirección cero dispara hacia la derecha. */
export function fireProjectile(
  run: RunState,
  combat: RoomCombat,
  origin: Point,
  direction: Point,
): Projectile | null {
  if (combat.fireCooldown > 0) {
    return null;
  }
  const length = Math.hypot(direction.x, direction.y);
  const dx = length === 0 ? 1 : direction.x / length;
  const dy = length === 0 ? 0 : direction.y / length;
  const speed = shotSpeedToProjectileSpeed(run.stats.shotSpeed);
  const projectile: Projectile = {
    id: `${combat.key}:p${run.nextProjectileId}`,
    x: origin.x + dx * (PLAYER_RADIUS + 0.12),
    y: origin.y + dy * (PLAYER_RADIUS + 0.12),
    vx: dx * speed,
    vy: dy * speed,
    life: rangeToProjectileLife(run.stats.range, speed),
    radius: 0.12,
    damage: damageToProjectileDamage(run.stats.damage),
  };
  run.nextProjectileId += 1;
  const cooldownMs = tearsToCooldownMs(run.stats.tears);
  // Conserva solo el exceso de un frame para que la cadencia media sea exacta.
  // Una deuda mayor viene de estar sin disparar: si se reclampase a -cooldownMs
  // el primer tiro dejaría ~0 ms de cooldown y saldría otro al frame siguiente.
  const maxOvershootMs = Math.min(MAX_FIRE_OVERSHOOT_MS, cooldownMs / 2);
  const overshoot = combat.fireCooldown >= -maxOvershootMs ? combat.fireCooldown : 0;
  combat.fireCooldown = overshoot + cooldownMs;
  combat.projectiles.push(projectile);
  return projectile;
}

function cellOf(value: number): number {
  return Math.floor(value + 0.5);
}

/** Scratch reutilizado: mismas cinco muestras, mismo orden, sin asignar por frame. */
const STAND_SAMPLES: Point[] = [
  { x: 0, y: 0 },
  { x: 0, y: 0 },
  { x: 0, y: 0 },
  { x: 0, y: 0 },
  { x: 0, y: 0 },
];

function canStand(
  x: number,
  y: number,
  radius: number,
  isWalkable: (x: number, y: number) => boolean,
): boolean {
  const samples = STAND_SAMPLES;
  samples[0]!.x = x;
  samples[0]!.y = y;
  samples[1]!.x = x - radius;
  samples[1]!.y = y - radius;
  samples[2]!.x = x + radius;
  samples[2]!.y = y - radius;
  samples[3]!.x = x - radius;
  samples[3]!.y = y + radius;
  samples[4]!.x = x + radius;
  samples[4]!.y = y + radius;
  for (let index = 0; index < samples.length; index += 1) {
    const sample = samples[index]!;
    if (!isWalkable(cellOf(sample.x), cellOf(sample.y))) {
      return false;
    }
  }
  return true;
}

/** Necronomicon: al agotar una negra se daña a todos los enemigos vivos. */
function damageAllEnemies(combat: RoomCombat, amount: number): number {
  let hit = 0;
  for (const enemy of combat.enemies) {
    if (!enemy.alive) {
      continue;
    }
    enemy.hp -= amount;
    hit += 1;
    if (enemy.hp <= 0) {
      enemy.alive = false;
    }
  }
  return hit;
}

export function applyIncomingDamage(
  run: RunState,
  combat: RoomCombat,
  source: IncomingDamageSource,
  floor = 1,
): { damage: number; dead: boolean } {
  const amount = incomingDamageHalves(source, { hard: run.hard, floor });
  if (run.invulnerableMs > 0 || amount <= 0) {
    return { damage: 0, dead: totalHealth(run.health) === 0 };
  }
  const result = damageHealth(run.health, amount);
  if (result.damage > 0) {
    run.invulnerableMs = HIT_INVULNERABILITY_MS;
  }
  if (result.blackBurst) {
    damageAllEnemies(combat, BLACK_BURST_DAMAGE);
  }
  return { damage: result.damage, dead: result.dead };
}

function moveEnemy(
  enemy: Combatant,
  player: Point,
  seconds: number,
  isWalkable: (x: number, y: number) => boolean,
): void {
  const speed = enemy.kind === 'boss' ? effectiveBossSpeed(enemy) : enemy.speed;
  if (speed <= 0) {
    return;
  }
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) {
    return;
  }
  const step = Math.min(speed * seconds, distance);
  const nextX = enemy.x + (dx / distance) * step;
  if (canStand(nextX, enemy.y, enemy.radius, isWalkable)) {
    enemy.x = nextX;
  }
  const nextY = enemy.y + (dy / distance) * step;
  if (canStand(enemy.x, nextY, enemy.radius, isWalkable)) {
    enemy.y = nextY;
  }
}

function liveTallGrassAt(
  run: RunState,
  key: string,
  sources: readonly TallGrassSource[] | undefined,
  x: number,
  y: number,
): TallGrassSource | null {
  if (!sources) {
    return null;
  }
  const broken = new Set(run.brokenGrass.get(key) ?? []);
  return sources.find((grass) => grass.x === x && grass.y === y && !broken.has(grass.id)) ?? null;
}

/** Corta una hoja, la guarda en la run y añade su botín a la sala. */
function breakTallGrass(
  run: RunState,
  combat: RoomCombat,
  grass: TallGrassSource,
  seed: number,
): PickupType | null {
  const broken = run.brokenGrass.get(combat.key) ?? [];
  if (!broken.includes(grass.id)) {
    run.brokenGrass.set(combat.key, [...broken, grass.id]);
  }
  const drop = rollTallGrassDrop(seed, combat.key, grass.id);
  if (drop) {
    getRoomLoot(run, combat.key).loot.push({
      id: `${combat.key}:grass:${grass.id}`,
      type: drop,
      x: grass.x,
      y: grass.y,
      collected: false,
    });
  }
  return drop;
}

const EMPTY_RESULT: CombatUpdateResult = {
  damageTaken: 0,
  roomCleared: false,
  chargesGained: 0,
  loot: null,
  playerDead: false,
  brokenGrassIds: [],
  grassDrops: [],
};
/** Objeto de retorno reutilizable; `EMPTY_RESULT` permanece intacto como plantilla. */
const REUSED_RESULT: CombatUpdateResult = {
  ...EMPTY_RESULT,
  brokenGrassIds: [],
  grassDrops: [],
};

/** Avanza enemigos y proyectiles, y resuelve el despeje de la sala. */
export function updateRoomCombat(
  run: RunState,
  combat: RoomCombat,
  options: CombatUpdateOptions,
): CombatUpdateResult {
  const seconds = Math.max(0, Math.min(options.deltaMs, 100)) / 1000;
  combat.fireCooldown -= options.deltaMs;
  run.invulnerableMs = Math.max(0, run.invulnerableMs - options.deltaMs);
  const brokenGrassIds: string[] = [];
  const grassDrops: PickupType[] = [];

  let damageTaken = 0;
  let playerDead = false;
  for (const enemy of combat.enemies) {
    if (!enemy.alive) {
      continue;
    }
    moveEnemy(enemy, options.player, seconds, options.isWalkable);
    const distance = Math.hypot(enemy.x - options.player.x, enemy.y - options.player.y);
    if (distance < enemy.radius + PLAYER_RADIUS) {
      const hit = applyIncomingDamage(run, combat, NORMAL_DAMAGE, options.floor ?? 1);
      damageTaken += hit.damage;
      playerDead ||= hit.dead;
    }
  }

  // Compactación in situ: mismo orden y mismos efectos que el filter original.
  let write = 0;
  for (let read = 0; read < combat.projectiles.length; read += 1) {
    const projectile = combat.projectiles[read]!;
    projectile.x += projectile.vx * seconds;
    projectile.y += projectile.vy * seconds;
    projectile.life -= seconds;
    const cellX = cellOf(projectile.x);
    const cellY = cellOf(projectile.y);
    if (projectile.life > 0) {
      const grass = liveTallGrassAt(run, combat.key, options.tallGrass, cellX, cellY);
      if (grass) {
        const drop = breakTallGrass(run, combat, grass, options.seed);
        brokenGrassIds.push(grass.id);
        if (drop) {
          grassDrops.push(drop);
        }
        continue;
      }
    }
    if (projectile.life <= 0 || !options.isWalkable(cellX, cellY)) {
      continue;
    }

    let hitEnemy = false;
    for (const enemy of combat.enemies) {
      if (!enemy.alive) {
        continue;
      }
      if (
        Math.hypot(enemy.x - projectile.x, enemy.y - projectile.y) <=
        enemy.radius + projectile.radius
      ) {
        enemy.hp -= projectile.damage;
        if (enemy.hp <= 0) {
          enemy.alive = false;
        }
        hitEnemy = true;
        break;
      }
    }
    if (hitEnemy) {
      continue;
    }
    combat.projectiles[write] = projectile;
    write += 1;
  }
  combat.projectiles.length = write;

  // Las trampas pueden seguir vivas y haciendo daño, pero no cuentan para despejar.
  if (combat.enemies.some((enemy) => enemy.alive && isThreat(enemy)) || combat.rewarded) {
    const result = REUSED_RESULT;
    result.damageTaken = damageTaken;
    result.roomCleared = false;
    result.chargesGained = 0;
    result.loot = null;
    result.playerDead = playerDead;
    result.brokenGrassIds = brokenGrassIds;
    result.grassDrops = grassDrops;
    return result;
  }

  combat.cleared = true;
  combat.locked = false;
  combat.rewarded = true;
  const chargesGained = grantActiveCharges(run, options.chargeReward);
  const hadEnemies = combat.enemies.some((enemy) => enemy.kind !== 'trap');
  const loot =
    hadEnemies && options.lootEnabled !== false
      ? grantRoomClearLoot(getRoomLoot(run, combat.key), {
          seed: options.seed,
          luck: run.stats.luck,
          hard: run.hard,
          position: options.rewardPosition ?? { x: 7, y: 4 },
        })
      : null;
  return {
    damageTaken,
    roomCleared: true,
    chargesGained,
    loot,
    playerDead,
    brokenGrassIds,
    grassDrops,
  };
}

/** Devuelve las cargas que corresponderían a una forma sin depender de la run. */
export function chargesForShape(shape: RoomShape): number {
  return defaultActiveCharges(shape);
}
