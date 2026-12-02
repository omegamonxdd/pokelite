import { SETTINGS_KEY } from '@back/config/constants';
import { defaultStorage, type StorageLike } from '@back/services/SaveService';

export interface GameSettings {
  activeCam: boolean;
  foundHud: boolean;
  audio: boolean;
  /** Iconos de objetos pasivos en la parte superior del HUD. */
  extraHud: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  activeCam: false,
  foundHud: false,
  audio: true,
  extraHud: true,
};

function isLegacySettings(value: unknown): boolean {
  return typeof value === 'object' && value !== null;
}

/**
 * Memoria compartida de los ajustes ya leídos. `write()` la invalida, así que
 * un toggle en Opciones se ve en la partida al volver de pausa (o antes, si la
 * escena vuelve a leer). `read()` sigue yendo al almacenamiento cada vez.
 */
let cachedSettings: GameSettings | null = null;

/** Fuerza una nueva lectura; se usa al volver a la partida desde la pausa. */
export function invalidateSettingsCache(): void {
  cachedSettings = null;
}

/** Ajustes globales de la run, guardados de forma defensiva como el resto de servicios. */
export class SettingsService {
  constructor(
    private readonly storage: StorageLike | undefined = defaultStorage(),
    private readonly key: string = SETTINGS_KEY,
  ) {}

  /** Lectura con caché en memoria: solo accede al almacenamiento la primera vez. */
  readCached(): GameSettings {
    if (cachedSettings === null) {
      cachedSettings = this.read();
    }
    return cachedSettings;
  }

  read(): GameSettings {
    try {
      const raw = this.storage?.getItem(this.key);
      if (!raw) {
        return { ...DEFAULT_SETTINGS };
      }
      const parsed: unknown = JSON.parse(raw);
      if (!isLegacySettings(parsed)) {
        return { ...DEFAULT_SETTINGS };
      }
      const stored = parsed as Partial<GameSettings>;
      // Los guardados de fases anteriores solo tenían activeCam: el resto toma su valor base.
      return {
        activeCam:
          typeof stored.activeCam === 'boolean' ? stored.activeCam : DEFAULT_SETTINGS.activeCam,
        foundHud:
          typeof stored.foundHud === 'boolean' ? stored.foundHud : DEFAULT_SETTINGS.foundHud,
        audio: typeof stored.audio === 'boolean' ? stored.audio : DEFAULT_SETTINGS.audio,
        extraHud:
          typeof stored.extraHud === 'boolean' ? stored.extraHud : DEFAULT_SETTINGS.extraHud,
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  write(settings: GameSettings): boolean {
    invalidateSettingsCache();
    try {
      this.storage?.setItem(this.key, JSON.stringify(settings));
      return this.storage !== undefined;
    } catch {
      return false;
    }
  }

  setActiveCam(enabled: boolean): GameSettings {
    const settings = { ...this.read(), activeCam: enabled };
    this.write(settings);
    return settings;
  }

  toggleActiveCam(): GameSettings {
    return this.setActiveCam(!this.read().activeCam);
  }

  setFoundHud(enabled: boolean): GameSettings {
    const settings = { ...this.read(), foundHud: enabled };
    this.write(settings);
    return settings;
  }

  toggleFoundHud(): GameSettings {
    return this.setFoundHud(!this.read().foundHud);
  }

  setExtraHud(enabled: boolean): GameSettings {
    const settings = { ...this.read(), extraHud: enabled };
    this.write(settings);
    return settings;
  }

  toggleExtraHud(): GameSettings {
    return this.setExtraHud(!this.read().extraHud);
  }

  setAudio(enabled: boolean): GameSettings {
    const settings = { ...this.read(), audio: enabled };
    this.write(settings);
    return settings;
  }

  toggleAudio(): GameSettings {
    return this.setAudio(!this.read().audio);
  }
}
