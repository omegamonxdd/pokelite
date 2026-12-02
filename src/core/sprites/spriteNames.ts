/**
 * Nombres seguros para carpetas/slugs de sprites. Es lógica pura y compartida
 * por objetos, personajes y enemigos: solo minúsculas, números y guiones simples.
 */
const SAFE_SPRITE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Carpetas PMD conocidas, derivadas de `sprite.species` o `sprite.forms`. */
const BOSS_SPRITE_FOLDERS: Readonly<Record<string, string>> = Object.freeze({
  '746': 'wishiwashi',
  'wishiwashi-school': 'wishiwashi-school',
  '18': 'pidgeot',
});

export interface SpriteFolderSource {
  spriteFolder?: string;
  sprite?: {
    species?: number;
    forms?: Record<string, string | number>;
  };
}

export function isSafeSpriteName(value: unknown): value is string {
  return typeof value === 'string' && SAFE_SPRITE_NAME.test(value);
}

/** Devuelve el nombre saneado o `undefined`; nunca rompe el catálogo por un valor inválido. */
export function safeSpriteName(value: unknown): string | undefined {
  return isSafeSpriteName(value) ? value : undefined;
}

/**
 * Carpeta PMD de un enemigo/jefe. Usa `spriteFolder` si existe y, si no, deriva
 * la carpeta de la especie/forma. Los enemigos genéricos sin especie no tienen
 * carpeta (siguen dibujándose como círculo).
 */
export function enemySpriteFolder(stats: SpriteFolderSource, phase?: string): string | null {
  const explicit = safeSpriteName(stats.spriteFolder);
  if (explicit) {
    return explicit;
  }
  const form = phase ? stats.sprite?.forms?.[phase] : undefined;
  const key =
    form !== undefined
      ? String(form)
      : stats.sprite?.species !== undefined
        ? String(stats.sprite.species)
        : '';
  return BOSS_SPRITE_FOLDERS[key] ?? null;
}
