import { describe, expect, it } from 'vitest';
import {
  HALF_HEART_HALVES,
  FULL_HEART_HALVES,
  HARD_FULL_DAMAGE_FROM_FLOOR,
  incomingDamageHalves,
  NORMAL_DAMAGE,
  specialDamage,
} from '@back/core/health/IncomingDamage';

describe('daño entrante', () => {
  it('en normal todo golpe normal quita media vida, sin importar el piso', () => {
    expect(incomingDamageHalves(NORMAL_DAMAGE, { hard: false, floor: 1 })).toBe(
      HALF_HEART_HALVES,
    );
    expect(incomingDamageHalves(NORMAL_DAMAGE, { hard: false, floor: 7 })).toBe(
      HALF_HEART_HALVES,
    );
    expect(incomingDamageHalves(NORMAL_DAMAGE, { hard: false, floor: 99 })).toBe(
      HALF_HEART_HALVES,
    );
  });

  it('en difícil mantiene media vida hasta el piso 6', () => {
    expect(incomingDamageHalves(NORMAL_DAMAGE, { hard: true, floor: 1 })).toBe(
      HALF_HEART_HALVES,
    );
    expect(incomingDamageHalves(NORMAL_DAMAGE, { hard: true, floor: 6 })).toBe(
      HALF_HEART_HALVES,
    );
  });

  it('en difícil desde el piso 7 el golpe normal quita un corazón', () => {
    expect(HARD_FULL_DAMAGE_FROM_FLOOR).toBe(7);
    expect(incomingDamageHalves(NORMAL_DAMAGE, { hard: true, floor: 7 })).toBe(
      FULL_HEART_HALVES,
    );
    expect(incomingDamageHalves(NORMAL_DAMAGE, { hard: true, floor: 8 })).toBe(
      FULL_HEART_HALVES,
    );
  });

  it('el daño especial conserva su cantidad propia en cualquier modo y piso', () => {
    expect(incomingDamageHalves(specialDamage(3), { hard: false, floor: 1 })).toBe(3);
    expect(incomingDamageHalves(specialDamage(3), { hard: true, floor: 7 })).toBe(3);
    expect(incomingDamageHalves(specialDamage(4), { hard: true, floor: 99 })).toBe(4);
  });

  it('sanea pisos y cantidades especiales inválidas', () => {
    expect(incomingDamageHalves(NORMAL_DAMAGE, { hard: true, floor: Number.NaN })).toBe(
      HALF_HEART_HALVES,
    );
    expect(incomingDamageHalves(specialDamage(Number.NaN), { hard: true, floor: 7 })).toBe(0);
    expect(incomingDamageHalves(specialDamage(-2), { hard: false, floor: 1 })).toBe(0);
    expect(incomingDamageHalves(specialDamage(1.6), { hard: false, floor: 1 })).toBe(2);
  });
});
