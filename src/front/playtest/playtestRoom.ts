import { importTemplate } from '@back/core/rooms/importTemplate';
import type { RoomTemplate } from '@back/core/rooms/types';
import { PLAYTEST_TEMPLATE_KEY } from '@back/config/constants';

export interface PlaytestStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PlaytestLayout {
  tileSize: number;
  offsetX: number;
  offsetY: number;
}

export interface PixelPosition {
  x: number;
  y: number;
}

export interface CellPosition {
  x: number;
  y: number;
}

const BLOCKING_TYPES = new Set(['rock', 'pit', 'tallGrass']);

/** Guarda la sala actual del editor para que la escena de prueba la lea al arrancar. */
export function savePlaytestTemplate(
  template: RoomTemplate,
  storage: PlaytestStorage,
): void {
  storage.setItem(PLAYTEST_TEMPLATE_KEY, JSON.stringify(template));
}

/** Devuelve la sala guardada o null si no hay una plantilla válida. */
export function loadPlaytestTemplate(storage: PlaytestStorage): RoomTemplate | null {
  const raw = storage.getItem(PLAYTEST_TEMPLATE_KEY);
  if (!raw) {
    return null;
  }
  try {
    return importTemplate(raw);
  } catch {
    return null;
  }
}

/** Escala la sala para que quepa centrada en la pantalla lógica. */
export function createPlaytestLayout(
  template: RoomTemplate,
  screenWidth: number,
  screenHeight: number,
  topPadding = 44,
  bottomPadding = 34,
): PlaytestLayout {
  const availableWidth = Math.max(1, screenWidth - 24);
  const availableHeight = Math.max(1, screenHeight - topPadding - bottomPadding);
  const tileSize = Math.max(
    4,
    Math.min(28, Math.floor(availableWidth / template.size.width), Math.floor(availableHeight / template.size.height)),
  );
  return {
    tileSize,
    offsetX: Math.floor((screenWidth - template.size.width * tileSize) / 2),
    offsetY: Math.floor(topPadding + (availableHeight - template.size.height * tileSize) / 2),
  };
}

export function cellCenter(layout: PlaytestLayout, cell: CellPosition): PixelPosition {
  return {
    x: layout.offsetX + (cell.x + 0.5) * layout.tileSize,
    y: layout.offsetY + (cell.y + 0.5) * layout.tileSize,
  };
}

export function worldToCell(layout: PlaytestLayout, position: PixelPosition): CellPosition {
  return {
    x: Math.floor((position.x - layout.offsetX) / layout.tileSize),
    y: Math.floor((position.y - layout.offsetY) / layout.tileSize),
  };
}

export function isWalkableCell(template: RoomTemplate, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= template.size.width || y >= template.size.height) {
    return false;
  }
  if (template.grid[y]?.[x] !== '.') {
    return false;
  }
  return !template.entities.some(
    (entity) => entity.x === x && entity.y === y && BLOCKING_TYPES.has(entity.type),
  );
}

export function resolveSpawnCell(template: RoomTemplate): CellPosition {
  const spawn = template.entities.find((entity) => entity.type === 'playerSpawn');
  if (spawn && isWalkableCell(template, spawn.x, spawn.y)) {
    return { x: spawn.x, y: spawn.y };
  }
  for (let y = 0; y < template.size.height; y += 1) {
    for (let x = 0; x < template.size.width; x += 1) {
      if (isWalkableCell(template, x, y)) {
        return { x, y };
      }
    }
  }
  return { x: 0, y: 0 };
}

/** Comprueba el centro y las cuatro esquinas del jugador. */
export function canOccupy(
  template: RoomTemplate,
  layout: PlaytestLayout,
  position: PixelPosition,
  radius: number,
): boolean {
  const samples: PixelPosition[] = [
    position,
    { x: position.x - radius, y: position.y - radius },
    { x: position.x + radius, y: position.y - radius },
    { x: position.x - radius, y: position.y + radius },
    { x: position.x + radius, y: position.y + radius },
  ];
  return samples.every((sample) => {
    const cell = worldToCell(layout, sample);
    return isWalkableCell(template, cell.x, cell.y);
  });
}

/** Movimiento con colisión por ejes para poder deslizarse por las paredes. */
export function moveWithCollision(
  template: RoomTemplate,
  layout: PlaytestLayout,
  position: PixelPosition,
  deltaX: number,
  deltaY: number,
  radius: number,
): PixelPosition {
  let next = { ...position };
  if (deltaX !== 0 && canOccupy(template, layout, { x: next.x + deltaX, y: next.y }, radius)) {
    next.x += deltaX;
  }
  if (deltaY !== 0 && canOccupy(template, layout, { x: next.x, y: next.y + deltaY }, radius)) {
    next.y += deltaY;
  }
  return next;
}
