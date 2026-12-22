import { distance } from '@hookblast/physics';
import type { Personality } from '.';

/** Hooks people and flings them off ledges. */
export const mochi: Personality = {
  range: 240,
  caution: 0.35,
  crates: 0.3,
  grabs: 1,
  floorShots: 0.1,
  rest: 1.2,
  blasts: 0.3,
  prey: (_round, self, rival) => Math.max(0, 1 - distance(self.position, rival.position) / 700),
};
