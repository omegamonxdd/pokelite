import {
  ROOM_SHAPE_SPECS,
  buildShapeGrid,
  expectedRoomShapeSize,
  isLCutoutCell,
} from '@back/core/rooms/roomShapes';
import {
  canonicalDoorSlots,
  cloneTemplate,
  refreshDoorBlocks,
  seedCanonicalDoors,
  slotIdentity,
} from '@back/core/rooms/doorSlots';
import enemyData from '@content/enemies/enemies.json';
import { FLOOR_COUNT } from '@back/core/dungeon/types';
import { validateRoomTemplate } from '@back/core/rooms/validateRoomTemplate';
import {
  ROOM_BIOMES,
  type DoorDirection,
  type RoomValidationResult,
  type RandomRoomEntity,
  type RoomEntity,
  type RoomShape,
  type RoomTemplate,
  type RoomType,
} from '@back/core/rooms/types';

export { FLOOR_COUNT, ROOM_BIOMES };

export type EditorLayer =
  | 'floor'
  | 'rock'
  | 'tallGrass'
  | 'trap'
  | 'bombReward'
  | 'itemPedestal'
  | 'spawn'
  | `enemy:${string}`
  | `reward:${string}`;

export type EditorTool = 'brush' | 'eraser' | 'select';
export type MirrorAxis = 'h' | 'v';

/** Entradas del catálogo de enemigos; el editor ofrece una capa por variante. */
export const EDITOR_ENEMIES: readonly { id: string; name: string }[] = (
  enemyData as { id: string; name: string }[]
).map(({ id, name }) => ({ id, name }));

/** Entidades de botín que se pueden colocar como variante fija de `reward`. */
export const EDITOR_REWARD_VARIANTS: readonly { id: string; label: string }[] = [
  { id: 'heart', label: 'Corazón' },
  { id: 'soulHeart', label: 'Corazón azul' },
  { id: 'coin', label: 'Moneda' },
  { id: 'bomb', label: 'Bomba' },
  { id: 'key', label: 'Llave' },
  { id: 'chest', label: 'Cofre' },
  { id: 'card', label: 'Carta' },
];

export interface EditorLayerOption {
  id: EditorLayer;
  label: string;
  group: string;
}

export const EDITOR_LAYERS: readonly EditorLayerOption[] = [
  { id: 'floor', label: 'Suelo', group: 'Suelo' },
  { id: 'rock', label: 'Roca', group: 'Obstáculos' },
  { id: 'tallGrass', label: 'Hierba alta', group: 'Obstáculos' },
  { id: 'trap', label: 'Trampa', group: 'Trampas' },
  ...EDITOR_ENEMIES.map(
    (enemy): EditorLayerOption => ({
      id: `enemy:${enemy.id}`,
      label: enemy.name,
      group: 'Enemigos',
    }),
  ),
  ...EDITOR_REWARD_VARIANTS.map(
    (reward): EditorLayerOption => ({
      id: `reward:${reward.id}`,
      label: reward.label,
      group: 'Objetos',
    }),
  ),
  { id: 'itemPedestal', label: 'Pedestal de objeto', group: 'Objetos' },
  { id: 'reward:random', label: 'Objeto aleatorio', group: 'Objetos' },
  { id: 'bombReward', label: 'Recompensa con bomba', group: 'Objetos' },
  { id: 'spawn', label: 'Aparición', group: 'Aparición' },
];

export const ROOM_TYPES: readonly RoomType[] = [
  'start',
  'normal',
  'boss',
  'treasure',
  'shop',
  'secret',
  'superSecret',
  'arcade',
];

/** Formas del editor, con etiquetas legibles y tamaños fijos compartidos. */
export const ROOM_SHAPES: readonly { id: RoomShape; label: string }[] = ROOM_SHAPE_SPECS.map(
  ({ id, label }) => ({ id, label }),
);

const HISTORY_LIMIT = 60;

export interface EditorState {
  template: RoomTemplate;
  tool: EditorTool;
  layer: EditorLayer;
  selection: string[];
  history: RoomTemplate[];
  future: RoomTemplate[];
}

export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

function parseKey(key: string): { x: number; y: number } {
  const [x = '0', y = '0'] = key.split(',');
  return { x: Number(x), y: Number(y) };
}

function clone(template: RoomTemplate): RoomTemplate {
  return cloneTemplate(template);
}

export function createEditorState(template: RoomTemplate): EditorState {
  return {
    template: seedCanonicalDoors(clone(template)),
    tool: 'brush',
    layer: 'floor',
    selection: [],
    history: [],
    future: [],
  };
}

/** Sala vacía válida: borde de muro, interior de suelo y puertas canónicas. */
export function createBlankRoomTemplate(id: string): RoomTemplate {
  const shape: RoomShape = '1x1';
  const size = expectedRoomShapeSize(shape);
  return seedCanonicalDoors({
    id,
    type: 'normal',
    biome: 'cueva-pradera-entrada',
    floor: 1,
    weight: 10,
    shape,
    size,
    grid: buildShapeGrid(shape, size),
    doors: { up: [], down: [], left: [], right: [] },
    entities: [],
  });
}

/**
 * Normaliza el nombre de archivo de una sala: minúsculas, sin acentos, solo
 * letras/números separados por guiones y con extensión `.json`. Evita que un
 * ID con mayúsculas o espacios rompa el guardado o intente salir de la carpeta.
 */
export function safeRoomFileName(raw: string): string {
  const base = raw
    .trim()
    .replace(/\.json$/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'sala'}.json`;
}

/** Guarda el estado actual en el historial antes de aplicar un cambio. */
export function commit(state: EditorState, template: RoomTemplate): EditorState {
  return {
    ...state,
    template: clone(template),
    history: [...state.history, clone(state.template)].slice(-HISTORY_LIMIT),
    future: [],
  };
}

export function undo(state: EditorState): EditorState {
  const previous = state.history[state.history.length - 1];
  if (!previous) {
    return state;
  }
  return {
    ...state,
    template: clone(previous),
    history: state.history.slice(0, -1),
    future: [clone(state.template), ...state.future],
  };
}

export function redo(state: EditorState): EditorState {
  const next = state.future[0];
  if (!next) {
    return state;
  }
  return {
    ...state,
    template: clone(next),
    history: [...state.history, clone(state.template)].slice(-HISTORY_LIMIT),
    future: state.future.slice(1),
  };
}

function inBounds(template: RoomTemplate, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < template.size.width && y < template.size.height;
}

function setGridCell(template: RoomTemplate, x: number, y: number, value: '#' | '.'): void {
  const row = template.grid[y];
  if (row === undefined) {
    return;
  }
  template.grid[y] = row.slice(0, x) + value + row.slice(x + 1);
}

function makeEntity(layer: EditorLayer, x: number, y: number): RoomEntity | null {
  const id = `${layer.replace(/:/g, '-')}-${x}-${y}`;
  if (layer === 'floor') {
    return null;
  }
  if (layer === 'rock') {
    return { id, kind: 'fixed', type: 'rock', variant: 'boulder', x, y };
  }
  if (layer === 'tallGrass') {
    return { id, kind: 'fixed', type: 'tallGrass', variant: 'leaves', x, y };
  }
  if (layer === 'trap') {
    return { id, kind: 'fixed', type: 'trap', variant: 'spore-trap', x, y };
  }
  if (layer === 'bombReward') {
    return { id, kind: 'fixed', type: 'bombReward', variant: 'potion', x, y };
  }
  if (layer === 'itemPedestal') {
    return { id, kind: 'fixed', type: 'itemPedestal', variant: 'random', x, y };
  }
  if (layer === 'spawn') {
    return { id, kind: 'fixed', type: 'playerSpawn', variant: 'isaac-test', x, y };
  }
  if (layer === 'reward:random') {
    const random: RandomRoomEntity = {
      id,
      kind: 'random',
      type: 'reward',
      group: 'object',
      options: [
        ...EDITOR_REWARD_VARIANTS.map(({ id: variant }) => ({ variant, weight: 1 })),
        { variant: 'itemPedestal', weight: 1 },
      ],
      x,
      y,
    };
    return random;
  }
  if (layer.startsWith('reward:')) {
    const variant = layer.slice('reward:'.length);
    return { id, kind: 'fixed', type: 'reward', variant, x, y };
  }
  if (layer.startsWith('enemy:')) {
    const variant = layer.slice('enemy:'.length);
    return { id, kind: 'fixed', type: 'enemy', variant, x, y };
  }
  return null;
}

/** Pinta una celda. Las entidades tallan suelo automáticamente. */
export function paintCell(state: EditorState, x: number, y: number): EditorState {
  const template = clone(state.template);
  if (!inBounds(template, x, y)) {
    return state;
  }

  template.entities = template.entities.filter((entity) => entity.x !== x || entity.y !== y);
  setGridCell(template, x, y, '.');
  if (state.layer === 'floor') {
    return commit(state, refreshDoorBlocks(template));
  }

  if (state.layer === 'spawn') {
    template.entities = template.entities.filter((entity) => entity.type !== 'playerSpawn');
  }
  const entity = makeEntity(state.layer, x, y);
  if (entity) {
    template.entities.push(entity);
  }
  return commit(state, refreshDoorBlocks(template));
}

/** Borra la entidad de una celda sin cambiar el suelo. */
export function eraseCell(state: EditorState, x: number, y: number): EditorState {
  if (!inBounds(state.template, x, y)) {
    return state;
  }
  const template = clone(state.template);
  const before = template.entities.length;
  template.entities = template.entities.filter((entity) => entity.x !== x || entity.y !== y);
  if (template.entities.length === before) {
    return state;
  }
  return commit(state, refreshDoorBlocks(template));
}

export function toggleSelected(state: EditorState, x: number, y: number): EditorState {
  if (!inBounds(state.template, x, y)) {
    return state;
  }
  const key = cellKey(x, y);
  const selection = state.selection.includes(key)
    ? state.selection.filter((item) => item !== key)
    : [...state.selection, key];
  return { ...state, selection };
}

export function selectRect(
  state: EditorState,
  from: { x: number; y: number },
  to: { x: number; y: number },
): EditorState {
  const left = Math.min(from.x, to.x);
  const right = Math.max(from.x, to.x);
  const top = Math.min(from.y, to.y);
  const bottom = Math.max(from.y, to.y);
  const selection: string[] = [];
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      if (inBounds(state.template, x, y)) {
        selection.push(cellKey(x, y));
      }
    }
  }
  return { ...state, selection };
}

export function clearSelection(state: EditorState): EditorState {
  return state.selection.length === 0 ? state : { ...state, selection: [] };
}

function mirrorCell(
  cell: { x: number; y: number },
  axis: MirrorAxis,
  template: RoomTemplate,
): { x: number; y: number } {
  return axis === 'h'
    ? { x: template.size.width - 1 - cell.x, y: cell.y }
    : { x: cell.x, y: template.size.height - 1 - cell.y };
}

function isSourceSide(
  cell: { x: number; y: number },
  axis: MirrorAxis,
  template: RoomTemplate,
): boolean {
  return axis === 'h'
    ? cell.x < template.size.width - 1 - cell.x
    : cell.y < template.size.height - 1 - cell.y;
}

/** Refleja horizontal o verticalmente la selección (o toda la sala si está vacía). */
export function mirrorSelection(state: EditorState, axis: MirrorAxis): EditorState {
  const template = clone(state.template);
  const targets = state.selection.length > 0
    ? state.selection.map(parseKey)
    : template.grid.flatMap((row, y) =>
        row.split('').map((_, x) => ({ x, y })),
      );

  const entitiesByCell = new Map<string, RoomEntity[]>();
  for (const entity of template.entities) {
    const key = cellKey(entity.x, entity.y);
    entitiesByCell.set(key, [...(entitiesByCell.get(key) ?? []), entity]);
  }

  for (const cell of targets) {
    if (!isSourceSide(cell, axis, template) || !inBounds(template, cell.x, cell.y)) {
      continue;
    }
    const mirrored = mirrorCell(cell, axis, template);
    // La L no es simétrica: el recorte inferior derecho no tiene celda espejo.
    // Sin este filtro el reflejo convertía el hueco en suelo y el suelo en muro.
    if (
      isLCutoutCell(template.shape, cell.x, cell.y, template.size) ||
      isLCutoutCell(template.shape, mirrored.x, mirrored.y, template.size)
    ) {
      continue;
    }
    const sourceKey = cellKey(cell.x, cell.y);
    const targetKey = cellKey(mirrored.x, mirrored.y);

    const sourceRow = template.grid[cell.y] ?? '';
    const targetRow = template.grid[mirrored.y] ?? '';
    const sourceChar = sourceRow[cell.x] ?? '#';
    const targetChar = targetRow[mirrored.x] ?? '#';
    if (cell.y === mirrored.y) {
      // Espejo horizontal: ambas celdas están en la misma fila.
      const chars = sourceRow.split('');
      chars[cell.x] = targetChar;
      chars[mirrored.x] = sourceChar;
      template.grid[cell.y] = chars.join('');
    } else {
      template.grid[cell.y] =
        sourceRow.slice(0, cell.x) + targetChar + sourceRow.slice(cell.x + 1);
      template.grid[mirrored.y] =
        targetRow.slice(0, mirrored.x) + sourceChar + targetRow.slice(mirrored.x + 1);
    }

    const sourceEntities = entitiesByCell.get(sourceKey) ?? [];
    const targetEntities = entitiesByCell.get(targetKey) ?? [];
    for (const entity of sourceEntities) {
      entity.x = mirrored.x;
      entity.y = mirrored.y;
    }
    for (const entity of targetEntities) {
      entity.x = cell.x;
      entity.y = cell.y;
    }
    entitiesByCell.set(sourceKey, targetEntities);
    entitiesByCell.set(targetKey, sourceEntities);
  }

  template.entities = [...entitiesByCell.values()].flat();
  return commit(state, refreshDoorBlocks(template));
}

function edgeLength(direction: DoorDirection, template: RoomTemplate): number {
  return direction === 'up' || direction === 'down'
    ? template.size.width
    : template.size.height;
}

/**
 * Alterna una ranura entre abierta y cerrada. La ranura nunca desaparece:
 * si un obstáculo la había cerrado, el primer clic la fuerza (NoBlockDoors).
 */
export function toggleDoor(
  state: EditorState,
  direction: DoorDirection,
  index: number,
  edgeCell?: number,
): EditorState {
  const template = clone(state.template);
  if (index < 0 || index >= edgeLength(direction, template)) {
    return state;
  }
  const slots = template.doors[direction];
  const slot = slots.find(
    (candidate) => candidate.index === index && candidate.edgeCell === edgeCell,
  );
  if (!slot) {
    slots.push({ index, allowed: true, ...(edgeCell === undefined ? {} : { edgeCell }) });
    return commit(state, refreshDoorBlocks(template));
  }
  if (slot.autoBlocked && !slot.forceOpen) {
    slot.forceOpen = true;
    slot.allowed = true;
  } else {
    slot.allowed = !slot.allowed;
    if (!slot.allowed) {
      delete slot.forceOpen;
    }
  }
  return commit(state, refreshDoorBlocks(template));
}

/**
 * Cambia la forma y regenera el grid completo: borde de `#`, suelo interior y
 * recorte en `L`. Entidades y puertas fuera del nuevo borde se descartan; si se
 * pierde la aparición del jugador se recoloca en una celda de suelo.
 */
export function applyShape(state: EditorState, shape: RoomShape): EditorState {
  if (shape === state.template.shape) {
    return state;
  }

  const template = clone(state.template);
  const size = expectedRoomShapeSize(shape);
  template.shape = shape;
  template.size = { ...size };
  template.grid = buildShapeGrid(shape, size);

  const hadSpawn = template.entities.some((entity) => entity.type === 'playerSpawn');
  template.entities = template.entities.filter((entity) => {
    const { x, y } = entity;
    return (
      Number.isInteger(x) &&
      Number.isInteger(y) &&
      x >= 0 &&
      y >= 0 &&
      x < size.width &&
      y < size.height &&
      template.grid[y]?.[x] === '.'
    );
  });
  if (hadSpawn && !template.entities.some((entity) => entity.type === 'playerSpawn')) {
    const x = shape === 'L' ? Math.floor(size.width / 4) : Math.floor(size.width / 2);
    const y = shape === 'L' ? Math.floor(size.height / 4) : Math.floor(size.height / 2);
    template.entities.push({
      id: `spawn-${x}-${y}`,
      kind: 'fixed',
      type: 'playerSpawn',
      variant: 'isaac-test',
      x,
      y,
    });
  }

  const canonical = canonicalDoorSlots(shape, size);
  const previous = new Map<string, (typeof template.doors.up)[number]>();
  for (const direction of ['up', 'down', 'left', 'right'] as const) {
    for (const slot of template.doors[direction]) {
      previous.set(slotIdentity(direction, slot), slot);
    }
  }
  for (const direction of ['up', 'down', 'left', 'right'] as const) {
    template.doors[direction] = canonical[direction].map((slot) => {
      const old = previous.get(slotIdentity(direction, slot));
      return old ? { ...slot, ...old } : slot;
    });
  }
  refreshDoorBlocks(template);

  return { ...commit(state, template), selection: [] };
}

export function validateCurrent(state: EditorState): RoomValidationResult {
  return validateRoomTemplate(state.template);
}

export function exportTemplate(template: RoomTemplate): string {
  return `${JSON.stringify(template, null, 2)}\n`;
}

export { importTemplate } from '@back/core/rooms/importTemplate';
