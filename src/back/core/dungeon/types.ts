import type { RoomInstance } from '@back/core/rooms/RoomInstance';

export type TileType = 'wall' | 'floor' | 'grass' | 'rock';

export interface Position {
  x: number;
  y: number;
}

export interface Room {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type FloorIndex = 1 | 2;
export type DungeonDifficulty = 'normal' | 'hard';
export type DungeonDirection = 'up' | 'down' | 'left' | 'right';
/**
 * Subconjunto de `RoomShape` que el generador puede colocar en el mapa.
 * `2x1` es la sala «lineal H» (30x9) y `1x2` la «lineal V» (15x18); los tamaños
 * fijos de las siete formas del editor están en `rooms/roomShapes.ts`.
 */
export type DungeonRoomShape = '1x1' | '2x1' | '1x2' | '2x2' | 'L';
export type SpecialRoomType =
  | 'start'
  | 'normal'
  | 'boss'
  | 'shop'
  | 'treasure'
  | 'sacrifice'
  | 'arcade'
  | 'secret'
  | 'superSecret';

export interface Door {
  from: Position;
  to: Position;
}

/** Nodo del grafo. Puede ocupar varias casillas (salas grandes). */
export interface DungeonRoom {
  id: number;
  cells: Position[];
  doors: Door[];
  shape: DungeonRoomShape;
  special: SpecialRoomType;
  /** Sala ya generada pero oculta hasta que una bomba abre su puerta. */
  hidden?: boolean;
}

export interface SecretRoomPlacement {
  type: 'secret' | 'superSecret';
  cell: Position;
  /** Alternativas ordenadas por idoneidad, para elegir una con muros despejados. */
  options?: Position[];
  /** Índice en `DungeonLayout.rooms` de la sala oculta que representa este hueco. */
  roomId?: number;
}

/** Esqueleto de salas: grafo + habitaciones especiales, sin contenido. */
export interface DungeonLayout {
  depth: FloorIndex;
  seed: number;
  difficulty: DungeonDifficulty;
  targetRooms: number;
  isXl: boolean;
  gridSize: number;
  start: Position;
  rooms: DungeonRoom[];
  specials: SecretRoomPlacement[];
  deadEnds: number;
}

export interface FloorTheme {
  name: string;
  wall: number;
  wallEdge: number;
  ground: number;
  groundAlt: number;
  grass: number;
  grassDark: number;
  rock: number;
  rockLight: number;
}

export interface FloorModel {
  index: FloorIndex;
  seed: number;
  width: number;
  height: number;
  tileSize: number;
  tiles: TileType[][];
  spawn: Position;
  rooms: Room[];
  layout: DungeonLayout;
  instances: RoomInstance[];
  theme: FloorTheme;
}

export function isSolid(tile: TileType): boolean {
  return tile === 'wall' || tile === 'rock';
}
