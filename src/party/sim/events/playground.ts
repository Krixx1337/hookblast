import { distance, length, type Vec2 } from '@hookblast/physics';
import { forgetInfluences } from '../combat';
import { putBack } from '../comeback';
import { floorBelow } from '../queries';
import type { State } from '../state';
import { TICK_RATE } from '../tuning';
import type { GameEvent } from '.';

/** No winners: a dunk puts you straight back, and the floor grows back. */
export const playground: GameEvent = {
  countdown: 0,
  judge(round) {
    forgetInfluences(round);
    fetchDummies(round);
    calmDummies(round);
  },
};

/** Out of sight for this long, and a dummy comes back to whoever is closest. */
const FAR = 1300;
const PATIENCE = 3 * TICK_RATE;
/** It never lands on top of anybody. */
const APART = 150;

function fetchDummies(round: State): void {
  const people = round.players.filter(({ driver }) => driver.kind === 'human');
  if (!people.length || !round.returns.length) return;
  const astray = round.astray ??= [];
  for (const dummy of round.players.filter(({ driver }) => driver.kind === 'dummy')) {
    const away = (at: Vec2) => Math.min(...people.map(({ position }) => distance(position, at)));
    if (away(dummy.position) < FAR) {
      astray[dummy.seat] = undefined;
      continue;
    }
    const since = astray[dummy.seat] ??= round.tick;
    if (round.tick - since < PATIENCE) continue;
    astray[dummy.seat] = undefined;
    const [spot] = round.returns.filter(at => away(at) > APART && floorBelow(round, at)).sort((a, b) => away(a) - away(b));
    if (spot) putBack(round, dummy, spot);
  }
}

/** Left alone for this long, and a dummy is as good as new. Nothing else here would ever steady it. */
const CALM_TICKS = 2 * TICK_RATE;
/** Slower than this counts as standing still. */
const STILL = 10;

function calmDummies(round: State): void {
  const still = round.still ??= [];
  for (const dummy of round.players.filter(({ driver }) => driver.kind === 'dummy')) {
    const { seat, grounded, velocity, heldBy, hitAt } = dummy;
    if (!grounded || length(velocity) > STILL || heldBy !== undefined || hitAt === round.tick) still[seat] = undefined;
    else if (round.tick - (still[seat] ??= round.tick) >= CALM_TICKS) dummy.wobble = 0;
  }
}
