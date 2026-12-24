import { expect, it } from 'vitest';
import { workedIn } from '../bots/check/play';
import { ARENAS, createRound, step } from '.';
import { EVENTS } from './events';
import { setup } from './fixtures';
import type { BotId, EventId, WeaponId } from './types';
import { WEAPONS } from './weapons';

/** Not crashing is not enough: somebody has to be able to win, whatever everyone holds, and the weapon has to have a part in it. */

const BOTS: readonly BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
/** Longer than any round should take. */
const LONGEST = 150 * 60;

const events = (Object.keys(EVENTS) as EventId[]).filter(event => event !== 'playground');
const pairs = events.flatMap(event => (Object.keys(WEAPONS) as WeaponId[]).map(weapon => ({ event, weapon })))
  // Trading places never catches anybody, so with nothing else to shoot nobody can win that.
  .filter(({ event, weapon }) => event !== 'catch' || weapon !== 'swap');

/** Whether bots get a winner out of one of a few rounds, as one can end in a draw, and whether the weapon hit a rival or the ball. */
function playOut(event: EventId, weapon: WeaponId): { won: boolean; used: boolean } {
  const { id } = ARENAS.find(arena => arena.event === event)!;
  let worked = 0;
  const wins = [1, 2, 3].filter(seed => {
    const round = createRound({ ...setup(event, id, seed), rules: { loadout: [weapon], endless: true, crates: false }, drivers: BOTS.map(bot => ({ kind: 'bot', bot })) });
    while (!round.over && round.tick < LONGEST) {
      step(round, []);
      worked += round.events.filter(event => workedIn(event, round) === weapon).length;
    }
    return round.over && round.winners.length > 0 && round.winners.length < round.players.length;
  });
  return { won: wins.length > 0, used: worked > 0 };
}

it.each(pairs)('somebody wins $event with a $weapon', ({ event, weapon }) => {
  const { won, used } = playOut(event, weapon);
  expect(won).toBe(true);
  // An orb drops the volleyball at the feet of whoever shot it, so bots keep theirs. `swap.test.ts` has that it does trade.
  if (event !== 'volley' || weapon !== 'swap') expect(used).toBe(true);
}, 30_000);
