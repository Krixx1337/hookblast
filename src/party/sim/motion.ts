import {
  add, clamp, dot, length, movingCircleContact, normalizeOrZero, scale, stepCharacter, sub,
  type PhysicsTuning, type Vec2,
} from '@hookblast/physics';
import { emit, type Body, type State } from './state';
import { blockAt, terrainOf, type Terrain } from './terrain';
import { DT, TUNING } from './tuning';
import type { Input } from './types';

/** Where a hook head travelled this tick, for grabbing rivals. */
export interface Sweep {
  player: Body;
  from: Vec2;
  to: Vec2;
}

// Six ticks of grace either way. Gravity is added here because the shared
// character step applies it before jumping, then lets that step handle the hook.
function jump(round: State, player: Body, pressed: boolean, terrain: Terrain): void {
  const grounded = terrain.isGrounded(player.position, TUNING.bodyHalfSize, 5);
  if (grounded) player.coyote = 6;
  if (pressed) player.jumpBuffer = 7;
  const gravity = TUNING.gravity * DT;
  if (player.jumpBuffer && player.coyote) {
    // Add to a blast instead of replacing it.
    player.velocity.y = Math.min(0, player.velocity.y + gravity) - TUNING.groundJumpImpulse - gravity;
    player.coyote = 0;
    player.jumpBuffer = 0;
    emit(round, { type: 'jump', seat: player.seat, air: false });
  } else if (pressed && player.airJumpsUsed < TUNING.allowedAirJumps) {
    player.velocity.y = Math.min(player.velocity.y - 250, -TUNING.airJumpImpulse - gravity);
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
 * strong one it fades back in over a moment. Jump, hook and trigger always work.
 */
function tuningFor(player: Body): Readonly<PhysicsTuning> {
  const held = player.heldBy !== undefined;
  if (!player.tumble && !held) return TUNING;
  const loss = Math.max(clamp(player.tumble / 14, 0, 1) * 0.88, held ? 0.45 : 0);
  return {
    ...TUNING,
    groundControlAcceleration: TUNING.groundControlAcceleration * (1 - loss),
    airControlAcceleration: TUNING.airControlAcceleration * (1 - loss),
    groundFriction: TUNING.groundFriction + (0.94 - TUNING.groundFriction) * loss,
    airFriction: TUNING.airFriction + (0.995 - TUNING.airFriction) * loss,
  };
}

/** Weak air control for a while, by how fast the push was. */
export function stagger(player: Body, power: number): void {
  player.tumble = Math.max(player.tumble, Math.round(clamp((power - 150) / 18, 0, 48)));
}

export function movePlayers(round: State, inputs: readonly Input[]): Sweep[] {
  const terrain = terrainOf(round);
  const sweeps: Sweep[] = [];
  const movers = round.players.filter(player => !player.out);
  const starts = movers.map(({ position }) => ({ ...position }));

  for (const player of movers) {
    const input = inputs[player.seat];
    jump(round, player, input.jump && !player.previousJump, terrain);
    // A hooked rival, crate or football comes to you, so there is nothing to be dragged towards.
    if (player.holding !== undefined || player.reeling !== undefined || player.hauling !== undefined) player.hook.position = { ...player.position };
    const wasFlying = player.hook.phase === 'flying';
    const wasGrounded = player.grounded;
    const from = wasFlying ? { ...player.hook.position } : { ...player.position };
    const falling = player.velocity.y;
    const events = stepCharacter(
      player, { direction: input.move, aimDirection: player.aim, jump: false, hook: input.hook && round.tick >= player.hookLockedUntil }, terrain, tuningFor(player), DT,
    );
    player.previousJump = input.jump;
    if (player.tumble) player.tumble = Math.max(0, player.tumble - (player.grounded ? 2 : 1));
    if (player.position.y < -480) {
      player.position.y = -480;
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
    if (launched || wasFlying && player.hook.phase !== 'idle') sweeps.push({ player, from, to: { ...player.hook.position } });
  }
  if (round.setup.event !== 'volley') collide(movers, starts, terrain);
  return sweeps;
}

/**
 * Teeworlds body collision, resolved for all pairs at once. The shared version goes pair by pair in
 * seat order, which favours low seats in a pileup.
 */
export function collide(players: readonly Body[], starts: readonly Vec2[], terrain: Terrain): void {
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
    player.position = terrain.overlapsBox(stop, TUNING.bodyHalfSize) ? starts[i] : stop;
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
  const retention = TUNING.characterCollisionVelocityRetention ** (DT * TUNING.referenceTickRate);
  players.forEach((player, i) => {
    const { x, y, touches } = pushes[i];
    if (touches) player.velocity = scale(add(velocities[i], { x, y }), retention ** touches);
  });
}
