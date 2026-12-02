import { RoomLibrary } from '@back/core/rooms/RoomLibrary';
import type { RoomTemplate } from '@back/core/rooms/types';

/** Plantillas JSON incluidas en el repositorio, resueltas en tiempo de build. */
const modules = import.meta.glob('../../../../content/rooms/*.json', {
  eager: true,
  import: 'default',
});

export const BUNDLED_ROOM_TEMPLATES: readonly RoomTemplate[] = Object.values(modules).map(
  (module) => module as RoomTemplate,
);

export function loadBundledRoomLibrary(): RoomLibrary {
  return new RoomLibrary(BUNDLED_ROOM_TEMPLATES);
}
