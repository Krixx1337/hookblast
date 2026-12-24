import { add, distance, length, movingCircleContact, normalizeOrZero, scale, sub } from '@hookblast/physics';
import { influence } from './combat';
import { stagger, type Sweep } from './motion';
import { physicsAt } from './physics';
import { mates } from './rules';
import { alive, emit, type Body, type State } from './state';
import { terrainOf } from './terrain';
import { DT, FLING, HAUL_REST_TICKS, HOLD_TICKS, HOOK_GRAB_RADIUS, TUNING } from './tuning';

/** Let the held rival go. They keep their speed, which is what makes a swing and release a throw. */
export function letGo(round: State, player: Body): void {
  if (player.holding === undefined) return;
  const victim = round.players[player.holding];
  player.holding = undefined;
  // Somebody else may still have them.
  victim.heldBy = round.players.find(({ holding }) => holding === victim.seat)?.seat;
  const speed = length(victim.velocity);
  // Half the daze of a blast: a throw leaves a fresh rival time to hook back.
  if (rested(round, victim)) stagger(victim, speed * FLING.daze);
  victim.flungAt = round.tick;
  influence(round, victim, player.seat, 'hook', 250 + speed * 0.6);
  emit(round, { type: 'fling', seat: player.seat, victim: victim.seat, speed });
}

const rested = (round: State, { flungAt = -Infinity }: Body): boolean => round.tick - flungAt >= FLING.rest;

/** Take the ball off a hook. In football the same player has to wait a moment before hooking it again. */
export function dropBall(round: State, player: Body): void {
  if (player.hauling === undefined) return;
  player.hauling = undefined;
  player.haulAgainAt = round.tick + HAUL_REST_TICKS;
}

/** End a hook from outside. The button must be pressed again to use it. */
export function dropHook(round: State, player: Body): void {
  letGo(round, player);
  player.hookedTo = undefined;
  player.reeling = undefined;
  dropBall(round, player);
  if (player.hook.phase !== 'idle') player.hook.phase = 'retracting';
}

/** Undo every grab a player is part of, before they leave the arena. */
export function detach(round: State, player: Body): void {
  dropHook(round, player);
  for (const holder of round.players) if (holder.holding === player.seat) dropHook(round, holder);
}

function grab(round: State, { player, from, to }: Sweep, rivals: readonly Body[]): { player: Body; victim: Body; reach: number } | undefined {
  let best: Body | undefined;
  let first = Infinity;
  for (const rival of rivals) {
    if (player.reeling !== undefined || player.hauling !== undefined || rival === player || mates(round, player.seat, rival.seat) || rival.immuneUntil > round.tick) continue;
    const still = { start: rival.position, end: rival.position };
    const contact = movingCircleContact({ start: from, end: to }, still, HOOK_GRAB_RADIUS);
    if (contact !== undefined && contact < first) [best, first] = [rival, contact];
  }
  if (!best || terrainOf(round).hooks.castSegment(from, add(from, scale(sub(to, from), first)))) return undefined;
  return { player, victim: best, reach: distance(player.position, best.position) };
}

/** Teeworlds player hooks: the first rival the hook head passes is pulled in, and pulls back a little. */
export function hookRivals(round: State, sweeps: readonly Sweep[]): void {
  const rivals = round.rules.hook ? alive(round) : [];
  // Any number of hooks can hold the same rival. The closest one of a tick counts as their holder.
  const grabs = sweeps.flatMap(sweep => grab(round, sweep, rivals) ?? []).sort((a, b) => b.reach - a.reach);
  for (const { player, victim } of grabs) {
    player.holding = victim.seat;
    player.hookedTo = undefined;
    player.grabbedAt = round.tick;
    player.hook.phase = 'attached';
    victim.heldBy = player.seat;
    emit(round, { type: 'grab', seat: player.seat, victim: victim.seat });
  }
  for (const { player } of sweeps) {
    const { phase, position } = player.hook;
    if (player.holding !== undefined || phase === 'flying') continue;
    emit(round, { type: 'hook', seat: player.seat, action: phase === 'attached' ? 'attach' : 'miss', position: { ...position } });
  }

  const pulls: Pull[] = [];
  for (const player of round.players) {
    if (player.holding === undefined) continue;
    const victim = round.players[player.holding];
    if (player.hook.phase === 'idle') {
      // Letting go on purpose is a throw, and a wobbly rival flies further.
      if (rested(round, victim)) victim.velocity = scale(victim.velocity, 1 + FLING.gain * Math.min(1.5, victim.wobble));
      letGo(round, player);
    }
    else if (round.tick - player.grabbedAt >= HOLD_TICKS) {
      dropHook(round, player);
      emit(round, { type: 'hook', seat: player.seat, action: 'release', position: { ...victim.position } });
    } else {
      player.hook.position = { ...victim.position };
      pulls.push(...tug(round, player, victim));
    }
  }
  heave(pulls);
}

type Movable = Pick<Body, 'position' | 'velocity'>;
export interface Pull { body: Movable; limit: number; x: number; y: number }

/** A tick of a hook pulling at something: it comes to the player, and pulls back a little. */
export function tug(round: State, player: Body, caught: Movable): Pull[] {
  const rope = sub(player.position, caught.position);
  const reach = length(rope);
  if (reach <= TUNING.characterCollisionSize * 1.5) return [];
  const direction = normalizeOrZero(rope);
  const { hookDragAcceleration, hookDragSpeed: limit, hookLength } = physicsAt(round, player.position).move;
  const force = hookDragAcceleration * Math.min(1, reach / hookLength) * DT;
  return [{ body: caught, limit, ...scale(direction, force * 1.5) }, { body: player, limit, ...scale(direction, force * -0.25) }];
}

/** All the pulls of a tick at once, so that nobody's seat matters. */
export function heave(pulls: readonly Pull[]): void {
  for (const { body, limit, x, y } of pulls) {
    body.velocity.x = pull(body.velocity.x, x, limit);
    body.velocity.y = pull(body.velocity.y, y, limit);
  }
}

/** The rope speeds a body up to drag speed, and never slows one that is already faster. */
function pull(speed: number, change: number, limit: number): number {
  if (change < 0) return speed < -limit ? speed : Math.max(-limit, speed + change);
  return speed > limit ? speed : Math.min(limit, speed + change);
}
