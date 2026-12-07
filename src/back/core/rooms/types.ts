import type { FloorIndex } from '@back/core/dungeon/types';

/** Tipos de sala que el generador podrá seleccionar. */
export type RoomType =
  | 'start'
  | 'normal'
  | 'boss'
  | 'treasure'
  | 'shop'
  | 'secret'
  | 'superSecret'
  | 'arcade';

/**
 * Las formas del editor. Sus tamaños fijos viven en `roomShapes.ts`
 * (`ROOM_SHAPE_SPECS`); el grid de la plantilla ya no define el hueco.
 * Las formas multi-celda comparten un único muro en la costura:
 * `2x1` = 29x9, `1x2` = 15x17, `2x2`/`L` = 29x17.
 * `thinH`/`thinV` son variantes de un solo eje con grosor reducido.
 */
export type RoomShape =
  | '1x1'
  | '2x1'
  | '1x2'
  | '2x2'
  | 'L'
  | 'thinH'
  | 'thinV'
  | 'corridor'
  | 'small';

export type RoomBiome = 'cueva-pradera-entrada' | 'cueva-pradera-sotobosque';

/** Biomas conocidos; el piso de la plantilla ya no está atado a uno concreto. */
export const ROOM_BIOMES: readonly RoomBiome[] = [
  'cueva-pradera-entrada',
  'cueva-pradera-sotobosque',
];

export type DoorDirection = 'up' | 'down' | 'left' | 'right';

export type RoomEntityType =
  | 'playerSpawn'
  | 'enemy'
  | 'boss'
  | 'rock'
  | 'pit'
  | 'trap'
  | 'tallGrass'
  | 'reward'
  | 'bombReward'
  | 'itemPedestal'
  | 'activeItem'
  | 'decoration';

/**
 * Las rocas, los huecos y la hierba alta cortan el paso; el resto de entidades no.
 * Una entidad puede eximirse con `noBlockDoors` (por ejemplo una «caca»).
 */
export const BLOCKING_ENTITIES: readonly RoomEntityType[] = ['rock', 'pit', 'tallGrass'];

export interface RoomSize {
  width: number;
  height: number;
}

/**
 * Ranura fija de una puerta en un borde. Siempre existe: `allowed` es el
 * estado abierto/cerrado, nunca una señal de ausencia.
 */
export interface DoorSlot {
  index: number;
  allowed: boolean;
  /** Banda perpendicular del borde; solo se usa en los bordes cóncavos de una L. */
  edgeCell?: number;
  /** Fuerza la apertura aunque haya un bloqueador delante (NoBlockDoors). */
  forceOpen?: boolean;
  /** Derivado: hay una entidad sólida en la celda interior de la puerta. */
  autoBlocked?: boolean;
}

export type RoomDoorMask = Record<DoorDirection, DoorSlot[]>;

export interface RoomEntityOption {
  variant: string;
  weight: number;
}

export interface BaseRoomEntity {
  id: string;
  type: RoomEntityType;
  x: number;
  y: number;
  /** Exime a esta entidad del bloqueo automático de puertas. */
  noBlockDoors?: boolean;
}

/** Entidad fija: siempre aparece con la misma variante. */
export interface FixedRoomEntity extends BaseRoomEntity {
  kind: 'fixed';
  variant: string;
}

/** Marcador aleatorio: la variante se resuelve por seed al instanciar la sala. */
export interface RandomRoomEntity extends BaseRoomEntity {
  kind: 'random';
  group: string;
  options: RoomEntityOption[];
}

export type RoomEntity = FixedRoomEntity | RandomRoomEntity;

/** Plantilla serializable en JSON. No contiene sprites, escenas ni capturas. */
export interface RoomTemplate {
  id: string;
  type: RoomType;
  biome: RoomBiome;
  floor: FloorIndex;
  weight: number;
  shape: RoomShape;
  size: RoomSize;
  /** Filas de `#` (pared) y `.` (suelo). Una fila por unidad de `height`. */
  grid: string[];
  doors: RoomDoorMask;
  entities: RoomEntity[];
  /** false en salas con trampas que no cierran puertas (por defecto true). */
  lockDoors?: boolean;
  /** Cargas que da al objeto activo; si falta se decide por `shape`. */
  activeCharges?: number;
}

export type RoomValidationCode =
  | 'duplicate-room-id'
  | 'invalid-size'
  | 'invalid-shape-size'
  | 'invalid-grid'
  | 'internal-wall'
  | 'expanded-internal-wall'
  | 'invalid-weight'
  | 'invalid-biome-floor'
  | 'invalid-door-slot'
  | 'door-not-on-wall'
  | 'no-allowed-doors'
  | 'doors-not-connected'
  | 'expanded-doors-not-connected'
  | 'forced-door-blocked'
  | 'duplicate-entity-id'
  | 'entity-out-of-bounds'
  | 'entity-not-on-floor'
  | 'invalid-entity';

export interface RoomValidationError {
  templateId: string;
  code: RoomValidationCode;
  message: string;
  entityId?: string;
  direction?: DoorDirection;
}

export interface RoomValidationResult {
  ok: boolean;
  errors: RoomValidationError[];
}
