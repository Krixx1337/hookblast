import { anchor, block, deck, type Arena } from './arena';

/** One of everything, over a bridge that grows back. */
export const playground: Arena = {
  id: 'playground',
  name: 'Playground',
  event: 'playground',
  water: 690,
  build: () => ({
    blocks: [
      block('solid', -40, -200, 40, 920), block('solid', 1280, -200, 40, 920),
      block('solid', 0, 600, 420, 120), block('solid', 860, 600, 420, 120), ...deck(420, 600, 440),
      block('solid', 130, 400, 180), ...deck(490, 330, 300), block('solid', 1040, 400, 180),
      block('bumper', 1090, 572, 90, 28), anchor(320, 160), anchor(640, 110),
    ],
    spawns: [{ x: 330, y: 585 }, { x: 950, y: 585 }, { x: 220, y: 385 }, { x: 1130, y: 385 }],
    crates: [380, 900],
    geysers: [{ x: 64, y: 600, height: 420 }],
    weights: [{ pivot: { x: 930, y: 0 }, length: 260, angle: 0.8, size: 56 }],
  }),
};
