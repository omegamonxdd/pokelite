import { seedCanonicalDoors } from '@back/core/rooms/doorSlots';
import type { RoomTemplate } from '@back/core/rooms/types';
import { validateRoomTemplate } from '@back/core/rooms/validateRoomTemplate';

/** Importa JSON y rechaza plantillas que no cumplan el contrato. */
export function importTemplate(text: string): RoomTemplate {
  const parsed = JSON.parse(text) as RoomTemplate;
  const result = validateRoomTemplate(parsed);
  if (!result.ok) {
    const detail = result.errors.map((error) => `${error.code}: ${error.message}`).join('; ');
    throw new Error(`Plantilla inválida: ${detail}`);
  }
  return seedCanonicalDoors(parsed);
}
