import { LOW_GRAVITY } from '../tuning';
import type { Arena } from './arena';
import { box, mass, hold, line, on, over } from './grid';

/** One of everything, over a bridge that grows back. */
export const playground: Arena = {
  id: 'playground',
  name: 'Playground',
  event: 'playground',
  water: 1040,
  build: () => ({
    blocks: [
      box('solid', -1, -6, 1, 40), box('solid', 60, -6, 1, 40),
      box('solid', 0, 27, 18, 7), box('solid', 42, 27, 18, 7), ...mass(18, 27, 24), ...mass(24, 28, 12),
      box('solid', 7, 20, 7, 1), ...mass(24, 17, 12), box('solid', 46, 20, 7, 1), ...mass(15, 10, 6), ...mass(39, 10, 6),
      box('bumper', 54, 26, 4, 1), hold(10, 9), hold(24, 6), hold(35, 6), hold(49, 9),
    ],
    spawns: [on(14, 27), on(45, 27), on(10, 20), on(49, 20)],
    crates: over(16, 43),
    geysers: [{ x: line(3), y: 864, height: 640, width: 64 }],
    areas: [{ x: line(40), y: 774, radius: 150, change: LOW_GRAVITY }],
    weights: [{ pivot: { x: line(30), y: 0 }, length: 400, angle: 0.5, size: 64 }],
  }),
};
