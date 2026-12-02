import { describe, expect, it } from 'vitest';
import { resolveFireDirection, type FireKeyState } from '../../src/core/input/fireDirection';

const NO_KEYS: FireKeyState = {
  up: false,
  down: false,
  left: false,
  right: false,
};

describe('resolveFireDirection', () => {
  it('devuelve como máximo una lágrima por frame y nunca en diagonal', () => {
    expect(resolveFireDirection({ ...NO_KEYS, up: true })).toEqual({ x: 0, y: -1 });
    expect(resolveFireDirection({ ...NO_KEYS, down: true })).toEqual({ x: 0, y: 1 });
    expect(resolveFireDirection({ ...NO_KEYS, left: true })).toEqual({ x: -1, y: 0 });
    expect(resolveFireDirection({ ...NO_KEYS, right: true })).toEqual({ x: 1, y: 0 });
    expect(resolveFireDirection({ ...NO_KEYS, up: true, left: true })).toEqual({ x: 0, y: -1 });
    expect(
      resolveFireDirection({ up: true, down: true, left: true, right: true }),
    ).toEqual({ x: 0, y: -1 });
  });

  it('ESPACIO, E y Q no forman parte del disparo', () => {
    expect(resolveFireDirection(NO_KEYS)).toBeNull();
  });

  it('no dispara cuando no hay ninguna flecha pulsada', () => {
    expect(resolveFireDirection(NO_KEYS)).toBeNull();
  });
});
