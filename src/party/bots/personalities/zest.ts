import { floorUnder } from '../../sim/queries';
import type { Personality } from '.';

/** Shoots the floor out from under people, preferably where they were about to land. */
export const zest: Personality = {
  range: 390,
  drive: 1.2,
  caution: 0.5,
  crates: 0.15,
  grabs: 0.1,
  floorShots: 1,
  rest: 0.75,
  blasts: 0.4,
  likes: { throw: 1, slash: 0.7, parry: 0.8, curve: 1.7, orbit: 0.7 },
  prey: (round, _self, { position }) => (floorUnder(round, position)?.block.kind === 'brittle' ? 0.6 : 0.1),
};
