import type { RunState } from '@back/core/combat/RoomCombat';
import { healHealth, MAX_TOTAL_HEALTH, normalizeHealth } from '@back/core/health/PlayerHealth';
import { finiteStat } from '@back/core/stats/baseStats';
import { describeItem, getItem, type ItemDefinition, type ItemEffect } from '@back/core/items/itemCatalog';

export interface ItemApplyResult {
  ok: boolean;
  message: string;
}

function addStat(current: number, amount: number): number {
  return Math.round((finiteStat(current, 0) + amount) * 100) / 100;
}

function applyEffect(run: RunState, item: ItemDefinition, effect: ItemEffect): string {
  switch (effect.type) {
    case 'healthContainer': {
      const gained = Math.min(
        MAX_TOTAL_HEALTH - run.health.maxRed,
        Math.max(0, Math.round(effect.amount)),
      );
      run.health.maxRed += gained;
      normalizeHealth(run.health);
      // +1 contenedor son 2 medias; se cura hasta 2 corazones (4 medias).
      healHealth(run.health, 'red', Math.round(effect.amount) * 2);
      return `${item.name} - +${gained / 2} CONTENEDOR(ES)`;
    }
    case 'damage':
      run.stats.damage = addStat(run.stats.damage, effect.amount);
      return `${item.name} - ${effect.amount >= 0 ? '+' : ''}${effect.amount} DANO`;
    case 'speed':
      run.stats.speed = addStat(run.stats.speed, effect.amount);
      return `${item.name} - ${effect.amount >= 0 ? '+' : ''}${effect.amount} VEL`;
    case 'tears':
      run.stats.tears = addStat(run.stats.tears, effect.amount);
      return `${item.name} - ${effect.amount >= 0 ? '+' : ''}${effect.amount} CADENCIA`;
  }
}

function applyDefinition(run: RunState, item: ItemDefinition): ItemApplyResult {
  const effects = item.effects ?? [item.effect];
  const messages = effects.map((effect) => applyEffect(run, item, effect));
  // Un solo efecto mantiene el mensaje histórico; varios lo componen en orden.
  return { ok: true, message: effects.length === 1 ? describeItem(item) : messages.join(' · ') };
}

/**
 * Aplica un objeto pasivo sobre la run. No registra inventario ni pedestal: eso
 * lo hace la capa de juego para que esta función siga siendo pura y reutilizable.
 */
export function applyItem(run: RunState, itemId: string): ItemApplyResult {
  const item = getItem(itemId);
  if (!item) {
    return { ok: false, message: `OBJETO DESCONOCIDO: ${itemId}` };
  }
  return applyDefinition(run, item);
}
