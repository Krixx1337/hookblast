import { TUNING, DT } from './tuning';
import type { Vec2 } from './types';
import { add, clampLength, dot, length, scale, sub } from './vector';

const PLAYER = TUNING.player;
const HOOK = TUNING.hook;

function approach(current: number, target: number, amount: number): number {
  return current < target ? Math.min(target, current + amount) : Math.max(target, current - amount);
}

/** Horizontal speed after one tick on the ground. */
export function groundControl(vx: number, moveX: number, hooked: boolean): number {
  // Friction would otherwise cancel most of a hook's pull along the floor.
  if (hooked && moveX === 0) return vx;
  const speed = Math.abs(vx);
  const sameWay = moveX * vx > 0;
  const braking = moveX !== 0 && !sameWay;
  if (speed > PLAYER.runSpeed && !braking) {
    const kept = PLAYER.runSpeed + (speed - PLAYER.runSpeed) * PLAYER.groundOverspeedKeep;
    return vx > 0 ? kept : -kept;
  }
  if (moveX !== 0) return approach(vx, moveX * PLAYER.runSpeed, PLAYER.runAcceleration * DT);
  const slowed = vx * PLAYER.groundFrictionKeep;
  return Math.abs(slowed) < 1 ? 0 : slowed;
}

/** Horizontal speed after one tick in the air. `coasting` skips friction while a hook carries the player. */
export function airControl(vx: number, moveX: number, coasting: boolean): number {
  if (moveX === 0) {
    if (coasting) return vx;
    return vx * (Math.abs(vx) > PLAYER.airSpeed ? PLAYER.airFastKeep : PLAYER.airSlowKeep);
  }
  const target = moveX * PLAYER.airSpeed;
  if (vx * moveX > 0 && Math.abs(vx) >= Math.abs(target)) return vx;
  return approach(vx, target, PLAYER.airAcceleration * DT);
}

export function applyGravity(vy: number, gravity: number, maximum: number): number {
  return vy >= maximum ? vy : Math.min(maximum, vy + gravity * DT);
}

/**
 * One tick of being pulled at a point, by the hook or a vortex. Builds speed to `pullSpeed`; above that it only turns the player.
 */
export function pullPlayer(velocity: Vec2, toAnchor: Vec2, pull: number, pullSpeed: number): Vec2 {
  const reach = length(toAnchor);
  if (reach <= HOOK.hangDistance) {
    return length(velocity) < HOOK.brakeSpeed ? scale(velocity, HOOK.hangKeep) : velocity;
  }
  const softness = Math.min(1, (reach - HOOK.hangDistance) / HOOK.hangSoftness);
  const before = length(velocity);
  const pulled = add(velocity, scale(toAnchor, pull * softness * DT / reach));
  const after = length(pulled);
  let allowed = after;
  if (after > before) allowed = Math.min(after, Math.max(pullSpeed, before));
  else if (before > HOOK.brakeSpeed) allowed = Math.max(after, before * HOOK.fastKeep);
  let result = after > 1e-6 ? scale(pulled, allowed / after) : pulled;
  if (softness < 1 && before < HOOK.brakeSpeed) result = scale(result, HOOK.hangKeep);
  return result;
}

/** At the end of the line, outward speed becomes sideways speed. When slow it is simply lost. */
export function redirectOutward(velocity: Vec2, outward: Vec2, moveX: number): Vec2 {
  const outwardSpeed = dot(velocity, outward);
  if (outwardSpeed <= 0) return velocity;
  const side = { x: -outward.y, y: outward.x };
  const sideSpeed = dot(velocity, side);
  const speed = length(velocity);
  if (speed <= HOOK.brakeSpeed) return scale(side, sideSpeed);
  let sign = sideSpeed >= 0 ? 1 : -1;
  if (Math.abs(sideSpeed) < 1) sign = (moveX !== 0 ? side.x * moveX : side.y) >= 0 ? 1 : -1;
  return scale(side, sign * speed);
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
  if (reach <= HOOK.hangDistance) return body;
  const pulled = add(body, scale(toPlayer, HOOK.pull * share * DT / reach));
  return clampLength(pulled, Math.max(HOOK.heavyReelSpeed, length(body)));
}
