import { anchor, block, deck, mirror, type Arena } from './arena';

/**
 * Side walls throw you back into the fight, but there is a way out above and below them. The two pads
 * at the waterline are the second chance for whoever drops off the deck near them.
 */
export const bumper: Arena = {
  id: 'bumper',
  name: 'Bumper Pool',
  event: 'dry',
  water: 672,
  tideAfter: 22,
  build(roll) {
    const pins = [
      [block('bumper', 330, 300, 76, 76), block('bumper', 874, 300, 76, 76), block('bumper', 586, 170, 108, 48)],
      [block('bumper', 430, 230, 76, 76), block('bumper', 774, 230, 76, 76), block('bumper', 602, 330, 76, 48)],
      [block('bumper', 360, 330, 76, 76), block('bumper', 600, 240, 76, 76), block('bumper', 850, 150, 76, 76)],
    ][Math.floor(roll() * 3)];
    const layout = {
      blocks: [
        ...deck(256, 500, 768), ...pins,
        block('bumper', 24, 230, 34, 250), block('bumper', 1222, 230, 34, 250),
        block('bumper', 110, 632, 110, 30), block('bumper', 1060, 632, 110, 30),
        anchor(190, 170), anchor(1090, 170), anchor(640, 80),
      ],
      spawns: [310, 530, 750, 970].map(x => ({ x, y: 485 })),
      crates: [500, 640, 780],
    };
    return roll() < 0.5 ? layout : mirror(layout);
  },
};
