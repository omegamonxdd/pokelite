import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allItems, getItem } from '../../src/core/items/itemCatalog';
import { itemSlug, itemSpriteUrl, ITEM_SPRITE_BASE } from '../../src/core/items/itemSpriteUrl';
import {
  addItemIcon,
  hasItemTexture,
  itemTextureKey,
  loadItemTextures,
} from '../../src/game/config/itemTextures';

const BASE =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items';

describe('URL directa de sprites de objeto', () => {
  it('construye las seis URLs exactas sin consultar la API', () => {
    expect(ITEM_SPRITE_BASE).toBe(BASE);
    expect(itemSpriteUrl('1')).toBe(`${BASE}/hp-up.png`);
    expect(itemSpriteUrl('2')).toBe(`${BASE}/protein.png`);
    expect(itemSpriteUrl('3')).toBe(`${BASE}/carbos.png`);
    expect(itemSpriteUrl('4')).toBe(`${BASE}/pp-up.png`);
    expect(itemSpriteUrl('5')).toBe(`${BASE}/choice-scarf.png`);
    expect(itemSpriteUrl('6')).toBe(`${BASE}/choice-band.png`);
  });

  it('devuelve null para un id desconocido y para un objeto sin slug', () => {
    expect(itemSpriteUrl('99')).toBeNull();
    expect(itemSlug({ id: '99' })).toBeNull();
    expect(itemSlug(null)).toBeNull();
  });

  it('usa la reserva central si falta apiId y valida el slug', () => {
    expect(itemSlug({ id: '3' })).toBe('carbos');
    expect(itemSlug({ id: '5' })).toBe('choice-scarf');
    expect(itemSlug({ id: '6' })).toBe('choice-band');
    expect(itemSlug({ id: '1', apiId: '../hp-up' })).toBe('hp-up');
  });

  it('no importa fetch, almacenamiento ni endpoints de datos', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/core/items/itemSpriteUrl.ts'),
      'utf8',
    );
    expect(source).not.toMatch(/\bfetch\s*\(/);
    expect(source).not.toContain('localStorage');
    expect(source).not.toContain('/api/v2/');
  });
});

describe('texturas de objetos', () => {
  it('devuelve la clave canónica solo para objetos con sprite', () => {
    expect(itemTextureKey('1')).toBe('item.1');
    expect(itemTextureKey('6')).toBe('item.6');
    expect(itemTextureKey('99')).toBeNull();
  });

  it('encola seis imágenes y registra un loaderror silencioso', () => {
    const images: Array<[string, string]> = [];
    let loadError: (() => void) | undefined;
    const scene = {
      load: {
        image: (key: string, url: string) => images.push([key, url]),
        on: (event: string, handler: () => void) => {
          expect(event).toBe('loaderror');
          loadError = handler;
        },
      },
    } as unknown as Parameters<typeof loadItemTextures>[0];

    loadItemTextures(scene);

    expect(images).toEqual([
      ['item.1', `${BASE}/hp-up.png`],
      ['item.2', `${BASE}/protein.png`],
      ['item.3', `${BASE}/carbos.png`],
      ['item.4', `${BASE}/pp-up.png`],
      ['item.5', `${BASE}/choice-scarf.png`],
      ['item.6', `${BASE}/choice-band.png`],
    ]);
    expect(loadError).toBeTypeOf('function');
    expect(() => loadError?.()).not.toThrow();
  });

  it('crea la imagen solo si la textura existe y la escala sin filtrar', () => {
    const available = new Set(['item.1']);
    const created: Array<{ key: string; x: number; y: number }> = [];
    const image = {
      size: [0, 0] as [number, number],
      setDisplaySize(width: number, height: number) {
        this.size = [width, height];
        return this;
      },
    };
    const scene = {
      textures: { exists: (key: string) => available.has(key) },
      add: {
        image: (x: number, y: number, key: string) => {
          created.push({ key, x, y });
          return image;
        },
      },
    } as unknown as Parameters<typeof addItemIcon>[0];

    expect(hasItemTexture(scene, '1')).toBe(true);
    expect(hasItemTexture(scene, '2')).toBe(false);
    expect(hasItemTexture(scene, '99')).toBe(false);

    const icon = addItemIcon(scene, '1', 40, 60, 13);
    expect(icon).toBe(image);
    expect(created).toEqual([{ key: 'item.1', x: 40, y: 60 }]);
    expect(image.size).toEqual([13, 13]);

    expect(addItemIcon(scene, '2', 0, 0)).toBeNull();
    expect(addItemIcon(scene, '99', 0, 0)).toBeNull();
    expect(created).toHaveLength(1);
  });

  it('el catálogo sigue completo aunque no se cargue ninguna textura', () => {
    const idle = {
      textures: { exists: () => false },
      add: { image: () => expect.unreachable('no debe crear imágenes') },
    } as unknown as Parameters<typeof addItemIcon>[0];

    expect(allItems()).toHaveLength(6);
    expect(getItem('5')?.name).toBe('PAÑUELO ELECCIÓN');
    expect(hasItemTexture(idle, '5')).toBe(false);
    expect(addItemIcon(idle, '5', 0, 0)).toBeNull();
  });
});
