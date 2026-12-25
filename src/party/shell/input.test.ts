// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { View } from '../render/camera/view';
import { PlayerInputs } from './input';
import { DEFAULT_SETTINGS } from './settings';

afterEach(() => vi.restoreAllMocks());

/** A canvas somewhere in the page, in a window half as wide as the pane, with the view zoomed in on a corner of a map. */
function setUp() {
  const canvas = document.createElement('canvas');
  const [left, top] = [130, 70];
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({ left, top } as DOMRect);
  const view = new View();
  view.resize(960, 540);
  view.show({ x: 3100, y: 1500 }, 1.6);
  const nothing = () => {};
  const inputs = new PlayerInputs({ canvas, settings: () => DEFAULT_SETTINGS, playing: () => true, inMatch: () => true, onPause: nothing, onMouseLost: nothing, onLost: nothing });
  inputs.assign(['keyboard']);
  /** Puts the cursor over a spot in the world. Worked out here again, as the view is what is being tested. */
  const pointAt = (x: number, y: number) => {
    const at = { clientX: left + 480 + (x - 3100) * 0.8, clientY: top + 270 + (y - 1500) * 0.8, movementX: 50, movementY: 0 };
    window.dispatchEvent(Object.assign(new Event('mousemove'), at));
  };
  return { inputs, view, pointAt };
}

it('aims from the player to the cursor, wherever the canvas and the view are', () => {
  const { inputs, view, pointAt } = setUp();
  const player = { x: 2900, y: 1600 };
  for (const [dx, dy] of [[150, -200], [-90, 40], [300, 10]]) {
    pointAt(player.x + dx, player.y + dy);
    const { aim } = inputs.read(0, player, view);
    expect(Math.atan2(aim.y, aim.x)).toBeCloseTo(Math.atan2(dy, dx));
    const crosshair = inputs.crosshair(0, view)!;
    expect(crosshair.x).toBeCloseTo(player.x + dx);
    expect(crosshair.y).toBeCloseTo(player.y + dy);
  }
});

it('keeps the crosshair under a still cursor while the view moves', () => {
  const { inputs, view, pointAt } = setUp();
  pointAt(3200, 1400);
  view.show({ x: 3140, y: 1480 }, 1.6);
  const { aim } = inputs.read(0, { x: 3000, y: 1400 }, view);
  expect(Math.atan2(aim.y, aim.x)).toBeCloseTo(Math.atan2(-20, 240));
  expect(inputs.crosshair(0, view)!.x).toBeCloseTo(3240);
});
