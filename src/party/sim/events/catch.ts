import { add, createCharacterState, distance, normalizeOrZero, scale, sub, vec, type Vec2 } from '@hookblast/physics';
import { arenaOf } from '../arenas';
import { inSight } from '../beam';
import { detach } from '../hooks';
import { catchesOf } from '../queries';
import { alive, emit, random, type Body, type State } from '../state';
import { CATCH, COUNTDOWN_TICKS, TICK_RATE } from '../tuning';
import type { Seat } from '../types';
import { equip } from '../weapons';
import type { GameEvent } from '.';

/** The start furthest from everyone still playing, best of all out of their sight. */
function quietSpot(round: State): Vec2 {
  const others = alive(round);
  const quiet = (spot: Vec2) => Math.min(...others.map(({ position }) =>
    distance(position, spot) + (inSight(round, position, spot) ? 0 : 500)));
  return arenaOf(round.setup.arena).build(() => random(round)).spawns.sort((a, b) => quiet(b) - quiet(a))[0];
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
  victim.caught = { by, tick: round.tick };
  victim.hook.phase = 'idle';
  victim.velocity = vec();
  victim.safeUntil = undefined;
  for (const seat of catchesOf(round, victim.seat)) free(round, round.players[seat]);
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

/** zCatch: one hit catches. Whoever gets caught lets go of everyone they had. */
export const catching: GameEvent = {
  countdown: COUNTDOWN_TICKS,
  start(round) {
    for (const player of round.players) equip(player, 'laser');
    round.clock = CATCH.seconds * TICK_RATE;
  },
  epilogue: trailBubbles,
  judge(round) {
    if (round.tick <= round.startsAt) return;
    round.clock = Math.max(0, round.clock! - 1);
    const hits = round.events.flatMap(event => (event.type === 'beam' && event.hit !== undefined ? [{ by: event.seat, victim: event.hit }] : []));
    // Two who hit each other in the same tick: luck decides, not the seat.
    while (hits.length) {
      const [{ by, victim }] = hits.splice(hits.length > 1 ? Math.floor(random(round) * hits.length) : 0, 1);
      if (!round.players[by].caught && !round.players[victim].caught) catchPlayer(round, round.players[victim], by);
    }
    trailBubbles(round);

    const left = alive(round);
    if (left.length > 1 && round.clock) return;
    const catches = left.map(({ seat }) => catchesOf(round, seat).length);
    const most = Math.max(1, ...catches);
    round.over = true;
    round.winners = left.filter((_, i) => catches[i] === most).map(({ seat }) => seat);
    emit(round, { type: 'over' });
  },
};
