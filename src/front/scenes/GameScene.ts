import Phaser from 'phaser';
import { phaseForBoss } from '@back/core/boss/bossPhases';
import { activeCamTarget, approachCamera, type CameraPoint } from '@back/core/camera/ActiveCam';
import { explodeBomb, secretCellKey } from '@back/core/combat/bombExplosion';
import { totalHealth } from '@back/core/health/PlayerHealth';
import { applyItem } from '@back/core/items/applyItem';
import { describeItemById, getItem } from '@back/core/items/itemCatalog';
import { bossPedestalItem, itemRng, itemRngForEntity, pickPoolItem } from '@back/core/items/pickItem';
import { chestRng, getChest, openChest, type ChestDropType } from '@back/core/loot/chestCatalog';
import {
  CHEST_OPEN_RADIUS,
  collectLootAt,
  LOOT_COLORS,
  LOOT_LABELS,
  type LootPickup,
  type RoomLootState,
} from '@back/core/loot/RoomClearReward';
import {
  bombRewardSpawns,
  canExitRoom,
  combatSpawns,
  createRunState,
  fireProjectile,
  getRoomCombat,
  getRoomLoot,
  placeBomb,
  revealBombRewards,
  roomKey,
  updateRoomCombat,
  useActiveItem,
  useCard,
  ACTIVE_CHARGE_MAX,
  getEnemyStats,
  type Combatant,
  type Point,
  type RoomCombat,
  type RunState,
} from '@back/core/combat/RoomCombat';
import { getAllCharacters, getCharacter } from '@back/core/characters/characterCatalog';
import { generateFloor, revealSecretRoom } from '@back/core/dungeon/FloorGenerator';
import { resolveFireDirection, type FireKeyState } from '@back/core/input/fireDirection';
import {
  revealedRooms,
  roomCenter,
  roomIndexByCell,
  roomLinks,
  specialRoomIcon,
} from '@back/core/minimap/minimap';
import {
  bossPedestalCell,
  canDescend,
  onStairs,
  stairsCell,
} from '@back/core/progression/stairs';
import {
  deserializeRunState,
  newRunSeed,
  serializeRunState,
} from '@back/core/save/RunSave';
import { enemySpriteFolder } from '@back/core/sprites/spriteNames';
import {
  FLOOR_COUNT,
  type DungeonDirection,
  type DungeonDifficulty,
  type FloorIndex,
  type FloorModel,
} from '@back/core/dungeon/types';
import { loadBundledRoomLibrary } from '@back/core/rooms/bundledRooms';
import { effectiveAllowed } from '@back/core/rooms/doorSlots';
import { speedToMoveSpeedPx } from '@back/core/stats/baseStats';
import { killScore } from '@back/core/ui/runDisplay';
import {
  cellCenter,
  createRoomView,
  doorAt,
  doorCell,
  doorConnectionKey,
  innerDoorCell,
  isWalkable,
  resolveSpawn,
  templateWithResolvedEntities,
  worldToCell,
  breakRocks,
  breakTallGrass,
  type RoomView,
} from '@back/core/rooms/RoomView';
import type { RoomConnectionRoute, RoomInstance } from '@back/core/rooms/RoomInstance';
import {
  ACTIVE_CAM_LEAD_PX,
  ACTIVE_CAM_SPEED_PX,
  GAME_HEIGHT,
  GAME_WIDTH,
} from '@back/config/constants';
import { addItemIcon } from '@front/config/itemTextures';
import {
  addPmdSprite,
  fitPmdImage,
  pmdAnimKey,
  pmdAnimationTextureKey,
  pmdTextureKey,
  type PmdDirection,
} from '@front/config/pmdSprites';
import { FLOOR_CONTROL_HINTS } from '@front/ui/ControlHints';
import { GameHud, type MinimapCell } from '@front/ui/GameHud';
import { drawPixelText } from '@front/ui/PixelText';
import { SCENE_KEYS } from '@front/config/keys';
import { SaveSlotService } from '@back/services/SaveSlotService';
import { invalidateSettingsCache, SettingsService } from '@back/services/SettingsService';
import { UnlockProgressService } from '@back/services/UnlockProgressService';

const PLAYER_RADIUS = 10;
/** Hurtbox rectangular ajustada al Pichu visible, no al frame completo del sprite. */
const PLAYER_HITBOX = { width: 23, height: 28 };
/** Alto del frame PMD de Pichu dentro de la sala (32×48 nativo), al doble que antes. */
const PLAYER_SPRITE_SIZE = 56;
/** Los enemigos se dibujan un 75% más grandes que su radio de colisión. */
const ENEMY_VISUAL_SCALE = 1.75;
/** Tras este tiempo quieto, Pichu se tumba a dormir. */
const PLAYER_SLEEP_AFTER_MS = 2500;
/** Mecha de la bomba: se planta al pulsar y detona pasados dos segundos. */
const BOMB_FUSE_MS = 2000;
/** Duración del fogonazo de la explosión. */
const EXPLOSION_FX_MS = 260;

/** Nombres cortos de los seis pisos, alineados con `floorTitle`. */
const FLOOR_NAMES: readonly string[] = [
  'ENTRADA',
  'SOTOBOSQUE',
  'RAÍCES',
  'HONGOS',
  'ABISMO',
  'NÚCLEO',
];

/** Atajos de desarrollo: Shift + 1..6 salta al piso indicado. */
const DEBUG_FLOOR_KEYS: Readonly<Record<string, FloorIndex>> = {
  Digit1: 1,
  Numpad1: 1,
  Digit2: 2,
  Numpad2: 2,
  Digit3: 3,
  Numpad3: 3,
  Digit4: 4,
  Numpad4: 4,
  Digit5: 5,
  Numpad5: 5,
  Digit6: 6,
  Numpad6: 6,
};

/** Convierte la dirección cardinal del disparo a la fila PMD correspondiente. */
function pmdDirectionFromPoint(point: Point): PmdDirection {
  return Math.abs(point.x) >= Math.abs(point.y)
    ? point.x >= 0
      ? 'right'
      : 'left'
    : point.y >= 0
      ? 'down'
      : 'up';
}
/** Misma cadencia para HUD y mapa ampliado; el reloj se actualiza 4 veces por segundo. */
const HUD_REFRESH_MS = 250;
/** Pisos 1 y 2: sala activa, combate mínimo, puertas cerradas y bomba. */
export class GameScene extends Phaser.Scene {
  private readonly settings = new SettingsService();
  /** Handler guardado para quitarlo en SHUTDOWN; si no, se acumula una llamada por partida. */
  private readonly onSceneResume = (): void => {
    invalidateSettingsCache();
    const resumed = this.settings.readCached();
    this.activeCamEnabled = resumed.activeCam;
    this.mapOpen = false;
    this.updateHud();
  };
  private readonly slotService = new SaveSlotService();
  private activeCamEnabled = false;
  private runOver = false;
  private mode = 'new';
  private slot = 1;
  private character = 'pichu';
  private difficulty?: DungeonDifficulty;

  private seed = 1;
  private floors: FloorModel[] = [];
  private floorIndex: FloorIndex = 1;
  private views: RoomView[] = [];
  private currentRoom = 0;
  private view!: RoomView;
  private visitedRooms = new Set<number>();

  private run!: RunState;
  private combat!: RoomCombat;
  private facing: Point = { x: 1, y: 0 };
  private shotDirection: Point | null = null;
  private camLead: CameraPoint = { x: 0, y: 0 };
  private rewardNotice = '';
  private pickupNotice = '';
  private announcementNotice = '';
  private noticeTimer?: Phaser.Time.TimerEvent;
  /** El reloj se refresca cuatro veces por segundo, aunque el juego corra a 60. */
  private hudRefreshMs = 0;
  private unlockedIds: string[] = [];
  private mapOpen = false;
  private mapRefreshMs = 0;
  private minimapRebuilds = 0;
  private mapRefreshes = 0;
  /** Seed introducida explícitamente en el selector; nunca la envía REINTENTAR. */
  private seedOverride?: number;
  /** El pedestal no se recoge hasta que el jugador se ha alejado una vez. */
  private pedestalArmed = false;
  /** Cofres ya abiertos cuyo objeto espera a que el jugador se aleje y vuelva. */
  private chestItemArmed = new Set<string>();

  private roomLayer?: Phaser.GameObjects.Container;
  private dynamicLayer?: Phaser.GameObjects.Graphics;
  private cachedRoomKey = '';
  private cachedRoomLoot?: RoomLootState;
  private cachedMinimap?: { key: string; cells: MinimapCell[] };
  private minimapIndex?: Map<string, number>;
  /** Bomba plantada, aún sin detonar; solo vive en memoria. */
  private pendingBomb: { x: number; y: number; roomKey: string; plantedAt: number } | null = null;
  private bombTimer?: Phaser.Time.TimerEvent;
  /** Fogonazo de la última explosión, en celdas de la vista actual. */
  private explosionFx: { cells: Point[]; until: number } | null = null;
  /** Buffers reutilizados por applyCombatUpdate; mismos valores, sin asignar por frame. */
  private aliveBefore: boolean[] = [];
  private readonly combatPlayer: Point = { x: 0, y: 0 };
  private readonly combatReward: Point = { x: 0, y: 0 };
  private readonly enemyColors = new Map<string, number>();
  private combatSprites = new Map<string, Phaser.GameObjects.Sprite>();
  private readonly faintSprites = new Set<Phaser.GameObjects.Sprite>();
  /** Enemigos que ya se vieron vivos; detecta la transición a muerto en cualquier fuente de daño. */
  private readonly knownAlive = new Set<string>();
  private player?: Phaser.GameObjects.Container;
  private playerSprite?: Phaser.GameObjects.Sprite;
  private playerFacing: PmdDirection = 'down';
  private playerIdleSince = 0;
  private playerAnimLockUntil = 0;
  private hudView!: GameHud;

  private wasd?: Record<'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  private fireKeys?: Record<keyof FireKeyState, Phaser.Input.Keyboard.Key>;

  constructor() {
    super(SCENE_KEYS.Game);
  }

  init(
    data: {
      mode?: string;
      slot?: number;
      character?: string;
      difficulty?: DungeonDifficulty;
      seed?: number;
    } = {},
  ): void {
    this.mode = data.mode ?? 'new';
    this.slot = data.slot ?? 1;
    this.character = data.character ?? 'pichu';
    this.difficulty = data.difficulty;
    this.seedOverride = data.seed;
  }

  create(): void {
    const saved = this.slotService.read(this.slot);
    this.cancelPendingBomb();
    this.explosionFx = null;
    this.runOver = false;
    this.floors = [];
    this.visitedRooms.clear();
    this.floorIndex = 1;
    this.currentRoom = 0;
    this.facing = { x: 1, y: 0 };
    this.shotDirection = null;
    let restoredRoom: number | undefined;

    if (this.mode === 'continue') {
      const restored = saved?.runState ? deserializeRunState(saved.runState) : null;
      if (!restored) {
        this.scene.start(SCENE_KEYS.MainMenu, { slot: this.slot, difficulty: this.difficulty });
        return;
      }
      this.run = restored.run;
      this.seed = restored.seed;
      this.character = restored.character;
      this.difficulty = saved?.difficulty ?? this.difficulty ?? 'normal';
      this.visitedRooms = restored.visitedRooms;
      this.floorIndex = restored.floor;
      restoredRoom = restored.currentRoom;
    } else {
      // REINTENTAR no envía seed: estrena una. El selector puede fijar una.
      this.seed = this.seedOverride !== undefined ? this.seedOverride : this.freshRunSeed();
      this.difficulty = this.difficulty ?? 'normal';
      this.run = createRunState({ character: this.character, hard: this.difficulty === 'hard' });
      for (const itemId of getCharacter(this.character).startingItems ?? []) {
        applyItem(this.run, itemId);
      }
    }
    // Los guardados anteriores a un solo personaje se reconvierten a Pichu.
    if (!getAllCharacters().some((candidate) => candidate.id === this.character)) {
      this.character = 'pichu';
    }

    invalidateSettingsCache();
    const settings = this.settings.readCached();
    this.activeCamEnabled = settings.activeCam;
    this.unlockedIds = new UnlockProgressService().getUnlockedIds();
    this.mapOpen = false;

    this.createHud();
    this.dynamicLayer = this.add.graphics().setDepth(3);
    if (import.meta.env.DEV) {
      Object.assign(globalThis, {
        __pokeliteDisplayChildren: () => this.children.list.length,
        __pokeliteHudRedraws: () => this.hudView.redrawCount(),
        __pokeliteMapStats: () => ({
          rebuilds: this.minimapRebuilds,
          refreshes: this.mapRefreshes,
        }),
      });
    }
    this.enterFloor(this.floorIndex, restoredRoom);
    this.bindInput();

    // Los ajustes cambiados desde el menú de pausa se aplican al volver a la partida.
    this.events.on(Phaser.Scenes.Events.RESUME, this.onSceneResume);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.RESUME, this.onSceneResume);
      this.input.keyboard?.removeAllListeners();
      this.saveRun();
    });
  }

  /** Adaptador de navegador: entropía real con el reloj como reserva. */
  private freshRunSeed(): number {
    const cryptoApi = globalThis.crypto;
    const entropy = cryptoApi?.getRandomValues
      ? cryptoApi.getRandomValues(new Uint32Array(1))[0]!
      : Date.now();
    return newRunSeed(entropy);
  }

  /** Escritura puntual de la ranura; nunca se llama desde `update()` frame a frame. */
  private saveRun(): void {
    if (this.runOver) {
      return;
    }
    this.slotService.write(this.slot, {
      seed: this.seed,
      floor: this.floorIndex,
      difficulty: this.difficulty,
      character: this.character,
      updatedAt: Date.now(),
      runState: serializeRunState(this.run, {
        seed: this.seed,
        character: this.character,
        floor: this.floorIndex,
        currentRoom: this.currentRoom,
        visitedRooms: this.visitedRooms,
      }),
    });
  }

  private get floor(): FloorModel {
    return this.floors[this.floorIndex - 1]!;
  }

  private get instance(): RoomInstance {
    return this.floor.instances[this.currentRoom]!;
  }

  private enterFloor(index: FloorIndex, roomIndex?: number): void {
    this.cancelPendingBomb();
    this.floorIndex = index;
    this.floors[index - 1] ??= generateFloor(
      index,
      this.seed,
      this.difficulty ?? 'normal',
      this.run.usedBossIds,
    );

    const floor = this.floor;
    // Una partida restaurada conserva las secretas ya abiertas: se aplican al
    // grafo antes de construir las vistas para que sus puertas nazcan abiertas.
    this.applySavedSecrets(floor);
    const library = loadBundledRoomLibrary();
    this.views = floor.layout.rooms.map((_dungeonRoom, position) =>
      this.buildRoomView(position, library),
    );

    if (roomIndex !== undefined && roomIndex >= 0 && roomIndex < floor.layout.rooms.length) {
      this.currentRoom = roomIndex;
    } else {
      const start = floor.layout.start;
      this.currentRoom = floor.layout.rooms.findIndex((room) =>
        room.cells.some((cell) => cell.x === start.x && cell.y === start.y),
      );
      if (this.currentRoom < 0) {
        this.currentRoom = 0;
      }
    }
    this.view = this.views[this.currentRoom]!;
    // El índice door → sala es fijo del piso; el caché del minimapa se invalida aquí.
    this.minimapIndex = roomIndexByCell(floor.layout.rooms);
    this.cachedMinimap = undefined;
    this.mapRefreshMs = 0;
    this.enterRoom();
  }

  private buildRoomView(position: number, library = loadBundledRoomLibrary()): RoomView {
    const instance = this.floor.instances[position]!;
    const template = library.find(instance.templateId);
    if (!template) {
      throw new Error(`Falta la plantilla ${instance.templateId}`);
    }
    const viewTemplate = templateWithResolvedEntities(template, instance.entities);
    return createRoomView(
      viewTemplate,
      instance.shape,
      GAME_WIDTH,
      GAME_HEIGHT,
      instance.entities,
      new Set(instance.connections),
    );
  }

  /** Reabre en el grafo las secretas que la run ya reveló (continuar partida). */
  private applySavedSecrets(floor: FloorModel): void {
    if (this.run.revealedSecrets.size === 0) {
      return;
    }
    for (const special of floor.layout.specials) {
      if (special.roomId === undefined) {
        continue;
      }
      if (!this.run.revealedSecrets.has(secretCellKey(special.cell.x, special.cell.y))) {
        continue;
      }
      revealSecretRoom(floor, special.roomId);
    }
  }

  private enterRoom(): void {
    this.cancelPendingBomb();
    this.explosionFx = null;
    this.visitedRooms.add(this.currentRoom);
    const key = roomKey(this.floorIndex, this.floor.layout.rooms[this.currentRoom]!.id);
    this.cachedRoomKey = key;
    this.combat = getRoomCombat(
      this.run,
      key,
      combatSpawns(this.view.entities),
      this.instance.lockDoors,
      bombRewardSpawns(this.view.entities),
    );
    this.cachedRoomLoot = getRoomLoot(this.run, key);
    // Las rocas rotas, la hierba cortada y el pedestal forman parte del progreso guardado.
    breakRocks(this.view, new Set(this.run.brokenRocks.get(key) ?? []));
    breakTallGrass(this.view, new Set(this.run.brokenGrass.get(key) ?? []));
    this.ensurePedestal(key);
    this.pedestalArmed = false;
    this.chestItemArmed.clear();
    this.clearNotice();
    this.shotDirection = null;

    this.clearCombatSprites();
    this.player?.destroy(true);
    this.drawRoom();
    this.createPlayer();
    this.setupCamera();
    this.applyCombatUpdate(0);
    this.updateHud();
    this.saveRun();
  }

  /** Celda fija del pedestal: centro en tesoro, sobre la puerta inferior en jefe. */
  private pedestalCell(): Point {
    if (this.instance.special === 'boss') {
      return bossPedestalCell(this.view);
    }
    return {
      x: (this.view.size.width - 1) / 2,
      y: (this.view.size.height - 1) / 2,
    };
  }

  /** Genera el pedestal con RNG derivado de la sala, solo una vez. */
  private ensurePedestal(key: string): void {
    const special = this.instance.special;
    if (
      (special === 'treasure' || special === 'boss') &&
      !this.run.itemTaken.has(key) &&
      !this.run.pedestals.has(key)
    ) {
      const roomId = this.floor.layout.rooms[this.currentRoom]!.id;
      const item =
        special === 'boss'
          ? bossPedestalItem(
              this.run,
              key,
              this.seed,
              this.floorIndex,
              roomId,
              this.combat.cleared,
              this.unlockedIds,
            )
          : pickPoolItem(
              'treasure',
              this.run,
              itemRng(this.seed, this.floorIndex, roomId),
              undefined,
              this.unlockedIds,
            );
      if (item) {
        this.run.pedestals.set(key, item.id);
      }
    }

    // Pedestales colocados desde la plantilla: cada entidad elige un objeto con
    // una seed propia y respeta la regla de no repetir objetos en la run.
    for (const entity of this.view.entities) {
      if (!this.isPlacedPedestal(entity)) {
        continue;
      }
      const pedestalKey = `${key}:${entity.sourceId}`;
      if (this.run.itemTaken.has(pedestalKey) || this.run.pedestals.has(pedestalKey)) {
        continue;
      }
      const roomId = this.floor.layout.rooms[this.currentRoom]!.id;
      const item = pickPoolItem(
        'treasure',
        this.run,
        itemRngForEntity(this.seed, this.floorIndex, roomId, entity.sourceId),
        undefined,
        this.unlockedIds,
      );
      if (item) {
        this.run.pedestals.set(pedestalKey, item.id);
      }
    }
  }

  /** Objeto ya generado para un pedestal colocado en la sala, si sigue pendiente. */
  private placedPedestalItem(entity: { sourceId: string }): string | undefined {
    const key = roomKey(this.floorIndex, this.floor.layout.rooms[this.currentRoom]!.id);
    return this.run.pedestals.get(`${key}:${entity.sourceId}`);
  }

  /**
   * Un pedestal puede venir como tipo propio o como marcador aleatorio de
   * recompensa que resolvió a la variante `itemPedestal`.
   */
  private isPlacedPedestal(entity: { type: string; variant: string }): boolean {
    return (
      entity.type === 'itemPedestal' ||
      (entity.type === 'reward' && entity.variant === 'itemPedestal')
    );
  }

  private pedestalItemId(): string | undefined {
    const special = this.instance.special;
    if (special !== 'treasure' && special !== 'boss') {
      return undefined;
    }
    if (special === 'boss' && !this.combat.cleared) {
      return undefined;
    }
    const key = roomKey(this.floorIndex, this.floor.layout.rooms[this.currentRoom]!.id);
    return this.run.itemTaken.has(key) ? undefined : this.run.pedestals.get(key);
  }

  // ---------------------------------------------------------------- render

  /** Variación determinista por celda: mismo seed siempre da la misma cueva. */
  private tileNoise(x: number, y: number): number {
    let hash = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663) ^ this.seed * 83492791;
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
    return (hash >>> 0) % 100;
  }

  private drawRoom(): void {
    this.roomLayer?.destroy(true);
    this.roomLayer = this.add.container(0, 0).setDepth(0);
    const graphics = this.add.graphics();
    this.roomLayer.add(graphics);

    const theme = this.floor.theme;
    const tile = this.view.tileSize;
    graphics.fillStyle(theme.wall, 1);
    graphics.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    for (let y = 0; y < this.view.size.height; y += 1) {
      for (let x = 0; x < this.view.size.width; x += 1) {
        const px = this.view.offsetX + x * tile;
        const py = this.view.offsetY + y * tile;
        const isWall = this.view.grid[y]?.[x] === '#';
        const noise = this.tileNoise(x, y);

        if (isWall) {
          graphics.fillStyle(y === 0 ? theme.wall : theme.wallEdge, 1);
          graphics.fillRect(px, py, tile, tile);
          graphics.fillStyle(theme.wall, 0.45);
          graphics.fillRect(px, py + tile - 3, tile, 3);
          continue;
        }

        graphics.fillStyle(noise < 38 ? theme.groundAlt : theme.ground, 1);
        graphics.fillRect(px, py, tile, tile);
        graphics.lineStyle(1, theme.wall, 0.28);
        graphics.strokeRect(px, py, tile, tile);

        if (noise < 16) {
          graphics.fillStyle(noise < 8 ? theme.grass : theme.grassDark, 1);
          graphics.fillRect(px + tile * 0.24, py + tile * 0.66, 2, 4);
          graphics.fillRect(px + tile * 0.52, py + tile * 0.76, 2, 3);
          graphics.fillRect(px + tile * 0.72, py + tile * 0.6, 2, 5);
        } else if (noise > 92) {
          graphics.fillStyle(theme.wallEdge, 0.55);
          graphics.fillRect(px + tile * 0.34, py + tile * 0.42, 3, 2);
        }
      }
    }

    for (const entity of this.view.entities) {
      const center = cellCenter(this.view, entity);
      if (entity.type === 'rock') {
        graphics.fillStyle(0x000000, 0.3);
        graphics.fillEllipse(
          center.x + 1,
          center.y + this.view.tileSize / 3,
          this.view.tileSize * 0.7,
          this.view.tileSize * 0.25,
        );
        graphics.fillStyle(theme.rock, 1);
        graphics.fillCircle(center.x, center.y, this.view.tileSize * 0.28);
        graphics.fillStyle(theme.rockLight, 0.9);
        graphics.fillCircle(
          center.x - this.view.tileSize * 0.08,
          center.y - this.view.tileSize * 0.08,
          this.view.tileSize * 0.08,
        );
        continue;
      }
      if (entity.type === 'pit') {
        graphics.fillStyle(0x050705, 1);
        graphics.fillEllipse(center.x, center.y, this.view.tileSize * 0.7, this.view.tileSize * 0.5);
        continue;
      }
      if (entity.type === 'tallGrass') {
        const t = this.view.tileSize;
        graphics.fillStyle(0x000000, 0.2);
        graphics.fillEllipse(center.x + 1, center.y + t * 0.28, t * 0.62, t * 0.18);
        graphics.fillStyle(theme.grassDark, 1);
        graphics.fillTriangle(
          center.x - t * 0.34,
          center.y + t * 0.3,
          center.x - t * 0.2,
          center.y - t * 0.22,
          center.x - t * 0.04,
          center.y + t * 0.3,
        );
        graphics.fillTriangle(
          center.x + t * 0.08,
          center.y + t * 0.3,
          center.x + t * 0.24,
          center.y - t * 0.16,
          center.x + t * 0.38,
          center.y + t * 0.3,
        );
        graphics.fillStyle(theme.grass, 1);
        graphics.fillTriangle(
          center.x - t * 0.14,
          center.y + t * 0.3,
          center.x + t * 0.02,
          center.y - t * 0.34,
          center.x + t * 0.18,
          center.y + t * 0.3,
        );
        continue;
      }
      if (entity.type === 'enemy' || entity.type === 'boss' || entity.type === 'trap') {
        continue;
      }
      if (
        entity.type === 'bombReward' &&
        this.combat.bombRewards.some((reward) => reward.id === entity.id && reward.collected)
      ) {
        continue;
      }
      if (this.isPlacedPedestal(entity)) {
        const itemId = this.placedPedestalItem(entity);
        if (itemId) {
          this.drawPedestalAt(graphics, itemId, entity);
        }
        continue;
      }
      if (entity.type === 'reward') {
        this.drawRewardEntity(graphics, center.x, center.y, entity.variant);
        continue;
      }
      const glyph =
        ({ reward: 'R', bombReward: 'C', activeItem: 'A', decoration: '·' } as Record<
          string,
          string
        >)[entity.type] ?? '·';
      const color =
        ({ reward: 0xffe066, bombReward: 0xff9f43, activeItem: 0x8be9fd } as Record<
          string,
          number
        >)[entity.type] ?? 0xd8e6c8;
      drawPixelText(graphics, glyph, center.x, center.y - 7, {
        scale: 2,
        color,
        align: 'center',
      });
    }

    for (const pickup of this.lootState().loot) {
      if (pickup.type !== 'chest' || pickup.collected) {
        continue;
      }
      const center = cellCenter(this.view, pickup);
      this.drawChest(graphics, center.x, center.y, pickup);
    }

    const pedestalId = this.pedestalItemId();
    if (pedestalId) {
      this.drawPedestal(graphics, pedestalId);
    }
    if (this.stairsActive()) {
      this.drawStairs(graphics);
    }
    this.drawDoors(graphics);
    this.drawFloorControlHints();
  }

  /**
   * Recompensa ya resuelta en la plantilla. La variante concreta sustituye al
   * antiguo signo de interrogación desde que la sala se carga.
   */
  private drawRewardEntity(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    variant: string,
  ): void {
    graphics.fillStyle(0x000000, 0.3);
    graphics.fillEllipse(x + 1, y + 5, 12, 4);
    switch (variant) {
      case 'coin':
        graphics.fillStyle(0xffd75e, 1);
        graphics.fillCircle(x, y, 5);
        graphics.fillStyle(0xb8860b, 1);
        graphics.fillCircle(x, y, 2);
        return;
      case 'key':
        graphics.fillStyle(0xc084fc, 1);
        graphics.fillCircle(x - 3, y - 1, 3);
        graphics.fillRect(x - 1, y - 2, 8, 2);
        graphics.fillRect(x + 5, y, 2, 3);
        graphics.fillRect(x + 2, y, 2, 2);
        return;
      case 'bomb':
        graphics.fillStyle(0x3a3a46, 1);
        graphics.fillCircle(x, y + 1, 5);
        graphics.fillStyle(0xff9f43, 1);
        graphics.fillRect(x + 2, y - 6, 2, 3);
        graphics.fillCircle(x + 4, y - 7, 1);
        return;
      case 'potion':
        graphics.fillStyle(0xf5f0e1, 1);
        graphics.fillRect(x - 2, y - 7, 4, 3);
        graphics.fillStyle(0xe05260, 1);
        graphics.fillRect(x - 4, y - 4, 8, 7);
        graphics.fillStyle(0xffb3bb, 1);
        graphics.fillRect(x - 2, y - 3, 2, 3);
        return;
      case 'poke-ball':
        graphics.fillStyle(0xf5f0e1, 1);
        graphics.fillCircle(x, y, 5);
        graphics.fillStyle(0xe05260, 1);
        graphics.fillRect(x - 5, y - 5, 10, 5);
        graphics.fillStyle(0x1b1b22, 1);
        graphics.fillRect(x - 5, y, 10, 1);
        graphics.fillCircle(x, y, 2);
        graphics.fillStyle(0xf5f0e1, 1);
        graphics.fillCircle(x, y, 1);
        return;
      case 'heart':
      case 'soulHeart':
        graphics.fillStyle(variant === 'heart' ? 0xe05260 : 0x6fb7ff, 1);
        graphics.fillCircle(x - 3, y - 2, 3);
        graphics.fillCircle(x + 3, y - 2, 3);
        graphics.fillTriangle(x - 6, y - 1, x + 6, y - 1, x, y + 6);
        return;
      case 'card':
        graphics.fillStyle(0x8be9fd, 1);
        graphics.fillRect(x - 4, y - 6, 8, 12);
        graphics.fillStyle(0x1b1b22, 1);
        graphics.fillRect(x - 2, y - 3, 4, 1);
        graphics.fillRect(x - 2, y, 4, 1);
        return;
      case 'chest':
        graphics.fillStyle(0x8b5a2b, 1);
        graphics.fillRect(x - 6, y - 3, 12, 8);
        graphics.fillStyle(0xff9f43, 1);
        graphics.fillRect(x - 6, y - 6, 12, 4);
        graphics.fillStyle(0xffd75e, 1);
        graphics.fillRect(x - 1, y - 3, 2, 4);
        return;
      default:
        drawPixelText(graphics, 'R', x, y - 7, {
          scale: 2,
          color: 0xffe066,
          align: 'center',
        });
    }
  }

  /**
   * Cofre colocado por el botín de sala. Cerrado enseña la tapa; abierto deja
   * ver el interior y, si tocó objeto, su icono queda flotando encima.
   */
  private drawChest(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    pickup: LootPickup,
  ): void {
    const definition = getChest(pickup.chestType);
    const body = definition?.primaryColor ?? 0x8b5a2b;
    const accent = definition?.accentColor ?? 0xffd75e;
    const tile = this.view.tileSize;

    graphics.fillStyle(0x000000, 0.35);
    graphics.fillEllipse(x + 1, y + tile * 0.24, tile * 0.58, tile * 0.2);
    graphics.fillStyle(body, 1);
    graphics.fillRect(x - 9, y - 2, 18, 11);
    graphics.fillStyle(0x7a4a1a, 1);
    graphics.fillRect(x - 2, y + 1, 4, 8);

    if (pickup.opened) {
      // Interior oscuro y tapa inclinada hacia atrás.
      graphics.fillStyle(0x2a1a10, 1);
      graphics.fillRect(x - 8, y - 5, 16, 5);
      graphics.fillStyle(accent, 1);
      graphics.fillRect(x - 9, y - 13, 18, 5);
      graphics.fillStyle(body, 1);
      graphics.fillRect(x - 9, y - 9, 18, 2);
    } else {
      graphics.fillStyle(accent, 1);
      graphics.fillRect(x - 9, y - 7, 18, 7);
      graphics.fillStyle(0x7a4a1a, 1);
      graphics.fillRect(x - 2, y - 7, 4, 16);
      graphics.fillStyle(0xfff3b0, 1);
      graphics.fillRect(x - 2, y - 3, 4, 5);
    }

    const itemId = pickup.itemId;
    if (!itemId) {
      return;
    }
    const icon = addItemIcon(this, itemId, x, y - 24, 20);
    if (icon) {
      this.roomLayer?.add(icon);
      return;
    }
    const item = getItem(itemId);
    graphics.fillStyle(item?.category === 2 ? 0x8be9fd : 0x8bff7a, 1);
    graphics.fillCircle(x, y - 20, 5);
    drawPixelText(graphics, item?.category === 2 ? 'C2' : 'C1', x, y - 23, {
      font: 'counter',
      scale: 1,
      color: 0x101018,
      outline: null,
      align: 'center',
    });
  }

  /** Pedestal pixelado en el centro; sprite del objeto o círculo C1/C2 de reserva. */
  private drawPedestal(graphics: Phaser.GameObjects.Graphics, itemId: string): void {
    this.drawPedestalAt(graphics, itemId, this.pedestalCell());
  }

  private drawPedestalAt(
    graphics: Phaser.GameObjects.Graphics,
    itemId: string,
    cell: Point,
  ): void {
    const item = getItem(itemId);
    if (!item) {
      return;
    }
    const center = cellCenter(this.view, cell);
    const color = item.category === 1 ? 0x8bff7a : 0x8be9fd;
    graphics.fillStyle(0x000000, 0.35);
    graphics.fillEllipse(center.x + 1, center.y + 9, 22, 7);
    graphics.fillStyle(0x7a7062, 1);
    graphics.fillRect(center.x - 7, center.y + 2, 14, 7);
    graphics.fillStyle(0xa09480, 1);
    graphics.fillRect(center.x - 9, center.y + 8, 18, 3);

    // Misma celda, sombra y base; el sprite se añade al contenedor después de
    // la capa de suelo para conservar el orden de dibujo. Sin textura, círculo.
    const icon = addItemIcon(this, itemId, center.x, center.y - 4, 20);
    if (icon) {
      this.roomLayer?.add(icon);
      return;
    }

    graphics.fillStyle(color, 1);
    graphics.fillCircle(center.x, center.y - 4, 6);
    drawPixelText(graphics, `C${item.category}`, center.x, center.y - 7, {
      font: 'counter',
      scale: 1,
      color: 0x101018,
      outline: null,
      align: 'center',
    });
  }

  /** La escalera aparece solo en la sala de jefe ya despejada. */
  private stairsActive(): boolean {
    return canDescend(this.instance.special, this.combat.cleared);
  }

  private drawStairs(graphics: Phaser.GameObjects.Graphics): void {
    const center = cellCenter(this.view, stairsCell(this.view.size));
    const tile = this.view.tileSize;
    const width = Math.round(tile * 0.7);
    const height = Math.round(tile * 0.5);
    const left = center.x - width / 2;
    const top = center.y - height / 2;

    graphics.fillStyle(0x0b080c, 0.9);
    graphics.fillRect(left - 2, top - 2, width + 4, height + 4);
    graphics.lineStyle(1, 0xf6e3b4, 0.9);
    graphics.strokeRect(left - 2, top - 2, width + 4, height + 4);

    for (let step = 0; step < 4; step += 1) {
      const stepWidth = width - step * (width / 8);
      graphics.fillStyle(step % 2 === 0 ? 0x7a7062 : 0x9a8f7a, 1);
      graphics.fillRect(left + (width - stepWidth) / 2, top + step * (height / 8), stepWidth, 3);
    }
    drawPixelText(graphics, 'V', center.x, top - 11, {
      scale: 1,
      color: 0xffd75e,
      align: 'center',
    });
  }

  private drawFloorControlHints(): void {
    if (this.floorIndex !== 1 || this.instance.special !== 'start') {
      return;
    }
    // Texto general: usa la misma fuente que los menús (IsaacSans).
    const graphics = this.add.graphics();
    this.roomLayer?.add(graphics);
    for (const hint of FLOOR_CONTROL_HINTS) {
      const center = cellCenter(this.view, hint);
      drawPixelText(graphics, hint.keys, center.x, center.y - 12, {
        font: 'body',
        scale: 1,
        color: 0xc9d7ae,
        outline: 0x1c2a18,
        align: 'center',
      });
      drawPixelText(graphics, hint.action, center.x, center.y + 6, {
        font: 'body',
        scale: 1,
        color: 0xc9d7ae,
        outline: 0x1c2a18,
        align: 'center',
      });
    }
  }

  private drawDoors(graphics: Phaser.GameObjects.Graphics): void {
    const open = canExitRoom(this.combat);
    for (const direction of ['up', 'down', 'left', 'right'] as const) {
      for (const slot of this.view.doors[direction]) {
        const cell = doorCell(this.view, direction, slot);
        const center = cellCenter(this.view, cell);
        const size = (this.view.tileSize * 2) / 3;
        const left = center.x - size / 2;
        const top = center.y - size / 2;

        if (!effectiveAllowed(slot)) {
          graphics.fillStyle(0x4a3b34, 1);
          graphics.fillRect(left, top, size, size);
          continue;
        }
        graphics.fillStyle(open ? 0x8fc63f : 0xe05260, 1);
        graphics.fillRect(left, top, size, size);
        if (!open) {
          graphics.lineStyle(3, 0x2a0d12, 0.9);
          graphics.lineBetween(left, top, left + size, top + size);
          graphics.lineBetween(left + size, top, left, top + size);
        }
      }
    }
  }

  /** Memoiza el parseo del color por variante; el valor es idéntico al original. */
  private enemyColor(variant: string): number {
    const hex = getEnemyStats(variant).color;
    const cached = this.enemyColors.get(hex);
    if (cached !== undefined) {
      return cached;
    }
    const color = Phaser.Display.Color.HexStringToColor(hex).color;
    this.enemyColors.set(hex, color);
    return color;
  }

  private redrawDynamic(): void {
    if (!this.dynamicLayer) {
      return;
    }
    const graphics = this.dynamicLayer;
    graphics.clear();
    this.syncCombatDeaths();

    for (const sprite of this.combatSprites.values()) {
      sprite.setVisible(false);
    }

    for (const enemy of this.combat.enemies) {
      if (!enemy.alive) {
        continue;
      }
      const center = cellCenter(this.view, enemy);
      const visualScale = enemy.kind === 'enemy' ? ENEMY_VISUAL_SCALE : 1;
      const radius = Math.max(4, enemy.radius * this.view.tileSize * visualScale);
      const spriteInfo = this.combatSpriteInfo(enemy);
      let hasSprite = false;
      if (spriteInfo) {
        const sprite =
          this.combatSprites.get(enemy.id) ??
          this.add.sprite(0, 0, spriteInfo.textureKey).setDepth(4);
        // `setTexture` reinicia el frame al 0; solo se cambia si la textura difiere
        // para no congelar la animación de Walk en cada redibujado.
        if (sprite.texture.key !== spriteInfo.textureKey) {
          sprite.setTexture(spriteInfo.textureKey);
        }
        sprite.setPosition(center.x, center.y).setVisible(true);
        fitPmdImage(sprite, radius * 2);
        if (spriteInfo.animKey) {
          if (sprite.anims.currentAnim?.key !== spriteInfo.animKey || !sprite.anims.isPlaying) {
            sprite.play(spriteInfo.animKey);
          }
        } else if (sprite.anims.isPlaying) {
          sprite.anims.stop();
          sprite.setFrame(0);
        }
        this.combatSprites.set(enemy.id, sprite);
        hasSprite = true;
      }
      graphics.fillStyle(0x000000, 0.35);
      graphics.fillEllipse(center.x + 1, center.y + radius * 0.7, radius * 2, radius * 0.7);
      if (!hasSprite) {
        graphics.fillStyle(this.enemyColor(enemy.variant), 1);
        graphics.fillCircle(center.x, center.y, radius);
        graphics.fillStyle(0x101018, 1);
        graphics.fillCircle(center.x - radius * 0.3, center.y - radius * 0.2, 1.4);
        graphics.fillCircle(center.x + radius * 0.3, center.y - radius * 0.2, 1.4);
      }
      graphics.fillStyle(0x2a0d12, 1);
      graphics.fillRect(center.x - radius, center.y - radius - 5, radius * 2, 3);
      graphics.fillStyle(0x8fc63f, 1);
      graphics.fillRect(
        center.x - radius,
        center.y - radius - 5,
        (radius * 2 * Math.max(0, enemy.hp)) / enemy.maxHp,
        3,
      );
    }

    for (const projectile of this.combat.projectiles) {
      const center = cellCenter(this.view, projectile);
      graphics.fillStyle(0xfff3b0, 1);
      graphics.fillCircle(center.x, center.y, Math.max(3, projectile.radius * this.view.tileSize));
    }

    for (const projectile of this.combat.enemyProjectiles) {
      const center = cellCenter(this.view, projectile);
      graphics.fillStyle(0xff5c6c, 1);
      graphics.fillCircle(center.x, center.y, Math.max(3, projectile.radius * this.view.tileSize));
    }

    if (this.pendingBomb) {
      const center = cellCenter(this.view, this.pendingBomb);
      const age = this.time.now - this.pendingBomb.plantedAt;
      const pulse = 0.5 + 0.5 * Math.sin(age / 90);
      const radius = this.view.tileSize * (0.26 + pulse * 0.08);
      graphics.fillStyle(0x000000, 0.35);
      graphics.fillEllipse(center.x + 1, center.y + 7, 14, 5);
      graphics.fillStyle(0x1b1b22, 1);
      graphics.fillCircle(center.x, center.y, radius);
      graphics.fillStyle(0x3a3a46, 1);
      graphics.fillCircle(center.x - radius * 0.3, center.y - radius * 0.3, radius * 0.3);
      graphics.fillStyle(pulse > 0.5 ? 0xffd75e : 0xff6b3d, 1);
      graphics.fillCircle(center.x + radius * 0.5, center.y - radius, radius * 0.28);
    }

    if (this.explosionFx) {
      if (this.time.now >= this.explosionFx.until) {
        this.explosionFx = null;
      } else {
        for (const cell of this.explosionFx.cells) {
          const center = cellCenter(this.view, cell);
          graphics.fillStyle(0xff7a1a, 0.85);
          graphics.fillCircle(center.x, center.y, this.view.tileSize * 0.55);
          graphics.fillStyle(0xffe27a, 0.95);
          graphics.fillCircle(center.x, center.y, this.view.tileSize * 0.3);
        }
      }
    }

    for (const pickup of this.lootState().loot) {
      if (pickup.collected) {
        continue;
      }
      // Los cofres se dibujan en la capa de sala para poder mostrar su tapa
      // abierta y el icono del objeto; el resto son círculos dinámicos.
      if (pickup.type === 'chest') {
        continue;
      }
      const center = cellCenter(this.view, pickup);
      const color = LOOT_COLORS[pickup.type];
      graphics.fillStyle(0x000000, 0.35);
      graphics.fillEllipse(center.x + 1, center.y + 5, 14, 5);
      graphics.fillStyle(color, 1);
      graphics.fillCircle(center.x, center.y, 6);
      graphics.fillStyle(0x101018, 1);
      graphics.fillCircle(center.x, center.y, 2);
    }

    const pedestalId = this.pedestalItemId();
    if (pedestalId && this.player) {
      const center = this.pedestalCell();
      const here = this.playerCell();
      if (Math.hypot(here.x - center.x, here.y - center.y) <= 1.3) {
        const item = getItem(pedestalId);
        const pixel = cellCenter(this.view, center);
        if (item) {
          drawPixelText(graphics, item.name, pixel.x, pixel.y - 32, {
            font: 'body',
            scale: 1,
            color: 0xffd75e,
            align: 'center',
          });
          drawPixelText(graphics, item.description.toUpperCase(), pixel.x, pixel.y - 19, {
            font: 'body',
            scale: 1,
            color: 0xf6e3b4,
            align: 'center',
          });
        }
      }
    }
  }

  /** PMD de un combatiente: jefes por fase y enemigos normales con Walk. */
  private combatSpriteInfo(
    enemy: Combatant,
  ): { textureKey: string; animKey?: string } | null {
    const stats = getEnemyStats(enemy.variant);
    if (enemy.kind === 'enemy') {
      const folder = enemySpriteFolder(stats);
      if (!folder) {
        return null;
      }
      const textureKey = pmdAnimationTextureKey('enemigos', folder, 'walk');
      if (!this.textures.exists(textureKey)) {
        return null;
      }
      const animKey = pmdAnimKey('enemigos', folder, 'walk', enemy.facing ?? 'down');
      return { textureKey, animKey: this.anims.exists(animKey) ? animKey : undefined };
    }
    const folder = enemySpriteFolder(stats, phaseForBoss(enemy));
    if (!folder) {
      return null;
    }
    const textureKey = pmdTextureKey('jefes', folder);
    return this.textures.exists(textureKey) ? { textureKey } : null;
  }

  /** Detecta muertes de cualquier origen y reproduce Faint una sola vez. */
  private syncCombatDeaths(): void {
    for (const enemy of this.combat.enemies) {
      if (enemy.alive) {
        this.knownAlive.add(enemy.id);
        continue;
      }
      if (!this.knownAlive.delete(enemy.id)) {
        continue;
      }
      const sprite = this.combatSprites.get(enemy.id);
      if (sprite) {
        sprite.destroy();
        this.combatSprites.delete(enemy.id);
      }
      this.spawnFaintSprite(enemy);
    }
  }

  /** Reproduce Faint una vez sobre la celda donde cayó un enemigo. */
  private spawnFaintSprite(enemy: Combatant): void {
    if (enemy.kind !== 'enemy') {
      return;
    }
    const folder = enemySpriteFolder(getEnemyStats(enemy.variant));
    if (!folder) {
      return;
    }
    const textureKey = pmdAnimationTextureKey('enemigos', folder, 'faint');
    const animKey = pmdAnimKey('enemigos', folder, 'faint', enemy.facing ?? 'down');
    if (!this.textures.exists(textureKey) || !this.anims.exists(animKey)) {
      return;
    }
    const center = cellCenter(this.view, enemy);
    const radius = Math.max(4, enemy.radius * this.view.tileSize * ENEMY_VISUAL_SCALE);
    const sprite = this.add.sprite(center.x, center.y, textureKey).setDepth(4);
    fitPmdImage(sprite, radius * 2);
    sprite.play(animKey);
    this.faintSprites.add(sprite);
    sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      this.faintSprites.delete(sprite);
      sprite.destroy();
    });
  }

  private clearCombatSprites(): void {
    for (const sprite of this.combatSprites.values()) {
      sprite.destroy();
    }
    this.combatSprites.clear();
    this.knownAlive.clear();
    for (const sprite of this.faintSprites) {
      sprite.destroy();
    }
    this.faintSprites.clear();
  }

  private lootState(): RoomLootState {
    if (this.cachedRoomLoot?.key === this.cachedRoomKey) {
      return this.cachedRoomLoot;
    }
    const key = roomKey(this.floorIndex, this.floor.layout.rooms[this.currentRoom]!.id);
    this.cachedRoomKey = key;
    this.cachedRoomLoot = getRoomLoot(this.run, key);
    return this.cachedRoomLoot;
  }

  private createPlayer(): void {
    const spawn = cellCenter(this.view, resolveSpawn(this.view));
    // Sombra elíptica acorde al sprite, justo bajo los pies.
    const shadow = this.add.ellipse(
      0,
      PLAYER_RADIUS * 0.9,
      PLAYER_RADIUS * 3,
      PLAYER_RADIUS * 1.2,
      0x000000,
      0.32,
    );
    const sprite = addPmdSprite(
      this,
      'personajes',
      'pichu',
      'idle',
      0,
      0,
      PLAYER_SPRITE_SIZE,
    );
    this.playerSprite = sprite ?? undefined;
    this.playerIdleSince = this.time.now;
    this.playerAnimLockUntil = 0;
    const children: Phaser.GameObjects.GameObject[] = [shadow];
    if (sprite) {
      children.push(sprite);
    } else {
      children.push(
        this.add.circle(0, 0, PLAYER_RADIUS, 0xd8e6c8),
        this.add.circle(-2, -1, 1.3, 0x101810),
        this.add.circle(2, -1, 1.3, 0x101810),
      );
    }
    this.player = this.add.container(spawn.x, spawn.y, children).setDepth(5);
  }

  /** Reproduce una animación PMD del jugador; `force` reinicia las de un solo disparo. */
  private playPlayerAnimation(animation: string, direction?: PmdDirection, force = false): void {
    const sprite = this.playerSprite;
    if (!sprite || !this.scene.isActive()) {
      return;
    }
    const key = pmdAnimKey('personajes', 'pichu', animation, direction);
    if (!this.anims.exists(key)) {
      return;
    }
    if (!force && sprite.anims.currentAnim?.key === key && sprite.anims.isPlaying) {
      return;
    }
    if (force) {
      sprite.anims.stop();
    }
    sprite.play(key);
  }

  private createHud(): void {
    this.hudView = new GameHud(this);
  }

  /** Jefe vivo de la sala actual, usado por la barra superior del HUD. */
  private activeBoss(): Combatant | undefined {
    return this.combat.enemies.find((enemy) => enemy.kind === 'boss' && enemy.alive);
  }

  /** Avisos temporales: dejan de ocupar la pantalla a los 2,4 s. */
  private showNotice(kind: 'reward' | 'pickup' | 'item', text: string): void {
    if (kind === 'reward') {
      this.rewardNotice = text;
    } else if (kind === 'item') {
      this.announcementNotice = text;
    } else {
      this.pickupNotice = text;
    }
    this.noticeTimer?.remove();
    this.noticeTimer = this.time.delayedCall(2400, () => {
      this.rewardNotice = '';
      this.pickupNotice = '';
      this.announcementNotice = '';
      this.noticeTimer = undefined;
      this.updateHud();
    });
    this.updateHud();
  }

  private clearNotice(): void {
    this.noticeTimer?.remove();
    this.noticeTimer = undefined;
    this.rewardNotice = '';
    this.pickupNotice = '';
    this.announcementNotice = '';
  }

  private updateHud(): void {
    const notice = `${this.rewardNotice}${this.pickupNotice}`.replace(/^ · /, '');
    const boss = this.activeBoss();
    const bossName = boss ? getEnemyStats(boss.variant).name : '';
    const settings = this.settings.readCached();

    this.hudView.update({
      health: this.run.health,
      charges: this.run.activeCharges,
      maxCharges: ACTIVE_CHARGE_MAX,
      bombs: this.run.bombs,
      coins: this.run.coins,
      keys: this.run.keys,
      cards: this.run.cards,
      trinket: this.run.trinket,
      hard: this.run.hard,
      activeCam: this.activeCamEnabled,
      elapsedMs: this.run.elapsedMs,
      score: this.run.score,
      floor: this.floorIndex,
      notice,
      announcement: this.announcementNotice,
      foundHud: settings.foundHud,
      stats: this.run.stats,
      items: this.run.items,
      showItems: settings.extraHud,
      minimap: this.minimapCells(),
      boss: boss
        ? {
            name:
              phaseForBoss(boss) === 'school' ? `${bossName} · CARDUMEN` : bossName,
            hp: boss.hp,
            maxHp: boss.maxHp,
          }
        : null,
    });
  }

  /** Visitadas, reveladas por puerta y ocultas; con centro real de sala grande. */
  private minimapCells(): MinimapCell[] {
    const rooms = this.floor.layout.rooms;
    const visitedKey = [...this.visitedRooms].sort((a, b) => a - b).join(',');
    const secretsKey = [...this.run.revealedSecrets].sort().join(',');
    const key = `${this.floorIndex}|${this.currentRoom}|${visitedKey}|${secretsKey}`;
    if (this.cachedMinimap?.key === key) {
      return this.cachedMinimap.cells;
    }
    if (import.meta.env.DEV) {
      this.minimapRebuilds += 1;
    }

    const indexByCell = this.minimapIndex ?? roomIndexByCell(rooms);
    this.minimapIndex = indexByCell;
    const revealed = revealedRooms(rooms, this.visitedRooms, indexByCell);
    const cells: MinimapCell[] = rooms.map((room, index) => {
      const center = roomCenter(room);
      const visited = this.visitedRooms.has(index);
      return {
        x: center.x,
        y: center.y,
        visited,
        revealed: revealed.has(index),
        current: index === this.currentRoom,
        icon: visited ? specialRoomIcon(this.floor.instances[index]?.special ?? 'normal') : null,
        links: roomLinks(room, indexByCell),
      };
    });

    this.cachedMinimap = { key, cells };
    return cells;
  }

  private setupCamera(): void {
    const camera = this.cameras.main;
    camera.stopFollow();
    this.camLead = { x: 0, y: 0 };
    camera.setFollowOffset(0, 0);
    if (this.view.followCamera && this.player) {
      camera.setBounds(this.view.offsetX, this.view.offsetY, this.view.widthPx, this.view.heightPx);
      camera.startFollow(this.player, true, 0.18, 0.18);
      camera.centerOn(this.player.x, this.player.y);
    } else {
      camera.setBounds(0, 0, GAME_WIDTH, GAME_HEIGHT);
      camera.setScroll(0, 0);
    }
    camera.setRoundPixels(true);
  }

  // ---------------------------------------------------------------- input

  private bindInput(): void {
    this.wasd = this.input.keyboard?.addKeys({
      w: 'W',
      a: 'A',
      s: 'S',
      d: 'D',
    }) as Record<'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key> | undefined;

    this.fireKeys = this.input.keyboard?.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.UP,
      down: Phaser.Input.Keyboard.KeyCodes.DOWN,
      left: Phaser.Input.Keyboard.KeyCodes.LEFT,
      right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
    }) as Record<keyof FireKeyState, Phaser.Input.Keyboard.Key> | undefined;

    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      // Debug de desarrollo: en la run normal el piso solo cambia con escalera.
      const debugFloor = DEBUG_FLOOR_KEYS[event.code];
      if (import.meta.env.DEV && event.shiftKey && debugFloor !== undefined) {
        this.visitedRooms.clear();
        this.run.revealedSecrets.clear();
        this.enterFloor(debugFloor);
      }
      // Evita el scroll de la página; el disparo se resuelve en update() con Key.isDown.
      if (
        event.code === 'ArrowUp' ||
        event.code === 'ArrowDown' ||
        event.code === 'ArrowLeft' ||
        event.code === 'ArrowRight' ||
        event.code === 'Space' ||
        event.code === 'Tab'
      ) {
        event.preventDefault();
      }
    });

    this.input.keyboard?.on('keydown-SPACE', (event: KeyboardEvent) => {
      if (!event.repeat) {
        this.useActive();
      }
    });
    this.input.keyboard?.on('keydown-E', (event: KeyboardEvent) => {
      if (!event.repeat) {
        this.useBomb();
      }
    });
    this.input.keyboard?.on('keydown-Q', (event: KeyboardEvent) => {
      if (!event.repeat) {
        this.useCard();
      }
    });
    this.input.keyboard?.on('keydown-ESC', () => this.openPause());
    this.input.keyboard?.on('keydown-TAB', (event: KeyboardEvent) => {
      if (!event.repeat) {
        this.openMap();
      }
    });
  }

  private floorName(): string {
    return FLOOR_NAMES[this.floorIndex - 1] ?? FLOOR_NAMES[0]!;
  }

  /** Mapa ampliado translúcido: la partida sigue activa mientras está abierto. */
  private openMap(): void {
    if (this.mapOpen) {
      return;
    }
    this.mapOpen = true;
    this.mapRefreshMs = 0;
    this.scene.launch(SCENE_KEYS.Map, {
      cells: this.minimapCells(),
      floorName: this.floorName(),
      floor: this.floorIndex,
      elapsedMs: this.run.elapsedMs,
      score: this.run.score,
      slot: this.slot,
    });
  }

  public closeMap(): void {
    this.mapOpen = false;
    this.mapRefreshMs = 0;
  }

  /** Abre el menú de pausa sin perder el estado de la partida. */
  private openPause(): void {
    this.saveRun();
    this.scene.pause();
    this.scene.launch(SCENE_KEYS.Pause, {
      slot: this.slot,
      mode: this.mode,
      character: this.character,
      difficulty: this.difficulty,
      seed: this.seed,
      floor: this.floorIndex,
      floorName: this.floorName(),
      room: this.currentRoom + 1,
      roomCount: this.floor.layout.rooms.length,
      elapsedMs: this.run.elapsedMs,
      score: this.run.score,
      stats: { ...this.run.stats },
      items: [...this.run.items],
      bombs: this.run.bombs,
      coins: this.run.coins,
      keys: this.run.keys,
      cards: this.run.cards,
    });
  }

  private fire(direction: Point = this.facing): void {
    const projectile = fireProjectile(this.run, this.combat, this.playerCell(), direction);
    if (projectile) {
      this.shotDirection = { ...direction };
      this.playPlayerAnimation('shock', pmdDirectionFromPoint(direction), true);
      this.playerAnimLockUntil = this.time.now + 340;
      // El proyectil se dibuja al final de applyCombatUpdate(), en este mismo frame.
    }
  }

  private useBomb(): void {
    if (this.pendingBomb) {
      return;
    }
    if (!placeBomb(this.run, this.combat)) {
      return;
    }
    const origin = this.playerCell();
    const cell = { x: Math.round(origin.x), y: Math.round(origin.y) };
    this.pendingBomb = {
      x: cell.x,
      y: cell.y,
      roomKey: this.cachedRoomKey,
      plantedAt: this.time.now,
    };
    this.showNotice('reward', ' · BOMBA PLANTADA');
    this.redrawDynamic();
    this.updateHud();
    this.saveRun();
    this.bombTimer = this.time.delayedCall(BOMB_FUSE_MS, () =>
      this.detonateBomb(cell, this.cachedRoomKey),
    );
  }

  private cancelPendingBomb(): void {
    this.bombTimer?.remove(false);
    this.bombTimer = undefined;
    this.pendingBomb = null;
  }

  /** Detona la bomba plantada: daño, rocas, recompensas y salas secretas. */
  private detonateBomb(cell: Point, bombRoomKey: string): void {
    const pending = this.pendingBomb;
    this.pendingBomb = null;
    this.bombTimer = undefined;
    if (
      !pending ||
      pending.roomKey !== bombRoomKey ||
      bombRoomKey !== this.cachedRoomKey ||
      this.runOver
    ) {
      return;
    }

    const explosion = explodeBomb(this.run, this.combat, cell, {
      rocks: this.view.entities
        .filter((entity) => entity.type === 'rock')
        .map((entity) => ({ id: entity.id, x: entity.x, y: entity.y })),
      roomCells: this.floor.layout.rooms[this.currentRoom]!.cells,
      secretCells: this.floor.layout.specials.map((special) => special.cell),
      revealedSecrets: this.run.revealedSecrets,
    });
    const rewards = revealBombRewards(this.run, this.combat);
    const secrets = this.openRevealedSecrets(explosion.revealedSecretCells);
    if (explosion.brokenRockIds.length > 0) {
      breakRocks(this.view, new Set(explosion.brokenRockIds));
    }
    this.explosionFx = { cells: explosion.cells, until: this.time.now + EXPLOSION_FX_MS };

    const parts: string[] = [];
    if (rewards > 0) {
      parts.push(`+${rewards} RECOMPENSA(S)`);
    }
    if (explosion.enemyIds.length > 0) {
      explosion.enemyIds.forEach((id) => {
        const enemy = this.combat.enemies.find((candidate) => candidate.id === id);
        this.run.score += killScore(enemy?.kind ?? 'enemy');
      });
      parts.push(`${explosion.enemyIds.length} ENEMIGO(S)`);
    }
    if (explosion.brokenRockIds.length > 0) {
      parts.push(`${explosion.brokenRockIds.length} ROCA(S)`);
    }
    if (secrets > 0) {
      parts.push('SALA SECRETA');
    }
    this.showNotice('reward', parts.length > 0 ? ` · ${parts.join(' / ')}` : '');
    this.drawRoom();
    this.redrawDynamic();
    this.updateHud();
    this.saveRun();
  }

  /** Abre en el grafo y en las vistas las secretas alcanzadas por la bomba. */
  private openRevealedSecrets(cells: readonly Point[]): number {
    if (cells.length === 0) {
      return 0;
    }
    const library = loadBundledRoomLibrary();
    let opened = 0;
    for (const cell of cells) {
      const special = this.floor.layout.specials.find(
        (candidate) => candidate.cell.x === cell.x && candidate.cell.y === cell.y,
      );
      if (!special || special.roomId === undefined) {
        continue;
      }
      const reveal = revealSecretRoom(this.floor, special.roomId);
      if (!reveal) {
        continue;
      }
      this.views[reveal.roomIndex] = this.buildRoomView(reveal.roomIndex, library);
      this.views[reveal.parentIndex] = this.buildRoomView(reveal.parentIndex, library);
      this.restoreViewRocks(reveal.roomIndex);
      this.restoreViewRocks(reveal.parentIndex);
      opened += 1;
    }
    if (opened > 0) {
      this.view = this.views[this.currentRoom]!;
      this.cachedMinimap = undefined;
    }
    return opened;
  }

  /** Reaplica rocas e hierba ya destruidas al reconstruir una vista. */
  private restoreViewRocks(position: number): void {
    const view = this.views[position];
    const room = this.floor.layout.rooms[position];
    if (!view || !room) {
      return;
    }
    const key = roomKey(this.floorIndex, room.id);
    breakRocks(view, new Set(this.run.brokenRocks.get(key) ?? []));
    breakTallGrass(view, new Set(this.run.brokenGrass.get(key) ?? []));
  }

  private useActive(): void {
    const result = useActiveItem(this.run, this.combat);
    this.showNotice('reward', ` · ${result.message}`);
    if (result.ok) {
      this.drawRoom();
      this.saveRun();
    }
  }

  private useCard(): void {
    const result = useCard(this.run, this.combat);
    this.showNotice('reward', ` · ${result.message}`);
    if (result.ok) {
      this.drawRoom();
      this.saveRun();
    }
  }

  private playerCell(): Point {
    const player = this.player;
    if (!player) {
      return { x: 0, y: 0 };
    }
    return {
      x: (player.x - this.view.offsetX) / this.view.tileSize - 0.5,
      y: (player.y - this.view.offsetY) / this.view.tileSize - 0.5,
    };
  }

  update(_time: number, delta: number): void {
    if (!this.player || this.runOver) {
      return;
    }

    // El reloj corre mientras la escena esté activa; la pausa detiene update().
    this.run.elapsedMs += Math.min(delta, 100);
    this.hudRefreshMs += delta;
    if (this.hudRefreshMs >= HUD_REFRESH_MS) {
      this.hudRefreshMs = 0;
      this.updateHud();
    }

    let dx = 0;
    let dy = 0;
    if (this.wasd?.a.isDown) {
      dx -= 1;
    }
    if (this.wasd?.d.isDown) {
      dx += 1;
    }
    if (this.wasd?.w.isDown) {
      dy -= 1;
    }
    if (this.wasd?.s.isDown) {
      dy += 1;
    }
    const moving = dx !== 0 || dy !== 0;
    if (moving) {
      const length = Math.hypot(dx, dy);
      this.facing = { x: dx / length, y: dy / length };
      this.playerFacing =
        dx !== 0 ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      this.playerIdleSince = this.time.now;
      const step = (speedToMoveSpeedPx(this.run.stats.speed) * delta) / 1000;
      let x = this.player.x;
      let y = this.player.y;
      if (this.canOccupy(x + (dx / length) * step, y)) {
        x += (dx / length) * step;
      }
      if (this.canOccupy(x, y + (dy / length) * step)) {
        y += (dy / length) * step;
      }
      this.player.setPosition(x, y);
      if (this.time.now >= this.playerAnimLockUntil) {
        this.playPlayerAnimation('walk', this.playerFacing);
      }
    } else if (this.time.now >= this.playerAnimLockUntil) {
      // Quieto: primero idle y, tras un rato, la animación de sueño.
      const asleep = this.time.now - this.playerIdleSince >= PLAYER_SLEEP_AFTER_MS;
      this.playPlayerAnimation(asleep ? 'sleep' : 'idle');
    }

    // Un disparo como máximo por frame; la cadencia decide la tasa real.
    const direction = resolveFireDirection({
      up: this.fireKeys?.up.isDown ?? false,
      down: this.fireKeys?.down.isDown ?? false,
      left: this.fireKeys?.left.isDown ?? false,
      right: this.fireKeys?.right.isDown ?? false,
    });
    if (direction) {
      this.fire(direction);
    }

    const result = this.applyCombatUpdate(delta);
    if (result.playerDead || totalHealth(this.run.health) === 0) {
      this.die();
      return;
    }
    if (result.damageTaken > 0 || result.roomCleared) {
      this.saveRun();
    }
    this.openChests();
    this.collectLoot();
    this.collectChestItems();
    this.collectPedestal();
    this.collectPlacedPedestals();
    this.updateActiveCam(delta);
    this.checkStairs();
    if (this.runOver) {
      return;
    }
    this.checkDoor();
    if (this.mapOpen) {
      this.mapRefreshMs += delta;
      if (this.mapRefreshMs >= HUD_REFRESH_MS) {
        this.mapRefreshMs = 0;
        const map = this.scene.get(SCENE_KEYS.Map) as
          | {
              refresh?: (
                cells: MinimapCell[],
                floorName: string,
                elapsedMs?: number,
                score?: number,
              ) => void;
            }
          | undefined;
        map?.refresh?.(
          this.minimapCells(),
          this.floorName(),
          this.run.elapsedMs,
          this.run.score,
        );
        if (import.meta.env.DEV) {
          this.mapRefreshes += 1;
        }
      }
    }
  }

  /** Abre los cofres cerrados que el jugador toca y reparte su botín. */
  private openChests(): void {
    if (!this.player) {
      return;
    }
    const room = this.lootState();
    const here = this.playerCell();
    for (const pickup of [...room.loot]) {
      if (pickup.type !== 'chest' || pickup.opened || pickup.collected) {
        continue;
      }
      if (Math.hypot(here.x - pickup.x, here.y - pickup.y) > CHEST_OPEN_RADIUS) {
        continue;
      }

      let drops: ChestDropType[] = [];
      let itemId: string | undefined;
      const definition = getChest(pickup.chestType);
      if (definition) {
        const result = openChest(
          definition,
          this.run,
          chestRng(this.seed, this.cachedRoomKey, pickup.id),
          { unlockedIds: this.unlockedIds },
        );
        drops = result.drops;
        itemId = result.itemId;
      } else {
        // Cofres guardados antes de existir el catálogo: respetan su contenido.
        drops =
          pickup.content && pickup.content !== 'chest' ? [pickup.content] : ['coin'];
      }

      pickup.opened = true;
      if (itemId) {
        pickup.itemId = itemId;
        // Reserva el objeto para que otro pedestal o cofre no lo repita.
        this.run.pedestals.set(`${this.cachedRoomKey}:chest:${pickup.id}`, itemId);
      }

      const cells = this.chestDropCells(pickup, drops.length);
      drops.forEach((type, index) => {
        const cell = cells[index] ?? { x: pickup.x, y: pickup.y };
        room.loot.push({
          id: `${pickup.id}:drop-${index}`,
          type,
          x: cell.x,
          y: cell.y,
          collected: false,
        });
      });

      const item = itemId ? getItem(itemId) : null;
      const label = item ? item.name.toUpperCase() : null;
      this.showNotice(
        'reward',
        ` · COFRE: ${label ?? drops.map((type) => LOOT_LABELS[type]).join('/')}`,
      );
      this.drawRoom();
      this.redrawDynamic();
      this.updateHud();
      this.saveRun();
    }
  }

  /** Celdas libres alrededor del cofre donde caen sus pickups. */
  private chestDropCells(chest: LootPickup, count: number): Point[] {
    const room = this.lootState();
    const candidates: Point[] = [];
    for (let radius = 1; radius <= 2; radius += 1) {
      for (let dy = -radius; dy <= radius; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) {
            continue;
          }
          const x = chest.x + dx;
          const y = chest.y + dy;
          if (!isWalkable(this.view, x, y)) {
            continue;
          }
          if (room.loot.some((pickup) => !pickup.collected && pickup.x === x && pickup.y === y)) {
            continue;
          }
          candidates.push({ x, y });
        }
      }
    }

    const rng = chestRng(this.seed, this.cachedRoomKey, `${chest.id}:drops`);
    const cells: Point[] = [];
    for (let index = 0; index < count; index += 1) {
      if (candidates.length === 0) {
        cells.push({ x: chest.x, y: chest.y });
        continue;
      }
      const chosen = rng.int(0, candidates.length - 1);
      cells.push(candidates.splice(chosen, 1)[0]!);
    }
    return cells;
  }

  /** Recoge el objeto que quedó encima de un cofre abierto. */
  private collectChestItems(): void {
    if (!this.player) {
      return;
    }
    const here = this.playerCell();
    for (const pickup of this.lootState().loot) {
      if (pickup.type !== 'chest' || !pickup.itemId) {
        continue;
      }
      const distance = Math.hypot(here.x - pickup.x, here.y - pickup.y);
      // Igual que el pedestal: si el cofre se abrió bajo el jugador, debe
      // alejarse antes de poder llevarse el objeto.
      if (!this.chestItemArmed.has(pickup.id)) {
        if (distance > 1.5) {
          this.chestItemArmed.add(pickup.id);
        }
        continue;
      }
      if (distance > 0.7) {
        continue;
      }

      const itemId = pickup.itemId;
      const result = applyItem(this.run, itemId);
      if (!result.ok) {
        continue;
      }
      this.run.items.push(itemId);
      const pendingKey = `${this.cachedRoomKey}:chest:${pickup.id}`;
      this.run.itemTaken.set(pendingKey, itemId);
      this.run.pedestals.delete(pendingKey);
      delete pickup.itemId;
      this.run.score += 100;
      const item = getItem(itemId);
      const title = (item?.name ?? itemId).toUpperCase();
      const detail = item?.description ?? describeItemById(itemId) ?? result.message;
      this.showNotice('item', `${title}\n${detail}`);
      this.drawRoom();
      this.redrawDynamic();
      this.updateHud();
      this.saveRun();
      return;
    }
  }

  /** Recoge el botín de sala al pasar por encima y actualiza el aviso del HUD. */
  private collectLoot(): void {
    const found = collectLootAt(this.run, this.lootState(), this.playerCell(), 0.6);
    if (found.length === 0) {
      return;
    }
    this.showNotice('pickup', ` · +${found.map((item) => item.label).join('/')}`);
    this.drawRoom();
    this.updateHud();
  }

  /** Recoge el pedestal de tesoro al pasar por encima y actualiza el inventario. */
  private collectPedestal(): void {
    const itemId = this.pedestalItemId();
    if (!itemId || !this.player) {
      return;
    }
    const center = this.pedestalCell();
    const here = this.playerCell();
    const distance = Math.hypot(here.x - center.x, here.y - center.y);
    // Si el jugador aparece sobre el pedestal, debe alejarse antes de poder
    // recogerlo: así puede verlo y decidir acercarse en vez de recogerlo solo.
    if (!this.pedestalArmed) {
      if (distance > 1.5) {
        this.pedestalArmed = true;
      }
      return;
    }
    if (distance > 0.7) {
      return;
    }
    const result = applyItem(this.run, itemId);
    if (!result.ok) {
      return;
    }
    const key = roomKey(this.floorIndex, this.floor.layout.rooms[this.currentRoom]!.id);
    this.run.itemTaken.set(key, itemId);
    this.run.items.push(itemId);
    this.run.pedestals.delete(key);
    this.run.score += 100;
    const item = getItem(itemId);
    const title = (item?.name ?? itemId).toUpperCase();
    const detail = item?.description ?? describeItemById(itemId) ?? result.message;
    this.showNotice('item', `${title}\n${detail}`);
    this.drawRoom();
    this.redrawDynamic();
    this.updateHud();
    this.saveRun();
  }

  /** Recoge un pedestal colocado en la plantilla al pasar por encima. */
  private collectPlacedPedestals(): void {
    if (!this.player) {
      return;
    }
    const key = roomKey(this.floorIndex, this.floor.layout.rooms[this.currentRoom]!.id);
    const here = this.playerCell();
    for (const entity of this.view.entities) {
      if (!this.isPlacedPedestal(entity)) {
        continue;
      }
      const pedestalKey = `${key}:${entity.sourceId}`;
      const itemId = this.run.pedestals.get(pedestalKey);
      if (!itemId) {
        continue;
      }
      if (Math.hypot(here.x - entity.x, here.y - entity.y) > 0.7) {
        continue;
      }
      const result = applyItem(this.run, itemId);
      if (!result.ok) {
        continue;
      }
      this.run.itemTaken.set(pedestalKey, itemId);
      this.run.items.push(itemId);
      this.run.pedestals.delete(pedestalKey);
      this.run.score += 100;
      const item = getItem(itemId);
      const title = (item?.name ?? itemId).toUpperCase();
      const detail = item?.description ?? describeItemById(itemId) ?? result.message;
      this.showNotice('item', `${title}\n${detail}`);
      this.drawRoom();
      this.redrawDynamic();
      this.updateHud();
      this.saveRun();
      return;
    }
  }

  /** Desplaza la cámara hacia el último disparo solo en salas grandes y si está activada. */
  private updateActiveCam(delta: number): void {
    const camera = this.cameras.main;
    const target = activeCamTarget(this.shotDirection ?? { x: 0, y: 0 }, {
      enabled: this.activeCamEnabled,
      largeRoom: this.view.followCamera,
      leadPx: ACTIVE_CAM_LEAD_PX,
    });
    this.camLead = approachCamera(this.camLead, target, (ACTIVE_CAM_SPEED_PX * delta) / 1000);
    // Phaser resta el offset al objetivo seguido: negarlo adelanta la vista.
    camera.setFollowOffset(-this.camLead.x, -this.camLead.y);
  }

  private applyCombatUpdate(delta: number) {
    // Una sola búsqueda de jefe: el mismo objeto se observa tras el update.
    const bossBefore = this.activeBoss();
    const bossHpBefore = bossBefore?.hp ?? 0;
    const enemies = this.combat.enemies;
    const aliveBefore = this.aliveBefore;
    if (aliveBefore.length !== enemies.length) {
      aliveBefore.length = enemies.length;
    }
    for (let index = 0; index < enemies.length; index += 1) {
      aliveBefore[index] = enemies[index]!.alive;
    }

    const player = this.player;
    const playerPoint = this.combatPlayer;
    playerPoint.x = player
      ? (player.x - this.view.offsetX) / this.view.tileSize - 0.5
      : 0;
    playerPoint.y = player
      ? (player.y - this.view.offsetY) / this.view.tileSize - 0.5
      : 0;
    const rewardPoint = this.combatReward;
    rewardPoint.x = (this.view.size.width - 1) / 2;
    rewardPoint.y = (this.view.size.height - 1) / 2;

    const result = updateRoomCombat(this.run, this.combat, {
      deltaMs: delta,
      player: playerPoint,
      isWalkable: (x, y) => this.isCombatWalkable(x, y),
      chargeReward: this.instance.activeCharges,
      seed: this.seed,
      floor: this.floorIndex,
      rewardPosition: rewardPoint,
      lootEnabled: this.instance.special !== 'boss',
      tallGrass: this.view.entities
        .filter((entity) => entity.type === 'tallGrass')
        .map((entity) => ({ id: entity.id, x: entity.x, y: entity.y })),
    });
    if (result.brokenGrassIds.length > 0) {
      breakTallGrass(this.view, new Set(result.brokenGrassIds));
      const drops = result.grassDrops.map((type) => LOOT_LABELS[type]).join('/');
      this.showNotice('reward', drops.length > 0 ? ` · HIERBA: ${drops}` : ' · HIERBA CORTADA');
    }
    if (result.roomCleared && this.instance.special === 'boss') {
      this.ensurePedestal(this.cachedRoomKey);
    }
    // La puntuación se deriva de los combatientes que acaban de morir.
    for (let index = 0; index < enemies.length; index += 1) {
      if (aliveBefore[index] && !enemies[index]!.alive) {
        this.run.score += killScore(enemies[index]!.kind);
      }
    }
    if (result.roomCleared) {
      this.run.score += 50;
    }
    if (result.loot) {
      this.showNotice('reward', ` - BOTIN: ${LOOT_LABELS[result.loot.type]}`);
    }
    if (result.damageTaken > 0 && !result.playerDead) {
      this.playPlayerAnimation('hurt', this.playerFacing, true);
      this.playerAnimLockUntil = this.time.now + 400;
    }
    const bossHpAfter = bossBefore?.alive ? bossBefore.hp : 0;
    if (
      result.roomCleared ||
      result.chargesGained > 0 ||
      result.damageTaken > 0 ||
      result.loot ||
      result.brokenGrassIds.length > 0 ||
      bossHpAfter !== bossHpBefore
    ) {
      this.drawRoom();
      this.updateHud();
    }
    this.redrawDynamic();
    return result;
  }

  private isCombatWalkable(x: number, y: number): boolean {
    if (isWalkable(this.view, x, y)) {
      return true;
    }
    const door = doorAt(this.view, x, y);
    return (
      door !== null &&
      canExitRoom(this.combat) &&
      this.neighborForConnection(doorConnectionKey(door.direction, door.slot)) !== null
    );
  }

  private canOccupy(x: number, y: number): boolean {
    const halfWidth = PLAYER_HITBOX.width / 2;
    const halfHeight = PLAYER_HITBOX.height / 2;
    const samples = [
      { x, y },
      { x: x - halfWidth, y: y - halfHeight },
      { x: x + halfWidth, y: y - halfHeight },
      { x: x - halfWidth, y: y + halfHeight },
      { x: x + halfWidth, y: y + halfHeight },
    ];
    return samples.every((sample) => {
      const cell = worldToCell(this.view, sample);
      if (isWalkable(this.view, cell.x, cell.y)) {
        return true;
      }
      const door = doorAt(this.view, cell.x, cell.y);
      return (
        door !== null &&
      canExitRoom(this.combat) &&
      this.neighborForConnection(doorConnectionKey(door.direction, door.slot)) !== null
      );
    });
  }

  /** Al pisar la escalera del jefe se desciende de piso o se gana la run. */
  private checkStairs(): void {
    if (!this.player || !this.stairsActive()) {
      return;
    }
    if (!onStairs(this.playerCell(), stairsCell(this.view.size))) {
      return;
    }
    this.descend();
  }

  private descend(): void {
    if (this.floorIndex < FLOOR_COUNT) {
      // El mapa es por piso: al bajar se reinicia la exploración para no heredar
      // salas visitadas ni secretas reveladas del piso anterior.
      this.visitedRooms.clear();
      this.run.revealedSecrets.clear();
      this.enterFloor((this.floorIndex + 1) as FloorIndex);
      return;
    }
    this.win();
  }

  private win(): void {
    this.closeMap();
    this.runOver = true;
    this.slotService.clear(this.slot);
    this.scene.pause();
    this.scene.launch(SCENE_KEYS.Victory, this.runEndData());
  }

  private checkDoor(): void {
    if (!this.player || !canExitRoom(this.combat)) {
      return;
    }
    const cell = worldToCell(this.view, { x: this.player.x, y: this.player.y });
    const door = doorAt(this.view, cell.x, cell.y);
    if (!door) {
      return;
    }
    const key = doorConnectionKey(door.direction, door.slot);
    const route = this.instance.connectionRoutes[key];
    if (!route || route.room === this.currentRoom) {
      return;
    }
    this.changeRoom(route.room, route);
  }

  /** Dos puertas del mismo borde pueden llevar a salas distintas: decide la banda. */
  private neighborForConnection(key: string): number | null {
    return this.instance.connectionRoutes[key]?.room ?? null;
  }

  private changeRoom(nextRoom: number, route: RoomConnectionRoute): void {
    const target = this.floor.layout.rooms[nextRoom]!;
    const needsKey =
      this.floorIndex === 2 && target.special === 'treasure' && !this.visitedRooms.has(nextRoom);
    if (needsKey && this.run.keys <= 0) {
      this.showNotice('reward', 'NECESITAS UNA LLAVE');
      return;
    }
    if (needsKey) {
      this.run.keys -= 1;
    }
    this.currentRoom = nextRoom;
    this.view = this.views[nextRoom]!;

    const targetDirection = route.targetKey.split(':')[0] as DungeonDirection;
    const matching = this.view.doors[targetDirection].filter(
      (slot) => slot.allowed && doorConnectionKey(targetDirection, slot) === route.targetKey,
    );
    const allowed = this.view.doors[targetDirection].filter((slot) => slot.allowed);
    const edge =
      targetDirection === 'up' || targetDirection === 'down'
        ? this.view.size.width
        : this.view.size.height;
    const entry = innerDoorCell(
      this.view,
      targetDirection,
      (matching[0] ?? allowed[0])?.index ?? Math.floor(edge / 2),
    );
    this.enterRoom();

    const position = cellCenter(this.view, entry);
    this.player?.setPosition(position.x, position.y);
    this.setupCamera();
  }

  /** Muerte explícita: invalida la partida y entrega el control a DeathScene. */
  private die(): void {
    if (this.runOver) {
      return;
    }
    this.closeMap();
    this.runOver = true;
    this.slotService.clear(this.slot);
    // La derrota se muestra antes de entregar el control a DeathScene.
    this.playPlayerAnimation('faint', undefined, true);
    this.time.delayedCall(620, () => {
      this.scene.pause();
      this.scene.launch(SCENE_KEYS.Death, this.runEndData());
    });
  }

  /** Datos compartidos por las pantallas de derrota y victoria. */
  private runEndData() {
    return {
      slot: this.slot,
      seed: this.seed,
      floor: this.floorIndex,
      room: this.currentRoom + 1,
      roomCount: this.floor.layout.rooms.length,
      character: this.character,
      difficulty: this.difficulty,
      elapsedMs: this.run.elapsedMs,
      score: this.run.score,
      stats: { ...this.run.stats },
      health: { ...this.run.health },
      bombs: this.run.bombs,
      coins: this.run.coins,
      keys: this.run.keys,
      cards: this.run.cards,
      activeCharges: this.run.activeCharges,
      items: [...this.run.items],
    };
  }
}
