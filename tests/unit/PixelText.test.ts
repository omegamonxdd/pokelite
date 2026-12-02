import { describe, expect, it } from 'vitest';
import {
  getGlyphAtlas,
  glyphRows,
  normalizeHudText,
  pixelTextWidth,
  setGlyphAtlas,
  type GlyphAtlas,
  type GlyphBitmap,
} from '../../src/core/ui/pixelText';

function glyph(rows: number[], advance = 2): GlyphBitmap {
  return Object.freeze({ rows: Object.freeze(rows), advance });
}

const glyphs = new Map<string, GlyphBitmap>();
for (const character of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789: +()-ÍÉÓÚÜÑ·¿¡') {
  glyphs.set(character, glyph([0b10, 0b01]));
}
glyphs.set('?', glyph([0b11, 0b01]));
glyphs.set(' ', glyph([0, 0], 1));
const atlas: GlyphAtlas = { columns: 2, glyphs };
setGlyphAtlas(atlas);

describe('pixelText (Upheaval)', () => {
  it('registra el atlas de glifos generado desde el TTF', () => {
    expect(getGlyphAtlas()).toBe(atlas);
  });

  it('mantiene las mayúsculas acentuadas que existen en Upheaval', () => {
    expect(normalizeHudText('BOTÍN: +1 RECOMPENSA(S)')).toBe('BOTÍN: +1 RECOMPENSA(S)');
    expect(normalizeHudText(' · ')).toBe(' · ');
    expect(normalizeHudText('—')).toBe('-');
    expect(normalizeHudText('€')).toBe('?');
  });

  it('calcula el ancho sumando los avances de cada glifo', () => {
    expect(pixelTextWidth('', 2)).toBe(0);
    expect(pixelTextWidth('A')).toBe(2);
    expect(pixelTextWidth('AB')).toBe(4);
    expect(pixelTextWidth('AB', 2)).toBe(8);
    expect(pixelTextWidth('A A')).toBe(5);
  });

  it('usa el signo de interrogación para glifos desconocidos', () => {
    expect(glyphRows('A')).toEqual([0b10, 0b01]);
    expect(glyphRows('€')).toEqual(glyphRows('?'));
  });
});
