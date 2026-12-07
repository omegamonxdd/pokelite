import { describe, expect, it } from 'vitest';
import normal from '@content/rooms/normal-01.json';
import {
  applyShape,
  cellKey,
  clearSelection,
  commit,
  createBlankRoomTemplate,
  createEditorState,
  EDITOR_ENEMIES,
  EDITOR_LAYERS,
  EDITOR_REWARD_VARIANTS,
  eraseCell,
  exportTemplate,
  importTemplate,
  mirrorSelection,
  paintCell,
  redo,
  ROOM_SHAPES,
  safeRoomFileName,
  selectRect,
  toggleDoor,
  toggleSelected,
  undo,
  validateCurrent,
  type EditorState,
  type EditorTool,
} from '@tools/editor/editorState';
import type { RoomTemplate } from '@back/core/rooms/types';

function baseTemplate(): RoomTemplate {
  return {
    id: 'editor-test',
    type: 'normal',
    biome: 'cueva-pradera-entrada',
    floor: 1,
    weight: 10,
    shape: '1x1',
    size: { width: 5, height: 5 },
    grid: ['#####', '#...#', '#...#', '#...#', '#####'],
    doors: {
      up: [{ index: 2, allowed: true }],
      down: [{ index: 2, allowed: true }],
      left: [],
      right: [],
    },
    entities: [],
  };
}

function state(): EditorState {
  return createEditorState(baseTemplate());
}

/** Plantilla 15x9 válida para comprobar el bloqueo automático de puertas. */
function doorTemplate(): RoomTemplate {
  return {
    id: 'editor-door-test',
    type: 'normal',
    biome: 'cueva-pradera-entrada',
    floor: 1,
    weight: 10,
    shape: '1x1',
    size: { width: 15, height: 9 },
    grid: [
      '###############',
      '#.............#',
      '#.............#',
      '#.............#',
      '#.............#',
      '#.............#',
      '#.............#',
      '#.............#',
      '###############',
    ],
    doors: {
      up: [{ index: 7, allowed: true }],
      down: [{ index: 7, allowed: true }],
      left: [{ index: 4, allowed: true }],
      right: [{ index: 4, allowed: true }],
    },
    entities: [
      {
        id: 'spawn',
        kind: 'fixed',
        type: 'playerSpawn',
        variant: 'isaac-test',
        x: 7,
        y: 4,
      },
    ],
  };
}

describe('RoomEditor (Fase 3)', () => {
  it('pinta suelo y entidades con la variante seleccionada', () => {
    let editor = state();
    editor = { ...editor, layer: 'enemy:slime-l2' };
    editor = paintCell(editor, 3, 2);
    const enemy = editor.template.entities.find((entity) => entity.x === 3 && entity.y === 2);
    expect(enemy).toMatchObject({ kind: 'fixed', type: 'enemy', variant: 'slime-l2' });
    expect(editor.template.grid[2]?.[3]).toBe('.');

    editor = { ...editor, layer: 'reward:heart' };
    editor = paintCell(editor, 2, 2);
    const heart = editor.template.entities.find((entity) => entity.x === 2 && entity.y === 2);
    expect(heart).toMatchObject({ kind: 'fixed', type: 'reward', variant: 'heart' });
  });

  it('el catálogo de enemigos incluye todas las variantes actuales', () => {
    const enemyLayers = EDITOR_LAYERS.filter((layer) => layer.group === 'Enemigos').map(
      (layer) => layer.id,
    );
    expect(enemyLayers).toEqual(
      EDITOR_ENEMIES.map((enemy) => `enemy:${enemy.id}`),
    );
  });

  it('el catálogo de objetos ofrece cada entidad y el aleatorio completo', () => {
    const objectLayers = EDITOR_LAYERS.filter((layer) => layer.group === 'Objetos').map(
      (layer) => layer.id,
    );
    for (const reward of EDITOR_REWARD_VARIANTS) {
      expect(objectLayers).toContain(`reward:${reward.id}`);
    }
    expect(objectLayers).toContain('itemPedestal');
    expect(objectLayers).toContain('reward:random');

    let editor = createEditorState(doorTemplate());
    editor = { ...editor, layer: 'itemPedestal' };
    editor = paintCell(editor, 1, 1);
    const pedestal = editor.template.entities.find((entity) => entity.x === 1 && entity.y === 1);
    expect(pedestal).toMatchObject({ kind: 'fixed', type: 'itemPedestal', variant: 'random' });

    editor = { ...editor, layer: 'reward:random' };
    editor = paintCell(editor, 2, 2);
    const marker = editor.template.entities.find((entity) => entity.kind === 'random');
    expect(marker).toMatchObject({ kind: 'random', type: 'reward' });
    if (marker?.kind !== 'random') {
      throw new Error('Falta el marcador aleatorio');
    }
    expect(marker.options.map((option) => option.variant)).toEqual([
      ...EDITOR_REWARD_VARIANTS.map((reward) => reward.id),
      'itemPedestal',
    ]);
    expect(marker.options.every((option) => option.weight > 0)).toBe(true);
    expect(validateCurrent(editor).ok).toBe(true);
  });

  it('el borrador quita entidades pero conserva el suelo', () => {
    let editor = state();
    editor = { ...editor, layer: 'reward:random' };
    editor = paintCell(editor, 2, 2);
    expect(editor.template.entities).toHaveLength(1);

    editor = { ...editor, tool: 'eraser' };
    editor = eraseCell(editor, 2, 2);
    expect(editor.template.entities).toHaveLength(0);
    expect(editor.template.grid[2]?.[2]).toBe('.');
  });

  it('mantiene una sola aparición de jugador', () => {
    let editor = state();
    editor = { ...editor, layer: 'spawn' };
    editor = paintCell(editor, 1, 1);
    editor = paintCell(editor, 3, 3);
    expect(editor.template.entities.filter((e) => e.type === 'playerSpawn')).toHaveLength(1);
    expect(editor.template.entities[0]).toMatchObject({ x: 3, y: 3 });
  });

  it('selecciona celdas y refleja horizontal y verticalmente', () => {
    let editor = state();
    editor = selectRect(editor, { x: 1, y: 1 }, { x: 2, y: 1 });
    expect(editor.selection.sort()).toEqual([cellKey(1, 1), cellKey(2, 1)].sort());

    editor = { ...editor, layer: 'rock' as const };
    editor = paintCell(editor, 1, 1);

    editor = mirrorSelection(editor, 'h');
    expect(editor.template.grid[1]).toBe('#...#');
    expect(editor.template.entities[0]).toMatchObject({ x: 3, y: 1 });

    editor = clearSelection(editor);
    editor = mirrorSelection(editor, 'v');
    expect(editor.template.grid[3]).toBe('#...#');
    expect(editor.template.entities[0]).toMatchObject({ x: 3, y: 3 });
  });

  it('la capa suelo convierte un muro interior en suelo', () => {
    let editor = createEditorState(doorTemplate());
    editor = {
      ...editor,
      template: {
        ...editor.template,
        grid: [
          '###############',
          '#.#...........#',
          '#.............#',
          '#.............#',
          '#.............#',
          '#.............#',
          '#.............#',
          '#.............#',
          '###############',
        ],
      },
    };
    editor = { ...editor, layer: 'floor' };
    editor = paintCell(editor, 2, 1);
    expect(editor.template.grid[1]).toBe('#.............#');
    expect(validateCurrent(editor).ok).toBe(true);
  });

  it('refleja toda la sala cuando no hay selección', () => {
    let editor = state();
    editor = { ...editor, layer: 'rock' as const };
    editor = paintCell(editor, 1, 1);
    editor = clearSelection(editor);
    editor = mirrorSelection(editor, 'h');
    expect(editor.template.entities[0]).toMatchObject({ x: 3, y: 1 });
  });

  it('alterna selección individual y la limpia', () => {
    let editor = state();
    editor = toggleSelected(editor, 1, 1);
    expect(editor.selection).toEqual(['1,1']);
    editor = toggleSelected(editor, 1, 1);
    expect(editor.selection).toEqual([]);
    editor = toggleSelected(editor, 2, 2);
    editor = clearSelection(editor);
    expect(editor.selection).toEqual([]);
  });

  it('las ranuras siempre existen y alternan entre abierta y cerrada', () => {
    let editor = state();
    expect(editor.template.doors.left).toEqual([{ index: 2, allowed: true }]);
    editor = toggleDoor(editor, 'left', 2);
    expect(editor.template.doors.left).toEqual([{ index: 2, allowed: false }]);
    editor = toggleDoor(editor, 'left', 2);
    expect(editor.template.doors.left).toEqual([{ index: 2, allowed: true }]);
    expect(editor.template.doors.left).toHaveLength(1);
  });

  it('una roca delante cierra la puerta y un doble clic (toggle) la fuerza', () => {
    let editor = createEditorState(doorTemplate());
    editor = { ...editor, layer: 'rock' as const };
    editor = paintCell(editor, 7, 1);
    expect(editor.template.doors.up[0]).toMatchObject({
      index: 7,
      allowed: false,
      autoBlocked: true,
    });
    // La roca cierra la ranura en vez de invalidar la sala.
    expect(validateCurrent(editor).ok).toBe(true);

    editor = toggleDoor(editor, 'up', 7);
    expect(editor.template.doors.up[0]).toMatchObject({
      allowed: true,
      forceOpen: true,
      autoBlocked: true,
    });

    editor = { ...editor, tool: 'eraser' as EditorTool };
    editor = eraseCell(editor, 7, 1);
    expect(editor.template.doors.up[0]).toEqual({ index: 7, allowed: true, forceOpen: true });
  });

  it('noBlockDoors evita que la entidad cierre la puerta', () => {
    const template = doorTemplate();
    template.entities.push({
      id: 'caca',
      kind: 'fixed',
      type: 'rock',
      variant: 'boulder',
      x: 7,
      y: 1,
      noBlockDoors: true,
    });
    let editor = createEditorState(template);
    expect(editor.template.doors.up[0]).toEqual({ index: 7, allowed: true });
    editor = { ...editor, layer: 'rock' as const };
    editor = paintCell(editor, 7, 1);
    // Pintar sustituye la entidad eximida por una roca normal: la cierra.
    expect(editor.template.doors.up[0]).toMatchObject({ allowed: false, autoBlocked: true });
  });

  it('aplica una forma regenerando el grid con su tamaño fijo', () => {
    const editor = applyShape(state(), 'small');
    expect(editor.template.shape).toBe('small');
    expect(editor.template.size).toEqual({ width: 5, height: 7 });
    expect(editor.template.grid[0]).toBe('#####');
    expect(editor.template.grid[1]).toBe('#...#');
    expect(editor.template.doors.up).toEqual([{ index: 2, allowed: true }]);
    expect(editor.template.doors.down).toEqual([{ index: 2, allowed: true }]);
    expect(applyShape(editor, 'small')).toBe(editor);
  });

  it('deshace y rehace cambios sin compartir referencias', () => {
    const original = state();
    let editor: EditorState = { ...original, layer: 'rock' };
    editor = paintCell(editor, 2, 2);
    expect(editor.template.entities).toHaveLength(1);

    editor = undo(editor);
    expect(editor.template.entities).toHaveLength(0);
    expect(editor.future).toHaveLength(1);

    editor = redo(editor);
    expect(editor.template.entities).toHaveLength(1);
    expect(original.template.entities).toHaveLength(0);
  });

  it('exporta e importa JSON validado', () => {
    const valid: RoomTemplate = {
      ...baseTemplate(),
      size: { width: 15, height: 9 },
      grid: [
        '###############',
        '#.............#',
        '#.............#',
        '#.............#',
        '#.............#',
        '#.............#',
        '#.............#',
        '#.............#',
        '###############',
      ],
      doors: {
        up: [{ index: 7, allowed: true }],
        down: [{ index: 7, allowed: true }],
        left: [{ index: 4, allowed: true }],
        right: [{ index: 4, allowed: true }],
      },
    };
    const editor = { ...state(), template: valid };
    const json = exportTemplate(editor.template);
    expect(JSON.parse(json)).toEqual(valid);
    expect(importTemplate(json)).toEqual(valid);

    const broken = JSON.stringify({ ...valid, weight: 0 });
    expect(() => importTemplate(broken)).toThrow(/Plantilla inválida/);
  });

  it('commit descarta el historial futuro al crear una nueva rama', () => {
    let editor = state();
    editor = { ...editor, layer: 'rock' as const };
    editor = paintCell(editor, 1, 1);
    editor = undo(editor);
    expect(editor.future).toHaveLength(1);

    editor = commit(editor, { ...editor.template, weight: 99 });
    expect(editor.future).toEqual([]);
    expect(editor.template.weight).toBe(99);
  });

  it('el espejo mantiene válidas todas las formas del editor', () => {
    const starter = normal as unknown as RoomTemplate;
    for (const { id } of ROOM_SHAPES) {
      const shaped = applyShape(createEditorState(starter), id);
      for (const axis of ['h', 'v'] as const) {
        const mirrored = mirrorSelection(shaped, axis);
        expect(validateCurrent(mirrored).errors, `${id}/${axis}`).toEqual([]);
      }
    }
  });

  it('el espejo no escribe en el recorte de la L', () => {
    let editor = applyShape(state(), 'L');
    const { width, height } = editor.template.size;
    const cutoutX = width - 3;
    const cutoutY = height - 3;
    editor = { ...editor, layer: 'rock' as const };
    editor = paintCell(editor, 2, cutoutY);
    editor = paintCell(editor, 2, 2);

    for (const axis of ['h', 'v'] as const) {
      const mirrored = mirrorSelection(editor, axis);
      expect(validateCurrent(mirrored).errors, axis).toEqual([]);
      expect(mirrored.template.grid[cutoutY]?.[cutoutX], axis).toBe('#');
      for (const entity of mirrored.template.entities) {
        expect(mirrored.template.grid[entity.y]?.[entity.x], axis).toBe('.');
      }
    }
  });

  it('safeRoomFileName normaliza IDs con mayúsculas, acentos y espacios', () => {
    expect(safeRoomFileName('Secreta-1')).toBe('secreta-1.json');
    expect(safeRoomFileName('Sala de Prueba.json')).toBe('sala-de-prueba.json');
    expect(safeRoomFileName('  áéí-óú  ')).toBe('aei-ou.json');
    expect(safeRoomFileName('../../escape')).toBe('escape.json');
    expect(safeRoomFileName('')).toBe('sala.json');
  });

  it('createBlankRoomTemplate parte de un grid vacío y válido', () => {
    const blank = createBlankRoomTemplate('sala-vacia');
    expect(blank.entities).toEqual([]);
    expect(blank.grid).toHaveLength(9);
    expect(blank.grid.every((row) => row.length === 15)).toBe(true);
    const editor = createEditorState(blank);
    expect(validateCurrent(editor).errors).toEqual([]);
  });
});
