import { describe, expect, it } from 'vitest';
import { applyItem } from '@back/core/items/applyItem';
import {
  allItems,
  describeItem,
  getItem,
  isItemUnlocked,
  itemUnlockId,
  parseItemDefinition,
  type ItemDefinition,
} from '@back/core/items/itemCatalog';
import {
  appearedItemIds,
  bossPedestalItem,
  itemRng,
  itemRngForEntity,
  pickBossItem,
  pickItem,
  pickPoolItem,
} from '@back/core/items/pickItem';
import { POKE_ITEM_SLUGS } from '@back/core/items/pokeItemSlugs';
import { createRunState } from '@back/core/combat/RoomCombat';
import { MAX_TOTAL_HEALTH } from '@back/core/health/PlayerHealth';
import {
  BASE_UNLOCK_IDS,
  UNLOCK_CATALOG,
} from '@back/services/UnlockProgressService';

describe('catálogo de objetos pasivos', () => {
  it('carga los cuatro objetos base del pool de tesoro', () => {
    const treasure = allItems().filter((item) => item.pools.includes('treasure'));
    expect(treasure.map((item) => item.id).sort()).toEqual(['1', '2', '3', '4']);
    for (const item of treasure) {
      expect(item.unlock).toEqual({ kind: 'base' });
      expect(describeItem(item)).toContain(item.name);
      expect(describeItem(item)).toContain(item.description);
    }
  });

  it('conserva ids, textos y efectos, y asigna el apiId de los seis objetos', () => {
    const items = allItems();
    expect(items.map((item) => item.id)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(items.map((item) => item.name)).toEqual([
      'HP UP',
      'PROTEINA',
      'CARBOHIDRATOS',
      'PP UP',
      'PAÑUELO ELECCIÓN',
      'CINTA ELECCIÓN',
    ]);
    expect(items.map((item) => item.apiId)).toEqual([
      'hp-up',
      'protein',
      'carbos',
      'pp-up',
      'choice-scarf',
      'choice-band',
    ]);
    expect(getItem('3')?.description).toBe('+0.2 de velocidad de movimiento.');
    expect(getItem('6')?.effects).toEqual([
      { type: 'damage', amount: 1 },
      { type: 'tears', amount: 0.1 },
      { type: 'speed', amount: -0.1 },
    ]);
  });

  it('parsea apiId seguro e ignora slugs inválidos sin romper el objeto', () => {
    const valid = {
      id: 'prueba',
      name: 'PRUEBA',
      description: 'Prueba.',
      category: 1,
      pools: ['treasure'],
      effect: { type: 'speed', amount: 0.2 },
      unlock: { kind: 'base' },
    };

    expect(parseItemDefinition({ ...valid, apiId: 'hp-up' })?.apiId).toBe('hp-up');
    for (const apiId of ['HP-UP', 'hp_up', '../hp-up', 'hp--up', '-hp-up', '']) {
      expect(parseItemDefinition({ ...valid, apiId })?.apiId).toBeUndefined();
    }
  });

  it('centraliza los slugs de respaldo y acierta carbos, choice-scarf y choice-band', () => {
    expect(Object.keys(POKE_ITEM_SLUGS)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(POKE_ITEM_SLUGS['3']).toBe('carbos');
    expect(POKE_ITEM_SLUGS['5']).toBe('choice-scarf');
    expect(POKE_ITEM_SLUGS['6']).toBe('choice-band');
  });

  it('carga los dos objetos del pool de jefe como base', () => {
    const bossItems = allItems().filter((item) => item.pools.includes('boss'));
    expect(bossItems.map((item) => item.id).sort()).toEqual(['5', '6']);
    for (const item of bossItems) {
      expect(item.unlock).toEqual({ kind: 'base' });
      expect(item.effects).toBeDefined();
      expect(item.effects?.length).toBeGreaterThan(0);
    }
    expect(getItem('5')?.name).toBe('PAÑUELO ELECCIÓN');
    expect(getItem('6')?.name).toBe('CINTA ELECCIÓN');
  });

  it('HP UP suma un contenedor, cura 4 medias y nunca excede el máximo', () => {
    const run = createRunState();
    run.health.red = 1;
    expect(applyItem(run, '1').ok).toBe(true);
    expect(run.health.maxRed).toBe(8);
    expect(run.health.red).toBe(5);

    run.health.maxRed = MAX_TOTAL_HEALTH - 2;
    run.health.red = MAX_TOTAL_HEALTH - 4;
    applyItem(run, '1');
    expect(run.health.maxRed).toBe(MAX_TOTAL_HEALTH);
    expect(run.health.red).toBe(MAX_TOTAL_HEALTH);
  });

  it('PROTEINA, CARBOHIDRATOS y PP UP cambian las stats reales de la run', () => {
    const run = createRunState();
    const base = { ...run.stats };
    expect(applyItem(run, '2').ok).toBe(true);
    expect(run.stats.damage).toBeCloseTo(base.damage + 1, 5);
    expect(applyItem(run, '3').ok).toBe(true);
    expect(run.stats.speed).toBeCloseTo(base.speed + 0.2, 5);
    expect(applyItem(run, '4').ok).toBe(true);
    expect(run.stats.tears).toBeCloseTo(base.tears + 0.3, 5);
  });

  it('aplica los efectos del pool de jefe en orden, con negativos', () => {
    const bandana = createRunState();
    const base = { ...bandana.stats };
    expect(applyItem(bandana, '5').ok).toBe(true);
    expect(bandana.stats.speed).toBeCloseTo(base.speed + 0.3, 5);

    const ribbon = createRunState();
    expect(applyItem(ribbon, '6').ok).toBe(true);
    expect(ribbon.stats.damage).toBeCloseTo(base.damage + 1, 5);
    expect(ribbon.stats.tears).toBeCloseTo(base.tears + 0.1, 5);
    expect(ribbon.stats.speed).toBeCloseTo(base.speed - 0.1, 5);
  });

  it('descarta efectos corruptos pero acepta valores negativos en stats', () => {
    const valid = {
      id: 'prueba',
      name: 'PRUEBA',
      description: 'Prueba.',
      category: 1,
      pools: ['boss'],
      unlock: { kind: 'base' },
    };

    expect(
      parseItemDefinition({ ...valid, effect: { type: 'healthContainer', amount: -1 } }),
    ).toBeNull();
    expect(
      parseItemDefinition({
        ...valid,
        effects: [{ type: 'speed', amount: 0.3 }, { type: 'damage', amount: 0 }],
      }),
    ).toBeNull();
    expect(parseItemDefinition({ ...valid, effects: [] })).toBeNull();

    const negative = parseItemDefinition({
      ...valid,
      effects: [{ type: 'speed', amount: -0.3 }],
    });
    expect(negative?.effects?.[0]?.amount).toBe(-0.3);
  });

  it('rechaza ids desconocidos', () => {
    const run = createRunState();
    expect(applyItem(run, 'inexistente')).toMatchObject({ ok: false });
    expect(run.items).toEqual([]);
  });
});

describe('pools, calidad y desbloqueos', () => {
  const eventItem: ItemDefinition = {
    id: 'event item',
    name: 'EVENTO',
    description: 'Prueba del formato condicional.',
    category: 2,
    pools: ['treasure'],
    effect: { type: 'damage', amount: 1 },
    unlock: { kind: 'event', id: 'boss.example', count: 2 },
  };

  it('pickItem es determinista para la misma seed de sala', () => {
    const first = pickItem('treasure', itemRng(12345, 1, 7));
    const second = pickItem('treasure', itemRng(12345, 1, 7));
    expect(first?.id).toBe(second?.id);
    expect(getItem(first!.id)).not.toBeNull();
  });

  it('cada pedestal colocado deriva su propia seed de la entidad', () => {
    const firstDraw = (entityId: string): number =>
      itemRngForEntity(12345, 1, 7, entityId).next();
    const roomFirstDraw = itemRng(12345, 1, 7).next();

    expect(firstDraw('itemPedestal-1-1')).toBe(firstDraw('itemPedestal-1-1'));
    expect(firstDraw('itemPedestal-1-1')).not.toBe(roomFirstDraw);
    expect(firstDraw('itemPedestal-2-2')).not.toBe(roomFirstDraw);
    expect(firstDraw('itemPedestal-1-1')).not.toBe(firstDraw('itemPedestal-2-2'));
  });

  it('filtra por pool, calidad y unlock', () => {
    expect(pickItem('shop', itemRng(1, 1, 1))).toBeNull();
    expect(pickItem('treasure', itemRng(1, 1, 1), 2)?.category).toBe(2);
    expect(pickItem('treasure', itemRng(1, 1, 1), 1)?.category).toBe(1);

    expect(isItemUnlocked(eventItem)).toBe(false);
    expect(isItemUnlocked(eventItem, ['boss.example'])).toBe(true);
    expect(isItemUnlocked(eventItem, [], { 'boss.example': 2 })).toBe(true);
    expect(itemUnlockId(eventItem)).toBe('boss.example');
    expect(pickItem('treasure', itemRng(4, 1, 2), undefined, [], {})?.id).not.toBe('event item');
  });

  it('pickBossItem excluye los objetos ya poseídos', () => {
    expect(pickBossItem({ items: [] }, 12345, 1, 7)?.id).toBe('5');
    expect(pickBossItem({ items: ['5'] }, 12345, 1, 7)?.id).toBe(
      '6',
    );
    expect(
      pickBossItem({ items: ['5', '6'] }, 12345, 1, 7),
    ).toBeNull();
  });

  it('un objeto que ya apareció no vuelve a salir en otra sala', () => {
    const key = '1-7';
    const run = {
      items: ['1', '2'],
      pedestals: new Map<string, string>([[key, '3']]),
      itemTaken: new Map<string, string>([['1-4', '2']]),
    };
    expect([...appearedItemIds(run)].sort()).toEqual(['1', '2', '3']);

    // Solo queda el 4 en la pool de tesoro.
    expect(pickPoolItem('treasure', run, itemRng(12345, 1, 8))?.id).toBe('4');

    // Con los cuatro aparecidos (3 sigue en el pedestal), no ofrece nada.
    run.items.push('4');
    expect(pickPoolItem('treasure', run, itemRng(12345, 1, 9))).toBeNull();
  });

  it('pickItem acepta objetos excluidos de forma explícita', () => {
    const excluded = new Set(['1', '2', '3']);
    expect(
      pickItem('treasure', itemRng(12345, 1, 7), undefined, [], {}, excluded)?.id,
    ).toBe('4');
  });

  it('descarta pools desconocidas al parsear un objeto', () => {
    const valid = {
      id: 'prueba',
      name: 'PRUEBA',
      description: 'Prueba.',
      category: 1,
      effect: { type: 'speed', amount: 0.2 },
      unlock: { kind: 'base' },
    };

    expect(parseItemDefinition({ ...valid, pools: ['desconocida'] })).toBeNull();
    expect(
      parseItemDefinition({ ...valid, pools: ['treasure', 'desconocida'] })?.pools,
    ).toEqual(['treasure']);
  });

  it('los objetos de jefe quedan fuera del progreso de desbloqueos', () => {
    for (const id of ['item.5', 'item.6']) {
      expect(BASE_UNLOCK_IDS).toContain(id);
      expect(UNLOCK_CATALOG.some((entry) => entry.id === id)).toBe(false);
    }
  });

  it('bossPedestalItem solo ofrece el pedestal tras despejar y una sola vez', () => {
    const key = '1-7';
    const run = {
      items: [] as string[],
      pedestals: new Map<string, string>(),
      itemTaken: new Map<string, string>(),
    };
    expect(bossPedestalItem(run, key, 12345, 1, 7, false)).toBeNull();

    const item = bossPedestalItem(run, key, 12345, 1, 7, true);
    expect(item?.id).toBe('5');

    // Guardado: reanudar la sala no vuelve a generarlo ni lo cambia.
    run.pedestals.set(key, item!.id);
    expect(bossPedestalItem(run, key, 12345, 1, 7, true)).toBeNull();

    // Recogido: itemTaken tampoco lo ofrece de nuevo.
    run.pedestals.clear();
    run.itemTaken.set(key, item!.id);
    run.items.push(item!.id);
    expect(bossPedestalItem(run, key, 12345, 1, 7, true)).toBeNull();
  });

  it('bossPedestalItem no ofrece nada si ya se poseen los dos objetos', () => {
    const run = {
      items: ['5', '6'],
      pedestals: new Map<string, string>(),
      itemTaken: new Map<string, string>(),
    };
    expect(bossPedestalItem(run, '1-7', 12345, 1, 7, true)).toBeNull();
  });
});
