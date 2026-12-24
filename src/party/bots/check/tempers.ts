import { PREYS, RANGES, rollOf, TRAITS, type PreyId, type Trait } from '../temper';
import type { Played } from './play';

/** What a bot had rolled: who it goes after, and what it has much of. */
export interface Rolled { after: PreyId; high: Trait[] }

export function rolled(seed: number): Rolled {
  const { after, traits } = rollOf(seed);
  return { after, high: TRAITS.filter(trait => traits[trait] > (RANGES[trait].low + RANGES[trait].high) / 2) };
}

/** A win shared by a team or in a tie counts as a part of one, so 25% is fair in every mode. */
interface Share { bots: number; wins: number; /** No further from fair than luck explains. */ lucky: boolean }
const percent = ({ bots, wins }: Pick<Share, 'bots' | 'wins'>): string => `${Math.round(100 * wins / (bots || 1))}`;

/** Shares of the wins, by what the bots had rolled. Only `lucky` ones differ by no more than luck. */
function sharesOf(rounds: readonly Played[]) {
  const played = rounds.filter(({ winners }) => winners.length).map(({ tempers, winners }) =>
    tempers.flatMap((roll, seat) => (roll ? [{ roll, win: winners.includes(seat) ? 1 / winners.length : 0 }] : [])));
  const share = (which: (roll: Rolled) => boolean): Share => {
    let [bots, wins, off, spread] = [0, 0, 0, 0];
    // Round by round: there is one win to share in each, so its bots don't win or lose on their own.
    for (const all of played) {
      const some = all.filter(({ roll }) => which(roll));
      const won = (of: typeof all) => of.reduce((sum, { win }) => sum + win, 0);
      const extra = all.length ? won(some) - some.length * won(all) / all.length : 0;
      bots += some.length;
      wins += won(some);
      off += extra;
      spread += extra ** 2;
    }
    return { bots, wins, lucky: Math.abs(off) <= 3 * Math.sqrt(spread) };
  };
  return [
    ...TRAITS.flatMap(trait => {
      const [low, high] = [share(roll => !roll.high.includes(trait)), share(roll => roll.high.includes(trait))];
      // Set to one number for all, it has no halves.
      return low.bots && high.bots ? [{ text: `${trait} ${percent(low)}/${percent(high)}%`, lucky: low.lucky && high.lucky }] : [];
    }),
    ...PREYS.map(id => {
      const own = share(({ after }) => after === id);
      return { text: `after ${id} ${percent(own)}%`, lucky: own.lucky };
    }),
  ];
}

/** What wins more or less often than luck explains. */
export const uneven = (rounds: readonly Played[]): string => sharesOf(rounds).filter(({ lucky }) => !lucky).map(({ text }) => text).join('  ') || 'even';

/** All of it: the low half of every trait against the high one. */
export const byTemper = (rounds: readonly Played[]): string => sharesOf(rounds).map(({ text }) => text).join('  ');
