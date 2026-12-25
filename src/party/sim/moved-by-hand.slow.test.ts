import { expect, it } from 'vitest';
import { ARENAS } from './arenas';
import { compare } from './moved';
import { SKY, TICK_RATE } from './tuning';

/**
 * Both maps in `moved-down.slow.test.ts` lie far below the first screen, where a height written down as a number is past
 * on either. Hands on buttons work nothing out, so no last digit can grow, and one map can lie near the top.
 */
/** Whoever mashes buttons falls in early on small maps, and the 3-2-1 is part of it. */
it.each(ARENAS.filter(({ id }) => id !== 'volcano'))('$id plays exactly the same by hand near the top and far down', arena => {
  const ticks = compare(arena, { way: 'down', room: [30, 200], crates: false, byHand: true, until: ({ players }) => players.some(({ position }) => position.y <= SKY) });
  expect(ticks).toBeGreaterThanOrEqual(4 * TICK_RATE);
}, 20_000);
