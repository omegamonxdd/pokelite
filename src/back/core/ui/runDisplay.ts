/** Utilidades puras de presentación de la run: reloj, puntuación y rotulos de piso.
 * No importa Phaser ni DOM para poder testearlas y compartirlas entre HUD,
 * mapa, pausa y pantallas de fin de partida.
 */

import { FLOOR_COUNT } from '@back/core/dungeon/types';

const MAX_TIME_HOURS = 99;
const MAX_SCORE_DIGITS = 6;

/** Nombres cortos en el orden de los seis pisos de la run. */
const FLOOR_TITLES: readonly string[] = [
  'ENTRADA I',
  'SOTOBOSQUE II',
  'RAÍCES III',
  'HONGOS IV',
  'ABISMO V',
  'NÚCLEO VI',
];

const FLOOR_FLAVORS: readonly string[] = [
  'BUENA SUERTE, ENTRENADOR',
  'NUNCA FALLES TU OBJETIVO',
  'LAS RAÍCES RECUERDAN',
  'NO RESPIRES LAS ESPORAS',
  'EL FONDO NO TIENE FIN',
  'TODO TERMINA AQUÍ',
];

function clampInteger(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.floor(value)));
}

/** Formato HH:MM:SS de las capturas de referencia (00:02:49 = 2 min 49 s). */
export function formatRunTime(elapsedMs: number): string {
  const totalSeconds = clampInteger(elapsedMs / 1000, 0, MAX_TIME_HOURS * 3600 + 3599);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
}

/**
 * Consumibles del HUD: siempre dos dígitos y tope de 99 (00 a 99).
 * Monedas, llaves y bombas comparten este formato.
 */
export function formatPickupCount(value: number): string {
  const safe = clampInteger(value, 0, 99);
  return String(safe).padStart(2, '0');
}

/** Puntuación con ceros a la izquierda, como el contador de Isaac. */
export function formatRunScore(score: number): string {
  const safe = clampInteger(score, 0, 10 ** MAX_SCORE_DIGITS - 1);
  return String(safe).padStart(MAX_SCORE_DIGITS, '0');
}

/** Puntos por combatiente derrotado. Las trampas no puntúan. */
export function killScore(kind: string): number {
  if (kind === 'boss') {
    return 100;
  }
  return kind === 'enemy' ? 10 : 0;
}

/** Nombre del piso con numerico romano, como "BASEMENT II" en la referencia. */
export function floorTitle(floor: number): string {
  const index = clampInteger(floor, 1, FLOOR_COUNT) - 1;
  return FLOOR_TITLES[index] ?? FLOOR_TITLES[0]!;
}

/** Frase breve bajo el nombre del piso en el mapa ampliado. */
export function floorFlavor(floor: number): string {
  const index = clampInteger(floor, 1, FLOOR_COUNT) - 1;
  return FLOOR_FLAVORS[index] ?? FLOOR_FLAVORS[0]!;
}
