import poolsData from '@content/bosses/pools.json';
import { SeededRng } from '@back/core/rng/SeededRng';

/** Entrada saneada de una pool de jefes. */
export interface BossPoolEntry {
  id: string;
  weight: number;
}

export type BossPool = readonly BossPoolEntry[];

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Descarta entradas inválidas, pesos no positivos e ids repetidos. */
export function sanitizeBossPools(value: unknown): Record<string, BossPool> {
  const raw = asRecord(value);
  if (!raw) {
    return {};
  }
  const pools: Record<string, BossPool> = {};
  for (const [key, entries] of Object.entries(raw)) {
    if (!Array.isArray(entries)) {
      continue;
    }
    const seen = new Set<string>();
    const pool: BossPoolEntry[] = [];
    for (const entry of entries) {
      const candidate = asRecord(entry);
      const id = typeof candidate?.id === 'string' ? candidate.id.trim() : '';
      const weight = candidate?.weight;
      if (
        !id ||
        seen.has(id) ||
        typeof weight !== 'number' ||
        !Number.isFinite(weight) ||
        weight <= 0
      ) {
        continue;
      }
      seen.add(id);
      pool.push({ id, weight });
    }
    if (pool.length > 0) {
      pools[key] = pool;
    }
  }
  return pools;
}

const BOSS_POOLS: Readonly<Record<string, BossPool>> = sanitizeBossPools(poolsData);

/** Clave de la pareja de pisos a la que pertenece `floor` (1-2, 3-4, ...). */
export function bossPairKey(floor: number): string {
  const first = Math.floor((floor - 1) / 2) * 2 + 1;
  return `${first}-${first + 1}`;
}

export function bossPoolForFloor(floor: number): BossPool {
  return BOSS_POOLS[bossPairKey(floor)] ?? [];
}

/**
 * Ids ya usados en pisos anteriores de la misma pareja. El jefe del piso actual
 * nunca se excluye: así regenerar un piso visitado devuelve el mismo jefe.
 */
export function bossExclusionsForFloor(
  usedBossIds: readonly string[],
  floor: number,
): readonly string[] {
  const pairStart = Math.floor((floor - 1) / 2) * 2 + 1;
  return usedBossIds
    .slice(pairStart - 1, floor - 1)
    .filter((id): id is string => typeof id === 'string' && id.length > 0);
}

/** Selección ponderada determinista; excluye los jefes ya vistos de la pareja. */
export function pickBoss(
  pool: BossPool,
  rng: SeededRng,
  excludedIds: readonly string[] = [],
): string {
  const excluded = new Set(excludedIds);
  const candidates = pool.filter((entry) => !excluded.has(entry.id));
  const first = candidates[0];
  if (!first) {
    throw new Error('No hay jefes disponibles en la pool');
  }
  const total = candidates.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = rng.next() * total;
  for (const entry of candidates) {
    roll -= entry.weight;
    if (roll < 0) {
      return entry.id;
    }
  }
  return candidates[candidates.length - 1]!.id;
}

export function pickBossForFloor(
  floor: number,
  rng: SeededRng,
  excludedIds: readonly string[] = [],
): string {
  return pickBoss(bossPoolForFloor(floor), rng, excludedIds);
}

/** Registra el jefe elegido en la posición que le corresponde a su piso. */
export function recordBossForFloor(
  usedBossIds: string[],
  floor: number,
  bossId: string,
): string[] {
  const index = floor - 1;
  if (!Number.isFinite(index) || index < 0) {
    return usedBossIds;
  }
  if (index < usedBossIds.length) {
    usedBossIds[index] = bossId;
  } else {
    // Mantiene el índice por piso aunque se salte pisos en desarrollo.
    while (usedBossIds.length < index) {
      usedBossIds.push('');
    }
    usedBossIds.push(bossId);
  }
  return usedBossIds;
}
