import { anchor, deck, mirror, type Arena, type Layout } from './arena';

const HULLS: (() => Layout)[] = [
  // One big hull with a crow's nest, and a dinghy off each end.
  () => ({
    blocks: [
      ...deck(408, 800, 1104), ...deck(816, 430, 288), ...deck(276, 580, 192), ...deck(1452, 580, 192),
      ...deck(96, 900, 144), ...deck(1680, 900, 144),
      anchor(330, 330), anchor(150, 640), anchor(660, 380), anchor(960, 200), anchor(1260, 380), anchor(1590, 330), anchor(1770, 640),
    ],
    spawns: [560, 830, 1090, 1360].map(x => ({ x, y: 785 })),
    crates: [372, 640, 960, 1280, 1548],
  }),
  // Cut in half: two hulls, and a bridge over the drop between them.
  () => ({
    blocks: [
      ...deck(216, 800, 576), ...deck(1128, 800, 576), ...deck(768, 590, 384), ...deck(312, 420, 192), ...deck(1416, 420, 192),
      ...deck(888, 910, 144),
      anchor(110, 520), anchor(660, 330), anchor(960, 250), anchor(1260, 330), anchor(1810, 520),
    ],
    spawns: [{ x: 420, y: 785 }, { x: 690, y: 785 }, { x: 1230, y: 785 }, { x: 1500, y: 785 }, { x: 960, y: 575 }],
    crates: [408, 700, 960, 1220, 1512],
  }),
  // Going down by the bow: three broad steps, with a lookout over the low end.
  () => ({
    blocks: [
      ...deck(144, 880, 528), ...deck(720, 730, 480), ...deck(1272, 580, 432), ...deck(336, 500, 240), ...deck(1392, 860, 240),
      anchor(110, 560), anchor(690, 330), anchor(1100, 270), anchor(1520, 240), anchor(1810, 640),
    ],
    spawns: [{ x: 460, y: 865 }, { x: 800, y: 715 }, { x: 1100, y: 715 }, { x: 1400, y: 565 }],
    crates: [456, 830, 1090, 1480],
  }),
];

/** Broad breakable decks and nothing clever. How the raft floats changes from round to round. */
export const raft: Arena = {
  id: 'raft',
  name: 'The Raft',
  event: 'dry',
  water: 1010,
  tideAfter: 18,
  build(roll) {
    const layout = HULLS[Math.floor(roll() * HULLS.length)]();
    return roll() < 0.5 ? layout : mirror(layout);
  },
};
