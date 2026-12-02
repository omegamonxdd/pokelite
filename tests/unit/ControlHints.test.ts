import { describe, expect, it } from 'vitest';
import {
  controlHintText,
  controlHintsFit,
  FLOOR_CONTROL_HINTS,
} from '../../src/game/ui/ControlHints';

describe('ControlHints', () => {
  it('cubre movimiento, disparo, activo, bomba y carta', () => {
    expect(FLOOR_CONTROL_HINTS.map((hint) => hint.keys)).toEqual([
      'WASD',
      'FLECHAS',
      'ESPACIO',
      'E',
      'Q',
    ]);
    expect(FLOOR_CONTROL_HINTS.map((hint) => hint.action)).toEqual([
      'MOVER',
      'DISPARAR',
      'ACTIVO',
      'BOMBA',
      'CARTA',
    ]);
    expect(controlHintText(FLOOR_CONTROL_HINTS[0]!)).toBe('WASD\nMOVER');
  });

  it('cabe en el suelo interior de la sala normal y no tapa el spawn', () => {
    expect(controlHintsFit(15, 9)).toBe(true);
    expect(controlHintsFit(3, 3)).toBe(false);
    for (const hint of FLOOR_CONTROL_HINTS) {
      expect(hint.x === 7 && hint.y === 4).toBe(false);
    }
  });
});
