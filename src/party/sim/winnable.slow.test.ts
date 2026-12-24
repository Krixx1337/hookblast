import { expect, it } from 'vitest';
import { ARENAS, createRound, step } from '.';
import { EVENTS } from './events';
import { setup } from './fixtures';
import type { BotId, EventId, WeaponId } from './types';
import { WEAPONS } from './weapons';

/** Not crashing is not enough: somebody has to be able to win, whatever everyone holds. */

const BOTS: readonly BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
/** Longer than any round should take. */
const LONGEST = 150 * 60;
/** Nobody can win these yet: see `catches` in interactions.test.ts. */
const GAPS = ['catch grenade', 'catch hammer', 'catch boomerang'];

const events = (Object.keys(EVENTS) as EventId[]).filter(event => event !== 'playground');
const pairs = events.flatMap(event => (Object.keys(WEAPONS) as WeaponId[]).map(weapon => ({ event, weapon })));

/** Whether bots get a winner out of one of a few rounds. One can end in a draw. */
function winnable(event: EventId, weapon: WeaponId): boolean {
  const { id } = ARENAS.find(arena => arena.event === event)!;
  return [1, 2, 3].some(seed => {
    const round = createRound({ ...setup(event, id, seed), rules: { weapon, endless: true, crates: undefined }, drivers: BOTS.map(bot => ({ kind: 'bot', bot })) });
    while (!round.over && round.tick < LONGEST) step(round, []);
    return round.over && round.winners.length > 0 && round.winners.length < round.players.length;
  });
}

it.each(pairs)('somebody wins $event with a $weapon', ({ event, weapon }) => {
  expect(winnable(event, weapon)).toBe(!GAPS.includes(`${event} ${weapon}`));
}, 30_000);
