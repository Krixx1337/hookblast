import type { Vec2 } from '@hookblast/physics';

/** How a round is filmed. Plain data, so a mode or a map only says what it wants different. */
export interface CameraPlan {
  /** Furthest and closest that `group` goes. */
  zoom: readonly [number, number];
  /** Room it leaves around people, in world pixels. */
  room: number;
  /** People can move this far before it does, so that a mouse keeps pointing at the same spot. */
  slack: Readonly<Vec2>;
}

export const DEFAULTS: CameraPlan = { zoom: [0.5, 1], room: 260, slack: { x: 90, y: 60 } };
