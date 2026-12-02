import { describe, expect, it } from 'vitest';
import { SeededRng } from '../../src/core/rng/SeededRng';

describe('SeededRng', () => {
  it('reproduce la misma secuencia con el mismo seed', () => {
    const a = new SeededRng(1234);
    const b = new SeededRng(1234);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());

    expect(seqA).toEqual(seqB);
    expect(seqA.every((n) => n >= 0 && n < 1)).toBe(true);
  });

  it('produce secuencias distintas con seeds distintos', () => {
    const a = new SeededRng(1);
    const b = new SeededRng(2);
    expect(a.next()).not.toBe(b.next());
  });

  it('int respeta los límites inclusive y pick elige del listado', () => {
    const rng = new SeededRng(99);
    for (let i = 0; i < 100; i += 1) {
      const value = rng.int(3, 7);
      expect(value).toBeGreaterThanOrEqual(3);
      expect(value).toBeLessThanOrEqual(7);
    }
    expect(['a', 'b']).toContain(rng.pick(['a', 'b']));
    expect(() => rng.pick([])).toThrow();
  });
});
