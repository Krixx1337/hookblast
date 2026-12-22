import { anchor, deck, mirror, type Arena, type Layout } from './arena';

const FOOT = 1010;
const jet = (x: number, top: number, width?: number) => ({ x, y: FOOT, height: FOOT - top, width });

const FIELDS: (() => Layout)[] = [
  // Three islands, and a penthouse that is a long climb or one jet away.
  () => ({
    blocks: [
      ...deck(168, 810, 384), ...deck(744, 850, 432), ...deck(1368, 810, 384), ...deck(768, 420, 384),
      ...deck(264, 540, 192), ...deck(1464, 540, 192), anchor(110, 420), anchor(640, 250), anchor(1280, 250), anchor(1810, 420),
    ],
    spawns: [{ x: 480, y: 795 }, { x: 820, y: 835 }, { x: 1100, y: 835 }, { x: 1440, y: 795 }],
    crates: [340, 860, 1060, 1580],
    geysers: [jet(648, 330), jet(1272, 330), jet(84, 450), jet(1836, 450), jet(960, 560, 100)],
  }),
  // A crater: two shores, a rock in the middle and jets all around it.
  () => ({
    blocks: [
      ...deck(120, 800, 480), ...deck(1320, 800, 480), ...deck(864, 860, 192), ...deck(360, 480, 240), ...deck(1320, 480, 240),
      ...deck(864, 560, 192), anchor(180, 380), anchor(740, 270), anchor(1180, 270), anchor(1740, 380),
    ],
    spawns: [{ x: 330, y: 785 }, { x: 550, y: 785 }, { x: 1370, y: 785 }, { x: 1590, y: 785 }, { x: 960, y: 845 }],
    crates: [480, 960, 1440],
    geysers: [jet(732, 300, 88), jet(1188, 300, 88), jet(56, 420), jet(1864, 420)],
  }),
  // Terraces: every step up is a jet or a scramble.
  () => ({
    blocks: [
      ...deck(144, 860, 432), ...deck(768, 700, 384), ...deck(1344, 540, 384), ...deck(1296, 870, 288), ...deck(312, 440, 288),
      anchor(110, 560), anchor(720, 270), anchor(1060, 340), anchor(1500, 230), anchor(1830, 560),
    ],
    spawns: [{ x: 500, y: 845 }, { x: 830, y: 685 }, { x: 1090, y: 685 }, { x: 1380, y: 855 }],
    crates: [380, 900, 1050, 1520],
    geysers: [jet(672, 300, 88), jet(1230, 260, 88), jet(1810, 380), jet(240, 600), jet(960, 420, 96)],
  }),
];

/** Islands with jets between, beside and under them. A jet is a lift, a rescue or a trap. */
export const geyser: Arena = {
  id: 'geyser',
  name: 'Geyser Grounds',
  event: 'dry',
  water: FOOT,
  tideAfter: 18,
  build(roll) {
    const layout = FIELDS[Math.floor(roll() * FIELDS.length)]();
    return roll() < 0.5 ? layout : mirror(layout);
  },
};
