import { describe, expect, it } from 'vitest';
import normal from '../../content/rooms/normal-01.json';
import { PLAYTEST_TEMPLATE_KEY, GAME_HEIGHT, GAME_WIDTH } from '../../src/game/config/constants';
import {
  canOccupy,
  cellCenter,
  createPlaytestLayout,
  isWalkableCell,
  loadPlaytestTemplate,
  moveWithCollision,
  resolveSpawnCell,
  savePlaytestTemplate,
  worldToCell,
  type PlaytestStorage,
} from '../../src/game/playtest/playtestRoom';
import type { RoomTemplate } from '../../src/core/rooms/types';

const template = normal as unknown as RoomTemplate;

function fakeStorage(initial: string | null = null): PlaytestStorage {
  let value = initial;
  return {
    getItem: () => value,
    setItem: (_key, next) => {
      value = next;
    },
  };
}

function smallTemplate(): RoomTemplate {
  return {
    ...template,
    id: 'playtest-small',
    size: { width: 5, height: 5 },
    grid: ['#####', '#...#', '#...#', '#...#', '#####'],
    entities: [],
  };
}

describe('Playtest (Fase 4)', () => {
  it('guarda y lee la sala del editor, rechazando datos inválidos', () => {
    const storage = fakeStorage();
    expect(loadPlaytestTemplate(storage)).toBeNull();

    savePlaytestTemplate(template, storage);
    expect(loadPlaytestTemplate(storage)).toEqual(template);

    const seen: string[] = [];
    const spy: PlaytestStorage = {
      getItem: (key) => {
        seen.push(key);
        return storage.getItem(key);
      },
      setItem: (key, value) => storage.setItem(key, value),
    };
    loadPlaytestTemplate(spy);
    expect(seen).toEqual([PLAYTEST_TEMPLATE_KEY]);

    expect(loadPlaytestTemplate(fakeStorage('{no json'))).toBeNull();
    expect(loadPlaytestTemplate(fakeStorage(JSON.stringify({ ...template, weight: 0 })))).toBeNull();
  });

  it('la sala cabe centrada en la pantalla lógica', () => {
    for (const room of [template, { ...template, size: { width: 25, height: 13 } }]) {
      const layout = createPlaytestLayout(room as RoomTemplate, GAME_WIDTH, GAME_HEIGHT);
      expect(layout.tileSize).toBeGreaterThan(0);
      expect(layout.offsetX).toBeGreaterThanOrEqual(0);
      expect(layout.offsetY).toBeGreaterThanOrEqual(0);
      expect(layout.offsetX + room.size.width * layout.tileSize).toBeLessThanOrEqual(GAME_WIDTH);
      expect(layout.offsetY + room.size.height * layout.tileSize).toBeLessThanOrEqual(GAME_HEIGHT);
    }
  });

  it('cellCenter y worldToCell son inversos', () => {
    const layout = createPlaytestLayout(template, GAME_WIDTH, GAME_HEIGHT);
    for (const cell of [{ x: 0, y: 0 }, { x: 6, y: 3 }, { x: 12, y: 6 }]) {
      expect(worldToCell(layout, cellCenter(layout, cell))).toEqual(cell);
    }
  });

  it('solo se puede pisar suelo sin rocas ni huecos', () => {
    const room = smallTemplate();
    expect(isWalkableCell(room, 1, 1)).toBe(true);
    expect(isWalkableCell(room, 0, 0)).toBe(false);
    expect(isWalkableCell(room, -1, 1)).toBe(false);

    room.entities.push({
      id: 'rock',
      kind: 'fixed',
      type: 'rock',
      variant: 'boulder',
      x: 2,
      y: 2,
    });
    expect(isWalkableCell(room, 2, 2)).toBe(false);

    room.entities.push({
      id: 'enemy',
      kind: 'fixed',
      type: 'enemy',
      variant: 'slime-l1',
      x: 3,
      y: 2,
    });
    expect(isWalkableCell(room, 3, 2)).toBe(true);
  });

  it('elige el spawn de la plantilla o el primer suelo libre', () => {
    expect(resolveSpawnCell(template)).toEqual({ x: 7, y: 4 });
    expect(resolveSpawnCell(smallTemplate())).toEqual({ x: 1, y: 1 });
  });

  it('el movimiento respeta paredes y permite deslizarse', () => {
    const room = smallTemplate();
    const layout = createPlaytestLayout(room, GAME_WIDTH, GAME_HEIGHT);
    const start = cellCenter(layout, { x: 1, y: 1 });
    const step = layout.tileSize;

    expect(moveWithCollision(room, layout, start, step, 0, 2)).toEqual({
      x: start.x + step,
      y: start.y,
    });
    expect(moveWithCollision(room, layout, start, -step * 3, 0, 2)).toEqual(start);

    const diagonal = moveWithCollision(room, layout, start, -step * 3, step, 2);
    expect(diagonal.x).toBe(start.x);
    expect(diagonal.y).toBe(start.y + step);
  });

  it('el radio del jugador impide atravesar esquinas', () => {
    const room = smallTemplate();
    const layout = createPlaytestLayout(room, GAME_WIDTH, GAME_HEIGHT);
    const corner = {
      x: layout.offsetX + layout.tileSize - 1,
      y: layout.offsetY + layout.tileSize - 1,
    };
    expect(canOccupy(room, layout, corner, 2)).toBe(false);
  });
});
