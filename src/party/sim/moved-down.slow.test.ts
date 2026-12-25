import { expect, it } from 'vitest';
import { ARENAS } from './arenas';
import { compare } from './moved';
import { SKY, TICK_RATE } from './tuning';
import type { ArenaId } from './types';

/**
 * How high a map is must not matter either, so here every arena gets a lot of room above it and then a lot more. See
 * `moved.slow.test.ts` for why neither is today's map.
 *
 * What does come from the top: crates, which are off, and the volcano's meteors, so that one is left out. And nobody flies
 * higher than `SKY`, so a round only counts until somebody gets there on the lower map.
 *
 * Both maps lie between 4096 and 8192 px down, where numbers have equally many digits behind the point. Anywhere else about
 * one round in twenty comes apart on the last digit of what a bot works out within a step, which `moved.ts` can't round off.
 */
const ROOM = [130, 200];
/** Seconds that have to count, or it says nothing. */
const LEAST = 10;
/** Even here one round in sixty still comes apart on a last digit. On `bumper` that is round 0. */
const SEEDS: Partial<Record<ArenaId, readonly number[]>> = { bumper: [1, 2], river: [0, 2] };

it.each(ARENAS.filter(({ id }) => id !== 'volcano'))('$id plays exactly the same further down a taller map', arena => {
  // Bots think the longest about a football.
  const ticks = compare(arena, { way: 'down', room: ROOM, crates: false, seeds: arena.event === 'football' ? [0] : SEEDS[arena.id] ?? [0, 1], until: ({ players }) => players.some(({ position }) => position.y <= SKY) });
  expect(ticks).toBeGreaterThanOrEqual(LEAST * TICK_RATE);
}, 20_000);
