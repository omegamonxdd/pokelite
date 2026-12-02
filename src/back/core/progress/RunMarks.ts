/** Jefes finales previstos: al derrotarlos entregarán una marca y desbloqueos. */
export interface FinalBossMark {
  id: string;
  boss: string;
  label: string;
}

export const FINAL_BOSS_MARKS: readonly FinalBossMark[] = [
  { id: 'mark.pradera', boss: 'pradera-guardian', label: 'Guardiana de la Pradera' },
  { id: 'mark.sotobosque', boss: 'sotobosque-guardian', label: 'Guardiana del Sotobosque' },
  { id: 'mark.pokeisaac', boss: 'pokeisaac-final', label: 'Poke Isaac' },
];

/** Busca la marca asociada a un jefe, todavía no presente en el contenido actual. */
export function markForBoss(bossId: string): FinalBossMark | null {
  return FINAL_BOSS_MARKS.find((mark) => mark.boss === bossId) ?? null;
}

/** Cuenta solo marcas conocidas, ignorando datos corruptos o repetidos. */
export function countMarks(unlocked: readonly string[]): number {
  const known = new Set(FINAL_BOSS_MARKS.map((mark) => mark.id));
  return new Set(unlocked.filter((id) => known.has(id))).size;
}

export function formatMarks(unlocked: readonly string[]): string {
  return `MARCAS ${countMarks(unlocked)}/${FINAL_BOSS_MARKS.length}`;
}

/** Texto del menú de pausa: marcas obtenidas y jefes pendientes. */
export function formatMarksDetail(unlocked: readonly string[]): string {
  const pending = FINAL_BOSS_MARKS.filter((mark) => !unlocked.includes(mark.id));
  const suffix = pending.length === 0 ? 'TODAS OBTENIDAS' : `${pending.length} PENDIENTE(S)`;
  return `${formatMarks(unlocked)} · ${suffix}`;
}
