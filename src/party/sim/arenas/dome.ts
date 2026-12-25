import type { Arena } from './arena';
import { box, hold, on, over } from './grid';

/** Enclosed, waterless arena for Bomb Tag: nobody can fall off, only the ticking bomb eliminates you. */
export const dome: Arena = {
  id: 'dome',
  name: 'Bounce Box',
  event: 'fuse',
  size: { cols: 60, rows: 33.75 },
  build: () => ({
    blocks: [
      // Enclosed solid room: floor, ceiling, left wall, right wall (all tile-aligned, non-overlapping).
      box('solid', 0, 31, 60, 3),
      box('solid', 0, 0, 60, 1),
      box('solid', 0, 1, 1, 30),
      box('solid', 59, 1, 1, 30),
      // Simple chase platforms: two side shelves and one center perch, all easy jump height apart.
      box('solid', 7, 24, 11, 1),
      box('solid', 42, 24, 11, 1),
      box('solid', 23, 17, 14, 1),
      // Corner bumpers so nobody gets trapped in a corner.
      box('bumper', 2, 28, 3, 3),
      box('bumper', 55, 28, 3, 3),
      // Hook anchors for fast high-flying chases and escapes.
      hold(15, 14),
      hold(44, 14),
      hold(29, 7),
      hold(29, 24),
    ],
    crates: over(16, 26, 33, 43),
    spawns: [on(12, 31), on(22, 31), on(37, 31), on(47, 31)],
  }),
};
