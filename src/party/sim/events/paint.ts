import { bare, spread } from '../paint';
import { COUNTDOWN_TICKS, PAINT } from '../tuning';
import type { GameEvent } from '.';

/** Paint Fight: whoever has the most edges in their colour when time runs out wins. Nobody goes out. */
export const paint: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  start(round) {
    round.paint = bare(round);
  },
  judge(round) {
    if (round.tick <= round.startsAt) return;
    spread(round);
    for (const player of round.players) player.wobble = Math.min(player.wobble, PAINT.wobble);
  },
};
