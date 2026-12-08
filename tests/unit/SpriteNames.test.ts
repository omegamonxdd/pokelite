import { describe, expect, it } from 'vitest';
import { getCharacter, getAllCharacters } from '@back/core/characters/characterCatalog';
import { getEnemyStats } from '@back/core/combat/RoomCombat';
import {
  enemySpriteFolder,
  isSafeSpriteName,
  safeSpriteName,
} from '@back/core/sprites/spriteNames';

describe('nombres seguros de sprites', () => {
  it('acepta minúsculas, números y guiones simples', () => {
    expect(isSafeSpriteName('hp-up')).toBe(true);
    expect(isSafeSpriteName('wishiwashi-school')).toBe(true);
    expect(isSafeSpriteName('eevee')).toBe(true);
    expect(safeSpriteName('pikachu')).toBe('pikachu');
  });

  it('rechaza rutas, mayúsculas, guiones dobles y valores no textuales', () => {
    for (const value of ['../hp-up', 'HP-UP', 'hp_up', 'hp--up', '-hp-up', 'hp-up-', '', 7, null]) {
      expect(isSafeSpriteName(value)).toBe(false);
      expect(safeSpriteName(value)).toBeUndefined();
    }
  });

  it('deja un único personaje jugable, Pichu, con su carpeta PMD', () => {
    expect(getAllCharacters().map((character) => character.id)).toEqual(['pichu']);
    expect(getAllCharacters().map((character) => character.spriteFolder)).toEqual(['pichu']);
    expect(getCharacter('pichu').spriteFolder).toBe('pichu');
  });

  it('deriva la carpeta de los jefes desde species/forms y de la especie de Makuhita', () => {
    expect(enemySpriteFolder(getEnemyStats('wishiwashi'))).toBe('wishiwashi');
    expect(enemySpriteFolder(getEnemyStats('wishiwashi'), 'school')).toBe('wishiwashi-school');
    expect(enemySpriteFolder(getEnemyStats('pidgeot'))).toBe('pidgeot');
    expect(enemySpriteFolder(getEnemyStats('makuhita'))).toBe('makuhita');
    expect(enemySpriteFolder(getEnemyStats('desconocido'))).toBeNull();
  });

  it('usa spriteFolder explícito solo si es seguro y, si no, deriva del sprite', () => {
    expect(enemySpriteFolder({ spriteFolder: 'custom-mon' })).toBe('custom-mon');
    expect(
      enemySpriteFolder({
        spriteFolder: '../fuera',
        sprite: { species: 746 },
      }),
    ).toBe('wishiwashi');
  });
});
