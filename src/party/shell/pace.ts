import type { Fixture } from './match';

/** How long everything around the fights lasts, in seconds. A press skips the card before a round and the score after it. */

const INTRO = { goal: 2.2, change: 1.6, name: 1.3 };
export const FINALE = 1.2;
/** The last ring lands at 0.89 s, and everything after it has settled by 1.65. */
const RESULT = 1.8;
const LAST_RESULT = 2.6;

/** `first` is the first time this mode comes up in a match. Whoever knows it only has to read what changed. */
export function introSeconds({ decider, variant, twist }: Pick<Fixture, 'decider' | 'variant' | 'twist'>, first: boolean): number {
  if (first || decider) return INTRO.goal;
  return variant || twist ? INTRO.change : INTRO.name;
}

/** The winner of the match gets a moment to enjoy it. */
export const resultSeconds = (decided: boolean): number => (decided ? LAST_RESULT : RESULT);
