import { WIDTH } from '../types';
import { anchor, block, deck, type Arena } from './arena';

/** One of everything, over a bridge that grows back. */
export const playground: Arena = {
  id: 'playground',
  name: 'Playground',
  event: 'playground',
  water: 1020,
  build: () => ({
    blocks: [
      block('solid', -40, -200, 40, 1280), block('solid', WIDTH, -200, 40, 1280),
      block('solid', 0, 880, 576, 200), block('solid', 1344, 880, 576, 200), ...deck(576, 880, 768),
      block('solid', 220, 640, 240), ...deck(768, 560, 384), block('solid', 1460, 640, 240),
      ...deck(480, 340, 192), ...deck(1248, 340, 192),
      block('bumper', 1640, 846, 110, 34), anchor(330, 300), anchor(760, 200), anchor(1160, 200), anchor(1590, 300),
    ],
    spawns: [{ x: 460, y: 865 }, { x: 1460, y: 865 }, { x: 340, y: 625 }, { x: 1580, y: 625 }],
    crates: [520, 1400],
    geysers: [{ x: 90, y: 880, height: 620 }],
    weights: [{ pivot: { x: 1240, y: -10 }, length: 560, angle: 0.45, size: 80 }],
  }),
};
