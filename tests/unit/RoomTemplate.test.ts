import { describe, expect, it } from 'vitest';
import { expandTemplate } from '@back/core/rooms/RoomView';
import { validateRoomLibrary, validateRoomTemplate } from '@back/core/rooms/validateRoomTemplate';
import type { RoomTemplate } from '@back/core/rooms/types';
import bombRewardEntrada from '@content/rooms/bomb-reward-pradera-01.json';
import bombRewardSotobosque from '@content/rooms/bomb-reward-sotobosque-01.json';
import boss from '@content/rooms/boss-01.json';
import bossSotobosque from '@content/rooms/boss-sotobosque-01.json';
import large from '@content/rooms/large-2x2-01.json';
import normal from '@content/rooms/normal-01.json';
import normalTrapEntrada from '@content/rooms/normal-trap-pradera-01.json';
import normalTrapSotobosque from '@content/rooms/normal-trap-sotobosque-01.json';
import startEntrada from '@content/rooms/start-pradera-01.json';
import startSotobosque from '@content/rooms/start-sotobosque-01.json';
import trap from '@content/rooms/trap-01.json';

const normalTemplate = normal as unknown as RoomTemplate;
const bossTemplate = boss as unknown as RoomTemplate;
const bossSotobosqueTemplate = bossSotobosque as unknown as RoomTemplate;
const trapTemplate = trap as unknown as RoomTemplate;
const largeTemplate = large as unknown as RoomTemplate;
const startEntradaTemplate = startEntrada as unknown as RoomTemplate;
const startSotobosqueTemplate = startSotobosque as unknown as RoomTemplate;
const bombRewardEntradaTemplate = bombRewardEntrada as unknown as RoomTemplate;
const bombRewardSotobosqueTemplate = bombRewardSotobosque as unknown as RoomTemplate;
const normalTrapEntradaTemplate = normalTrapEntrada as unknown as RoomTemplate;
const normalTrapSotobosqueTemplate = normalTrapSotobosque as unknown as RoomTemplate;
const templates = [
  normalTemplate,
  bossTemplate,
  bossSotobosqueTemplate,
  trapTemplate,
  largeTemplate,
  startEntradaTemplate,
  startSotobosqueTemplate,
  bombRewardEntradaTemplate,
  bombRewardSotobosqueTemplate,
  normalTrapEntradaTemplate,
  normalTrapSotobosqueTemplate,
];

function clone(template: RoomTemplate): RoomTemplate {
  return JSON.parse(JSON.stringify(template)) as RoomTemplate;
}

describe('RoomTemplate', () => {
  it('las plantillas de ejemplo cumplen el contrato', () => {
    expect(validateRoomLibrary(templates)).toEqual({ ok: true, errors: [] });
    expect(trap.lockDoors).toBe(false);
    expect(bossSotobosque.floor).toBe(2);
    expect(bossSotobosque.biome).toBe('cueva-pradera-sotobosque');
    expect(large.activeCharges).toBe(2);
    expect(large.doors.up.map((slot) => slot.index)).toEqual([7, 21]);
    expect(expandTemplate(largeTemplate, '2x2').doors.up).toHaveLength(2);
    for (const start of [startEntradaTemplate, startSotobosqueTemplate]) {
      expect(start.type).toBe('start');
      expect(start.entities.map((entity) => entity.type)).toEqual(['playerSpawn']);
      expect(start.lockDoors).toBe(false);
      expect(start.activeCharges).toBe(0);
    }
    for (const room of [trapTemplate, normalTrapEntradaTemplate, normalTrapSotobosqueTemplate]) {
      expect(room.entities.some((entity) => entity.type === 'trap')).toBe(true);
      expect(room.lockDoors).toBe(false);
    }
    for (const room of [bombRewardEntradaTemplate, bombRewardSotobosqueTemplate]) {
      expect(room.type).toBe('treasure');
      expect(room.entities.filter((entity) => entity.type === 'bombReward')).toHaveLength(2);
      expect(room.lockDoors).toBe(false);
    }
  });

  it('una roca delante cierra la puerta, pero forzarla se marca como error', () => {
    const blocked = clone(normalTemplate);
    blocked.entities.push({
      id: 'rock-door',
      kind: 'fixed',
      type: 'rock',
      variant: 'boulder',
      x: 7,
      y: 1,
    });
    expect(validateRoomTemplate(blocked).ok).toBe(true);
    expect(validateRoomTemplate(blocked).errors).toEqual([]);

    const exempt = clone(blocked);
    exempt.entities.find((entity) => entity.id === 'rock-door')!.noBlockDoors = true;
    expect(validateRoomTemplate(exempt).ok).toBe(true);

    const forced = clone(blocked);
    forced.doors.up[0]!.forceOpen = true;
    const errors = validateRoomTemplate(forced).errors;
    expect(errors.some((error) => error.code === 'forced-door-blocked')).toBe(true);
  });

  it('detecta IDs de sala repetidos', () => {
    const result = validateRoomLibrary([normalTemplate, clone(normalTemplate)]);
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.code === 'duplicate-room-id')).toBe(true);
  });

  it('rechaza puertas fuera del borde o sobre suelo', () => {
    const outside = clone(normalTemplate);
    outside.doors.up[0]!.index = 99;
    expect(validateRoomTemplate(outside).errors.some((e) => e.code === 'invalid-door-slot')).toBe(true);

    const onFloor = clone(normalTemplate);
    onFloor.grid[0] = '.'.repeat(onFloor.size.width);
    expect(validateRoomTemplate(onFloor).errors.some((e) => e.code === 'door-not-on-wall')).toBe(true);
  });

  it('Flood Fill detecta puertas inalcanzables tras una barrera de rocas', () => {
    const blocked = clone(normalTemplate);
    for (let x = 1; x < blocked.size.width - 1; x += 1) {
      blocked.entities.push({
        id: `wall-rock-${x}`,
        kind: 'fixed',
        type: 'rock',
        variant: 'boulder',
        x,
        y: 2,
      });
    }
    const errors = validateRoomTemplate(blocked).errors;
    expect(errors.some((error) => error.code === 'doors-not-connected')).toBe(true);
  });

  it('rechaza entidades fuera del grid o sobre muro', () => {
    const outside = clone(normalTemplate);
    outside.entities[0]!.x = 99;
    expect(validateRoomTemplate(outside).errors.some((e) => e.code === 'entity-out-of-bounds')).toBe(true);

    const onWall = clone(normalTemplate);
    onWall.entities[0]!.x = 0;
    onWall.entities[0]!.y = 0;
    expect(validateRoomTemplate(onWall).errors.some((e) => e.code === 'entity-not-on-floor')).toBe(true);
  });

  it('valida los marcadores aleatorios y sus pesos', () => {
    const empty = clone(normalTemplate);
    const marker = empty.entities.find((entity) => entity.kind === 'random');
    expect(marker?.kind).toBe('random');
    if (marker?.kind !== 'random') {
      throw new Error('Falta el marcador aleatorio');
    }
    marker.options = [];
    expect(validateRoomTemplate(empty).errors.some((e) => e.code === 'invalid-entity')).toBe(true);

    const zeroWeight = clone(normalTemplate);
    const other = zeroWeight.entities.find((entity) => entity.kind === 'random');
    if (other?.kind !== 'random') {
      throw new Error('Falta el marcador aleatorio');
    }
    other.options[0]!.weight = 0;
    expect(validateRoomTemplate(zeroWeight).errors.some((e) => e.code === 'invalid-entity')).toBe(true);
  });

  it('exige un piso dentro de los seis de la run y un bioma conocido', () => {
    const outOfRange = clone(normalTemplate);
    (outOfRange as { floor: number }).floor = 7;
    expect(validateRoomTemplate(outOfRange).errors.some((e) => e.code === 'invalid-biome-floor')).toBe(
      true,
    );

    const unknownBiome = clone(normalTemplate);
    (unknownBiome as { biome: string }).biome = 'cueva-inexistente';
    expect(
      validateRoomTemplate(unknownBiome).errors.some((e) => e.code === 'invalid-biome-floor'),
    ).toBe(true);

    // Cualquier piso 1-6 es válido con los biomas existentes.
    for (let floor = 1; floor <= 6; floor += 1) {
      const valid = clone(normalTemplate);
      (valid as { floor: number }).floor = floor;
      expect(
        validateRoomTemplate(valid).errors.some((e) => e.code === 'invalid-biome-floor'),
        String(floor),
      ).toBe(false);
    }
  });

  it('rechaza un grid con filas que no coinciden con el tamaño', () => {
    const broken = clone(normalTemplate);
    broken.grid.pop();
    expect(validateRoomTemplate(broken).errors.some((e) => e.code === 'invalid-grid')).toBe(true);
  });
});
