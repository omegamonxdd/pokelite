import Phaser from 'phaser';
import { allItems } from '@back/core/items/itemCatalog';
import { itemSpriteUrl } from '@back/core/items/itemSpriteUrl';

/** Tamaño del icono de objeto en pedestal, HUD e inventario. */
export const ITEM_ICON_SIZE = 18;

/** Clave estable de la textura de un objeto, o `null` si no tiene sprite. */
export function itemTextureKey(itemId: string): string | null {
  return itemSpriteUrl(itemId) ? `item.${itemId}` : null;
}

/** `true` solo si la textura existe de verdad (la red pudo fallar en la carga). */
export function hasItemTexture(scene: Phaser.Scene, itemId: string): boolean {
  const key = itemTextureKey(itemId);
  return key !== null && scene.textures.exists(key);
}

/**
 * Crea la imagen del objeto si su textura está disponible; si no, devuelve
 * `null` y el llamante conserva su fallback actual (círculo, glifo o texto).
 */
export function addItemIcon(
  scene: Phaser.Scene,
  itemId: string,
  x: number,
  y: number,
  size = ITEM_ICON_SIZE,
): Phaser.GameObjects.Image | null {
  const key = itemTextureKey(itemId);
  if (!key || !scene.textures.exists(key)) {
    return null;
  }
  return scene.add.image(x, y, key).setDisplaySize(size, size);
}

/**
 * Encola los sprites de los objetos de pedestal desde su URL directa. Un fallo
 * de red no rompe la carga: `GameScene` conserva el círculo C1/C2 como fallback.
 */
export function loadItemTextures(scene: Phaser.Scene): void {
  scene.load.on('loaderror', () => {
    // Fallback silencioso: no se muestra una textura rota ni se detiene la escena.
  });
  for (const item of allItems()) {
    const key = itemTextureKey(item.id);
    const url = itemSpriteUrl(item.id);
    if (key && url) {
      scene.load.image(key, url);
    }
  }
}
