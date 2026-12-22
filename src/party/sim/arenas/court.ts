import { WIDTH } from '../types';
import { anchor, block, type Arena } from './arena';

/** Two halves and a tall net. The anchors swing you up to where the ball is; it flies straight past them. */
export const court: Arena = {
  id: 'court',
  name: 'Splash Court',
  event: 'volley',
  build: () => ({
    // The floor comes first: that is where points land.
    blocks: [
      block('solid', 0, 950, WIDTH, 130), block('net', 948, 690, 24, 260),
      block('solid', 0, -40, WIDTH, 40), block('solid', -40, -40, 40, 1120), block('solid', WIDTH, -40, 40, 1120),
      anchor(330, 480), anchor(720, 400), anchor(1200, 400), anchor(1590, 480),
    ],
    spawns: [680, 330, 1240, 1590].map(x => ({ x, y: 936 })),
  }),
};
