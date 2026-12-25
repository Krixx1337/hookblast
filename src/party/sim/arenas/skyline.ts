import type { Arena, Layout } from './arena';
import { gridOf, hold, line, mass, on, over, slab, tough } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const RIGGINGS: (() => Layout)[] = [
  // Four Masts: four staggered mast-top perches linked by brittle catwalks, a generous anchor grid, and twin lower swinging weights.
  () => ({
    blocks: [
      ...both([
        slab(6, 23, 8), slab(21, 17, 7),
        ...mass(14, 20, 7, 1),
        hold(3, 19), hold(4, 12), hold(15, 13), hold(16, 7), hold(20, 22), hold(25, 9),
      ]),
      slab(26, 25, 8),
      ...mass(28, 17, 4, 1),
      hold(29, 9), hold(29, 21),
    ],
    weights: [
      { pivot: { x: line(17.5), y: line(6) }, length: 460, angle: 0.45, size: 80 },
      { pivot: { x: line(42.5), y: line(6) }, length: 460, angle: -0.45, size: 80 },
    ],
    spawns: [on(8, 23), on(11, 23), on(24, 17), on(35, 17), on(48, 23), on(51, 23)],
    crates: over(10, 24, 35, 49),
  }),
  // Gantry Swing: two high crow's nests over lower decks, a central brittle platform, and opposing swinging weights.
  () => ({
    blocks: [
      ...both([
        slab(5, 14, 10), slab(4, 24, 11),
        hold(2, 20), hold(3, 10), hold(18, 12), hold(19, 19), hold(21, 5),
      ]),
      slab(26, 10, 8),
      ...tough(mass(23, 21, 14, 2)),
      hold(29, 4),
    ],
    weights: [
      { pivot: { x: line(19), y: line(2) }, length: 500, angle: 0.45, size: 96 },
      { pivot: { x: line(41), y: line(2) }, length: 500, angle: -0.45, size: 96 },
    ],
    spawns: [on(8, 24), on(12, 24), on(47, 24), on(51, 24), on(10, 14), on(49, 14)],
    crates: over(10, 29, 30, 49),
  }),
];

/** High rigging and open air: swing from anchor to anchor, ride the weights, and keep your momentum. */
export const skyline: Arena = {
  id: 'skyline',
  name: 'The Rigging',
  event: 'dry',
  size: SIZE,
  water: 1030,
  tideAfter: 16,
  build: roll => pick(RIGGINGS, roll),
};
