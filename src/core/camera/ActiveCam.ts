/** Punto en píxeles lógicos, sin depender de Phaser. */
export interface CameraPoint {
  x: number;
  y: number;
}

export interface ActiveCamOptions {
  enabled: boolean;
  largeRoom: boolean;
  leadPx: number;
}

/**
 * Cámara activa: adelanta el punto de vista hacia la dirección del último disparo.
 * Solo actúa en salas grandes; en `1x1` la cámara permanece estática.
 */
export function activeCamTarget(direction: CameraPoint, options: ActiveCamOptions): CameraPoint {
  if (!options.enabled || !options.largeRoom) {
    return { x: 0, y: 0 };
  }
  const length = Math.hypot(direction.x, direction.y);
  if (length === 0) {
    return { x: 0, y: 0 };
  }
  return {
    x: (direction.x / length) * options.leadPx,
    y: (direction.y / length) * options.leadPx,
  };
}

/** Acerca el desplazamiento actual al objetivo sin superar `maxStep` píxeles. */
export function approachCamera(
  current: CameraPoint,
  target: CameraPoint,
  maxStep: number,
): CameraPoint {
  const dx = target.x - current.x;
  const dy = target.y - current.y;
  const distance = Math.hypot(dx, dy);
  if (distance === 0 || maxStep <= 0) {
    return { ...current };
  }
  const step = Math.min(distance, maxStep);
  return {
    x: current.x + (dx / distance) * step,
    y: current.y + (dy / distance) * step,
  };
}
