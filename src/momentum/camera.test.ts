import { describe, expect, it } from 'vitest';
import { RoomCamera, smoothDamp } from './camera';

const viewport = { width: 1280, height: 720 };
const room = { width: 6000, height: 3000 };

function screenOf(camera: RoomCamera, x: number, y: number) {
  return {
    x: viewport.width / 2 + (x - camera.center.x) * camera.scale,
    y: viewport.height / 2 + (y - camera.center.y) * camera.scale,
  };
}

describe('RoomCamera', () => {
  it('looks ahead and zooms out at speed', () => {
    const camera = new RoomCamera();
    camera.update({ x: 3000, y: 1500 }, { x: 0, y: 0 }, viewport, room, 1 / 60);
    const restScale = camera.scale;
    for (let i = 0; i < 120; i += 1) camera.update({ x: 3000, y: 1500 }, { x: 1800, y: 0 }, viewport, room, 1 / 60);
    expect(camera.center.x).toBeGreaterThan(3200);
    expect(camera.scale).toBeLessThan(restScale * 0.75);
  });

  it('keeps the player on screen through hard reversals at the speed cap', () => {
    const camera = new RoomCamera();
    const player = { x: 3000, y: 1500 };
    for (let i = 0; i < 1200; i += 1) {
      const velocity = { x: Math.floor(i / 25) % 2 ? 2400 : -2400, y: Math.floor(i / 17) % 2 ? 2400 : -2400 };
      player.x += velocity.x / 60;
      player.y += velocity.y / 60;
      camera.update(player, velocity, viewport, room, 1 / 60);
      const screen = screenOf(camera, player.x, player.y);
      expect(screen.x).toBeGreaterThan(viewport.width * 0.11);
      expect(screen.x).toBeLessThan(viewport.width * 0.89);
      expect(screen.y).toBeGreaterThan(viewport.height * 0.11);
      expect(screen.y).toBeLessThan(viewport.height * 0.89);
    }
  });

  it('stays inside the room, but follows a player who leaves it', () => {
    const camera = new RoomCamera();
    camera.update({ x: 700, y: 400 }, { x: 0, y: 0 }, viewport, room, 1 / 60);
    camera.update({ x: 100, y: 100 }, { x: 0, y: 0 }, viewport, { width: 6000, height: 3000 }, 1 / 60);
    expect(screenOf(camera, 100, 100).x).toBeGreaterThan(viewport.width * 0.11);
    camera.update({ x: 1000, y: 3400 }, { x: 0, y: 0 }, viewport, room, 1 / 60);
    expect(screenOf(camera, 1000, 3400).y).toBeLessThan(viewport.height * 0.89);
    camera.update({ x: 700, y: 2700 }, { x: 0, y: 0 }, viewport, room, 1 / 60);
    expect(camera.center.y).toBe(3000 - 360);
  });

  it('centres a room smaller than the view', () => {
    const camera = new RoomCamera();
    camera.update({ x: 400, y: 300 }, { x: 0, y: 0 }, viewport, { width: 800, height: 600 }, 1 / 60);
    expect(camera.center).toEqual({ x: 400, y: 300 });
  });

  it('eases the same way at any frame rate', () => {
    const results = [30, 60, 240].map((fps) => {
      const spring = { value: 0, velocity: 0 };
      for (let i = 0; i < fps / 2; i += 1) smoothDamp(spring, 100, 0.3, 1 / fps);
      return spring.value;
    });
    expect(results[0]).toBeCloseTo(results[2], 5);
    expect(results[1]).toBeCloseTo(results[2], 5);
  });
});
