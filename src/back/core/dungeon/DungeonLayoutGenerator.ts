import { SeededRng } from '@back/core/rng/SeededRng';
import type {
  DungeonDirection,
  DungeonDifficulty,
  DungeonLayout,
  DungeonRoom,
  DungeonRoomShape,
  FloorIndex,
  Position,
  SecretRoomPlacement,
} from '@back/core/dungeon/types';

/** Cuadrícula lógica de salas. El centro exacto es la sala inicial. */
export const DUNGEON_GRID_SIZE = 13;
/** Bloques por lado de una sala base. */
export const ROOM_BLOCKS = 14;

const MAX_ATTEMPTS = 80;
const XL_CHANCE = 0.02;
const BIG_ROOM_CHANCE = 0.16;
const EXPANSION_CHANCE = 0.5;

const DIRECTIONS: readonly DungeonDirection[] = ['up', 'down', 'left', 'right'];

const VECTORS: Record<DungeonDirection, Position> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/** Salas obligatorias en callejones sin salida, en orden de prioridad. */
export const REQUIRED_DEAD_END_SPECIALS = [
  'shop',
  'treasure',
  'sacrifice',
  'arcade',
] as const;

/** Los pisos cortos solo admiten Tienda y Tesoro para dejar hueco a las secretas. */
function requiredDeadEndSpecials(
  targetRooms: number,
): readonly (typeof REQUIRED_DEAD_END_SPECIALS)[number][] {
  return targetRooms >= 12 ? REQUIRED_DEAD_END_SPECIALS : REQUIRED_DEAD_END_SPECIALS.slice(0, 2);
}

export interface TargetRooms {
  count: number;
  isXl: boolean;
}

export interface DungeonLayoutOptions {
  depth: FloorIndex;
  seed: number;
  difficulty?: DungeonDifficulty;
}

interface Skeleton {
  rooms: DungeonRoom[];
  occupied: Map<string, number>;
}

interface ScoredRoom {
  room: DungeonRoom;
  score: number;
}

interface ScoredCell {
  cell: Position;
  score: number;
}

interface Contact {
  roomId: number;
  cell: Position;
  neighbor: Position;
}

function cellKey(pos: Position): string {
  return `${pos.x},${pos.y}`;
}

function add(a: Position, b: Position): Position {
  return { x: a.x + b.x, y: a.y + b.y };
}

function inGrid(pos: Position): boolean {
  return pos.x >= 0 && pos.y >= 0 && pos.x < DUNGEON_GRID_SIZE && pos.y < DUNGEON_GRID_SIZE;
}

/**
 * 3.33 × profundidad + 5 o 6, tope 20. Difícil suma 2 o 3.
 * Un 2% de los pisos son XL (×1,5, tope 35).
 */
export function calculateTargetRooms(
  depth: FloorIndex,
  difficulty: DungeonDifficulty,
  rng: SeededRng,
): TargetRooms {
  // Se consumen los mismos valores RNG con cualquier dificultad para que XL
  // y el tamaño base no cambien al alternar entre Normal y Difícil.
  const extraHalf = rng.chance(0.5);
  const hardExtra = rng.int(2, 3);
  const isXl = rng.chance(XL_CHANCE);
  const base = Math.min(20, Math.round(3.33 * depth) + (extraHalf ? 5 : 6));
  const withDifficulty = difficulty === 'hard' ? base + hardExtra : base;
  const count = Math.min(35, isXl ? Math.ceil(withDifficulty * 1.5) : withDifficulty);
  return { count, isXl };
}

/** Mínimo de callejones sin salida exigidos para admitir un mapa. */
export function minimumDeadEnds(depth: FloorIndex): number {
  return depth >= 2 ? 6 : 5;
}

function neighborIds(cell: Position, occupied: Map<string, number>): number[] {
  const ids: number[] = [];
  for (const direction of DIRECTIONS) {
    const id = occupied.get(cellKey(add(cell, VECTORS[direction])));
    if (id !== undefined) {
      ids.push(id);
    }
  }
  return ids;
}

function candidateCells(
  anchor: Position,
  direction: DungeonDirection,
  shape: DungeonRoomShape,
  perpendicular: Position,
): Position[] {
  const forward = VECTORS[direction];

  switch (shape) {
    case '2x1':
      return direction === 'left' || direction === 'right'
        ? [anchor, add(anchor, forward)]
        : [anchor, add(anchor, perpendicular)];
    case '1x2':
      return direction === 'left' || direction === 'right'
        ? [anchor, add(anchor, perpendicular)]
        : [anchor, add(anchor, forward)];
    case '2x2':
      return [
        anchor,
        add(anchor, forward),
        add(anchor, perpendicular),
        add(anchor, add(forward, perpendicular)),
      ];
    case 'L':
      // La L se genera aparte con `lCandidateCellSets`, que mantiene el recorte
      // inferior derecho desde cualquier celda de contacto.
      return [];
    case '1x1':
    default:
      return [anchor];
  }
}

/**
 * Bloques 2x2 en L cuyo cuadrante recortado es siempre el inferior derecho,
 * que es lo que dibuja la vista. Dado un ancla (celda de contacto con el
 * padre), hay hasta tres bloques posibles: el ancla puede ser la esquina
 * superior izquierda, la superior derecha o la inferior izquierda.
 */
function lCandidateCellSets(anchor: Position): Position[][] {
  return [
    // Ancla = superior izquierda.
    [anchor, { x: anchor.x + 1, y: anchor.y }, { x: anchor.x, y: anchor.y + 1 }],
    // Ancla = superior derecha.
    [
      { x: anchor.x - 1, y: anchor.y },
      anchor,
      { x: anchor.x - 1, y: anchor.y + 1 },
    ],
    // Ancla = inferior izquierda.
    [
      { x: anchor.x, y: anchor.y - 1 },
      { x: anchor.x + 1, y: anchor.y - 1 },
      anchor,
    ],
  ];
}

interface Placement {
  parentId: number;
  cells: Position[];
  shape: DungeonRoomShape;
  contact: Contact;
}

/**
 * Una sala nueva solo puede tocar una sala ya ocupada: su padre. Tocar dos
 * casillas del mismo padre es válido (el hueco interior de una L), pero tocar
 * dos salas distintas se descarta para no crear bucles.
 */
function findContact(cells: Position[], occupied: Map<string, number>): Contact | null {
  const keys = new Set(cells.map(cellKey));
  if (keys.size !== cells.length) {
    return null;
  }

  for (const cell of cells) {
    if (!inGrid(cell) || occupied.has(cellKey(cell))) {
      return null;
    }
  }

  const contacts: Contact[] = [];
  for (const cell of cells) {
    for (const direction of DIRECTIONS) {
      const neighbor = add(cell, VECTORS[direction]);
      const roomId = occupied.get(cellKey(neighbor));
      if (roomId !== undefined) {
        contacts.push({ roomId, cell, neighbor });
      }
    }
  }

  const parents = new Set(contacts.map((contact) => contact.roomId));
  return parents.size === 1 ? contacts[0]! : null;
}

/**
 * Expansión BFS desde el centro. Cada vecina se descarta si está ocupada, si
 * toca más de una sala o por 50% aleatorio. Las salas grandes ocupan varias
 * casillas siempre que haya hueco libre.
 */
function buildSkeleton(
  depth: FloorIndex,
  targetRooms: number,
  rng: SeededRng,
  allowBigRooms = true,
): Skeleton | null {
  const center: Position = {
    x: Math.floor(DUNGEON_GRID_SIZE / 2),
    y: Math.floor(DUNGEON_GRID_SIZE / 2),
  };
  const occupied = new Map<string, number>([[cellKey(center), 0]]);
  const rooms: DungeonRoom[] = [
    { id: 0, cells: [center], doors: [], shape: '1x1', special: 'normal' },
  ];
  const terminal = new Set<number>();
  let reservedNearStart = false;
  const bigShapes: readonly DungeonRoomShape[] = ['2x1', '1x2', '2x2', 'L'];
  // Cuantas menos salas tenga el piso, más brazos deben terminar en callejón.
  const terminalChance = Math.min(
    0.85,
    minimumDeadEnds(depth) / Math.max(1, targetRooms - 1) + 0.18,
  );

  while (rooms.length < targetRooms) {
    const placements: Placement[] = [];
    const bigStep =
      allowBigRooms &&
      rooms.length >= 2 &&
      targetRooms >= 12 &&
      rooms.length + 2 <= targetRooms &&
      rng.chance(BIG_ROOM_CHANCE);

    for (const parent of rooms) {
      if (terminal.has(parent.id) || parent.doors.length >= parent.cells.length * 4) {
        continue;
      }
      for (const from of parent.cells) {
        for (const direction of DIRECTIONS) {
          const anchor = add(from, VECTORS[direction]);
          if (occupied.has(cellKey(anchor))) {
            continue;
          }

          const perpendicularOptions: readonly DungeonDirection[] =
            direction === 'left' || direction === 'right' ? ['up', 'down'] : ['left', 'right'];
          const shapes: readonly DungeonRoomShape[] = bigStep ? ['1x1', ...bigShapes] : ['1x1'];

          for (const shape of shapes) {
            if (shape === 'L') {
              for (const cells of lCandidateCellSets(anchor)) {
                const contact = findContact(cells, occupied);
                if (contact?.roomId !== parent.id) {
                  continue;
                }
                placements.push({ parentId: parent.id, cells, shape, contact });
              }
              continue;
            }
            const directions = shape === '1x1' ? [null] : perpendicularOptions;
            for (const perpendicularDirection of directions) {
              const perpendicular = perpendicularDirection
                ? VECTORS[perpendicularDirection]
                : { x: 0, y: 0 };
              const cells = candidateCells(anchor, direction, shape, perpendicular);
              const contact = findContact(cells, occupied);
              if (contact?.roomId !== parent.id) {
                continue;
              }
              placements.push({ parentId: parent.id, cells, shape, contact });
            }
          }
        }
      }
    }

    if (placements.length === 0) {
      break;
    }

    // El mismo bloque en L puede aparecer desde varias anclas; una sola
    // colocación por bloque evita duplicar su peso en el sorteo.
    const uniquePlacements = new Map<string, Placement>();
    for (const placement of placements) {
      const key = `${placement.shape}:${placement.cells.map(cellKey).sort().join('|')}`;
      if (!uniquePlacements.has(key)) {
        uniquePlacements.set(key, placement);
      }
    }
    const candidates = [...uniquePlacements.values()];

    // Cada colocación se descarta con un 50% de probabilidad; si todas se
    // descartan, se conservan para no detener la expansión.
    const survivors = candidates.filter(() => !rng.chance(EXPANSION_CHANCE));
    const pool = survivors.length > 0 ? survivors : candidates;
    const chosen = rng.pick(pool);

    const id = rooms.length;
    rooms.push({
      id,
      cells: chosen.cells,
      doors: [{ from: chosen.contact.cell, to: chosen.contact.neighbor }],
      shape: chosen.shape,
      special: 'normal',
    });
    rooms[chosen.parentId]!.doors.push({
      from: chosen.contact.neighbor,
      to: chosen.contact.cell,
    });
    for (const cell of chosen.cells) {
      occupied.set(cellKey(cell), id);
    }

    // Una sala 1x1 pegada al inicio queda reservada como tesoro.
    if (!reservedNearStart && chosen.shape === '1x1' && chosen.parentId === 0) {
      terminal.add(id);
      reservedNearStart = true;
    }

    if (rng.chance(terminalChance)) {
      terminal.add(id);
    }
  }

  if (rooms.length !== targetRooms) {
    return null;
  }

  const deadEnds = rooms.filter((room) => room.id !== 0 && room.doors.length === 1).length;
  if (deadEnds < minimumDeadEnds(depth) || deadEnds < requiredDeadEndSpecials(targetRooms).length + 1) {
    return null;
  }

  return { rooms, occupied };
}

function buildDistances(skeleton: Skeleton): Map<number, number> {
  const adjacency = new Map<number, number[]>();
  for (const room of skeleton.rooms) {
    adjacency.set(room.id, []);
  }
  for (const room of skeleton.rooms) {
    for (const door of room.doors) {
      const neighbor = skeleton.occupied.get(cellKey(door.to));
      if (neighbor === undefined) {
        continue;
      }
      adjacency.get(room.id)?.push(neighbor);
      adjacency.get(neighbor)?.push(room.id);
    }
  }

  const distances = new Map<number, number>([[0, 0]]);
  const queue = [0];
  while (queue.length > 0) {
    const id = queue.shift()!;
    const distance = distances.get(id) ?? 0;
    for (const neighbor of adjacency.get(id) ?? []) {
      if (!distances.has(neighbor)) {
        distances.set(neighbor, distance + 1);
        queue.push(neighbor);
      }
    }
  }
  return distances;
}

function byDistanceDesc(
  rooms: DungeonRoom[],
  distances: Map<number, number>,
  rng: SeededRng,
): ScoredRoom[] {
  return rooms
    .map((room) => ({ room, score: (distances.get(room.id) ?? 0) + rng.next() / 1000 }))
    .sort((a, b) => b.score - a.score);
}

function assignSpecials(
  skeleton: Skeleton,
  depth: FloorIndex,
  seed: number,
  difficulty: DungeonDifficulty,
  targetRooms: number,
  isXl: boolean,
  rng: SeededRng,
): DungeonLayout | null {
  const { rooms, occupied } = skeleton;
  const start = rooms[0]!.cells[0]!;
  const distances = buildDistances(skeleton);

  // La sala inicial nunca es especial; el Jefe va al callejón más lejano.
  const deadEnds = rooms.filter((room) => room.id !== 0 && room.doors.length === 1);
  const ordered = byDistanceDesc(deadEnds, distances, rng);
  const required = requiredDeadEndSpecials(targetRooms);
  if (ordered.length <= required.length) {
    return null;
  }

  const bossRoom = ordered[0]!.room;
  bossRoom.special = 'boss';

  // El tesoro es siempre un callejón 1x1, preferiblemente a 1-2 salas del inicio.
  const treasurePool = ordered
    .slice(1)
    .filter(({ room }) => room.shape === '1x1')
    .sort((a, b) => a.score - b.score);
  const treasureRoom = treasurePool[0]?.room ?? ordered[1]!.room;
  treasureRoom.special = 'treasure';

  let cursor = 1;
  for (const type of required) {
    if (type === 'treasure') {
      continue;
    }
    while (cursor < ordered.length && ordered[cursor]!.room.special !== 'normal') {
      cursor += 1;
    }
    if (cursor >= ordered.length) {
      return null;
    }
    ordered[cursor]!.room.special = type;
    cursor += 1;
  }

  const specialCells = new Set(
    rooms
      .filter((room) => room.special !== 'normal')
      .flatMap((room) => room.cells.map(cellKey)),
  );
  const touchesSpecial = (cell: Position): boolean =>
    DIRECTIONS.some((direction) => specialCells.has(cellKey(add(cell, VECTORS[direction]))));

  const emptyCells: Position[] = [];
  for (let y = 0; y < DUNGEON_GRID_SIZE; y += 1) {
    for (let x = 0; x < DUNGEON_GRID_SIZE; x += 1) {
      const cell = { x, y };
      if (!occupied.has(cellKey(cell))) {
        emptyCells.push(cell);
      }
    }
  }

  // La supersecreta se conecta a una normal y busca estar cerca del jefe.
  const bossCell = bossRoom.cells[0]!;
  const distanceToBoss = (cell: Position): number =>
    Math.abs(cell.x - bossCell.x) + Math.abs(cell.y - bossCell.y);
  const superCandidates: ScoredCell[] = [];
  for (const cell of emptyCells) {
    if (touchesSpecial(cell)) {
      continue;
    }
    const neighbors = neighborIds(cell, occupied);
    if (neighbors.length !== 1) {
      continue;
    }
    const neighbor = rooms[neighbors[0]!]!;
    if (neighbor.special !== 'normal') {
      continue;
    }
    superCandidates.push({ cell, score: -distanceToBoss(cell) + rng.next() / 1000 });
  }
  superCandidates.sort((a, b) => b.score - a.score);
  const superSecret = superCandidates[0];
  if (!superSecret) {
    return null;
  }

  // La secreta nunca toca al jefe; sí puede tocar tienda, tesoro u otras salas.
  const bossCells = new Set(bossRoom.cells.map(cellKey));
  const touchesBoss = (cell: Position): boolean =>
    DIRECTIONS.some((direction) => bossCells.has(cellKey(add(cell, VECTORS[direction]))));

  const secretCandidates: ScoredCell[] = [];
  for (const cell of emptyCells) {
    if (cellKey(cell) === cellKey(superSecret.cell) || touchesBoss(cell)) {
      continue;
    }
    // Una sola sala vecina: así el muro que abre la bomba cae siempre en el
    // borde exterior de esa sala y no en la cara cóncava de una L.
    const neighbors = neighborIds(cell, occupied);
    if (neighbors.length !== 1) {
      continue;
    }
    const distance = distances.get(neighbors[0]!) ?? 0;
    secretCandidates.push({ cell, score: distance + rng.next() / 1000 });
  }
  secretCandidates.sort((a, b) => b.score - a.score);
  const secret = secretCandidates[0];
  if (!secret) {
    return null;
  }

  const hasParent = (cell: Position): boolean => {
    for (const direction of DIRECTIONS) {
      const from = add(cell, VECTORS[direction]);
      if (occupied.has(cellKey(from))) {
        return true;
      }
    }
    return false;
  };

  // Las secretas son salas reales desde la generación; empiezan ocultas, sin
  // puerta en el grafo, y la conexión se añade al detonar una bomba en el muro.
  const appendHiddenRoom = (
    type: 'secret' | 'superSecret',
    cell: Position,
    options: Position[],
  ): SecretRoomPlacement | null => {
    if (!hasParent(cell)) {
      return null;
    }
    const roomId = rooms.length;
    rooms.push({
      id: roomId,
      cells: [cell],
      doors: [],
      shape: '1x1',
      special: type,
      hidden: true,
    });
    return { type, cell, options, roomId };
  };

  const superPlacement = appendHiddenRoom(
    'superSecret',
    superSecret.cell,
    superCandidates.slice(0, 8).map((item) => item.cell),
  );
  const secretPlacement = appendHiddenRoom(
    'secret',
    secret.cell,
    secretCandidates.slice(0, 8).map((item) => item.cell),
  );
  if (!superPlacement || !secretPlacement) {
    return null;
  }

  return {
    depth,
    seed,
    difficulty,
    targetRooms,
    isXl,
    gridSize: DUNGEON_GRID_SIZE,
    start,
    rooms,
    specials: [superPlacement, secretPlacement],
    deadEnds: rooms.filter((room) => !room.hidden && room.doors.length === 1).length,
  };
}

/**
 * Genera el esqueleto completo. Cada reintento usa una rama distinta del mismo
 * RNG para que una seed siempre produzca el mismo mapa.
 */
export function generateDungeonLayout(options: DungeonLayoutOptions): DungeonLayout {
  const { depth, seed, difficulty = 'normal' } = options;
  const target = calculateTargetRooms(depth, difficulty, new SeededRng(seed));

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const rng = new SeededRng((seed + attempt * 0x9e3779b9) >>> 0);
    const skeleton = buildSkeleton(depth, target.count, rng, attempt % 3 !== 2);
    if (!skeleton) {
      continue;
    }
    const layout = assignSpecials(
      skeleton,
      depth,
      seed,
      difficulty,
      target.count,
      target.isXl,
      rng,
    );
    if (layout) {
      return layout;
    }
  }

  // Último recurso: mismo tamaño sin salas grandes y con más callejones.
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const rng = new SeededRng((seed + attempt * 0x85ebca6b) >>> 0);
    const skeleton = buildSkeleton(depth, target.count, rng, false);
    if (!skeleton) {
      continue;
    }
    const layout = assignSpecials(
      skeleton,
      depth,
      seed,
      difficulty,
      target.count,
      target.isXl,
      rng,
    );
    if (layout) {
      return layout;
    }
  }

  throw new Error('No se pudo generar un esqueleto de mazmorra válido');
}
