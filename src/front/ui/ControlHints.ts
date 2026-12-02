/** Pistas de control que se dibujan en el suelo de la sala inicial del piso 1. */
export interface ControlHint {
  /** Celda de la rejilla donde se centra el texto. */
  x: number;
  y: number;
  keys: string;
  action: string;
}

export const FLOOR_CONTROL_HINTS: readonly ControlHint[] = [
  { x: 2, y: 2, keys: 'WASD', action: 'MOVER' },
  { x: 7, y: 2, keys: 'FLECHAS', action: 'DISPARAR' },
  { x: 12, y: 2, keys: 'ESPACIO', action: 'ACTIVO' },
  { x: 4, y: 6, keys: 'E', action: 'BOMBA' },
  { x: 9, y: 6, keys: 'Q', action: 'CARTA' },
];

export function controlHintText(hint: ControlHint): string {
  return `${hint.keys}\n${hint.action}`;
}

/** Comprueba que las pistas caben en el suelo interior (sin contar el anillo). */
export function controlHintsFit(width: number, height: number): boolean {
  return FLOOR_CONTROL_HINTS.every(
    (hint) => hint.x > 0 && hint.x < width - 1 && hint.y > 0 && hint.y < height - 1,
  );
}
