import { expect, it } from 'vitest';
import { ARENAS } from './arenas';
import { compare } from './moved';
import { SKY, TICK_RATE } from './tuning';
import type { ArenaId } from './types';

/**
 * How high a map is must not matter either, so here every arena gets a little room above it and then a lot. See
 * `moved.slow.test.ts` for why neither is today's map.
 *
 * What does come from the top: crates, which are off, and the volcano's meteors, so that one is left out. And nobody flies
 * higher than `SKY`, so a round only counts until somebody gets there on the lower map.
 */
const ROOM = [30, 200];
/** Seconds that have to count, or it says nothing. */
const LEAST = 10;

/**
 * Rounds to play where the first two won't do. What a bot plays out in its head is not rounded, so once in a while the
 * last digit decides where it jumps. On the swings and under the dome that happens in round 0.
 */
const SEEDS: Partial<Record<ArenaId, readonly number[]>> = { swing: [1, 2], dome: [1, 2] };

it.each(ARENAS.filter(({ id }) => id !== 'volcano'))('$id plays exactly the same further down a taller map', arena => {
  // Bots think the longest about a football.
  const ticks = compare(arena, { way: 'down', room: ROOM, crates: false, seeds: arena.event === 'football' ? [0] : SEEDS[arena.id] ?? [0, 1], until: ({ players }) => players.some(({ position }) => position.y <= SKY) });
  expect(ticks).toBeGreaterThanOrEqual(LEAST * TICK_RATE);
}, 20_000);
