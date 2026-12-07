import { describe, expect, it } from 'vitest';
import {
  addBrokenHeart,
  canHealHealth,
  createHealth,
  damageHealth,
  formatHealth,
  healHealth,
  heartContainers,
  normalizeHealth,
  totalHealth,
  MAX_TOTAL_HEALTH,
} from '@back/core/health/PlayerHealth';

describe('PlayerHealth (Repentance)', () => {
  it('empieza con 3 contenedores rojos = 6 medias vidas', () => {
    const health = createHealth();
    expect(health.red).toBe(6);
    expect(health.maxRed).toBe(6);
    expect(heartContainers(health)).toBe(3);
    expect(totalHealth(health)).toBe(6);
    expect(formatHealth(health)).toBe('♥♥♥/♥♥♥ · A N E');
  });

  it('gasta negra antes que alma y roja, y avisa del Necronomicon', () => {
    const health = createHealth();
    healHealth(health, 'soul', 2);
    healHealth(health, 'black', 2);

    const result = damageHealth(health, 2);
    expect(result.consumed).toEqual([{ kind: 'black', amount: 2 }]);
    expect(result.blackBurst).toBe(true);
    expect(result.damage).toBe(2);
    expect(health.black).toBe(0);
    expect(health.soul).toBe(2);
    expect(health.red).toBe(6);

    const second = damageHealth(health, 3);
    expect(second.consumed).toEqual([
      { kind: 'soul', amount: 2 },
      { kind: 'red', amount: 1 },
    ]);
    expect(second.blackBurst).toBe(false);
    expect(health.red).toBe(5);
  });

  it('la eterna se gasta solo cuando es prácticamente la última vida', () => {
    const health = createHealth();
    healHealth(health, 'eternal', 1);

    damageHealth(health, 2);
    expect(health.red).toBe(4);
    expect(health.eternal).toBe(1);

    health.red = 0;
    const last = damageHealth(health, 1);
    expect(last.consumed).toEqual([{ kind: 'eternal', amount: 1 }]);
    expect(last.dead).toBe(true);
  });

  it('la eterna puede drenarse como vida normal con eternalVulnerable', () => {
    const health = createHealth();
    healHealth(health, 'eternal', 1);
    health.red = 2;
    const result = damageHealth(health, 3, { eternalVulnerable: true });
    expect(result.consumed).toEqual([
      { kind: 'red', amount: 2 },
      { kind: 'eternal', amount: 1 },
    ]);
  });

  it('un corazón roto reduce un contenedor de forma permanente', () => {
    const health = createHealth();
    addBrokenHeart(health);
    expect(health.broken).toBe(1);
    expect(health.maxRed).toBe(4);
    expect(health.red).toBe(4);

    addBrokenHeart(health);
    addBrokenHeart(health);
    expect(health.maxRed).toBe(2);
    healHealth(health, 'red', 6);
    expect(health.red).toBe(2);
  });

  it('alma y negra caben fuera de los contenedores hasta 12 espacios', () => {
    const health = createHealth();
    expect(healHealth(health, 'soul', 30)).toBe(18);
    expect(healHealth(health, 'black', 30)).toBe(0);
    expect(totalHealth(health)).toBe(MAX_TOTAL_HEALTH);

    normalizeHealth(health);
    expect(health.soul).toBe(18);
  });

  it('nunca baja de cero ni cura por encima de la capacidad', () => {
    const health = createHealth();
    expect(damageHealth(health, -3).damage).toBe(0);
    expect(damageHealth(health, 0).damage).toBe(0);
    expect(healHealth(health, 'red', 0)).toBe(0);
    expect(healHealth(health, 'red', 50)).toBe(0);
    expect(health.red).toBe(6);

    const killed = damageHealth(health, 99);
    expect(killed.dead).toBe(true);
    expect(totalHealth(health)).toBe(0);
    expect(damageHealth(health, 1).damage).toBe(0);
  });

  it('solo se puede curar rojo con un contenedor libre', () => {
    const health = createHealth();
    expect(canHealHealth(health, 'red')).toBe(false);

    health.red = 3;
    expect(canHealHealth(health, 'red')).toBe(true);
    healHealth(health, 'red', 3);
    expect(health.red).toBe(6);
    expect(canHealHealth(health, 'red')).toBe(false);
  });

  it('con los doce corazones ocupados no se puede curar ningún corazón', () => {
    const health = createHealth();
    healHealth(health, 'soul', 18);
    expect(totalHealth(health)).toBe(MAX_TOTAL_HEALTH);
    expect(canHealHealth(health, 'red')).toBe(false);
    expect(canHealHealth(health, 'soul')).toBe(false);

    damageHealth(health, 1);
    expect(canHealHealth(health, 'soul')).toBe(true);
  });

  it('la capacidad nunca supera los doce corazones', () => {
    const health = createHealth(20);
    expect(health.maxRed).toBe(MAX_TOTAL_HEALTH);
    expect(heartContainers(health)).toBe(12);

    health.maxRed = 99;
    normalizeHealth(health);
    expect(health.maxRed).toBe(MAX_TOTAL_HEALTH);
  });
});
