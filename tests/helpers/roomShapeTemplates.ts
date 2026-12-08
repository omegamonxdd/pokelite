import {
  canonicalDoorSlots,
  cloneTemplate,
  refreshDoorBlocks,
  seedCanonicalDoors,
  slotIdentity,
} from '@back/core/rooms/doorSlots';
import { buildShapeGrid, expectedRoomShapeSize } from '@back/core/rooms/roomShapes';
import type { DoorDirection, RoomShape, RoomTemplate } from '@back/core/rooms/types';

const DIRECTIONS: readonly DoorDirection[] = ['up', 'down', 'left', 'right'];

/** Plantilla con las ranuras canónicas de puerta ya sembradas. */
export function withCanonicalDoors(template: RoomTemplate): RoomTemplate {
  return seedCanonicalDoors(cloneTemplate(template));
}

/**
 * Regenera el grid de una plantilla con la forma indicada.
 *
 * El editor se retiró del repositorio, pero las pruebas de formas siguen
 * necesitando construir plantillas de cada tamaño. Se conserva aquí la misma
 * lógica pura que aplicaba el editor: grid nuevo, entidades recortadas al
 * borde y puertas recolocadas en sus ranuras canónicas.
 */
export function reshapeTemplate(template: RoomTemplate, shape: RoomShape): RoomTemplate {
  const next = cloneTemplate(template);
  if (next.shape === shape) {
    return seedCanonicalDoors(next);
  }

  const size = expectedRoomShapeSize(shape);
  next.shape = shape;
  next.size = { ...size };
  next.grid = buildShapeGrid(shape, size);

  const hadSpawn = next.entities.some((entity) => entity.type === 'playerSpawn');
  next.entities = next.entities.filter(({ x, y }) => {
    return (
      Number.isInteger(x) &&
      Number.isInteger(y) &&
      x >= 0 &&
      y >= 0 &&
      x < size.width &&
      y < size.height &&
      next.grid[y]?.[x] === '.'
    );
  });
  if (hadSpawn && !next.entities.some((entity) => entity.type === 'playerSpawn')) {
    const x = shape === 'L' ? Math.floor(size.width / 4) : Math.floor(size.width / 2);
    const y = shape === 'L' ? Math.floor(size.height / 4) : Math.floor(size.height / 2);
    next.entities.push({
      id: `spawn-${x}-${y}`,
      kind: 'fixed',
      type: 'playerSpawn',
      variant: 'isaac-test',
      x,
      y,
    });
  }

  const canonical = canonicalDoorSlots(shape, size);
  const previous = new Map<string, (typeof next.doors.up)[number]>();
  for (const direction of DIRECTIONS) {
    for (const slot of next.doors[direction]) {
      previous.set(slotIdentity(direction, slot), slot);
    }
  }
  for (const direction of DIRECTIONS) {
    next.doors[direction] = canonical[direction].map((slot) => {
      const old = previous.get(slotIdentity(direction, slot));
      return old ? { ...slot, ...old } : slot;
    });
  }
  refreshDoorBlocks(next);
  return next;
}
