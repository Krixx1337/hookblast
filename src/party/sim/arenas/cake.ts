import type { Arena } from './arena';
import { both, mass, on, over, pick, slab } from './grid';

/** Four floors on top of each other. Everyone starts on the top one, and holes lead down. */
export const cake: Arena = {
  id: 'cake',
  name: 'Layer Cake',
  event: 'dry',
  alone: true,
  water: 1008,
  tideAfter: 21,
  build: roll => pick([() => ({
    blocks: [
      ...mass(6, 7, 48),
      ...mass(5, 14, 50).map((tile, i) => (i % 10 < 5 ? tile : { ...tile, tough: true })),
      ...mass(4, 21, 52).map(tile => ({ ...tile, tough: true })),
      ...both([...mass(3, 28, 8).map(tile => ({ ...tile, tough: true })), slab(11, 28, 8), ...mass(19, 28, 11).map(tile => ({ ...tile, tough: true }))]),
    ],
    spawns: [on(12, 7), on(23, 7), on(36, 7), on(47, 7)],
    crates: over(12, 23, 36, 47),
  })], roll),
};
