import { describe, expect, it } from 'vitest';
import { DEFAULTS, type ShotId } from './plans';
import { Rig } from './rig';
import type { Scene } from './shots';
import { REACH, View } from './view';

const { width: WIDTH, height: HEIGHT } = REACH;

/** A camera on a map of one screen, in a window of this size. */
function set(width: number = WIDTH, height: number = HEIGHT) {
  const view = new View();
  view.resize(width, height);
  const rig = new Rig(view);
  const film = (id: ShotId, what: Partial<Scene> = {}, frames = 1, drama = 0) => {
    for (let i = 0; i < frames; i++) rig.advance(1 / 60, id, { size: REACH, pane: view.pane, plan: DEFAULTS, close: 1, crowd: [], loose: [], ...what }, drama);
    return { ...view.focus, ...view.sight, zoom: view.zoom };
  };
  return { rig, view, film };
}

const view = (x: number, width?: number) => {
  const { left, right, bottom, zoom } = set(width).film('map', { loose: [{ x: 900, y: 400 }, { x, y: 400 }] }, 240);
  return { left, right, bottom, zoom };
};
const following = (x: number, y: number, close = 1) => set().film('follow', { you: { x, y }, close }, 240);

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
  it('stops at the bottom of a map that asks for it, and has the mouse still point at the same spot', () => {
    const plan = { ...DEFAULTS, floor: true };
    for (const close of [0.7, 1, 1.6]) {
      const { film, view } = set();
      const at = (y: number, drama = 0) => film('follow', { you: { x: 300, y }, close, plan, size: { width: WIDTH * 3, height: 1620 } }, 240, drama);
      expect(at(1400).bottom).toBeCloseTo(1620);
      expect(view.focus.x).toBeCloseTo(300);
      const { x, y } = view.toScreen({ x: 300, y: 1400 });
      expect(y).toBeGreaterThan(HEIGHT / 2);
      const pointed = view.toWorld({ x: x + 60 * close, y: y - 80 * close });
      expect(pointed.x).toBeCloseTo(360);
      expect(pointed.y).toBeCloseTo(1320);
      expect(at(500).y).toBeCloseTo(500);
      expect(at(-400).y).toBeCloseTo(-400);
      expect(at(1400, 1).bottom).toBeLessThanOrEqual(1620.01);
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
    expect(view(-200, WIDTH * 2).zoom).toBeCloseTo(1);
  });
});

describe('a small map', () => {
  it('fills the window, up to a point', () => {
    const at = (width: number, height: number) => set().film('map', { size: { width, height } });
    expect(at(1536, 864)).toMatchObject({ x: 768, y: 432, zoom: 1.25, left: 0, right: 1536 });
    expect(at(1600, 1080)).toMatchObject({ x: 800, zoom: 1, left: -160 });
    expect(at(640, 360)).toMatchObject({ x: 320, y: 180, zoom: 1.5 });
  });
});

describe('another shot', () => {
  const size = { width: WIDTH * 3, height: 1620 };
  const shots = { follow: { you: { x: 250, y: 900 }, close: 1.6 }, group: { crowd: [{ x: 1500, y: 800 }, { x: 3300, y: 1200 }] }, map: {} };
  const ids = Object.keys(shots) as ShotId[];

  it('glides there and ends exactly on it, from any to any', () => {
    for (const from of ids) {
      for (const to of ids) {
        if (from === to) continue;
        const { film } = set();
        const start = film(from, { size, ...shots[from] }, 60);
        const wanted = set().film(to, { size, ...shots[to] });
        let last = start;
        for (let i = 0; i < 30; i++) {
          const next = film(to, { size, ...shots[to] });
          for (const side of ['left', 'right', 'top', 'bottom'] as const) {
            expect(Math.abs(next[side] - last[side]), `${from} to ${to}, frame ${i}`).toBeLessThanOrEqual(Math.abs(wanted[side] - start[side]) * 0.07 + 1e-6);
          }
          last = next;
        }
        for (const key of ['x', 'y', 'zoom'] as const) expect(last[key], `${from} to ${to}`).toBeCloseTo(wanted[key], 6);
      }
    }
  });

  it('ends right on a player who keeps running', () => {
    const { film } = set();
    film('map', {}, 10);
    for (let i = 0; i <= 24; i++) film('follow', { you: { x: 300 + i * 15, y: 500 } });
    for (let i = 25; i < 40; i++) expect(film('follow', { you: { x: 300 + i * 15, y: 500 } }).x).toBeCloseTo(300 + i * 15, 6);
  });

  it('changes its mind halfway without a jump', () => {
    const { film } = set();
    film('follow', { you: { x: 100, y: 500 } });
    const halfway = film('map', {}, 12).x;
    expect(film('follow', { you: { x: 100, y: 500 } }).x).toBeCloseTo(halfway, -2);
    expect(film('follow', { you: { x: 100, y: 500 } }, 30).x).toBeCloseTo(100, 6);
  });

  it('is there at once while paused', () => {
    const { rig, view, film } = set();
    film('follow', { you: { x: 250, y: 500 } }, 10);
    const map = { size: REACH, pane: view.pane, plan: DEFAULTS, close: 1, crowd: [], loose: [] };
    rig.advance(0, 'map', map);
    expect(view.focus.x).toBe(WIDTH / 2);
    expect(film('map').x).toBe(WIDTH / 2);
  });

  it('starts in place at the chosen zoom', () => {
    expect(set().film('follow', { you: { x: 400, y: 500 }, close: 0.7 })).toMatchObject({ x: 400, y: 500, zoom: 0.7 });
  });
});

describe('the last knockout', () => {
  const size = { width: WIDTH * 3, height: 1620 };
  const far = { x: 5000, y: 1500 };

  it('is in view in every shot, while it moves closer, and stays there', () => {
    for (const [id, what] of [['follow', { you: { x: 300, y: 500 } }], ['group', { crowd: [{ x: 700, y: 800 }] }], ['map', {}]] as const) {
      const { rig, film } = set();
      const before = film(id, { size, ...what }, 60);
      rig.look(far);
      const { left, right, top, bottom, zoom } = film(id, { size, ...what }, 40, 1);
      expect(far.x > left + 80 && far.x < right - 80 && far.y > top + 80 && far.y < bottom - 80, id).toBe(true);
      expect(zoom / before.zoom).toBeCloseTo(1.16, 1);
      const after = film(id, { size, ...what }, 120);
      expect(after.zoom).toBeCloseTo(before.zoom, 3);
      expect(far.x < after.right - 80 && far.y < after.bottom - 80, id).toBe(true);
    }
  });

  it('on one screen never shows more than the window did, unless it was off the map', () => {
    const { rig, film } = set();
    film('map');
    rig.look({ x: 1910, y: 1000 });
    const { right, bottom } = film('map', {}, 40, 1);
    expect(right).toBeLessThanOrEqual(WIDTH + 1e-6);
    expect(bottom).toBeLessThanOrEqual(HEIGHT + 1e-6);
    rig.look({ x: -300, y: 900 });
    expect(film('map', {}, 60, 1).left).toBeLessThan(-400);
  });

  it('without one it only moves closer', () => {
    const { film } = set();
    film('follow', { you: { x: 300, y: 500 } });
    expect(film('follow', { you: { x: 300, y: 500 } }, 40, 1)).toMatchObject({ x: 300, y: 500 });
  });
});
