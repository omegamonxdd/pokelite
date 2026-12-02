import { describe, expect, it } from 'vitest';
import type { DungeonRoom, Position, SpecialRoomType } from '../../src/core/dungeon/types';
import {
  revealedRooms,
  roomCenter,
  roomIndexByCell,
  roomLinks,
  specialRoomIcon,
} from '../../src/core/minimap/minimap';

function cell(x: number, y: number): Position {
  return { x, y };
}

function room(
  id: number,
  cells: Position[],
  doors: { from: Position; to: Position }[] = [],
): DungeonRoom {
  return {
    id,
    cells,
    doors,
    shape: cells.length === 4 ? '2x2' : '1x1',
    special: 'normal',
  };
}

describe('minimap puro', () => {
  it('centra la sala con la media de todas sus celdas', () => {
    expect(roomCenter(room(0, [cell(2, 3)]))).toEqual({ x: 2, y: 3 });
    expect(roomCenter(room(1, [cell(2, 3), cell(3, 3), cell(2, 4), cell(3, 4)]))).toEqual({
      x: 2.5,
      y: 3.5,
    });
    expect(
      roomCenter(room(2, [cell(1, 1), cell(2, 1), cell(1, 2)])),
    ).toEqual({ x: 4 / 3, y: 4 / 3 });
  });

  it('revela solo vecinos por puerta y amplía al visitarlos', () => {
    const rooms = [
      room(0, [cell(0, 0)], [{ from: cell(0, 0), to: cell(1, 0) }]),
      room(1, [cell(1, 0)], [
        { from: cell(1, 0), to: cell(0, 0) },
        { from: cell(1, 0), to: cell(2, 0) },
      ]),
      room(2, [cell(2, 0)], [{ from: cell(2, 0), to: cell(1, 0) }]),
      // Sin puerta: aunque toque a C en la rejilla sigue oculta.
      room(3, [cell(3, 0)]),
    ];
    expect([...revealedRooms(rooms, new Set([0]))]).toEqual([1]);
    expect([...revealedRooms(rooms, new Set([0, 1]))].sort()).toEqual([2]);
    // Al visitar la vecina se revela la siguiente; ya no quedan ocultas vecinas.
    expect([...revealedRooms(rooms, new Set([0, 1, 2]))]).toEqual([]);
    expect(revealedRooms(rooms, new Set([0])).has(2)).toBe(false);
    expect(revealedRooms(rooms, new Set([0])).has(3)).toBe(false);
  });

  it('una sala 2x2 revelada se centra bien y no depende de su primera celda', () => {
    const big = room(1, [cell(5, 5), cell(6, 5), cell(5, 6), cell(6, 6)]);
    expect(roomCenter(big)).toEqual({ x: 5.5, y: 5.5 });
    const rooms = [
      room(0, [cell(4, 5)], [{ from: cell(4, 5), to: cell(5, 5) }]),
      big,
    ];
    expect(revealedRooms(rooms, new Set([0])).has(1)).toBe(true);
  });

  it('el índice door → sala conserva el orden y la primera sala que contiene la celda', () => {
    const rooms = [
      room(0, [cell(0, 0), cell(1, 0)], [
        { from: cell(0, 0), to: cell(1, 0) },
        { from: cell(0, 0), to: cell(2, 0) },
        { from: cell(0, 0), to: cell(9, 9) },
      ]),
      room(1, [cell(1, 0)], [{ from: cell(1, 0), to: cell(2, 0) }]),
      room(2, [cell(2, 0)]),
    ];
    const index = roomIndexByCell(rooms);

    expect(roomLinks(rooms[0]!, index)).toEqual([0, 2]);
    expect([...revealedRooms(rooms, new Set([0]), index)]).toEqual(
      [...revealedRooms(rooms, new Set([0]))],
    );
  });

  it('asigna un glifo 3x3 a cada sala especial y ninguno a las normales', () => {
    const specials: SpecialRoomType[] = [
      'boss',
      'shop',
      'treasure',
      'secret',
      'superSecret',
      'sacrifice',
      'arcade',
      'start',
    ];
    expect(specialRoomIcon('normal')).toBeNull();
    const glyphs = specials.map((special) => {
      const icon = specialRoomIcon(special);
      expect(icon).toHaveLength(3);
      icon!.forEach((row) => expect(row).toMatch(/^[.#]{3}$/));
      return icon!.join('');
    });
    expect(new Set(glyphs).size).toBe(specials.length);
  });
});
