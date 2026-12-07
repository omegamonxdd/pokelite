import { describe, expect, it } from 'vitest';
import { createRunState } from '@back/core/combat/RoomCombat';
import {
  CHEST_CATALOG,
  chestRng,
  getChest,
  openChest,
  parseChestDefinition,
  pickChest,
} from '@back/core/loot/chestCatalog';
import type { SeededRng } from '@back/core/rng/SeededRng';

/** RNG guionizado: cada llamada consume el siguiente valor de su lista. */
function scriptedRng(values: number[], picks: unknown[] = []): SeededRng {
  let next = 0;
  let picked = 0;
  return {
    next: () => values[next++] ?? 0,
    int: (min: number) => min,
    pick: (items: readonly unknown[]) => picks[picked++] ?? items[0],
    chance: () => false,
  } as unknown as SeededRng;
}

describe('catálogo de cofres', () => {
  it('carga el cofre Gimmighoul dorado con sus tres resultados', () => {
    const chest = getChest('gimmighoul-gold');
    expect(chest?.name).toBe('Cofre Gimmighoul dorado');
    expect(chest?.primaryColor).toBe(0xb8860b);
    expect(chest?.accentColor).toBe(0xffd75e);
    expect(chest?.outcomes).toHaveLength(3);
    expect(chest?.outcomes.map((outcome) => outcome.weight)).toEqual([40, 40, 20]);
  });

  it('descarta definiciones corruptas sin romper el catálogo', () => {
    expect(
      parseChestDefinition({
        id: 'roto',
        name: 'Roto',
        outcomes: [{ kind: 'pickups', weight: 1, types: ['nope'], min: 1, max: 1 }],
      }),
    ).toBeNull();
    expect(parseChestDefinition({ id: '', name: 'X', outcomes: [] })).toBeNull();
    expect(parseChestDefinition(null)).toBeNull();
  });

  it('elige un tipo de cofre con peso y devuelve el mismo para la misma seed', () => {
    expect(pickChest(scriptedRng([0.1]))?.id).toBe(CHEST_CATALOG[0]!.id);
    expect(getChest('inexistente')).toBeNull();
  });

  it('la RNG del cofre depende de la run, la sala y el id', () => {
    const first = chestRng(7, '1:4', '1:4:loot');
    const same = chestRng(7, '1:4', '1:4:loot');
    const other = chestRng(7, '1:4', '1:4:loot-2');
    expect(first.next()).toBe(same.next());
    expect(chestRng(7, '1:4', '1:4:loot').next()).not.toBe(other.next());
  });

  it('40 % una carta', () => {
    const run = createRunState();
    const chest = getChest('gimmighoul-gold')!;
    const result = openChest(chest, run, scriptedRng([0.1]));
    expect(result).toEqual({ drops: ['card'] });
  });

  it('40 % entre 2 y 4 monedas, bombas o llaves', () => {
    const run = createRunState();
    const chest = getChest('gimmighoul-gold')!;
    // 0.5 cae en el segundo resultado (40-80) y las dos tiradas dan 2 objetos.
    const result = openChest(chest, run, scriptedRng([0.5], ['coin', 'bomb']));
    expect(result).toEqual({ drops: ['coin', 'bomb'] });
  });

  it('20 % un objeto del pool de cofre con respaldo de tesoro', () => {
    const run = createRunState();
    const chest = getChest('gimmighoul-gold')!;
    // 0.9 entra en el resultado de objeto; el pool `chest` está vacío y se
    // usa `treasure`, del que se elige el primer candidato desbloqueado.
    const result = openChest(chest, run, scriptedRng([0.9], [{ id: '2' }]));
    expect(result).toEqual({ drops: [], itemId: '2' });
  });

  it('si no queda ningún objeto elegible el cofre suelta una moneda', () => {
    const run = createRunState();
    run.items = ['1', '2', '3', '4', '5', '6'];
    const chest = getChest('gimmighoul-gold')!;
    const result = openChest(chest, run, scriptedRng([0.9]));
    expect(result).toEqual({ drops: ['coin'] });
  });
});
