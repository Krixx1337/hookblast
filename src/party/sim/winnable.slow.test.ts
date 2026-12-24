import { expect, it } from 'vitest';
import { ARENAS, createRound, step } from '.';
import { EVENTS } from './events';
import { setup } from './fixtures';
import type { BotId, EventId, WeaponId } from './types';
import { WEAPONS } from './weapons';

/** Not crashing is not enough: somebody has to be able to win, whatever everyone holds, and the weapon has to have a part in it. */

const BOTS: readonly BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
/** Longer than any round should take. */
const LONGEST = 150 * 60;
/** Nobody can win these yet: see `catches` in interactions.test.ts. */
const GAPS = ['catch grenade', 'catch hammer', 'catch boomerang'];
/** These do nothing to the ball yet, and nobody can be hurt: see `beachBall` there. */
const IDLE = ['volley boomerang', 'volley laser'];
/** Smashes by hammer or blast in three rounds. Bodies manage one or two in volley. */
const SMASHES = 10;

const events = (Object.keys(EVENTS) as EventId[]).filter(event => event !== 'playground');
const pairs = events.flatMap(event => (Object.keys(WEAPONS) as WeaponId[]).map(weapon => ({ event, weapon })));

/** Whether bots get a winner out of one of a few rounds, as one can end in a draw, and whether the weapon hit a rival or the ball. */
function playOut(event: EventId, weapon: WeaponId): { won: boolean; used: boolean } {
  const { id } = ARENAS.find(arena => arena.event === event)!;
  let hits = 0;
  let smashes = 0;
  const wins = [1, 2, 3].filter(seed => {
    const round = createRound({ ...setup(event, id, seed), rules: { weapon, endless: true, crates: undefined }, drivers: BOTS.map(bot => ({ kind: 'bot', bot })) });
    while (!round.over && round.tick < LONGEST) {
      step(round, []);
      for (const one of round.events) {
        if (one.type === 'hit' && one.weapon === weapon && one.by !== one.seat || one.type === 'caught') hits++;
        if (one.type === 'touch' && one.smash) smashes++;
      }
    }
    return round.over && round.winners.length > 0 && round.winners.length < round.players.length;
  });
  return { won: wins.length > 0, used: event === 'volley' ? smashes >= SMASHES : hits > 0 };
}

it.each(pairs)('somebody wins $event with a $weapon', ({ event, weapon }) => {
  const pair = `${event} ${weapon}`;
  expect(playOut(event, weapon)).toEqual({ won: !GAPS.includes(pair), used: !IDLE.includes(pair) });
}, 30_000);
