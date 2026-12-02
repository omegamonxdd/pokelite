import characterData from '@content/characters/characters.json';
import { safeSpriteName } from '@back/core/sprites/spriteNames';
import { BASE_STATS, sanitizeStats, type PlayerStats } from '@back/core/stats/baseStats';

export interface CharacterData {
  id: string;
  name: string;
  stats: PlayerStats;
  /** Id/nombre del Pokémon usado como sprite (PokeAPI, legado). */
  sprite?: string | number;
  /** Carpeta PMD Collab del personaje; nombre seguro y opcional. */
  spriteFolder?: string;
  /** Contenedores rojos iniciales. */
  hearts?: number;
  bombs?: number;
  coins?: number;
  keys?: number;
  cards?: number;
  /** Objetos pasivos que ya lleva equipados al empezar. */
  startingItems?: string[];
}

/** Igual que enemigos: JSON validado al cargar y fallback seguro si falta o está corrupto. */
const FALLBACK: CharacterData = {
  id: 'pichu',
  name: 'PICHU',
  stats: BASE_STATS,
};

const CHARACTERS: Map<string, CharacterData> = new Map();
for (const entry of characterData as CharacterData[]) {
  if (!entry || typeof entry.id !== 'string' || entry.id.length === 0) {
    continue;
  }
  const spriteFolder = safeSpriteName(entry.spriteFolder);
  CHARACTERS.set(entry.id, {
    id: entry.id,
    name: typeof entry.name === 'string' && entry.name.length > 0 ? entry.name : FALLBACK.name,
    stats: sanitizeStats(entry.stats),
    ...(typeof entry.sprite === 'string' || typeof entry.sprite === 'number'
      ? { sprite: entry.sprite }
      : {}),
    ...(spriteFolder ? { spriteFolder } : {}),
    ...(typeof entry.hearts === 'number' ? { hearts: entry.hearts } : {}),
    ...(typeof entry.bombs === 'number' ? { bombs: entry.bombs } : {}),
    ...(typeof entry.coins === 'number' ? { coins: entry.coins } : {}),
    ...(typeof entry.keys === 'number' ? { keys: entry.keys } : {}),
    ...(typeof entry.cards === 'number' ? { cards: entry.cards } : {}),
    ...(Array.isArray(entry.startingItems)
      ? { startingItems: entry.startingItems.filter((id): id is string => typeof id === 'string') }
      : {}),
  });
}

/** Todos los personajes, en el orden del JSON (para el selector). */
export function getAllCharacters(): CharacterData[] {
  return [...CHARACTERS.values()].map((character) => ({
    ...character,
    stats: { ...character.stats },
  }));
}

export function getCharacter(id: string): CharacterData {
  const found = CHARACTERS.get(id);
  return found ?? { ...FALLBACK, id: id || FALLBACK.id, stats: { ...FALLBACK.stats } };
}

/** Stats base del personaje; nunca devuelve la referencia interna del catálogo. */
export function getCharacterStats(id: string): PlayerStats {
  return { ...getCharacter(id).stats };
}
