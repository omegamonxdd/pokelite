/**
 * Vida estilo Repentance en medias vidas (1 = media vida, 2 = una vida).
 * Tres contenedores rojos = 6 medias vidas. Hasta 12 espacios en total,
 * con alma/negra ocupando los huecos que dejan los contenedores rojos.
 */
export type HeartKind = 'red' | 'soul' | 'black' | 'eternal' | 'broken';

export interface HealthState {
  /** Medias vidas rojas dentro de los contenedores. */
  red: number;
  /** Medias vidas de alma/negra: no tienen contenedor y se gastan primero. */
  soul: number;
  black: number;
  /** Media vida eterna: se gasta solo cuando no queda otra vida. */
  eternal: number;
  /** Corazones rotos: reducen un contenedor cada uno, de forma permanente. */
  broken: number;
  /** Capacidad roja en medias vidas, ya descontados los corazones rotos. */
  maxRed: number;
}

export interface ConsumedHearts {
  kind: HeartKind;
  amount: number;
}

export interface HealthDamageResult {
  /** Medias vidas realmente perdidas. */
  damage: number;
  consumed: ConsumedHearts[];
  /** True si se agotó una media vida negra (Necronomicon). */
  blackBurst: boolean;
  dead: boolean;
}

export interface HealthDamageOptions {
  /** Permite drenar la eterna como una vida normal (daño directo, no contacto). */
  eternalVulnerable?: boolean;
}

export const STARTING_HEART_CONTAINERS = 3;
export const HALF_HEARTS_PER_CONTAINER = 2;
export const MAX_HEART_SLOTS = 12;
export const MAX_TOTAL_HEALTH = MAX_HEART_SLOTS * HALF_HEARTS_PER_CONTAINER;
const MIN_HEART_CONTAINERS = 1;

function halves(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

export function createHealth(containers = STARTING_HEART_CONTAINERS): HealthState {
  const maxRed = Math.max(MIN_HEART_CONTAINERS, containers) * HALF_HEARTS_PER_CONTAINER;
  return normalizeHealth({ red: maxRed, soul: 0, black: 0, eternal: 0, broken: 0, maxRed });
}

/** Espacio para alma/negra/eterna fuera de los contenedores rojos. */
export function extraCapacity(health: HealthState): number {
  return Math.max(0, MAX_TOTAL_HEALTH - health.maxRed);
}

/** True cuando los doce espacios de vida están ocupados. */
export function isHealthFull(health: HealthState): boolean {
  return totalHealth(health) >= MAX_TOTAL_HEALTH;
}

/**
 * Indica si un pickup de corazón puede curar algo. Sin espacio no se recoge:
 * el objeto permanece en el suelo. El rojo exige un contenedor libre; alma y
 * negra exigen hueco fuera de los contenedores y que no estén los doce llenos.
 */
export function canHealHealth(health: HealthState, kind: HeartKind): boolean {
  if (isHealthFull(health)) {
    return false;
  }
  switch (kind) {
    case 'red':
      return health.red < health.maxRed;
    case 'eternal':
      return health.eternal < health.maxRed;
    case 'soul':
      return health.soul < extraCapacity(health);
    case 'black':
      return health.black < extraCapacity(health) - health.soul;
    case 'broken':
      return true;
  }
}

/** Mantiene todas las reservas dentro de su capacidad y sin negativos. */
export function normalizeHealth(health: HealthState): HealthState {
  health.maxRed = Math.min(
    MAX_TOTAL_HEALTH,
    Math.max(MIN_HEART_CONTAINERS * HALF_HEARTS_PER_CONTAINER, halves(health.maxRed)),
  );
  health.broken = halves(health.broken);
  health.red = Math.min(halves(health.red), health.maxRed);
  health.eternal = Math.min(halves(health.eternal), health.maxRed);
  health.soul = Math.min(halves(health.soul), extraCapacity(health));
  health.black = Math.min(
    halves(health.black),
    Math.max(0, extraCapacity(health) - health.soul),
  );
  return health;
}

export function totalHealth(health: HealthState): number {
  return health.red + health.soul + health.black + health.eternal;
}

export function heartContainers(health: HealthState): number {
  return health.maxRed / HALF_HEARTS_PER_CONTAINER;
}

/** Cura medias vidas. Devuelve cuántas se recuperaron realmente. */
export function healHealth(health: HealthState, kind: HeartKind, amount: number): number {
  if (kind === 'broken') {
    addBrokenHeart(health);
    return 0;
  }
  const wanted = halves(amount);
  if (wanted === 0) {
    return 0;
  }
  const before = health[kind];
  if (kind === 'red') {
    health.red = Math.min(health.maxRed, health.red + wanted);
  } else if (kind === 'eternal') {
    health.eternal = Math.min(health.maxRed, health.eternal + wanted);
  } else if (kind === 'soul') {
    health.soul = Math.min(extraCapacity(health), health.soul + wanted);
  } else {
    health.black = Math.min(extraCapacity(health) - health.soul, health.black + wanted);
  }
  normalizeHealth(health);
  return health[kind] - before;
}

/** Un corazón roto reduce la capacidad máxima para siempre (mínimo 1 contenedor). */
export function addBrokenHeart(health: HealthState): void {
  health.broken += 1;
  health.maxRed = Math.max(
    MIN_HEART_CONTAINERS * HALF_HEARTS_PER_CONTAINER,
    health.maxRed - HALF_HEARTS_PER_CONTAINER,
  );
  normalizeHealth(health);
}

/**
 * Daño de contacto en medias vidas. Orden Repentance: negra → alma → roja;
 * la eterna se consume solo si es prácticamente lo único que queda.
 */
export function damageHealth(
  health: HealthState,
  amount: number,
  options: HealthDamageOptions = {},
): HealthDamageResult {
  const empty: HealthDamageResult = { damage: 0, consumed: [], blackBurst: false, dead: false };
  let remaining = halves(amount);
  if (remaining === 0) {
    return empty;
  }

  const consumed: ConsumedHearts[] = [];
  let blackBurst = false;
  const others = health.red + health.soul + health.black;
  const eternalFirst = health.eternal > 0 && others <= 1;
  const order: HeartKind[] = eternalFirst
    ? ['eternal', 'black', 'soul', 'red']
    : ['black', 'soul', 'red'];
  if (options.eternalVulnerable && !eternalFirst) {
    order.push('eternal');
  }

  for (const kind of order) {
    if (remaining === 0) {
      break;
    }
    const taken = Math.min(health[kind], remaining);
    if (taken === 0) {
      continue;
    }
    health[kind] -= taken;
    remaining -= taken;
    consumed.push({ kind, amount: taken });
    if (kind === 'black') {
      blackBurst = true;
    }
  }

  normalizeHealth(health);
  const damage = consumed.reduce((sum, entry) => sum + entry.amount, 0);
  return { damage, consumed, blackBurst, dead: totalHealth(health) === 0 };
}

/** Representación compacta para el HUD: ♥ = vida, ½ = media vida. */
export function formatHealth(health: HealthState): string {
  const bar = (value: number): string =>
    '♥'.repeat(Math.floor(value / HALF_HEARTS_PER_CONTAINER)) +
    (value % HALF_HEARTS_PER_CONTAINER === 1 ? '½' : '');
  const extra = `A${bar(health.soul)} N${bar(health.black)} E${bar(health.eternal)}`;
  return `${bar(health.red)}/${bar(health.maxRed)} · ${extra}${health.broken > 0 ? ` R${health.broken}` : ''}`;
}
