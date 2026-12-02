import { describe, expect, it } from 'vitest';
import {
  bossPedestalCell,
  canDescend,
  onStairs,
  stairsCell,
  type BossPedestalRoom,
} from '../../src/core/progression/stairs';

const bossRoom: BossPedestalRoom = {
  size: { width: 15, height: 9 },
  doors: {
    up: [{ index: 7, allowed: true }],
    down: [{ index: 7, allowed: true }],
    left: [{ index: 4, allowed: true }],
    right: [{ index: 4, allowed: true }],
  },
};

describe('stairs', () => {
  it('solo permite descender en la sala de jefe despejada', () => {
    expect(canDescend('boss', true)).toBe(true);
    expect(canDescend('boss', false)).toBe(false);
    expect(canDescend('normal', true)).toBe(false);
    expect(canDescend('start', true)).toBe(false);
  });

  it('coloca la escalera dos casillas por encima del centro', () => {
    expect(stairsCell({ width: 15, height: 9 })).toEqual({ x: 7, y: 2 });
    expect(stairsCell({ width: 30, height: 18 })).toEqual({ x: 15, y: 7 });
  });

  it('deriva el pedestal de la puerta inferior sin solapar la escalera', () => {
    expect(bossPedestalCell(bossRoom)).toEqual({ x: 7, y: 6 });
    expect(bossPedestalCell(bossRoom)).not.toEqual(stairsCell(bossRoom.size));
    const otherSlot: BossPedestalRoom = {
      ...bossRoom,
      doors: { ...bossRoom.doors, down: [{ index: 5, allowed: true }] },
    };
    expect(bossPedestalCell(otherSlot)).toEqual({ x: 5, y: 6 });
  });

  it('detecta al jugador sobre la escalera con un margen de media celda', () => {
    expect(onStairs({ x: 7, y: 2 }, stairsCell(bossRoom.size))).toBe(true);
    expect(onStairs({ x: 7.4, y: 1.7 }, stairsCell(bossRoom.size))).toBe(true);
    expect(onStairs({ x: 8, y: 2 }, stairsCell(bossRoom.size))).toBe(false);
  });
});
