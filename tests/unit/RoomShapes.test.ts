import { describe, expect, it } from 'vitest';
import normal from '../../content/rooms/normal-01.json';
import { expectedGridSize } from '../../src/core/rooms/RoomView';
import {
  ROOM_SHAPE_SPECS,
  allowedTemplateSizes,
  buildShapeGrid,
  expectedRoomShapeSize,
  isTemplateSizeForShape,
} from '../../src/core/rooms/roomShapes';
import type { DoorDirection, RoomShape, RoomSize, RoomTemplate } from '../../src/core/rooms/types';
import { validateRoomTemplate } from '../../src/core/rooms/validateRoomTemplate';
import {
  ROOM_SHAPES,
  applyShape,
  createEditorState,
} from '../../src/editor/editorState';

const normalTemplate = normal as unknown as RoomTemplate;

const SIZES: Record<RoomShape, RoomSize> = {
  '1x1': { width: 15, height: 9 },
  '2x2': { width: 29, height: 17 },
  L: { width: 29, height: 17 },
  '2x1': { width: 29, height: 9 },
  '1x2': { width: 15, height: 17 },
  thinH: { width: 15, height: 5 },
  thinV: { width: 5, height: 15 },
  corridor: { width: 5, height: 14 },
  small: { width: 5, height: 7 },
};

/** Toda forma nace con sus ranuras canónicas: nunca hay puertas ausentes. */
function withDoors(template: RoomTemplate): RoomTemplate {
  return createEditorState(template).template;
}

function borderCell(direction: DoorDirection, index: number, size: RoomSize) {
  switch (direction) {
    case 'up':
      return { x: index, y: 0 };
    case 'down':
      return { x: index, y: size.height - 1 };
    case 'left':
      return { x: 0, y: index };
    case 'right':
      return { x: size.width - 1, y: index };
  }
}

describe('Formas de sala del editor', () => {
  it('ofrece nueve formas con etiquetas legibles en español', () => {
    expect(ROOM_SHAPES.map((shape) => shape.id)).toEqual([
      '1x1',
      '2x2',
      'L',
      '2x1',
      '1x2',
      'thinH',
      'thinV',
      'corridor',
      'small',
    ]);
    expect(ROOM_SHAPES.find((shape) => shape.id === 'corridor')?.label).toBe('Pasillo');
    expect(ROOM_SHAPES.find((shape) => shape.id === 'small')?.label).toBe('Sala pequeña');
    expect(ROOM_SHAPES.find((shape) => shape.id === '2x1')?.label).toBe('Lineal H (2x1)');
    expect(ROOM_SHAPES.find((shape) => shape.id === '1x2')?.label).toBe('Lineal V (1x2)');
    expect(ROOM_SHAPES.find((shape) => shape.id === 'thinH')?.label).toBe('Linea fina H');
    expect(ROOM_SHAPES.find((shape) => shape.id === 'thinV')?.label).toBe('Linea fina V');
  });

  it.each(ROOM_SHAPE_SPECS)('$id usa el mismo tamaño fijo en core y editor', ({ id, size }) => {
    expect(size).toEqual(SIZES[id]);
    expect(expectedRoomShapeSize(id)).toEqual(SIZES[id]);
    expect(expectedGridSize(id)).toEqual(SIZES[id]);
  });

  it.each(ROOM_SHAPE_SPECS)('$id genera borde cerrado e interior sin muros', ({ id, size }) => {
    const grid = buildShapeGrid(id);
    expect(grid).toHaveLength(size.height);
    expect(grid.every((row) => row.length === size.width)).toBe(true);

    for (let x = 0; x < size.width; x += 1) {
      expect(grid[0]?.[x]).toBe('#');
      expect(grid[size.height - 1]?.[x]).toBe('#');
    }
    for (let y = 0; y < size.height; y += 1) {
      expect(grid[y]?.[0]).toBe('#');
      expect(grid[y]?.[size.width - 1]).toBe('#');
    }
    for (let y = 1; y < size.height - 1; y += 1) {
      for (let x = 1; x < size.width - 1; x += 1) {
        const carved = id === 'L' && x >= 14 && y >= 8;
        expect(grid[y]?.[x]).toBe(carved ? '#' : '.');
      }
    }
  });

  it.each(ROOM_SHAPE_SPECS)('applyShape regenera $id con puertas sobre el borde', ({ id, size }) => {
    const editor = applyShape(createEditorState(normalTemplate), id);
    const template = editor.template;
    expect(template.shape).toBe(id);
    expect(template.size).toEqual(SIZES[id]);
    expect(template.grid).toEqual(buildShapeGrid(id));

    const valid = withDoors(template);
    for (const direction of ['up', 'down', 'left', 'right'] as const) {
      const edge = direction === 'up' || direction === 'down' ? size.width : size.height;
      for (const slot of valid.doors[direction]) {
        expect(slot.index).toBeGreaterThanOrEqual(0);
        expect(slot.index).toBeLessThan(edge);
        const cell = borderCell(direction, slot.index, size);
        expect(valid.grid[cell.y]?.[cell.x]).toBe('#');
      }
    }
    expect(validateRoomTemplate(valid)).toEqual({ ok: true, errors: [] });
  });

  it('rechaza muros internos aunque el Flood Fill funcione', () => {
    const template = withDoors(applyShape(createEditorState(normalTemplate), '1x1').template);
    expect(validateRoomTemplate(template).ok).toBe(true);

    const grid = [...template.grid];
    grid[2] = `${grid[2]!.slice(0, 3)}#${grid[2]!.slice(4)}`;
    const result = validateRoomTemplate({ ...template, grid });
    expect(result.ok).toBe(false);
    expect(result.errors.find((error) => error.code === 'internal-wall')?.message).toBe(
      'La sala no puede tener muros internos; usa rocas/huecos como obstáculos',
    );
  });

  it('no cuenta el cuadrante recortado de L como muro interno', () => {
    const template = withDoors(applyShape(createEditorState(normalTemplate), 'L').template);
    expect(template.grid[16]?.slice(14)).toBe('#'.repeat(15));
    expect(validateRoomTemplate(template)).toEqual({ ok: true, errors: [] });
  });

  it('acepta el bloque base 15x9 y el tamaño completo en formas multi-celda', () => {
    const base = { width: 15, height: 9 };
    for (const shape of ['2x2', 'L', '2x1', '1x2'] as const) {
      expect(isTemplateSizeForShape(shape, base)).toBe(true);
      expect(isTemplateSizeForShape(shape, expectedRoomShapeSize(shape))).toBe(true);
    }
    expect(allowedTemplateSizes('2x2')).toEqual([
      { width: 29, height: 17 },
      base,
    ]);

    for (const shape of ['1x1', 'thinH', 'thinV', 'corridor', 'small'] as const) {
      expect(allowedTemplateSizes(shape)).toEqual([expectedRoomShapeSize(shape)]);
      expect(isTemplateSizeForShape(shape, base)).toBe(shape === '1x1');
    }
  });
});
