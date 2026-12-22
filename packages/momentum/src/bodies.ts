import type { RectCollisionWorld } from '@hookblast/physics';
import type { Random } from './random';
import { DT, TUNING } from './tuning';
import type { Body, BodyKind, PlayerState, Vec2, WeaponId } from './types';
import { add, clampLength, distance, length, scale, sub } from './vector';

export interface SimBody extends Body {
  readonly home: Vec2;
  /** Position at the start of the tick, for swept contacts. */
  previous: Vec2;
  grounded: boolean;
  dead: boolean;
  phaseTicks: number;
  cooldownTicks: number;
  drift: Vec2;
  driftTicks: number;
  /** After a throw: passes through the player until this runs out. */
  ignorePlayerTicks: number;
  /** Weapon that made this body `owned`. Unset when the hook or a slam did. */
  movedBy?: WeaponId;
}

const DRONE = TUNING.drone;
const BRUISER = TUNING.bruiser;

export function createBody(id: number, kind: BodyKind, position: Vec2, random: Random): SimBody {
  const stats = TUNING.bodies[kind];
  return {
    id,
    kind,
    radius: stats.radius,
    mass: stats.mass,
    maxHealth: stats.health,
    health: stats.health,
    position: { ...position },
    previous: { ...position },
    velocity: { x: 0, y: 0 },
    home: { ...position },
    held: false,
    owned: 0,
    phase: 'idle',
    phaseProgress: 0,
    facing: random.next() < 0.5 ? -1 : 1,
    grounded: false,
    dead: false,
    phaseTicks: 0,
    cooldownTicks: 0,
    drift: { x: 0, y: 0 },
    driftTicks: 0,
    ignorePlayerTicks: 0,
  };
}

/** Drones ignore gravity. Launched ones fly straight until they are neutral again. */
export function steerDrone(body: SimBody, random: Random): void {
  if (body.owned > 0) return;
  if (length(body.velocity) > DRONE.returnSpeed * 1.5) {
    body.velocity = scale(body.velocity, DRONE.brakeKeep);
    return;
  }
  body.driftTicks -= 1;
  if (body.driftTicks <= 0) {
    body.driftTicks = Math.floor(random.between(DRONE.wanderMinTicks, DRONE.wanderMaxTicks));
    body.drift = clampLength({
      x: random.between(-DRONE.driftSpeed, DRONE.driftSpeed),
      y: random.between(-DRONE.driftSpeed, DRONE.driftSpeed),
    }, DRONE.driftSpeed);
  }
  const homeward = sub(body.home, body.position);
  const away = length(homeward);
  const wanted = away > DRONE.homeRadius ? scale(homeward, DRONE.returnSpeed / away) : body.drift;
  body.velocity = add(body.velocity, clampLength(sub(wanted, body.velocity), DRONE.acceleration * DT));
}

export function enterPhase(body: SimBody, phase: Body['phase']): void {
  body.phase = phase;
  body.phaseTicks = 0;
  body.phaseProgress = 0;
}

/** Returns true on the tick a windup starts. Bruisers never notice a protected player. */
export function steerBruiser(
  body: SimBody,
  player: PlayerState,
  playerProtected: boolean,
  playerSpawnX: number,
  collision: RectCollisionWorld,
): boolean {
  if (body.cooldownTicks > 0) body.cooldownTicks -= 1;
  const toward = (speed: number, acceleration: number): void => {
    const change = speed - body.velocity.x;
    const most = acceleration * DT;
    body.velocity.x += Math.max(-most, Math.min(most, change));
  };

  if (body.phase !== 'idle') {
    body.phaseTicks += 1;
    const total = body.phase === 'windup' ? BRUISER.windupTicks
      : body.phase === 'charge' ? BRUISER.chargeTicks : BRUISER.stunTicks;
    body.phaseProgress = Math.min(1, body.phaseTicks / total);
    if (body.phase === 'charge') {
      if (body.grounded) toward(body.facing * BRUISER.chargeSpeed, BRUISER.chargeAcceleration);
    } else if (body.grounded) toward(0, BRUISER.walkAcceleration);
    if (body.phaseTicks >= total) {
      if (body.phase === 'windup') enterPhase(body, 'charge');
      else {
        enterPhase(body, 'idle');
        body.cooldownTicks = BRUISER.cooldownTicks;
      }
    }
    return false;
  }

  if (!body.grounded) return false;
  const offset = sub(player.position, body.position);
  const near = player.alive && !playerProtected && Math.abs(offset.x) < BRUISER.noticeX && Math.abs(offset.y) < BRUISER.noticeY;
  if (near && body.cooldownTicks <= 0 && body.owned <= 0
    && !collision.castSegment(body.position, player.position)) {
    body.facing = offset.x < 0 ? -1 : 1;
    enterPhase(body, 'windup');
    return true;
  }
  const half = { x: body.radius, y: body.radius };
  const ahead = body.position.x + body.facing * (body.radius + 6);
  const blocked = collision.overlapsBox({ x: body.position.x + body.facing * 4, y: body.position.y }, half);
  const floorAhead = collision.castSegment(
    { x: ahead, y: body.position.y },
    { x: ahead, y: body.position.y + body.radius + 8 },
  );
  const fromSpawn = body.position.x - playerSpawnX;
  if (blocked || !floorAhead) body.facing = -body.facing;
  // Patrols drift out of the start area, so a new player's first seconds are calm.
  else if (Math.abs(fromSpawn) < BRUISER.spawnClearance) body.facing = fromSpawn < 0 ? -1 : 1;
  toward(body.facing * BRUISER.walkSpeed, BRUISER.walkAcceleration);
  return false;
}

/** Farthest spawn wins only when none is far enough from the player. */
export function pickSpawn(
  spawns: readonly Vec2[],
  player: Vec2,
  bodies: readonly SimBody[],
  random: Random,
): Vec2 | undefined {
  const free = spawns.filter((spawn) => bodies.every((body) => distance(body.position, spawn) > body.radius + 40));
  if (free.length === 0) return undefined;
  const far = free.filter((spawn) => distance(spawn, player) >= TUNING.bodies.respawnDistance);
  if (far.length > 0) return far[Math.floor(random.next() * far.length)];
  return free.reduce((best, spawn) => (distance(spawn, player) > distance(best, player) ? spawn : best));
}
