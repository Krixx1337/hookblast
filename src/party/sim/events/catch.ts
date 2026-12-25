import { add, createCharacterState, distance, normalizeOrZero, scale, sub, vec, type Vec2 } from '@hookblast/physics';
import { inSight } from '../beam';
import { detach } from '../hooks';
import { catchesOf, finalCatch } from '../queries';
import { sideOf, sidesOf, winnersWith } from '../rules';
import { alive, emit, random, type Body, type State } from '../state';
import { CATCH, COUNTDOWN_TICKS, TICK_RATE } from '../tuning';
import type { Seat } from '../types';
import type { GameEvent } from '.';

/** The start furthest from everyone still playing, best of all out of their sight. */
function quietSpot(round: State): Vec2 {
  const others = alive(round);
  const quiet = (spot: Vec2) => Math.min(...others.map(({ position }) =>
    distance(position, spot) + (inSight(round, position, spot) ? 0 : 500)));
  return [...round.spawns].sort((a, b) => quiet(b) - quiet(a))[0];
}

function free(round: State, player: Body): void {
  const spot = quietSpot(round);
  player.caught = undefined;
  const until = round.tick + CATCH.safeTicks;
  Object.assign(player, createCharacterState(spot), { safeUntil: until, immuneUntil: until, tumble: 0, cooldown: 0, influences: [] });
  emit(round, { type: 'freed', seat: player.seat, position: { ...spot } });
}

function catchPlayer(round: State, victim: Body, by: Seat): void {
  detach(round, victim);
  emit(round, { type: 'caught', seat: victim.seat, by, position: { ...victim.position } });
  victim.hook.phase = 'idle';
  victim.velocity = vec();
  victim.safeUntil = victim.ice = undefined;
  const held = catchesOf(round, victim.seat).map(seat => round.players[seat]);
  victim.caught = { by, tick: round.tick };
  for (const player of held) {
    if (finalCatch(round)) player.caught = { by, tick: round.tick };
    else free(round, player);
  }
}

/** Bubbles hang behind their catcher in a string, oldest first. */
function trailBubbles(round: State): void {
  for (const { seat, position } of alive(round)) {
    let ahead = position;
    for (const held of catchesOf(round, seat)) {
      const bubble = round.players[held];
      const rope = sub(bubble.position, ahead);
      const slack = distance(bubble.position, ahead) - CATCH.rope;
      if (slack > 0) bubble.position = add(bubble.position, scale(normalizeOrZero(rope), -slack * 0.25));
      bubble.hook.position = { ...bubble.position };
      ahead = bubble.position;
    }
  }
}

/** zCatch: one solid hit catches, with any weapon. Whoever gets caught lets go of everyone they had, and in the final hands them over. */
export const catching: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  start(round) {
    round.clock = CATCH.seconds * TICK_RATE;
  },
  epilogue: trailBubbles,
  judge(round) {
    if (round.tick <= round.startsAt) return;
    round.clock = Math.max(0, round.clock! - 1);
    if (round.clock === CATCH.final * TICK_RATE) emit(round, { type: 'hurry', seconds: CATCH.final });
    const hits = [...round.strikes];
    // Two who hit each other in the same tick: luck decides, not the seat.
    while (hits.length) {
      const [{ by, victim }] = hits.splice(hits.length > 1 ? Math.floor(random(round) * hits.length) : 0, 1);
      if (!round.players[by].caught && !round.players[victim].caught) catchPlayer(round, round.players[victim], by);
    }
    trailBubbles(round);

    const left = alive(round);
    if (sidesOf(round, left.map(({ seat }) => seat)) > 1 && round.clock) return;
    const catches = left.map(({ seat }) => left.reduce((sum, other) => sum + (sideOf(round, other.seat) === sideOf(round, seat) ? catchesOf(round, other.seat).length : 0), 0));
    const most = Math.max(1, ...catches);
    round.over = true;
    round.winners = winnersWith(round, left.filter((_, i) => catches[i] === most).map(({ seat }) => seat));
    emit(round, { type: 'over' });
  },
};
