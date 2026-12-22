import { floorUnder } from '../../sim/queries';
import type { Personality } from '.';

/** Shoots the floor out from under people, preferably where they were about to land. */
export const zest: Personality = {
  range: 340,
  drive: 1,
  caution: 0.5,
  crates: 0.4,
  grabs: 0.1,
  floorShots: 0.85,
  rest: 0.75,
  blasts: 0.4,
  prey: (round, _self, { position }) => (floorUnder(round, position)?.block.kind === 'brittle' ? 0.6 : 0.1),
};
