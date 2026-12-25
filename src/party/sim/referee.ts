import { inFrost, isFrozen } from './ice';
import { isGone } from './queries';
import { mates, sidesOf, tallyOf, winnersWith } from './rules';
import { emit, type State } from './state';
import { TICK_RATE } from './tuning';
import type { Player } from './types';

/**
 * Says when a round is over and who won, by `rules.goal`. The events only run their things: the tide, the bomb, the bubbles, the
 * paint. The ball games still end themselves.
 */
const off = ({ rules: { goal, practice }, tick, startsAt }: State): boolean => practice || goal.counts === 'goals' || tick <= startsAt;

export function startClock(round: State): void {
  const { goal, practice } = round.rules;
  if (goal.seconds && goal.counts !== 'goals' && !practice) round.clock = goal.seconds * TICK_RATE;
}

/** Before anything is judged, so that everything in a tick goes by the same clock. */
export function stepClock(round: State): void {
  if (off(round) || !round.clock) return;
  round.clock -= 1;
  const seconds = round.clock / TICK_RATE;
  if (round.rules.goal.hurry.includes(seconds)) emit(round, { type: 'hurry', seconds });
}

/** Once everybody who fell in is out, or back. */
export function referee(round: State): void {
  if (off(round)) return;
  for (const event of round.events) {
    if (event.type === 'splash' && event.by !== undefined && event.by !== event.seat && !mates(round, event.by, event.seat)) round.splashes[event.by] += 1;
  }
  const { counts, points = Infinity, golden = 0 } = round.rules.goal;
  const tally = tallyOf(round);
  const most = Math.max(...tally);
  const best = round.players.map(({ seat }) => seat).filter(seat => tally[seat] === most);
  /** Stuck inside a frost pit with `freeze.hold` long enough that gravity isn't pulling them out. */
  const trapped = (player: Player): boolean =>
    !!round.rules.freeze.hold && isFrozen(player) && !player.ice!.smashed
    && inFrost(round, player.position) && round.tick - player.ice!.from >= 45;
  const left = round.players.filter(player => !player.caught && !isGone(player) && !trapped(player)).map(({ seat }) => seat);
  if (sidesOf(round, left) > 1 && most < points) {
    if (round.clock !== 0) return;
    if (golden && sidesOf(round, best) > 1) {
      round.golden ??= 0;
      if (round.golden === 0) emit(round, { type: 'hurry', seconds: 0 });
      if (round.golden++ < golden * TICK_RATE) return;
    }
  }
  // With nobody left, those who went last did best.
  const last = left.length ? left : round.players.filter(({ out }) => out?.tick === round.tick).map(({ seat }) => seat);
  round.over = true;
  round.winners = winnersWith(round, counts === 'nothing' ? last : most ? best : []);
  emit(round, { type: 'over' });
}
