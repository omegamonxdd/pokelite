/**
 * Construye la URL del sprite de un objeto sin consultar la API: el slug ya
 * está en `items.json` (`apiId`) o en el mapa central de reserva. Lógica pura,
 * sin Phaser, DOM, fetch ni almacenamiento.
 */
import { getItem, type ItemDefinition } from '@back/core/items/itemCatalog';
import { POKE_ITEM_SLUGS } from '@back/core/items/pokeItemSlugs';
import { safeSpriteName } from '@back/core/sprites/spriteNames';

export const ITEM_SPRITE_BASE =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items';

/** Slug efectivo de un objeto: `apiId` validado y, si falta, la reserva central. */
export function itemSlug(item: Pick<ItemDefinition, 'id' | 'apiId'> | null | undefined): string | null {
  if (!item) {
    return null;
  }
  return safeSpriteName(item.apiId) ?? safeSpriteName(POKE_ITEM_SLUGS[item.id]) ?? null;
}

export function itemSpriteUrl(itemId: string): string | null {
  const slug = itemSlug(getItem(itemId));
  return slug ? `${ITEM_SPRITE_BASE}/${slug}.png` : null;
}
