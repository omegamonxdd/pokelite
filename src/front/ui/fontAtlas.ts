import {
  setGlyphAtlas,
  type GlyphAtlas,
  type GlyphBitmap,
  type FontRole,
} from '@back/core/ui/pixelText';
import { FONT_DEFINITIONS, type FontDefinition } from '@front/ui/typography';

/**
 * ASCII imprimible más los caracteres Latin-1/extendidos que usa el juego.
 * El atlas descarta los glifos que la fuente no tiene y rellena `fallback`
 * para que los acentos caigan a su letra base en lugar de dibujar '?'.
 */
const CHARACTERS = Array.from(
  new Set([
    ...Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)),
    ...'¡¢£¤¥¦§¨©ª«¬­®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿŒœŠšŸƒˆ˜',
  ]),
);

/** Glifos que pueden faltar y cuya letra base sí suele existir. */
const ACCENTED = 'ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöøùúûüýÿ';

function signature(rows: readonly number[]): string {
  return rows.join(',');
}

/** Genera el atlas de glifos de una fuente usando un canvas 2D. */
export function buildFontAtlas(definition: FontDefinition): GlyphAtlas {
  const { family, sourceSize, downsample, sampling } = definition;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    throw new Error(`No se pudo crear el contexto 2D para el atlas de ${family}`);
  }

  const configureContext = (): void => {
    context.font = `${sourceSize}px "${family}"`;
    context.textBaseline = 'alphabetic';
    context.fillStyle = '#ffffff';
  };
  configureContext();

  const ascent = Math.ceil(context.measureText('H').actualBoundingBoxAscent || sourceSize * 0.7);
  const descent = Math.ceil(context.measureText('g').actualBoundingBoxDescent || sourceSize * 0.25);
  const baseline = ascent + 2;
  const rowsPerGlyph = Math.ceil((baseline + descent + 2) / downsample);
  const widest = Math.max(...CHARACTERS.map((character) => context.measureText(character).width));
  const columns = Math.ceil((widest + 4) / downsample);

  canvas.width = columns * downsample;
  canvas.height = rowsPerGlyph * downsample;
  configureContext();

  /** Rasteriza un carácter a la retícula reducida. */
  const render = (character: string): number[] => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillText(character, 0, baseline);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const rows: number[] = [];
    for (let row = 0; row < rowsPerGlyph; row += 1) {
      let bits = 0;
      for (let column = 0; column < columns; column += 1) {
        let lit = false;
        if (sampling === 'point') {
          const px = column * downsample;
          const py = row * downsample;
          lit = pixels[(py * canvas.width + px) * 4 + 3]! >= 128;
        } else {
          // Muestreo por cobertura: conserva los trazos finos de IsaacSans.
          let alpha = 0;
          for (let dy = 0; dy < downsample; dy += 1) {
            for (let dx = 0; dx < downsample; dx += 1) {
              const px = column * downsample + dx;
              const py = row * downsample + dy;
              alpha += pixels[(py * canvas.width + px) * 4 + 3]!;
            }
          }
          lit = alpha / (downsample * downsample) >= 128;
        }
        if (lit) {
          bits |= 1 << (columns - 1 - column);
        }
      }
      rows.push(bits);
    }
    return rows;
  };

  // Carácter garantizado como inexistente: sirve para detectar glifos ausentes.
  const missing = signature(render('\uFFFF'));
  const glyphs = new Map<string, GlyphBitmap>();
  for (const character of CHARACTERS) {
    const rows = render(character);
    if (character !== ' ' && signature(rows) === missing) {
      continue;
    }
    const advance = Math.max(1, Math.round(context.measureText(character).width / downsample));
    glyphs.set(character, Object.freeze({ rows: Object.freeze(rows), advance }));
  }

  const fallback: Record<string, string> = {};
  for (const character of ACCENTED) {
    if (glyphs.has(character)) {
      continue;
    }
    const base = character
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();
    if (base.length === 1 && glyphs.has(base)) {
      fallback[character] = base;
    }
  }

  const atlas: GlyphAtlas = { columns, glyphs, fallback: Object.freeze(fallback) };
  setGlyphAtlas(atlas, definition.role);
  return atlas;
}

/** Construye y registra los cuatro atlas. Se llama una sola vez en BootScene. */
export async function buildAllFontAtlases(): Promise<void> {
  await Promise.all(
    Object.values(FONT_DEFINITIONS).map((definition) =>
      document.fonts.load(`${definition.sourceSize}px "${definition.family}"`),
    ),
  );
  await document.fonts.ready;
  for (const definition of Object.values(FONT_DEFINITIONS)) {
    buildFontAtlas(definition);
  }
}

/** Compatibilidad con el nombre anterior del generador de Upheaval. */
export function buildUpheavalAtlas(): GlyphAtlas {
  return buildFontAtlas(FONT_DEFINITIONS.display);
}

/** Todos los roles que debe tener un atlas registrado. */
export function registeredFontRoles(): FontRole[] {
  return Object.keys(FONT_DEFINITIONS) as FontRole[];
}
