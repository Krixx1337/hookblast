import { anchor, block, deck, mirror, type Arena } from './arena';

const pin = (x: number, y: number, size = 92) => block('bumper', x - size / 2, y - size / 2, size, size);

/**
 * A pinball table. Two flippers with a drain between them, pins above to ricochet through, and tall
 * bouncy walls with a way out above and below. The pads at the waterline are the second chance.
 */
export const bumper: Arena = {
  id: 'bumper',
  name: 'Bumper Pool',
  event: 'dry',
  water: 1010,
  tideAfter: 18,
  build(roll) {
    const table = [
      // The classic triangle under a high shelf.
      [pin(960, 560), pin(740, 400), pin(1180, 400), ...deck(816, 270, 288), ...deck(252, 520, 192), ...deck(1476, 520, 192)],
      // A mushroom over the drain, with shelves level to it.
      [block('bumper', 860, 600, 200, 56), pin(960, 300), pin(480, 330), pin(1440, 330), ...deck(528, 480, 240), ...deck(1152, 480, 240)],
      // A diagonal chute.
      [pin(560, 330), pin(800, 460), pin(1040, 590), ...deck(1200, 420, 288), ...deck(240, 560, 192), ...deck(890, 250, 144)],
    ][Math.floor(roll() * 3)];
    const layout = {
      blocks: [
        ...deck(300, 800, 528), ...deck(1092, 800, 528), ...table,
        block('bumper', 40, 380, 40, 420), block('bumper', 1840, 380, 40, 420),
        block('bumper', 120, 960, 130, 34), block('bumper', 895, 960, 130, 34), block('bumper', 1670, 960, 130, 34),
        anchor(300, 230), anchor(1620, 230), anchor(960, 130),
      ],
      spawns: [430, 700, 1220, 1490].map(x => ({ x, y: 785 })),
      crates: [420, 720, 1200, 1500],
    };
    return roll() < 0.5 ? layout : mirror(layout);
  },
};
