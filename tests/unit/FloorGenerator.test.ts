import { describe, expect, it } from 'vitest';
import { combatSpawns } from '@back/core/combat/RoomCombat';
import {
  FLOOR_HEIGHT,
  FLOOR_WIDTH,
  generateFirstTwoFloors,
  generateFloor,
  generateRunFloors,
  revealSecretRoom,
  roomConnectionKey,
  ROOM_BLOCKS,
} from '@back/core/dungeon/FloorGenerator';
import {
  DUNGEON_GRID_SIZE,
  generateDungeonLayout,
} from '@back/core/dungeon/DungeonLayoutGenerator';
import {
  FLOOR_COUNT,
  isSolid,
  type FloorModel,
  type Position,
} from '@back/core/dungeon/types';
import { loadBundledRoomLibrary } from '@back/core/rooms/bundledRooms';
import {
  createRoomView,
  doorConnectionKey,
  templateConnectionKeys,
} from '@back/core/rooms/RoomView';
import type { DoorDirection } from '@back/core/rooms/types';
import { GAME_HEIGHT, GAME_WIDTH } from '@back/config/constants';

function reachableFrom(model: FloorModel): Set<string> {
  const seen = new Set<string>();
  const queue: Position[] = [model.spawn];

  while (queue.length > 0) {
    const pos = queue.shift()!;
    const key = `${pos.x},${pos.y}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);

    for (const dir of [
      { dx: 1, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: 0, dy: -1 },
    ]) {
      const x = pos.x + dir.dx;
      const y = pos.y + dir.dy;
      if (x < 0 || y < 0 || x >= FLOOR_WIDTH || y >= FLOOR_HEIGHT) {
        continue;
      }
      if (!isSolid(model.tiles[y]![x]!)) {
        queue.push({ x, y });
      }
    }
  }

  return seen;
}

describe('FloorGenerator', () => {
  it('genera dos pisos deterministas con la misma seed', () => {
    const first = generateFirstTwoFloors(2026);
    const second = generateFirstTwoFloors(2026);

    expect(first).toHaveLength(2);
    expect(first.map((floor) => floor.index)).toEqual([1, 2]);
    expect(first[0]?.tiles).toEqual(second[0]?.tiles);
    expect(first[1]?.tiles).toEqual(second[1]?.tiles);
    expect(first[0]?.tiles).not.toEqual(generateFloor(1, 2027).tiles);
  });

  it('el spawn es transitable y todas las salas son alcanzables', () => {
    for (const model of generateFirstTwoFloors(777)) {
      expect(isSolid(model.tiles[model.spawn.y]![model.spawn.x]!)).toBe(false);

      const reachable = reachableFrom(model);
      for (let index = 0; index < model.rooms.length; index += 1) {
        // Las secretas nacen ocultas y sin puerta: no son alcanzables aún.
        if (model.layout.rooms[index]?.hidden === true) {
          continue;
        }
        const room = model.rooms[index]!;
        const cx = room.x + Math.floor(room.width / 2);
        const cy = room.y + Math.floor(room.height / 2);
        expect(reachable.has(`${cx},${cy}`)).toBe(true);
      }
      expect(reachable.size).toBeGreaterThan(100);
    }
  });

  it('incluye hierba alta y rocas rompibles en ambos pisos', () => {
    const [floor1, floor2] = generateFirstTwoFloors(42);
    for (const model of [floor1, floor2]) {
      const tiles = model!.tiles.flat();
      expect(tiles).toContain('grass');
      expect(tiles).toContain('rock');
    }
    // El segundo piso es más rocoso.
    const rocks1 = floor1!.tiles.flat().filter((t) => t === 'rock').length;
    const rocks2 = floor2!.tiles.flat().filter((t) => t === 'rock').length;
    expect(rocks2).toBeGreaterThan(rocks1);
  });

  it('usa salas base de 14x14 bloques sobre una cuadrícula 13x13', () => {
    expect(ROOM_BLOCKS).toBe(14);
    expect(DUNGEON_GRID_SIZE).toBe(13);
    expect(FLOOR_WIDTH).toBe(DUNGEON_GRID_SIZE * ROOM_BLOCKS);
    expect(FLOOR_HEIGHT).toBe(DUNGEON_GRID_SIZE * ROOM_BLOCKS);

    const model = generateFloor(1, 2026);
    for (const room of model.layout.rooms) {
      for (const cell of room.cells) {
        expect(cell.x).toBeGreaterThanOrEqual(0);
        expect(cell.x).toBeLessThan(DUNGEON_GRID_SIZE);
        expect(cell.y).toBeGreaterThanOrEqual(0);
        expect(cell.y).toBeLessThan(DUNGEON_GRID_SIZE);
      }
    }
  });

  it('el cuadrante recortado de una L no se talla como suelo', () => {
    const cutoutOf = (cells: Position[]): Position | null => {
      const occupied = new Set(cells.map((cell) => `${cell.x},${cell.y}`));
      const xs = cells.map((cell) => cell.x);
      const ys = cells.map((cell) => cell.y);
      for (const y of [Math.min(...ys), Math.max(...ys)]) {
        for (const x of [Math.min(...xs), Math.max(...xs)]) {
          if (!occupied.has(`${x},${y}`)) {
            return { x, y };
          }
        }
      }
      return null;
    };

    let free: { seed: number; cutout: Position } | null = null;
    for (let seed = 1; seed <= 80 && !free; seed += 1) {
      const layout = generateDungeonLayout({ depth: 2, seed, difficulty: 'hard' });
      for (const room of layout.rooms.filter((item) => item.shape === 'L')) {
        const cutout = cutoutOf(room.cells);
        if (!cutout) {
          continue;
        }
        const taken =
          layout.rooms.some((item) =>
            item.cells.some((cell) => cell.x === cutout.x && cell.y === cutout.y),
          ) ||
          layout.specials.some(
            (special) => special.cell.x === cutout.x && special.cell.y === cutout.y,
          );
        if (!taken) {
          free = { seed, cutout };
          break;
        }
      }
    }
    expect(free).not.toBeNull();
    const found = free!;
    const model = generateFloor(2, found.seed, 'hard');
    expect(
      model.tiles[found.cutout.y * ROOM_BLOCKS + 7]![found.cutout.x * ROOM_BLOCKS + 7],
    ).toBe('wall');
  });

  it('la dificultad difícil genera más salas que la normal', () => {
    const normal = generateFloor(2, 1234, 'normal');
    const hard = generateFloor(2, 1234, 'hard');
    expect(hard.layout.targetRooms).toBeGreaterThan(normal.layout.targetRooms);
    expect(hard.layout.difficulty).toBe('hard');
    expect(normal.layout.difficulty).toBe('normal');
  });

  it('cada sala del layout se instancia con una plantilla válida', () => {
    const library = loadBundledRoomLibrary();
    for (const model of generateFirstTwoFloors(2026)) {
      const start = model.layout.rooms.findIndex((room) =>
        room.cells.some(
          (cell) => cell.x === model.layout.start.x && cell.y === model.layout.start.y,
        ),
      );
      expect(model.instances).toHaveLength(model.layout.rooms.length);
      model.instances.forEach((instance, index) => {
        const room = model.layout.rooms[index]!;
        expect(instance.roomId).toBe(room.id);
        expect(instance.special).toBe(index === start ? 'start' : room.special);
        expect(instance.shape).toBe(room.shape);
        expect(instance.rect).toEqual(model.rooms[index]);
        expect(library.find(instance.templateId)).toBeDefined();
        expect(instance.lockDoors).toBeTypeOf('boolean');
        if (index === start) {
          expect(instance.activeCharges).toBe(0);
        } else {
          expect(
            instance.activeCharges,
            `piso ${model.index} sala ${index} plantilla ${instance.templateId} tipo ${instance.special}`,
          ).toBeGreaterThan(0);
        }
      });
    }
  });

  it('las instancias solo declaran puertas permitidas por su plantilla', () => {
    const library = loadBundledRoomLibrary();
    for (const model of generateFirstTwoFloors(31337)) {
      for (const [index, instance] of model.instances.entries()) {
        const room = model.layout.rooms[index]!;
        expect(instance.connections).toHaveLength(room.doors.length);
        const template = library.find(instance.templateId)!;
        for (const connection of instance.connections) {
          const direction = connection.split(':')[0]! as keyof typeof template.doors;
          expect(template.doors[direction].some((slot) => slot.allowed)).toBe(true);
        }
      }
      const boss = model.instances.find((item) => item.special === 'boss')!;
      expect(boss.connections).toHaveLength(1);
    }
  });

  it('la sala inicial de cada piso es un punto seguro sin enemigos ni trampas', () => {
    for (const seed of [2026, 777]) {
      for (const model of generateFirstTwoFloors(seed)) {
        const start = model.layout.rooms.findIndex((room) =>
          room.cells.some(
            (cell) => cell.x === model.layout.start.x && cell.y === model.layout.start.y,
          ),
        );
        expect(start).toBeGreaterThanOrEqual(0);
        const instance = model.instances[start]!;
        expect(combatSpawns(instance.entities)).toEqual([]);
        expect(instance.lockDoors).toBe(false);
        expect(instance.activeCharges).toBe(0);
        expect(instance.special).toBe('start');
        expect(instance.templateId).toBe(
          model.index === 1 ? 'inicio-pradera-01' : 'inicio-sotobosque-01',
        );
        expect(instance.entities.map((entity) => entity.type)).toEqual(['playerSpawn']);
      }
    }
  });

  it('genera salas con trampas abiertas y tesoros que exigen bomba', () => {
    let trapRooms = 0;
    let bombRewardRooms = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      for (const floor of generateFirstTwoFloors(seed)) {
        trapRooms += floor.instances.filter((instance) =>
          instance.entities.some((entity) => entity.type === 'trap'),
        ).length;
        bombRewardRooms += floor.instances.filter((instance) =>
          instance.entities.some((entity) => entity.type === 'bombReward'),
        ).length;
      }
    }
    expect(trapRooms).toBeGreaterThan(0);
    expect(bombRewardRooms).toBeGreaterThan(0);
  }, 20000);

  it('usa la plantilla de jefe de cada piso y registra el jefe elegido', () => {
    const usedBossIds: string[] = [];
    const floor1 = generateFloor(1, 99, 'normal', usedBossIds);
    const floor2 = generateFloor(2, 99, 'normal', usedBossIds);
    const boss1 = floor1.instances.find((instance) => instance.special === 'boss');
    const boss2 = floor2.instances.find((instance) => instance.special === 'boss');

    expect(boss1?.templateId).toBeDefined();
    expect(boss2?.templateId).toBeDefined();
    // En la pool 1-2 cualquiera de las dos plantillas de jefe puede salir en
    // cualquiera de los dos pisos.
    const bossTemplates = ['boss-pradera-01', 'boss-sotobosque-01'];
    expect(bossTemplates).toContain(boss1?.templateId);
    expect(bossTemplates).toContain(boss2?.templateId);
    expect(boss1?.entities.find((entity) => entity.type === 'boss')?.variant).toBe(usedBossIds[0]);
    expect(boss2?.entities.find((entity) => entity.type === 'boss')?.variant).toBe(usedBossIds[1]);
    expect(new Set(usedBossIds).size).toBe(2);
    expect(usedBossIds.every((id) => ['wishiwashi', 'pidgeot'].includes(id))).toBe(true);
  });

  it('respeta el historial de jefes al regenerar un piso', () => {
    const bossVariant = (usedBossIds: string[]) =>
      generateFloor(2, 4242, 'normal', usedBossIds).instances
        .find((instance) => instance.special === 'boss')!
        .entities.find((entity) => entity.type === 'boss')!.variant;

    const history: string[] = [];
    generateFloor(1, 4242, 'normal', history);
    const other = history[0] === 'wishiwashi' ? 'pidgeot' : 'wishiwashi';
    const used = [history[0]!, other];

    expect(bossVariant([...used])).toBe(bossVariant([...used]));
    expect(bossVariant([...used])).toBe(other);
    expect(used).toEqual([history[0], other]);
  });

  it('resuelve entidades dentro del piso y de forma determinista', () => {
    const first = generateFloor(1, 5150);
    const repeat = generateFloor(1, 5150);
    expect(first.instances).toEqual(repeat.instances);

    for (const instance of first.instances) {
      for (const entity of instance.entities) {
        expect(entity.x).toBeGreaterThanOrEqual(instance.rect.x);
        expect(entity.x).toBeLessThan(instance.rect.x + instance.rect.width);
        expect(entity.y).toBeGreaterThanOrEqual(instance.rect.y);
        expect(entity.y).toBeLessThan(instance.rect.y + instance.rect.height);
        expect(isSolid(first.tiles[entity.y]![entity.x]!)).toBe(false);
      }
    }
  });

  it('las salas grandes dan dos cargas al objeto activo', () => {
    let checked = false;
    for (let seed = 1; seed <= 12 && !checked; seed += 1) {
      for (const floor of generateFirstTwoFloors(seed)) {
        const large = floor.instances.filter(
          (instance) => instance.shape === '2x2' || instance.shape === 'L',
        );
        if (large.length > 0) {
          for (const instance of large) {
            expect(instance.activeCharges).toBe(2);
          }
          checked = true;
        }
      }
    }
    expect(checked).toBe(true);
  });

  it('cada piso tiene su tema de cueva pradera', () => {
    const [floor1, floor2] = generateFirstTwoFloors(1);
    expect(floor1!.theme.name).toContain('CUEVA PRADERA');
    expect(floor2!.theme.name).toContain('CUEVA PRADERA');
    expect(floor1!.theme).not.toEqual(floor2!.theme);
  });

  it('solo conecta ranuras efectivamente activas de la plantilla elegida', () => {
    const library = loadBundledRoomLibrary();
    for (const model of generateFirstTwoFloors(2026)) {
      for (const instance of model.instances) {
        const template = library.find(instance.templateId)!;
        const allowed = templateConnectionKeys(template, instance.shape);
        for (const key of instance.connections) {
          expect(allowed, `${instance.templateId}: ${key}`).toContain(key);
        }
        for (const [key, route] of Object.entries(instance.connectionRoutes)) {
          const target = model.instances[route.room]!;
          const targetTemplate = library.find(target.templateId)!;
          expect(allowed, `${instance.templateId}: ${key}`).toContain(key);
          expect(
            templateConnectionKeys(targetTemplate, target.shape),
            `${target.templateId}: ${route.targetKey}`,
          ).toContain(route.targetKey);
        }
      }
    }
  });

  it('abre una sala secreta oculta y enlaza las puertas de ambos lados', () => {
    const library = loadBundledRoomLibrary();
    const model = generateFloor(1, 2026);
    const secret = model.layout.specials.find((special) => special.type === 'secret')!;
    expect(secret.roomId).toBeTypeOf('number');
    const room = model.layout.rooms[secret.roomId!]!;
    const instance = model.instances[secret.roomId!]!;
    expect(room.hidden).toBe(true);
    expect(instance.hidden).toBe(true);
    expect(instance.secretLink).toBeDefined();
    expect(instance.connections).toEqual([]);
    expect(instance.special).toBe('secret');
    expect(library.find(instance.templateId)?.type).toBe('secret');

    const parentIndex = instance.secretLink!.parent;
    const parentInstance = model.instances[parentIndex]!;
    expect(parentInstance.connections).not.toContain(instance.secretLink!.parentKey);

    const reveal = revealSecretRoom(model, secret.roomId!);
    expect(reveal).toEqual({
      roomIndex: secret.roomId,
      parentIndex,
      secretKey: instance.secretLink!.secretKey,
      parentKey: instance.secretLink!.parentKey,
    });
    expect(room.hidden).toBe(false);
    expect(instance.hidden).toBe(false);
    expect(instance.connections).toContain(reveal!.secretKey);
    expect(parentInstance.connections).toContain(reveal!.parentKey);
    expect(instance.connectionRoutes[reveal!.secretKey]?.room).toBe(parentIndex);
    expect(parentInstance.connectionRoutes[reveal!.parentKey]?.room).toBe(secret.roomId);
    expect(revealSecretRoom(model, secret.roomId!)).toBeNull();

    const openDoor = (target: typeof instance, key: string): boolean => {
      const template = library.find(target.templateId)!;
      const direction = key.split(':')[0] as DoorDirection;
      const view = createRoomView(
        template,
        target.shape,
        GAME_WIDTH,
        GAME_HEIGHT,
        target.entities,
        new Set(target.connections),
      );
      return view.doors[direction].some(
        (slot) => slot.allowed && doorConnectionKey(direction, slot) === key,
      );
    };
    expect(openDoor(parentInstance, reveal!.parentKey)).toBe(true);
    expect(openDoor(instance, reveal!.secretKey)).toBe(true);
  });

  it('usa plantilla de jefe aunque la sala sea una L de banda 1', () => {
    const library = loadBundledRoomLibrary();
    const model = generateFloor(2, 43);
    const boss = model.instances.find((instance) => instance.special === 'boss')!;
    expect(boss.shape).toBe('L');
    expect(library.find(boss.templateId)?.type).toBe('boss');
    expect(boss.entities.some((entity) => entity.type === 'boss')).toBe(true);
  });

  it('revela secretas en salas L de varios seeds sin perder puertas', () => {
    const library = loadBundledRoomLibrary();
    const openDoor = (instance: FloorModel['instances'][number], key: string): boolean => {
      const template = library.find(instance.templateId)!;
      const direction = key.split(':')[0] as DoorDirection;
      const view = createRoomView(
        template,
        instance.shape,
        GAME_WIDTH,
        GAME_HEIGHT,
        instance.entities,
        new Set(instance.connections),
      );
      return view.doors[direction].some(
        (slot) => slot.allowed && doorConnectionKey(direction, slot) === key,
      );
    };
    for (const seed of [4, 43]) {
      for (const model of generateFirstTwoFloors(seed)) {
        for (const special of model.layout.specials) {
          if (special.roomId === undefined) {
            continue;
          }
          const instance = model.instances[special.roomId]!;
          const reveal = revealSecretRoom(model, special.roomId);
          if (!reveal) {
            continue;
          }
          const parent = model.instances[reveal.parentIndex]!;
          expect(openDoor(parent, reveal.parentKey), `seed ${seed} parent`).toBe(true);
          expect(openDoor(instance, reveal.secretKey), `seed ${seed} secret`).toBe(true);
        }
      }
    }
  });

  it('genera los seis pisos deterministas en orden', () => {
    const first = generateRunFloors(2026);
    const second = generateRunFloors(2026);
    expect(first).toHaveLength(FLOOR_COUNT);
    expect(first.map((floor) => floor.index)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(first.map((floor) => floor.tiles)).toEqual(second.map((floor) => floor.tiles));
  });

  it('reparte los dos jefes actuales por pareja en los seis pisos', () => {
    const floors = generateRunFloors(9876);
    const current = ['wishiwashi', 'pidgeot'];
    const bosses = floors.map((model, index) => {
      const bossRoom = model.instances.find((instance) => instance.special === 'boss');
      expect(bossRoom, `piso ${index + 1}`).toBeDefined();
      const boss = bossRoom?.entities.find((entity) => entity.type === 'boss');
      expect(boss, `piso ${index + 1}`).toBeDefined();
      expect(current).toContain(boss?.variant);
      return boss?.variant;
    });
    for (const first of [0, 2, 4]) {
      expect(bosses[first + 1], `pareja ${first / 2 + 1}`).not.toBe(bosses[first]);
    }
  });

  it('revela secretas también en los pisos nuevos', () => {
    const floors = generateRunFloors(2026);
    expect(floors).toHaveLength(FLOOR_COUNT);
    for (const model of floors) {
      let revealed = 0;
      for (const special of model.layout.specials) {
        if (special.roomId === undefined) {
          continue;
        }
        const secret = model.instances[special.roomId];
        if (secret?.hidden !== true) {
          continue;
        }
        const reveal = revealSecretRoom(model, special.roomId);
        expect(reveal, `piso ${model.index}`).not.toBeNull();
        expect(model.layout.rooms[special.roomId]?.hidden).toBe(false);
        revealed += 1;
      }
      expect(revealed, `piso ${model.index}`).toBeGreaterThan(0);
    }
  });

  it('cada puerta enruta a su vecino exacto y a una ranura abierta del destino', () => {
    const library = loadBundledRoomLibrary();
    for (const model of generateFirstTwoFloors(2026)) {
      const roomByCell = new Map<string, number>();
      model.layout.rooms.forEach((room, index) => {
        for (const cell of room.cells) {
          roomByCell.set(`${cell.x},${cell.y}`, index);
        }
      });

      for (const [index, instance] of model.instances.entries()) {
        const room = model.layout.rooms[index]!;
        for (const door of room.doors) {
          const key = roomConnectionKey(room, door);
          const route = instance.connectionRoutes[key];
          expect(route, `piso ${model.index} sala ${index} clave ${key}`).toBeDefined();
          expect(route!.room).toBe(roomByCell.get(`${door.to.x},${door.to.y}`));
        }

        for (const key of instance.connections) {
          if (key.endsWith(':1')) {
            // Las caras cóncavas de una L aún no tienen orientación en la vista.
            continue;
          }
          const route = instance.connectionRoutes[key]!;
          const target = model.instances[route.room]!;
          const template = library.find(target.templateId)!;
          const view = createRoomView(
            template,
            target.shape,
            GAME_WIDTH,
            GAME_HEIGHT,
            target.entities,
            new Set(target.connections),
          );
          const direction = route.targetKey.split(':')[0] as DoorDirection;
          const matching = view.doors[direction].filter(
            (slot) => slot.allowed && doorConnectionKey(direction, slot) === route.targetKey,
          );
          expect(
            matching.length,
            `piso ${model.index} clave ${key} -> ${route.targetKey}`,
          ).toBeGreaterThan(0);
        }
      }
    }
  });
});
