import { emit } from '../state';
import { COUNTDOWN_TICKS, TICK_RATE } from '../tuning';
import type { GameEvent } from '.';

/** Paint Fight. A stub: ends in a draw after five seconds. */
export const paint: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  judge(round) {
    if (round.tick < round.startsAt + 5 * TICK_RATE) return;
    round.over = true;
    emit(round, { type: 'over' });
  },
};
