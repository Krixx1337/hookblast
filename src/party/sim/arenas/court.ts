import type { Arena } from './arena';
import { box, hold, on } from './grid';

export const COURT_FLOOR_ROW = 30;

/**
 * Two halves, a tall net and a curtain above it that only the ball gets through. The anchors swing you up to
 * where the ball is; it flies straight past them. Trampolines in the back corners do the same, and still count
 * as floor for the ball. The bumpers hang from the roof, with no gap above them for the ball to get stuck in.
 */
export const court: Arena = {
  id: 'court',
  name: 'Splash Court',
  event: 'volley',
  build: () => ({
    // The floor comes first: that is where points land.
    blocks: [
      box('solid', 3, COURT_FLOOR_ROW, 54, 4), box('net', 29, 22, 2, 8),
      box('solid', 0, -1, 60, 1), box('solid', -1, -1, 1, 35), box('solid', 60, -1, 1, 35),
      ...[0, 57].flatMap(col => [box('bumper', col, COURT_FLOOR_ROW, 3, 1), box('solid', col, COURT_FLOOR_ROW + 1, 3, 3)]),
      box('bumper', 22, 0, 3, 2), box('bumper', 35, 0, 3, 2),
      hold(10, 15), hold(22, 12), hold(37, 12), hold(49, 15),
    ],
    spawns: [on(21, COURT_FLOOR_ROW), on(10, COURT_FLOOR_ROW), on(38, COURT_FLOOR_ROW), on(49, COURT_FLOOR_ROW)],
    crates: [420, 740, 1180, 1500],
  }),
};
