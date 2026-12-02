/**
 * Tipografía pixelada del proyecto.
 *
 * Los TTF se rasterizan una sola vez en `src/game/ui/fontAtlas.ts` y se guardan
 * como atlas de glifos (filas de bits + avance). Hay un atlas por *rol* de
 * tipografía, definido en `src/game/ui/typography.ts`:
 *
 * - `body`    → IsaacSans (menús y textos generales)
 * - `display` → Upheaval (logo, títulos y avisos grandes)
 * - `counter` → PF Tempesta Seven (contadores y números del HUD)
 * - `stat`    → PF Tempesta Seven a retícula muy pequeña (Found HUD)
 *
 * Es lógica pura: no importa Phaser ni DOM, así que se puede testear sin canvas.
 */

/** Roles de tipografía del juego. Nunca se usan Team Meat Font ni Luamini. */
export type FontRole = 'body' | 'display' | 'counter' | 'stat';

export const FONT_ROLES: readonly FontRole[] = Object.freeze([
  'body',
  'display',
  'counter',
  'stat',
]);

/** Rol por defecto: mantiene el aspecto original del proyecto (Upheaval). */
export const DEFAULT_FONT_ROLE: FontRole = 'display';

export interface GlyphBitmap {
  /** Filas de bits; el bit de la izquierda corresponde a la columna 0. */
  readonly rows: readonly number[];
  /** Avance horizontal en píxeles de la retícula (escala 1). */
  readonly advance: number;
}

export interface GlyphAtlas {
  /** Columnas de la retícula; todas las glifas comparten la misma base. */
  readonly columns: number;
  readonly glyphs: ReadonlyMap<string, GlyphBitmap>;
  /**
   * Sustituciones para caracteres que la fuente no contiene (por ejemplo,
   * acentos caídos a su letra base). Se genera al construir el atlas.
   */
  readonly fallback?: Readonly<Record<string, string>>;
}

const atlases = new Map<FontRole, GlyphAtlas>();

/** Registra el atlas de un rol. El rol `display` es además el genérico. */
export function setGlyphAtlas(atlas: GlyphAtlas, role: FontRole = DEFAULT_FONT_ROLE): void {
  atlases.set(role, atlas);
}

/**
 * Devuelve el atlas de un rol. Si aún no se ha construido, cae al de `display`
 * para que el juego nunca se quede sin texto mientras cargan las fuentes.
 */
export function getGlyphAtlas(role: FontRole = DEFAULT_FONT_ROLE): GlyphAtlas | null {
  return (
    atlases.get(role) ?? atlases.get(DEFAULT_FONT_ROLE) ?? null
  );
}

/** Caracteres del texto del juego que pueden no estar en todas las fuentes. */
const NORMALIZE: Readonly<Record<string, string>> = Object.freeze({
  '…': '.',
  '—': '-',
  '–': '-',
  '•': '.',
  '‘': "'",
  '’': "'",
  '“': '"',
  '”': '"',
});

/** Convierte cualquier texto del juego a mayúsculas dibujables con su fuente. */
export function normalizeHudText(
  value: string,
  atlas: GlyphAtlas | null = getGlyphAtlas(),
): string {
  return Array.from(value.toUpperCase(), (character) => {
    const mapped = atlas?.fallback?.[character] ?? NORMALIZE[character] ?? character;
    if (atlas && !atlas.glyphs.has(mapped)) {
      return atlas.glyphs.has('?') ? '?' : '';
    }
    return mapped;
  }).join('');
}

/** Filas de un glifo; los caracteres no dibujables caen en el signo de interrogación. */
export function glyphRows(
  character: string,
  atlas: GlyphAtlas | null = getGlyphAtlas(),
): readonly number[] {
  const glyph = atlas?.glyphs.get(character) ?? atlas?.glyphs.get('?');
  return glyph?.rows ?? [];
}

/** Avance horizontal de un glifo en píxeles (escala 1). */
export function glyphAdvance(
  character: string,
  atlas: GlyphAtlas | null = getGlyphAtlas(),
): number {
  const glyph = atlas?.glyphs.get(character) ?? atlas?.glyphs.get('?');
  return glyph?.advance ?? atlas?.columns ?? 0;
}

/** Ancho en píxeles de una línea ya normalizada. */
export function pixelTextWidth(
  text: string,
  scale = 1,
  atlas: GlyphAtlas | null = getGlyphAtlas(),
): number {
  const value = normalizeHudText(text, atlas);
  if (value.length === 0 || !atlas) {
    return 0;
  }
  let width = 0;
  for (const character of value) {
    width += glyphAdvance(character, atlas) * scale;
  }
  return width;
}
