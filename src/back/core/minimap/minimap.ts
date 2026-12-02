/**
 * Lógica pura del minimapa: centro real de cada sala y revelado por el grafo
 * de puertas. Un píxel del icono se representa con '#' y el vacío con '.'.
 */
import type { DungeonRoom, Position } from '@back/core/dungeon/types';
import type { RoomType } from '@back/core/rooms/types';

export type MinimapIcon = readonly [string, string, string];

const SPECIAL_ICONS: Readonly<Record<RoomType, MinimapIcon | null>> = Object.freeze({
  normal: null,
  trap: null,
  puzzle: null,
  start: ['###', '#.#', '###'],
  boss: ['#.#', '###', '#.#'],
  shop: ['###', '.#.', '###'],
  treasure: ['.#.', '###', '.#.'],
  secret: ['###', '#..', '###'],
  superSecret: ['#.#', '.#.', '#.#'],
  sacrifice: ['###', '...', '###'],
  arcade: ['##.', '#.#', '.##'],
});

/** Media de todas las celdas: una sala 2x2 o L queda centrada de verdad. */
export function roomCenter(room: DungeonRoom): Position {
  if (room.cells.length === 0) {
    return { x: 0, y: 0 };
  }
  let x = 0;
  let y = 0;
  for (const cell of room.cells) {
    x += cell.x;
    y += cell.y;
  }
  return { x: x / room.cells.length, y: y / room.cells.length };
}

function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

/** Índice de sala por celda; se calcula una vez por piso y se reutiliza. */
export function roomIndexByCell(rooms: readonly DungeonRoom[]): Map<string, number> {
  const index = new Map<string, number>();
  rooms.forEach((room, roomIndex) => {
    for (const cell of room.cells) {
      const key = cellKey(cell.x, cell.y);
      if (!index.has(key)) {
        index.set(key, roomIndex);
      }
    }
  });
  return index;
}

/** Vecinos por puerta en el mismo orden que antes: primera sala que contiene la celda. */
export function roomLinks(
  room: DungeonRoom,
  indexByCell: ReadonlyMap<string, number>,
): number[] {
  const links: number[] = [];
  for (const door of room.doors) {
    const target = indexByCell.get(cellKey(door.to.x, door.to.y));
    if (target !== undefined && target >= 0) {
      links.push(target);
    }
  }
  return links;
}

/**
 * Salas reveladas por las puertas de las salas visitadas. Solo se da un salto:
 * al visitar una revelada se llama de nuevo y aparecen las siguientes.
 */
export function revealedRooms(
  rooms: readonly DungeonRoom[],
  visited: ReadonlySet<number>,
  indexByCell: ReadonlyMap<string, number> = roomIndexByCell(rooms),
): Set<number> {
  const revealed = new Set<number>();
  rooms.forEach((room, index) => {
    if (!visited.has(index)) {
      return;
    }
    for (const door of room.doors) {
      const target = indexByCell.get(cellKey(door.to.x, door.to.y));
      if (target !== undefined && target !== index && !visited.has(target)) {
        revealed.add(target);
      }
    }
  });
  return revealed;
}

/** Glifo 3x3 de una sala especial; las normales no llevan icono. */
export function specialRoomIcon(special: RoomType): MinimapIcon | null {
  return SPECIAL_ICONS[special] ?? null;
}
