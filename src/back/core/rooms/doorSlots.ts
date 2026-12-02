import { expectedRoomShapeSize } from '@back/core/rooms/roomShapes';
import {
  BLOCKING_ENTITIES,
  type DoorDirection,
  type DoorSlot,
  type RoomDoorMask,
  type RoomShape,
  type RoomSize,
  type RoomTemplate,
} from '@back/core/rooms/types';

export const DIRECTIONS: readonly DoorDirection[] = ['up', 'down', 'left', 'right'];

/** Paso entre bandas: un bloque de 15x9 comparte su muro con el siguiente. */
export const BAND_PITCH_X = expectedRoomShapeSize('1x1').width - 1;
export const BAND_PITCH_Y = expectedRoomShapeSize('1x1').height - 1;
/** Alias en camelCase para los diagnósticos y tests que usan el nombre del contrato. */
export const bandPitchX = BAND_PITCH_X;
export const bandPitchY = BAND_PITCH_Y;

export function emptyDoorMask(): RoomDoorMask {
  return { up: [], down: [], left: [], right: [] };
}

/** Identidad de una ranura: índice y cara (el índice puede repetirse en una L). */
export function slotIdentity(direction: DoorDirection, slot: DoorSlot): string {
  return `${direction}:${slot.index}:${slot.edgeCell ?? 'outer'}`;
}

/**
 * Todas las ranuras canónicas de una forma, siempre presentes y abiertas.
 * El tamaño de la plantilla decide cuántas bandas hay: una plantilla base
 * 15x9 solo tiene la primera, aunque la forma final sea multi-celda.
 */
export function canonicalDoorSlots(shape: RoomShape, size: RoomSize = expectedRoomShapeSize(shape)): RoomDoorMask {
  const base = expectedRoomShapeSize('1x1');
  const horizontalBands = size.width > base.width ? 2 : 1;
  const verticalBands = size.height > base.height ? 2 : 1;
  const doors = emptyDoorMask();

  if (shape !== 'thinH' && shape !== 'thinV') {
    const centerX = Math.floor((Math.min(base.width, size.width) - 1) / 2);
    for (let band = 0; band < horizontalBands; band += 1) {
      const index = centerX + band * BAND_PITCH_X;
      doors.up.push({ index, allowed: true });
      doors.down.push({ index, allowed: true });
    }
  }
  if (
    shape !== 'thinH' &&
    shape !== 'thinV' &&
    shape !== 'corridor' &&
    shape !== 'small'
  ) {
    const centerY = Math.floor((Math.min(base.height, size.height) - 1) / 2);
    for (let band = 0; band < verticalBands; band += 1) {
      const index = centerY + band * BAND_PITCH_Y;
      doors.left.push({ index, allowed: true });
      doors.right.push({ index, allowed: true });
    }
  }

  if (shape === 'thinH') {
    const centerY = Math.floor((size.height - 1) / 2);
    doors.left.push({ index: centerY, allowed: true });
    doors.right.push({ index: centerY, allowed: true });
  }
  if (shape === 'thinV') {
    const centerX = Math.floor((size.width - 1) / 2);
    doors.up.push({ index: centerX, allowed: true });
    doors.down.push({ index: centerX, allowed: true });
  }
  if (shape === 'corridor' || shape === 'small') {
    const centerY = Math.floor((size.height - 1) / 2);
    doors.left.push({ index: centerY, allowed: true });
    doors.right.push({ index: centerY, allowed: true });
  }

  // La L expone dos caras cóncavas sobre el muro compartido. Las caras
  // exteriores que caen en el recorte no existen como ranura.
  if (shape === 'L' && horizontalBands > 1 && verticalBands > 1) {
    doors.down = doors.down.filter((slot) => slot.index !== centerIndex(base.width, size.width, 1));
    doors.right = doors.right.filter(
      (slot) => slot.index !== centerIndex(base.height, size.height, 1),
    );
    doors.down.push({ index: centerIndex(base.width, size.width, 1), allowed: true, edgeCell: 0 });
    doors.right.push({
      index: centerIndex(base.height, size.height, 1),
      allowed: true,
      edgeCell: 0,
    });
  }

  return doors;
}

function centerIndex(baseSpan: number, sizeSpan: number, band: number): number {
  return Math.floor((Math.min(baseSpan, sizeSpan) - 1) / 2) + band * (baseSpan - 1);
}

/** Celda jugable justo dentro de una ranura (mismo criterio que `RoomView`). */
export function innerDoorCellForSlot(
  direction: DoorDirection,
  slot: DoorSlot,
  size: RoomSize,
): { x: number; y: number } {
  const edge = slot.edgeCell;
  switch (direction) {
    case 'up':
      return { x: slot.index, y: edge === undefined ? 1 : edge * BAND_PITCH_Y + 1 };
    case 'down':
      return { x: slot.index, y: edge === undefined ? size.height - 2 : edge * BAND_PITCH_Y + 7 };
    case 'left':
      return { x: edge === undefined ? 1 : 1, y: slot.index };
    case 'right':
      return { x: edge === undefined ? size.width - 2 : edge * BAND_PITCH_X + 13, y: slot.index };
  }
}

/** Una entidad sólida delante de la puerta la bloquea, salvo `noBlockDoors`. */
export function isDoorBlocked(
  template: RoomTemplate,
  slot: DoorSlot,
  direction: DoorDirection,
): boolean {
  const cell = innerDoorCellForSlot(direction, slot, template.size);
  return template.entities.some(
    (entity) =>
      entity.x === cell.x &&
      entity.y === cell.y &&
      BLOCKING_ENTITIES.includes(entity.type) &&
      entity.noBlockDoors !== true,
  );
}

/** Estado efectivo: abierta solo si está activa y no hay un bloqueo real. */
export function effectiveAllowed(slot: DoorSlot): boolean {
  return slot.allowed && (slot.forceOpen === true || slot.autoBlocked !== true);
}

/**
 * Recalcula `autoBlocked` y aplica la regla de auto-desactivación.
 * Si el bloqueo desaparece, la ranura que había cerrado se reabre; el cierre
 * manual del usuario no se pierde al editar otras celdas.
 */
export function refreshDoorBlocks(template: RoomTemplate): RoomTemplate {
  for (const direction of DIRECTIONS) {
    for (const slot of template.doors[direction] ?? []) {
      const blocked = isDoorBlocked(template, slot, direction);
      const wasBlocked = slot.autoBlocked === true;
      if (blocked) {
        slot.autoBlocked = true;
        slot.allowed = slot.forceOpen === true;
      } else {
        delete slot.autoBlocked;
        if (wasBlocked) {
          slot.allowed = true;
        }
      }
    }
  }
  return template;
}

/** Siembra las ranuras canónicas sin perder el estado de las ya existentes. */
export function seedCanonicalDoors(template: RoomTemplate): RoomTemplate {
  const canonical = canonicalDoorSlots(template.shape, template.size);
  const previous = new Map<string, DoorSlot>();
  for (const direction of DIRECTIONS) {
    for (const slot of template.doors[direction] ?? []) {
      previous.set(slotIdentity(direction, slot), slot);
    }
  }
  for (const direction of DIRECTIONS) {
    template.doors[direction] = canonical[direction].map((slot) => {
      const old = previous.get(slotIdentity(direction, slot));
      return old ? { ...slot, ...old } : slot;
    });
  }
  return refreshDoorBlocks(template);
}

export function cloneTemplate(template: RoomTemplate): RoomTemplate {
  return JSON.parse(JSON.stringify(template)) as RoomTemplate;
}
