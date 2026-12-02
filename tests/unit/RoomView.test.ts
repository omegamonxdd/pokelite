import { describe, expect, it } from 'vitest';
import boss from '../../content/rooms/boss-01.json';
import large from '../../content/rooms/large-2x2-01.json';
import normal from '../../content/rooms/normal-01.json';
import {
  cellCenter,
  createRoomView,
  doorAt,
  doorCell,
  doorConnectionKey,
  expandTemplate,
  expectedGridSize,
  innerDoorCell,
  isWalkable,
  resolveSpawn,
  templateConnectionKeys,
  templateWithResolvedEntities,
  worldToCell,
} from '../../src/core/rooms/RoomView';
import {
  ROOM_SHAPE_SPECS,
  buildShapeGrid,
  isLCutoutCell,
} from '../../src/core/rooms/roomShapes';
import type { ResolvedRoomEntity } from '../../src/core/rooms/RoomInstance';
import { canonicalDoorSlots } from '../../src/core/rooms/doorSlots';
import type { DoorDirection, RoomShape, RoomTemplate } from '../../src/core/rooms/types';
import { applyShape, createEditorState } from '../../src/editor/editorState';
import { GAME_HEIGHT, GAME_WIDTH } from '../../src/game/config/constants';

const normalTemplate = normal as unknown as RoomTemplate;
const largeTemplate = large as unknown as RoomTemplate;
const bossTemplate = boss as unknown as RoomTemplate;

describe('RoomView (Fase 5)', () => {
  it('una sala normal de 15x9 (13x7 interiores) ocupa toda la anchura con cámara estática', () => {
    const view = createRoomView(normalTemplate, '1x1', GAME_WIDTH, GAME_HEIGHT);
    expect(view.size).toEqual({ width: 15, height: 9 });
    expect(view.tileSize).toBe(40);
    expect(view.widthPx).toBe(600);
    expect(view.heightPx).toBe(360);
    expect(view.offsetX).toBe(20);
    expect(view.offsetY).toBe(0);
    expect(view.followCamera).toBe(false);
    expect(view.widthPx).toBeLessThanOrEqual(GAME_WIDTH);
    expect(view.heightPx).toBeLessThanOrEqual(GAME_HEIGHT);
  });

  it('la vista solo muestra entidades presentes en la instancia', () => {
    const resolved: ResolvedRoomEntity[] = [
      {
        id: '0:spawn',
        sourceId: 'spawn',
        type: 'playerSpawn',
        variant: 'isaac-test',
        x: 7,
        y: 4,
      },
    ];
    const filtered = templateWithResolvedEntities(normalTemplate, resolved);
    expect(filtered.entities.map((entity) => entity.id)).toEqual(['spawn']);

    const view = createRoomView(filtered, '1x1', GAME_WIDTH, GAME_HEIGHT, resolved);
    expect(view.entities).toHaveLength(1);
    expect(view.entities[0]?.type).toBe('playerSpawn');
  });

  it('una sala 1x1 grande como el jefe comparte la misma rejilla 15x9', () => {
    const view = createRoomView(bossTemplate, '1x1', GAME_WIDTH, GAME_HEIGHT);
    expect(view.size).toEqual({ width: 15, height: 9 });
    expect(view.tileSize).toBe(40);
    expect(view.followCamera).toBe(false);
    expect(view.widthPx).toBeLessThanOrEqual(GAME_WIDTH);
    expect(view.heightPx).toBeLessThanOrEqual(GAME_HEIGHT);
  });

  it('las salas grandes repiten la rejilla de 15x9 y siguen al jugador', () => {
    expect(expectedGridSize('1x1')).toEqual({ width: 15, height: 9 });
    expect(expectedGridSize('corridor')).toEqual({ width: 5, height: 14 });
    expect(expectedGridSize('small')).toEqual({ width: 5, height: 7 });
    expect(expectedGridSize('2x1')).toEqual({ width: 29, height: 9 });
    expect(expectedGridSize('1x2')).toEqual({ width: 15, height: 17 });
    expect(expectedGridSize('2x2')).toEqual({ width: 29, height: 17 });
    expect(expectedGridSize('L')).toEqual({ width: 29, height: 17 });
    expect(expectedGridSize('thinH')).toEqual({ width: 15, height: 5 });
    expect(expectedGridSize('thinV')).toEqual({ width: 5, height: 15 });

    const view = createRoomView(largeTemplate, '2x2', GAME_WIDTH, GAME_HEIGHT);
    expect(view.tileSize).toBe(40);
    expect(view.widthPx).toBe(29 * 40);
    expect(view.heightPx).toBe(17 * 40);
    expect(view.widthPx).toBeGreaterThan(GAME_WIDTH);
    expect(view.followCamera).toBe(true);
  });

  it('expande entidades y puertas sin mutar la plantilla', () => {
    const before = JSON.stringify(largeTemplate);
    const expanded = expandTemplate(largeTemplate, '2x2');
    expect(expanded.size).toEqual({ width: 29, height: 17 });
    expect(expanded.grid).toHaveLength(17);
    expect(expanded.grid[0]).toHaveLength(29);
    expect(JSON.stringify(largeTemplate)).toBe(before);

    const spawns = expanded.entities.filter((entity) => entity.type === 'playerSpawn');
    expect(spawns).toHaveLength(1);
    expect(expanded.doors.up.some((slot) => slot.index === 21 && slot.allowed)).toBe(true);
    expect(expanded.doors.left.some((slot) => slot.index === 12 && slot.allowed)).toBe(true);

    const fromNormal = expandTemplate(normalTemplate, '2x2');
    expect(fromNormal.doors.up.map((slot) => slot.index)).toEqual([7, 21]);
    expect(fromNormal.doors.left.map((slot) => slot.index)).toEqual([4, 12]);
  });

  it('la sala en L deja el cuadrante recortado y ofrece 8 ranuras', () => {
    const expanded = expandTemplate(largeTemplate, 'L');
    expect(expanded.grid[16]?.slice(14)).toBe('#'.repeat(15));
    for (const direction of ['up', 'down', 'left', 'right'] as const) {
      expect(expanded.doors[direction]).toHaveLength(2);
    }
    const view = createRoomView(largeTemplate, 'L', GAME_WIDTH, GAME_HEIGHT);
    expect(doorCell(view, 'down', expanded.doors.down[1]!)).toEqual({ x: 21, y: 8 });
    expect(doorCell(view, 'right', expanded.doors.right[1]!)).toEqual({ x: 14, y: 12 });
  });

  it('sella como muro las ranuras sin vecino en el grafo', () => {
    const view = createRoomView(
      normalTemplate,
      '1x1',
      GAME_WIDTH,
      GAME_HEIGHT,
      undefined,
      new Set(['up:0:0']),
    );
    expect(view.doors.up[0]?.allowed).toBe(true);
    expect(
      [...view.doors.down, ...view.doors.left, ...view.doors.right].every(
        (slot) => !slot.allowed,
      ),
    ).toBe(true);
  });

  it('cellCenter y worldToCell son inversos y respetan puertas centradas', () => {
    const view = createRoomView(normalTemplate, '1x1', GAME_WIDTH, GAME_HEIGHT);
    for (const cell of [{ x: 0, y: 0 }, { x: 7, y: 4 }, { x: 14, y: 8 }]) {
      expect(worldToCell(view, cellCenter(view, cell))).toEqual(cell);
    }
    expect(doorCell(view, 'up', 7)).toEqual({ x: 7, y: 0 });
    expect(innerDoorCell(view, 'up', 7)).toEqual({ x: 7, y: 1 });
    expect(doorCell(view, 'right', 4)).toEqual({ x: 14, y: 4 });
    expect(doorAt(view, 14, 4)).toEqual({
      direction: 'right',
      slot: { index: 4, allowed: true },
    });
    expect(doorAt(view, 7, 4)).toBeNull();
  });

  it('isWalkable bloquea muros, rocas y huecos, y el spawn es transitable', () => {
    const view = createRoomView(normalTemplate, '1x1', GAME_WIDTH, GAME_HEIGHT);
    expect(isWalkable(view, 7, 4)).toBe(true);
    expect(isWalkable(view, 0, 0)).toBe(false);
    expect(isWalkable(view, 6, 4)).toBe(false);
    expect(resolveSpawn(view)).toEqual({ x: 7, y: 4 });
  });

  it.each(ROOM_SHAPE_SPECS)('expande $id con un único borde exterior', ({ id, size }) => {
    const expanded = expandTemplate(largeTemplate, id);
    expect(expanded.size).toEqual(size);
    expect(expanded.grid).toEqual(buildShapeGrid(id, size));

    for (let y = 1; y < size.height - 1; y += 1) {
      for (let x = 1; x < size.width - 1; x += 1) {
        if (expanded.grid[y]?.[x] !== '#') {
          continue;
        }
        // El único muro interior permitido es el cuadrante recortado de la L.
        expect(isLCutoutCell(id, x, y, size)).toBe(true);
      }
    }
  });

  it('abre dos puertas por pared larga y una por pared corta', () => {
    const cases: Array<[RoomShape, Record<DoorDirection, number>]> = [
      ['1x1', { up: 1, down: 1, left: 1, right: 1 }],
      ['2x1', { up: 2, down: 2, left: 1, right: 1 }],
      ['1x2', { up: 1, down: 1, left: 2, right: 2 }],
      ['2x2', { up: 2, down: 2, left: 2, right: 2 }],
      ['L', { up: 2, down: 2, left: 2, right: 2 }],
      ['thinH', { up: 0, down: 0, left: 1, right: 1 }],
      ['thinV', { up: 1, down: 1, left: 0, right: 0 }],
    ];
    for (const [shape, counts] of cases) {
      const doors = expandTemplate(largeTemplate, shape).doors;
      for (const direction of ['up', 'down', 'left', 'right'] as const) {
        expect(doors[direction], `${shape} ${direction}`).toHaveLength(counts[direction]);
      }
    }
  });

  it('las ranuras canónicas tienen posiciones fijas por forma', () => {
    const indices = (shape: RoomShape) => {
      const doors = canonicalDoorSlots(shape);
      return {
        up: doors.up.map((slot) => slot.index),
        down: doors.down.map((slot) => [slot.index, slot.edgeCell ?? null]),
        left: doors.left.map((slot) => slot.index),
        right: doors.right.map((slot) => [slot.index, slot.edgeCell ?? null]),
      };
    };
    expect(indices('1x1')).toEqual({ up: [7], down: [[7, null]], left: [4], right: [[4, null]] });
    expect(indices('2x1')).toEqual({ up: [7, 21], down: [[7, null], [21, null]], left: [4], right: [[4, null]] });
    expect(indices('1x2')).toEqual({ up: [7], down: [[7, null]], left: [4, 12], right: [[4, null], [12, null]] });
    for (const shape of ['2x2', 'L'] as const) {
      expect(indices(shape)).toEqual({
        up: [7, 21],
        down: [[7, null], [21, shape === 'L' ? 0 : null]],
        left: [4, 12],
        right: [[4, null], [12, shape === 'L' ? 0 : null]],
      });
    }
    expect(indices('thinH')).toEqual({ up: [], down: [], left: [2], right: [[2, null]] });
    expect(indices('thinV')).toEqual({ up: [2], down: [[2, null]], left: [], right: [] });
  });

  it('applyShape conserva abierta/cerrada la ranura de la misma posición', () => {
    let editor = createEditorState(normalTemplate);
    editor = applyShape(editor, '2x2');
    editor = applyShape(editor, '1x1');
    expect(editor.template.doors.up).toEqual([{ index: 7, allowed: true }]);
  });

  it('asigna una banda distinta a cada puerta de la misma pared', () => {
    const expanded = expandTemplate(largeTemplate, '2x2');
    expect(expanded.doors.up.map((slot) => doorConnectionKey('up', slot))).toEqual([
      'up:0:0',
      'up:1:0',
    ]);
    expect(expanded.doors.left.map((slot) => doorConnectionKey('left', slot))).toEqual([
      'left:0:0',
      'left:1:0',
    ]);
    expect(templateConnectionKeys(largeTemplate, 'L')).toEqual(
      new Set([
        'up:0:0',
        'up:1:0',
        'down:0:0',
        'down:1:1',
        'left:0:0',
        'left:1:0',
        'right:0:0',
        'right:1:1',
      ]),
    );
  });

  it('no duplica una plantilla guardada ya con el tamaño completo de la forma', () => {
    const base = expandTemplate(largeTemplate, '2x2');
    const fullTemplate: RoomTemplate = {
      ...largeTemplate,
      size: base.size,
      grid: base.grid,
      doors: base.doors,
    };
    const expanded = expandTemplate(fullTemplate, '2x2');
    expect(expanded.grid).toEqual(base.grid);
    expect(expanded.doors.up.map((slot) => slot.index)).toEqual([7, 21]);
    expect(expanded.doors.left.map((slot) => slot.index)).toEqual([4, 12]);
    expect(expanded.entities).toHaveLength(largeTemplate.entities.length);
  });

  it('respeta los extremos cortos de un pasillo guardado en su tamaño', () => {
    const corridor: RoomTemplate = {
      ...largeTemplate,
      size: { width: 5, height: 14 },
      grid: buildShapeGrid('corridor'),
      doors: {
        up: [{ index: 2, allowed: true }],
        down: [{ index: 2, allowed: true }],
        left: [],
        right: [],
      },
      entities: [
        {
          id: 'spawn',
          kind: 'fixed',
          type: 'playerSpawn',
          variant: 'isaac-test',
          x: 2,
          y: 7,
        },
      ],
    };
    const expanded = expandTemplate(corridor, 'corridor');
    expect(expanded.grid).toEqual(buildShapeGrid('corridor'));
    expect(expanded.doors.up.map((slot) => slot.index)).toEqual([2]);
    expect(expanded.doors.down.map((slot) => slot.index)).toEqual([2]);
    expect(doorCell(createRoomView(corridor, 'corridor', GAME_WIDTH, GAME_HEIGHT), 'right', 2)).toEqual(
      { x: 4, y: 2 },
    );
  });
});
