import type { ResolvedRoomEntity } from '@back/core/rooms/RoomInstance';
import {
  BAND_PITCH_X,
  BAND_PITCH_Y,
  canonicalDoorSlots,
  cloneTemplate,
  effectiveAllowed,
  emptyDoorMask,
  isDoorBlocked,
  refreshDoorBlocks,
} from '@back/core/rooms/doorSlots';
import {
  buildShapeGrid,
  expectedRoomShapeSize,
  isCameraFollowShape,
  isLCutoutCell,
} from '@back/core/rooms/roomShapes';
import { BLOCKING_ENTITIES } from '@back/core/rooms/types';
import type {
  DoorDirection,
  DoorSlot,
  RoomDoorMask,
  RoomEntityType,
  RoomShape,
  RoomSize,
  RoomTemplate,
} from '@back/core/rooms/types';

/** Matriz lógica completa: 1 celda de muro + 13x7 de suelo + 1 de muro. */
export const NORMAL_ROOM_SIZE: RoomSize = expectedRoomShapeSize('1x1');

const BLOCKING_TYPES = new Set<string>(BLOCKING_ENTITIES);

/** Entidad ya resuelta y situada en celdas de la vista. */
export interface RoomViewEntity {
  id: string;
  sourceId: string;
  type: RoomEntityType;
  variant: string;
  x: number;
  y: number;
  noBlockDoors?: boolean;
}

export interface RoomView {
  templateId: string;
  shape: RoomShape;
  grid: string[];
  entities: RoomViewEntity[];
  doors: RoomDoorMask;
  size: RoomSize;
  tileSize: number;
  widthPx: number;
  heightPx: number;
  offsetX: number;
  offsetY: number;
  followCamera: boolean;
}

export interface CellPosition {
  x: number;
  y: number;
}

export interface PixelPosition {
  x: number;
  y: number;
}

/** La instancia puede haber descartado entidades, como en la sala inicial segura. */
export function templateWithResolvedEntities(
  template: RoomTemplate,
  resolvedEntities: readonly ResolvedRoomEntity[],
): RoomTemplate {
  const sources = new Set(resolvedEntities.map((entity) => entity.sourceId));
  return { ...template, entities: template.entities.filter((entity) => sources.has(entity.id)) };
}

function emptyDoors(): RoomDoorMask {
  return emptyDoorMask();
}

/** Clave compartida por el grafo y la vista: borde, banda de celda y cara. */
export function connectionKey(direction: DoorDirection, band: number, inner: boolean): string {
  return `${direction}:${band}:${inner ? 1 : 0}`;
}

/** Empareja un slot con la puerta del grafo. */
export function doorConnectionKey(direction: DoorDirection, slot: DoorSlot): string {
  const span =
    direction === 'up' || direction === 'down'
      ? NORMAL_ROOM_SIZE.width
      : NORMAL_ROOM_SIZE.height;
  return connectionKey(direction, Math.floor(slot.index / span), slot.edgeCell !== undefined);
}

function asSlot(slot: DoorSlot | number): DoorSlot {
  return typeof slot === 'number' ? { index: slot, allowed: true } : slot;
}

/** Celda del borde, con la banda implícita en el tamaño final de la vista. */
export function doorCellForSize(
  direction: DoorDirection,
  slot: DoorSlot,
  size: RoomSize,
): CellPosition {
  const horizontal = direction === 'up' || direction === 'down';
  // Distancia entre paredes interiores de bandas consecutivas.
  const span = horizontal ? NORMAL_ROOM_SIZE.height : NORMAL_ROOM_SIZE.width;
  const outer = horizontal ? size.height : size.width;
  // Sin `edgeCell` la puerta está en el borde exterior, que no siempre cae en
  // una banda de 15x9 (corridor y small son más estrechos).
  const edgeCell = slot.edgeCell;
  switch (direction) {
    case 'up':
      return { x: slot.index, y: edgeCell === undefined ? 0 : edgeCell * span };
    case 'down':
      return {
        x: slot.index,
        y: edgeCell === undefined ? outer - 1 : edgeCell * span + span - 1,
      };
    case 'left':
      return { x: edgeCell === undefined ? 0 : edgeCell * span, y: slot.index };
    case 'right':
      return {
        x: edgeCell === undefined ? outer - 1 : edgeCell * span + span - 1,
        y: slot.index,
      };
  }
}

/** Celda transitable justo dentro de una puerta. */
export function innerDoorCellForSize(
  direction: DoorDirection,
  slot: DoorSlot,
  size: RoomSize,
): CellPosition {
  const cell = doorCellForSize(direction, slot, size);
  switch (direction) {
    case 'up':
      return { x: cell.x, y: cell.y + 1 };
    case 'down':
      return { x: cell.x, y: cell.y - 1 };
    case 'left':
      return { x: cell.x + 1, y: cell.y };
    case 'right':
      return { x: cell.x - 1, y: cell.y };
  }
}

function slotCell(view: RoomView, direction: DoorDirection, slot: DoorSlot): CellPosition {
  return doorCellForSize(direction, slot, view.size);
}

/** Las claves sin vecino real pasan a ser muro liso (`allowed: false`). */
function sealDoors(doors: RoomDoorMask, connections?: ReadonlySet<string>): RoomDoorMask {
  if (!connections) {
    return doors;
  }
  const sealed = emptyDoors();
  for (const direction of ['up', 'down', 'left', 'right'] as const) {
    sealed[direction] = doors[direction].map((slot) => ({
      ...slot,
      allowed: effectiveAllowed(slot) && connections.has(doorConnectionKey(direction, slot)),
    }));
  }
  return sealed;
}

/** Tamaño fijo de las formas, compartido con la vista y el generador. */
export function expectedGridSize(shape: RoomShape): RoomSize {
  return expectedRoomShapeSize(shape);
}

/**
 * Construye la vista completa de una sala. El grid sale de `buildShapeGrid`
 * (un único borde exterior y, como mucho, el recorte de la L): repetir el grid
 * de la plantilla incluía su borde en las costuras y aislaba los cuadrantes.
 * Entidades y puertas siguen repartiéndose por bandas del bloque base.
 */
export function expandTemplate(
  template: RoomTemplate,
  shape: RoomShape,
  variants?: ReadonlyMap<string, string>,
): {
  grid: string[];
  entities: RoomViewEntity[];
  doors: RoomDoorMask;
  size: RoomSize;
} {
  const size = expectedGridSize(shape);
  const fullSize = expectedRoomShapeSize(shape);
  const authoredFullSize =
    template.size.width === fullSize.width && template.size.height === fullSize.height;
  // Un bloque base 15x9 se reparte en bandas que comparten un muro: el paso
  // entre bandas es 14 en X y 8 en Y, no el tamaño completo del bloque.
  // Una plantilla ya guardada a tamaño completo no se duplica.
  const blockWidth = authoredFullSize
    ? fullSize.width
    : Math.min(NORMAL_ROOM_SIZE.width, size.width);
  const blockHeight = authoredFullSize
    ? fullSize.height
    : Math.min(NORMAL_ROOM_SIZE.height, size.height);
  const pitchX = authoredFullSize ? 0 : blockWidth - 1;
  const pitchY = authoredFullSize ? 0 : blockHeight - 1;
  const repeatX = authoredFullSize ? 1 : Math.max(1, Math.round((size.width - 1) / (blockWidth - 1)));
  const repeatY = authoredFullSize ? 1 : Math.max(1, Math.round((size.height - 1) / (blockHeight - 1)));

  const grid = buildShapeGrid(shape, size);

  const entities: RoomViewEntity[] = [];
  for (const entity of template.entities) {
    const resolvedVariant =
      variants?.get(entity.id) ??
      (entity.kind === 'fixed' ? entity.variant : (entity.options[0]?.variant ?? entity.type));
    for (let ty = 0; ty < repeatY; ty += 1) {
      for (let tx = 0; tx < repeatX; tx += 1) {
        if (entity.type === 'playerSpawn' && (tx > 0 || ty > 0)) {
          continue;
        }
        const x = tx * pitchX + entity.x;
        const y = ty * pitchY + entity.y;
        if (x >= size.width || y >= size.height || grid[y]?.[x] === '#') {
          continue;
        }
        entities.push({
          id: `${entity.id}-${tx}-${ty}`,
          sourceId: entity.id,
          type: entity.type,
          variant: resolvedVariant,
          x,
          y,
          noBlockDoors: entity.noBlockDoors,
        });
      }
    }
  }

  const doors = emptyDoors();
  const addScaled = (
    direction: DoorDirection,
    slots: readonly DoorSlot[],
    offset: number,
  ): void => {
    for (const slot of slots) {
      const index = slot.index + offset;
      // Las caras cóncavas de la L viven en su propio muro interior: no se
      // descartan aunque su índice caiga en la prolongación del recorte.
      const carved =
        slot.edgeCell !== undefined
          ? false
          : direction === 'down'
            ? isLCutoutCell(shape, index, size.height - 1, size)
            : direction === 'right'
              ? isLCutoutCell(shape, size.width - 1, index, size)
              : false;
      if (!carved) {
        doors[direction].push({ ...slot, index });
      }
    }
  };

  for (let tx = 0; tx < repeatX; tx += 1) {
    const offset = tx * pitchX;
    addScaled('up', template.doors.up, offset);
    addScaled('down', template.doors.down, offset);
  }
  for (let ty = 0; ty < repeatY; ty += 1) {
    const offset = ty * pitchY;
    addScaled('left', template.doors.left, offset);
    addScaled('right', template.doors.right, offset);
  }
  const canonical = canonicalDoorSlots(shape, size);
  for (const direction of ['up', 'down', 'left', 'right'] as const) {
    const edge = direction === 'up' || direction === 'down' ? size.width : size.height;
    // Una forma no ofrece ranuras en bordes que no existen (thinH/thinV).
    doors[direction] = canonical[direction].length === 0
      ? []
      : doors[direction].filter((slot) => slot.index < edge);
  }

  // En las variantes finas el bloque base no cabe en el eje corto: se toman
  // las ranuras canónicas y se les hereda el estado de la ranura equivalente.
  if (shape === 'thinH' || shape === 'thinV') {
    const directions: readonly DoorDirection[] =
      shape === 'thinH' ? ['left', 'right'] : ['up', 'down'];
    for (const direction of directions) {
      const source = template.doors[direction][0];
      doors[direction] = canonical[direction].map((slot) => ({
        ...slot,
        ...(source === undefined
          ? {}
          : {
              allowed: source.allowed,
              ...(source.forceOpen === undefined ? {} : { forceOpen: source.forceOpen }),
              ...(source.autoBlocked === undefined ? {} : { autoBlocked: source.autoBlocked }),
            }),
      }));
    }
  }

  // El hueco de la L expone dos muros cortos internos: abajo de la celda
  // superior derecha y a la derecha de la celda inferior izquierda.
  if (shape === 'L') {
    const down = template.doors.down.find(
      (slot) => slot.edgeCell === undefined && effectiveAllowed(slot),
    );
    if (down && !doors.down.some((slot) => slot.edgeCell !== undefined)) {
      const concave: DoorSlot = {
        ...down,
        index: BAND_PITCH_X + (down.index % BAND_PITCH_X),
        allowed: true,
        edgeCell: 0,
      };
      concave.autoBlocked = isDoorBlocked(template, concave, 'down');
      if (concave.autoBlocked && concave.forceOpen !== true) {
        concave.allowed = false;
      }
      doors.down.push(concave);
    }
    const right = template.doors.right.find(
      (slot) => slot.edgeCell === undefined && effectiveAllowed(slot),
    );
    if (right && !doors.right.some((slot) => slot.edgeCell !== undefined)) {
      const concave: DoorSlot = {
        ...right,
        index: BAND_PITCH_Y + (right.index % BAND_PITCH_Y),
        allowed: true,
        edgeCell: 0,
      };
      concave.autoBlocked = isDoorBlocked(template, concave, 'right');
      if (concave.autoBlocked && concave.forceOpen !== true) {
        concave.allowed = false;
      }
      doors.right.push(concave);
    }
  }

  // Una banda solo puede tener una ranura: dos slots con la misma clave harían
  // ambiguo el enrutamiento de puertas.
  for (const direction of ['up', 'down', 'left', 'right'] as const) {
    const byKey = new Map<string, DoorSlot>();
    for (const slot of doors[direction]) {
      const key = doorConnectionKey(direction, slot);
      const previous = byKey.get(key);
      if (!previous || (slot.allowed && !previous.allowed)) {
        byKey.set(key, slot);
      }
    }
    doors[direction] = [...byKey.values()];
  }

  return { grid, entities, doors, size };
}

const connectionKeysCache = new WeakMap<RoomTemplate, Map<RoomShape, Set<string>>>();

/** Claves de conexión que la vista expandida puede ofrecer para una forma. */
export function templateConnectionKeys(
  template: RoomTemplate,
  shape: RoomShape = template.shape,
): Set<string> {
  let byShape = connectionKeysCache.get(template);
  if (!byShape) {
    byShape = new Map();
    connectionKeysCache.set(template, byShape);
  }
  const cached = byShape.get(shape);
  if (cached) {
    return cached;
  }

  // Un JSON recién cargado aún no tiene `autoBlocked`: se deriva aquí también
  // para que las claves de conexión nunca dependan de quién haya editado antes.
  const expanded = expandTemplate(refreshDoorBlocks(cloneTemplate(template)), shape);
  const keys = new Set<string>();
  for (const direction of ['up', 'down', 'left', 'right'] as const) {
    for (const slot of expanded.doors[direction]) {
      if (effectiveAllowed(slot)) {
        keys.add(doorConnectionKey(direction, slot));
      }
    }
  }
  byShape.set(shape, keys);
  return keys;
}

/** Prepara una sala para pantalla: rejilla 15x9 (13x7 interiores) y cámara según su forma. */
export function createRoomView(
  template: RoomTemplate,
  shape: RoomShape,
  screenWidth: number,
  screenHeight: number,
  resolvedEntities?: readonly ResolvedRoomEntity[],
  connections?: ReadonlySet<string>,
): RoomView {
  const variants = resolvedEntities
    ? new Map(resolvedEntities.map((entity) => [entity.sourceId, entity.variant]))
    : undefined;
  const expanded = expandTemplate(template, shape, variants);
  const followCamera = isCameraFollowShape(shape);
  const baseTile = Math.max(
    8,
    Math.min(
      Math.floor(screenWidth / NORMAL_ROOM_SIZE.width),
      Math.floor(screenHeight / NORMAL_ROOM_SIZE.height),
    ),
  );
  const tileSize = followCamera
    ? baseTile
    : Math.max(
        8,
        Math.min(
          Math.floor(screenWidth / expanded.size.width),
          Math.floor(screenHeight / expanded.size.height),
        ),
      );
  const widthPx = expanded.size.width * tileSize;
  const heightPx = expanded.size.height * tileSize;

  return {
    templateId: template.id,
    shape,
    grid: expanded.grid,
    entities: expanded.entities,
    doors: sealDoors(expanded.doors, connections),
    size: expanded.size,
    tileSize,
    widthPx,
    heightPx,
    offsetX: widthPx <= screenWidth ? Math.floor((screenWidth - widthPx) / 2) : 0,
    offsetY: heightPx <= screenHeight ? Math.floor((screenHeight - heightPx) / 2) : 0,
    followCamera,
  };
}

export function cellCenter(view: RoomView, cell: CellPosition): PixelPosition {
  return {
    x: view.offsetX + (cell.x + 0.5) * view.tileSize,
    y: view.offsetY + (cell.y + 0.5) * view.tileSize,
  };
}

export function worldToCell(view: RoomView, position: PixelPosition): CellPosition {
  return {
    x: Math.floor((position.x - view.offsetX) / view.tileSize),
    y: Math.floor((position.y - view.offsetY) / view.tileSize),
  };
}

export function isWalkable(view: RoomView, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= view.size.width || y >= view.size.height) {
    return false;
  }
  if (view.grid[y]?.[x] !== '.') {
    return false;
  }
  return !view.entities.some(
    (entity) => entity.x === x && entity.y === y && BLOCKING_TYPES.has(entity.type),
  );
}

export function doorCell(
  view: RoomView,
  direction: DoorDirection,
  slot: DoorSlot | number,
): CellPosition {
  return slotCell(view, direction, asSlot(slot));
}

export function innerDoorCell(
  view: RoomView,
  direction: DoorDirection,
  slot: DoorSlot | number,
): CellPosition {
  return innerDoorCellForSize(direction, asSlot(slot), view.size);
}

/**
 * Aplica las rocas ya destruidas de una sala: deja de dibujarlas y habilita sus
 * celdas para colisión. La vista es por partida, así que mutarla aquí no toca
 * las plantillas JSON.
 */
export function breakRocks(view: RoomView, brokenIds: ReadonlySet<string>): string[] {
  if (brokenIds.size === 0) {
    return [];
  }
  const broken: string[] = [];
  view.entities = view.entities.filter((entity) => {
    if (entity.type !== 'rock' || !brokenIds.has(entity.id)) {
      return true;
    }
    const row = view.grid[entity.y];
    if (row !== undefined && row[entity.x] !== undefined) {
      view.grid[entity.y] = `${row.slice(0, entity.x)}.${row.slice(entity.x + 1)}`;
    }
    broken.push(entity.id);
    return false;
  });
  return broken;
}

/**
 * Aplica la hierba alta ya cortada de una sala. La celda vuelve a ser transitable
 * y la vista deja de dibujar las hojas; el grid de la plantilla no cambia.
 */
export function breakTallGrass(view: RoomView, brokenIds: ReadonlySet<string>): string[] {
  if (brokenIds.size === 0) {
    return [];
  }
  const broken: string[] = [];
  view.entities = view.entities.filter((entity) => {
    if (entity.type !== 'tallGrass' || !brokenIds.has(entity.id)) {
      return true;
    }
    broken.push(entity.id);
    return false;
  });
  return broken;
}

/** Devuelve la puerta permitida situada en esa celda del borde. */
export function doorAt(
  view: RoomView,
  x: number,
  y: number,
): { direction: DoorDirection; slot: DoorSlot } | null {
  for (const direction of ['up', 'down', 'left', 'right'] as const) {
    for (const slot of view.doors[direction]) {
      if (!effectiveAllowed(slot)) {
        continue;
      }
      const cell = doorCell(view, direction, slot);
      if (cell.x === x && cell.y === y) {
        return { direction, slot };
      }
    }
  }
  return null;
}

export function resolveSpawn(view: RoomView): CellPosition {
  const spawn = view.entities.find((entity) => entity.type === 'playerSpawn');
  if (spawn && isWalkable(view, spawn.x, spawn.y)) {
    return { x: spawn.x, y: spawn.y };
  }
  for (let y = 0; y < view.size.height; y += 1) {
    for (let x = 0; x < view.size.width; x += 1) {
      if (isWalkable(view, x, y)) {
        return { x, y };
      }
    }
  }
  return { x: Math.floor(view.size.width / 2), y: Math.floor(view.size.height / 2) };
}
