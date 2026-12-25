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
/** Rounds to play at most. In volley an orb gets to the ball in only about one of three. */
const TRIES = 8;

const events = (Object.keys(EVENTS) as EventId[]).filter(event => event !== 'playground');
const pairs = events.flatMap(event => (Object.keys(WEAPONS) as WeaponId[]).map(weapon => ({ event, weapon })));

/** Whether bots get a winner out of one of a few rounds, as one can end in a draw, and whether the weapon hit a rival or the ball. Stops once both happened. */
function playOut(event: EventId, weapon: WeaponId): { won: boolean; used: boolean } {
  const { id } = ARENAS.find(arena => arena.event === event)!;
  let [won, used] = [false, false];
  for (let seed = 1; seed <= TRIES && !(won && used); seed++) {
    const round = createRound({ ...setup(event, id, seed), rules: { loadout: [weapon], endless: true, crates: false }, drivers: BOTS.map(bot => ({ kind: 'bot', bot })) });
    while (!round.over && round.tick < LONGEST) {
      step(round, []);
      used ||= round.events.some(event => workedIn(event, round) === weapon);
    }
    won ||= round.over && round.winners.length > 0 && round.winners.length < round.players.length;
  }
  return { won, used };
}

it.each(pairs)('somebody wins $event with a $weapon', ({ event, weapon }) => {
  expect(playOut(event, weapon)).toEqual({ won: true, used: true });
}, 30_000);
