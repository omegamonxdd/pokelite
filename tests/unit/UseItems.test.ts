import { describe, expect, it } from 'vitest';
import { MAX_TOTAL_HEALTH } from '../../src/core/health/PlayerHealth';
import {
  ACTIVE_CHARGE_MAX,
  createRoomCombat,
  createRunState,
  grantActiveCharges,
  roomKey,
  useActiveItem,
  useCard,
  type CombatantSpawn,
} from '../../src/core/combat/RoomCombat';

const enemies: CombatantSpawn[] = [
  { id: 's:e1', kind: 'enemy', variant: 'slime-l1', x: 3, y: 3 },
  { id: 's:e2', kind: 'enemy', variant: 'slime-l1', x: 5, y: 5 },
];

function combat() {
  const room = createRoomCombat(roomKey(1, 0), enemies, true);
  room.enemies.forEach((enemy) => {
    enemy.hp = 2;
  });
  return room;
}

describe('useActiveItem / useCard', () => {
  it('el activo exige las seis cargas, las gasta y daña a los vivos', () => {
    const run = createRunState();
    const room = combat();
    expect(useActiveItem(run, room).ok).toBe(false);
    expect(room.enemies.every((enemy) => enemy.hp === 2)).toBe(true);

    grantActiveCharges(run, ACTIVE_CHARGE_MAX);
    const result = useActiveItem(run, room);
    expect(result).toMatchObject({ ok: true, enemiesHit: 2 });
    expect(result.message).toContain('NECRONOMICON');
    expect(run.activeCharges).toBe(0);
    expect(room.enemies.every((enemy) => !enemy.alive)).toBe(true);
  });

  it('la carta consume una y cura media vida antes que dar cargas', () => {
    const run = createRunState();
    const room = combat();
    expect(useCard(run, room).ok).toBe(false);
    expect(run.cards).toBe(0);

    run.cards = 2;
    run.health.red = 1;
    const healed = useCard(run, room);
    expect(healed).toMatchObject({ ok: true, healed: 1 });
    expect(run.cards).toBe(1);
    expect(run.health.red).toBe(2);

    run.health.red = run.health.maxRed;
    run.health.soul = MAX_TOTAL_HEALTH - run.health.maxRed;
    const charged = useCard(run, room);
    expect(charged).toMatchObject({ ok: true, charges: 1 });
    expect(run.cards).toBe(0);
    expect(run.activeCharges).toBe(1);
  });
});
