import type { FontRole } from '../../core/ui/pixelText';

/**
 * Registro central de la tipografía del juego.
 *
 * Cuatro roles, ninguno de ellos con las fuentes protegidas de Team Meat
 * (Team Meat Font / Luamini). Detalles y licencias en `docs/TYPOGRAPHY.md`.
 */
export interface FontDefinition {
  readonly role: FontRole;
  /** Alias CSS compartido por `@font-face` y por el canvas del atlas. */
  readonly family: string;
  /** Tamaño al que se rasteriza el TTF antes de reducirlo. */
  readonly sourceSize: number;
  /** Factor de reducción: 2 da la retícula de ~10 px que espera el HUD. */
  readonly downsample: number;
  /**
   * `point` conserva los bloques cuadrados de los fonts bitmap (Upheaval,
   * Tempesta); `coverage` promedia el bloque para no perder trazos finos
   * (IsaacSans es manuscrito, no bitmap).
   */
  readonly sampling: 'point' | 'coverage';
  readonly description: string;
  readonly license: string;
}

export const FONT_DEFINITIONS: Readonly<Record<FontRole, FontDefinition>> = Object.freeze({
  body: {
    role: 'body',
    family: 'IsaacSans',
    // IsaacSans es manuscrito: se rasteriza a 20 px (sin reducir) para que
    // sus trazos finos se lean correctamente en los menús.
    sourceSize: 20,
    downsample: 1,
    sampling: 'coverage',
    description: 'Menús, selección de personaje, descripciones de objetos y textos generales.',
    license: 'Uso personal / fan-art; crédito a WebFontFree (CC BY 4.0).',
  },
  display: {
    role: 'display',
    family: 'Upheaval',
    sourceSize: 20,
    downsample: 2,
    sampling: 'point',
    description: 'Logotipo, títulos de piso y avisos grandes al recoger objetos.',
    license: 'Freeware de Brian Kent (Ænigma Fonts).',
  },
  counter: {
    role: 'counter',
    family: 'PF Tempesta Seven',
    sourceSize: 20,
    downsample: 2,
    sampling: 'point',
    description: 'Monedas, bombas, llaves, reloj, puntos y etiquetas pequeñas del HUD.',
    license: 'Freeware de Yusuke Kamiyamane (personal y comercial).',
  },
  stat: {
    role: 'stat',
    family: 'PF Tempesta Seven',
    // Misma fuente que `counter`, pero rasterizada más pequeña (retícula de 8 px)
    // para las cifras diminutas del Found HUD.
    sourceSize: 16,
    downsample: 2,
    sampling: 'point',
    description: 'VEL, CADENCIA, DANO, SUERTE y demás números del panel lateral de stats.',
    license: 'Freeware de Yusuke Kamiyamane (personal y comercial).',
  },
});

/** Alias CSS de un rol, útil para los `Text` de Phaser del editor/playtest. */
export function fontFamily(role: FontRole): string {
  return FONT_DEFINITIONS[role].family;
}
