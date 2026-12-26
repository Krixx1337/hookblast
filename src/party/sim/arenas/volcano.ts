import type { Arena, Layout } from './arena';
import { gridOf, hold, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const LAVA = 1030;

const CALDERAS: (() => Layout)[] = [
  // Caldera Bowl: high outer obsidian rims stepping down to a wide, unroofed brittle slag floor in the center.
  () => ({
    blocks: [
      ...both([slab(3, 15, 9), slab(10, 24, 12)]),
      ...mass(22, 24, 16, 2),
      hold(29, 16),
    ],
    spawns: [on(5, 15), on(9, 15), on(50, 15), on(54, 15), on(15, 24), on(44, 24)],
    crates: over(7, 16, 43, 52),
  }),
  // Obsidian Spires: four staggered basalt pillars linked by exposed brittle bridges under open sky.
  () => ({
    blocks: [
      ...both([
        slab(4, 21, 6, 5), slab(19, 17, 6, 4), slab(19, 21, 6, 5),
        ...mass(10, 24, 9, 2),
        hold(1, 17),
      ]),
      ...mass(25, 24, 10, 2),
    ],
    spawns: [on(6, 21), on(53, 21), on(20, 17), on(23, 17), on(36, 17), on(39, 17)],
    crates: over(7, 22, 37, 52),
  }),
];

/** Second World — Volcano: rising lava under brittle obsidian decks. */
export const volcano: Arena = {
  id: 'volcano',
  name: 'Magma Crater',
  event: 'dry',
  size: SIZE,
  water: LAVA,
  tideAfter: 16,
  build: roll => pick(CALDERAS, roll),
};
