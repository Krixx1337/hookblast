import { anchor, deck, mirror, type Arena, type Layout } from './arena';

const RIGS: (() => Layout)[] = [
  // Two great pendulums over two chasms.
  () => ({
    blocks: [
      ...deck(96, 780, 288), ...deck(816, 840, 288), ...deck(1536, 780, 288), ...deck(864, 400, 192),
      ...deck(120, 440, 144), ...deck(1656, 440, 144), anchor(600, 180), anchor(1320, 180),
    ],
    spawns: [{ x: 330, y: 765 }, { x: 880, y: 825 }, { x: 1040, y: 825 }, { x: 1590, y: 765 }],
    crates: [240, 900, 1020, 1680],
    weights: [
      { pivot: { x: 600, y: -10 }, length: 620, angle: 0.5, size: 84 },
      { pivot: { x: 1320, y: -10 }, length: 620, angle: 0.5, size: 84 },
    ],
  }),
  // One wrecking ball through the middle, ledges all around it.
  () => ({
    blocks: [
      ...deck(360, 820, 288), ...deck(1272, 820, 288), ...deck(96, 600, 192), ...deck(1632, 600, 192),
      ...deck(408, 380, 192), ...deck(1320, 380, 192), ...deck(888, 900, 144), anchor(200, 260), anchor(960, 160), anchor(1720, 260),
    ],
    spawns: [{ x: 430, y: 805 }, { x: 590, y: 805 }, { x: 1330, y: 805 }, { x: 1490, y: 805 }],
    crates: [504, 960, 1416],
    weights: [{ pivot: { x: 960, y: -10 }, length: 700, angle: 0.55, size: 104 }],
  }),
  // A row of small ones, like monkey bars, over stepping stones.
  () => ({
    blocks: [
      ...deck(120, 720, 240), ...deck(612, 840, 216), ...deck(1092, 840, 216), ...deck(1560, 720, 240), ...deck(840, 560, 240),
      anchor(240, 340), anchor(1680, 340),
    ],
    spawns: [{ x: 300, y: 705 }, { x: 720, y: 825 }, { x: 1200, y: 825 }, { x: 1620, y: 705 }],
    crates: [240, 720, 960, 1200, 1680],
    weights: [
      { pivot: { x: 480, y: 60 }, length: 400, angle: 0.6, size: 72 },
      { pivot: { x: 960, y: -10 }, length: 300, angle: 0.8, size: 72 },
      { pivot: { x: 1440, y: 60 }, length: 400, angle: -0.6, size: 72 },
    ],
  }),
];

/** Barely any floor. Ride the weights, or blast them into somebody. */
export const swing: Arena = {
  id: 'swing',
  name: 'Swing Set',
  event: 'dry',
  water: 1010,
  tideAfter: 18,
  build(roll) {
    const layout = RIGS[Math.floor(roll() * RIGS.length)]();
    return roll() < 0.5 ? layout : mirror(layout);
  },
};
