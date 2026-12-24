import { expect, it } from 'vitest';
import { workedIn } from '../bots/check/play';
import { ARENAS, createRound, step } from '.';
import { EVENTS } from './events';
import { check, setup } from './fixtures';
import { problemWith, type Changes } from './rules';
import type { State } from './state';
import type { BotId, EventId } from './types';

const BOTS: readonly BotId[] = ['pip', 'zest', 'mochi', 'taffy'];
/** Longer than any round should take. */
const LONGEST = 150 * 60;

/** A random weapon each, and now and then a powered-up one in a crate: one line, for every mode that fights. */
const GRAB_BAG: Changes = { loadout: ['grenade', 'hammer', 'boomerang', 'laser'], deal: 'each', crates: { pool: ['grenade', 'hammer', { weapon: 'hammer', mod: 'strong', weight: 0.25 }, { weapon: 'laser', mod: 'quick', weight: 0.25 }] } };

it.each((Object.keys(EVENTS) as EventId[]).filter(event => event !== 'playground'))('a grab bag plays in %s', event => {
  expect(problemWith(event, GRAB_BAG)).toBeUndefined();
  const { id } = ARENAS.find(arena => arena.event === event)!;
  const worked = new Set<string | undefined>();
  let pickups = 0;
  const wins = [1, 2, 3, 4, 5, 6].filter(seed => {
    const round = createRound({ ...setup(event, id, seed), rules: GRAB_BAG, drivers: BOTS.map(bot => ({ kind: 'bot', bot })) }) as State;
    // Not every map drops crates: the pitch, the range and the canvas have no place for them.
    if (!round.crateSpots.length) round.crateSpots = round.spawns.map(({ x }) => x);
    expect(new Set(round.players.map(({ weapon }) => weapon)).size).toBe(round.rules.teams ? 2 : 4);
    while (!round.over && round.tick < LONGEST) {
      step(round, []);
      check(round);
      for (const event of round.events) {
        worked.add(workedIn(event, round));
        if (event.type === 'pickup') pickups++;
      }
    }
    return round.over && round.winners.length > 0 && round.winners.length < round.players.length;
  });
  expect(wins.length).toBeGreaterThan(0);
  expect([...worked]).toEqual(expect.arrayContaining(['grenade', 'hammer', 'boomerang', 'laser']));
  expect(pickups).toBeGreaterThan(0);
}, 30_000);
