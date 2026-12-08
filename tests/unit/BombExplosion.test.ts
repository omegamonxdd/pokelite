import { describe, expect, it } from 'vitest';
import { explodeBomb } from '@back/core/combat/bombExplosion';
import { createRoomCombat, createRunState } from '@back/core/combat/RoomCombat';
import { breakRocks, type RoomView } from '@back/core/rooms/RoomView';

const combatWithEnemies = () =>
  createRoomCombat(
    '1:7',
    [
      { id: 'near', kind: 'enemy', variant: 'makuhita', x: 5, y: 5 },
      { id: 'far', kind: 'enemy', variant: 'makuhita', x: 12, y: 8 },
    ],
    true,
  );

describe('explodeBomb', () => {
  it('daña con stats.damage solo a los enemigos del radio', () => {
    const run = createRunState();
    run.stats.damage = 2;
    const combat = combatWithEnemies();
    combat.enemies.forEach((enemy) => {
      enemy.hp = 2;
    });
    const result = explodeBomb(run, combat, { x: 5, y: 5 });

    expect(result.enemyIds).toEqual(['near']);
    expect(result.enemyHits[0]).toMatchObject({ id: 'near', hp: 0, alive: false });
    expect(combat.enemies[1]).toMatchObject({ hp: 2, alive: true });
    expect(combat.bombPlaced).toBe(true);
    expect(combat.locked).toBe(false);
  });

  it('registra rocas rotas y revela una sala secreta adyacente', () => {
    const run = createRunState();
    const combat = combatWithEnemies();
    const result = explodeBomb(run, combat, { x: 14, y: 4 }, {
      rocks: [
        { id: 'rock-1', x: 14, y: 4 },
        { id: 'rock-lejos', x: 4, y: 4 },
      ],
      roomCells: [{ x: 7, y: 7 }],
      secretCells: [{ x: 8, y: 7 }, { x: 14, y: 14 }],
    });

    expect(result.brokenRockIds).toEqual(['rock-1']);
    expect(run.brokenRocks.get('1:7')).toEqual(['rock-1']);
    expect(result.revealedSecretCells).toEqual([{ x: 8, y: 7 }]);
    expect([...run.revealedSecrets]).toEqual(['8,7']);

    const repeat = explodeBomb(run, combat, { x: 14, y: 4 }, {
      rocks: [{ id: 'rock-1', x: 14, y: 4 }],
      roomCells: [{ x: 7, y: 7 }],
      secretCells: [{ x: 8, y: 7 }],
    });
    expect(repeat.brokenRockIds).toEqual([]);
    expect(repeat.revealedSecretCells).toEqual([]);
  });

  it('una bomba lejos del centro del muro no abre la secreta', () => {
    const run = createRunState();
    const combat = combatWithEnemies();
    const result = explodeBomb(run, combat, { x: 7, y: 4 }, {
      roomCells: [{ x: 7, y: 7 }],
      secretCells: [{ x: 8, y: 7 }],
    });
    expect(result.revealedSecretCells).toEqual([]);
  });

  it('usa el paso entre bandas para el muro de salas multi-celda', () => {
    const run = createRunState();
    const combat = combatWithEnemies();
    const twoByOne = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ];
    const right = explodeBomb(run, combat, { x: 27, y: 4 }, {
      roomCells: twoByOne,
      secretCells: [{ x: 2, y: 0 }],
    });
    expect(right.revealedSecretCells).toEqual([{ x: 2, y: 0 }]);

    const twoByTwo = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ];
    const down = explodeBomb(run, combat, { x: 21, y: 15 }, {
      roomCells: twoByTwo,
      secretCells: [{ x: 1, y: 2 }],
    });
    expect(down.revealedSecretCells).toEqual([{ x: 1, y: 2 }]);
  });

  it('las rocas rotas dejan de bloquear y se dibujan como suelo', () => {
    const view = {
      grid: ['###', '###', '###'],
      entities: [
        { id: 'rock-1', type: 'rock', x: 1, y: 1 },
        { id: 'otro', type: 'decoration', x: 1, y: 1 },
      ],
    } as unknown as RoomView;
    expect(breakRocks(view, new Set(['rock-1']))).toEqual(['rock-1']);
    expect(view.entities.map((entity) => entity.id)).toEqual(['otro']);
    expect(view.grid[1]).toBe('#.#');
  });
});
