import type { Size } from '../../sim/types';
import { DEFAULTS, FURTHEST } from './plans';
import { MAX_SHIFT } from './rig';
import { ASTRAY, fitOf, LARGEST } from './shots';
import { REACH } from './view';

/** The windows it is made for, width by height: from two monitors side by side to one on its end. */
const WIDEST = 32 / 9;
const TALLEST = 2 / 3;
/** A shake counts for a few pixels more while the view is opened up to the sides. */
const SPARE = 8;

/** Half of what is on screen along one side of the window, shake included. */
const half = (pane: number, zoom: number): number => (pane / 2 + MAX_SHIFT) / zoom;

/**
 * How far past the sides and the bottom of a map any shot can see. Sea and ground go on that far. The top is all sky, and that
 * goes along with the view. `furthest` is how far out `group` goes.
 */
export function pastOf(size: Readonly<Size>, furthest = DEFAULTS.zoom[0]): { x: number; y: number } {
  const [wide, high] = [{ width: REACH.height * WIDEST, height: REACH.height }, { width: REACH.width, height: REACH.width / TALLEST }];
  const map = (pane: Size) => Math.min(LARGEST, fitOf(size, pane));
  // Dead in the middle, also of somebody far off the side. Nobody gets that far below a map, but there it does no harm.
  const follow = half(wide.width, FURTHEST) + ASTRAY;
  // On a map narrower than the view, with somebody off one side. It never looks below the map.
  const group = half(wide.width, furthest) - size.width / 2 + ASTRAY;
  // Opened up on one side only. The bottom stays where it is then.
  const whole = { x: half(wide.width, map(wide)) - size.width / 2 + ASTRAY, y: half(high.height, map(high)) - size.height / 2 };
  const up = (most: number) => Math.ceil((most + SPARE) / 100) * 100;
  return { x: up(Math.max(follow, group, whole.x)), y: up(Math.max(follow, whole.y)) };
}
