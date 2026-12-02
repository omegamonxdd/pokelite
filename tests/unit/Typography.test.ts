import { describe, expect, it } from 'vitest';
import { normalizeHudText, type GlyphAtlas } from '../../src/core/ui/pixelText';
import { FONT_DEFINITIONS, fontFamily } from '../../src/game/ui/typography';

const atlasWith = (characters: string): GlyphAtlas => {
  const glyphs = new Map();
  for (const character of characters) {
    glyphs.set(character, Object.freeze({ rows: Object.freeze([1]), advance: 1 }));
  }
  return Object.freeze({ columns: 1, glyphs });
};

describe('tipografía (cuatro roles)', () => {
  it('define exactamente los cuatro roles permitidos', () => {
    expect(Object.keys(FONT_DEFINITIONS).sort()).toEqual([
      'body',
      'counter',
      'display',
      'stat',
    ]);
  });

  it('asigna la fuente libre correcta a cada rol', () => {
    expect(fontFamily('body')).toBe('IsaacSans');
    expect(fontFamily('display')).toBe('Upheaval');
    expect(fontFamily('counter')).toBe('PF Tempesta Seven');
    expect(fontFamily('stat')).toBe('PF Tempesta Seven');
  });

  it('nunca registra las fuentes con copyright', () => {
    const families = Object.values(FONT_DEFINITIONS).map((font) => font.family.toLowerCase());
    expect(families.join(' ')).not.toMatch(/team\s*meat|luamini/);
  });

  it('las stats usan una retícula más pequeña que los contadores', () => {
    expect(FONT_DEFINITIONS.stat.sourceSize).toBeLessThan(FONT_DEFINITIONS.counter.sourceSize);
  });

  it('rasteriza la tipografía de los menús a 20 px sin reducir', () => {
    expect(FONT_DEFINITIONS.body.sourceSize).toBe(20);
    expect(FONT_DEFINITIONS.body.downsample).toBe(1);
  });

  it('cae a la letra base cuando la fuente no tiene el acento', () => {
    const atlas: GlyphAtlas = {
      ...atlasWith('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789: '),
      fallback: Object.freeze({ É: 'E', Í: 'I', Ó: 'O' }),
    };
    expect(normalizeHudText('POKÉMON', atlas)).toBe('POKEMON');
    expect(normalizeHudText('BOTÍN', atlas)).toBe('BOTIN');
  });
});
