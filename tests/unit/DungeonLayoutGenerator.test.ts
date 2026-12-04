import { describe, expect, it } from 'vitest';
import {
  calculateTargetRooms,
  DUNGEON_GRID_SIZE,
  generateDungeonLayout,
  minimumDeadEnds,
  REQUIRED_DEAD_END_SPECIALS,
} from '@back/core/dungeon/DungeonLayoutGenerator';
import { SeededRng } from '@back/core/rng/SeededRng';
import { roomConnectionKey } from '@back/core/dungeon/FloorGenerator';
import type { DungeonLayout, Position } from '@back/core/dungeon/types';

function key(pos: Position): string {
  return `${pos.x},${pos.y}`;
}

function distances(layout: DungeonLayout): Map<number, number> {
  const occupied = new Map<string, number>();
  for (const room of layout.rooms) {
    for (const cell of room.cells) {
      occupied.set(key(cell), room.id);
    }
  }
  const adjacency = new Map<number, number[]>(layout.rooms.map((room) => [room.id, []]));
  for (const room of layout.rooms) {
    for (const door of room.doors) {
      const other = occupied.get(key(door.to));
      if (other !== undefined) {
        adjacency.get(room.id)?.push(other);
      }
    }
  }

  const result = new Map<number, number>([[0, 0]]);
  const queue = [0];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const other of adjacency.get(id) ?? []) {
      if (!result.has(other)) {
        result.set(other, (result.get(id) ?? 0) + 1);
        queue.push(other);
      }
    }
  }
  return result;
}

const SEEDS = [1, 2, 3, 7, 11, 17, 42, 99, 123, 777, 2026, 31337];

describe('DungeonLayoutGenerator', () => {
  it('aplica la fórmula de salas, el extra de Hard y el tope', () => {
    const normal = calculateTargetRooms(1, 'normal', new SeededRng(1234));
    const hard = calculateTargetRooms(1, 'hard', new SeededRng(1234));

    expect(normal.count).toBeGreaterThanOrEqual(8);
    expect(normal.count).toBeLessThanOrEqual(20);
    expect(hard.count).toBeGreaterThanOrEqual(normal.count + 2);
    expect(hard.count).toBeLessThanOrEqual(normal.count + 3);

    const deep = calculateTargetRooms(2, 'normal', new SeededRng(55));
    expect(deep.count).toBeGreaterThan(normal.count);
    expect(calculateTargetRooms(2, 'hard', new SeededRng(55)).count).toBeLessThanOrEqual(35);
  });

  it('genera pisos XL alrededor del 2% de las veces', () => {
    let xl = 0;
    for (let seed = 0; seed < 500; seed += 1) {
      if (calculateTargetRooms(1, 'normal', new SeededRng(seed)).isXl) {
        xl += 1;
      }
    }
    expect(xl).toBeGreaterThan(0);
    expect(xl).toBeLessThan(40);
  });

  it('exige 5 callejones sin salida (6 desde el segundo piso)', () => {
    expect(minimumDeadEnds(1)).toBe(5);
    expect(minimumDeadEnds(2)).toBe(6);
  });

  it('siempre produce un esqueleto válido y determinista', () => {
    for (const depth of [1, 2] as const) {
      for (const difficulty of ['normal', 'hard'] as const) {
        for (const seed of SEEDS) {
          const layout = generateDungeonLayout({ depth, seed, difficulty });
          const repeat = generateDungeonLayout({ depth, seed, difficulty });

          expect(layout).toEqual(repeat);
          const visibleRooms = layout.rooms.filter((room) => !room.hidden);
          expect(visibleRooms.length).toBe(layout.targetRooms);
          expect(layout.rooms.length).toBeLessThanOrEqual(37);
          expect(layout.rooms[0]?.cells).toEqual([
            { x: Math.floor(DUNGEON_GRID_SIZE / 2), y: Math.floor(DUNGEON_GRID_SIZE / 2) },
          ]);
          expect(layout.deadEnds).toBeGreaterThanOrEqual(minimumDeadEnds(depth));
          expect(distances(layout).size).toBe(visibleRooms.length);
        }
      }
    }
  });

  it('las salas en L ocupan tres casillas de un bloque 2x2', () => {
    let found = false;
    for (let seed = 1; seed <= 80; seed += 1) {
      const layout = generateDungeonLayout({ depth: 2, seed, difficulty: 'hard' });
      for (const room of layout.rooms.filter((item) => item.shape === 'L')) {
        expect(room.cells).toHaveLength(3);
        const xs = room.cells.map((cell) => cell.x);
        const ys = room.cells.map((cell) => cell.y);
        expect(Math.max(...xs) - Math.min(...xs)).toBe(1);
        expect(Math.max(...ys) - Math.min(...ys)).toBe(1);
        found = true;
      }
    }
    expect(found).toBe(true);
  });

  it('coloca Jefe, secretas y salas obligatorias sin solapar casillas', () => {
    for (const seed of SEEDS) {
      const layout = generateDungeonLayout({ depth: 2, seed, difficulty: 'hard' });
      const occupied = new Set<string>();
      for (const room of layout.rooms) {
        for (const cell of room.cells) {
          expect(occupied.has(key(cell))).toBe(false);
          occupied.add(key(cell));
        }
      }

      const specials = layout.rooms.filter(
        (room) => room.special !== 'normal' && !room.hidden,
      );
      expect(specials).toHaveLength(REQUIRED_DEAD_END_SPECIALS.length + 1);
      expect(specials.filter((room) => room.special === 'boss')).toHaveLength(1);
      for (const type of REQUIRED_DEAD_END_SPECIALS) {
        expect(specials.filter((room) => room.special === type)).toHaveLength(1);
      }
      expect(layout.specials.map((item) => item.type).sort()).toEqual(['secret', 'superSecret']);
      expect(layout.rooms.filter((room) => room.hidden)).toHaveLength(2);

      const dist = distances(layout);
      const boss = specials.find((room) => room.special === 'boss')!;
      for (const deadEnd of layout.rooms.filter((room) => room.doors.length === 1)) {
        expect(dist.get(boss.id) ?? 0).toBeGreaterThanOrEqual(dist.get(deadEnd.id) ?? 0);
      }
      for (const secret of layout.specials) {
        expect(
          layout.rooms.some(
            (room) => room.hidden === true && key(room.cells[0]!) === key(secret.cell),
          ),
        ).toBe(true);
      }
    }
  });

  it('el tesoro es un callejón 1x1 cercano y la secreta nunca toca al jefe', () => {
    for (const seed of SEEDS) {
      const layout = generateDungeonLayout({ depth: 2, seed, difficulty: 'hard' });
      const dist = distances(layout);
      const treasure = layout.rooms.find((room) => room.special === 'treasure')!;
      const boss = layout.rooms.find((room) => room.special === 'boss')!;
      expect(treasure.shape).toBe('1x1');
      expect(treasure.doors).toHaveLength(1);
      expect(dist.get(treasure.id) ?? 0).toBeLessThanOrEqual(2);

      const bossCells = new Set(boss.cells.map(key));
      const secret = layout.specials.find((item) => item.type === 'secret')!;
      const around = [
        { x: secret.cell.x, y: secret.cell.y - 1 },
        { x: secret.cell.x, y: secret.cell.y + 1 },
        { x: secret.cell.x - 1, y: secret.cell.y },
        { x: secret.cell.x + 1, y: secret.cell.y },
      ];
      expect(around.some((cell) => bossCells.has(key(cell)))).toBe(false);
      for (const special of layout.specials) {
        expect((special.options?.length ?? 0)).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('distinguye por banda las puertas de una misma pared', () => {
    for (const seed of SEEDS) {
      const layout = generateDungeonLayout({ depth: 2, seed, difficulty: 'hard' });
      for (const room of layout.rooms) {
        const keys = room.doors.map((door) => roomConnectionKey(room, door));
        expect(new Set(keys).size).toBe(keys.length);
      }
    }
  });
});
