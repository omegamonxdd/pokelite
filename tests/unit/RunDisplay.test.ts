import { describe, expect, it } from 'vitest';
import {
  floorFlavor,
  floorTitle,
  formatPickupCount,
  formatRunScore,
  formatRunTime,
  killScore,
} from '@back/core/ui/runDisplay';

describe('formatRunTime', () => {
  it('usa el formato HH:MM:SS de las capturas de referencia', () => {
    expect(formatRunTime(0)).toBe('00:00:00');
    expect(formatRunTime(169_000)).toBe('00:02:49');
    expect(formatRunTime(669_000)).toBe('00:11:09');
    expect(formatRunTime(3_723_000)).toBe('01:02:03');
  });

  it('redondea hacia abajo y sanea valores invalidos', () => {
    expect(formatRunTime(1_999)).toBe('00:00:01');
    expect(formatRunTime(-5_000)).toBe('00:00:00');
    expect(formatRunTime(Number.NaN)).toBe('00:00:00');
  });
});

describe('formatPickupCount', () => {
  it('muestra siempre dos digitos para monedas, llaves y bombas', () => {
    expect(formatPickupCount(0)).toBe('00');
    expect(formatPickupCount(7)).toBe('07');
    expect(formatPickupCount(99)).toBe('99');
  });

  it('acota el contador entre 0 y 99', () => {
    expect(formatPickupCount(-3)).toBe('00');
    expect(formatPickupCount(150)).toBe('99');
    expect(formatPickupCount(Number.NaN)).toBe('00');
  });
});

describe('formatRunScore', () => {
  it('rellena con ceros hasta seis digitos', () => {
    expect(formatRunScore(0)).toBe('000000');
    expect(formatRunScore(30_650)).toBe('030650');
  });

  it('acota valores fuera de rango', () => {
    expect(formatRunScore(-1)).toBe('000000');
    expect(formatRunScore(1_000_000)).toBe('999999');
  });
});

describe('killScore', () => {
  it('puntua bosses y enemigos, pero no trampas', () => {
    expect(killScore('boss')).toBe(100);
    expect(killScore('enemy')).toBe(10);
    expect(killScore('trap')).toBe(0);
  });
});

describe('rotulos de piso', () => {
  it('muestra el piso con numerico romano y su frase', () => {
    expect(floorTitle(1)).toBe('ENTRADA I');
    expect(floorTitle(2)).toBe('SOTOBOSQUE II');
    expect(floorTitle(3)).toBe('RAÍCES III');
    expect(floorTitle(4)).toBe('HONGOS IV');
    expect(floorTitle(5)).toBe('ABISMO V');
    expect(floorTitle(6)).toBe('NÚCLEO VI');
    expect(floorFlavor(1)).toBe('BUENA SUERTE, ENTRENADOR');
    expect(floorFlavor(2)).toBe('NUNCA FALLES TU OBJETIVO');
    expect(floorFlavor(6)).toBe('TODO TERMINA AQUÍ');
  });

  it('acota pisos fuera de rango al primero o al último', () => {
    expect(floorTitle(0)).toBe('ENTRADA I');
    expect(floorTitle(7)).toBe('NÚCLEO VI');
    expect(floorFlavor(-3)).toBe('BUENA SUERTE, ENTRENADOR');
    expect(floorFlavor(99)).toBe('TODO TERMINA AQUÍ');
  });
});
