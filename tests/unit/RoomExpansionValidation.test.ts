import { describe, expect, it } from 'vitest';
import large from '../../content/rooms/large-2x2-01.json';
import { refreshDoorBlocks } from '../../src/core/rooms/doorSlots';
import { expandTemplate } from '../../src/core/rooms/RoomView';
import type { RoomTemplate } from '../../src/core/rooms/types';
import { validateRoomTemplate } from '../../src/core/rooms/validateRoomTemplate';

const largeTemplate = large as unknown as RoomTemplate;

function clone(template: RoomTemplate): RoomTemplate {
  return JSON.parse(JSON.stringify(template)) as RoomTemplate;
}

describe('validación de la vista expandida', () => {
  it('exige coherencia entre el tamaño de la plantilla y su forma', () => {
    expect(validateRoomTemplate(largeTemplate).ok).toBe(true);

    const wrong = clone(largeTemplate);
    wrong.size = { width: 16, height: 9 };
    expect(validateRoomTemplate(wrong).errors.some((error) => error.code === 'invalid-shape-size')).toBe(
      true,
    );
  });

  it('acepta el bloque base 15x9 y el tamaño completo de una 2x2', () => {
    const expanded = expandTemplate(largeTemplate, '2x2');
    const full = clone(largeTemplate);
    full.size = expanded.size;
    full.grid = expanded.grid;
    full.entities = [];
    expect(validateRoomTemplate(full).ok).toBe(true);
  });

  it('no sella ni invalida la vista por una roca delante de una puerta', () => {
    const template = clone(largeTemplate);
    template.entities.push({
      id: 'rock-up',
      kind: 'fixed',
      type: 'rock',
      variant: 'boulder',
      x: 7,
      y: 1,
    });
    expect(validateRoomTemplate(template).ok).toBe(true);

    refreshDoorBlocks(template);
    const expanded = expandTemplate(template, '2x2');
    expect(expanded.doors.up[0]).toMatchObject({ index: 7, allowed: false, autoBlocked: true });
    expect(expanded.doors.up[1]).toMatchObject({ index: 21, allowed: true });

    const forced = clone(template);
    forced.doors.up[0]!.forceOpen = true;
    expect(
      validateRoomTemplate(forced).errors.some((error) => error.code === 'forced-door-blocked'),
    ).toBe(true);
  });

  it('rechaza puertas inalcanzables tras una barrera de rocas', () => {
    const blocked = clone(largeTemplate);
    blocked.entities = [];
    const width = blocked.size.width;
    for (let x = 1; x < width - 1; x += 1) {
      blocked.entities.push({
        id: `wall-${x}`,
        kind: 'fixed',
        type: 'rock',
        variant: 'boulder',
        x,
        y: 2,
      });
    }
    expect(validateRoomTemplate(blocked).ok).toBe(false);
  });
});
