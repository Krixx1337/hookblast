import type { Personality } from '.';

/** Keeps to safe ground and finishes whoever is already wobbly. */
export const taffy: Personality = {
  range: 400,
  drive: 1,
  caution: 1,
  crates: 0.7,
  grabs: 0.15,
  floorShots: 0,
  rest: 1.15,
  blasts: 0.1,
  likes: { throw: 1, slash: 0.7, parry: 1.7, curve: 0.7, orbit: 0.6 },
  prey(round, self, rival) {
    const wobbliest = Math.max(0.15, ...round.players.map(player => (player === self || player.out ? 0 : player.wobble)));
    return 1.3 * (rival.wobble / wobbliest) ** 2;
  },
};
