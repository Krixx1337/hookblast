import type { Arena } from './arena';
import { box, hold, on } from './grid';

export const COURT_FLOOR_ROW = 30;

/** Two halves and a tall net. The anchors swing you up to where the ball is; it flies straight past them. */
export const court: Arena = {
  id: 'court',
  name: 'Splash Court',
  event: 'volley',
  build: () => ({
    // The floor comes first: that is where points land.
    blocks: [
      box('solid', 0, COURT_FLOOR_ROW, 60, 4), box('net', 29, 22, 2, 8),
      box('solid', 0, -1, 60, 1), box('solid', -1, -1, 1, 35), box('solid', 60, -1, 1, 35),
      hold(10, 15), hold(22, 12), hold(37, 12), hold(49, 15),
    ],
    spawns: [on(21, COURT_FLOOR_ROW), on(10, COURT_FLOOR_ROW), on(38, COURT_FLOOR_ROW), on(49, COURT_FLOOR_ROW)],
    crates: [420, 740, 1180, 1500],
  }),
};
