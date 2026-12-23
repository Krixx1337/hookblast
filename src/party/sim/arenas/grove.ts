import type { Arena } from './arena';
import { both, box, mass, on, slab } from './grid';

/** Made for boomerangs: walls to bank off, trunks to curve around, and floor to lose one on. */
export const grove: Arena = {
  id: 'grove',
  name: 'Bamboo Grove',
  event: 'dry',
  alone: true,
  water: 1040,
  tideAfter: 40,
  build: () => ({
    blocks: [
      ...both([slab(4, 27, 20), box('solid', 1, 6, 1, 18), slab(8, 18, 10, 1), box('solid', 21, 10, 1, 8)]),
      ...mass(24, 27, 12, 1), slab(25, 14, 10, 1),
    ],
    spawns: [on(8, 27), on(51, 27), on(12, 18), on(47, 18)],
  }),
};
