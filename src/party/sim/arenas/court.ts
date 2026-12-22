import type { Arena } from './arena';
import { box, hold, on } from './grid';

/** Two halves and a tall net. The anchors swing you up to where the ball is; it flies straight past them. */
export const court: Arena = {
  id: 'court',
  name: 'Splash Court',
  event: 'volley',
  build: () => ({
    // The floor comes first: that is where points land.
    blocks: [
      box('solid', 0, 30, 60, 4), box('net', 29, 22, 2, 8),
      box('solid', 0, -1, 60, 1), box('solid', -1, -1, 1, 35), box('solid', 60, -1, 1, 35),
      hold(10, 15), hold(22, 12), hold(37, 12), hold(49, 15),
    ],
    spawns: [on(21, 30), on(10, 30), on(38, 30), on(49, 30)],
  }),
};
