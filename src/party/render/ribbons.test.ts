import { Texture } from 'pixi.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { TELEPORT } from './history';
import { MOTION, motionFor } from './motion';
import { paletteOf, Ribbon, type Trailing } from './ribbons';
import { mix, WHITE } from './style';

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) });
  vi.spyOn(Texture, 'from').mockReturnValue(Texture.EMPTY);
});
afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const [OWN, SENDER] = [0xff3f95, 0x9ae82c];
const PALE = mix(OWN, WHITE, 0.45);
const { trail } = MOTION;
/** 10 corners around a joint, then 4 of the piece towards the body. */
const CORNERS = 14;

function trailing() {
  const palette = paletteOf([OWN, SENDER]);
  const ribbon = new Ribbon(OWN, palette);
  const at = { x: 0, y: 500 };
  const shot = {
    at,
    /** Steps at this speed to the right, each of them drawn. */
    fly(steps: number, speed: number, launched = false, flung = false) {
      for (let i = 0; i < steps; i++) {
        at.x += speed / 60;
        shot.observe({ speed, launched, flung, sender: SENDER });
      }
      return shot;
    },
    observe(state: Trailing | undefined) {
      ribbon.observe(at, 0, state, MOTION);
      return shot.draw();
    },
    draw(where = at, alpha = 1, plan = MOTION) {
      ribbon.draw(where, alpha, plan);
      return shot;
    },
    /** Everything there is to see of it. */
    get corners() {
      const { positions } = ribbon.view.geometry;
      return Array.from({ length: positions.length / 2 }, (_, i) => ({ x: positions[i * 2], y: positions[i * 2 + 1] })).filter(({ x, y }) => x || y);
    },
    /** From the body back: where each joint is, how wide, in what colour, and how far its piece goes. */
    get parts() {
      const { positions, uvs } = ribbon.view.geometry;
      if (!ribbon.view.visible) return [];
      return Array.from({ length: positions.length / 2 / CORNERS }, (_, i) => {
        const [corners, uv] = [positions, uvs].map(all => all.subarray(i * CORNERS * 2, (i + 1) * CORNERS * 2));
        const x = (corners[0] + corners[10]) / 2;
        const middle = (a: number, axis: number) => (corners[(10 + a) * 2 + axis] + corners[(11 + a) * 2 + axis]) / 2;
        const color = [OWN, SENDER, PALE, mix(SENDER, WHITE, 0.45)].find(one => Math.abs(palette.at(one) - uv[0]) < 1e-6);
        return { x, y: corners[1], width: corners[0] - corners[10], color, piece: Math.hypot(middle(2, 0) - middle(0, 0), middle(2, 1) - middle(0, 1)) };
      }).filter(({ width }) => width > 0.01);
    },
  };
  return shot;
}
const widest = ({ parts }: ReturnType<typeof trailing>) => Math.max(0, ...parts.map(({ width }) => width));

it('only quick players leave one, wider the faster, and widest when launched', () => {
  expect(trailing().fly(30, 500).parts).toEqual([]);
  expect(trailing().fly(30, 780).parts).toEqual([]);
  const [slow, quick, launched] = [trailing().fly(30, 900), trailing().fly(30, 1600), trailing().fly(30, 900, true)].map(widest);
  expect(slow).toBeGreaterThan(3);
  expect(quick).toBeGreaterThan(slow * 1.5);
  expect(launched).toBeGreaterThan(quick * 1.5);
});

it('launches leave a wider one the faster they are, and hook throws about half of that', () => {
  const [slow, middling, fast] = [450, 900, 1500].map(speed => widest(trailing().fly(30, speed, true)));
  expect(middling).toBeGreaterThan(slow * 1.2);
  expect(fast).toBeGreaterThan(middling * 1.2);
  for (const speed of [450, 900, 1500]) {
    const share = widest(trailing().fly(30, speed, true, true)) / widest(trailing().fly(30, speed, true));
    expect(share).toBeGreaterThan(0.45);
    expect(share).toBeLessThan(0.6);
  }
});

it('does not flicker around the speed where it starts', () => {
  const shot = trailing().fly(20, trail.from + 20);
  for (let i = 0; i < 40; i++) shot.fly(1, trail.from + (i % 2 ? 20 : -60));
  expect(Math.min(...shot.parts.slice(1, 12).map(({ width }) => width))).toBeGreaterThan(4);
  expect(shot.fly(40, trail.from * 0.8).parts).toEqual([]);
  expect(shot.fly(20, trail.from - 60).parts).toEqual([]);
});

it('grows and thins out bit by bit', () => {
  const shot = trailing();
  let last = 0;
  for (const speed of [...Array<number>(12).fill(1600), ...Array<number>(12).fill(300)]) {
    const now = widest(shot.fly(1, speed));
    expect(Math.abs(now - last)).toBeLessThan(trail.width * 0.35);
    last = now;
  }
});

it('every part keeps the colour it was left in', () => {
  const colors = trailing().fly(20, 1500).fly(8, 1500, true).fly(5, 1000).parts.map(({ color }) => color);
  const order = colors.filter((color, i) => color !== colors[i - 1]);
  expect(order).toEqual([PALE, SENDER, PALE]);
  // Slowing down doesn't turn the last bit into their own.
  expect(new Set(trailing().fly(20, 1000, true).fly(4, 200).parts.map(({ color }) => color))).toEqual(new Set([SENDER]));
});

it('hangs on to the drawn body, and never shows ahead of its middle', () => {
  for (const [speed, share] of [[400, 0.5], [900, 0.75], [1800, 1]]) for (const alpha of [0, 0.05, 0.3, 0.7, 1]) {
    const shot = trailing().fly(20, speed, true);
    const drawn = { x: shot.at.x - speed / 60 * (1 - alpha), y: shot.at.y };
    const { corners, parts } = shot.draw(drawn, alpha);
    const ahead = Math.max(...corners.map(({ x }) => x));
    expect(ahead, `${speed} ${alpha}`).toBeCloseTo(drawn.x, 1);
    // No gap, and full width again where the body ends.
    expect(parts[0].x + parts[0].piece).toBeCloseTo(drawn.x, 1);
    expect(parts.find(({ x }) => x < drawn.x - 22)!.width).toBeGreaterThan(trail.launched * share * 0.85);
  }
});

it('breaks where somebody is put elsewhere, and leaves the old part behind', () => {
  const shot = trailing().fly(20, 1500, true);
  shot.at.y -= 400;
  shot.fly(6, 1500, true);
  const heights = new Set(shot.parts.map(({ y }) => Math.round(y / 50)));
  expect(heights.size).toBe(2);
  for (const { piece } of shot.parts) expect(piece).toBeLessThan(TELEPORT);
});

it('lets go of whoever is out, and starts afresh when they are back', () => {
  const shot = trailing().fly(20, 1500, true);
  const left = shot.at.x;
  shot.at.x += 60;
  shot.observe(undefined);
  expect(shot.parts.length).toBeGreaterThan(10);
  for (const { x } of shot.parts) expect(x).toBeLessThanOrEqual(left + 0.1);
  shot.fly(6, 600);
  for (const { x } of shot.parts) expect(x).toBeLessThanOrEqual(left + 0.1);
  for (let i = 0; i < trail.life * 60; i++) shot.observe(undefined);
  expect(shot.parts).toEqual([]);
});

it('stays as it is for as long as no step passes, and is finite whatever the numbers', () => {
  const shot = trailing().fly(20, 1500);
  const before = shot.parts;
  for (let i = 0; i < 100; i++) shot.draw();
  expect(shot.parts).toEqual(before);
  for (const life of [0, 100]) {
    const { corners } = trailing().fly(200, 0, true).draw(undefined, 0.5, motionFor({ trail: { life } }));
    expect(corners.length).toBeGreaterThan(0);
    expect(corners.flatMap(({ x, y }) => [x, y]).every(Number.isFinite)).toBe(true);
  }
});
