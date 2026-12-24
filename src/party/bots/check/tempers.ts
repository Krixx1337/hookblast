import { PREYS, RANGES, rollOf, TRAITS, type PreyId, type Trait } from '../temper';
import type { Played } from './play';

/** What a bot had rolled: who it goes after, and what it has much of. */
export interface Rolled { after: PreyId; high: Trait[] }

export function rolled(seed: number): Rolled {
  const { after, traits } = rollOf(seed);
  return { after, high: TRAITS.filter(trait => traits[trait] > (RANGES[trait].low + RANGES[trait].high) / 2) };
}

/** A win shared by a team or in a tie counts as a part of one, so 25% is fair in every mode. */
interface Share { bots: number; wins: number }
const percent = ({ bots, wins }: Share): string => `${Math.round(100 * wins / (bots || 1))}`;

/** Shares of the wins, by what the bots had rolled. Only `lucky` ones differ by no more than luck. */
function sharesOf(rounds: readonly Played[]) {
  const all: { roll: Rolled; win: number }[] = [];
  for (const { tempers, winners } of rounds) {
    if (winners.length) tempers.forEach((roll, seat) => { if (roll) all.push({ roll, win: winners.includes(seat) ? 1 / winners.length : 0 }); });
  }
  const share = (which: (roll: Rolled) => boolean): Share => {
    const some = all.filter(({ roll }) => which(roll));
    return { bots: some.length, wins: some.reduce((sum, { win }) => sum + win, 0) };
  };
  const everyone = share(() => true);
  const fair = everyone.wins / (everyone.bots || 1);
  const lucky = ({ bots, wins }: Share) => Math.abs(wins - bots * fair) <= 3 * Math.sqrt(bots * fair * (1 - fair));
  return [
    ...TRAITS.map(trait => {
      const [low, high] = [share(roll => !roll.high.includes(trait)), share(roll => roll.high.includes(trait))];
      return { text: `${trait} ${percent(low)}/${percent(high)}%`, lucky: lucky(low) && lucky(high) };
    }),
    ...PREYS.map(id => {
      const own = share(({ after }) => after === id);
      return { text: `after ${id} ${percent(own)}%`, lucky: lucky(own) };
    }),
  ];
}

/** What wins more or less often than luck explains. */
export const uneven = (rounds: readonly Played[]): string => sharesOf(rounds).filter(({ lucky }) => !lucky).map(({ text }) => text).join('  ') || 'even';

/** All of it: the low half of every trait against the high one. */
export const byTemper = (rounds: readonly Played[]): string => sharesOf(rounds).map(({ text }) => text).join('  ');
