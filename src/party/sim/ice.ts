import { dropHook } from './hooks';
import { effectOf } from './mods';
import { isGone } from './queries';
import { carried } from './spear';
import { alive, emit, type Body, type State } from './state';
import { BODY_RADIUS, DT, RISING_FROST, STUCK, TICK_RATE } from './tuning';
import type { Input, ModId, Player, Round, Seat } from './types';

/**
 * Freezing: a block of ice around somebody, who can't do anything until it melts. It comes from a weapon or from
 * frost in the air, and `Rules.freeze` has the numbers. The next hit smashes it and throws whoever is inside.
 */

export const isFrozen = ({ ice, out }: Pick<Player, 'ice' | 'out'>): boolean => !!ice && !out;

/** Just thawed or just back in, or hot from the bomb. */
export const cannotFreeze = (round: Pick<Round, 'tick' | 'bomb'>, { seat, ice, warmUntil = 0 }: Pick<Player, 'seat' | 'ice' | 'warmUntil'>): boolean =>
  !!ice || warmUntil > round.tick || round.bomb?.holder === seat;

/** What a hit does about ice: makes it, breaks it, or neither. */
export function chillOf(round: State, victim: Body, mod?: ModId): 'freeze' | 'smash' | undefined {
  if (victim.ice) return victim.ice.smashed ? undefined : 'smash';
  return effectOf(mod) === 'freeze' && !cannotFreeze(round, victim) && victim.immuneUntil <= round.tick ? 'freeze' : undefined;
}

/** `by` nobody: the frost did it. */
export function freeze(round: State, victim: Body, by?: Seat): void {
  if (cannotFreeze(round, victim)) return;
  victim.ice = { from: round.tick, until: round.tick + round.rules.freeze.ticks, ...(by !== undefined && { by }) };
  // A wind-up must not count as let go, or it would throw.
  victim.charge = undefined;
  victim.swing = undefined;
  victim.jumpBuffer = 0;
  dropHook(round, victim);
  emit(round, { type: 'freeze', seat: victim.seat, position: { ...victim.position }, ...(by !== undefined && { by }) });
}

/** A hit on somebody frozen: only a little of the ice is left, for the flight. */
export function smashIce(round: State, victim: Body, by: Seat): void {
  const { ice } = victim;
  if (!ice || ice.smashed) return;
  ice.smashed = true;
  ice.until = Math.min(ice.until, round.tick + round.rules.freeze.left);
  emit(round, { type: 'smash', seat: victim.seat, by, position: { ...victim.position } });
}

function thaw(round: State, player: Body): void {
  player.ice = undefined;
  player.warmUntil = round.tick + round.rules.freeze.safe;
  emit(round, { type: 'thaw', seat: player.seat, position: { ...player.position } });
}

/** Stuck in frost that holds. Only a hit gets them out. */
export const isStuck = (round: Pick<Round, 'rules' | 'frost' | 'tick'>, player: Pick<Player, 'ice' | 'out' | 'position'>): boolean =>
  !!round.rules.freeze.hold && isFrozen(player) && !player.ice!.smashed && round.tick - player.ice!.from >= STUCK && inFrost(round, player.position);

/** Why somebody isn't in the round right now, if they aren't: out for good, or caught or stuck until somebody frees them. */
export function awayOf(round: Pick<Round, 'rules' | 'frost' | 'tick'>, player: Player): 'out' | 'caught' | 'stuck' | undefined {
  if (isGone(player)) return 'out';
  if (player.caught) return 'caught';
  return isStuck(round, player) ? 'stuck' : undefined;
}

/** From the warning on. */
export const frostRises = ({ rules: { freeze: { rises } }, frost, tick, startsAt }: Round): boolean =>
  !!rises && frost.length > 0 && tick - startsAt >= rises * TICK_RATE - RISING_FROST.warning;

/** The lowest frost grows upwards, until nobody can stay out of it. */
function raise(round: State): void {
  const { rises } = round.rules.freeze;
  if (!rises || round.over || !round.frost.length) return;
  const since = round.tick - round.startsAt - rises * TICK_RATE;
  if (since === -RISING_FROST.warning) emit(round, { type: 'tide', phase: 'warning', frost: true });
  if (since === 0) emit(round, { type: 'tide', phase: 'rising', frost: true });
  if (since <= 0) return;
  const bottom = Math.max(...round.frost.map(({ y, height }) => y + height));
  for (const zone of round.frost) {
    if (zone.y + zone.height < bottom) continue;
    const step = Math.min(Math.max(0, zone.y), RISING_FROST.speed * DT);
    zone.y -= step;
    zone.height += step;
    // It takes over whatever frost it grows into, so that they never overlap.
    for (const other of round.frost) {
      if (other !== zone && other.x >= zone.x && other.x + other.width <= zone.x + zone.width) other.height = Math.min(other.height, zone.y - other.y);
    }
  }
  round.frost = round.frost.filter(({ height }) => height > 0);
}

/** Once a tick, before anybody acts: ice melts, and frost catches whoever is in it. */
export function stepIce(round: State): void {
  raise(round);
  for (const player of round.players) {
    if (!player.ice) continue;
    if (player.out || player.caught) player.ice = undefined;
    else {
      if (round.rules.freeze.hold && !player.ice.smashed && inFrost(round, player.position)) {
        player.ice.until = round.tick + round.rules.freeze.ticks;
      }
      if (round.tick >= player.ice.until || round.bomb?.holder === player.seat) thaw(round, player);
    }
  }
  if (round.over || round.tick <= round.startsAt) return;
  for (const player of round.frost.length ? alive(round) : []) {
    if (player.immuneUntil <= round.tick && inFrost(round, player.position)) freeze(round, player);
  }
}

/** Whether a body here touches frost. */
export const inFrost = ({ frost }: Pick<Round, 'frost'>, { x, y }: { x: number; y: number }): boolean =>
  frost.some(zone => x + BODY_RADIUS > zone.x && x - BODY_RADIUS < zone.x + zone.width && y + BODY_RADIUS > zone.y && y - BODY_RADIUS < zone.y + zone.height);

/** What is left of somebody's input through the ice, or on a spear. Aiming always works. */
export function restrain(round: Round, player: Player, input: Input): Input {
  if (carried(round, player.seat)) return { aim: input.aim, move: 0, jump: false, hook: false, fire: false };
  if (!isFrozen(player)) return input;
  const { keeps } = round.rules.freeze;
  return {
    aim: input.aim, move: keeps.includes('move') ? input.move : 0, jump: input.jump && keeps.includes('jump'),
    hook: input.hook && keeps.includes('hook'), fire: input.fire && keeps.includes('fire'),
  };
}
