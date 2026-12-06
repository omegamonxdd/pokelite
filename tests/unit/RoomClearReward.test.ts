import { describe, expect, it } from 'vitest';
import { createRunState } from '@back/core/combat/RoomCombat';
import { createHealth } from '@back/core/health/PlayerHealth';
import { SeededRng } from '@back/core/rng/SeededRng';
import {
  applyLootPickup,
  clampLuck,
  collectLootAt,
  createRoomLoot,
  grantRoomClearLoot,
  lootTypeForRoll,
  rollRoomClearLoot,
  rollTallGrassDrop,
  tallGrassDropForRoll,
  type LootPickup,
  type RewardTarget,
} from '@back/core/loot/RoomClearReward';

function rngWith(values: number[], chances: boolean[] = []): SeededRng {
  let next = 0;
  let chance = 0;
  return {
    next: () => values[next++] ?? 0,
    chance: () => chances[chance++] ?? false,
    int: (min: number) => min,
    pick: (items: readonly unknown[]) => items[0],
  } as unknown as SeededRng;
}

function target(): RewardTarget {
  const run = createRunState();
  run.health.red = 2;
  return run;
}

describe('RoomClearReward (Fase 9)', () => {
  it('la suerte de sala se clampa entre 0 y 10', () => {
    expect(clampLuck(-4)).toBe(0);
    expect(clampLuck(0)).toBe(0);
    expect(clampLuck(5.5)).toBe(5.5);
    expect(clampLuck(99)).toBe(10);
    expect(clampLuck(Number.NaN)).toBe(0);
  });

  it('clasifica el roll con los umbrales fijos', () => {
    expect(lootTypeForRoll(0.21)).toBe('nothing');
    expect(lootTypeForRoll(0.22)).toBe('card');
    expect(lootTypeForRoll(0.299)).toBe('card');
    expect(lootTypeForRoll(0.3)).toBe('coin');
    expect(lootTypeForRoll(0.45)).toBe('heart');
    expect(lootTypeForRoll(0.6)).toBe('key');
    expect(lootTypeForRoll(0.8)).toBe('bomb');
    expect(lootTypeForRoll(0.95)).toBe('chest');
    expect(lootTypeForRoll(1.5)).toBe('chest');
  });

  it('la hierba alta reparte 2,5 % corazón, 5 % moneda y 1 % corazón azul', () => {
    expect(tallGrassDropForRoll(0)).toBe('heart');
    expect(tallGrassDropForRoll(0.024)).toBe('heart');
    expect(tallGrassDropForRoll(0.025)).toBe('coin');
    expect(tallGrassDropForRoll(0.074)).toBe('coin');
    expect(tallGrassDropForRoll(0.075)).toBe('soulHeart');
    expect(tallGrassDropForRoll(0.084)).toBe('soulHeart');
    expect(tallGrassDropForRoll(0.085)).toBeNull();
    expect(tallGrassDropForRoll(Number.NaN)).toBeNull();
    expect(rollTallGrassDrop(7, '1:0', 'grass-1')).toBe(
      rollTallGrassDrop(7, '1:0', 'grass-1'),
    );
  });

  it('el roll base suma dos uniformes escalados por la suerte', () => {
    expect(rollRoomClearLoot(0, false, rngWith([0.1, 0.1]))).toBe('nothing');
    expect(rollRoomClearLoot(0, false, rngWith([0, 0.5]))).toBe('heart');
    // Con suerte 10 los dos floats se suman: 0.9 + 0.9 = 1.8 -> cofre.
    expect(rollRoomClearLoot(10, false, rngWith([0.9, 0.9]))).toBe('chest');
    // Perfection queda clampado igual: 100 no supera el rango de 10.
    expect(rollRoomClearLoot(100, false, rngWith([0.9, 0.9]))).toBe('chest');
  });

  it('Hard elimina un tercio de los corazones y no toca otros botines', () => {
    expect(rollRoomClearLoot(0, true, rngWith([0, 0.5], [true]))).toBe('nothing');
    expect(rollRoomClearLoot(0, true, rngWith([0, 0.5], [false]))).toBe('heart');
    expect(rollRoomClearLoot(10, true, rngWith([0.9, 0.9], [true]))).toBe('chest');
  });

  it('la distribución coincide con la tabla a suerte 0 y 10', () => {
    const sample = (luck: number) => {
      const rng = new SeededRng(2026);
      let nothing = 0;
      let chest = 0;
      const total = 20000;
      for (let index = 0; index < total; index += 1) {
        const type = rollRoomClearLoot(luck, false, rng);
        if (type === 'nothing') nothing += 1;
        if (type === 'chest') chest += 1;
      }
      return { nothing: nothing / total, chest: chest / total };
    };

    const low = sample(0);
    expect(low.nothing).toBeCloseTo(0.22, 1);
    expect(low.chest).toBeCloseTo(0.05, 1);

    const high = sample(10);
    expect(high.nothing).toBeCloseTo(0.024, 1);
    expect(high.chest).toBeCloseTo(0.549, 1);
  });

  it('tira una sola vez por sala con seed determinista', () => {
    const room = createRoomLoot('1:7');
    const options = { seed: 5, luck: 10, hard: false, position: { x: 7, y: 4 } };
    const first = grantRoomClearLoot(room, options);
    expect(room.lootRolled).toBe(true);
    expect(grantRoomClearLoot(room, options)).toBeNull();
    expect(room.loot).toHaveLength(first ? 1 : 0);

    const other = createRoomLoot('1:7');
    expect(grantRoomClearLoot(other, options)?.type).toBe(first?.type);
  });

  it('recoger un pickup aplica el efecto una sola vez', () => {
    const lootTarget = target();
    const pickup: LootPickup = {
      id: '1:7:loot',
      type: 'coin',
      x: 7,
      y: 4,
      collected: false,
    };
    const room = createRoomLoot('1:7');
    room.loot.push(pickup);
    const coins = lootTarget.coins;

    expect(collectLootAt(lootTarget, room, { x: 7, y: 4 })).toEqual([
      { type: 'coin', label: 'MONEDA' },
    ]);
    expect(lootTarget.coins).toBe(coins + 1);
    expect(collectLootAt(lootTarget, room, { x: 7, y: 4 })).toEqual([]);
    expect(applyLootPickup(lootTarget, pickup)).toBeNull();
    expect(lootTarget.coins).toBe(coins + 1);
  });

  it('el cofre entrega su contenido y el corazón cura medias vidas', () => {
    const lootTarget = target();
    const chest: LootPickup = {
      id: 'c', type: 'chest', content: 'key', x: 1, y: 1, collected: false,
    };
    expect(applyLootPickup(lootTarget, chest)).toEqual({ type: 'key', label: 'LLAVE' });
    expect(lootTarget.keys).toBe(1);

    const heart: LootPickup = {
      id: 'h', type: 'heart', x: 1, y: 1, collected: false,
    };
    applyLootPickup(lootTarget, heart);
    expect(lootTarget.health.red).toBe(4);

    lootTarget.health = createHealth();
    lootTarget.health.red = lootTarget.health.maxRed;
    const wasted: LootPickup = {
      id: 'h2', type: 'heart', x: 1, y: 1, collected: false,
    };
    applyLootPickup(lootTarget, wasted);
    expect(lootTarget.health.red).toBe(lootTarget.health.maxRed);
    expect(lootTarget.health.soul).toBe(0);
  });
});
