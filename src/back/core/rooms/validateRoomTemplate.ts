import {
  cloneTemplate,
  effectiveAllowed,
  refreshDoorBlocks,
  slotIdentity,
} from '@back/core/rooms/doorSlots';
import { doorCellForSize, expandTemplate, innerDoorCellForSize } from '@back/core/rooms/RoomView';
import {
  expectedRoomShapeSize,
  isLCutoutCell,
  isTemplateSizeForShape,
} from '@back/core/rooms/roomShapes';
import { FLOOR_COUNT } from '@back/core/dungeon/types';
import {
  BLOCKING_ENTITIES,
  ROOM_BIOMES,
  type DoorDirection,
  type DoorSlot,
  type RoomEntityType,
  type RoomSize,
  type RoomTemplate,
  type RoomValidationError,
  type RoomValidationResult,
} from '@back/core/rooms/types';

const DIRECTIONS: readonly DoorDirection[] = ['up', 'down', 'left', 'right'];

const ENTITY_TYPES: readonly RoomEntityType[] = [
  'playerSpawn',
  'enemy',
  'boss',
  'rock',
  'pit',
  'trap',
  'tallGrass',
  'reward',
  'bombReward',
  'itemPedestal',
  'activeItem',
  'decoration',
];

interface Cell {
  x: number;
  y: number;
}

function cellKey(cell: Cell): string {
  return `${cell.x},${cell.y}`;
}

function isFloor(template: RoomTemplate, cell: Cell): boolean {
  return template.grid[cell.y]?.[cell.x] === '.';
}

function borderCell(slot: DoorSlot, direction: DoorDirection, size: RoomSize): Cell {
  return doorCellForSize(direction, slot, size);
}

function innerCell(slot: DoorSlot, direction: DoorDirection, size: RoomSize): Cell {
  return innerDoorCellForSize(direction, slot, size);
}

function edgeLength(direction: DoorDirection, size: RoomSize): number {
  return direction === 'up' || direction === 'down' ? size.width : size.height;
}

/** Comprueba que todas las puertas permitidas sean alcanzables entre sí por suelo. */
export function validateRoomTemplate(input: RoomTemplate): RoomValidationResult {
  // El bloqueo es un estado derivado: validar una plantilla cruda debe dar el
  // mismo resultado que validar una plantilla ya normalizada.
  const template = refreshDoorBlocks(cloneTemplate(input));
  const errors: RoomValidationError[] = [];
  const add = (
    code: RoomValidationError['code'],
    message: string,
    extra: Pick<RoomValidationError, 'entityId' | 'direction'> = {},
  ): void => {
    errors.push({ templateId: template.id, code, message, ...extra });
  };

  if (template.id.trim() === '') {
    add('invalid-size', 'El ID de la sala no puede estar vacío');
  }
  if (!Number.isFinite(template.weight) || template.weight <= 0) {
    add('invalid-weight', `Peso inválido: ${template.weight}`);
  }

  const validFloor =
    Number.isInteger(template.floor) && template.floor >= 1 && template.floor <= FLOOR_COUNT;
  if (!validFloor) {
    add('invalid-biome-floor', `Piso inválido: ${template.floor} (1-${FLOOR_COUNT})`);
  }
  if (!ROOM_BIOMES.includes(template.biome)) {
    add('invalid-biome-floor', `Bioma desconocido: ${String(template.biome)}`);
  }

  const { width, height } = template.size;
  const validSize =
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width >= 3 &&
    height >= 3;
  if (!validSize) {
    add('invalid-size', `Tamaño inválido: ${width}x${height}`);
  } else if (!isTemplateSizeForShape(template.shape, template.size)) {
    const allowed = expectedRoomShapeSize(template.shape);
    add(
      'invalid-shape-size',
      `El tamaño ${width}x${height} no corresponde a la forma ${template.shape} (se espera ${allowed.width}x${allowed.height} o el bloque base 15x9)`,
    );
  }

  const gridValid =
    validSize &&
    template.grid.length === height &&
    template.grid.every((row) => row.length === width && /^[.#]+$/.test(row));
  if (!gridValid) {
    add('invalid-grid', `El grid debe tener ${height} filas de ${width} caracteres '#'/'.'`);
  }

  if (gridValid) {
    // Un `#` interior no es un obstáculo válido: las rocas y los huecos son
    // entidades. Solo se exceptúa el cuadrante recortado de la sala en L.
    let foundInternalWall = false;
    for (let y = 1; y < height - 1 && !foundInternalWall; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        if (template.grid[y]?.[x] !== '#') {
          continue;
        }
        if (isLCutoutCell(template.shape, x, y, template.size)) {
          continue;
        }
        add(
          'internal-wall',
          'La sala no puede tener muros internos; usa rocas/huecos como obstáculos',
        );
        foundInternalWall = true;
        break;
      }
    }
  }

  const allowed: Array<{ slot: DoorSlot; direction: DoorDirection }> = [];
  if (validSize && gridValid) {
    for (const direction of DIRECTIONS) {
      const slots = template.doors[direction] ?? [];
      const seen = new Set<string>();
      for (const slot of slots) {
        if (
          !Number.isInteger(slot.index) ||
          slot.index < 0 ||
          slot.index >= edgeLength(direction, template.size)
        ) {
          add('invalid-door-slot', `Índice de puerta fuera del borde ${direction}`, { direction });
          continue;
        }
        const identity = slotIdentity(direction, slot);
        if (seen.has(identity)) {
          add('invalid-door-slot', `Puerta repetida en el borde ${direction}`, { direction });
          continue;
        }
        seen.add(identity);

        const border = borderCell(slot, direction, template.size);
        if (template.grid[border.y]?.[border.x] !== '#') {
          add('door-not-on-wall', `La puerta ${direction}[${slot.index}] no está sobre un muro`, {
            direction,
          });
        }
        if (effectiveAllowed(slot)) {
          allowed.push({ slot, direction });
        }
      }
    }
  }

  const blockers = new Set<string>();
  const seenEntityIds = new Set<string>();
  for (const entity of template.entities) {
    const label = { entityId: entity.id };
    if (entity.id.trim() === '') {
      add('invalid-entity', 'Entidad sin ID', label);
    }
    if (seenEntityIds.has(entity.id)) {
      add('duplicate-entity-id', `ID de entidad repetido: ${entity.id}`, label);
    }
    seenEntityIds.add(entity.id);

    if (!ENTITY_TYPES.includes(entity.type)) {
      add('invalid-entity', `Tipo de entidad desconocido: ${entity.type}`, label);
    }

    const inBounds =
      Number.isInteger(entity.x) &&
      Number.isInteger(entity.y) &&
      entity.x >= 0 &&
      entity.y >= 0 &&
      entity.x < width &&
      entity.y < height;
    if (!inBounds) {
      add('entity-out-of-bounds', `Entidad fuera del grid: ${entity.id}`, label);
    } else if (gridValid && !isFloor(template, entity)) {
      add('entity-not-on-floor', `La entidad ${entity.id} no está sobre suelo`, label);
    }

    if (inBounds && BLOCKING_ENTITIES.includes(entity.type) && entity.noBlockDoors !== true) {
      blockers.add(cellKey(entity));
    }

    if (entity.kind === 'fixed') {
      if (entity.variant.trim() === '') {
        add('invalid-entity', `Variante vacía en ${entity.id}`, label);
      }
    } else {
      if (entity.group.trim() === '' || entity.options.length === 0) {
        add('invalid-entity', `Grupo aleatorio inválido en ${entity.id}`, label);
      }
      for (const option of entity.options) {
        if (option.variant.trim() === '' || !Number.isFinite(option.weight) || option.weight <= 0) {
          add('invalid-entity', `Opción aleatoria inválida en ${entity.id}`, label);
        }
      }
    }
  }

  if (gridValid && allowed.length === 0) {
    add('no-allowed-doors', 'La sala no tiene ninguna puerta permitida');
  }

  if (gridValid && allowed.length > 0 && errors.length === 0) {
    const entries = allowed.map(({ slot, direction }) => ({
      direction,
      slot,
      cell: innerCell(slot, direction, template.size),
    }));
    // Sembrar desde una celda realmente transitable: una puerta forzada con un
    // bloqueador delante tiene su celda interior ocupada y no puede ser origen.
    const seed = entries.find(
      (entry) => isFloor(template, entry.cell) && !blockers.has(cellKey(entry.cell)),
    );
    const visited = new Set<string>(seed ? [cellKey(seed.cell)] : []);
    const queue: Cell[] = seed ? [seed.cell] : [];

    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const next = { x: current.x + dx, y: current.y + dy };
        const key = cellKey(next);
        if (visited.has(key) || blockers.has(key) || !isFloor(template, next)) {
          continue;
        }
        visited.add(key);
        queue.push(next);
      }
    }

    for (const entry of entries) {
      if (!isFloor(template, entry.cell) || !visited.has(cellKey(entry.cell))) {
        add(
          entry.slot.forceOpen ? 'forced-door-blocked' : 'doors-not-connected',
          `La puerta ${entry.direction} no es alcanzable`,
          { direction: entry.direction },
        );
      }
    }
  }

  // Se valida la plantilla original y también la vista expandida; el juego usa
  // la expandida.
  // Validar también esa rejilla evita que la repetición reintroduzca muros o
  // deje puertas aisladas en las salas multi-celda.
  if (gridValid && errors.length === 0) {
    const expanded = expandTemplate(template, template.shape);
    const { width: expandedWidth, height: expandedHeight } = expanded.size;

    let foundInternalWall = false;
    for (let y = 1; y < expandedHeight - 1 && !foundInternalWall; y += 1) {
      for (let x = 1; x < expandedWidth - 1; x += 1) {
        if (expanded.grid[y]?.[x] !== '#') {
          continue;
        }
        if (isLCutoutCell(template.shape, x, y, expanded.size)) {
          continue;
        }
        add('expanded-internal-wall', `Muro interno en la vista expandida (${x},${y})`);
        foundInternalWall = true;
        break;
      }
    }

    const expandedBlockers = new Set(
      expanded.entities
        .filter(
          (entity) =>
            BLOCKING_ENTITIES.includes(entity.type) && entity.noBlockDoors !== true,
        )
        .map((entity) => cellKey(entity)),
    );
    const isExpandedFloor = (cell: Cell): boolean => expanded.grid[cell.y]?.[cell.x] === '.';
    const expandedEntries = DIRECTIONS.flatMap((direction) =>
      expanded.doors[direction]
        .filter((slot) => effectiveAllowed(slot))
        .map((slot) => ({
          direction,
          slot,
          cell: innerDoorCellForSize(direction, slot, expanded.size),
        })),
    );

    if (expandedEntries.length > 0) {
      const seed = expandedEntries.find(
        (entry) => isExpandedFloor(entry.cell) && !expandedBlockers.has(cellKey(entry.cell)),
      );
      const visited = new Set<string>(seed ? [cellKey(seed.cell)] : []);
      const queue: Cell[] = seed ? [seed.cell] : [];
      while (queue.length > 0) {
        const current = queue.shift()!;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const next = { x: current.x + dx, y: current.y + dy };
          const key = cellKey(next);
          if (visited.has(key) || expandedBlockers.has(key) || !isExpandedFloor(next)) {
            continue;
          }
          visited.add(key);
          queue.push(next);
        }
      }

      for (const entry of expandedEntries) {
        if (!isExpandedFloor(entry.cell) || !visited.has(cellKey(entry.cell))) {
          add(
            entry.slot.forceOpen ? 'forced-door-blocked' : 'expanded-doors-not-connected',
            `La puerta ${entry.direction} de la vista expandida no es alcanzable`,
            { direction: entry.direction },
          );
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

/** Valida un conjunto de plantillas y sus IDs únicos antes de escribirlo en disco. */
export function validateRoomLibrary(templates: readonly RoomTemplate[]): RoomValidationResult {
  const errors: RoomValidationError[] = [];
  const seen = new Set<string>();

  for (const template of templates) {
    if (seen.has(template.id)) {
      errors.push({
        templateId: template.id,
        code: 'duplicate-room-id',
        message: `ID de sala repetido: ${template.id}`,
      });
    }
    seen.add(template.id);
    errors.push(...validateRoomTemplate(template).errors);
  }

  return { ok: errors.length === 0, errors };
}
