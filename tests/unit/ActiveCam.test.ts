import { describe, expect, it } from 'vitest';
import { activeCamTarget, approachCamera } from '../../src/core/camera/ActiveCam';

describe('ActiveCam (Fase 8)', () => {
  const large = { enabled: true, largeRoom: true, leadPx: 72 };

  it('no se desplaza si está desactivada o la sala es pequeña', () => {
    expect(activeCamTarget({ x: 1, y: 0 }, { ...large, enabled: false })).toEqual({ x: 0, y: 0 });
    expect(activeCamTarget({ x: 0, y: 1 }, { ...large, largeRoom: false })).toEqual({ x: 0, y: 0 });
    expect(activeCamTarget({ x: 0, y: 0 }, large)).toEqual({ x: 0, y: 0 });
  });

  it('adelanta la cámara en la dirección normalizada del disparo', () => {
    expect(activeCamTarget({ x: 1, y: 0 }, large)).toEqual({ x: 72, y: 0 });
    expect(activeCamTarget({ x: 2, y: 0 }, large)).toEqual({ x: 72, y: 0 });
    const diagonal = activeCamTarget({ x: 3, y: 4 }, large);
    expect(diagonal.x).toBeCloseTo(43.2, 4);
    expect(diagonal.y).toBeCloseTo(57.6, 4);
  });

  it('se acerca al objetivo sin superar el paso máximo', () => {
    const current = { x: 0, y: 0 };
    expect(approachCamera(current, { x: 72, y: 0 }, 20)).toEqual({ x: 20, y: 0 });
    expect(approachCamera(current, { x: 72, y: 0 }, 200)).toEqual({ x: 72, y: 0 });
    expect(approachCamera(current, { x: 0, y: 0 }, 20)).toEqual({ x: 0, y: 0 });
    expect(current).toEqual({ x: 0, y: 0 });
  });

  it('el retroceso también es gradual', () => {
    expect(approachCamera({ x: 72, y: 0 }, { x: 0, y: 0 }, 30)).toEqual({ x: 42, y: 0 });
  });
});
