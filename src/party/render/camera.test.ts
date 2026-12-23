import { describe, expect, it } from 'vitest';
import { HEIGHT, WIDTH } from '../sim/types';
import { Camera } from './camera';
import { frameFor } from './frame';

function view(x: number, frame = frameFor(WIDTH, HEIGHT)) {
  const camera = new Camera();
  for (let i = 0; i < 240; i++) camera.advance(1 / 60, 0, 1, frame, undefined, [{ x: 900, y: 400 }, { x, y: 400 }]);
  const [halfX, halfY] = [(frame.right - frame.left) / 2 / camera.zoom, (frame.bottom - frame.top) / 2 / camera.zoom];
  return { left: camera.focus.x - halfX, right: camera.focus.x + halfX, bottom: camera.focus.y + halfY, zoom: camera.zoom };
}

function following(x: number, y: number, close = 1, frame = frameFor(WIDTH, HEIGHT)) {
  const camera = new Camera();
  camera.close = close;
  for (let i = 0; i < 240; i++) camera.advance(1 / 60, 0, 1, frame, { x, y });
  const [halfX, halfY] = [(frame.right - frame.left) / 2 / camera.zoom, (frame.bottom - frame.top) / 2 / camera.zoom];
  return { x: camera.focus.x, left: camera.focus.x - halfX, right: camera.focus.x + halfX, top: camera.focus.y - halfY, bottom: camera.focus.y + halfY };
}

describe('following one player', () => {
  it('keeps them dead in the middle, wherever they go', () => {
    for (const [x, y] of [[1000, 540], [80, 1000], [WIDTH - 40, 60], [-300, 500], [900, -100]]) {
      const { left, right, top, bottom } = following(x, y);
      expect((left + right) / 2).toBeCloseTo(x);
      expect((top + bottom) / 2).toBeCloseTo(y);
    }
  });
  it('shows as much as they asked for', () => {
    for (const close of [0.7, 1, 1.6]) {
      const { left, right } = following(500, 500, close);
      expect(right - left).toBeCloseTo(WIDTH / close);
    }
  });
});

describe('the camera', () => {
  it('stays put while everyone is well inside', () => {
    expect(view(400)).toEqual({ left: 0, right: WIDTH, bottom: HEIGHT, zoom: 1 });
  });
  it('opens up for someone off the side, on that side only and with the water in place', () => {
    const { left, right, bottom, zoom } = view(-200);
    expect(left).toBeCloseTo(-270, 0);
    expect(right).toBeCloseTo(WIDTH, 0);
    expect(bottom).toBeCloseTo(HEIGHT, 0);
    expect(zoom).toBeLessThan(0.9);
  });
  it('has a limit, and needs less in a wide window', () => {
    expect(view(WIDTH + 3000).right).toBeCloseTo(WIDTH + 420, 0);
    expect(view(-200, frameFor(WIDTH * 2, HEIGHT)).zoom).toBeCloseTo(1);
  });
});
