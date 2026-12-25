import {
  add, clamp, distance, dot, length, movingCircleContact, nearestOn, normalizeOrZero, scale, stepCharacter, sub,
  type PhysicsTuning, type Vec2,
} from '@hookblast/physics';
import { physicsAt, type Physics } from './physics';
import { carried } from './spear';
import { alive, emit, type Body, type State } from './state';
import { blockAt, terrainOf, type Terrain } from './terrain';
import { BODY_HALF, DT, SKY, STAGGER, TUNING } from './tuning';
import type { Input } from './types';

/** Slower than this, somebody frozen is being pushed and not flying from a hit. */
const LEAN = 200;

/** Where a hook head travelled this tick, for grabbing rivals. */
export interface Sweep {
  player: Body;
  from: Vec2;
  to: Vec2;
}

/**
 * Whether a hook head came this near to a spot anywhere on its way, as in Teeworlds. Not `movingCircleContact`: that
 * lets go of whatever is already inside and leaving, which is right for bodies, but misses rivals who move onto the
 * path between two ticks.
 */
export const hookPasses = ({ from, to }: Pick<Sweep, 'from' | 'to'>, spot: Vec2, reach: number): boolean =>
  distance(nearestOn(from, to, spot), spot) < reach;

/** The way of a hook just thrown. It starts ahead of the body, so it never catches somebody behind, or at a wall closer than that. */
export function thrown(terrain: Terrain, position: Vec2, direction: Vec2, offset: number, to: Vec2): Pick<Sweep, 'from' | 'to'> {
  const hand = add(position, scale(direction, offset));
  const wall = terrain.castSegment(position, hand);
  if (!wall) return { from: hand, to };
  const spot = add(position, scale(direction, Math.max(0, wall.distance - 0.5)));
  return { from: spot, to: spot };
}

// Six ticks of grace either way. Gravity is added here because the shared
// character step applies it before jumping, then lets that step handle the hook.
function jump(round: State, player: Body, pressed: boolean, terrain: Terrain, move: Readonly<PhysicsTuning>): void {
  const grounded = terrain.isGrounded(player.position, BODY_HALF, 5);
  if (grounded) player.coyote = 6;
  if (pressed) player.jumpBuffer = 7;
  const gravity = move.gravity * DT;
  if (player.jumpBuffer && player.coyote) {
    // Add to a blast instead of replacing it.
    player.velocity.y = Math.min(0, player.velocity.y + gravity) - move.groundJumpImpulse - gravity;
    player.coyote = 0;
    player.jumpBuffer = 0;
    emit(round, { type: 'jump', seat: player.seat, air: false });
  } else if (pressed && player.airJumpsUsed < move.allowedAirJumps) {
    player.velocity.y = Math.min(player.velocity.y - 250, -move.airJumpImpulse - gravity);
    player.airJumpsUsed += 1;
    player.jumpBuffer = 0;
    emit(round, { type: 'jump', seat: player.seat, air: true });
  } else {
    if (player.jumpBuffer) player.jumpBuffer -= 1;
    if (player.coyote && !grounded) player.coyote -= 1;
  }
}

/**
 * Teeworlds air control cancels 600 px/s in ten ticks, which makes every hit feel weightless. After a
 * strong one it fades back in over a moment. Jump, hook and trigger always work. Ice slides, except when somebody
 * leans on it: then it is as slow to push as anybody else, instead of slipping away once and stopping for good.
 */
function tuningFor(player: Body, move: Readonly<PhysicsTuning>, { slide, glide }: State['rules']['freeze'], leaned: boolean): Readonly<PhysicsTuning> {
  if (player.ice && leaned) return move;
  if (player.ice) return { ...move, groundFriction: slide, airFriction: glide };
  if (!player.tumble) return move;
  const loss = clamp(player.tumble / 14, 0, 1) * 0.88;
  return {
    ...move,
    groundControlAcceleration: move.groundControlAcceleration * (1 - loss),
    airControlAcceleration: move.airControlAcceleration * (1 - loss),
    groundFriction: move.groundFriction + (0.94 - move.groundFriction) * loss,
    airFriction: move.airFriction + (0.995 - move.airFriction) * loss,
  };
}

/** Weak air control for a while, by how fast the push was. */
export function stagger(player: Body, power: number, most = STAGGER.most): void {
  player.tumble = Math.max(player.tumble, Math.round(clamp((power - STAGGER.from) / STAGGER.per, 0, most)));
}

/** Speeds a body up to a limit, and never slows one that is already faster. */
export function pull(speed: number, change: number, limit: number): number {
  if (change < 0) return speed < -limit ? speed : Math.max(-limit, speed + change);
  return speed > limit ? speed : Math.min(limit, speed + change);
}

/** The snappy step forward of a hammer swing, so that it can close the gap. Bots rehearse with it too. */
export function lunge({ velocity, aim, grounded }: Pick<Body, 'velocity' | 'aim' | 'grounded'>, { lunge: power, lungeCap: cap }: Physics['hammer']): void {
  if (aim.y < 0.25 && velocity.y > 0) velocity.y *= 0.45;
  // A small hop, so that the floor doesn't eat it.
  if (grounded) velocity.y -= 140;
  // Sideways and up apart, like a hook's pull, so a swing right after a jump still closes the gap.
  velocity.x = pull(velocity.x, aim.x * power * (grounded ? 1.45 : 1), cap);
  velocity.y = pull(velocity.y, aim.y * power, cap);
}

export function movePlayers(round: State, inputs: readonly Input[]): Sweep[] {
  const terrain = terrainOf(round);
  const sweeps: Sweep[] = [];
  const movers = alive(round);
  const starts = movers.map(({ position }) => ({ ...position }));

  for (const [i, player] of movers.entries()) {
    const input = inputs[player.seat];
    const leaned = round.rules.bump && length(player.velocity) < LEAN
      && starts.some((start, other) => other !== i && length(sub(start, starts[i])) < TUNING.characterCollisionSoftRange);
    const { move } = physicsAt(round, player.position);
    jump(round, player, input.jump && !player.previousJump, terrain, move);
    // A hooked rival, crate or football comes to you, so there is nothing to be dragged towards.
    if (player.holding !== undefined || player.reeling !== undefined || player.hauling !== undefined) player.hook.position = { ...player.position };
    const wasFlying = player.hook.phase === 'flying';
    const wasGrounded = player.grounded;
    const from = { ...(wasFlying ? player.hook : player).position };
    const falling = player.velocity.y;
    const events = stepCharacter(
      player, { direction: input.move, aimDirection: player.aim, jump: false, hook: input.hook }, terrain,
      // Nothing slows down whoever is on a spear.
      carried(round, player.seat) ? { ...move, gravity: 0, groundFriction: 1, airFriction: 1 } : tuningFor(player, move, round.rules.freeze, leaned), DT,
    );
    player.previousJump = input.jump;
    if (player.tumble) player.tumble = Math.max(0, player.tumble - (player.grounded ? 2 : 1));
    if (player.position.y < SKY) {
      player.position.y = SKY;
      player.velocity.y = Math.max(0, player.velocity.y);
    }
    if (player.grounded && !wasGrounded && falling > 60) emit(round, { type: 'land', seat: player.seat, speed: falling });

    if (player.hook.phase === 'idle') player.hookedTo = undefined;
    for (const { type } of events) {
      const position = { ...player.hook.position };
      if (type === 'hook-launch') emit(round, { type: 'hook', seat: player.seat, action: 'launch', position });
      if (type === 'hook-release') emit(round, { type: 'hook', seat: player.seat, action: 'release', position });
      if (type === 'hook-attach') player.hookedTo = blockAt(round, position)?.id;
    }
    const launched = events.some(({ type }) => type === 'hook-launch');
    const to = { ...player.hook.position };
    if (launched) sweeps.push({ player, ...thrown(terrain, from, player.hook.direction, move.hookLaunchOffset, to) });
    else if (wasFlying && player.hook.phase !== 'idle') sweeps.push({ player, from, to });
  }
  if (round.rules.bump) collide(movers, starts, terrain, movers.map(({ grounded, seat }) => grounded && !inputs[seat].move));
  return sweeps;
}

/**
 * Teeworlds body collision, resolved for all pairs at once. The shared version goes pair by pair in
 * seat order, which favours low seats in a pileup.
 *
 * Teeworlds pushes between friction and moving. Here friction comes in between, so whoever is `standing` gets
 * pushed that much harder, or walking into them would move them at half the speed.
 */
export function collide(players: readonly Body[], starts: readonly Vec2[], terrain: Terrain, standing: readonly boolean[]): void {
  const ends = players.map(({ position }) => position);
  const velocities = players.map(({ velocity }) => velocity);
  const pushes = players.map(() => ({ x: 0, y: 0, touches: 0 }));
  const stops = players.map(() => 1);

  for (let a = 0; a < players.length; a++) {
    for (let b = a + 1; b < players.length; b++) {
      const contact = movingCircleContact(
        { start: starts[a], end: ends[a] }, { start: starts[b], end: ends[b] }, TUNING.characterCollisionSize,
      );
      if (contact !== undefined) {
        const stop = Math.max(0, contact - 1e-5);
        stops[a] = Math.min(stops[a], stop);
        stops[b] = Math.min(stops[b], stop);
      }
    }
  }
  players.forEach((player, i) => {
    if (stops[i] === 1) return;
    const stop = add(starts[i], scale(sub(ends[i], starts[i]), stops[i]));
    // The straight line back can cut a corner the body slid around.
    player.position = terrain.overlapsBox(stop, BODY_HALF) ? starts[i] : stop;
  });

  for (let a = 0; a < players.length; a++) {
    for (let b = 0; b < players.length; b++) {
      if (a === b) continue;
      const offset = sub(players[a].position, players[b].position);
      const separation = length(offset);
      if (separation >= TUNING.characterCollisionSoftRange) continue;
      const direction = separation > 1e-8 ? scale(offset, 1 / separation) : { x: a < b ? -1 : 1, y: 0 };
      const facing = length(velocities[a]) > 1e-4 ? (1 - dot(normalizeOrZero(velocities[a]), direction)) / 2 : 0.5;
      const force = Math.max(0, TUNING.characterCollisionPushRange - separation) * facing
        * TUNING.characterCollisionPushStrength * TUNING.referenceTickRate ** 2 * DT;
      pushes[a].x += direction.x * force;
      pushes[a].y += direction.y * force;
      pushes[a].touches += 1;
    }
  }
  const grip = TUNING.groundFriction ** (DT * TUNING.referenceTickRate);
  const retention = TUNING.characterCollisionVelocityRetention ** (DT * TUNING.referenceTickRate);
  players.forEach((player, i) => {
    const { x, y, touches } = pushes[i];
    if (touches) player.velocity = scale(add(velocities[i], { x: standing[i] ? x / grip : x, y }), retention ** touches);
  });
}
