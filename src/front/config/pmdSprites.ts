import Phaser from 'phaser';
import { safeSpriteName } from '@back/core/sprites/spriteNames';

/**
 * Integración PMD Collab: el usuario copia a mano las carpetas de especie en
 * `assets/sprites/{personajes,enemigos,jefes}/<slug>/`. Vite empaqueta el
 * `AnimData.xml` y la capa `<Anim>-Anim.png`; no hay descargas en runtime.
 */
export type PmdKind = 'personajes' | 'enemigos' | 'jefes';

export interface PmdAnimation {
  name: string;
  frameWidth: number;
  frameHeight: number;
}

/** Direcciones cardinales de una hoja PMD: filas 0, 2, 4 y 6. */
export const PMD_DIRECTIONS = ['down', 'left', 'up', 'right'] as const;
export type PmdDirection = (typeof PMD_DIRECTIONS)[number];

const DIRECTION_ROWS: Readonly<Record<PmdDirection, number>> = {
  down: 0,
  left: 6,
  up: 4,
  right: 2,
};

/** Animaciones que se cargan como spritesheets independientes para Pichu. */
const PLAYER_ANIMATIONS = ['Idle', 'Sleep', 'Walk', 'Hurt', 'Shock', 'Faint'] as const;

/** Enemigos PMD: caminar y desmayarse, siempre en las cuatro cardinales. */
const ENEMY_ANIMATIONS = ['Walk', 'Faint'] as const;

function animationsForKind(kind: PmdKind): readonly string[] | null {
  if (kind === 'personajes') {
    return PLAYER_ANIMATIONS;
  }
  if (kind === 'enemigos') {
    return ENEMY_ANIMATIONS;
  }
  return null;
}

export interface PmdSpecies {
  kind: PmdKind;
  slug: string;
  animation: PmdAnimation;
  url: string;
  /** Todas las animaciones declaradas, con sus duraciones en ticks de 1/60 s. */
  animations: ReadonlyMap<string, PmdAnimation & { durations: readonly number[] }>;
}

const ANIM_DATA = import.meta.glob('/assets/sprites/{personajes,enemigos,jefes}/*/AnimData.xml', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const ANIM_PNG = import.meta.glob('/assets/sprites/{personajes,enemigos,jefes}/*/*-Anim.png', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const ANIM_BLOCK = /<Anim\b[^>]*>([\s\S]*?)<\/Anim>/gi;

function tagValue(block: string, tag: string): string | null {
  const match = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i').exec(block);
  const value = match?.[1]?.trim();
  return value && value.length > 0 ? value : null;
}

function positiveInteger(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/** Parsea los bloques `<Anim>` de `AnimData.xml`; ignora los incompletos. */
export function parsePmdAnimations(raw: string): PmdAnimation[] {
  const animations: PmdAnimation[] = [];
  for (const match of raw.matchAll(ANIM_BLOCK)) {
    const block = match[1] ?? '';
    const name = tagValue(block, 'Name');
    const frameWidth = positiveInteger(tagValue(block, 'FrameWidth'));
    const frameHeight = positiveInteger(tagValue(block, 'FrameHeight'));
    if (!name || frameWidth === null || frameHeight === null) {
      continue;
    }
    animations.push({ name, frameWidth, frameHeight });
  }
  return animations;
}

/**
 * Detalles completos por animación. Las duraciones vienen en ticks PMD (1/60 s)
 * y permiten reproducir la animación a la velocidad original.
 */
export function parsePmdAnimationDetails(
  raw: string,
): Map<string, PmdAnimation & { durations: readonly number[] }> {
  const details = new Map<string, PmdAnimation & { durations: readonly number[] }>();
  for (const match of raw.matchAll(ANIM_BLOCK)) {
    const block = match[1] ?? '';
    const name = tagValue(block, 'Name');
    const frameWidth = positiveInteger(tagValue(block, 'FrameWidth'));
    const frameHeight = positiveInteger(tagValue(block, 'FrameHeight'));
    if (!name || frameWidth === null || frameHeight === null) {
      continue;
    }
    const durations = [...block.matchAll(/<Duration\b[^>]*>([\s\S]*?)<\/Duration>/gi)].map(
      (entry) => positiveInteger(entry[1] ?? null) ?? 6,
    );
    details.set(name.toLowerCase(), { name, frameWidth, frameHeight, durations });
  }
  return details;
}

/**
 * Animación estática: `Idle` si existe; si no, la primera disponible. El
 * predicado opcional permite descartar animaciones declaradas sin PNG.
 */
export function selectPmdAnimation(
  animations: readonly PmdAnimation[],
  available: (animation: PmdAnimation) => boolean = () => true,
): PmdAnimation | undefined {
  return (
    animations.find(
      (animation) => animation.name.toLowerCase() === 'idle' && available(animation),
    ) ?? animations.find(available)
  );
}

function findAnimationUrl(base: string, name: string): string | null {
  const expected = `${name}-Anim.png`;
  const direct = ANIM_PNG[`${base}/${expected}`];
  if (direct) {
    return direct;
  }
  const lower = expected.toLowerCase();
  for (const [path, url] of Object.entries(ANIM_PNG)) {
    if (path.startsWith(`${base}/`) && path.slice(base.length + 1).toLowerCase() === lower) {
      return url;
    }
  }
  return null;
}

function buildSpecies(): Map<string, PmdSpecies> {
  const species = new Map<string, PmdSpecies>();
  for (const [path, raw] of Object.entries(ANIM_DATA)) {
    const match = /\/assets\/sprites\/(personajes|enemigos|jefes)\/([^/]+)\/AnimData\.xml$/.exec(
      path,
    );
    const kind = match?.[1] as PmdKind | undefined;
    const slug = safeSpriteName(match?.[2]);
    if (!kind || !slug) {
      continue;
    }
    const base = `/assets/sprites/${kind}/${slug}`;
    // Algunas especies solo traen Walk/Faint: se ignora `Idle` si no hay PNG.
    const animation = selectPmdAnimation(
      parsePmdAnimations(raw),
      (candidate) => findAnimationUrl(base, candidate.name) !== null,
    );
    if (!animation) {
      continue;
    }
    const url = findAnimationUrl(base, animation.name);
    if (!url) {
      continue;
    }
    species.set(`${kind}/${slug}`, {
      kind,
      slug,
      animation,
      url,
      animations: parsePmdAnimationDetails(raw),
    });
  }
  return species;
}

const SPECIES = buildSpecies();

/** Clave estable de la textura PMD de una especie. */
export function pmdTextureKey(kind: PmdKind, slug: string): string {
  return `pmd.${kind}.${slug}`;
}

/** Textura de una animación concreta (`Idle`, `Walk`, `Hurt`...). */
export function pmdAnimationTextureKey(kind: PmdKind, slug: string, animation: string): string {
  return `${pmdTextureKey(kind, slug)}.${animation.toLowerCase()}`;
}

/** Clave de la animación Phaser ya registrada en BootScene. */
export function pmdAnimKey(
  kind: PmdKind,
  slug: string,
  animation: string,
  direction?: PmdDirection,
): string {
  return `pmd.anim.${kind}.${slug}.${animation.toLowerCase()}${direction ? `.${direction}` : ''}`;
}

export function hasPmdSprite(scene: Phaser.Scene, kind: PmdKind, slug: string): boolean {
  const safe = safeSpriteName(slug);
  return (
    safe !== undefined &&
    SPECIES.has(`${kind}/${safe}`) &&
    scene.textures.exists(pmdTextureKey(kind, safe))
  );
}

/** Ajusta el sprite al tamaño máximo conservando la proporción del frame. */
export function fitPmdImage(image: Phaser.GameObjects.Image, size: number): void {
  const largest = Math.max(image.frame.width, image.frame.height, 1);
  image.setScale(size / largest);
}

/** Crea la imagen PMD con frame 0 si la textura está cargada; si no, `null`. */
export function addPmdImage(
  scene: Phaser.Scene,
  kind: PmdKind,
  slug: string,
  x: number,
  y: number,
  size: number,
): Phaser.GameObjects.Image | null {
  if (!hasPmdSprite(scene, kind, slug)) {
    return null;
  }
  const image = scene.add.image(x, y, pmdTextureKey(kind, slug));
  fitPmdImage(image, size);
  return image;
}

/**
 * Encola un spritesheet por especie usando la animación estática (`Idle` o la
 * primera) y su `FrameWidth`/`FrameHeight`. Los personajes jugables cargan
 * además una hoja por animación. Las capas Offsets/Shadow se ignoran.
 */
export function loadPmdSprites(scene: Phaser.Scene): void {
  for (const species of SPECIES.values()) {
    scene.load.spritesheet(pmdTextureKey(species.kind, species.slug), species.url, {
      frameWidth: species.animation.frameWidth,
      frameHeight: species.animation.frameHeight,
    });
    const animationNames = animationsForKind(species.kind);
    if (!animationNames) {
      continue;
    }
    const base = `/assets/sprites/${species.kind}/${species.slug}`;
    for (const name of animationNames) {
      const details = species.animations.get(name.toLowerCase());
      const url = findAnimationUrl(base, details?.name ?? name);
      if (!details || !url) {
        continue;
      }
      scene.load.spritesheet(
        pmdAnimationTextureKey(species.kind, species.slug, name),
        url,
        { frameWidth: details.frameWidth, frameHeight: details.frameHeight },
      );
    }
  }
}

const PMD_TICK_MS = 1000 / 60;

function ticksToMs(ticks: number): number {
  return Math.max(16, Math.round(ticks * PMD_TICK_MS));
}

/**
 * Registra las animaciones PMD. Los personajes usan sus animaciones de jugador;
 * los enemigos registran Walk y Faint en las cuatro cardinales. Las filas de cada
 * hoja son 0=abajo, 2=derecha, 4=arriba y 6=izquierda y las duraciones vienen de
 * `AnimData.xml`, para conservar la velocidad original sin tocar la lógica.
 */
export function createPmdAnimations(scene: Phaser.Scene): void {
  for (const species of SPECIES.values()) {
    const animationNames = animationsForKind(species.kind);
    if (!animationNames) {
      continue;
    }
    for (const name of animationNames) {
      const details = species.animations.get(name.toLowerCase());
      if (!details) {
        continue;
      }
      const textureKey = pmdAnimationTextureKey(species.kind, species.slug, name);
      if (!scene.textures.exists(textureKey)) {
        continue;
      }
      const source = scene.textures.get(textureKey).getSourceImage() as { width: number };
      const columns = Math.max(1, Math.floor(source.width / details.frameWidth));
      const framesForRow = (row: number): Phaser.Types.Animations.AnimationFrame[] =>
        Array.from({ length: columns }, (_, column) => {
          const frame = row * columns + column;
          const ticks = details.durations[column] ?? details.durations[0] ?? 6;
          return { key: textureKey, frame, duration: ticksToMs(ticks) };
        });
      const register = (
        animation: string,
        row: number,
        loop: boolean,
        direction?: PmdDirection,
      ): void => {
        const key = pmdAnimKey(species.kind, species.slug, animation, direction);
        if (scene.anims.exists(key)) {
          return;
        }
        scene.anims.create({
          key,
          frames: framesForRow(row),
          frameRate: 60 / 6,
          repeat: loop ? -1 : 0,
        });
      };
      const directional =
        species.kind === 'enemigos' ||
        name === 'Walk' ||
        name === 'Hurt' ||
        name === 'Shock';
      if (directional) {
        for (const direction of PMD_DIRECTIONS) {
          register(name, DIRECTION_ROWS[direction], name === 'Walk', direction);
        }
      } else {
        register(name, 0, name === 'Idle' || name === 'Sleep');
      }
    }
  }
}

/** Crea un Sprite PMD ya reproduciendo su animación; `null` si faltan datos. */
export function addPmdSprite(
  scene: Phaser.Scene,
  kind: PmdKind,
  slug: string,
  animation: string,
  x: number,
  y: number,
  size: number,
  direction?: PmdDirection,
): Phaser.GameObjects.Sprite | null {
  const textureKey = pmdAnimationTextureKey(kind, slug, animation);
  const animKey = pmdAnimKey(kind, slug, animation, direction);
  if (!scene.textures.exists(textureKey) || !scene.anims.exists(animKey)) {
    return null;
  }
  const sprite = scene.add.sprite(x, y, textureKey);
  fitPmdImage(sprite, size);
  sprite.play(animKey);
  return sprite;
}
