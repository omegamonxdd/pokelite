import type { Position } from '@back/core/dungeon/types';
import { NORMAL_ROOM_SIZE } from '@back/core/rooms/RoomView';
import { damageToProjectileDamage } from '@back/core/stats/baseStats';
import type { RoomCombat, RunState } from '@back/core/combat/RoomCombat';

/** Radio de la explosión en celdas Chebyshev: 1 => área 3x3 centrada en la bomba. */
export const BOMB_RADIUS_CELLS = 1;

export interface BombRockSource {
  id: string;
  x: number;
  y: number;
}

export interface BombExplosionOptions {
  /** Rocas vivas de la sala, tal como vienen de `RoomView.entities`. */
  rocks?: readonly BombRockSource[];
  /** Celdas del grafo que ocupa la sala actual. */
  roomCells?: readonly Position[];
  /** Celdas secretas de `layout.specials`. */
  secretCells?: readonly Position[];
  /** Celdas secretas ya reveladas en la run (`x,y`). */
  revealedSecrets?: ReadonlySet<string>;
}

export interface BombHit {
  id: string;
  hp: number;
  alive: boolean;
}

export interface BombExplosionResult {
  enemyIds: string[];
  enemyHits: BombHit[];
  /** Celdas enteras alcanzadas, para el feedback visual de GameScene. */
  cells: Position[];
  brokenRockIds: string[];
  revealedSecretCells: Position[];
}

export function secretCellKey(x: number, y: number): string {
  return `${x},${y}`;
}

function inRadius(origin: Position, target: Position): boolean {
  return (
    Math.max(Math.abs(target.x - origin.x), Math.abs(target.y - origin.y)) <= BOMB_RADIUS_CELLS
  );
}

/** Exige la bomba en el centro del muro que separa la sala de la secreta. */
function atSecretWall(
  origin: Position,
  roomCells: readonly Position[],
  secret: Position,
): boolean {
  if (roomCells.length === 0) {
    return false;
  }
  const minX = Math.min(...roomCells.map((cell) => cell.x));
  const minY = Math.min(...roomCells.map((cell) => cell.y));
  for (const cell of roomCells) {
    const dx = secret.x - cell.x;
    const dy = secret.y - cell.y;
    if (Math.abs(dx) + Math.abs(dy) !== 1) {
      continue;
    }
    const bandX = cell.x - minX;
    const bandY = cell.y - minY;
    // Las bandas de una sala multi-celda comparten un muro, así que el paso
    // entre ellas es el tamaño del bloque menos uno (14x8), no 15x9. Usar el
    // tamaño completo desplazaba el muro una celda en las salas de 2x2/L.
    const pitchX = NORMAL_ROOM_SIZE.width - 1;
    const pitchY = NORMAL_ROOM_SIZE.height - 1;
    const centerX = Math.floor(pitchX / 2);
    const centerY = Math.floor(pitchY / 2);
    const wall: Position =
      dx === 1
        ? { x: bandX * pitchX + pitchX, y: bandY * pitchY + centerY }
        : dx === -1
          ? { x: bandX * pitchX, y: bandY * pitchY + centerY }
          : dy === 1
            ? { x: bandX * pitchX + centerX, y: bandY * pitchY + pitchY }
            : { x: bandX * pitchX + centerX, y: bandY * pitchY };
    if (Math.hypot(origin.x - wall.x, origin.y - wall.y) <= 1.5) {
      return true;
    }
  }
  return false;
}

/**
 * Explosión pura: daña enemigos con `stats.damage`, registra rocas rotas y
 * revela salas secretas adyacentes. `GameScene` aplica el resultado al view y
 * al dibujo; aquí solo se muta el estado serializable de la run.
 */
export function explodeBomb(
  run: RunState,
  combat: RoomCombat,
  origin: Position,
  options: BombExplosionOptions = {},
): BombExplosionResult {
  const damage = damageToProjectileDamage(run.stats.damage);
  const enemyIds: string[] = [];
  const enemyHits: BombHit[] = [];
  const cells: Position[] = [];
  const seenCells = new Set<string>();
  const addCell = (x: number, y: number): void => {
    const key = `${Math.round(x)},${Math.round(y)}`;
    if (!seenCells.has(key)) {
      seenCells.add(key);
      cells.push({ x: Math.round(x), y: Math.round(y) });
    }
  };

  // Área 3x3 exacta centrada en el origen, recortada por el llamador mediante rocks/enemigos.
  for (let dx = -BOMB_RADIUS_CELLS; dx <= BOMB_RADIUS_CELLS; dx += 1) {
    for (let dy = -BOMB_RADIUS_CELLS; dy <= BOMB_RADIUS_CELLS; dy += 1) {
      addCell(origin.x + dx, origin.y + dy);
    }
  }
  for (const enemy of combat.enemies) {
    if (!enemy.alive || !inRadius(origin, enemy)) {
      continue;
    }
    enemy.hp -= damage;
    enemy.alive = enemy.hp > 0;
    enemyIds.push(enemy.id);
    enemyHits.push({ id: enemy.id, hp: enemy.hp, alive: enemy.alive });
    addCell(enemy.x, enemy.y);
  }

  const broken = run.brokenRocks.get(combat.key) ?? [];
  const brokenRockIds: string[] = [];
  const alreadyBroken = new Set(broken);
  for (const rock of options.rocks ?? []) {
    if (alreadyBroken.has(rock.id) || !inRadius(origin, rock)) {
      continue;
    }
    alreadyBroken.add(rock.id);
    brokenRockIds.push(rock.id);
    addCell(rock.x, rock.y);
  }
  if (brokenRockIds.length > 0) {
    run.brokenRocks.set(combat.key, [...broken, ...brokenRockIds]);
  }

  const revealedSecretCells: Position[] = [];
  const knownSecrets = options.revealedSecrets ?? run.revealedSecrets;
  for (const secret of options.secretCells ?? []) {
    const key = secretCellKey(secret.x, secret.y);
    if (knownSecrets.has(key)) {
      continue;
    }
    if (!atSecretWall(origin, options.roomCells ?? [], secret)) {
      continue;
    }
    run.revealedSecrets.add(key);
    revealedSecretCells.push({ ...secret });
  }

  // La bomba también abre las puertas, igual que `placeBomb`.
  combat.bombPlaced = true;
  combat.locked = false;

  return { enemyIds, enemyHits, cells, brokenRockIds, revealedSecretCells };
}
