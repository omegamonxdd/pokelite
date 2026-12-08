import { describe, expect, it } from 'vitest';
import {
  applyIncomingDamage,
  bombRewardSpawns,
  canExitRoom,
  chargesForShape,
  combatSpawns,
  createRoomCombat,
  createRunState,
  fireProjectile,
  getEnemyStats,
  getRoomLoot,
  grantActiveCharges,
  placeBomb,
  revealBombRewards,
  roomKey,
  updateRoomCombat,
  ACTIVE_CHARGE_MAX,
  STARTING_BOMBS,
  type BombRewardSpawn,
  type CombatantSpawn,
  type Projectile,
} from '@back/core/combat/RoomCombat';
import { totalHealth } from '@back/core/health/PlayerHealth';
import {
  BASE_STATS,
  rangeToProjectileLife,
  tearsToCooldownMs,
} from '@back/core/stats/baseStats';

const slime: CombatantSpawn = {
  id: 's:enemy-1',
  kind: 'enemy',
  variant: 'makuhita',
  x: 3,
  y: 3,
};

const trap: CombatantSpawn = {
  id: 's:trap-1',
  kind: 'trap',
  variant: 'spore-trap',
  x: 8,
  y: 8,
};

function combatWith(
  spawns: CombatantSpawn[],
  lockDoors = true,
  rewards: BombRewardSpawn[] = [],
) {
  return createRoomCombat(roomKey(1, 0), spawns, lockDoors, rewards);
}

function walkable(): boolean {
  return true;
}

const seed = 1;

describe('RoomCombat (Fase 6)', () => {
  it('extrae enemigos, jefes y trampas, ignorando decoración y spawn', () => {
    const spawns = combatSpawns([
      { id: 'spawn', type: 'playerSpawn', variant: 'isaac-test', x: 1, y: 1 },
      { id: 'rock', type: 'rock', variant: 'boulder', x: 2, y: 1 },
      { id: 'slime', type: 'enemy', variant: 'makuhita', x: 3, y: 1 },
      { id: 'boss', type: 'boss', variant: 'wishiwashi', x: 4, y: 1 },
      { id: 'trap', type: 'trap', variant: 'spore-trap', x: 5, y: 1 },
      { id: 'reward', type: 'bombReward', variant: 'potion', x: 6, y: 1 },
    ]);
    expect(spawns.map((spawn) => spawn.kind)).toEqual(['enemy', 'boss', 'trap']);
    expect(bombRewardSpawns([
      { id: 'reward', type: 'bombReward', variant: 'potion', x: 6, y: 1 },
    ])).toEqual([{ id: 'reward', variant: 'potion', x: 6, y: 1 }]);
    expect(getEnemyStats('wishiwashi').hp).toBe(40);
    expect(getEnemyStats('desconocido').hp).toBe(1);
  });

  it('cierra las puertas al entrar en una sala con enemigos', () => {
    const locked = combatWith([slime]);
    expect(locked.locked).toBe(true);
    expect(locked.cleared).toBe(false);
    expect(canExitRoom(locked)).toBe(false);

    expect(combatWith([slime], false).locked).toBe(false);
    const empty = combatWith([]);
    expect(empty.locked).toBe(false);
    expect(empty.cleared).toBe(true);
  });

  it('la bomba gasta una unidad y abre inmediatamente las puertas', () => {
    const run = createRunState();
    run.bombs = STARTING_BOMBS;
    const combat = combatWith([slime]);

    expect(placeBomb(run, combat)).toBe(true);
    expect(run.bombs).toBe(STARTING_BOMBS - 1);
    expect(combat.bombPlaced).toBe(true);
    expect(canExitRoom(combat)).toBe(true);
    expect(placeBomb(run, combat)).toBe(false);
    expect(run.bombs).toBe(STARTING_BOMBS - 1);

    run.bombs = 0;
    const other = combatWith([slime]);
    expect(placeBomb(run, other)).toBe(false);
  });

  it('el disparo tiene dirección normalizada y respeta la cadencia de disparo', () => {
    const run = createRunState({ stats: { ...BASE_STATS } });
    const combat = combatWith([]);
    expect(fireProjectile(run, combat, { x: 1, y: 1 }, { x: 3, y: 4 })).toMatchObject({
      vx: expect.closeTo(BASE_STATS.shotSpeed * 0.6, 4),
      vy: expect.closeTo(BASE_STATS.shotSpeed * 0.8, 4),
      life: expect.closeTo(BASE_STATS.range / BASE_STATS.shotSpeed, 4),
      damage: BASE_STATS.damage,
    });
    expect(combat.fireCooldown).toBeCloseTo(tearsToCooldownMs(run.stats.tears), 4);
    expect(combat.projectiles).toHaveLength(1);
    expect(fireProjectile(run, combat, { x: 1, y: 1 }, { x: 1, y: 0 })).toBeNull();

    updateRoomCombat(run, combat, {
      deltaMs: 200,
      player: { x: 1, y: 1 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    });
    expect(combat.fireCooldown).toBeLessThanOrEqual(0);
    expect(fireProjectile(run, combat, { x: 1, y: 1 }, { x: 0, y: 0 })).toMatchObject({
      vx: BASE_STATS.shotSpeed,
      vy: 0,
    });
  });

  it('el disparo aplica daño, velocidad, vida y cadencia desde las stats del run', () => {
    const run = createRunState({
      character: 'test',
      stats: { ...BASE_STATS, tears: 10, damage: 3, range: 12, shotSpeed: 12 },
    });
    const combat = combatWith([]);
    const projectile = fireProjectile(run, combat, { x: 1, y: 1 }, { x: 0, y: -1 });

    expect(projectile).toMatchObject({ vx: 0, vy: -12, life: 1, damage: 3 });
    expect(combat.fireCooldown).toBe(100);
    expect(fireProjectile(run, combat, { x: 1, y: 1 }, { x: 0, y: -1 })).toBeNull();

    updateRoomCombat(run, combat, {
      deltaMs: 99,
      player: { x: 1, y: 1 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    });
    expect(fireProjectile(run, combat, { x: 1, y: 1 }, { x: 0, y: -1 })).toBeNull();
    updateRoomCombat(run, combat, {
      deltaMs: 1,
      player: { x: 1, y: 1 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    });
    expect(fireProjectile(run, combat, { x: 1, y: 1 }, { x: 0, y: -1 })).not.toBeNull();
    expect(rangeToProjectileLife(12, 12)).toBe(1);
  });

  it('conserva el exceso de cooldown entre frames para no perder cadencia', () => {
    const run = createRunState();
    const combat = combatWith([]);
    const cooldown = tearsToCooldownMs(run.stats.tears);

    fireProjectile(run, combat, { x: 1, y: 1 }, { x: 1, y: 0 });
    updateRoomCombat(run, combat, {
      deltaMs: cooldown + 20,
      player: { x: 1, y: 1 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    });
    fireProjectile(run, combat, { x: 1, y: 1 }, { x: 1, y: 0 });
    expect(combat.fireCooldown).toBeCloseTo(cooldown - 20, 4);
  });

  it('no dispara dos veces al reanudar el fuego tras un rato sin disparar', () => {
    const run = createRunState({ stats: { ...BASE_STATS } });
    const combat = combatWith([]);
    const cooldown = tearsToCooldownMs(run.stats.tears);
    const options = {
      deltaMs: 1000 / 60,
      player: { x: 1, y: 1 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    };

    fireProjectile(run, combat, { x: 1, y: 1 }, { x: 1, y: 0 });
    // 2 segundos sin mantener ninguna flecha: el cooldown se queda muy negativo.
    for (let i = 0; i < 120; i += 1) {
      updateRoomCombat(run, combat, options);
    }

    // El primer toque dispara y debe aplicar una cadencia completa.
    expect(fireProjectile(run, combat, { x: 1, y: 1 }, { x: 1, y: 0 })).not.toBeNull();
    expect(combat.fireCooldown).toBeCloseTo(cooldown, 4);

    // Un frame después, con la tecla aún pulsada, no debe salir otro tiro.
    updateRoomCombat(run, combat, options);
    expect(fireProjectile(run, combat, { x: 1, y: 1 }, { x: 1, y: 0 })).toBeNull();

    // La cadencia se recupera al cumplirse el cooldown.
    for (let i = 0; i < 10; i += 1) {
      updateRoomCombat(run, combat, options);
    }
    expect(fireProjectile(run, combat, { x: 1, y: 1 }, { x: 1, y: 0 })).not.toBeNull();
  });

  it('conserva el orden de los proyectiles al compactar el array', () => {
    const run = createRunState();
    const combat = combatWith([]);
    const make = (id: string, x: number): Projectile => ({
      id, x, y: 3, vx: 0, vy: 0, life: 1, radius: 0.12, damage: 1,
    });
    combat.projectiles.push(make('p0', 1), make('p1', 2), make('p2', 3), make('p3', 4));
    combat.projectiles[2]!.life = 0;

    updateRoomCombat(run, combat, {
      deltaMs: 16,
      player: { x: 1, y: 3 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    });

    expect(combat.projectiles.map((projectile) => projectile.id)).toEqual(['p0', 'p1', 'p3']);
  });

  it('elimina el proyectil que impacta sin reordenar los supervivientes', () => {
    const run = createRunState();
    const combat = combatWith([{ ...slime, x: 2.5, y: 3 }]);
    combat.enemies[0]!.hp = 10;
    combat.enemies[0]!.radius = 0.6;
    const make = (id: string, x: number): Projectile => ({
      id, x, y: 3, vx: 0, vy: 0, life: 1, radius: 0.12, damage: 1,
    });
    combat.projectiles.push(make('p0', 1), make('p1', 2), make('p2', 4));

    updateRoomCombat(run, combat, {
      deltaMs: 0,
      player: { x: 1, y: 3 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    });

    expect(combat.enemies[0]!.hp).toBe(9);
    expect(combat.projectiles.map((projectile) => projectile.id)).toEqual(['p0', 'p2']);
  });

  it('comprueba las cinco muestras de colisión por eje en el mismo orden', () => {
    const run = createRunState();
    const combat = combatWith([slime]);
    combat.enemies[0]!.radius = 0.6;
    const calls: string[] = [];

    updateRoomCombat(run, combat, {
      deltaMs: 100,
      player: { x: 1, y: 3 },
      isWalkable: (x, y) => {
        calls.push(`${x},${y}`);
        return true;
      },
      chargeReward: 1,
      seed,
    });

    expect(calls).toEqual([
      '3,3', '2,2', '3,2', '2,4', '3,4',
      '3,3', '2,2', '3,2', '2,4', '3,4',
    ]);
    expect(combat.enemies[0]!.x).toBeCloseTo(2.87, 5);
  });

  it('reutiliza el resultado sin cambios sin alterar un despeje anterior', () => {
    const run = createRunState();
    const combat = combatWith([{ ...slime, x: 2.2, y: 3 }]);
    combat.enemies[0]!.hp = 1;
    const options = {
      player: { x: 1, y: 3 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    };

    fireProjectile(run, combat, { x: 1, y: 3 }, { x: 1, y: 0 });
    const cleared = updateRoomCombat(run, combat, { ...options, deltaMs: 100 });
    expect(cleared.roomCleared).toBe(true);
    expect(cleared.loot).not.toBeNull();

    const idle = updateRoomCombat(run, combat, { ...options, deltaMs: 0 });
    const idleAgain = updateRoomCombat(run, combat, { ...options, deltaMs: 0 });
    expect(idle).toBe(idleAgain);
    expect(idle).toMatchObject({
      roomCleared: false,
      chargesGained: 0,
      loot: null,
      damageTaken: 0,
      playerDead: false,
    });
    expect(cleared.roomCleared).toBe(true);
    expect(cleared.loot).not.toBeNull();
  });

  it('los enemigos avanzan hacia el jugador y el contacto hace daño con invulnerabilidad', () => {
    const run = createRunState();
    const combat = combatWith([slime]);
    const options = {
      player: { x: 1, y: 3 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    };

    updateRoomCombat(run, combat, { ...options, deltaMs: 100 });
    expect(combat.enemies[0]!.x).toBeLessThan(3);
    expect(totalHealth(run.health)).toBe(6);

    combat.enemies[0]!.x = 1;
    expect(updateRoomCombat(run, combat, { ...options, deltaMs: 100 }).damageTaken).toBe(1);
    expect(totalHealth(run.health)).toBe(5);
    expect(updateRoomCombat(run, combat, { ...options, deltaMs: 100 }).damageTaken).toBe(0);
  });

  it('el daño normal no usa el daño del JSON: cada golpe quita media vida', () => {
    const run = createRunState();
    const combat = combatWith([
      { id: 's:boss-1', kind: 'boss', variant: 'wishiwashi', x: 1, y: 3 },
    ]);
    const result = updateRoomCombat(run, combat, {
      deltaMs: 100,
      player: { x: 1, y: 3 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
      floor: 1,
    });
    expect(result.damageTaken).toBe(1);
    expect(totalHealth(run.health)).toBe(5);
  });

  it('en difícil el piso 7 sube el daño normal a un corazón', () => {
    const cases = [
      { hard: false, floor: 1, expected: 1 },
      { hard: false, floor: 7, expected: 1 },
      { hard: true, floor: 1, expected: 1 },
      { hard: true, floor: 6, expected: 1 },
      { hard: true, floor: 7, expected: 2 },
      { hard: true, floor: 9, expected: 2 },
    ];
    for (const { hard, floor, expected } of cases) {
      const run = createRunState({ hard });
      const combat = combatWith([{ ...slime, x: 1, y: 3 }]);
      const result = updateRoomCombat(run, combat, {
        deltaMs: 100,
        player: { x: 1, y: 3 },
        isWalkable: walkable,
        chargeReward: 1,
        seed,
        floor,
      });
      expect(result.damageTaken).toBe(expected);
    }
  });

  it('el daño especial usa su propia cantidad e ignora dificultad y piso', () => {
    const run = createRunState({ hard: true });
    const combat = combatWith([slime]);
    const result = applyIncomingDamage(run, combat, { kind: 'special', halves: 3 }, 7);
    expect(result).toEqual({ damage: 3, dead: false });
    expect(totalHealth(run.health)).toBe(3);

    run.invulnerableMs = 0;
    const ignored = applyIncomingDamage(run, combat, { kind: 'special', halves: -5 }, 7);
    expect(ignored.damage).toBe(0);
  });

  it('despejar la sala abre puertas y entrega cargas una sola vez', () => {
    const run = createRunState();
    const combat = combatWith([{ ...slime, x: 2.2, y: 3 }]);
    combat.enemies[0]!.hp = 1;
    const options = {
      player: { x: 1, y: 3 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    };

    fireProjectile(run, combat, { x: 1, y: 3 }, { x: 1, y: 0 });
    const result = updateRoomCombat(run, combat, { ...options, deltaMs: 100 });

    expect(result.roomCleared).toBe(true);
    expect(result.chargesGained).toBe(1);
    expect(run.activeCharges).toBe(1);
    expect(combat.cleared).toBe(true);
    expect(canExitRoom(combat)).toBe(true);
    expect(getRoomLoot(run, combat.key).lootRolled).toBe(true);

    const repeat = updateRoomCombat(run, combat, { ...options, deltaMs: 100 });
    expect(repeat.chargesGained).toBe(0);
    expect(run.activeCharges).toBe(1);
  });

  it('la sala de jefe da cargas pero no genera botín genérico', () => {
    const run = createRunState();
    const combat = combatWith([
      { id: 's:boss-1', kind: 'boss', variant: 'wishiwashi', x: 2, y: 3 },
    ]);
    combat.enemies[0]!.hp = 1;
    const options = {
      player: { x: 1, y: 3 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
      lootEnabled: false,
    };

    fireProjectile(run, combat, { x: 1, y: 3 }, { x: 1, y: 0 });
    const result = updateRoomCombat(run, combat, { ...options, deltaMs: 100 });

    expect(result.roomCleared).toBe(true);
    expect(result.chargesGained).toBe(1);
    expect(result.loot).toBeNull();
    expect(getRoomLoot(run, combat.key).lootRolled).toBe(false);
    expect(combat.cleared).toBe(true);
  });

  it('las salas 2x2 y L dan dos cargas; el total se topa en 6', () => {
    expect(chargesForShape('1x1')).toBe(1);
    expect(chargesForShape('2x1')).toBe(1);
    expect(chargesForShape('2x2')).toBe(2);
    expect(chargesForShape('L')).toBe(2);

    const run = createRunState();
    expect(grantActiveCharges(run, 10)).toBe(ACTIVE_CHARGE_MAX);
    expect(run.activeCharges).toBe(ACTIVE_CHARGE_MAX);
    expect(grantActiveCharges(run, -99)).toBe(-ACTIVE_CHARGE_MAX);
    expect(run.activeCharges).toBe(0);
  });

  it('una sala sin combatientes entrega su carga al entrar', () => {
    const run = createRunState();
    const combat = combatWith([]);
    const result = updateRoomCombat(run, combat, {
      deltaMs: 0,
      player: { x: 1, y: 1 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    });
    expect(result.roomCleared).toBe(true);
    expect(result.chargesGained).toBe(1);
    expect(getRoomLoot(run, combat.key).lootRolled).toBe(false);
  });
});

describe('RoomCombat (Fase 7)', () => {
  it('las trampas no cierran puertas ni cuentan para despejar la sala', () => {
    const run = createRunState();
    const trapOnly = combatWith([{ ...trap, x: 2.2, y: 3 }]);
    expect(trapOnly.locked).toBe(false);
    expect(trapOnly.cleared).toBe(true);
    expect(canExitRoom(trapOnly)).toBe(true);

    const trapResult = updateRoomCombat(run, trapOnly, {
      deltaMs: 0,
      player: { x: 2.2, y: 3 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    });
    expect(trapResult.chargesGained).toBe(0);
    expect(trapResult.damageTaken).toBe(1);
    expect(trapOnly.enemies[0]!.alive).toBe(true);

    const mixed = combatWith([{ ...slime, x: 2.2, y: 3 }, trap]);
    mixed.enemies[0]!.hp = 1;
    expect(mixed.locked).toBe(true);
    fireProjectile(run, mixed, { x: 1, y: 3 }, { x: 1, y: 0 });
    const cleared = updateRoomCombat(run, mixed, {
      deltaMs: 100,
      player: { x: 1, y: 3 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    });
    expect(cleared.roomCleared).toBe(true);
    expect(mixed.cleared).toBe(true);
    expect(canExitRoom(mixed)).toBe(true);
    expect(mixed.enemies.filter((enemy) => enemy.alive).map((enemy) => enemy.kind)).toEqual([
      'trap',
    ]);
  });

  it('la bomba revela las recompensas ocultas una sola vez al detonar', () => {
    const run = createRunState();
    run.bombs = STARTING_BOMBS;
    run.health.red = 2;
    const combat = combatWith([slime], true, [
      { id: 'r:potion', variant: 'potion', x: 5, y: 4 },
      { id: 'r:charge', variant: 'active-charge', x: 9, y: 4 },
    ]);
    expect(combat.bombRewards.map((reward) => reward.collected)).toEqual([false, false]);

    expect(placeBomb(run, combat)).toBe(true);
    // Plantar la bomba no entrega nada: el botín se canjea al detonar.
    expect(combat.bombRewards.every((reward) => !reward.collected)).toBe(true);
    expect(run.health.red).toBe(2);
    expect(run.activeCharges).toBe(0);

    expect(revealBombRewards(run, combat)).toBe(2);
    expect(run.health.red).toBe(4);
    expect(run.activeCharges).toBe(1);
    expect(run.bombs).toBe(STARTING_BOMBS - 1);
    expect(combat.bombRewards.every((reward) => reward.collected)).toBe(true);

    expect(revealBombRewards(run, combat)).toBe(0);
    expect(placeBomb(run, combat)).toBe(false);
    expect(run.health.red).toBe(4);
    expect(run.activeCharges).toBe(1);
  });

  it('una recompensa de Poké Ball devuelve la bomba gastada al detonar', () => {
    const run = createRunState();
    run.bombs = STARTING_BOMBS;
    const combat = combatWith([], false, [
      { id: 'r:ball', variant: 'poke-ball', x: 5, y: 4 },
    ]);
    expect(placeBomb(run, combat)).toBe(true);
    expect(revealBombRewards(run, combat)).toBe(1);
    expect(run.bombs).toBe(STARTING_BOMBS);
    expect(combat.bombRewards[0]!.collected).toBe(true);
  });
});

describe('RoomCombat (arquetipos de enemigo)', () => {
  it('Makuhita es cuerpo a cuerpo con 16 de vida y sin ataques especiales', () => {
    const stats = getEnemyStats('makuhita');
    expect(stats).toMatchObject({ hp: 16, behavior: 'melee' });
    expect(stats.attack).toBeUndefined();
    expect(stats.summon).toBeUndefined();

    const combat = combatWith([{ ...slime, x: 4, y: 4 }]);
    expect(combat.enemies[0]).toMatchObject({
      variant: 'makuhita',
      behavior: 'melee',
      hp: 16,
      alive: true,
    });
    expect(combat.enemies[0]!.attack).toBeUndefined();
    expect(combat.enemies[0]!.summon).toBeUndefined();
  });

  it('el enemigo de rango se detiene y dispara proyectiles que dañan al jugador', () => {
    const run = createRunState();
    const combat = combatWith([{ ...slime, x: 3, y: 3 }]);
    const shooter = combat.enemies[0]!;
    shooter.behavior = 'ranged';
    shooter.attack = { cooldownMs: 500, range: 5, projectileSpeed: 4, radius: 0.14 };
    shooter.attackCooldownMs = 0;

    const options = {
      deltaMs: 100,
      player: { x: 0, y: 3 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    };
    updateRoomCombat(run, combat, options);
    expect(combat.enemyProjectiles).toHaveLength(1);
    expect(shooter.x).toBeCloseTo(3);

    const projectile = combat.enemyProjectiles[0]!;
    projectile.x = 0;
    projectile.y = 3;
    projectile.vx = 0;
    projectile.vy = 0;
    const hit = updateRoomCombat(run, combat, { ...options, deltaMs: 16 });
    expect(hit.damageTaken).toBe(1);
    expect(totalHealth(run.health)).toBe(5);
    expect(combat.enemyProjectiles).toHaveLength(0);
  });

  it('el invocador crea una cría y respeta su límite de vivos', () => {
    const run = createRunState();
    const combat = combatWith([{ ...slime, x: 3, y: 3 }]);
    const summoner = combat.enemies[0]!;
    summoner.behavior = 'summoner';
    summoner.summon = {
      variant: 'makuhita',
      cooldownMs: 500,
      range: 5,
      maxAlive: 1,
    };
    summoner.summonCooldownMs = 0;

    const options = {
      deltaMs: 100,
      player: { x: 2, y: 3 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
    };
    updateRoomCombat(run, combat, options);
    expect(combat.enemies).toHaveLength(2);
    expect(combat.enemies[1]).toMatchObject({
      variant: 'makuhita',
      behavior: 'melee',
      alive: true,
    });

    // La cría cuenta para el máximo: no aparece una tercera.
    updateRoomCombat(run, combat, options);
    expect(combat.enemies).toHaveLength(2);
  });

  it('rodea una roca que bloquea el camino recto sin entrar en ella', () => {
    const run = createRunState();
    const combat = combatWith([slime]);
    const enemy = combat.enemies[0]!;
    enemy.x = 2;
    enemy.y = 2;
    enemy.speed = 10;

    const blocked = new Set(['3,2']);
    const isWalkable = (x: number, y: number): boolean => !blocked.has(`${x},${y}`);
    updateRoomCombat(run, combat, {
      deltaMs: 100,
      player: { x: 5, y: 2 },
      isWalkable,
      chargeReward: 1,
      seed,
    });

    expect(enemy.x).toBeCloseTo(2);
    expect(enemy.y).not.toBeCloseTo(2);
    expect(blocked.has(`${Math.round(enemy.x)},${Math.round(enemy.y)}`)).toBe(false);
  });
});

describe('RoomCombat (botín de sala)', () => {
  it('entrega el botín una sola vez y en la posición indicada', () => {
    const run = createRunState({ luck: 10 });
    const combat = combatWith([{ ...slime, x: 2.2, y: 3 }]);
    combat.enemies[0]!.hp = 1;
    const options = {
      player: { x: 1, y: 3 },
      isWalkable: walkable,
      chargeReward: 1,
      seed,
      rewardPosition: { x: 7, y: 4 },
    };

    fireProjectile(run, combat, { x: 1, y: 3 }, { x: 1, y: 0 });
    const result = updateRoomCombat(run, combat, { ...options, deltaMs: 100 });
    const state = getRoomLoot(run, combat.key);
    expect(state.lootRolled).toBe(true);
    expect(state.loot).toHaveLength(result.loot ? 1 : 0);
    if (result.loot) {
      expect(result.loot).toMatchObject({ x: 7, y: 4, collected: false });
    }

    const repeat = updateRoomCombat(run, combat, { ...options, deltaMs: 100 });
    expect(repeat.loot).toBeNull();
    expect(state.loot).toHaveLength(result.loot ? 1 : 0);
  });

  it('los disparos cortan la hierba alta y la recuerdan en la run', () => {
    const run = createRunState();
    const combat = combatWith([]);
    const options = {
      player: { x: 1, y: 1 },
      isWalkable: (x: number, y: number) => !(x === 2 && y === 1),
      chargeReward: 1,
      seed,
      tallGrass: [{ id: 'grass-1', x: 2, y: 1 }],
    };

    fireProjectile(run, combat, { x: 0.5, y: 1 }, { x: 1, y: 0 });
    const result = updateRoomCombat(run, combat, { ...options, deltaMs: 100 });
    expect(result.brokenGrassIds).toEqual(['grass-1']);
    expect(run.brokenGrass.get(combat.key)).toEqual(['grass-1']);
    expect(combat.projectiles).toHaveLength(0);
    const loot = getRoomLoot(run, combat.key);
    expect(loot.loot).toHaveLength(result.grassDrops.length);

    // La hoja ya cortada no vuelve a bloquear ni a soltar botín.
    const repeat = updateRoomCombat(run, combat, { ...options, deltaMs: 100 });
    expect(repeat.brokenGrassIds).toEqual([]);
    expect(loot.loot).toHaveLength(result.grassDrops.length);
  });

  it('guarda la suerte y el modo difícil en la run', () => {
    const run = createRunState({ luck: -5, hard: true });
    expect(run.luck).toBe(-5);
    expect(run.stats.luck).toBe(-5);
    expect(run.hard).toBe(true);
    expect(totalHealth(run.health)).toBe(6);
  });
});
