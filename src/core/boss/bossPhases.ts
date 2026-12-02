import enemyData from '../../../content/enemies/enemies.json';
import type { Combatant } from '../combat/RoomCombat';

export type BossPhaseId = 'solo' | 'school';

type BossRef = Pick<Combatant, 'variant' | 'hp' | 'maxHp' | 'speed'>;

interface PhaseRule {
  id: string;
  belowHpRatio: number;
  speedMultiplier?: number;
}

const PHASE_RULES = new Map<string, readonly PhaseRule[]>(
  (enemyData as Array<{ id: string; phases?: PhaseRule[] }>)
    .filter((enemy) => enemy.phases && enemy.phases.length > 0)
    .map((enemy) => [enemy.id, enemy.phases!]),
);

function schoolRule(boss: BossRef): PhaseRule | undefined {
  return PHASE_RULES.get(boss.variant)?.find((phase) => phase.id === 'school');
}

/** Fase derivada del HP actual; sin estado persistido. */
export function phaseForBoss(boss: BossRef): BossPhaseId {
  const rule = schoolRule(boss);
  if (!rule) {
    return 'solo';
  }
  const ratio = boss.maxHp > 0 ? boss.hp / boss.maxHp : 1;
  return ratio < rule.belowHpRatio ? 'school' : 'solo';
}

/** Velocidad efectiva: solo los jefes en cardumen aplican el multiplicador. */
export function effectiveBossSpeed(boss: BossRef): number {
  if (phaseForBoss(boss) !== 'school') {
    return boss.speed;
  }
  return boss.speed * (schoolRule(boss)?.speedMultiplier ?? 1.1);
}
