import { distance } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '.';
import { check, setup } from './fixtures';
import { SIZED } from './sizes';
import type { State } from './state';
import { BODY_RADIUS, TICK_RATE } from './tuning';
import type { BotId } from './types';

const BOTS: readonly BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
/** Longer than any round should take. */
const LONGEST = 100 * TICK_RATE;
/** Nobody stays this near to one spot for this long, unless they are stuck. */
const STUCK = { radius: BODY_RADIUS * 3, ticks: 15 * TICK_RATE };

describe.each(SIZED)('bots play $event on a $name map', ({ name, event, arena }) => {
  let points = 0;
  // Bots have more to think about on the big ones. Not every round of football has a goal, so that always gets two.
  const seeds = event !== 'football' && (name === 'large' || name === 'wide') ? [1] : [1, 2];

  it.each(seeds)('to the end, with seed %i', seed => {
    const round = createRound({ ...setup(event, arena, seed), drivers: BOTS.map(bot => ({ kind: 'bot', bot })) }) as State;
    const camps = round.players.map(({ position }) => ({ spot: { ...position }, since: 0 }));
    const sides = new Set<number>();
    while (!round.over && round.tick < LONGEST) {
      step(round, []);
      check(round);
      for (const event of round.events) {
        if (event.type === 'touch') sides.add(event.seat >> 1);
        if (event.type === 'point') points += 1;
      }
      for (const { seat, position, out, caught } of round.players) {
        if (out || caught || distance(position, camps[seat].spot) > STUCK.radius) camps[seat] = { spot: { ...position }, since: round.tick };
        // A keeper far from the ball has nothing better to do.
        if (!round.ball) expect(round.tick - camps[seat].since, `seed ${seed}, seat ${seat} at ${position.x}, ${position.y}`).toBeLessThan(STUCK.ticks);
      }
    }
    expect(round.over, `seed ${seed}`).toBe(true);
    if (round.ball) expect(sides.size, `seed ${seed}`).toBe(2);
  });

  // Of the rounds above together.
  if (event === 'football') it('with a goal', () => expect(points).toBeGreaterThan(0));
});
