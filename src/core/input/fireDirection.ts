export interface FireDirection {
  x: number;
  y: number;
}

/** Solo las flechas disparan: ESPACIO, E y Q son objetos de la run. */
export interface FireKeyState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

/**
 * Elige como máximo un proyectil por frame. Las flechas tienen prioridad fija,
 * siempre en cruz y sin diagonales; devuelve null si no hay ninguna pulsada.
 */
export function resolveFireDirection(keys: FireKeyState): FireDirection | null {
  if (keys.up) {
    return { x: 0, y: -1 };
  }
  if (keys.down) {
    return { x: 0, y: 1 };
  }
  if (keys.left) {
    return { x: -1, y: 0 };
  }
  if (keys.right) {
    return { x: 1, y: 0 };
  }
  return null;
}
