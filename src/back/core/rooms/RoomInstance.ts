import type { Room } from '@back/core/dungeon/types';
import { SeededRng } from '@back/core/rng/SeededRng';
import type {
  RandomRoomEntity,
  RoomEntityType,
  RoomShape,
  RoomTemplate,
} from '@back/core/rooms/types';

export interface ResolvedRoomEntity {
  /** ID único dentro del piso: `idDeSala:idDeEntidad`. */
  id: string;
  sourceId: string;
  type: RoomEntityType;
  variant: string;
  /** Coordenadas en tiles del piso, no en celdas de la plantilla. */
  x: number;
  y: number;
}

/** Enrutamiento exacto de una puerta: vecino y clave que abre la sala destino. */
export interface RoomConnectionRoute {
  room: number;
  targetKey: string;
}

/** Necesario para abrir el muro oculto cuando explota la bomba. */
export interface RoomSecretLink {
  /** Índice de la sala padre en el piso. */
  parent: number;
  /** Clave de la puerta vista desde esta sala oculta. */
  secretKey: string;
  /** Clave de la misma puerta vista desde la sala padre. */
  parentKey: string;
}

export interface RoomInstance {
  roomId: number;
  templateId: string;
  shape: RoomShape;
  special: RoomTemplate['type'];
  rect: Room;
  lockDoors: boolean;
  activeCharges: number;
  entities: ResolvedRoomEntity[];
  /** Claves de las puertas del grafo que esta sala debe dejar abiertas. */
  connections: string[];
  /** Misma información con el destino exacto de cada clave (banda incluida). */
  connectionRoutes: Record<string, RoomConnectionRoute>;
  /** Sala oculta hasta que una bomba revele su celda. */
  hidden?: boolean;
  /** Enlace latente hacia la sala padre; se activa al revelar la secreta. */
  secretLink?: RoomSecretLink;
}

/** Resuelve el peso de un marcador aleatorio sin consumir RNG en las entidades fijas. */
export function resolveVariant(entity: RandomRoomEntity, rng: SeededRng): string {
  const total = entity.options.reduce((sum, option) => sum + option.weight, 0);
  let roll = rng.next() * total;
  for (const option of entity.options) {
    roll -= option.weight;
    if (roll < 0) {
      return option.variant;
    }
  }
  return entity.options[entity.options.length - 1]!.variant;
}

/** Cargas que entrega una sala al completarla, antes de aplicar el `override` de la plantilla. */
export function defaultActiveCharges(shape: RoomShape): number {
  return shape === '2x2' || shape === 'L' ? 2 : 1;
}

function mapToTile(value: number, size: number, start: number, length: number): number {
  return start + Math.min(length - 1, Math.floor(((value + 0.5) * length) / size));
}

function nearestFloor(
  isFloor: (x: number, y: number) => boolean,
  x: number,
  y: number,
  rect: Room,
): { x: number; y: number } | null {
  for (let radius = 0; radius <= 3; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (
          nx >= rect.x &&
          ny >= rect.y &&
          nx < rect.x + rect.width &&
          ny < rect.y + rect.height &&
          isFloor(nx, ny)
        ) {
          return { x: nx, y: ny };
        }
      }
    }
  }
  return null;
}

/**
 * Traduce las entidades de la plantilla a tiles del piso. Los marcadores
 * aleatorios se resuelven aquí con la seed de la sala, así que una recompensa
 * aleatoria ya muestra su variante concreta al cargar la sala.
 */
export function resolveRoomEntities(
  template: RoomTemplate,
  roomId: number,
  rect: Room,
  rng: SeededRng,
  isFloor: (x: number, y: number) => boolean,
): ResolvedRoomEntity[] {
  const resolved: ResolvedRoomEntity[] = [];

  for (const entity of template.entities) {
    const tile = nearestFloor(
      isFloor,
      mapToTile(entity.x, template.size.width, rect.x, rect.width),
      mapToTile(entity.y, template.size.height, rect.y, rect.height),
      rect,
    );
    if (!tile) {
      continue;
    }
    const rawVariant = entity.kind === 'fixed' ? entity.variant : resolveVariant(entity, rng);
    // El pedestal de objeto se resuelve en la partida (pool, desbloqueos y no
    // repetición); aquí solo se marca el tipo para que llegue como pedestal.
    // La variante se conserva para que la vista expandida lo reconozca aunque
    // el marcador aleatorio siga siendo de tipo `reward` en la plantilla.
    const isPedestal =
      entity.type === 'itemPedestal' ||
      (entity.type === 'reward' && rawVariant === 'itemPedestal');
    const type = isPedestal ? 'itemPedestal' : entity.type;
    const variant = rawVariant;
    resolved.push({
      id: `${roomId}:${entity.id}`,
      sourceId: entity.id,
      type,
      variant,
      x: tile.x,
      y: tile.y,
    });
  }

  return resolved;
}
