import type { Arena } from './arena';
import { box, hold, on } from './grid';

const COURT_FLOOR_ROW = 30;

/**
 * Two halves, a tall net and a curtain above it that only the ball gets through. The anchors swing you up to
 * where the ball is; it flies straight past them. Trampolines in the back corners do the same, and still count
 * as floor for the ball.
 */
export const court: Arena = {
  id: 'court',
  name: 'Splash Court',
  event: 'volley',
  size: { cols: 60, rows: 33.75 },
  build: () => ({
    // The floor comes first: that is where points land.
    blocks: [
      box('solid', 3, COURT_FLOOR_ROW, 54, 4), box('net', 29, 22, 2, 8),
      box('solid', 0, -1, 60, 1), box('solid', -1, -1, 1, 35), box('solid', 60, -1, 1, 35),
      ...[0, 57].flatMap(col => [box('bumper', col, COURT_FLOOR_ROW, 3, 1), box('solid', col, COURT_FLOOR_ROW + 1, 3, 3)]),
      hold(10, 18), hold(22, 15), hold(37, 15), hold(49, 18),
    ],
    spawns: [on(21, COURT_FLOOR_ROW), on(10, COURT_FLOOR_ROW), on(38, COURT_FLOOR_ROW), on(49, COURT_FLOOR_ROW)],
    crates: [420, 740, 1180, 1500],
  }),
};
