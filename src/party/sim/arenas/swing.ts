import { anchor, deck, type Arena } from './arena';

/** Barely any floor. Ride the weights, or blast them into somebody. */
export const swing: Arena = {
  id: 'swing',
  name: 'Swing Set',
  event: 'dry',
  water: 672,
  tideAfter: 20,
  build(roll) {
    const wide = roll() < 0.5;
    return {
      blocks: [
        ...deck(130, 490, 192), ...deck(958, 490, 192), ...deck(520, 540, 240),
        ...(wide ? deck(568, 270, 144) : [...deck(370, 330, 96), ...deck(814, 330, 96)]),
        anchor(110, 230), anchor(1170, 230),
      ],
      spawns: [{ x: 190, y: 475 }, { x: 1090, y: 475 }, { x: 580, y: 525 }, { x: 700, y: 525 }],
      crates: [230, 570, 710, 1050],
      weights: [
        { pivot: { x: 415, y: -10 }, length: 400, angle: 0.45, size: 64 },
        { pivot: { x: 865, y: -10 }, length: 400, angle: 0.45, size: 64 },
        ...(wide ? [] : [{ pivot: { x: 640, y: -10 }, length: 210, angle: 0.9, size: 56 }]),
      ],
    };
  },
};
