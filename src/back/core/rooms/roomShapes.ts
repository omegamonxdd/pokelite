import type { RoomShape, RoomSize } from '@back/core/rooms/types';

/**
 * Única fuente de verdad de las formas que ofrece el editor.
 *
 * Los IDs `2x1` y `1x2` son los que usa `DungeonRoomShape` para las salas
 * lineales: en la UI se muestran como «lineal H» y «lineal V» respectivamente.
 * `thinH`/`thinV` son variantes de un solo eje con grosor reducido.
 * Las formas multi-celda comparten un único muro: 29x9, 15x17 y 29x17.
 */
export interface RoomShapeSpec {
  id: RoomShape;
  label: string;
  size: RoomSize;
  followCamera: boolean;
}

export const ROOM_SHAPE_SPECS: readonly RoomShapeSpec[] = [
  { id: '1x1', label: '1x1', size: { width: 15, height: 9 }, followCamera: false },
  { id: '2x2', label: '2x2', size: { width: 29, height: 17 }, followCamera: true },
  { id: 'L', label: 'L', size: { width: 29, height: 17 }, followCamera: true },
  { id: '2x1', label: 'Lineal H (2x1)', size: { width: 29, height: 9 }, followCamera: true },
  { id: '1x2', label: 'Lineal V (1x2)', size: { width: 15, height: 17 }, followCamera: true },
  { id: 'thinH', label: 'Linea fina H', size: { width: 15, height: 5 }, followCamera: false },
  { id: 'thinV', label: 'Linea fina V', size: { width: 5, height: 15 }, followCamera: false },
  { id: 'corridor', label: 'Pasillo', size: { width: 5, height: 14 }, followCamera: false },
  { id: 'small', label: 'Sala pequeña', size: { width: 5, height: 7 }, followCamera: false },
];

const SPECS_BY_ID = new Map(ROOM_SHAPE_SPECS.map((spec) => [spec.id, spec]));

export function roomShapeSpec(shape: RoomShape): RoomShapeSpec {
  return SPECS_BY_ID.get(shape) ?? ROOM_SHAPE_SPECS[0]!;
}

/** Tamaño fijo en celdas; se devuelve una copia para no mutar el catálogo. */
export function expectedRoomShapeSize(shape: RoomShape): RoomSize {
  return { ...roomShapeSpec(shape).size };
}

/**
 * Contrato de las plantillas: las formas multi-celda pueden venir en el bloque
 * base 15x9 (la vista reparte entidades y puertas por bandas) o ya con el
 * tamaño completo de la forma, que es lo que guarda el editor. Las formas
 * pequeñas y 1x1 solo admiten su tamaño exacto.
 */
export function allowedTemplateSizes(shape: RoomShape): readonly RoomSize[] {
  const full = expectedRoomShapeSize(shape);
  const base = expectedRoomShapeSize('1x1');
  if (full.width === base.width && full.height === base.height) {
    return [base];
  }
  if (full.width < base.width || full.height < base.height) {
    return [full];
  }
  return [full, base];
}

export function isTemplateSizeForShape(shape: RoomShape, size: RoomSize): boolean {
  return allowedTemplateSizes(shape).some(
    (candidate) => candidate.width === size.width && candidate.height === size.height,
  );
}

export function isCameraFollowShape(shape: RoomShape): boolean {
  return roomShapeSpec(shape).followCamera;
}

/** Cuadrante inferior derecho recortado en `L` (comparte muro en x=14 e y=8). */
export function isLCutoutCell(shape: RoomShape, x: number, y: number, size: RoomSize): boolean {
  return shape === 'L' && x >= Math.floor(size.width / 2) && y >= Math.floor(size.height / 2);
}

/** Grid limpio: borde completo de `#` y todo el interior de `.` (salvo el recorte de `L`). */
export function buildShapeGrid(
  shape: RoomShape,
  size: RoomSize = expectedRoomShapeSize(shape),
): string[] {
  return Array.from({ length: size.height }, (_, y) =>
    Array.from({ length: size.width }, (_, x) => {
      const border = x === 0 || y === 0 || x === size.width - 1 || y === size.height - 1;
      return border || isLCutoutCell(shape, x, y, size) ? '#' : '.';
    }).join(''),
  );
}
