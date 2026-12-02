import type { Position } from '@back/core/dungeon/types';
import { effectiveAllowed } from '@back/core/rooms/doorSlots';
import { doorCellForSize } from '@back/core/rooms/RoomView';
import type { DoorDirection, DoorSlot } from '@back/core/rooms/types';

/**
 * Progresión entre pisos. La escalera no es contenido de la plantilla: aparece
 * cuando la sala de jefe queda limpia. Se deriva del estado guardado (`cleared`),
 * así que reaparece al reanudar una partida sin necesidad de persistir más datos.
 */

/** Solo la sala de jefe despejada ofrece descenso. */
export function canDescend(special: string, cleared: boolean): boolean {
  return special === 'boss' && cleared;
}

/** Dos casillas por encima del centro de la sala, fijo según la plantilla. */
export function stairsCell(size: { width: number; height: number }): Position {
  return { x: Math.floor(size.width / 2), y: Math.floor(size.height / 2) - 2 };
}

/** Datos mínimos de la plantilla para derivar el pedestal de jefe. */
export interface BossPedestalRoom {
  size: { width: number; height: number };
  doors: Partial<Record<DoorDirection, readonly DoorSlot[]>>;
}

/**
 * Segunda casilla por encima de la puerta inferior. En una sala 15x9 con puerta
 * `(7,8)` da `(7,6)`, distinto de la escalera `(7,2)`.
 */
export function bossPedestalCell(room: BossPedestalRoom): Position {
  const slots = room.doors.down ?? [];
  const slot =
    slots.find(effectiveAllowed) ??
    slots[0] ??
    { index: Math.floor(room.size.width / 2), allowed: true };
  const door = doorCellForSize('down', slot, room.size);
  return { x: door.x, y: door.y - 2 };
}

/** ¿Está el jugador sobre la celda indicada? */
export function onStairs(player: Position, stairs: Position, radius = 0.5): boolean {
  return Math.abs(player.x - stairs.x) <= radius && Math.abs(player.y - stairs.y) <= radius;
}
