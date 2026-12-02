import { describe, expect, it } from 'vitest';
import { effectiveBossSpeed, phaseForBoss } from '../../src/core/boss/bossPhases';
import {
  createRoomCombat,
  createRunState,
  updateRoomCombat,
  type Combatant,
} from '../../src/core/combat/RoomCombat';

function boss(overrides: Partial<Combatant> = {}): Combatant {
  return {
    id: 'boss',
    kind: 'boss',
    variant: 'wishiwashi',
    x: 0,
    y: 0,
    hp: 40,
    maxHp: 40,
    radius: 0.4,
    speed: 0.9,
    damage: 2,
    alive: true,
    ...overrides,
  };
}

describe('bossPhases', () => {
  it('usa el umbral exacto del 75% de HP', () => {
    expect(phaseForBoss(boss({ hp: 30 }))).toBe('solo');
    expect(phaseForBoss(boss({ hp: 29 }))).toBe('school');
  });

  it('aplica el multiplicador 1,1 solo en cardumen', () => {
    expect(effectiveBossSpeed(boss({ hp: 30 }))).toBeCloseTo(0.9);
    expect(effectiveBossSpeed(boss({ hp: 29 }))).toBeCloseTo(0.99);
  });

  it('los jefes sin fases mantienen su velocidad', () => {
    const pidgeot = boss({ variant: 'pidgeot', hp: 15, maxHp: 30, speed: 1.25 });
    expect(phaseForBoss(pidgeot)).toBe('solo');
    expect(effectiveBossSpeed(pidgeot)).toBe(1.25);
  });

  it('recalcula la fase desde hp / maxHp en cada lectura', () => {
    const target = boss();
    expect(phaseForBoss(target)).toBe('solo');
    target.hp = 29;
    expect(phaseForBoss(target)).toBe('school');
    target.hp = 30;
    expect(phaseForBoss(target)).toBe('solo');
  });

  it('no altera la velocidad de los enemigos normales', () => {
    const combat = createRoomCombat(
      'fase',
      [
        { id: 'boss', kind: 'boss', variant: 'wishiwashi', x: 0, y: 0 },
        { id: 'mob', kind: 'enemy', variant: 'wishiwashi', x: 2, y: 0 },
      ],
      false,
    );
    for (const enemy of combat.enemies) {
      enemy.hp = 29;
    }
    updateRoomCombat(createRunState(), combat, {
      deltaMs: 100,
      player: { x: 10, y: 0 },
      isWalkable: () => true,
      chargeReward: 1,
      seed: 1,
    });

    expect(combat.enemies[0]!.x).toBeCloseTo(0.099);
    expect(combat.enemies[1]!.x).toBeCloseTo(2.09);
  });
});
