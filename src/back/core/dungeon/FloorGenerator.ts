import {
  bossExclusionsForFloor,
  pickBossForFloor,
  recordBossForFloor,
} from '@back/core/boss/bossCatalog';
import { loadBundledRoomLibrary } from '@back/core/rooms/bundledRooms';
import { connectionKey, templateConnectionKeys } from '@back/core/rooms/RoomView';
import { RoomLibrary, type RoomQuery } from '@back/core/rooms/RoomLibrary';
import {
  defaultActiveCharges,
  resolveRoomEntities,
  type RoomConnectionRoute,
  type RoomInstance,
  type RoomSecretLink,
} from '@back/core/rooms/RoomInstance';
import type { RoomTemplate } from '@back/core/rooms/types';
import { SeededRng } from '@back/core/rng/SeededRng';
import {
  DUNGEON_GRID_SIZE,
  generateDungeonLayout,
  ROOM_BLOCKS,
} from '@back/core/dungeon/DungeonLayoutGenerator';

export { ROOM_BLOCKS };
import type {
  DungeonDirection,
  DungeonDifficulty,
  DungeonLayout,
  DungeonRoom,
  Door,
  FloorIndex,
  FloorModel,
  FloorTheme,
  Position,
  Room,
  SpecialRoomType,
  TileType,
} from '@back/core/dungeon/types';
import { FLOOR_COUNT } from '@back/core/dungeon/types';

export const FLOOR_WIDTH = DUNGEON_GRID_SIZE * ROOM_BLOCKS;
export const FLOOR_HEIGHT = DUNGEON_GRID_SIZE * ROOM_BLOCKS;
const TILE_SIZE = 16;

/**
 * Sala inicial de cada piso, vacía y fuera de la selección aleatoria. Las dos
 * plantillas existentes se alternan para no necesitar seis salas iniciales.
 */
const START_TEMPLATE_IDS: Record<FloorIndex, string> = {
  1: 'inicio-pradera-01',
  2: 'inicio-sotobosque-01',
  3: 'inicio-pradera-01',
  4: 'inicio-sotobosque-01',
  5: 'inicio-pradera-01',
  6: 'inicio-sotobosque-01',
};

/** Cuevas de pradera del Gran Subterráneo (Brilliant Diamond): verde, rocas sueltas y bosque interior. */
const FLOOR_THEMES: Record<FloorIndex, FloorTheme> = {
  1: {
    name: 'CUEVA PRADERA · ENTRADA',
    wall: 0x121b13,
    wallEdge: 0x26381f,
    ground: 0x627944,
    groundAlt: 0x566a3c,
    grass: 0x8fc63f,
    grassDark: 0x4f9c2f,
    rock: 0x7a7062,
    rockLight: 0xa09480,
  },
  2: {
    name: 'CUEVA PRADERA · SOTOBOSQUE',
    wall: 0x101810,
    wallEdge: 0x223322,
    ground: 0x536740,
    groundAlt: 0x475a35,
    grass: 0x7fba39,
    grassDark: 0x43932b,
    rock: 0x6d675c,
    rockLight: 0x958d7d,
  },
  3: {
    name: 'CUEVA PRADERA · RAÍCES',
    wall: 0x0f1712,
    wallEdge: 0x243526,
    ground: 0x4c613a,
    groundAlt: 0x405232,
    grass: 0x74b036,
    grassDark: 0x3f8a28,
    rock: 0x6a6255,
    rockLight: 0x928a78,
  },
  4: {
    name: 'CUEVA PRADERA · HONGOS',
    wall: 0x15101a,
    wallEdge: 0x2d2336,
    ground: 0x4a5a44,
    groundAlt: 0x3e4c3a,
    grass: 0x8b6fc4,
    grassDark: 0x5f4697,
    rock: 0x625b66,
    rockLight: 0x8b8194,
  },
  5: {
    name: 'CUEVA PRADERA · ABISMO',
    wall: 0x0a1013,
    wallEdge: 0x1c2b30,
    ground: 0x445a52,
    groundAlt: 0x394d46,
    grass: 0x4fae9a,
    grassDark: 0x2f7d6e,
    rock: 0x5b6568,
    rockLight: 0x849093,
  },
  6: {
    name: 'CUEVA PRADERA · NÚCLEO',
    wall: 0x160d0d,
    wallEdge: 0x361e1c,
    ground: 0x5a4a3c,
    groundAlt: 0x4b3d31,
    grass: 0xd0743a,
    grassDark: 0x8f4521,
    rock: 0x6d5a4d,
    rockLight: 0x9a8371,
  },
};

const DIRECTIONS: readonly Position[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

const OPPOSITE: Record<DungeonDirection, DungeonDirection> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

function createGrid<T>(width: number, height: number, value: T): T[][] {
  return Array.from({ length: height }, () => Array.from({ length: width }, () => value));
}

function inBounds(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < FLOOR_WIDTH && y < FLOOR_HEIGHT;
}

function tileAt(tiles: TileType[][], x: number, y: number): TileType {
  return tiles[y]![x]!;
}

function setTile(tiles: TileType[][], x: number, y: number, tile: TileType): void {
  tiles[y]![x] = tile;
}

function near(pos: Position, target: Position, radius: number): boolean {
  return Math.abs(pos.x - target.x) <= radius && Math.abs(pos.y - target.y) <= radius;
}

function carveRect(
  tiles: TileType[][],
  roomMask: boolean[][] | undefined,
  left: number,
  top: number,
  width: number,
  height: number,
  mask = true,
): void {
  for (let y = top; y < top + height; y += 1) {
    for (let x = left; x < left + width; x += 1) {
      if (!inBounds(x, y)) {
        continue;
      }
      setTile(tiles, x, y, 'floor');
      if (mask && roomMask) {
        roomMask[y]![x] = true;
      }
    }
  }
}

/** Pasillo de 2 bloques entre dos casillas vecinas del grafo. */
function carveDoor(tiles: TileType[][], from: Position, to: Position): void {
  const fx = from.x * ROOM_BLOCKS + Math.floor(ROOM_BLOCKS / 2);
  const fy = from.y * ROOM_BLOCKS + Math.floor(ROOM_BLOCKS / 2);
  const tx = to.x * ROOM_BLOCKS + Math.floor(ROOM_BLOCKS / 2);
  const ty = to.y * ROOM_BLOCKS + Math.floor(ROOM_BLOCKS / 2);

  if (fy === ty) {
    carveRect(tiles, undefined, Math.min(fx, tx), fy - 1, Math.abs(tx - fx) + 2, 2, false);
  } else {
    carveRect(tiles, undefined, fx - 1, Math.min(fy, ty), 2, Math.abs(ty - fy) + 2, false);
  }
}

function scatterGrass(
  tiles: TileType[][],
  rng: SeededRng,
  clusters: number,
  spawn: Position,
): void {
  const candidates: Position[] = [];
  for (let y = 1; y < FLOOR_HEIGHT - 1; y += 1) {
    for (let x = 1; x < FLOOR_WIDTH - 1; x += 1) {
      if (tileAt(tiles, x, y) === 'floor' && !near({ x, y }, spawn, 3)) {
        candidates.push({ x, y });
      }
    }
  }

  for (let c = 0; c < clusters && candidates.length > 0; c += 1) {
    const start = rng.pick(candidates);
    const queue: Position[] = [start];
    const seen = new Set<string>();
    let placed = 0;
    const target = rng.int(3, 7);

    while (queue.length > 0 && placed < target) {
      const current = queue.shift()!;
      const key = `${current.x},${current.y}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);

      if (tileAt(tiles, current.x, current.y) === 'floor' && !near(current, spawn, 3)) {
        setTile(tiles, current.x, current.y, 'grass');
        placed += 1;
      }

      for (const dir of DIRECTIONS) {
        const nx = current.x + dir.x;
        const ny = current.y + dir.y;
        if (inBounds(nx, ny) && tileAt(tiles, nx, ny) === 'floor') {
          queue.push({ x: nx, y: ny });
        }
      }
    }
  }
}

function allTargetsReachable(tiles: TileType[][], targets: readonly Position[]): boolean {
  const seen = new Set<string>();
  const [first, ...rest] = targets;
  if (!first) {
    return true;
  }
  const queue: Position[] = [first];
  seen.add(`${first.x},${first.y}`);

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const dir of DIRECTIONS) {
      const nx = current.x + dir.x;
      const ny = current.y + dir.y;
      if (!inBounds(nx, ny)) {
        continue;
      }
      const tile = tileAt(tiles, nx, ny);
      if (tile === 'wall' || tile === 'rock') {
        continue;
      }
      const key = `${nx},${ny}`;
      if (!seen.has(key)) {
        seen.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
  }

  return rest.every((target) => seen.has(`${target.x},${target.y}`));
}

function scatterRocks(
  tiles: TileType[][],
  roomMask: boolean[][],
  rng: SeededRng,
  count: number,
  targets: readonly Position[],
): void {
  const candidates: Position[] = [];
  for (let y = 1; y < FLOOR_HEIGHT - 1; y += 1) {
    for (let x = 1; x < FLOOR_WIDTH - 1; x += 1) {
      if (
        roomMask[y]![x] === true &&
        tileAt(tiles, x, y) === 'floor' &&
        !near({ x, y }, targets[0]!, 4)
      ) {
        candidates.push({ x, y });
      }
    }
  }

  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = rng.int(0, i);
    const a = candidates[i]!;
    const b = candidates[j]!;
    candidates[i] = b;
    candidates[j] = a;
  }

  let placed = 0;
  for (const pos of candidates) {
    if (placed >= count) {
      break;
    }
    if (targets.some((target) => near(pos, target, 1))) {
      continue;
    }
    setTile(tiles, pos.x, pos.y, 'rock');
    if (allTargetsReachable(tiles, targets)) {
      placed += 1;
    } else {
      setTile(tiles, pos.x, pos.y, 'floor');
    }
  }
}

function roomBounds(cells: Position[]): Room {
  const xs = cells.map((cell) => cell.x);
  const ys = cells.map((cell) => cell.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);
  return {
    x: minX * ROOM_BLOCKS + 1,
    y: minY * ROOM_BLOCKS + 1,
    width: (maxX - minX + 1) * ROOM_BLOCKS - 2,
    height: (maxY - minY + 1) * ROOM_BLOCKS - 2,
  };
}

/** Casilla que falta en el bloque 2x2 de una sala en L. */
function lCutoutCell(room: DungeonRoom): Position | null {
  if (room.shape !== 'L' || room.cells.length !== 3) {
    return null;
  }
  const occupied = new Set(room.cells.map((cell) => `${cell.x},${cell.y}`));
  const xs = room.cells.map((cell) => cell.x);
  const ys = room.cells.map((cell) => cell.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  if (maxX - minX !== 1 || maxY - minY !== 1) {
    return null;
  }
  for (const y of [minY, maxY]) {
    for (const x of [minX, maxX]) {
      if (!occupied.has(`${x},${y}`)) {
        return { x, y };
      }
    }
  }
  return null;
}

/** Tallar una L deja el cuadrante sobrante como muro: hueco libre del piso. */
function carveRoom(
  tiles: TileType[][],
  roomMask: boolean[][],
  room: DungeonRoom,
  rect: Room,
): void {
  carveRect(tiles, roomMask, rect.x, rect.y, rect.width, rect.height);
  const cutout = lCutoutCell(room);
  if (!cutout) {
    return;
  }
  const left = cutout.x * ROOM_BLOCKS;
  const top = cutout.y * ROOM_BLOCKS;
  for (let y = top; y < top + ROOM_BLOCKS; y += 1) {
    for (let x = left; x < left + ROOM_BLOCKS; x += 1) {
      if (!inBounds(x, y)) {
        continue;
      }
      setTile(tiles, x, y, 'wall');
      roomMask[y]![x] = false;
    }
  }
}

let cachedLibrary: RoomLibrary | undefined;

function getRoomLibrary(): RoomLibrary {
  cachedLibrary ??= loadBundledRoomLibrary();
  return cachedLibrary;
}

/**
 * Busca una plantilla lo más específica posible. Si no existe para ese tipo
 * o forma, relaja los filtros por orden hasta encontrar una del piso.
 */
function pickRoomTemplate(
  library: RoomLibrary,
  index: FloorIndex,
  special: SpecialRoomType,
  shape: DungeonRoom['shape'],
  connections: readonly string[],
  rng: SeededRng,
): RoomTemplate {
  const directions = [
    ...new Set(connections.map((key) => key.split(':')[0]!)),
  ] as readonly DungeonDirection[];
  const specificities: RoomQuery[] = [
    { type: special, shape },
    { type: special },
    { shape },
    {},
  ];
  // En cada nivel de especificidad se prueba primero la pool de la pareja y
  // después el catálogo completo. Así las salas de una pool se prefieren, pero
  // una pool todavía incompleta (por ejemplo, sin jefe propio) puede apoyarse
  // en el resto del contenido en vez de romper la generación.
  const baseQueries: RoomQuery[] = specificities.flatMap((query) => [
    { ...query, floor: index },
    query,
  ]);
  // Primero exige bandas exactas; si la forma en L está orientada de otro modo
  // y no existe plantilla para esa cara cóncava, se relaja a direcciones como
  // antes de añadir la validación por banda.
  const strictQueries = baseQueries.map((query) => ({
    ...query,
    targetShape: shape,
    directions,
    connections,
  }));
  const looseQueries = baseQueries.map((query) => ({
    ...query,
    targetShape: shape,
    directions,
  }));

  for (const query of [...strictQueries, ...looseQueries]) {
    if (library.query(query).length > 0) {
      return library.pick(query, rng);
    }
  }
  throw new Error('No hay plantillas de sala disponibles');
}

interface RoomCellBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function roomCellBounds(room: DungeonRoom): RoomCellBounds {
  const xs = room.cells.map((cell) => cell.x);
  const ys = room.cells.map((cell) => cell.y);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

function cellKey(cell: Position): string {
  return `${cell.x},${cell.y}`;
}

/** Dirección, banda y cara de una puerta vistas desde una sala concreta. */
function doorConnection(room: DungeonRoom, door: Door): {
  direction: DungeonDirection;
  band: number;
  inner: boolean;
} {
  const bounds = roomCellBounds(room);
  const dx = door.to.x - door.from.x;
  const dy = door.to.y - door.from.y;
  const direction: DungeonDirection =
    dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up';
  const band =
    direction === 'up' || direction === 'down'
      ? door.from.x - bounds.minX
      : door.from.y - bounds.minY;
  const inner =
    door.to.x >= bounds.minX &&
    door.to.x <= bounds.maxX &&
    door.to.y >= bounds.minY &&
    door.to.y <= bounds.maxY;
  return { direction, band, inner };
}

/** Misma puerta tal como la ve el grafo; útil en tests y diagnóstico. */
export function roomConnectionKey(room: DungeonRoom, door: Door): string {
  const { direction, band, inner } = doorConnection(room, door);
  return connectionKey(direction, band, inner);
}

/**
 * Convierte las puertas del grafo en claves de ranura y guarda, para cada una,
 * el vecino exacto y la clave que la vista destino debe abrir.
 */
function roomConnectionRouting(
  room: DungeonRoom,
  rooms: readonly DungeonRoom[],
): { connections: string[]; routes: Record<string, RoomConnectionRoute> } {
  const roomByCell = new Map<string, number>();
  rooms.forEach((candidate, index) => {
    for (const cell of candidate.cells) {
      roomByCell.set(cellKey(cell), index);
    }
  });

  const keys = new Set<string>();
  const routes: Record<string, RoomConnectionRoute> = {};
  for (const door of room.doors) {
    const { direction, band, inner } = doorConnection(room, door);
    const key = connectionKey(direction, band, inner);
    keys.add(key);

    const targetIndex = roomByCell.get(cellKey(door.to));
    if (targetIndex === undefined) {
      continue;
    }
    const targetBounds = roomCellBounds(rooms[targetIndex]!);
    const targetDirection = OPPOSITE[direction];
    const targetBand =
      targetDirection === 'up' || targetDirection === 'down'
        ? door.to.x - targetBounds.minX
        : door.to.y - targetBounds.minY;
    // La cara cóncava de una L se ve desde fuera desde el otro lado.
    const targetInner =
      door.from.x >= targetBounds.minX &&
      door.from.x <= targetBounds.maxX &&
      door.from.y >= targetBounds.minY &&
      door.from.y <= targetBounds.maxY;
    const targetKey = connectionKey(targetDirection, targetBand, targetInner);
    routes[key] ??= { room: targetIndex, targetKey };
  }

  return { connections: [...keys], routes };
}

/** Clave de conexión de una puerta concreta vista desde una sala. */
function doorKeyFor(room: DungeonRoom, from: Position, to: Position): string {
  const link = doorConnection(room, { from, to });
  return connectionKey(link.direction, link.band, link.inner);
}

/** Enlace latente de una sala oculta con la sala que comparte su muro. */
function secretLinkFor(layout: DungeonLayout, hiddenIndex: number): RoomSecretLink | null {
  const hidden = layout.rooms[hiddenIndex]!;
  const cell = hidden.cells[0];
  if (!cell) {
    return null;
  }
  for (const direction of DIRECTIONS) {
    const neighbor = { x: cell.x + direction.x, y: cell.y + direction.y };
    const parentIndex = layout.rooms.findIndex(
      (room, index) =>
        index !== hiddenIndex &&
        room.hidden !== true &&
        room.cells.some((candidate) => candidate.x === neighbor.x && candidate.y === neighbor.y),
    );
    if (parentIndex < 0) {
      continue;
    }
    const parent = layout.rooms[parentIndex]!;
    return {
      parent: parentIndex,
      parentKey: doorKeyFor(parent, neighbor, cell),
      secretKey: doorKeyFor(hidden, cell, neighbor),
    };
  }
  return null;
}

/** Filtra el enrutamiento del grafo por las ranuras que la plantilla permite. */
function allowedRouting(
  routing: { connections: string[]; routes: Record<string, RoomConnectionRoute> },
  instance: RoomInstance,
  instances: readonly RoomInstance[],
  library: RoomLibrary,
): { connections: string[]; connectionRoutes: Record<string, RoomConnectionRoute> } {
  const template = library.find(instance.templateId);
  if (!template) {
    return { connections: [], connectionRoutes: {} };
  }
  const allowed = templateConnectionKeys(template, instance.shape);
  const connections = routing.connections.filter((key) => allowed.has(key));
  const connectionRoutes: Record<string, RoomConnectionRoute> = {};
  for (const [key, route] of Object.entries(routing.routes)) {
    if (!allowed.has(key)) {
      continue;
    }
    const target = instances[route.room];
    if (!target) {
      continue;
    }
    const targetTemplate = library.find(target.templateId);
    if (!targetTemplate || !templateConnectionKeys(targetTemplate, target.shape).has(route.targetKey)) {
      continue;
    }
    connectionRoutes[key] = route;
  }
  return { connections, connectionRoutes };
}

function buildInstances(
  layout: DungeonLayout,
  index: FloorIndex,
  seed: number,
  rooms: Room[],
  tiles: TileType[][],
  usedBossIds: string[],
): RoomInstance[] {
  const library = getRoomLibrary();
  const startRoom = layout.rooms.findIndex((room) =>
    room.cells.some((cell) => cell.x === layout.start.x && cell.y === layout.start.y),
  );
  const isWalkable = (x: number, y: number): boolean =>
    inBounds(x, y) && tileAt(tiles, x, y) !== 'wall' && tileAt(tiles, x, y) !== 'rock';

  const instances: RoomInstance[] = layout.rooms.map((dungeonRoom, position) => {
    const roomRng = new SeededRng(
      (seed ^ Math.imul(dungeonRoom.id + 1, 0x85ebca6b) ^ Math.imul(index, 0xc2b2ae35)) >>> 0,
    );
    const isStart = position === startRoom;
    const routing = roomConnectionRouting(dungeonRoom, layout.rooms);
    const { connections } = routing;
    const template = isStart
      ? library.find(START_TEMPLATE_IDS[index])
      : pickRoomTemplate(
          library,
          index,
          dungeonRoom.special,
          dungeonRoom.shape,
          connections,
          roomRng,
        );
    if (!template) {
      throw new Error(`Falta la plantilla inicial ${START_TEMPLATE_IDS[index]}`);
    }
    const rect = rooms[position]!;
    let entities = resolveRoomEntities(template, dungeonRoom.id, rect, roomRng, isWalkable);
    if (dungeonRoom.special === 'boss') {
      const bossRng = new SeededRng(
        (seed ^ Math.imul(dungeonRoom.id + 1, 0x27d4eb2f) ^ Math.imul(index, 0x165667b1)) >>> 0,
      );
      const bossId = pickBossForFloor(
        index,
        bossRng,
        bossExclusionsForFloor(usedBossIds, index),
      );
      recordBossForFloor(usedBossIds, index, bossId);
      if (!entities.some((entity) => entity.type === 'boss')) {
        throw new Error(`La plantilla de jefe ${template.id} no tiene entidad boss`);
      }
      entities = entities.map((entity) =>
        entity.type === 'boss' ? { ...entity, variant: bossId } : entity,
      );
    }
    const secretLink = dungeonRoom.hidden ? secretLinkFor(layout, position) : null;
    return {
      roomId: dungeonRoom.id,
      templateId: template.id,
      shape: dungeonRoom.shape,
      special: isStart ? 'start' : dungeonRoom.special,
      rect,
      lockDoors: template.lockDoors ?? true,
      activeCharges: template.activeCharges ?? defaultActiveCharges(dungeonRoom.shape),
      entities,
      connections,
      connectionRoutes: routing.routes,
      ...(dungeonRoom.hidden ? { hidden: true } : {}),
      ...(secretLink ? { secretLink } : {}),
    };
  });

  // Una puerta auto-bloqueada (o cerrada por el autor) nunca es punto de
  // conexión. Se filtran las claves de ambas salas para que el grafo y la vista
  // coincidan exactamente.
  return instances.map((instance) => {
    const { connections, connectionRoutes } = allowedRouting(
      { connections: instance.connections, routes: instance.connectionRoutes },
      instance,
      instances,
      library,
    );
    return { ...instance, connections, connectionRoutes };
  });
}

/** Genera un piso determinista a partir del esqueleto de salas. */
export function generateFloor(
  index: FloorIndex,
  seed: number,
  difficulty: DungeonDifficulty = 'normal',
  usedBossIds: string[] = [],
): FloorModel {
  const rng = new SeededRng((seed + index * 0x9e3779b9) >>> 0);
  const layout: DungeonLayout = generateDungeonLayout({ depth: index, seed, difficulty });
  const tiles = createGrid<TileType>(FLOOR_WIDTH, FLOOR_HEIGHT, 'wall');
  const roomMask = createGrid<boolean>(FLOOR_WIDTH, FLOOR_HEIGHT, false);

  const rooms: Room[] = [];
  for (const room of layout.rooms) {
    const rect = roomBounds(room.cells);
    carveRoom(tiles, roomMask, room, rect);
    rooms.push(rect);
  }
  for (const room of layout.rooms) {
    for (const door of room.doors) {
      carveDoor(tiles, door.from, door.to);
    }
  }

  const spawn: Position = {
    x: layout.start.x * ROOM_BLOCKS + Math.floor(ROOM_BLOCKS / 2),
    y: layout.start.y * ROOM_BLOCKS + Math.floor(ROOM_BLOCKS / 2),
  };
  const clusters = Math.max(16, Math.round(layout.rooms.length * 3));
  scatterGrass(tiles, rng, clusters, spawn);
  const rockCount = Math.max(8, Math.round(layout.rooms.length * (index === 1 ? 1.2 : 1.8)));
  const rockTargets: Position[] = [
    spawn,
    ...layout.rooms
      .filter((room) => room.hidden !== true)
      .flatMap((room) =>
        room.cells.map((cell) => ({
          x: cell.x * ROOM_BLOCKS + Math.floor(ROOM_BLOCKS / 2),
          y: cell.y * ROOM_BLOCKS + Math.floor(ROOM_BLOCKS / 2),
        })),
      ),
  ];
  scatterRocks(tiles, roomMask, rng, rockCount, rockTargets);

  for (let y = spawn.y - 1; y <= spawn.y + 1; y += 1) {
    for (let x = spawn.x - 1; x <= spawn.x + 1; x += 1) {
      if (inBounds(x, y)) {
        setTile(tiles, x, y, 'floor');
      }
    }
  }

  const instances = buildInstances(layout, index, seed, rooms, tiles, usedBossIds);

  return {
    index,
    seed,
    width: FLOOR_WIDTH,
    height: FLOOR_HEIGHT,
    tileSize: TILE_SIZE,
    tiles,
    spawn,
    rooms,
    layout,
    instances,
    theme: FLOOR_THEMES[index],
  };
}

/** Genera los seis pisos de una run con la misma seed base y dificultad. */
export function generateRunFloors(
  seed: number,
  difficulty: DungeonDifficulty = 'normal',
  usedBossIds: string[] = [],
): FloorModel[] {
  return Array.from({ length: FLOOR_COUNT }, (_value, offset) =>
    generateFloor((offset + 1) as FloorIndex, seed, difficulty, usedBossIds),
  );
}

/** Los dos primeros pisos; se conserva para pruebas y herramientas puntuales. */
export function generateFirstTwoFloors(
  seed: number,
  difficulty: DungeonDifficulty = 'normal',
  usedBossIds: string[] = [],
): FloorModel[] {
  return generateRunFloors(seed, difficulty, usedBossIds).slice(0, 2);
}

export interface SecretReveal {
  roomIndex: number;
  parentIndex: number;
  secretKey: string;
  parentKey: string;
}

/**
 * Abre una sala oculta: registra la puerta en ambos lados del grafo y refresca
 * las conexiones de las dos salas. El llamador debe reconstruir sus vistas.
 */
export function revealSecretRoom(floor: FloorModel, roomIndex: number): SecretReveal | null {
  const room = floor.layout.rooms[roomIndex];
  const instance = floor.instances[roomIndex];
  if (!room || !instance || room.hidden !== true || !instance.secretLink) {
    return null;
  }
  const link = instance.secretLink;
  const parent = floor.layout.rooms[link.parent];
  const secretCell = room.cells[0];
  if (!parent || !secretCell) {
    return null;
  }
  const parentCell = parent.cells.find(
    (cell) =>
      Math.abs(cell.x - secretCell.x) + Math.abs(cell.y - secretCell.y) === 1,
  );
  if (!parentCell) {
    return null;
  }

  const hasDoor = (doors: readonly Door[], from: Position, to: Position): boolean =>
    doors.some(
      (door) =>
        door.from.x === from.x &&
        door.from.y === from.y &&
        door.to.x === to.x &&
        door.to.y === to.y,
    );
  if (!hasDoor(room.doors, secretCell, parentCell)) {
    room.doors.push({ from: { ...secretCell }, to: { ...parentCell } });
  }
  if (!hasDoor(parent.doors, parentCell, secretCell)) {
    parent.doors.push({ from: { ...parentCell }, to: { ...secretCell } });
  }

  room.hidden = false;
  instance.hidden = false;

  const library = getRoomLibrary();
  for (const index of [roomIndex, link.parent]) {
    const target = floor.instances[index]!;
    const routing = roomConnectionRouting(floor.layout.rooms[index]!, floor.layout.rooms);
    const resolved = allowedRouting(routing, target, floor.instances, library);
    target.connections = resolved.connections;
    target.connectionRoutes = resolved.connectionRoutes;
  }

  return {
    roomIndex,
    parentIndex: link.parent,
    secretKey: link.secretKey,
    parentKey: link.parentKey,
  };
}
