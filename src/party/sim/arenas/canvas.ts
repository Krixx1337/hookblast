import type { Arena } from './arena';
import { box, on } from './grid';

export const canvas: Arena = {
  id: 'canvas',
  name: 'The Canvas',
  event: 'paint',
  build: () => ({
    blocks: [box('solid', 0, 31, 60, 3), box('solid', 0, 0, 60, 1), box('solid', 0, 1, 1, 30), box('solid', 59, 1, 1, 30)],
    spawns: [on(20, 31), on(10, 31), on(39, 31), on(49, 31)],
  }),
};
