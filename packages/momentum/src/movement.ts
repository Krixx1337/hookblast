import { TUNING, DT } from './tuning';
import type { Vec2 } from './types';
import { add, clampLength, dot, length, scale, sub } from './vector';

const PLAYER = TUNING.player;
const HOOK = TUNING.hook;
const PULL = TUNING.pull;

function approach(current: number, target: number, amount: number): number {
  return current < target ? Math.min(target, current + amount) : Math.max(target, current - amount);
}

function steer(vx: number, moveX: number, limit: number, acceleration: number, frictionKeep: number): number {
  if (moveX === 0) {
    const slowed = vx * frictionKeep;
    return Math.abs(slowed) < 0.001 ? 0 : slowed;
  }
  const target = moveX * limit;
  // Holding the direction of travel never costs speed.
  if (vx * moveX > 0 && Math.abs(vx) >= Math.abs(target)) return vx;
  return approach(vx, target, acceleration * DT);
}

/** Horizontal speed after one tick on the ground. Teeworlds rules. */
export function groundControl(vx: number, moveX: number): number {
  return steer(vx, moveX, PLAYER.runSpeed, PLAYER.runAcceleration, PLAYER.groundFrictionKeep);
}

/** Horizontal speed after one tick in the air. Teeworlds rules. */
export function airControl(vx: number, moveX: number): number {
  return steer(vx, moveX, PLAYER.airSpeed, PLAYER.airAcceleration, PLAYER.airFrictionKeep);
}

export function applyGravity(vy: number, gravity: number, maximum: number): number {
  return vy >= maximum ? vy : Math.min(maximum, vy + gravity * DT);
}

/**
 * One tick of being pulled at a point, by a hooked body or a vortex. Builds speed to `pullSpeed`; above that it only turns the player.
 */
export function pullPlayer(velocity: Vec2, toAnchor: Vec2, pull: number, pullSpeed: number): Vec2 {
  const reach = length(toAnchor);
  if (reach <= PULL.centreDistance) {
    return length(velocity) < PULL.brakeSpeed ? scale(velocity, PULL.centreKeep) : velocity;
  }
  const softness = Math.min(1, (reach - PULL.centreDistance) / PULL.softness);
  const before = length(velocity);
  const pulled = add(velocity, scale(toAnchor, pull * softness * DT / reach));
  const after = length(pulled);
  let allowed = after;
  if (after > before) allowed = Math.min(after, Math.max(pullSpeed, before));
  else if (before > PULL.brakeSpeed) allowed = Math.max(after, before * PULL.fastKeep);
  let result = after > 1e-6 ? scale(pulled, allowed / after) : pulled;
  if (softness < 1 && before < PULL.brakeSpeed) result = scale(result, PULL.centreKeep);
  return result;
}

/** One tick of the terrain hook. Teeworlds rules: see updateHook in packages/physics. */
export function dragPlayer(velocity: Vec2, toAnchor: Vec2, moveX: number): Vec2 {
  const reach = length(toAnchor);
  if (reach <= HOOK.minDistance) return velocity;
  const drag = scale(scale(toAnchor, 1 / reach), HOOK.pull * DT);
  if (drag.y > 0) drag.y *= HOOK.downwardPull;
  drag.x *= moveX * drag.x > 0 ? HOOK.sidewaysPullHeld : HOOK.sidewaysPull;
  const dragged = add(velocity, drag);
  const speed = length(dragged);
  return speed < HOOK.dragSpeed || speed < length(velocity) ? dragged : velocity;
}

/**
 * Limits a push to `lift` upwards unless the player was already rising faster. Speed they brought
 * along isn't lost: it goes sideways instead.
 */
export function limitLift(before: Vec2, after: Vec2, lift: number, side: number): Vec2 {
  const highest = Math.min(before.y, -lift);
  if (after.y >= highest) return after;
  const speed = Math.min(length(before), length(after));
  const sideways = Math.sqrt(Math.max(after.x * after.x, speed * speed - highest * highest));
  return { x: (after.x || side) < 0 ? -sideways : sideways, y: highest };
}

/** One tick of a vortex gathering a body: inwards, with its sideways motion damped so it converges. */
export function gatherBody(velocity: Vec2, toCentre: Vec2, pull: number, most: number): Vec2 {
  const reach = length(toCentre);
  if (reach < 1e-6) return velocity;
  const inward = scale(toCentre, 1 / reach);
  const along = dot(velocity, inward);
  const sideways = scale(sub(velocity, scale(inward, along)), HOOK.reelSidewaysKeep);
  return add(sideways, scale(inward, Math.max(along, Math.min(most, along + pull * DT))));
}

/** Velocity of a reeled light body: straight at the player, whatever the player is doing. */
export function reelLight(body: Vec2, player: Vec2, toPlayer: Vec2, share: number): Vec2 {
  const reach = length(toPlayer);
  if (reach < 1e-6) return { ...player };
  const inward = scale(toPlayer, 1 / reach);
  const relative = sub(body, player);
  const along = dot(relative, inward);
  const sideways = scale(sub(relative, scale(inward, along)), HOOK.reelSidewaysKeep);
  const reeled = Math.min(HOOK.reelSpeed, along + HOOK.pull * share * DT);
  return add(player, add(sideways, scale(inward, reeled)));
}

export function reelHeavy(body: Vec2, toPlayer: Vec2, share: number): Vec2 {
  const reach = length(toPlayer);
  if (reach <= PULL.centreDistance) return body;
  const pulled = add(body, scale(toPlayer, HOOK.pull * share * DT / reach));
  return clampLength(pulled, Math.max(HOOK.heavyReelSpeed, length(body)));
}
