import { block, type Arena } from './arena';

/** Two halves and a net. The ceiling is just out of sight, and good for hooks. */
export const court: Arena = {
  id: 'court',
  name: 'Splash Court',
  event: 'volley',
  build: () => ({
    // The floor comes first: that is where points land.
    blocks: [
      block('solid', 0, 620, 1280, 100), block('net', 630, 450, 20, 170),
      block('solid', 0, -40, 1280, 40), block('solid', -40, -40, 40, 760), block('solid', 1280, -40, 40, 760),
    ],
    spawns: [415, 190, 865, 1090].map(x => ({ x, y: 606 })),
  }),
};
