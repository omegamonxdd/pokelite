import { describe, expect, it } from 'vitest';
import { loadBundledRoomLibrary } from '@back/core/rooms/bundledRooms';
import { RoomLibrary } from '@back/core/rooms/RoomLibrary';
import { SeededRng } from '@back/core/rng/SeededRng';
import type { RoomTemplate } from '@back/core/rooms/types';

function makeTemplate(id: string, weight: number, floor: RoomTemplate['floor'] = 1): RoomTemplate {
  return {
    id,
    type: 'normal',
    biome: 'cueva-pradera-entrada',
    floor,
    weight,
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
      left: [],
      right: [],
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

describe('RoomLibrary', () => {
  it('carga y valida las plantillas incluidas en el repositorio', () => {
    const library = loadBundledRoomLibrary();
    expect(library.size).toBe(16);
    expect(library.all().map((template) => template.type).sort()).toEqual([
      'boss',
      'boss',
      'normal',
      'normal',
      'normal',
      'normal',
      'normal',
      'normal',
      'secret',
      'secret',
      'secret',
      'start',
      'start',
      'trap',
      'treasure',
      'treasure',
    ]);
    expect(library.find('boss-pradera-01')?.type).toBe('boss');
    expect(library.find('no-existe')).toBeUndefined();
  });

  it('filtra por tipo, piso, bioma, forma y puertas disponibles', () => {
    const library = loadBundledRoomLibrary();
    expect(library.query({ floor: 1 }).map((t) => t.type).sort()).toEqual([
      'boss',
      'boss',
      'normal',
      'normal',
      'normal',
      'normal',
      'normal',
      'normal',
      'secret',
      'secret',
      'secret',
      'trap',
      'treasure',
      'treasure',
    ]);
    expect(library.query({ type: 'trap' })).toHaveLength(1);
    expect(library.query({ type: 'start' })).toHaveLength(2);
    expect(library.query({ type: 'treasure' })).toHaveLength(2);
    expect(library.query({ shape: '2x2' })[0]?.activeCharges).toBe(2);
    // Las salas iniciales quedan fuera de las consultas sin `type`.
    expect(library.query({ biome: 'cueva-pradera-sotobosque' })).toHaveLength(5);
    expect(
      library
        .query({ type: 'treasure' })
        .every((template) => template.entities.some((entity) => entity.type === 'bombReward')),
    ).toBe(true);

    const withDown = library.query({ direction: 'down' }).map((t) => t.id);
    expect(withDown).toContain('normal-pradera-01');
    expect(withDown).toContain('boss-pradera-01');
    expect(withDown).not.toContain('inicio-pradera-01');
    expect(library.find('inicio-pradera-01')?.doors.down.some((slot) => slot.allowed)).toBe(true);
  });

  it('filtra por clave de conexión completa, incluida la banda', () => {
    const library = loadBundledRoomLibrary();
    expect(library.query({ shape: '1x1', connections: ['up:0:0'] })).not.toHaveLength(0);
    expect(library.query({ shape: '1x1', connections: ['up:1:0'] })).toHaveLength(0);
    expect(library.query({ shape: '2x2', connections: ['up:1:0'] }).map((t) => t.id)).toEqual([
      'large-2x2-01',
    ]);
    // La cara cóncava se comprueba al expandir con forma L; `targetShape` usa la
    // forma real de la sala aunque la plantilla esté guardada como bloque 15x9.
    expect(library.query({ connections: ['down:1:1'] })).toHaveLength(0);
    expect(
      library.query({ connections: ['down:1:1'], targetShape: 'L' }).map((t) => t.id),
    ).toContain('large-2x2-01');
  });

  it('calcula las conexiones con la forma destino de la sala', () => {
    const library = loadBundledRoomLibrary();
    // Una plantilla de jefe 1x1 se expande a L: su puerta de banda 1 debe
    // encontrar plantilla en vez de caer al fallback normal sin jefe.
    const bosses = library.query({
      type: 'boss',
      targetShape: 'L',
      connections: ['up:1:0'],
    });
    expect(bosses.length).toBeGreaterThan(0);
    expect(bosses.every((template) => template.type === 'boss')).toBe(true);
  });

  it('agrupa las plantillas por pareja de pisos', () => {
    const library = new RoomLibrary([
      makeTemplate('p1', 1, 1),
      makeTemplate('p2', 1, 2),
      makeTemplate('p3', 1, 3),
      makeTemplate('p4', 1, 4),
      makeTemplate('p5', 1, 5),
      makeTemplate('p6', 1, 6),
    ]);
    const ids = (floor: number): string[] =>
      library
        .query({ floor: floor as RoomTemplate['floor'] })
        .map((template) => template.id)
        .sort();
    expect(ids(1)).toEqual(['p1', 'p2']);
    expect(ids(2)).toEqual(['p1', 'p2']);
    expect(ids(3)).toEqual(['p3', 'p4']);
    expect(ids(4)).toEqual(['p3', 'p4']);
    expect(ids(5)).toEqual(['p5', 'p6']);
    expect(ids(6)).toEqual(['p5', 'p6']);
  });

  it('la selección ponderada es determinista con la misma seed', () => {
    const library = loadBundledRoomLibrary();
    const first = library.pick({}, new SeededRng(42));
    const repeat = library.pick({}, new SeededRng(42));
    expect(first.id).toBe(repeat.id);
  });

  it('respeta los pesos de las plantillas', () => {
    const library = new RoomLibrary([makeTemplate('comun', 9), makeTemplate('rara', 1)]);
    let common = 0;
    for (let i = 0; i < 1000; i += 1) {
      if (library.pick({}, new SeededRng(i)).id === 'comun') {
        common += 1;
      }
    }
    expect(common).toBeGreaterThan(800);
    expect(common).toBeLessThan(980);
  });

  it('falla con consultas sin plantillas y con bibliotecas inválidas', () => {
    const library = loadBundledRoomLibrary();
    expect(library.pick({ type: 'boss', floor: 2 }, new SeededRng(1)).id).toBe(
      'boss-sotobosque-01',
    );

    const invalid = makeTemplate('invalida', 0);
    expect(() => new RoomLibrary([invalid])).toThrow(/Biblioteca de salas inválida/);
  });
});
