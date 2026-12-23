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

function following(x: number, y: number, frame = frameFor(WIDTH, HEIGHT)) {
  const camera = new Camera();
  for (let i = 0; i < 240; i++) camera.advance(1 / 60, 0, 1, frame, { x, y });
  const [halfX, halfY] = [(frame.right - frame.left) / 2 / camera.zoom, (frame.bottom - frame.top) / 2 / camera.zoom];
  return { x: camera.focus.x, left: camera.focus.x - halfX, right: camera.focus.x + halfX, top: camera.focus.y - halfY, bottom: camera.focus.y + halfY };
}

describe('following one player', () => {
  it('keeps them in the middle, but never looks behind the walls or under the water', () => {
    expect(following(1000, 540).x).toBeCloseTo(1000);
    const { left, bottom } = following(80, 1000);
    expect(left).toBeCloseTo(0);
    expect(bottom).toBeCloseTo(HEIGHT);
  });
  it('goes along with someone off the side or up in the sky', () => {
    expect(following(-300, 500).left).toBeCloseTo(-370);
    expect(following(WIDTH + 300, 500).right).toBeCloseTo(WIDTH + 370);
    expect(following(900, -100).top).toBeCloseTo(-170);
  });
  it('stays in the middle of a window wider than the arena', () => {
    expect(following(80, 500, frameFor(WIDTH * 2, HEIGHT)).left).toBeGreaterThanOrEqual(-WIDTH / 2 - 1);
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
