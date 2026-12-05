import { roomPoolForFloor, type FloorIndex } from '@back/core/dungeon/types';
import { SeededRng } from '@back/core/rng/SeededRng';
import { effectiveAllowed, refreshDoorBlocks } from '@back/core/rooms/doorSlots';
import { templateConnectionKeys } from '@back/core/rooms/RoomView';
import type {
  DoorDirection,
  RoomBiome,
  RoomShape,
  RoomTemplate,
  RoomType,
} from '@back/core/rooms/types';
import { validateRoomLibrary } from '@back/core/rooms/validateRoomTemplate';

export interface RoomQuery {
  type?: RoomType;
  biome?: RoomBiome;
  floor?: FloorIndex;
  shape?: RoomShape;
  /** Exige que la sala tenga al menos una puerta permitida en ese borde. */
  direction?: DoorDirection;
  /** Exige puerta permitida en todos esos bordes (direcciones del grafo). */
  directions?: readonly DoorDirection[];
  /** Exige las claves exactas (dirección + banda + cara) del grafo. */
  connections?: readonly string[];
  /**
   * Forma real de la sala del piso. Las plantillas base 15x9 se expanden a la
   * forma destino, así que las claves de conexión deben calcularse con esta
   * forma y no con la de la plantilla.
   */
  targetShape?: RoomShape;
}

function hasAllowedDoor(template: RoomTemplate, direction: DoorDirection): boolean {
  return (template.doors[direction] ?? []).some((slot) => effectiveAllowed(slot));
}

/** Biblioteca inmutable de plantillas válidas con selección ponderada por seed. */
export class RoomLibrary {
  private readonly templates: readonly RoomTemplate[];

  constructor(templates: readonly RoomTemplate[]) {
    const validation = validateRoomLibrary(templates);
    if (!validation.ok) {
      const detail = validation.errors
        .map((error) => `${error.templateId}: ${error.code} (${error.message})`)
        .join('; ');
      throw new Error(`Biblioteca de salas inválida: ${detail}`);
    }
    this.templates = templates.map((template) => {
      const copy = JSON.parse(JSON.stringify(template)) as RoomTemplate;
      return refreshDoorBlocks(copy);
    });
  }

  get size(): number {
    return this.templates.length;
  }

  all(): readonly RoomTemplate[] {
    return this.templates;
  }

  find(id: string): RoomTemplate | undefined {
    return this.templates.find((template) => template.id === id);
  }

  query(filters: RoomQuery = {}): readonly RoomTemplate[] {
    return this.templates.filter((template) => {
      // Las salas iniciales son fijas por piso: nunca entran en la selección aleatoria.
      if (filters.type === undefined && template.type === 'start') {
        return false;
      }
      if (filters.type !== undefined && template.type !== filters.type) {
        return false;
      }
      if (filters.biome !== undefined && template.biome !== filters.biome) {
        return false;
      }
      // `floor` selecciona la pool de la pareja (1-2, 3-4, 5-6): una sala
      // marcada con el piso 2 también puede salir en el piso 1.
      if (
        filters.floor !== undefined &&
        roomPoolForFloor(template.floor) !== roomPoolForFloor(filters.floor)
      ) {
        return false;
      }
      if (filters.shape !== undefined && template.shape !== filters.shape) {
        return false;
      }
      if (filters.direction !== undefined && !hasAllowedDoor(template, filters.direction)) {
        return false;
      }
      if (
        filters.directions !== undefined &&
        !filters.directions.every((direction) => hasAllowedDoor(template, direction))
      ) {
        return false;
      }
      if (filters.connections !== undefined && filters.connections.length > 0) {
        const available = templateConnectionKeys(
          template,
          filters.targetShape ?? filters.shape ?? template.shape,
        );
        if (!filters.connections.every((key) => available.has(key))) {
          return false;
        }
      }
      return true;
    });
  }

  /** Elige una plantilla según `weight`. Misma seed + misma consulta = misma sala. */
  pick(filters: RoomQuery, rng: SeededRng): RoomTemplate {
    const pool = this.query(filters);
    const first = pool[0];
    if (!first) {
      throw new Error('No hay plantillas que coincidan con la consulta');
    }

    const total = pool.reduce((sum, template) => sum + template.weight, 0);
    let roll = rng.next() * total;
    for (const template of pool) {
      roll -= template.weight;
      if (roll < 0) {
        return template;
      }
    }
    return pool[pool.length - 1]!;
  }
}
