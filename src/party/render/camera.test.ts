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
