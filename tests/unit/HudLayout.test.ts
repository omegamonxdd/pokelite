import { describe, expect, it } from 'vitest';
import { addBrokenHeart, createHealth, type HealthState } from '@back/core/health/PlayerHealth';
import {
  bossBarFillWidth,
  HUD_LAYOUT,
  hudHeartIcons,
  hudHeartPosition,
} from '@front/ui/hudLayout';

describe('HudLayout', () => {
  it('coloca los corazones en dos filas de seis, como Repentance', () => {
    expect(hudHeartPosition(0)).toEqual({ x: 46, y: 8 });
    expect(hudHeartPosition(5)).toEqual({ x: 111, y: 8 });
    expect(hudHeartPosition(6)).toEqual({ x: 46, y: 20 });
    expect(hudHeartPosition(11)).toEqual({ x: 111, y: 20 });
    expect(HUD_LAYOUT.hearts.perRow).toBe(6);
  });

  it('dibuja los contenedores rojos de izquierda a derecha', () => {
    const health = createHealth();
    expect(hudHeartIcons(health)).toEqual(['red', 'red', 'red']);

    health.red = 5;
    expect(hudHeartIcons(health)).toEqual(['red', 'red', 'half']);
    health.red = 3;
    expect(hudHeartIcons(health)).toEqual(['red', 'half', 'empty']);
  });

  it('sitúa eterna, alma, negra y rotos después de los rojos', () => {
    const health: HealthState = {
      red: 6,
      soul: 2,
      black: 1,
      eternal: 1,
      broken: 0,
      maxRed: 6,
    };
    expect(hudHeartIcons(health)).toEqual([
      'red',
      'red',
      'red',
      'eternalHalf',
      'soul',
      'blackHalf',
    ]);

    addBrokenHeart(health);
    addBrokenHeart(health);
    expect(hudHeartIcons(health).slice(-2)).toEqual(['broken', 'broken']);
  });

  it('muestra medio corazón de alma, negra y eterna', () => {
    const health: HealthState = {
      red: 1,
      soul: 3,
      black: 1,
      eternal: 1,
      broken: 0,
      maxRed: 6,
    };
    expect(hudHeartIcons(health)).toEqual([
      'half',
      'empty',
      'empty',
      'eternalHalf',
      'soul',
      'soulHalf',
      'blackHalf',
    ]);
  });

  it('nunca muestra más de los doce espacios del HUD', () => {
    const health: HealthState = {
      red: 24,
      soul: 24,
      black: 24,
      eternal: 0,
      broken: 4,
      maxRed: 24,
    };
    expect(hudHeartIcons(health)).toHaveLength(12);
  });

  it('limita el relleno de la barra de jefe al ancho disponible', () => {
    expect(bossBarFillWidth(6, 12, 218)).toBe(109);
    expect(bossBarFillWidth(20, 12, 218)).toBe(218);
    expect(bossBarFillWidth(-2, 12, 218)).toBe(0);
    expect(bossBarFillWidth(1, 0, 218)).toBe(0);
  });
});
