import { PREYS, RANGES, rollOf, TRAITS, type PreyId, type Trait } from '../temper';
import type { Played } from './play';
import { percentOf, shares } from './shares';

/** What a bot had rolled: who it goes after, and what it has much of. */
export interface Rolled { after: PreyId; high: Trait[] }

export function rolled(seed: number): Rolled {
  const { after, traits } = rollOf(seed);
  return { after, high: TRAITS.filter(trait => traits[trait] > (RANGES[trait].low + RANGES[trait].high) / 2) };
}

/** Shares of the wins, by what the bots had rolled. Only `lucky` ones differ by no more than luck. */
function sharesOf(rounds: readonly Played[]) {
  const share = shares(rounds, ({ tempers }, seat) => tempers[seat]);
  return [
    ...TRAITS.flatMap(trait => {
      const [low, high] = [share(roll => !roll.high.includes(trait)), share(roll => roll.high.includes(trait))];
      // Set to one number for all, it has no halves.
      return low.bots && high.bots ? [{ text: `${trait} ${percentOf(low)}/${percentOf(high)}%`, lucky: low.lucky && high.lucky }] : [];
    }),
    ...PREYS.map(id => {
      const own = share(({ after }) => after === id);
      return { text: `after ${id} ${percentOf(own)}%`, lucky: own.lucky };
    }),
  ];
}

/** What wins more or less often than luck explains. */
export const uneven = (rounds: readonly Played[]): string => sharesOf(rounds).filter(({ lucky }) => !lucky).map(({ text }) => text).join('  ') || 'even';

/** All of it: the low half of every trait against the high one. */
export const byTemper = (rounds: readonly Played[]): string => sharesOf(rounds).map(({ text }) => text).join('  ');
