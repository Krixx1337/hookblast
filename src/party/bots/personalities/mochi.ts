import { distance } from '@hookblast/physics';
import { floorUnder } from '../../sim/queries';
import type { Personality } from '.';

/** Hooks people and flings them off ledges. */
export const mochi: Personality = {
  range: 240,
  drive: 1.3,
  caution: 0.35,
  crates: 0.3,
  grabs: 1,
  floorShots: 0.1,
  rest: 1.2,
  blasts: 0.3,
  likes: { throw: 1, slash: 0.9, parry: 0.6, curve: 0.5, orbit: 1.7 },
  // Whoever is in reach, best of all already in the air.
  prey: (round, self, { position }) =>
    Math.max(0, 1 - distance(self.position, position) / 700) + (floorUnder(round, position) ? 0 : 0.4),
};
