import { beforeEach, describe, expect, it } from 'vitest';
import {
  invalidateSettingsCache,
  SettingsService,
  DEFAULT_SETTINGS,
} from '../../src/game/services/SettingsService';
import type { StorageLike } from '../../src/game/services/SaveService';

function memoryStorage(): StorageLike {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

describe('SettingsService (Fases 8 y 10)', () => {
  beforeEach(() => invalidateSettingsCache());

  it('Active Cam y Found HUD empiezan desactivados; audio y Extra HUD activos', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      activeCam: false,
      foundHud: false,
      audio: true,
      extraHud: true,
    });
    expect(new SettingsService(undefined).read()).toEqual(DEFAULT_SETTINGS);
    expect(new SettingsService(memoryStorage()).read()).toEqual(DEFAULT_SETTINGS);
  });

  it('guarda y alterna cada ajuste', () => {
    const storage = memoryStorage();
    const service = new SettingsService(storage);

    expect(service.setActiveCam(true)).toEqual({
      activeCam: true,
      foundHud: false,
      audio: true,
      extraHud: true,
    });
    expect(service.read().activeCam).toBe(true);
    expect(service.toggleActiveCam().activeCam).toBe(false);

    expect(service.toggleFoundHud().foundHud).toBe(true);
    expect(service.read().foundHud).toBe(true);
    expect(service.toggleFoundHud().foundHud).toBe(false);

    expect(service.toggleAudio().audio).toBe(false);
    expect(service.read().audio).toBe(false);
    expect(service.toggleAudio().audio).toBe(true);

    expect(service.toggleExtraHud().extraHud).toBe(false);
    expect(service.toggleExtraHud().extraHud).toBe(true);

    expect(JSON.parse(storage.getItem('pokeisaac.settings') ?? '{}')).toEqual(DEFAULT_SETTINGS);
  });

  it('migra guardados antiguos que solo tenían activeCam', () => {
    const storage = memoryStorage();
    storage.setItem('pokeisaac.settings', '{"activeCam":true}');
    expect(new SettingsService(storage).read()).toEqual({
      activeCam: true,
      foundHud: false,
      audio: true,
      extraHud: true,
    });
  });

  it('ignora JSON corrupto, valores que no son booleanos y arrays', () => {
    const storage = memoryStorage();
    storage.setItem('pokeisaac.settings', '{ roto');
    expect(new SettingsService(storage).read()).toEqual(DEFAULT_SETTINGS);

    storage.setItem('pokeisaac.settings', '{"activeCam":"si","foundHud":1}');
    expect(new SettingsService(storage).read()).toEqual(DEFAULT_SETTINGS);

    storage.setItem('pokeisaac.settings', '[]');
    expect(new SettingsService(storage).read()).toEqual(DEFAULT_SETTINGS);
  });

  it('devuelve false al escribir sin almacenamiento', () => {
    expect(new SettingsService(undefined).write({ ...DEFAULT_SETTINGS })).toBe(false);
  });

  it('readCached reutiliza la lectura hasta que se escribe o se fuerza la invalidación', () => {
    const storage = memoryStorage();
    const service = new SettingsService(storage);
    const cached = service.readCached();

    expect(service.readCached()).toBe(cached);
    storage.setItem(
      'pokeisaac.settings',
      JSON.stringify({ ...DEFAULT_SETTINGS, foundHud: true }),
    );
    expect(service.readCached()).toBe(cached);
    expect(service.readCached().foundHud).toBe(false);

    service.write({ ...DEFAULT_SETTINGS, foundHud: true });
    expect(service.readCached().foundHud).toBe(true);

    storage.setItem(
      'pokeisaac.settings',
      JSON.stringify({ ...DEFAULT_SETTINGS, foundHud: false }),
    );
    expect(service.readCached().foundHud).toBe(true);
    invalidateSettingsCache();
    expect(service.readCached().foundHud).toBe(false);
  });

  it('un toggle desde otra instancia invalida la caché de la partida', () => {
    const storage = memoryStorage();
    const game = new SettingsService(storage);
    const options = new SettingsService(storage);

    expect(game.readCached().extraHud).toBe(true);
    options.setExtraHud(false);
    expect(game.readCached().extraHud).toBe(false);
  });
});
