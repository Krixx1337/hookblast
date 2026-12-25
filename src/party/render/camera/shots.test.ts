import type { Vec2 } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { DEFAULTS } from './plans';
import { Group, type Crowd } from './shots';
import { paneFor } from './view';

const size = { width: 5760, height: 1620 };
const pane = paneFor(1920, 1080);
const DT = 1 / 60;

const at = (x: number, y = 1000): Vec2 => ({ x, y });
function shot(crowd: Crowd, camera = new Group(), ticks = 400, window = pane) {
  let pose = { x: 0, y: 0, zoom: 1 };
  for (let i = 0; i < ticks; i++) pose = camera.aim(DT, { size, pane: window, plan: DEFAULTS, close: 1, crowd, loose: [] });
  const { x, y, zoom } = pose;
  const [halfX, halfY] = [window.width / 2 / zoom, window.height / 2 / zoom];
  const view = { left: x - halfX, right: x + halfX, top: y - halfY, bottom: y + halfY };
  return { ...view, x, y, zoom, sees: (p: Vec2) => p.x > view.left && p.x < view.right && p.y > view.top && p.y < view.bottom };
}

describe('people on a big map', () => {
  it('is as close as on a small one while people are together', () => {
    const { zoom, sees } = shot([at(2800), at(3200)]);
    expect(zoom).toBeCloseTo(1);
    expect(sees(at(2800)) && sees(at(3200))).toBe(true);
  });

  it('moves out to keep everybody in view, and back in when they meet again', () => {
    const camera = new Group();
    const apart = [at(1500), at(3800), at(2500, 500)];
    const far = shot(apart, camera);
    expect(far.zoom).toBeLessThan(0.75);
    expect(apart.every(far.sees)).toBe(true);
    expect(shot([at(2500), at(2700), at(2600)], camera).zoom).toBeCloseTo(1, 1);
  });

  it('stays with as many as fit when they are too far apart, without flipping between them', () => {
    const camera = new Group();
    const crowd = [at(300), at(5400), at(5000)];
    const { sees, zoom, x } = shot(crowd, camera);
    expect(zoom).toBeGreaterThanOrEqual(0.5);
    expect(crowd.map(sees)).toEqual([false, true, true]);
    const pair = new Group();
    const first = shot([at(300), at(5400)], pair);
    expect([at(300), at(5400)].filter(first.sees)).toHaveLength(1);
    expect(shot([at(350), at(5350)], pair).x).toBeCloseTo(first.x, -2);
    expect(shot(crowd, camera, 60).x).toBeCloseTo(x);
  });

  it('never lets go of the ball, and takes along whoever fits', () => {
    const crowd = [at(300), at(5000), at(5200)];
    const pose = new Group().aim(DT, { size, pane, plan: DEFAULTS, close: 1, crowd, ball: at(900), loose: [] });
    const half = pane.width / 2 / pose.zoom;
    expect([900, 300, 5000].map(x => Math.abs(x - pose.x) < half)).toEqual([true, true, false]);
  });

  it('is quicker out than in', () => {
    const [near, apart] = [[at(2800), at(3000)], [at(1700), at(4100)]];
    const camera = new Group();
    const start = shot(near, camera).zoom;
    const out = start - shot(apart, camera, 20).zoom;
    const end = shot(apart, camera).zoom;
    const back = shot(near, camera, 20).zoom - end;
    expect(out).toBeGreaterThan(back * 1.5);
  });

  it('keeps still for small steps, so that a mouse keeps its aim', () => {
    const camera = new Group();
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
    const camera = new Group();
    shot([at(2880), at(2880)], camera);
    for (let i = 1; i <= 60; i++) {
      const pair = [at(2880 - i * 20), at(2880 + i * 20)];
      const { sees } = shot(pair, camera, 1);
      expect(pair.every(sees), `after ${i} frames`).toBe(true);
    }
  });

  it('starts in place, also the second time', () => {
    expect(shot([at(4800)], new Group(), 1).x).toBeCloseTo(4800);
    const camera = new Group();
    shot([at(900)], camera);
    camera.reset();
    expect(shot([at(4000)], camera, 1).x).toBeCloseTo(4000);
  });

  it('holds still with nobody left, and copes with any window', () => {
    const camera = new Group();
    const { x } = shot([at(2000)], camera);
    expect(shot([undefined, undefined], camera).x).toBeCloseTo(x);
    for (const [w, h] of [[600, 900], [3840, 1080], [1024, 768]]) {
      const crowd = [at(2000), at(3400)];
      expect(crowd.every(shot(crowd, new Group(), 400, paneFor(w, h)).sees), `${w} × ${h}`).toBe(true);
    }
  });
});
