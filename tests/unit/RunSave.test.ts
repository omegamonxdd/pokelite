import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createRoomCombat,
  createRunState,
  roomKey,
  type CombatantSpawn,
} from '@back/core/combat/RoomCombat';
import {
  deserializeRunState,
  isSerializedRunState,
  newRunSeed,
  parseSeedText,
  serializeRunState,
} from '@back/core/save/RunSave';

const slime: CombatantSpawn = {
  id: 's:enemy-1',
  kind: 'enemy',
  variant: 'makuhita',
  x: 3,
  y: 3,
};

function fixture() {
  const run = createRunState({ character: 'test', hard: true });
  run.health.red = 2;
  run.health.soul = 3;
  run.health.eternal = 1;
  run.bombs = 7;
  run.coins = 4;
  run.keys = 2;
  run.cards = 1;
  run.trinket = 'berry';
  run.activeCharges = 5;
  run.nextProjectileId = 19;
  run.elapsedMs = 169_000;
  run.score = 30_650;
  run.stats.luck = 6;
  const key = roomKey(1, 4);
  run.items = ['1', '2'];
  run.usedBossIds = ['wishiwashi', 'pidgeot'];
  run.itemTaken.set(key, '1');
  run.pedestals.set(key, '2');
  run.brokenRocks.set(key, ['rock-1']);
  run.brokenGrass.set(key, ['grass-1']);
  run.revealedSecrets.add('8,7');

  const combat = createRoomCombat(
    key,
    [slime],
    true,
    [{ id: 's:reward-1', variant: 'potion', x: 2, y: 2 }],
  );
  const enemy = combat.enemies[0]!;
  enemy.hp = 1;
  enemy.alive = false;
  combat.locked = false;
  combat.cleared = true;
  combat.rewarded = true;
  combat.bombPlaced = true;
  combat.bombRewards[0]!.collected = true;
  combat.projectiles.push({
    id: 'vuelo',
    x: 1,
    y: 1,
    vx: 1,
    vy: 0,
    life: 1,
    radius: 0.1,
    damage: 1,
  });
  run.rooms.set(key, combat);
  run.loot.set(key, {
    key,
    loot: [
      { id: 's:loot-1', type: 'coin', x: 4, y: 4, collected: false },
      {
        id: 's:loot-2',
        type: 'chest',
        chestType: 'gimmighoul-gold',
        opened: true,
        itemId: '2',
        x: 5,
        y: 4,
        collected: false,
      },
    ],
    lootRolled: true,
  });
  return { run, key };
}

describe('parseSeedText', () => {
  it('acepta números enteros de hasta seis cifras, incluido 0', () => {
    expect(parseSeedText('777')).toBe(777);
    expect(parseSeedText('0')).toBe(0);
    expect(parseSeedText('999999')).toBe(999999);
    expect(parseSeedText(' 42 ')).toBe(42);
  });

  it('rechaza texto, vacío y valores fuera de rango', () => {
    expect(parseSeedText('')).toBeUndefined();
    expect(parseSeedText('abc')).toBeUndefined();
    expect(parseSeedText('1000000')).toBeUndefined();
    expect(parseSeedText('-1')).toBeUndefined();
  });
});

describe('newRunSeed', () => {
  it('misma entropía produce la misma seed', () => {
    expect(newRunSeed(777)).toBe(777);
    expect(newRunSeed(12_345_678)).toBe(345678);
    expect(newRunSeed(0)).toBe(0);
  });

  it('sanea valores negativos, fraccionarios y fuera de rango', () => {
    expect(newRunSeed(-12_345_678)).toBe(345678);
    expect(newRunSeed(777.9)).toBe(777);
    expect(newRunSeed(1_000_001)).toBe(1);
    expect(newRunSeed(Number.POSITIVE_INFINITY)).toBe(0);
    expect(newRunSeed(Number.NaN)).toBe(0);
  });

  it('REINTENTAR no reenvía la seed de la run muerta', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/front/scenes/DeathScene.ts'),
      'utf8',
    );
    const start = source.indexOf("if (action === 'newGame')");
    const retry = source.slice(start, source.indexOf('return;', start));
    expect(retry).not.toContain('seed:');
    expect(retry).toContain('mode:');
    expect(retry).toContain('slot: this.runInfo.slot');
  });
});

describe('serializeRunState / deserializeRunState', () => {
  it('guarda y restaura vida, recursos, sala, visitadas, enemigos y botín', () => {
    const { run, key } = fixture();
    const saved = serializeRunState(run, {
      seed: 5,
      character: 'test',
      floor: 1,
      currentRoom: 2,
      visitedRooms: new Set([0, 2]),
    });
    expect(saved.health).toMatchObject({ red: 2, soul: 3, eternal: 1 });
    expect(saved).toMatchObject({
      seed: 5,
      floor: 1,
      currentRoom: 2,
      hard: true,
      bombs: 7,
      coins: 4,
      keys: 2,
      cards: 1,
      trinket: 'berry',
      activeCharges: 5,
      nextProjectileId: 19,
      elapsedMs: 169_000,
      score: 30_650,
    });
    expect(saved.items).toEqual(['1', '2']);
    expect(saved.usedBossIds).toEqual(['wishiwashi', 'pidgeot']);
    expect(saved.itemTaken).toEqual([{ key, itemId: '1' }]);
    expect(saved.pedestals).toEqual([{ key, itemId: '2' }]);
    expect(saved.brokenRocks).toEqual([{ key, ids: ['rock-1'] }]);
    expect(saved.brokenGrass).toEqual([{ key, ids: ['grass-1'] }]);
    expect(saved.revealedSecrets).toEqual(['8,7']);
    expect(saved.rooms[0]?.enemies[0]).toMatchObject({ hp: 1, alive: false });
    expect(saved.rooms[0]?.bombRewards[0]?.collected).toBe(true);
    expect(saved.rooms[0]).not.toHaveProperty('projectiles');
    expect(saved.loot[0]?.lootRolled).toBe(true);

    const restored = deserializeRunState(JSON.parse(JSON.stringify(saved)));
    expect(restored).not.toBeNull();
    expect(restored!.run.health).toEqual(saved.health);
    expect(restored!.run.stats).toEqual(saved.stats);
    expect(restored!.run.hard).toBe(true);
    expect(restored!.run.bombs).toBe(7);
    expect(restored!.run.trinket).toBe('berry');
    expect(restored!.run.activeCharges).toBe(5);
    expect(restored!.run.nextProjectileId).toBe(19);
    expect(restored!.run.elapsedMs).toBe(169_000);
    expect(restored!.run.score).toBe(30_650);
    expect(restored!.run.rooms.get(key)?.enemies[0]).toMatchObject({
      hp: 1,
      alive: false,
      behavior: 'melee',
    });
    expect(restored!.run.rooms.get(key)?.projectiles).toEqual([]);
    expect(restored!.run.rooms.get(key)?.enemyProjectiles).toEqual([]);
    expect(restored!.run.rooms.get(key)?.nextEnemyProjectileId).toBe(1);
    expect(restored!.run.rooms.get(key)?.fireCooldown).toBe(0);
    expect(restored!.run.loot.get(key)?.lootRolled).toBe(true);
    expect(restored!.run.loot.get(key)?.loot[1]).toMatchObject({
      type: 'chest',
      chestType: 'gimmighoul-gold',
      opened: true,
      itemId: '2',
    });
    expect(restored!.run.items).toEqual(['1', '2']);
    expect(restored!.run.usedBossIds).toEqual(['wishiwashi', 'pidgeot']);
    expect(restored!.run.itemTaken.get(key)).toBe('1');
    expect(restored!.run.pedestals.get(key)).toBe('2');
    expect(restored!.run.brokenRocks.get(key)).toEqual(['rock-1']);
    expect(restored!.run.brokenGrass.get(key)).toEqual(['grass-1']);
    expect([...restored!.run.revealedSecrets]).toEqual(['8,7']);
    expect(restored!.floor).toBe(1);
    expect(restored!.currentRoom).toBe(2);
    expect([...restored!.visitedRooms].sort()).toEqual([0, 2]);

    // El alias de suerte sigue apuntando a `stats`.
    restored!.run.luck = 8;
    expect(restored!.run.stats.luck).toBe(8);
  });

  it('acepta el sexto piso como final de la run', () => {
    const { run } = fixture();
    const saved = serializeRunState(run, {
      seed: 1,
      character: 'test',
      floor: 6,
      currentRoom: 0,
      visitedRooms: new Set([0]),
    });
    expect(deserializeRunState(saved)!.floor).toBe(6);
  });

  it('rechaza guardados corruptos o de otra versión', () => {
    expect(isSerializedRunState({})).toBe(false);
    expect(deserializeRunState(null)).toBeNull();
    expect(deserializeRunState({ version: 99, rooms: [], loot: [] })).toBeNull();
  });

  it('sanea valores fuera de rango en vez de propagarlos', () => {
    const { run } = fixture();
    const saved = serializeRunState(run, {
      seed: 5,
      character: 'test',
      floor: 2,
      currentRoom: 0,
      visitedRooms: new Set([0]),
    });
    const restored = deserializeRunState({
      ...saved,
      floor: 99,
      health: { ...saved.health, red: -5, soul: 999, maxRed: 0 },
      bombs: -3,
      cards: 1e9,
      activeCharges: 42,
    });
    expect(restored!.floor).toBe(6);
    expect(restored!.run.health.red).toBe(0);
    expect(restored!.run.health.soul).toBeGreaterThanOrEqual(0);
    expect(restored!.run.bombs).toBe(0);
    expect(restored!.run.cards).toBe(999);
    expect(restored!.run.activeCharges).toBe(6);
  });
});
