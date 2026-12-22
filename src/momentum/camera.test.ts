import { describe, expect, it } from 'vitest';
import { RoomCamera } from './camera';

const viewport = { width: 1280, height: 720 };

describe('RoomCamera', () => {
  it('keeps the player centred at a fixed zoom, even at the speed cap and at the room edge', () => {
    const camera = new RoomCamera();
    camera.update({ x: 0, y: 0 }, viewport);
    const { scale } = camera;
    for (let i = 1; i < 200; i += 1) {
      const player = { x: i * 40, y: i % 2 ? 0 : 3400 };
      camera.update(player, viewport);
      expect(camera.center).toEqual(player);
      expect(camera.scale).toBe(scale);
    }
  });

  it('shows at least the base view in any window shape', () => {
    const camera = new RoomCamera();
    for (const size of [viewport, { width: 500, height: 900 }, { width: 5120, height: 1440 }]) {
      camera.update({ x: 0, y: 0 }, size);
      expect(size.width / camera.scale).toBeGreaterThanOrEqual(1799.9);
      expect(size.height / camera.scale).toBeGreaterThanOrEqual(1011.9);
    }
  });
});
