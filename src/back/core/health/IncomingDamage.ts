/**
 * Reglas del daño entrante al jugador. La vida interna se mide en medias
 * corazones, así que media vida es 1 y un corazón completo es 2.
 *
 * El daño normal no usa el `damage` de los JSON: siempre quita media vida,
 * salvo en difícil a partir del piso 7, donde quita una vida entera. El daño
 * especial es independiente de dificultad y piso, y define su propia cantidad.
 * Todavía no existe ninguna fuente especial en el juego.
 */

export const HALF_HEART_HALVES = 1;
export const FULL_HEART_HALVES = 2;
/** Primer piso en el que el modo difícil sube el daño normal a un corazón. */
export const HARD_FULL_DAMAGE_FROM_FLOOR = 7;

export type IncomingDamageKind = 'normal' | 'special';

export interface IncomingDamageSource {
  kind: IncomingDamageKind;
  /** Medias vidas del daño especial; se ignora para el daño normal. */
  halves?: number;
}

/** Golpe normal de enemigos, jefes y trampas. */
export const NORMAL_DAMAGE: IncomingDamageSource = { kind: 'normal' };

/** Daño especial con una cantidad propia en medias vidas. */
export function specialDamage(halves: number): IncomingDamageSource {
  return { kind: 'special', halves };
}

export interface DamageRules {
  hard: boolean;
  /** Piso actual; los valores no jugables se tratan como el primero. */
  floor: number;
}

/**
 * Traduce una fuente de daño a medias vidas reales. El daño normal depende de
 * la dificultad y del piso; el especial usa siempre su propia cantidad.
 */
export function incomingDamageHalves(
  source: IncomingDamageSource,
  rules: DamageRules,
): number {
  if (source.kind === 'special') {
    return Number.isFinite(source.halves) ? Math.max(0, Math.round(source.halves!)) : 0;
  }
  if (!rules.hard) {
    return HALF_HEART_HALVES;
  }
  const floor = Number.isFinite(rules.floor) ? Math.max(1, Math.floor(rules.floor)) : 1;
  return floor >= HARD_FULL_DAMAGE_FROM_FLOOR ? FULL_HEART_HALVES : HALF_HEART_HALVES;
}
