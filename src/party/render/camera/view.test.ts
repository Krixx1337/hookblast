import { describe, expect, it } from 'vitest';
import { paneFor, REACH, View } from './view';

describe('the window', () => {
  it.each([[1280, 720], [1280, 800], [1024, 768], [2520, 1080], [2000, 1024], [600, 900]])('has room for as much as it always shows at %i by %i, without bars', (width, height) => {
    const pane = paneFor(width, height);
    expect(pane.width).toBeGreaterThanOrEqual(REACH.width);
    expect(pane.height).toBeGreaterThanOrEqual(REACH.height);
    expect(pane.width * pane.scale).toBeCloseTo(width);
    expect(pane.height * pane.scale).toBeCloseTo(height);
  });
});

describe('the view', () => {
  function looking(shake = { x: 0, y: 0 }) {
    const view = new View();
    view.resize(1280, 800);
    view.show({ x: 4000, y: 700 }, 1.4, shake);
    return view;
  }

  it('turns the world into the window and back, also in a shake', () => {
    for (const shake of [{ x: 0, y: 0 }, { x: 12, y: -7 }]) {
      const view = looking(shake);
      for (const spot of [{ x: 4000, y: 700 }, { x: 3500.5, y: 1200 }, { x: -90, y: -40 }]) {
        const back = view.toWorld(view.toScreen(spot));
        expect(back.x).toBeCloseTo(spot.x);
        expect(back.y).toBeCloseTo(spot.y);
      }
    }
  });

  it('sees from one corner of the window to the other, and holds still in a shake', () => {
    const view = looking();
    const { left, top, right, bottom } = view.sight;
    const [first, last] = [view.toScreen({ x: left, y: top }), view.toScreen({ x: right, y: bottom })];
    for (const [got, wanted] of [[first.x, 0], [first.y, 0], [last.x, 1280], [last.y, 800]]) expect(got).toBeCloseTo(wanted);
    expect(looking({ x: 12, y: -7 }).sight).toEqual(view.sight);
    // A shake moves the picture, so the mouse points at something else for a moment.
    expect(looking({ x: 12, y: 0 }).toScreen({ x: 4000, y: 700 }).x).toBeGreaterThan(view.toScreen({ x: 4000, y: 700 }).x);
  });
});
