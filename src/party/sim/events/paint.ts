import { bare, sharesOf, spread } from '../paint';
import { winnersWith } from '../rules';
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
    for (const player of round.players) player.wobble = Math.min(player.wobble, PAINT.wobble);
    const left = round.clock! -= 1;
    if (left === PAINT.hurry || left > 0 && left <= 3 * TICK_RATE && left % TICK_RATE === 0) emit(round, { type: 'hurry', seconds: left / TICK_RATE });
    if (left > 0) return;
    const shares = sharesOf(round);
    const most = Math.max(...shares);
    round.over = true;
    round.winners = winnersWith(round, shares.flatMap((share, seat) => (share === most ? [seat] : [])));
    emit(round, { type: 'over' });
  },
};
