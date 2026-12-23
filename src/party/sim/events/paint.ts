import { bare, spread } from '../paint';
import { emit } from '../state';
import { COUNTDOWN_TICKS, PAINT, TICK_RATE } from '../tuning';
import type { GameEvent } from '.';

/** Paint Fight: whoever has the most edges in their colour when time runs out wins. Nobody goes out. */
export const paint: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  start(round) {
    round.paint = bare(round);
    round.clock = PAINT.seconds * TICK_RATE;
  },
  judge(round) {
    if (round.tick <= round.startsAt) return;
    spread(round);
    // Everyone stays as light as at the start: a hit costs ground and time, never the round.
    for (const player of round.players) player.wobble = 0;
    const left = round.clock! -= 1;
    if (left === PAINT.hurry || left > 0 && left <= 3 * TICK_RATE && left % TICK_RATE === 0) emit(round, { type: 'hurry', seconds: left / TICK_RATE });
    if (left > 0) return;
    const { counts } = round.paint!;
    const most = Math.max(...counts);
    round.over = true;
    round.winners = counts.flatMap((count, seat) => (count === most ? [seat] : []));
    emit(round, { type: 'over' });
  },
};
