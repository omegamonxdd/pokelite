import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PMD_DIRECTIONS,
  addPmdImage,
  fitPmdImage,
  hasPmdSprite,
  loadPmdSprites,
  parsePmdAnimationDetails,
  parsePmdAnimations,
  pmdAnimKey,
  pmdAnimationTextureKey,
  pmdTextureKey,
  selectPmdAnimation,
} from '@front/config/pmdSprites';

const SAMPLE_XML = `
<AnimData>
  <Anims>
    <Anim>
      <Name>Walk</Name>
      <FrameWidth>32</FrameWidth>
      <FrameHeight>48</FrameHeight>
      <Duration>4</Duration>
    </Anim>
    <Anim>
      <Name>Idle</Name>
      <FrameWidth>32</FrameWidth>
      <FrameHeight>48</FrameHeight>
      <Duration>8</Duration>
    </Anim>
    <Anim>
      <Name>Roto</Name>
      <FrameWidth>0</FrameWidth>
    </Anim>
  </Anims>
</AnimData>
`;

describe('PMD Collab', () => {
  it('parsea FrameWidth/FrameHeight e ignora bloques incompletos', () => {
    expect(parsePmdAnimations(SAMPLE_XML)).toEqual([
      { name: 'Walk', frameWidth: 32, frameHeight: 48 },
      { name: 'Idle', frameWidth: 32, frameHeight: 48 },
    ]);
  });

  it('elige Idle sin distinguir mayúsculas y, si no existe, la primera', () => {
    expect(selectPmdAnimation(parsePmdAnimations(SAMPLE_XML))?.name).toBe('Idle');
    expect(
      selectPmdAnimation([
        { name: 'Attack', frameWidth: 72, frameHeight: 80 },
        { name: 'Walk', frameWidth: 32, frameHeight: 48 },
      ])?.name,
    ).toBe('Attack');
    expect(selectPmdAnimation([])).toBeUndefined();
  });

  it('lee las duraciones PMD y descarta bloques sin dimensiones', () => {
    const details = parsePmdAnimationDetails(SAMPLE_XML);
    expect(details.get('walk')?.durations).toEqual([4]);
    expect(details.get('idle')?.durations).toEqual([8]);
    expect(details.has('roto')).toBe(false);
  });

  it('genera claves estables por tipo, slug, animación y dirección', () => {
    expect(pmdTextureKey('personajes', 'pichu')).toBe('pmd.personajes.pichu');
    expect(pmdTextureKey('enemigos', 'wishiwashi')).toBe('pmd.enemigos.wishiwashi');
    expect(pmdTextureKey('jefes', 'wishiwashi-school')).toBe('pmd.jefes.wishiwashi-school');
    expect(pmdAnimationTextureKey('personajes', 'pichu', 'Walk')).toBe(
      'pmd.personajes.pichu.walk',
    );
    expect(PMD_DIRECTIONS).toEqual(['down', 'left', 'up', 'right']);
    expect(pmdAnimKey('personajes', 'pichu', 'walk', 'left')).toBe(
      'pmd.anim.personajes.pichu.walk.left',
    );
    expect(pmdAnimKey('personajes', 'pichu', 'shock')).toBe('pmd.anim.personajes.pichu.shock');
    expect(pmdAnimKey('personajes', 'pichu', 'shock', 'up')).toBe(
      'pmd.anim.personajes.pichu.shock.up',
    );
  });

  it('encola spritesheets con dimensiones enteras y claves PMD', () => {
    const calls: Array<{ key: string; url: string; width: number; height: number }> = [];
    const scene = {
      load: {
        spritesheet: (
          key: string,
          url: string,
          config: { frameWidth: number; frameHeight: number },
        ) =>
          calls.push({
            key,
            url,
            width: config.frameWidth,
            height: config.frameHeight,
          }),
      },
    } as unknown as Parameters<typeof loadPmdSprites>[0];

    loadPmdSprites(scene);

    for (const call of calls) {
      expect(call.key).toMatch(/^pmd\.(personajes|enemigos|jefes)\.[a-z0-9-]+(\.[a-z]+)?$/);
      expect(call.url.length).toBeGreaterThan(0);
      expect(Number.isInteger(call.width)).toBe(true);
      expect(Number.isInteger(call.height)).toBe(true);
      expect(call.width).toBeGreaterThan(0);
      expect(call.height).toBeGreaterThan(0);
    }

    // Makuhita solo aporta Walk y Faint; ambas hojas se cargan por separado.
    expect(calls.find((call) => call.key === 'pmd.enemigos.makuhita.walk')).toMatchObject({
      width: 32,
      height: 40,
    });
    expect(calls.find((call) => call.key === 'pmd.enemigos.makuhita.faint')).toMatchObject({
      width: 40,
      height: 40,
    });
  });

  it('no crea imágenes para especie desconocida o textura ausente', () => {
    const scene = {
      textures: { exists: () => false },
      add: { image: () => expect.unreachable('no debe crear imágenes') },
    } as unknown as Parameters<typeof addPmdImage>[0];

    expect(hasPmdSprite(scene, 'personajes', 'no-existe')).toBe(false);
    expect(hasPmdSprite(scene, 'personajes', '../pichu')).toBe(false);
    expect(addPmdImage(scene, 'personajes', 'pichu', 0, 0, 32)).toBeNull();
  });

  it('ajusta el tamaño conservando la proporción del frame', () => {
    const state = { scale: 0 };
    const image = {
      frame: { width: 32, height: 48 },
      setScale(value: number) {
        state.scale = value;
        return this;
      },
    } as unknown as Parameters<typeof fitPmdImage>[0];

    fitPmdImage(image, 96);
    expect(state.scale).toBe(2);
  });

  it('no queda cliente PokeAPI ni endpoints /pokemon en las escenas', () => {
    expect(existsSync(resolve(process.cwd(), 'src/back/services/PokeApiService.ts'))).toBe(false);
    for (const file of [
      'src/front/scenes/TitleScene.ts',
      'src/front/scenes/CharacterSelectScene.ts',
      'src/front/scenes/GameScene.ts',
      'src/front/config/pmdSprites.ts',
    ]) {
      const source = readFileSync(resolve(process.cwd(), file), 'utf8');
      expect(source).not.toContain('PokeApiService');
      expect(source).not.toContain('pokeapi.co/api');
    }
  });
});
