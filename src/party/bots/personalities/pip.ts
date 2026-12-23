import type { Player, Round } from '../../sim/types';
import type { Personality } from '.';

/** Match points first, then whoever is in the best shape right now. */
export function strength(round: Round, { seat, wobble, weapon }: Player): number {
  const points = round.setup.standings ?? [];
  const best = Math.max(1, ...points);
  return (points[seat] ?? 0) / best * 0.6 - Math.min(wobble, 1.5) * 0.35 + (weapon === 'grenade' ? 0 : 0.2);
}

/** Hunts whoever is winning, up close and at full speed. */
export const pip: Personality = {
  range: 130,
  drive: 2.8,
  caution: 0.35,
  crates: 0.5,
  grabs: 0.25,
  floorShots: 0.1,
  rest: 0.8,
  blasts: 1,
  likes: { throw: 1, slash: 1.7, parry: 0.8, curve: 0.3, orbit: 1.1 },
  prey(round, self, rival) {
    const rivals = round.players.filter(player => player !== self && !player.out);
    return strength(round, rival) >= Math.max(...rivals.map(player => strength(round, player))) - 0.02 ? 1 : 0;
  },
};
