/** PRNG determinista (mulberry32): mismo seed, misma secuencia. Sin Phaser. */
export class SeededRng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Entero en [min, max], ambos inclusive. */
  int(min: number, max: number): number {
    if (max < min) {
      return min;
    }
    return min + Math.floor(this.next() * (max - min + 1));
  }

  chance(probability: number): boolean {
    return this.next() < probability;
  }

  pick<T>(items: readonly T[]): T {
    const value = items[this.int(0, items.length - 1)];
    if (value === undefined) {
      throw new Error('No se puede elegir de una lista vacía');
    }
    return value;
  }
}
