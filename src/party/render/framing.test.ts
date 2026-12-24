import type { Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { HEIGHT, WIDTH } from '../sim/types';
import { Camera } from './camera';
import { frameFor } from './frame';
import type { Crowd } from './framing';

const size = { width: WIDTH * 3, height: 1620 };
const frame = frameFor(WIDTH, HEIGHT);
const DT = 1 / 60;

const at = (x: number, y = 1000): Vec2 => ({ x, y });
function shot(crowd: Crowd, camera = new Camera(), ticks = 400, window = frame) {
  for (let i = 0; i < ticks; i++) camera.advance(DT, 0, 1, window, undefined, [], { crowd, size });
  const [halfX, halfY] = [(window.right - window.left) / 2 / camera.zoom, (window.bottom - window.top) / 2 / camera.zoom];
  const { focus: { x, y }, zoom } = camera;
  const view = { left: x - halfX, right: x + halfX, top: y - halfY, bottom: y + halfY };
  return { ...view, x, y, zoom, sees: (p: Vec2) => p.x > view.left && p.x < view.right && p.y > view.top && p.y < view.bottom };
}

describe('the camera on a big map', () => {
  it('is as close as on a small one while people are together', () => {
    const { zoom, sees } = shot([at(2800), at(3200)]);
    expect(zoom).toBeCloseTo(1);
    expect(sees(at(2800)) && sees(at(3200))).toBe(true);
  });

  it('moves out to keep everybody in view, and back in when they meet again', () => {
    const camera = new Camera();
    const apart = [at(1500), at(3800), at(2500, 500)];
    const far = shot(apart, camera);
    expect(far.zoom).toBeLessThan(0.75);
    expect(apart.every(far.sees)).toBe(true);
    expect(shot([at(2500), at(2700), at(2600)], camera).zoom).toBeCloseTo(1, 1);
  });

  it('stays with as many as fit when they are too far apart, without flipping between them', () => {
    const camera = new Camera();
    const crowd = [at(300), at(5400), at(5000)];
    const { sees, zoom, x } = shot(crowd, camera);
    expect(zoom).toBeGreaterThanOrEqual(0.5);
    expect(crowd.map(sees)).toEqual([false, true, true]);
    const pair = new Camera();
    const first = shot([at(300), at(5400)], pair);
    expect([at(300), at(5400)].filter(first.sees)).toHaveLength(1);
    expect(shot([at(350), at(5350)], pair).x).toBeCloseTo(first.x, -2);
    expect(shot(crowd, camera, 60).x).toBeCloseTo(x);
  });

  it('is quicker out than in', () => {
    const [near, apart] = [[at(2800), at(3000)], [at(1700), at(4100)]];
    const camera = new Camera();
    const start = shot(near, camera).zoom;
    const out = start - shot(apart, camera, 20).zoom;
    const end = shot(apart, camera).zoom;
    const back = shot(near, camera, 20).zoom - end;
    expect(out).toBeGreaterThan(back * 1.5);
  });

  it('keeps still for small steps, so that a mouse keeps its aim', () => {
    const camera = new Camera();
    const before = shot([at(2800), at(3000)], camera);
    const after = shot([at(2860), at(3060)], camera);
    expect([after.x, after.y, after.zoom]).toEqual([before.x, before.y, before.zoom]);
  });

  it('ends where the map does', () => {
    const left = shot([at(80, 1550)]);
    expect(left.left).toBeCloseTo(0);
    expect(left.bottom).toBeCloseTo(size.height);
    expect(shot([at(size.width - 80)]).right).toBeCloseTo(size.width);
    // Unless somebody is out there. And up there is only sky.
    expect(shot([at(-200)]).sees(at(-200))).toBe(true);
    expect(shot([at(2800, -300)]).sees(at(2800, -300))).toBe(true);
  });

  it('keeps two people in view while they fly apart at full speed', () => {
    const camera = new Camera();
    shot([at(2880), at(2880)], camera);
    for (let i = 1; i <= 60; i++) {
      const pair = [at(2880 - i * 20), at(2880 + i * 20)];
      const { sees } = shot(pair, camera, 1);
      expect(pair.every(sees), `after ${i} frames`).toBe(true);
    }
  });

  it('starts in place, also after following one person', () => {
    expect(shot([at(4800)], new Camera(), 1).x).toBeCloseTo(4800);
    const camera = new Camera();
    shot([at(900)], camera);
    camera.advance(DT, 0, 1, frame, at(4000));
    expect(shot([at(4000)], camera, 1).x).toBeCloseTo(4000);
  });

  it('holds still with nobody left, and copes with any window', () => {
    const camera = new Camera();
    const { x } = shot([at(2000)], camera);
    expect(shot([undefined, undefined], camera).x).toBeCloseTo(x);
    for (const [w, h] of [[600, 900], [3840, 1080], [1024, 768]]) {
      const crowd = [at(2000), at(3400)];
      expect(crowd.every(shot(crowd, new Camera(), 400, frameFor(w, h)).sees), `${w} × ${h}`).toBe(true);
    }
  });
});
