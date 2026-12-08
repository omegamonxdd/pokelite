import { describe, expect, it } from 'vitest';
import { SeededRng } from '@back/core/rng/SeededRng';
import {
  defaultActiveCharges,
  resolveRoomEntities,
  resolveVariant,
} from '@back/core/rooms/RoomInstance';
import type { RandomRoomEntity, RoomEntity, RoomTemplate } from '@back/core/rooms/types';

const marker: RandomRoomEntity = {
  id: 'random-enemy',
  kind: 'random',
  type: 'enemy',
  group: 'ground-enemy-l1',
  options: [
    { variant: 'makuhita', weight: 3 },
    { variant: 'makuhita-alto', weight: 1 },
  ],
  x: 1,
  y: 1,
};

function templateWith(entities: RoomEntity[]): RoomTemplate {
  return {
    id: 'test',
    type: 'normal',
    biome: 'cueva-pradera-entrada',
    floor: 1,
    weight: 1,
    shape: '1x1',
    size: { width: 3, height: 3 },
    grid: ['###', '#.#', '###'],
    doors: {
      up: [{ index: 1, allowed: true }],
      down: [{ index: 1, allowed: true }],
      left: [],
      right: [],
    },
    entities,
  };
}

describe('RoomInstance', () => {
  it('resuelve variantes aleatorias de forma determinista y respeta pesos', () => {
    expect(resolveVariant(marker, new SeededRng(7))).toBe(
      resolveVariant(marker, new SeededRng(7)),
    );

    const variants = new Set<string>();
    let makuhitas = 0;
    for (let seed = 0; seed < 500; seed += 1) {
      const variant = resolveVariant(marker, new SeededRng(seed));
      variants.add(variant);
      if (variant === 'makuhita') {
        makuhitas += 1;
      }
    }
    expect(variants).toEqual(new Set(['makuhita', 'makuhita-alto']));
    expect(makuhitas).toBeGreaterThan(300);
    expect(makuhitas).toBeLessThan(450);
  });

  it('resuelve la recompensa aleatoria al cargar la sala en vez de dejar «?»', () => {
    const reward: RandomRoomEntity = {
      id: 'random-reward',
      kind: 'random',
      type: 'reward',
      group: 'treasure-l1',
      options: [
        { variant: 'key', weight: 1 },
        { variant: 'coin', weight: 1 },
        { variant: 'bomb', weight: 1 },
      ],
      x: 1,
      y: 1,
    };
    const resolved = resolveRoomEntities(
      templateWith([reward]),
      1,
      { x: 0, y: 0, width: 3, height: 3 },
      new SeededRng(5),
      () => true,
    );
    expect(resolved).toHaveLength(1);
    expect(['key', 'coin', 'bomb']).toContain(resolved[0]!.variant);
    expect(resolved[0]!.variant).not.toBe('?');
  });

  it('marca el pedestal de objeto para que la partida elija el objeto', () => {
    const pedestal: RoomEntity = {
      id: 'fixed-pedestal',
      kind: 'fixed',
      type: 'itemPedestal',
      variant: 'random',
      x: 1,
      y: 1,
    };
    const resolved = resolveRoomEntities(
      templateWith([pedestal]),
      1,
      { x: 0, y: 0, width: 3, height: 3 },
      new SeededRng(5),
      () => true,
    );
    expect(resolved[0]).toMatchObject({
      type: 'itemPedestal',
      variant: 'random',
      sourceId: 'fixed-pedestal',
    });
  });

  it('convierte un objeto aleatorio que cae en pedestal en itemPedestal', () => {
    const random: RandomRoomEntity = {
      id: 'random-object',
      kind: 'random',
      type: 'reward',
      group: 'object',
      options: [{ variant: 'itemPedestal', weight: 1 }],
      x: 1,
      y: 1,
    };
    const resolved = resolveRoomEntities(
      templateWith([random]),
      1,
      { x: 0, y: 0, width: 3, height: 3 },
      new SeededRng(5),
      () => true,
    );
    expect(resolved[0]).toMatchObject({
      type: 'itemPedestal',
      variant: 'itemPedestal',
      sourceId: 'random-object',
    });
  });

  it('da dos cargas a salas 2x2 y L, una al resto', () => {
    expect(defaultActiveCharges('2x2')).toBe(2);
    expect(defaultActiveCharges('L')).toBe(2);
    expect(defaultActiveCharges('1x1')).toBe(1);
    expect(defaultActiveCharges('2x1')).toBe(1);
    expect(defaultActiveCharges('1x2')).toBe(1);
    expect(defaultActiveCharges('corridor')).toBe(1);
    expect(defaultActiveCharges('small')).toBe(1);
  });

  it('traduce entidades a tiles del piso y prefija su ID con la sala', () => {
    const template = templateWith([
      marker,
      {
        id: 'fixed-rock',
        kind: 'fixed',
        type: 'rock',
        variant: 'boulder',
        x: 2,
        y: 1,
      },
    ]);
    const rect = { x: 10, y: 20, width: 12, height: 12 };
    const resolved = resolveRoomEntities(
      template,
      3,
      rect,
      new SeededRng(11),
      () => true,
    );

    expect(resolved).toHaveLength(2);
    expect(resolved[0]).toMatchObject({
      id: '3:random-enemy',
      sourceId: 'random-enemy',
      type: 'enemy',
    });
    expect(['makuhita', 'makuhita-alto']).toContain(resolved[0]!.variant);
    expect(resolved[0]!.x).toBeGreaterThanOrEqual(rect.x);
    expect(resolved[0]!.x).toBeLessThan(rect.x + rect.width);
    expect(resolved[0]!.y).toBeGreaterThanOrEqual(rect.y);
    expect(resolved[0]!.y).toBeLessThan(rect.y + rect.height);

    expect(resolved[1]).toMatchObject({
      id: '3:fixed-rock',
      variant: 'boulder',
      type: 'rock',
    });
    expect(resolved[1]!.x).toBe(rect.x + 10);
  });

  it('descarta entidades sin suelo transitable cercano', () => {
    const template = templateWith([
      {
        id: 'fixed-rock',
        kind: 'fixed',
        type: 'rock',
        variant: 'boulder',
        x: 1,
        y: 1,
      },
    ]);
    const resolved = resolveRoomEntities(
      template,
      1,
      { x: 0, y: 0, width: 3, height: 3 },
      new SeededRng(1),
      () => false,
    );
    expect(resolved).toEqual([]);
  });
});
